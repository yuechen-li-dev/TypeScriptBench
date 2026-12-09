export type CopelandProfile = "Copeland";

export function Rollup(batch: SparseBatch, seed: int): MutableArray<float> {
  const output: MutableArray<float> = MutableArray<float>(1 + batch.rows * 32);
  if (!batch.valid) { output[0] = -1.0; return output; }
  output[0] = Float.From(seed);
  for (let vector: int = 0; vector < 32; vector = vector + 1) {
    const base: int = vector * batch.rows;
    for (let row: int = 0; row < batch.rows; row = row + 1) {
      let sum: float = 0.0;
      const end: int = batch.offsets[row + 1];
      for (let entry: int = batch.offsets[row]; entry < end; entry = entry + 1) {
        sum = sum + batch.weights[entry] * batch.vectors[base + batch.columns[entry]];
      }
      output[base + row + 1] = sum;
    }
  }
  return output;
}

export function Rank(output: MutableArray<float>): int {
  if (output[0] < 0.0) { return 1000003; }
  let digest: int = (17 * 131 + Int.Floor(output[0])) % 1000003;
  for (let index: int = 1; index < output.length; index = index + 1) {
    const value: int = Int.Floor(output[index] * 256.0);
    digest = (digest * 131 + value + 655360) % 1000003;
  }
  return digest;
}
