import { NS } from "@ns";
import { Color, toCyan, toGreen, toYellow } from "/code/util/colors";
import { Table, TableHeader } from "/code/util/table";
import { exit } from "/code/util/util";

export async function main(ns: NS) {
    ns.disableLog('ALL');
    if (!ns.fileExists('DarkscapeNavigator.exe')) exit(ns, 'Cannot access darknet without DarkscapeNavigator.exe');

    ns.ui.openTail();
    ns.ui.resizeTail(1000, 400);
    const port = ns.port.getHandle(9000); port.clear();
    let cacheMsgs: string[] = [];

    const lighthouses: Record<string, {
        pid: number,
        state: 'connecting' | 'connected' | 'offline' | 'failed',
        action: 'free' | 'replicate' | 'idle'
    }> = {
        'darkweb': { pid: 0, state: 'connecting', action: 'idle' }
    };

    ns.atExit(() => Object.values(lighthouses).forEach(x => {
        if (x.pid != 0) ns.kill(x.pid)
    }));

    const script = {
        lighthouse: '/code/darknet/lighthouse.js',
        fish: '/code/deploy/fish.js'
    };
    ns.scp(script.lighthouse, 'darkweb');
    ns.scp(script.fish, 'darkweb');
    if (ns.exec(script.lighthouse, 'darkweb', {
        threads: 1,
        preventDuplicates: true,
        temporary: true
    },
        '--self-depth', 0,
        '--max-depth', 10,
        '--password', '',
        '--master-port', 9000,
        '--pw-port', 9001
    ) == 0) exit(ns, 'Could not spawn initial lighthouse on darkweb');

    while (true) {
        while (!port.isEmpty()) {
            const data: string = port.read();
            if (data == 'NULL PORT DATA') continue;

            const [header, msg] = data.split('\t');
            const [id, from, type] = header.split(' ');
            if (id != 'LH') continue;

            switch (type) {
                case 'AUTH':
                    lighthouses[msg] = { pid: 0, state: 'connecting', action: 'idle' };
                    break;
                case 'AUTH-FAIL':
                    const [n, code] = msg.split(' ');
                    lighthouses[n].state = code == 'INCORRECT' ? 'failed' : 'offline';
                    break;
                case 'START':
                    lighthouses[from] = { pid: Number(msg), state: 'connected', action: 'idle' };
                    break;
                case 'END':
                    delete lighthouses[from];
                    break;
                case 'CACHE':
                    cacheMsgs.push(`(${from}) ${msg}`);
                    break;
                case 'ACTION': // @ts-ignore
                    lighthouses[from].action = msg.toLocaleLowerCase();
                    break;
            }
        }

        // cleanup any dead servers (we may not catch them if we cant auth into)
        for (const n of Object.keys(lighthouses)) {
            if (n != 'darkweb' && ns.dnet.getDepth(n) == -1) delete lighthouses[n];
        }

        const playerCharisma = ns.getPlayer().skills.charisma;
        const table = new Table([
            new TableHeader<string>('Name', (s) => s, (s) => {
                switch (lighthouses[s].state) {
                    case 'connected': return Color.GREEN;
                    case 'connecting': return Color.YELLOW;
                    case 'failed': return Color.RED;
                    case 'offline': return Color.NONE;
                }
            }),
            new TableHeader<string>('Action', (s) => s),
            new TableHeader<boolean>('Established',
                (s) => `${s}`, (s) => s ? Color.GREEN : Color.RED),
            new TableHeader<boolean>('Fishing',
                (s) => `${s}`, (s) => s ? Color.GREEN : Color.RED),
            new TableHeader<string>('Model', (s) => s),
            new TableHeader<number>('Depth', (s) => s.toString()),
            new TableHeader<number>('Charisma', (s) => s.toString(), (s) =>
                s > playerCharisma ? Color.YELLOW : Color.NONE
            ),
            new TableHeader<number>('Max RAM', ns.format.ram),
            new TableHeader<number>('Blocked RAM', ns.format.ram,
                (s) => s == 0 ? Color.GREEN : Color.RED),
        ]);

        Object.entries(lighthouses).map(([name, _]) => {
            const server = ns.dnet.getServerDetails(name);
            let action = '';
            switch (lighthouses[name].action) {
                case 'idle': action = 'Idle'; break;
                case 'replicate': action = toCyan('Replicating'); break;
                case 'free': action = toYellow('Freeing RAM'); break;
            }

            table.rows.push([
                name,
                action,
                ns.scriptRunning(script.lighthouse, name),
                ns.scriptRunning(script.fish, name),
                server.modelId,
                server.depth,
                server.requiredCharismaSkill,
                ns.getServerMaxRam(name),
                server.blockedRam
            ]);
        });

        table.sort(0, (a, b) => (a as string).localeCompare(b as string));
        table.sort(table.getColumnIndex('Depth'), (a, b) => (b as number) - (a as number));

        ns.clearLog();
        cacheMsgs = cacheMsgs.slice(0, 10);
        ns.print(cacheMsgs.join('\n'));
        ns.print(`\n` + table.print());

        await ns.sleep(100);
    }
}
