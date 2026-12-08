export type CopelandProfile = "Copeland";

export function Run(size: int, seed: int): int {
  const scale: float = 3.0 / Float.From(size);
  const shift: float = Float.From(seed % 11) * 0.0003;
  let digest: int = 0;
  for (let row: int = 0; row < size; row = row + 1) {
    const cy: float = Float.From(row) * scale - 1.5;
    for (let col: int = 0; col < size; col = col + 1) {
      const cx: float = Float.From(col) * scale - 2.0 + shift;
      let x: float = 0.0;
      let y: float = 0.0;
      let iterations: int = 0;
      while (iterations < 40 && x * x + y * y <= 4.0) {
        const nextX: float = x * x - y * y + cx;
        y = 2.0 * (x * y) + cy;
        x = nextX;
        iterations = iterations + 1;
      }
      digest = digest + iterations;
    }
  }
  return digest;
}
