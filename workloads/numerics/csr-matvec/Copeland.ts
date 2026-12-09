export type CopelandProfile = "Copeland";

export function Rollup(batch: CsrBatch, seed: int): MutableArray<float> {
  if (!Tensor.CsrValid(batch)) {
    return MutableArray<float>(1, -1.0);
  }
  const rows: int = Tensor.CsrRows(batch);
  const count: int = Tensor.CsrVectorCount(batch);
  const output: MutableArray<float> = MutableArray<float>(1 + rows * count);
  output[0] = Float.From(seed);
  for (let vector: int = 0; vector < count; vector = vector + 1) {
    const base: int = vector * rows;
    const vectorBase: int = Tensor.CsrVectorBase(batch, vector);
    for (let row: int = 0; row < rows; row = row + 1) {
      let sum: float = 0.0;
      const end: int = Tensor.CsrRowEnd(batch, row);
      for (let entry: int = Tensor.CsrRowStart(batch, row); entry < end; entry = entry + 1) {
        sum = sum + Tensor.CsrWeight(batch, entry) * Tensor.CsrValue(batch, vectorBase, entry);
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
