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
  const offsets: number[] = batch.offsets;
  const columns: number[] = batch.columns;
  const weights: number[] = batch.weights;
  const vectors: number[] = batch.vectors;
  const rows: number = batch.rows;
  for (let vector: number = 0; vector < 32; vector = vector + 8) {
    const base0: number = (vector + 0) * rows;
    const base1: number = (vector + 1) * rows;
    const base2: number = (vector + 2) * rows;
    const base3: number = (vector + 3) * rows;
    const base4: number = (vector + 4) * rows;
    const base5: number = (vector + 5) * rows;
    const base6: number = (vector + 6) * rows;
    const base7: number = (vector + 7) * rows;
    for (let row: number = 0; row < rows; row = row + 1) {
      let sum0: number = 0.0;
      let sum1: number = 0.0;
      let sum2: number = 0.0;
      let sum3: number = 0.0;
      let sum4: number = 0.0;
      let sum5: number = 0.0;
      let sum6: number = 0.0;
      let sum7: number = 0.0;
      const rowStart: number = offsets[row];
      const rowCount: number = offsets[row + 1] - rowStart;
      for (let entry: number = 0; entry < rowCount; entry = entry + 1) {
        const offset: number = rowStart + entry;
        const col: number = columns[offset];
        const weight: number = weights[offset];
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

function Rank(output: number[]): number {
  if (output[0] < 0.0) { return 1000003; }
  let digest: number = (17 * 131 + Math.floor(output[0])) % 1000003;
  for (let index: number = 1; index < output.length; index = index + 1) {
    const value: number = Math.floor(output[index] * 256.0);
    digest = (digest * 131 + value + 655360) % 1000003;
  }
  return digest;
}
