export function arrayJumpingGameI(data: number[]): number {
    let dist = data[0];
    for (let i = 0; i < data.length; i++) {
        if (i > dist) return 0;

        dist = Math.max(i + data[i], dist);
        if (dist > data.length) break;
    }

    return 1;
}

export function arrayJumpingGameII(data: number[]): number {
    let steps = 1;
    for (let i = 0; i < data.length;) {
        const currentDist = i + data[i];

        if (currentDist >= data.length - 1) break;

        let bestDist = 0;
        let bestInd = 0;
        for (let j = i + 1; j < currentDist + 1; j++) {
            const nextDist = j + data[j];
            if (nextDist > bestDist && nextDist > currentDist) {
                bestDist = nextDist;
                bestInd = j;
            }
        }

        if (bestInd == 0) return 0;
        steps++;
        i = bestInd;
    }

    return steps;
}