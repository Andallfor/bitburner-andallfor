import { NS } from "@ns";

// hack <target> [additionalMSec] [port]
export async function main(ns: NS) {
    await ns.hack(ns.args[0] as string, { additionalMsec: (ns.args[1] ?? 0) as number });
    if (ns.args[2]) ns.port.getHandle(ns.args[2] as number).write(`H ${Date.now()}`);
}