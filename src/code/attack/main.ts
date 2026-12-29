import { NS } from '@ns';
import { allDeployableServers, deploy, deployableInstanceCount, exit, getScript } from '../util/util';

const SCRIPT_MARGIN = 1000;

function help(ns: NS) {
    ns.tprintf(`\
Simple, early game hacking script. Non-parallel WGWH against a single server.
Ignores home CPU cores.

Usage: attack <server> [-p 1.0] [-s] [--simulated]
Flags:
    Name            Type    Default     Description
    -p              Double  0.95        Max percent of target server money to hack
    -s              Int     0           Amount of RAM on home server to use
    --simulated     Flag    False       If true, weaken the server to base then log needed threads to hack/grow.
`);
    ns.exit();
}

export async function main(ns: NS) {
    ns.disableLog("ALL");
    const flags = ns.flags([
        ['help', false],
        ['p', 0.95],
        ['s', 0],
        ['simulated', false]
    ]);
    
    if (flags['help']) help(ns);

    const target = (flags['_'] as string[])[0];
    if (!ns.serverExists(target)) exit(ns, `Unknown target server ${target}`);
    if (!ns.hasRootAccess(target)) exit(ns, `Cannot hack target server ${target}`);
    if (ns.getServerMaxMoney(target) == 0) exit(ns, `Target server cannot have money`);

    const deployable: (string | [string, number])[] = allDeployableServers(ns, flags['s'] > 0).map(x => (x == 'home')
        ? [x, Math.max(ns.getServerMaxRam('home') - flags['s'] as number, 0)]
        : x);
    
    if (flags['simulated']) {
        ns.tprintf('Weakening target...');
        if (!await weaken(ns, target, deployable)) exit(ns, "Unable to run initial weaken");

        const weakAva = deployableInstanceCount(ns, deployable, getScript('w'));
        const hackAva = deployableInstanceCount(ns, deployable, getScript('h'));
        const growAva = deployableInstanceCount(ns, deployable, getScript('g'));

        // we need to grow to max since otherwise grow/hack is inefficient (since each thread provides a percentage)
        const hackThreads = Math.ceil(Math.min(hackAva, flags['p'] / ns.hackAnalyze(target)));
        const hackPercent = Math.min(hackThreads * ns.hackAnalyze(target), 1);
        // growth is NOT linear!
        const growToMaxThreads = Math.ceil(ns.growthAnalyze(target, ns.getServerMaxMoney(target) / Math.max(1, ns.getServerMoneyAvailable(target))));
        const growThreads = Math.ceil(ns.growthAnalyze(target, hackPercent == 1 ? ns.getServerMaxMoney(target) : (1 / (1 - hackPercent)))); // assuming growing back to max

        // security/weaken are linear
        const hackSecurity = ns.hackAnalyzeSecurity(hackThreads, target);
        const weakPerThread = ns.weakenAnalyze(1);

        ns.tprintf(`Available hack threads = ${hackAva}`);
        ns.tprintf(`Available weak threads = ${weakAva}`);
        ns.tprintf(`Available grow threads = ${growAva}`);
        ns.tprintf('\n');
        
        // [number of cycles, number of weak cycles, number of weak threads, total time]
        function growCycleCalc(threads: number): [number, number, number, number] {
            const cycles = Math.ceil(threads / growAva);
            const neededWeakThreads = Math.ceil(ns.growthAnalyzeSecurity(Math.min(threads, growAva), target) / weakPerThread);
            const weakSubCycles = Math.ceil(neededWeakThreads / weakAva);
            const cycleTime = (ns.getGrowTime(target) + ns.getWeakenTime(target) * weakSubCycles + SCRIPT_MARGIN * (1 + weakSubCycles));
            return [cycles, weakSubCycles, neededWeakThreads, cycles * cycleTime];
        }

        // initial prep phase
        if (ns.getServerMaxMoney(target) != ns.getServerMoneyAvailable(target)) {
            ns.tprintf(`Target ${target} is not prepared (${ns.format.money(ns.getServerMoneyAvailable(target))}/${ns.format.money(ns.getServerMaxMoney(target))})`);
            
            const [cycles, neededWeakCycles, neededWeakThreads, time] = growCycleCalc(growToMaxThreads);
            ns.tprintf(`Need ${growToMaxThreads} threads to grow to max (${cycles} cycles, est. ${ns.format.time(time)})`);
            ns.tprintf(`Each cycle requires ${neededWeakThreads} weak threads (${neededWeakCycles} subcycles)`);
            ns.tprintf('\n');
        }

        ns.tprintf(`Desire ${Math.ceil(flags['p'] / ns.hackAnalyze(target))} hack threads to steal ${flags['p']} for ${ns.format.money(flags['p'] * ns.getServerMaxMoney(target))}`);
        const actualHackPercent = Math.min(hackThreads * ns.hackAnalyze(target), 1);
        const actualHackMoney = actualHackPercent * ns.getServerMaxMoney(target);
        ns.tprintf(`Actual ${hackThreads} hack threads to steal ${actualHackPercent} for ${ns.format.money(actualHackMoney)}`);
        const hackWeakCycles = Math.ceil((hackSecurity / weakPerThread) / weakAva);
        ns.tprintf(`This causes +${hackSecurity} security which requires ${hackWeakCycles} weak subcycles`);
        ns.tprintf('\n');

        const [cycles, neededWeakCycles, neededWeakThreads, time] = growCycleCalc(growThreads);
        ns.tprintf(`Need ${growThreads} threads to recover from hack (${cycles} cycles, est. ${ns.format.time(time)})`);
        ns.tprintf(`Each cycle requires ${neededWeakThreads} weak threads (${neededWeakCycles} subcycles)`);
        ns.tprintf('\n');
        
        const totalTime = time + ns.getHackTime(target) + ns.getWeakenTime(target) * hackWeakCycles + SCRIPT_MARGIN * (1 + hackWeakCycles);
        ns.tprintf(`Total cycle takes ${ns.format.time(totalTime)} for est. profit of ${ns.format.money(actualHackMoney / totalTime * 1000.0 * ns.hackAnalyzeChance(target))}/s`);

        return;
    }

    while (true) {
        if (!await weaken(ns, target, deployable)) exit(ns, "Unable to run weaken 1");

        // hack and grow are less efficient if we run multiple scripts rather than a single script with large thread count
        // so need to check if we actually got enough money
        // TODO: make this respect hack percent!
        while (ns.getServer(target).moneyMax! > ns.getServer(target).moneyAvailable!) {
            const g_threads = Math.ceil(ns.growthAnalyze(target,
                ns.getServer(target).moneyMax! / Math.max(ns.getServer(target).moneyAvailable!, 1)
            ));

            const [g, _] = deploy(ns, deployable, getScript('g'), g_threads, [target], true);
            ns.print(`Deployed ${g}/${g_threads} grow threads`);

            if (g == -1) exit(ns, "Unable to run grow");
            if (g > 0) await ns.sleep(ns.getGrowTime(target) + SCRIPT_MARGIN);

            if (!await weaken(ns, target, deployable)) exit(ns, "Unable to run weaken 2");
        }

        const base = ns.getServer(target).moneyAvailable!;
        // hack steals a percent, so we get diminshing returns if we run in multiple times
        const h_threads = Math.floor(flags['p'] / ns.hackAnalyze(target));
        const [h, _] = deploy(ns, deployable, getScript('h'), h_threads, [target], true);
        ns.print(`Deployed ${h}/${h_threads} hack threads`);

        if (h == -1) exit(ns, "Unable to run hack");
        if (h > 0) await ns.sleep(ns.getHackTime(target) + SCRIPT_MARGIN);

        ns.print(`Hacked $${base - ns.getServer(target).moneyAvailable!}`);
    }

    return;
}

async function weaken(ns: NS, target: string, deployable: (string | [string, number])[]) {
    let delta = 0;
    do {
        delta = ns.getServer(target).hackDifficulty! - ns.getServer(target).minDifficulty!;
        const threads = Math.ceil(delta / ns.weakenAnalyze(1));
        const [n, _] = deploy(ns, deployable, getScript('w'), threads, [target]);
        
        if (n == 0) break;
        if (n == -1) return false;

        ns.print(`Deployed ${n}/${threads} weak threads`);
        await ns.sleep(ns.getWeakenTime(target) + SCRIPT_MARGIN);
    } while (delta > 0);

    return true;
}
