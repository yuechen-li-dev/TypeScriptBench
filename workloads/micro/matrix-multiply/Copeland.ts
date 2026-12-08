export type CopelandProfile = "Copeland";

export function Run(size: int, seed: int): int {
  const cells: int = size * size;
  const left: MutableArray<int> = MutableArray<int>(cells);
  const right: MutableArray<int> = MutableArray<int>(cells);
  for (let index: int = 0; index < cells; index = index + 1) {
    left[index] = (index * 7 + seed * 3) % 17 - 8;
    right[index] = (index * 11 + seed * 5) % 19 - 9;
  }

  let digest: int = 0;
  for (let row: int = 0; row < size; row = row + 1) {
    for (let col: int = 0; col < size; col = col + 1) {
      let value: int = 0;
      for (let inner: int = 0; inner < size; inner = inner + 1) {
        value = value + left[row * size + inner] * right[inner * size + col];
      }
      digest = (digest + 100000 + value * (1 + (row + col) % 7)) % 1000003;
    }
  }
  return digest;
}
