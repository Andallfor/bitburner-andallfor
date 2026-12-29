export function encryptionI(data: [string, number]): string {
    let [text, shift] = data;
    text = text.toUpperCase();

    let out = '';
    for (let i = 0; i < text.length; i++) {
        if (text[i] == ' ') {
            out += ' ';
            continue;
        }

        let c = (text.charCodeAt(i) - 65 - shift) % 26;
        if (c < 0) c = 26 + c;
        out += String.fromCharCode(c + 65);
    }
    
    return out;
}

export function encryptionII(data: [string, string]): string {
    let [plain, key] = data;

    for (let i = 0; i < Math.ceil(plain.length / key.length); i++) key += key;

    let out = '';
    for (let i = 0; i < plain.length; i++) {
        const row = plain.charCodeAt(i) - 65;
        const col = key.charCodeAt(i) - 65;

        let ind = (col + row) % 26;

        out += String.fromCharCode(65 + ind);
    }

    return out;
}