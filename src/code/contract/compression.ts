export function compressionI(data: string): string {
    let n = 1;
    let last = data[0];
    let out = '';
    for (let i = 1; i < data.length; i++) {
        let c = data[i];
        if (c != last || n == 9) {
            out += `${n}${last}`;

            last = c;
            n = 0;
        }

        n++;
    }
    out += `${n}${data[data.length - 1]}`;

    return out;
}

export function compressionII(data: string): string {
    let out = '';
    let isTypeOne = true;
    for (let i = 0; i < data.length;) {
        const L = Number(data[i++]);
        if (L == 0) {
            isTypeOne = !isTypeOne
            continue;
        }

        const cur = i;
        if (!isTypeOne) {
            const offset = Number(data[i]);
            const len = out.length;
            for (let j = 0; j < L; j++) out += out[len - offset + j];
            i++;
        } else {
            for (; i < cur + L; i++) out += data[i];
        }

        isTypeOne = !isTypeOne;
    }

    return out;
}