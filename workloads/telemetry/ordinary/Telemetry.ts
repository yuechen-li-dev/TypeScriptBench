interface Reading {
  sensor: number;
  value: number;
}

function Run(rows: number, seed: number): number {
  const counts: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  const totals: number[] = [0, 0, 0, 0, 0, 0, 0, 0];
  let state = seed;

  for (let index = 0; index < rows; index += 1) {
    state = (state * 25173 + 13849) % 65521;
    const sensor = state % 8;
    state = (state * 25173 + 13849) % 65521;
    const reading: Reading = { sensor: sensor, value: state % 401 - 200 };
    counts[reading.sensor] = counts[reading.sensor] + 1;
    totals[reading.sensor] = totals[reading.sensor] + reading.value;
  }

  let digest = 0;
  for (let sensor = 0; sensor < 8; sensor += 1) {
    digest = (digest * 1013 + counts[sensor]) % 1000003;
    const total = (totals[sensor] % 1000003 + 1000003) % 1000003;
    digest = (digest * 1013 + total) % 1000003;
  }
  return digest;
}
