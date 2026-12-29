import { NS } from "@ns";
import { allDeployableServers, deploy, exit } from "../util/util";

/** Deploy target file across all servers */
export async function main(ns: NS) {
    const flags = ns.flags([
        ['help', false],
        ['c', -1],
        ['s', 64],
        ['no-compress', false],
    ]);
    
    if (flags['help']) {
        ns.tprint(`
Deploy and run file across all servers with given total number of threads. Note that threads may be split across multiple instances.

Usage: deploy <file> [-c -1] [-s 64] [--no-compress] args...
Flags:
    Name           Type    Default     Description
    -c             Int     -1          Instances to run; -1 if to run as many as possible
    -s             Int     64          Amount of RAM on home server to leave free
    --no-compress  Flag    False       If true, try and fill up smaller servers first (more thread fragmentation).
`);
        return;
    }

    const count = flags['c'] as number;
    const file = (flags['_'] as string[])[0] ?? '';
    const args = (flags['_'] as string[]).slice(1);

    if (!ns.fileExists(file)) exit(ns, `Could not find file ${file}`);

    const deployable: (string | [string, number])[] = allDeployableServers(ns, flags['s'] > 0).map(x => (x == 'home')
        ? [x, flags['s'] as number]
        : x);
    const [n, pids] = deploy(ns, deployable, file, count, args, !flags['no-compress']);
    ns.tprintf(`Deployed ${n} threads of ${file} across ${pids.length} instances with args=${args}`);

    return;
}