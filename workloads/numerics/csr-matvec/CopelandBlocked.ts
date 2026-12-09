export type CopelandProfile = "Copeland";

export function Rollup(batch: SparseBatch, seed: int): MutableArray<float> {
  const output: MutableArray<float> = MutableArray<float>(1 + batch.rows * 32);
  if (!batch.valid) { output[0] = -1.0; return output; }
  output[0] = Float.From(seed);
  const offsets: MutableArray<int> = batch.offsets;
  const columns: MutableArray<int> = batch.columns;
  const weights: MutableArray<float> = batch.weights;
  const vectors: MutableArray<float> = batch.vectors;
  const rows: int = batch.rows;
  for (let vector: int = 0; vector < 32; vector = vector + 8) {
    const base0: int = (vector + 0) * rows;
    const base1: int = (vector + 1) * rows;
    const base2: int = (vector + 2) * rows;
    const base3: int = (vector + 3) * rows;
    const base4: int = (vector + 4) * rows;
    const base5: int = (vector + 5) * rows;
    const base6: int = (vector + 6) * rows;
    const base7: int = (vector + 7) * rows;
    for (let row: int = 0; row < rows; row = row + 1) {
      let sum0: float = 0.0;
      let sum1: float = 0.0;
      let sum2: float = 0.0;
      let sum3: float = 0.0;
      let sum4: float = 0.0;
      let sum5: float = 0.0;
      let sum6: float = 0.0;
      let sum7: float = 0.0;
      const rowStart: int = offsets[row];
      const rowEnd: int = offsets[row + 1];
      const rowColumns = columns[rowStart .. rowEnd];
      const rowWeights = weights[rowStart .. rowEnd];
      for (const entry of 0 .. rowWeights.length) {
        const col: int = rowColumns[entry];
        const weight: float = rowWeights[entry];
        sum0 = sum0 + weight * vectors[base0 + col];
        sum1 = sum1 + weight * vectors[base1 + col];
        sum2 = sum2 + weight * vectors[base2 + col];
        sum3 = sum3 + weight * vectors[base3 + col];
        sum4 = sum4 + weight * vectors[base4 + col];
        sum5 = sum5 + weight * vectors[base5 + col];
        sum6 = sum6 + weight * vectors[base6 + col];
        sum7 = sum7 + weight * vectors[base7 + col];
      }
      output[1 + base0 + row] = sum0;
      output[1 + base1 + row] = sum1;
      output[1 + base2 + row] = sum2;
      output[1 + base3 + row] = sum3;
      output[1 + base4 + row] = sum4;
      output[1 + base5 + row] = sum5;
      output[1 + base6 + row] = sum6;
      output[1 + base7 + row] = sum7;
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
