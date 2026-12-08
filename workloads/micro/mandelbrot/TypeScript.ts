function Run(size: number, seed: number): number {
  const scale: number = 3.0 / (size);
  const shift: number = (seed % 11) * 0.0003;
  let digest: number = 0;
  for (let row: number = 0; row < size; row = row + 1) {
    const cy: number = (row) * scale - 1.5;
    for (let col: number = 0; col < size; col = col + 1) {
      const cx: number = (col) * scale - 2.0 + shift;
      let x: number = 0.0;
      let y: number = 0.0;
      let iterations: number = 0;
      while (iterations < 40 && x * x + y * y <= 4.0) {
        const nextX: number = x * x - y * y + cx;
        y = 2.0 * (x * y) + cy;
        x = nextX;
        iterations = iterations + 1;
      }
      digest = digest + iterations;
    }
  }
  return digest;
}
