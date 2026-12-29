export function traderI(data: number[]): number {
    let profit = 0;
    let min = data[0];
    for (let i = 1; i < data.length; i++) {
        const n = data[i];
        profit = Math.max(profit, n - min);
        if (n < min) min = n;
    }
    
    return profit;
}