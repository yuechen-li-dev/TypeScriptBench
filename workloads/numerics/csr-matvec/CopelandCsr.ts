export type CopelandProfile = "Copeland";

record SparseProduct {
  seed: int;
  values: float[];
}

export function Rollup(batch: SparseBatch, seed: int): SparseProduct {
  if (!batch.valid) {
    return { seed: -1, values: [] };
  }
  const values: float[] = Tensor.CsrMatVec(batch.offsets, batch.columns, batch.weights, batch.vectors, batch.rows, 32);
  return { seed: seed, values: values };
}

export function Rank(product: SparseProduct): int {
  if (product.seed < 0) { return 1000003; }
  let digest: int = (17 * 131 + product.seed) % 1000003;
  for (let index: int = 0; index < product.values.length; index = index + 1) {
    const value: int = Int.Floor(product.values[index] * 256.0);
    digest = (digest * 131 + value + 655360) % 1000003;
  }
  return digest;
}
