interface SparseBatch {
  rows: number;
  offsets: number[];
  columns: number[];
  weights: number[];
  vectors: number[];
  valid: boolean;
}

function InvalidSparseBatch(): SparseBatch {
  return {
    rows: 0, offsets: new Array<number>(0).fill(0), columns: new Array<number>(0).fill(0),
    weights: new Array<number>(0).fill(0), vectors: new Array<number>(0).fill(0), valid: false,
  };
}

function Parse(input: number[], rows: number): SparseBatch {
  if (rows < 0 || rows > 8192 || input.length < rows * 33) { return InvalidSparseBatch(); }
  const matrixEnd: number = input.length - rows * 32;
  if ((matrixEnd - rows) % 3 !== 0) { return InvalidSparseBatch(); }
  const nonzeros: number = (matrixEnd - rows) / 3;
  const offsets: number[] = new Array<number>(rows + 1).fill(0);
  const columns: number[] = new Array<number>(nonzeros).fill(0);
  const weights: number[] = new Array<number>(nonzeros).fill(0);
  let cursor: number = 0;
  let entry: number = 0;
  for (let row: number = 0; row < rows; row = row + 1) {
    offsets[row] = entry;
    if (cursor >= matrixEnd) { return InvalidSparseBatch(); }
    const count: number = input[cursor];
    cursor = cursor + 1;
    if (count > rows || cursor + 3 * count > matrixEnd) { return InvalidSparseBatch(); }
    let previous: number = -1;
    for (let index: number = 0; index < count; index = index + 1) {
      const colIndex: number = input[cursor] + 256 * input[cursor + 1];
      if (colIndex <= previous || colIndex >= rows) { return InvalidSparseBatch(); }
      columns[entry] = colIndex;
      weights[entry] = (input[cursor + 2] - 128) * 0.0625;
      previous = colIndex;
      cursor = cursor + 3;
      entry = entry + 1;
    }
  }
  if (cursor !== matrixEnd) { return InvalidSparseBatch(); }
  offsets[rows] = entry;
  const vectors: number[] = new Array<number>(rows * 32).fill(0);
  for (let index: number = 0; index < vectors.length; index = index + 1) {
    vectors[index] = (input[matrixEnd + index] - 128) * 0.0625;
  }
  return { rows: rows, offsets: offsets, columns: columns, weights: weights, vectors: vectors, valid: true };
}

function Rollup(batch: SparseBatch, seed: number): number[] {
  const output: number[] = new Array<number>(1 + batch.rows * 32).fill(0);
  if (!batch.valid) { output[0] = -1.0; return output; }
  output[0] = seed;
  for (let vector: number = 0; vector < 32; vector = vector + 1) {
    const base: number = vector * batch.rows;
    for (let row: number = 0; row < batch.rows; row = row + 1) {
      let sum: number = 0.0;
      const end: number = batch.offsets[row + 1];
      for (let entry: number = batch.offsets[row]; entry < end; entry = entry + 1) {
        sum = sum + batch.weights[entry] * batch.vectors[base + batch.columns[entry]];
      }
      output[base + row + 1] = sum;
    }
  }
  return output;
}

function Rank(output: number[]): number {
  if (output[0] < 0.0) { return 1000003; }
  let digest: number = (17 * 131 + Math.floor(output[0])) % 1000003;
  for (let index: number = 1; index < output.length; index = index + 1) {
    const value: number = Math.floor(output[index] * 256.0);
    digest = (digest * 131 + value + 655360) % 1000003;
  }
  return digest;
}
