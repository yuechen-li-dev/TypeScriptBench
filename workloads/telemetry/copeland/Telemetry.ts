export type CopelandProfile = "Copeland";

record Reading {
    sensor: int;
    value: int;
}

export function Telemetry(rows: int, seed: int): int {
    const counts: MutableArray<int> = MutableArray<int>(8);
    const totals: MutableArray<int> = MutableArray<int>(8);
    let state: int = seed;

    for (let index: int = 0; index < rows; index = index + 1) {
        state = (state * 25173 + 13849) % 65521;
        const sensor: int = state % 8;
        state = (state * 25173 + 13849) % 65521;
        const reading: Reading = { sensor: sensor, value: state % 401 - 200 };
        counts[reading.sensor] = counts[reading.sensor] + 1;
        totals[reading.sensor] = totals[reading.sensor] + reading.value;
    }

    let digest: int = 0;
    for (let sensor: int = 0; sensor < 8; sensor = sensor + 1) {
        digest = (digest * 1013 + counts[sensor]) % 1000003;
        const total: int = (totals[sensor] % 1000003 + 1000003) % 1000003;
        digest = (digest * 1013 + total) % 1000003;
    }
    return digest;
}
