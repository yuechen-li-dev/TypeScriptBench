export type CopelandProfile = "Copeland";

record SparseBatch {
  rows: int;
  offsets: MutableArray<int>;
  columns: MutableArray<int>;
  weights: MutableArray<float>;
  vectors: MutableArray<float>;
  valid: boolean;
}

function InvalidSparseBatch(): SparseBatch {
  return {
    rows: 0, offsets: MutableArray<int>(0), columns: MutableArray<int>(0),
    weights: MutableArray<float>(0), vectors: MutableArray<float>(0), valid: false,
  };
}

export function Parse(input: int[], rows: int): SparseBatch {
  if (rows < 0 || rows > 8192 || input.length < rows * 33) { return InvalidSparseBatch(); }
  const matrixEnd: int = input.length - rows * 32;
  if ((matrixEnd - rows) % 3 != 0) { return InvalidSparseBatch(); }
  const nonzeros: int = (matrixEnd - rows) / 3;
  const offsets: MutableArray<int> = MutableArray<int>(rows + 1);
  const columns: MutableArray<int> = MutableArray<int>(nonzeros);
  const weights: MutableArray<float> = MutableArray<float>(nonzeros);
  let cursor: int = 0;
  let entry: int = 0;
  for (let row: int = 0; row < rows; row = row + 1) {
    offsets[row] = entry;
    if (cursor >= matrixEnd) { return InvalidSparseBatch(); }
    const count: int = input[cursor];
    cursor = cursor + 1;
    if (count > rows || cursor + 3 * count > matrixEnd) { return InvalidSparseBatch(); }
    let previous: int = -1;
    for (let index: int = 0; index < count; index = index + 1) {
      const colIndex: int = input[cursor] + 256 * input[cursor + 1];
      if (colIndex <= previous || colIndex >= rows) { return InvalidSparseBatch(); }
      columns[entry] = colIndex;
      weights[entry] = Float.From(input[cursor + 2] - 128) * 0.0625;
      previous = colIndex;
      cursor = cursor + 3;
      entry = entry + 1;
    }
  }
  if (cursor != matrixEnd) { return InvalidSparseBatch(); }
  offsets[rows] = entry;
  const vectors: MutableArray<float> = MutableArray<float>(rows * 32);
  for (let index: int = 0; index < vectors.length; index = index + 1) {
    vectors[index] = Float.From(input[matrixEnd + index] - 128) * 0.0625;
  }
  return { rows: rows, offsets: offsets, columns: columns, weights: weights, vectors: vectors, valid: true };
}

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
