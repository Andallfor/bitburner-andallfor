export function squareRoot(data: bigint): bigint {
    const abs = (x: bigint) => x < 0 ? x * -1n : x;

    let x = data / 2n;
    for (let i = 0; i < 350; i++) {
         x = (x + data / x) / 2n;
    }

    const xx = abs(data - x * x);
    const x1 = abs(data - (x + 1n) * (x + 1n));

    return (xx < x1 ? x : (x + 1n));
}

export function spiralizeMatrix(data: number[][]): number[] {
    const dirs = [[1, 0], [0, -1], [-1, 0], [0, 1]]; // x, y
    const visited: number[] = [];

    const out: number[] = [];

    function inBounds(x: number, y: number) { return x >= 0 && y >= 0 && x < data[0].length && y < data.length; }
    function hash(x: number, y: number) { return x * data.length + y; }
    function move(x: number, y: number, dirInd: number) { return [x + dirs[dirInd][0], y + dirs[dirInd][1]]; }

    let x = 0;
    let y = 0;
    let dirInd = 0;
    while (true) {
        out.push(data[y][x]);
        visited.push(hash(x, y));

        let [nx, ny] = move(x, y, dirInd);

        // check if we can move
        if (visited.includes(hash(nx, ny)) || !inBounds(nx, ny)) {
            let blocked = true;
            // get open direction
            for (let i = 0; i < dirs.length; i++) {
                let [fx, fy] = move(x, y, i);
                if (!visited.includes(hash(fx, fy)) && inBounds(fx, fy)) {
                    blocked = false;
                    dirInd = i;

                    x = fx;
                    y = fy;

                    break;
                }
            }

            // we are blocked, which means weve fully spiraled so quit
            if (blocked) break;
        } else {
            x = nx;
            y = ny;
        }
    }

    return out;
}

export function maxSubarray(data: number[]): number {
    let max: number = 0;
    let sum: number = 0;
    for (const n of data) {
        if (sum < 0) sum = n;
        else sum += n;

        max = Math.max(max, sum);
    }
    
    return max;
}

export function largestPrimeFactor(data: number): number {
    // trial division (https://en.wikipedia.org/wiki/Trial_division)
    let largestPrime = 1;
    
    while (data % 2 == 0) {
        largestPrime = 2;
        data /= 2;
    }
    
    let p = 3;
    while (p * p <= data) {
        while (data % p == 0) {
            largestPrime = p;
            data /= p;
        }
        
        p += 2;
    }

    return Math.max(data, largestPrime);
}

export function generateIpAddress(str: string): string[] {
    // each octet can only be of length 1-3
    // since each IP address must have 4 components,
    // there are a total of 81 unique block length combinations (3^4)
    // this is a small enough set that we can just check every single one

    // the component lengths
    const inds = [1, 1, 1, 1];

    const out: string[] = [];
    while (true) {
        // get the next component lengths we should look at
        // [1, 1, 1, 3]++ -> [1, 1, 2, 1] (we increment each block until we reach the end)
        let atEnd = false;
        inds[inds.length - 1]++;
        for (let i = inds.length - 1; i >= 0; i--) {
            if (inds[i] == 4) {
                inds[i] = 1;
                if (i - 1 >= 0) inds[i - 1]++;
                else atEnd = true;
            }
        }

        if (atEnd) break;
        const sum = inds[0] + inds[1] + inds[2] + inds[3];
        if (sum != str.length) continue;

        // now check if the generate blocks are valid
        let isValid = true;
        let j = 0;
        let fmt: number[] = [];
        for (let i = 0; i < 4 && isValid; i++) {
            const s = str.substring(j, j + inds[i]);
            const n = Number(s);
            if (s.charAt(0) == '0' && n != 0) isValid = false;
            if (n > 255) isValid = false;

            j += inds[i];
            fmt.push(n);
        }

        if (isValid) out.push(fmt.join('.'));
    }

    return out;
}
