import { NS } from "@ns";

export async function main(ns: NS) {
    // ns.disableLog('ALL');
    while (true) {
        const res = await ns.dnet.phishingAttack();
        // ns.print(`${res.success ? 'SUCCESS' : 'FAIL'} ${res.code} ${res.message}`);
    }
}
