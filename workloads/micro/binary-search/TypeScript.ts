function Run(size: number, seed: number): number {
  const values: number[] = new Array<number>(4096).fill(0);
  for (let index: number = 0; index < values.length; index = index + 1) {
    values[index] = index * 3 + seed % 13;
  }

  let state: number = seed;
  let digest: number = 0;
  for (let query: number = 0; query < size; query = query + 1) {
    state = (state * 25173 + 13849) % 65521;
    const key: number = state % 13000;
    let low: number = 0;
    let high: number = values.length;
    while (low < high) {
      const middle: number = Math.floor((low + high) / 2.0);
      if (values[middle] < key) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    digest = (digest + low) % 1000003;
  }
  return digest;
}
