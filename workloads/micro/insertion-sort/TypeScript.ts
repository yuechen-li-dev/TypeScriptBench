function Run(size: number, seed: number): number {
  const values: number[] = new Array<number>(size).fill(0);
  let state: number = seed;
  for (let index: number = 0; index < size; index = index + 1) {
    state = (state * 25173 + 13849) % 65521;
    values[index] = state;
  }

  for (let index: number = 1; index < size; index = index + 1) {
    const value: number = values[index];
    let slot: number = index;
    while (slot > 0 && values[slot - 1] > value) {
      values[slot] = values[slot - 1];
      slot = slot - 1;
    }
    values[slot] = value;
  }

  let digest: number = 0;
  for (let index: number = 0; index < size; index = index + 1) {
    digest = (digest + values[index] * (index % 97 + 1)) % 1000003;
  }
  return digest;
}
