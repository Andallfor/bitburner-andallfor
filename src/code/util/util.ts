import { NS, Server } from "@ns";
import { trueStrLen } from "./colors";

/** Get all servers on map (as Server object) */
export function allServers(ns: NS): Server[] {
    return allServersString(ns).map((s) => ns.getServer(s));
}

/** Get all servers that can be hacked */
export function allHackableServers(ns: NS): string[] {
    return allServersString(ns).filter((server: string) => 
        ns.hasRootAccess(server) &&
        ns.getServerRequiredHackingLevel(server) <= ns.getHackingLevel() &&
        ns.hackAnalyzeChance(server) != 0 &&
        ns.getServerMaxMoney(server) != 0);
}

/** Get all servers that we can run code on (excluding home) */
export function allDeployableServers(ns: NS, includeHome = false): string[] {
    return allServersString(ns).filter((server: string) => 
        ns.hasRootAccess(server) &&
        (includeHome ? true : server != 'home') &&
        ns.getServerMaxRam(server) > 0);
}

/** Get all servers on map */
export function allServersString(ns: NS): string[] {
    const visited: string[] = [];
    const frontier: string[] = ['home'];

    while (frontier.length > 0) {
        const s = frontier.pop()!;
        const next: string[] = ns.scan(s);
        visited.push(s);
        next.forEach((server) => {
            if (visited.includes(server)) return;
            frontier.push(server);
        })
    }
    return visited;
}

export type scriptType = 'h' | 'w' | 'g' | 's';
export function getScript(attack: scriptType) {
    switch (attack) {
        case 'h': return '/code/deploy/hack.js';
        case 'w': return '/code/deploy/weak.js';
        case 'g': return '/code/deploy/grow.js';
        case 's': return '/code/deploy/share.js';
    }
}

export function getRam(ns: NS, attack: scriptType) {
    return ns.getScriptRam(getScript(attack));
}

// https://stackoverflow.com/questions/19700283/how-to-convert-time-in-milliseconds-to-hours-min-sec-format-in-javascript
export function msToTime(ms: number) {
  let seconds = Number((ms / 1000).toFixed(1));
  let minutes = Number((ms / (1000 * 60)).toFixed(1));
  let hours = Number((ms / (1000 * 60 * 60)).toFixed(1));
  let days = (ms / (1000 * 60 * 60 * 24)).toFixed(1);
  if (seconds < 60) return seconds + " Sec";
  else if (minutes < 60) return minutes + " Min";
  else if (hours < 24) return hours + " Hrs";
  else return days + " Days"
}

/** [server, threads] -> [number of threads, script pids[]] */
export function run(ns: NS, data: [string, number][], file: string, args: string[] = []): [number, number[]] {
    const pids: number[] = [];
    let n = 0;

    data.forEach(([server, threads]) => {
        if (threads <= 0) return;

        ns.scp(file, server);
        const pid = ns.exec(file, server, threads, ...args);
        if (pid != 0) {
            pids.push(pid);
            n += threads;
        }
    });

  return [n, pids];
}

export function pad(str: string, length: number) {
  const baseLen = trueStrLen(str);
  for (let i = 1; i < length - baseLen; i++) str += ' ';
  return str;
}

export function toPercent(n: number, d = 0) {
  return (n * 100).toFixed(d) + '%';
}

export function exit(ns: NS, str: string) {
    ns.tprint("ERROR " + str);
    ns.exit();
}

/** How many instances of file can we run on server? */
export function runnable(ns: NS, server: string, file: string, margin: number = 0) {
    if (!ns.fileExists(file) || !ns.serverExists(server)) return 0;
    margin = Math.max(0, margin);
    return Math.max(Math.floor((ns.getServerMaxRam(server) - ns.getServerUsedRam(server) - margin) / ns.getScriptRam(file)), 0);
}

export function runnable_s(ns: NS, servers: string[], file: string, margin: number = 0) {
    return servers.map(x => runnable(ns, x, file, margin));
}

/**
 * Deploy <count> instances of <file> to <servers>. Prefers to fill up smaller servers.
 * 
 * @param ns 
 * @param servers Servers to deploy to. If tuple, 2nd is margin/amount of RAM to ignore
 * @param file File to run
 * @param count Total instances of file to deploy. -1 to deploy as much as possible
 * @param args Additional args to pass to each deployed instance
 * @param compress if true, fill up larger first
 * @returns [number of deployed instances, script PIDS[]]. [-1, []] on error
 */
export function deploy(ns: NS,
    servers: (string | [string, number])[], file: string, count: number,
    args: string[] = [], compress: boolean = false
): [number, number[]] {
    if (!ns.fileExists(file)) return [-1, []];
    if (count == 0) return [0, []];

    // name, # threads
    const c: [string, number][] = servers.map(s => typeof s == 'string'
        ? [s, runnable(ns, s, file, 0)]
        : [s[0], runnable(ns, s[0], file, s[1])]
    )
    c.sort((a, b) => compress ? (b[1] - a[1]) : (a[1] - b[1]));

    let deployed = 0;
    let pids: number[] = [];
    for (const [server, threads] of c) {
        const n = (count == -1) ? threads : Math.min(threads, count - deployed);
        if (n == 0) continue;

        ns.scp(file, server);
        pids.push(ns.exec(file, server, {
            threads: n,
            temporary: true,
        }, ...args));

        deployed += n;
        if (count != -1 && deployed >= count) break;
    }

    return [deployed, pids];
}

/**
 * Return the total number of instances of file we could deploy
 * Same semantics as `deploy`
 */
export function deployableInstanceCount(ns: NS, servers: (string | [string, number])[], file: string) {
    if (!ns.fileExists(file)) return -1;
    return servers.reduce((acc, x) => acc + ((typeof x == 'string')
        ? runnable(ns, x, file, 0)
        : runnable(ns, x[0], file, x[1])
    ), 0);
}

/** https://stackoverflow.com/questions/7616461/generate-a-hash-from-string-in-javascript */
export function hash(s: string): number {
    let hash = 0;
    for (const char of s) {
        hash = (hash << 5) - hash + char.charCodeAt(0);
        hash |= 0; // Constrain to 32bit integer
    }

    return hash;
}