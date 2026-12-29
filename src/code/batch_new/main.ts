import { NS } from '@ns';
import { exit, hash } from '../util/util';
import { BATCH_STEP_MS, DESYNC_CHECK_FREQ } from './constants';

function help(ns: NS) {
    ns.tprintf(`\
HGW batching script. Prefer to batch a single target a time. See also batch-stats.
WARN: This doesn't check viability, so you should confirm sufficient RAM beforehand.

Usage: batch <server> <percent> [-n -1]

Flags
    Name        Type        Default     Description
    server      String                  Target server
    percent     String                  Percent to hack
    -n          Number      -1          Total number of batches to run. -1 for infinite.
`);
    ns.exit();
}

export async function main(ns: NS) {
    if (!ns.fileExists('Formulas.exe')) exit(ns, 'Script requires Formulas.exe');
    const fm = ns.formulas.hacking;
    
    const flags = ns.flags([
        ['help', false],
        ['n', -1]
    ]);
    
    if (flags['help']) help(ns);

    const target = (flags['_'] as string[])[0];
    const percent = Number((flags['_'] as string[])[1]);
    const maxIter = (flags['n'] as number == -1) ? Number.MAX_SAFE_INTEGER : flags['n'] as number;
    const port = Math.abs(hash(target)) % 65536;

    // align to BATCH_STEP_MS for ease
    await ns.sleep(BATCH_STEP_MS - Date.now() % BATCH_STEP_MS);
    for (let iter = 0; iter < maxIter; iter++) { // Number.MAX_VALUE is like 10^308 so no overflow
        if (iter % DESYNC_CHECK_FREQ == 0) {
            
        } else {
            
        }
        
        // ns.port.getHandle()

        await ns.sleep(BATCH_STEP_MS * 3);
        
        
        
    }
}