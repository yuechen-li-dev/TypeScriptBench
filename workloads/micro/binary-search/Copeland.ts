export type CopelandProfile = "Copeland";

export function Run(size: int, seed: int): int {
  const values: MutableArray<int> = MutableArray<int>(4096);
  for (let index: int = 0; index < values.length; index = index + 1) {
    values[index] = index * 3 + seed % 13;
  }

  let state: int = seed;
  let digest: int = 0;
  for (let query: int = 0; query < size; query = query + 1) {
    state = (state * 25173 + 13849) % 65521;
    const key: int = state % 13000;
    let low: int = 0;
    let high: int = values.length;
    while (low < high) {
      const middle: int = Int.Truncate(Float.From(low + high) / 2.0);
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
