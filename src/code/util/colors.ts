export enum Color {
    RED, CYAN, GREEN, PINK, WHITE, YELLOW, NONE
}

export function toRed(str: string) {
    return '\u001b[31m' + str + '\u001b[0m';
}

export function toCyan(str: string) {
    return '\x1b[36m' + str + '\x1b[0m';
}

export function toGreen(str: string) {
    return '\u001b[32m' + str + '\u001b[0m';
}

export function toPink(str: string) {
    return '\u001b[35m' + str + '\u001b[0m';
}

export function toWhite(str: string) {
    return '\u001b[37m' + str + '\u001b[0m';
}

export function toYellow(str: string) {
    return '\u001b[33m' + str + '\u001b[0m';
}

export function toColor(str: string, code: string) {
    return `\u001b[${code}m` + str + '\u001b[0m';
}

export function removeColor(str: string) {
    return str.replaceAll(/[\u001b\x1b]\[[0-9;]+m/g, '');
}

export function applyColor(str: string, c: Color) {
    switch (c) {
        case Color.RED: return toRed(str);
        case Color.CYAN: return toCyan(str);
        case Color.GREEN: return toGreen(str);
        case Color.PINK: return toPink(str);
        case Color.WHITE: return toWhite(str);
        case Color.YELLOW: return toYellow(str);
        case Color.NONE: return removeColor(str);
    }
}

export function colorValid(str: string, valid: boolean) {
    if (valid) return toGreen(str);
    return toRed(str);
}

export function trueStrLen(str: string) {
    return [...str.replaceAll(/[\u001b\x1b]\[[0-9;]+m/g, '')].length;
}
