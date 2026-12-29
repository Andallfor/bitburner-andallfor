import { NS } from "@ns";
import { exit, pad } from "../util/util";

function help(ns: NS) {
    ns.tprintf(`\
Utility function for managing personal servers.

Usage: server <ls, buy, mv, rm> ...args
       server ls
       server buy <level> [-s server] [-c count] [--simulated]
       server mv <server> <new name>
       server rm <server>

server buy
Upgrade or purchase one or more servers such that they all become the target level.
If -s is not provided, will choose the cheapest server (i.e. the one with highest level below the desired level).

Flags
    Name            Type    Default     Description
    level           Int                 Desired level
    -s              String  ''          If provided, only affect the provided server. Mutually exclusive with -c
    -c              Int     1           Upgrade/buy servers such that we end up with c additional servers at desired level
    --confirm       Flag    False       Must be provided to actually purchase/upgrade servers
`);
    ns.exit();
}

export async function main(ns: NS) {
    const flags = ns.flags([
        ['s', ''],
        ['c', 1],
        ['confirm', false],
        ['help', false]
    ]);

    if (flags['help']) help(ns);

    const args = flags['_'] as string[];
    const action = args[0];

    if (action == 'ls') ls(ns)
    else if (action == 'buy') buy(ns, Number(args[1]), flags['s'], flags['c'], !flags['confirm'])
    else if (action == 'mv') mv(ns, args[1], args[2]);
    else if (action == 'rm') rm(ns, args[1]);
    else help(ns);
}

function ls(ns: NS) {
    const servers: [string, number][] = ns.cloud.getServerNames().map(x => [x, Math.log2(ns.getServerMaxRam(x))]);
    servers.sort((a, b) => b[1] - a[1]);

    const max = servers.reduce((acc, x) => acc + 2 ** x[1], 0);
    ns.tprintf(`Servers (${ns.cloud.getServerNames().length}/${ns.cloud.getServerLimit()}) with total RAM = ${ns.format.ram(max)}`);

    const ramMax = Math.log2(ns.cloud.getRamLimit());
    const o = servers.reduce((acc, x) => Math.max(x[0].length, acc), 0) + 2;
    for (const [server, ram] of servers) {
        ns.tprintf(`${pad(server, o)} ${ram}/${ramMax} (${ns.format.ram(2 ** ram)})`);
    }
}

function buy(ns: NS, level: number, targetServer: string, count: number, simulated: boolean) {
    if (count <= 0) exit(ns, `Invalid count parameter ${count}`);
    if (isNaN(level) || level <= 0 || level > Math.log2(ns.cloud.getRamLimit())) exit(ns, `Invalid level parameter ${level} (must be in [1, ${Math.log2(ns.cloud.getRamLimit())}])`)
    if (targetServer != '' && count != 1) exit(ns, "Options -s and -c are mutually exclusive");

    let servers: [string, number][] = [];
    if (targetServer == '') {
        servers = (ns.cloud.getServerNames()
            .map(x => [x, Math.log2(ns.getServerMaxRam(x))]) as [string, number][])
            .filter(x => x[1] < level);
        servers.sort((a, b) => b[1] - a[1]);
        servers = servers.slice(0, count);

        // not enough servers to upgrade; need to buy some
        const toBuy = Math.min(count - servers.length, ns.cloud.getServerLimit() - ns.cloud.getServerNames().length);
        for (let i = 0; i < toBuy; i++) servers.push(['', 0]);
    } else {
        if (ns.cloud.getServerLimit() == ns.cloud.getServerNames().length) exit(ns, `Cannot purchase new server ${targetServer} due to being at max capacity`);
        servers.push([targetServer, ns.serverExists(targetServer) ? Math.log2(ns.getServerMaxRam(targetServer)) : 0]);
    }

    const totalCost = servers.reduce((acc, x) => acc + (x[1] == 0 ? ns.cloud.getServerCost(2 ** level) : ns.cloud.getServerUpgradeCost(x[0], 2 ** level)), 0);
    if (simulated) {
        const upgrades = servers.filter(x => x[1] != 0);
        const upgradeCost = upgrades.reduce((acc, x) => acc + ns.cloud.getServerUpgradeCost(x[0], 2 ** level), 0);

        const purchases = servers.filter(x => x[1] == 0);
        const purchaseCost = ns.cloud.getServerCost(2 ** level) * purchases.length;

        ns.tprintf(`Operation would upgrade ${upgrades.length} (${ns.format.money(upgradeCost)}) servers and purchase ${purchases.length} (${ns.format.money(purchaseCost)}) additional servers for total ${ns.format.money(totalCost)}`);
        const currentRam = ns.cloud.getServerNames().reduce((acc, x) => acc + ns.getServerMaxRam(x), 0);
        const addedRam = upgrades.reduce((acc, x) => acc + (2 ** level - ns.getServerMaxRam(x[0])), 0) + (2 ** level * purchases.length);
        ns.tprintf(`Increases RAM by ${ns.format.ram(addedRam)} (${ns.format.ram(currentRam)} -> ${ns.format.ram(currentRam + addedRam)})`);
        
        if (upgrades.length > 0) {
            ns.tprintf('\nUpgrades:')
            const o = upgrades.reduce((acc, x) => Math.max(acc, x[0].length), 0) + 2;
            for (const [server, ram] of upgrades) ns.tprintf(`${pad(server, o)} ${ram} -> ${level} for ${ns.format.money(ns.cloud.getServerUpgradeCost(server, 2 ** level))}`);
        }
    } else {
        if (totalCost > ns.getPlayer().money) exit(ns, `Not enough money to upgrade/purchase servers (need ${ns.format.money(totalCost)})`);

        for (let [server, ram] of servers) {
            if (ram == 0) { // purchase new server
                const names = new Set(ns.cloud.getServerNames());
                let name = server;

                if (name == '') { // automatic name s0 -> s<max>
                    const max = ns.cloud.getServerLimit();
                    for (let i = 0; i < max && (name == '' || names.has(name)); i++) name = `s${i}`;
                }

                ns.cloud.purchaseServer(name, 2 ** level);
            } else ns.cloud.upgradeServer(server, 2 ** level);
        }
    }
}

function mv(ns: NS, from: string, to: string) {
    if (!from || !to) help(ns);
    if (!ns.serverExists(from)) exit(ns, `Server ${from} does not exist`);
    if (to.length == 0 || ns.serverExists(to)) exit(ns, `New name ${to} is not valid`);

    if (!ns.cloud.renameServer(from, to)) exit(ns, `Could not rename server ${from} to ${to}`);
    else ns.tprintf(`${from} -> ${to}`);
}

function rm(ns: NS, server: string) {
    if (!server) help(ns);
    if (!ns.serverExists(server)) exit(ns, `Server ${server} does not exist`);
    if (!ns.cloud.deleteServer(server)) exit(ns, `Could not delete ${server}`);
}

