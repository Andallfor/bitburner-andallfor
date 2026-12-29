import { NS } from '@ns';
import { applyColor, Color } from '../util/colors';
import { ceilTo } from '../util/math';
import { Table, TableHeader } from '../util/table';
import { allHackableServers, allServers, exit, getScript, msToTime } from '../util/util';
import { BATCH_STEP_MS, DESYNC_CHECK_FREQ, GW_BUFFER, HOME_RESERVED_GB } from './constants';

function help(ns: NS) {
    ns.tprintf(`\
Stats for HGW batching script. Attempts to find best configuration to maximize profit and RAM for each server.
Note: Typically, it is more efficient to batch a lower percentage of money across multiple targets.
      But this can cause more desyncs as the player level is difficult to track. (TODO: make a multi-batch controller)
            With multi-batch, perhaps consider limiting each batcher to a single cloud server?
            This would also allow us to easily factor in cores.
Note: For performance, we only consider RAM from cloud servers and home server in order to minimize the total
      number of scripts that need to be spawned.

Usage: batch-stats [server] [-r 1] [-m]

Flags
    Name    Type        Default     Description
    server  String      ''          If provided, give extra stats on this server
*   -r      Double      1           Percent amount of RAM to try and use
    -m      Flag        False       Only consider server max RAM
    -p      Double      -1          If not -1, force check a specific hack percentage
`);
    ns.exit();
}

export async function main(ns: NS) {
    if (!ns.fileExists('Formulas.exe')) exit(ns, 'Script requires Formulas.exe');
    
    const flags = ns.flags([
        ['m', false],
        ['p', -1],
        ['help', false]
    ]);

    if (flags['help']) help(ns);
    
    const flaggedServer = (flags['_'] as string[])[0] ?? '';
    if (flaggedServer != '' && !ns.serverExists(flaggedServer)) exit(ns, `Target server ${flaggedServer} does not exist`);

    // <server name, avaliable RAM>
    const deployable: Map<string, number> = new Map<string, number>((allServers(ns)
        .filter(x => x.hostname == 'home' || x.purchasedByPlayer)
        .map(x => [
            x.hostname,
            Math.max(x.maxRam - (flags['m'] ? 0 : x.ramUsed) - (x.hostname == 'home' ? HOME_RESERVED_GB : 0), 0)
        ])
        .filter(x => x[1] > 0)) as [string, number][]
    );
    
    const fm = ns.formulas.hacking;
    const player = ns.getPlayer();

    const stats: Record<string, {
        percent: number,
        viable: boolean,
        inlinePrep: [boolean, number], // can inline prep, additional lead time incurred
        saturation: number,
        cycleMs: number,
        ram: number,
        profitPerSec: number,
        profitPerRam: number,
    }[]> = {};

    const targets = allHackableServers(ns).filter(x => flaggedServer == '' || flaggedServer == x);
    for (const t of targets) {
        let target = ns.getServer(t);
        stats[t] = [];

        // binary search instead?
        let percent = flags['p'] as number == -1 ? 1 : flags['p'] as number;
        for (; percent > 0; percent -= 0.05) {
            target.hackDifficulty = target.minDifficulty;
            target.moneyAvailable = target.moneyMax;

            const profit = percent * target.moneyMax! * fm.hackChance(target, player);

            const threads = { hack: 0, grow: 0, weak: 0 };
            const security = { hack: 0, grow: 0 };
            const time = { hack: 0, grow: 0, weak: 0 }; // ms

            // hack
            threads.hack = Math.floor(percent / fm.hackPercent(target, player));
            security.hack = ns.hackAnalyzeSecurity(threads.hack);
            time.hack = fm.hackTime(target, player);
            target.moneyAvailable = target.moneyMax! * (1 - percent);
            // notice that we don't change target security since time length is determine at initial call (when security is min)

            // grow
            // but grow amount (calculated at end) does depends on security
            target.hackDifficulty! += security.hack;
            threads.grow = Math.ceil(fm.growThreads(target, player, target.moneyMax!, 0) * GW_BUFFER);
            target.hackDifficulty = target.minDifficulty;
            security.grow = ns.growthAnalyzeSecurity(threads.grow, undefined, 0);
            time.grow = fm.growTime(target, player);

            // weak
            threads.weak = Math.ceil((security.hack + security.grow) / fm.weakenEffect(1, 0) * GW_BUFFER);
            time.weak = fm.weakenTime(target, player);

            const batchLength = BATCH_STEP_MS * 3;
            // trailing BATCH_STEP_MS because we need to wait that long before we start another batch
            const cycleLength = ceilTo(Math.max(time.hack + BATCH_STEP_MS * 2, time.grow + BATCH_STEP_MS, time.weak) + BATCH_STEP_MS, BATCH_STEP_MS);
            const saturation = cycleLength / batchLength;

            // check if we actually have enough RAM to deploy everything
            let deployableCopy = new Map<string, number>(deployable);
            const batchCost = {
                hack: ns.getScriptRam(getScript('h')) * threads.hack,
                grow: ns.getScriptRam(getScript('g')) * threads.grow,
                weak: ns.getScriptRam(getScript('w')) * threads.weak,
                total: 0 }
            const batchQuota = { hack: saturation, grow: saturation, weak: saturation, overflow: 0 };
            batchCost.total = batchQuota['hack'] * batchCost['hack'] + batchQuota['grow'] * batchCost['grow'] + batchQuota['weak'] * batchCost['weak'];

            for (let [server, ram] of deployableCopy) {
                for (let i = 0; i < 3; i++) {
                    const type = ['hack', 'grow', 'weak'][i] as 'hack' | 'grow' | 'weak';
                    if (batchQuota[type] > 0) {
                        const instances = Math.min(Math.floor(ram / batchCost[type]), batchQuota[type]);
                        batchQuota[type] -= instances;
                        ram -= instances * batchCost[type];
                    }
                }

                deployableCopy.set(server, ram);
                if (batchQuota['hack'] == 0 && batchQuota['grow'] == 0 && batchQuota['weak'] == 0) break;
            }

            batchQuota.overflow = batchQuota['hack'] * batchCost['hack'] + batchQuota['grow'] * batchCost['grow'] + batchQuota['weak'] * batchCost['weak'];

            // check if we can also prepare the server in a normal batch step (GW)
            let inlinePrep: [boolean, number] = [false, 0];
            if (batchQuota.overflow == 0) {
                target = ns.getServer(t);
                const threads = { grow: 0, weak: 0 };
                const time = { grow: 0, weak: 0 };
                const cost = { grow: 0, weak: 0 };

                if (target.moneyAvailable != target.moneyMax || target.hackDifficulty != target.minDifficulty) {
                    threads.grow = Math.ceil(fm.growThreads(target, player, target.moneyMax!));
                    const growSecurity = ns.growthAnalyzeSecurity(threads.grow);
                    threads.weak = Math.ceil(growSecurity / fm.weakenEffect(1));

                    time.grow = fm.growTime(target, player);
                    time.weak = fm.weakenTime(target, player);

                    // distribute
                    cost.grow = ns.getScriptRam(getScript('g')) * threads.grow;
                    cost.weak = ns.getScriptRam(getScript('w')) * threads.weak;
                    for (let [server, ram] of deployableCopy) {
                        if (cost.grow > 0 && ram > cost.grow) { ram -= cost.grow; cost.grow = 0; }
                        if (cost.weak > 0 && ram > cost.weak) { ram -= cost.weak; cost.weak = 0; }

                        deployableCopy.set(server, ram);
                        if (cost.weak == 0 && cost.grow == 0) break;
                    }
                }

                inlinePrep = [
                    cost.grow == 0 && cost.weak == 0,
                    Math.max(ceilTo(Math.max(time.grow + BATCH_STEP_MS, time.weak) + BATCH_STEP_MS, BATCH_STEP_MS) - cycleLength, 0)
                ];
            }

            stats[t].push({
                percent: percent,
                viable: batchQuota.overflow == 0,
                inlinePrep: inlinePrep,
                saturation: Math.round(saturation),
                cycleMs: Math.round(cycleLength),
                ram: batchCost.total,
                profitPerSec: profit / (batchLength + batchLength / DESYNC_CHECK_FREQ) * 1000, // account for desync checks
                // profit is for a single batch, so only consider RAM for a single batch
                profitPerRam: profit / (batchCost.hack + batchCost.grow + batchCost.weak),
            });

            // we only care about max percent
            if (flaggedServer == '' && batchQuota.overflow == 0 && inlinePrep[0]) break;
            if (flags['p'] != -1) break;
        }
    }

    const table = new Table([
        new TableHeader<string>('Name', (s) => s),
        new TableHeader<string>('Percent', (s) => s),
        new TableHeader<number>('Profit/s', ns.format.money),
        new TableHeader<number>('Profit/GB', ns.format.money),
        new TableHeader<[boolean, number]>('Startup',
            (s) => s[0] ? msToTime(s[1]) : 'N/A',
            (s) => s[0] ? Color.GREEN : Color.RED),
        new TableHeader<number>('Cycle Len.', (s) => msToTime(s)),
        new TableHeader<number>('Saturation', (s) => s.toString()),
        new TableHeader<number>('RAM', ns.format.ram)
    ]);

    if (flaggedServer == '') {
        for (const s of Object.keys(stats)) {
            stats[s].sort((a, b) => (a.viable == b.viable)
                ? (b.percent - a.percent)
                : a.viable ? -1 : 1);
            stats[s] = [stats[s][0]];
        }
    }

    for (const [server, stat] of Object.entries(stats)) {
        for (const data of stat) {
            table.rows.push([
                server,
                applyColor(ns.format.percent(data.percent, 0), data.viable ? Color.GREEN : Color.RED),
                data.profitPerSec,
                data.profitPerRam,
                data.inlinePrep,
                data.cycleMs,
                data.saturation,
                data.ram
            ]);
        }
    }

    table.sort(table.getColumnIndex('Profit/s'), (a, b) => (b as number) - (a as number));
    ns.tprint('\n' + table.print());
}
