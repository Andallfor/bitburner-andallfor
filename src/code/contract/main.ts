import { CodingContractName, NS } from "@ns";
import { allServersString, exit } from "../util/util";
import { arrayJumpingGameI, arrayJumpingGameII } from "./arrayJumping";
import { compressionI, compressionII } from "./compression";
import { encryptionI, encryptionII } from "./encryption";
import { generateIpAddress, largestPrimeFactor, maxSubarray, spiralizeMatrix, squareRoot } from "./misc";
import { traderI } from "./stockTrader";
import { sumI } from "./sum";

const solutions: Record<string, (data: any) => any> = {
    'Array Jumping Game': arrayJumpingGameI,
    'Square Root': squareRoot,
    'Compression I: RLE Compression': compressionI,
    'Compression II: LZ Decompression': compressionII,
    'Encryption I: Caesar Cipher': encryptionI,
    'Encryption II: Vigenère Cipher': encryptionII,
    'Array Jumping Game II': arrayJumpingGameII,
    'Spiralize Matrix': spiralizeMatrix,
    'Generate IP Addresses': generateIpAddress,
    'Subarray with Maximum Sum': maxSubarray,
    'Find Largest Prime Factor': largestPrimeFactor,
    'Algorithmic Stock Trader I': traderI,
    // 'Total Ways to Sum': sumI,
};

function help(ns: NS) {
    ns.tprintf(`\
Automatically finds and completes contracts.
Currently provides solutions for:
${Object.keys(solutions).map(x => `- ${x}\n`).join('')}
Usage: cct [-u] [-c]
Flags:
    Name        Type        Default         Description
    -u          string      ''              If defined, script will only test the provided contract name (assuming that it has a solution defined). If defined as value 'all', script will test all defined contracts.
    -c          bool        false           Clears all contracts on home.
`);
    ns.exit();
}

export async function main(ns: NS) {
    const flags = ns.flags([
        ['u', ''], // unit test
        ['c', false], // clear all contracts on home
        ['help', false],
    ]);

    if (flags['help']) help(ns);
    
    const u = flags['u'] as string;
    if (flags['c']) {
        const contracts = ns.ls('home', '.cct');
        contracts.forEach(x => ns.rm(x));
    } else if (u.length != 0) {
        for (const [name, func] of Object.entries(solutions)) {
            if (u != 'all' && !name.toLowerCase().includes(u.toLowerCase())) continue;

            let success = true;
            for (let i = 0; i < 50; i++) {
                const contract = ns.codingcontract.createDummyContract(name as CodingContractName);
                if (!contract) exit(ns, `Could not create contract with name ${name}`);

                const inp = ns.codingcontract.getData(contract!);
                const guess = func(inp);
                const result = ns.codingcontract.attempt(guess, contract!);

                if (result.length == 0) {
                    success = false;
                    ns.tprintf(`${name} -- ${inp} -> guess ${guess}`);
                    break;
                }
            }

            ns.tprintf(`${name}: ${success ? '\u001b[32mSUCCESS' : '\u001b[31mFAILURE'}\u001b[0m`);
        }
    } else {
        // server, file
        let contracts: [string, string][] = [];
        allServersString(ns).forEach(x => {
            const c = ns.ls(x, '.cct');
            if (c.length > 0) contracts = contracts.concat(c.map(y => [x, y]));
        });

        contracts.forEach(([server, file]) => {
            const ct = ns.codingcontract.getContractType(file, server);
            if (ct in solutions) {
                const data = ns.codingcontract.getData(file, server);
                const reward = ns.codingcontract.attempt(solutions[ct](data), file, server);

                if (reward.length == 0) ns.tprintf(`ERROR: Failed contract "${ct}"`);
                else ns.tprintf(`(${ct}) ` + reward);
            } else ns.tprintf(`INFO: No solution exists for ${ct} (${server})`);
        });
    }
}
