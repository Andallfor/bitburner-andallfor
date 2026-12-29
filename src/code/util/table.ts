import { applyColor, Color, trueStrLen } from "./colors";
import { pad } from "./util";

export class TableHeader<T> {
    public header: string;
    public formatter: (v: T) => string;
    public color?: (v: T) => Color
    
    constructor(header: string, formatter: (v: T) => string, color: ((v: T) => Color) | undefined = undefined) {
        this.header = header;
        this.formatter = formatter;
        this.color = color;
    }
}

export class Table {
    public header: TableHeader<any>[] = [];
    public rows: any[][] = [];

    public constructor(h: TableHeader<any>[]) {
        this.header = h;
    }

    public getColumnIndex(header: string) { return this.header.findIndex(x => x.header == header); }
    public sort<T>(column: number, sort: (a: T, b: T) => number) { this.rows.sort((a, b) => sort(a[column], b[column])); }

    public print(): string {
        const header = this.header.map((x, i) => `${i} ${x.header}`);
        const body = this.rows.map(row => row.map((c, i) => {
            const s = this.header[i].formatter(c);
            return this.header[i].color ? applyColor(s, this.header[i].color!(c)) : s;
        }));

        const length: number[] = header.map(x => trueStrLen(x));
        body.forEach(line => {
            // assumes all lines (and header) have same length
            for (let i = 0; i < line.length; i++) length[i] = Math.max(length[i], trueStrLen(line[i]));
        });

        let out = this.printLine(header, length) + '\n├';
        for (let i = 0; i < header.length; i++) {
            out += '─'.repeat(length[i] + 2) + (i == header.length - 1 ? '┤' : '┼');
        }
        out += '\n';
        for (let i = 0; i < body.length; i++) out += this.printLine(body[i], length) + '\n';

        return out;
    }

    private printLine(line: string[], length: number[]) {
        let out = '│';
        for (let i = 0; i < line.length; i++) out += ` ${pad(line[i], length[i] + 1)} │`;
        return out;
    }
}
