function Run(size: number, seed: number): number {
  const cells: number = size * size;
  const left: number[] = new Array<number>(cells).fill(0);
  const right: number[] = new Array<number>(cells).fill(0);
  for (let index: number = 0; index < cells; index = index + 1) {
    left[index] = (index * 7 + seed * 3) % 17 - 8;
    right[index] = (index * 11 + seed * 5) % 19 - 9;
  }

  let digest: number = 0;
  for (let row: number = 0; row < size; row = row + 1) {
    for (let col: number = 0; col < size; col = col + 1) {
      let value: number = 0;
      for (let inner: number = 0; inner < size; inner = inner + 1) {
        value = value + left[row * size + inner] * right[inner * size + col];
      }
      digest = (digest + 100000 + value * (1 + (row + col) % 7)) % 1000003;
    }
  }
  return digest;
}
