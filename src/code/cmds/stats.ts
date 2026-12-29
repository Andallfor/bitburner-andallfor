import { NS } from "@ns";
import { allServersString, exit, msToTime } from "code/util/util";
import { Color, toGreen } from "../util/colors";
import { Table, TableHeader } from "../util/table";

function help(ns: NS) {
    ns.tprintf(`\
Print assorted statistics regarding external servers (incl. personal).

Usage: stats [server] [-f <hack, deploy>] [-s <col index, name>]
Flags:
    Name    Type            Description
    server  String          Name of server to analyze
    -f      String          Filter to apply
                                hack   - only servers that are hackable and have non-zero max money
                                deploy - only servers that are deployable (have root access and non-zero RAM)
    -s      String/Number   Sort referenced column (index or name) in descending order
`);
    ns.exit();
}

export async function main(ns: NS) {
    const flags = ns.flags([
        ['f', ''],
        ['s', 'Max Money'],
        ['help', false]
    ]);

    if (flags['help']) help(ns);

    // if argument is provided, only examine that server
    const servers: string[] = [];
    if ((flags['_'] as string[]).length != 0) {
        const t = (flags['_'] as string[])[0];
        if (ns.serverExists(t)) servers.push(t);
        else exit(ns, "Server does not exist");
    } else servers.push(...allServersString(ns));

    const table: Table = new Table([
        new TableHeader<string>('Name', (s) => s, (s) => (s == 'home')
            ? Color.WHITE
            : ns.getServer(s).purchasedByPlayer ? Color.CYAN : Color.NONE
        ),
        new TableHeader<number>('RAM', ns.format.ram),
        new TableHeader<number>('Max Money', ns.format.money),
        new TableHeader<number>('Cur. Money', ns.format.money),
        new TableHeader<number>('Growth', ns.format.number),
        new TableHeader<number>('Min Sec.', ns.format.number),
        new TableHeader<number>('Cur. Sec.', ns.format.number),
        new TableHeader<number>('Req. Level', ns.format.number),
        new TableHeader<number>('Hack Chance', ns.format.percent),
        new TableHeader<number>('Hack Time', msToTime),
        new TableHeader<number>('Grow Time', msToTime),
        new TableHeader<number>('Weak Time', msToTime),
    ]);

    const filter = flags['f'];
    const playerHackLevel = ns.getPlayer().skills.hacking;
    for (const s of servers) {
        const server = ns.getServer(s);

        if (filter == 'hack' && (
            (server.requiredHackingSkill ?? 0) > playerHackLevel ||
            (server.moneyMax ?? 0) == 0 ||
            ns.hackAnalyzeChance(s) == 0
        )) continue;
        else if (filter == 'deploy' && (!server.hasAdminRights || server.maxRam == 0)) continue;

        table.rows.push([
            s,
            server.maxRam,
            server.moneyMax ?? 0,
            server.moneyAvailable ?? 0,
            server.serverGrowth ?? 0,
            server.minDifficulty ?? 0,
            server.hackDifficulty ?? 0,
            server.requiredHackingSkill ?? 0,
            ns.hackAnalyzeChance(s),
            ns.getHackTime(s),
            ns.getGrowTime(s),
            ns.getWeakenTime(s)
        ])
    }

    let sortInd = Number(flags['s']);
    if (isNaN(sortInd)) {
        sortInd = table.getColumnIndex(flags['s']);
        if (sortInd == -1) exit(ns, `Unknown column ${flags['s']}`);
    }

    if (sortInd >= table.header.length) exit(ns, `Column index ${sortInd} out of bounds (must be in [0,${table.header.length - 1}])`);

    table.sort(sortInd, (a, b) => typeof a == 'string'
        ? (b as string).localeCompare(a as string)
        : ((b as number) - (a as number)));
    table.header[sortInd].header = toGreen(table.header[sortInd].header);

    // cannot do tprintf as ns.format.percent adds % which is interpreted as format
    ns.tprint('\n' + table.print());
}
