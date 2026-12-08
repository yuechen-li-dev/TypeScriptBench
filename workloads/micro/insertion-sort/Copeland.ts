export type CopelandProfile = "Copeland";

export function Run(size: int, seed: int): int {
  const values: MutableArray<int> = MutableArray<int>(size);
  let state: int = seed;
  for (let index: int = 0; index < size; index = index + 1) {
    state = (state * 25173 + 13849) % 65521;
    values[index] = state;
  }

  for (let index: int = 1; index < size; index = index + 1) {
    const value: int = values[index];
    let slot: int = index;
    while (slot > 0 && values[slot - 1] > value) {
      values[slot] = values[slot - 1];
      slot = slot - 1;
    }
    values[slot] = value;
  }

  let digest: int = 0;
  for (let index: int = 0; index < size; index = index + 1) {
    digest = (digest + values[index] * (index % 97 + 1)) % 1000003;
  }
  return digest;
}
