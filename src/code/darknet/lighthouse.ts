import { DarknetServerDetails, NS } from "@ns";

function exit(ns: NS, s: string) {
    ns.tprintf('ERROR ' + s);
    ns.exit();
}

const SOLVER: Record<string,
    (ns: NS, server: string, detail: DarknetServerDetails) => Promise<string | undefined>
> = {
    'DeskMemo_3.1': (ns, server, detail) => guess(ns, server,
        detail.passwordHint
        .split(' ')
        .filter(x => x.length == detail.passwordLength)
        .filter(x => !isNaN(Number(x)))),
    'FreshInstall_1.0': (ns, server, detail) => guess(ns, server,
        ['password', 'admin', '0000', '12345']
        .filter(x => x.length == detail.passwordLength)),
    'ZeroLogon': (ns, server, detail) => guess(ns, server, ['']),
    'Laika4': (ns, server, detail) => guess(ns, server,
        ['fido', 'spot', 'rover', 'max']
        .filter(x => x.length == detail.passwordLength)),
    'CloudBlare(tm)': (ns, server, detail) => guess(ns, server, [
        detail.data
        .split('')
        .filter(x => x.charCodeAt(0) >= 48 && x.charCodeAt(0) <= 57)
        .join('')]),
    'OctantVoxel': octantVoxel,
    'PHP 5.4': php,
    'BellaCuore': bellaCuore,
};

export async function main(ns: NS) {
    const flags = ns.flags([
        ['self-depth', 0],
        ['max-depth', 2],
        ['password', ''],
        ['master-port', -1], // port used to send messages to controller
        ['pw-port', -1], // port used to communicate found pw info
    ]);

    const password = flags['password'] as string;
    const depth = {
        self: flags['self-depth'] as number,
        max: flags['max-depth'] as number };
    const port = {
        master: ns.port.getHandle(flags['master-port'] as number),
        pw: ns.port.getHandle(flags['pw-port'] as number) };
    
    const self = ns.dnet.getServerDetails();
    const hostname = ns.getHostname();
    const pid = ns.getRunningScript()!.pid;
    let fishPid = 0;

    function write_master(type: string, s: string = '') { port.master.write(`LH ${hostname} ${type}\t${s}`); }
    function write_pw_is(target: string, s: string) { port.pw.write(`PW ${target} IS ${s}`); }
    function write_pw_contains(target: string, s: string[]) { port.pw.write(`PW ${target} HAS ${s.join(',')}`); }

    write_master(`START`, pid.toString());
    ns.atExit(() => {
        if (fishPid != 0) ns.kill(fishPid);
        write_master(`END`, pid.toString())
    });

    if (!self.isOnline) return;
    if (!ns.dnet.connectToSession(hostname, password)) exit(ns, `Failed to connect with known password`);

    write_master('ACTION', 'FREE');
    while (ns.dnet.getBlockedRam() > 0) await ns.dnet.memoryReallocation();
    write_master('ACTION', 'IDLE');

    // do phishing attacks with rest of RAM
    const fishScript = '/code/deploy/fish.js';
    fishPid = ns.exec(fishScript, hostname, {
        threads: threadN(ns, hostname, fishScript),
        temporary: true,
    });

    while (true) {
        // TODO: check if we have any new password hints

        // replicate to any new neighbors
        if (depth.self < depth.max) {
            const neighbors = ns.dnet.probe();
            // shuffle to minimize chance of us trying to auth into a server another
            // lighthouse is authing into
            // https://stackoverflow.com/questions/2450954/how-to-randomize-shuffle-a-javascript-array
            for (let i = neighbors.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [neighbors[i], neighbors[j]] = [neighbors[j], neighbors[i]];
            }

            for (const n of neighbors) {
                if (ns.scriptRunning(ns.getScriptName(), n)) continue;
                write_master('AUTH', n);

                const detail = ns.dnet.getServerDetails(n);
                if (!(detail.modelId in SOLVER)) {
                    write_master('AUTH-FAIL', `${n} INCORRECT`);
                    continue;
                }

                write_master('ACTION', 'REPLICATE');
                const pw = await SOLVER[detail.modelId](ns, n, detail);
                if (pw === undefined) {
                    write_master('AUTH-FAIL', `${n} ${
                        ns.dnet.getServerDetails(n).isConnectedToCurrentServer
                            ? 'INCORRECT'
                            : 'DISCONNECT'
                    }`);
                    continue;
                }

                // since auth takes time, another script could've connected alr
                if (ns.scriptRunning(ns.getScriptName(), n)) continue;

                if (threadN(ns, n, ns.getScriptName()) == 0) {
                    ns.tprint(`ERROR Not enough RAM to startup lighthouse on ${n}`)
                    continue;
                }

                ns.scp(ns.getScriptName(), n);
                ns.scp(fishScript, n);
                const pid = ns.exec(ns.getScriptName(), n, {
                    threads: 1,
                    preventDuplicates: true,
                    temporary: true
                },
                    '--self-depth', depth.self + 1,
                    '--max-depth', depth.max,
                    '--password', pw,
                    '--master-port', flags['master-port'],
                    '--pw-port', flags['pw-port']
                );

                if (pid == 0) ns.tprint(`ERROR Could not replicate from ${hostname} to ${n}`);
            }
        }

        // check for cache
        for (const cache of ns.ls(hostname, '.cache')) {
            const reward = ns.dnet.openCache(cache, true);
            write_master('CACHE', reward.message);
        }

        // TODO: check for any new files/scrape passwords

        write_master('ACTION', 'IDLE');
        await ns.dnet.nextMutation();
    }
}

function threadN(ns: NS, server: string, script: string) {
    return Math.floor(
        (ns.getServerMaxRam(server) - ns.getServerUsedRam(server) - ns.dnet.getBlockedRam(server)) / ns.getScriptRam(script)
    );
}

async function guess(ns: NS, server: string, pws: string[]): Promise<string | undefined> {
    for (let i = 0; i < pws.length; i++) {
        const res = await ns.dnet.authenticate(server, pws[i]);
        if (res.data) ns.tprint(`INFO: Received unknown data=${res.data} keys=${Object.keys(res.data).join(',')} values=${Object.values(res.data).join(',')}`)

        if (res.success) return pws[i];
        if (res.code == 401) continue;
        else if (res.code == 408) i--; // timeout; try again
        else if (res.code == 351) break; // server moved; no longer directly connected
        else if (res.code == 503) break; // server is offline
        else ns.tprint(`ERROR: auth yielded unknown code ${res.code} s=${server}`);
    }

    return undefined;
}

async function octantVoxel(ns: NS, server: string, detail: DarknetServerDetails) {
    const [_base, n] = detail.data.split(',');
    let base = Number(_base);

    let out = 0;
    let baseOffset = 1;
    for (let i = n.length - 1; i >= 0; i--) {
        out += Number(n[i]) * baseOffset;
        baseOffset *= base;
    }

    return guess(ns, server, [out.toString()]);
}

async function php(ns: NS, server: string, detail: DarknetServerDetails) {
    // https://stackoverflow.com/questions/9960908/permutations-in-javascript
    const permutation = detail.data.split('');
    const length = permutation.length;
    let result = [permutation.slice()];
    let c = new Array(length).fill(0);
    let i = 1, k, p;
  
    while (i < length) {
        if (c[i] < i) {
            k = i % 2 && c[i];
            p = permutation[i];
            permutation[i] = permutation[k];
            permutation[k] = p;
            c[i]++;
            i = 1;
            result.push(permutation.slice());
        } else {
            c[i] = 0;
            i++;
        }
    }

    return guess(ns, server, result.map(x => x.join('')));
}

async function bellaCuore(ns: NS, server: string, detail: DarknetServerDetails) {
    const values: Record<string, number> = {
        'I': 1, 'V': 5, 'X': 10, 'L': 50, 'C': 100, 'D': 500 };

    let sum = 0;
    let last = 0;
    for (let i = detail.data.length - 1; i >= 0; i--) {
        const cur = values[detail.data[i]];
        sum += (cur < last ? -1 : 1) * cur;
        last = cur;
    }

    return guess(ns, server, [sum.toString()]);
}
