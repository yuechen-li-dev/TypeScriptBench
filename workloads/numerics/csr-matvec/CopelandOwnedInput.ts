function InvalidOwnedBatch(): CsrBatch {
  return Tensor.CsrCreate(0, 0, 0, 0);
}

export function Parse(input: int[], rows: int): CsrBatch {
  if (rows < 0 || rows > 8192 || input.length < rows * 33) {
    return InvalidOwnedBatch();
  }
  const denseCount: int = rows * 32;
  const matrixEnd: int = input.length - denseCount;
  if ((matrixEnd - rows) % 3 != 0) {
    return InvalidOwnedBatch();
  }
  const entries: int = (matrixEnd - rows) / 3;
  const batch: CsrBatch = Tensor.CsrCreate(rows, rows, entries, 32);
  let cursor: int = 0;
  for (let row: int = 0; row < rows; row = row + 1) {
    if (cursor >= matrixEnd) {
      return InvalidOwnedBatch();
    }
    const count: int = input[cursor];
    cursor = cursor + 1;
    if (count > rows || cursor + 3 * count > matrixEnd) {
      return InvalidOwnedBatch();
    }
    Tensor.CsrStartRow(batch);
    let previous: int = -1;
    for (let index: int = 0; index < count; index = index + 1) {
      const col: int = input[cursor] + 256 * input[cursor + 1];
      if (col <= previous) {
        return InvalidOwnedBatch();
      }
      if (!Tensor.CsrAppend(batch, col, Float.From(input[cursor + 2] - 128) * 0.0625)) {
        return InvalidOwnedBatch();
      }
      previous = col;
      cursor = cursor + 3;
    }
  }
  if (cursor != matrixEnd) {
    return InvalidOwnedBatch();
  }
  const payload = input[matrixEnd .. input.length];
  for (const index of 0 .. payload.length) {
    Tensor.CsrAppendVector(batch, Float.From(payload[index] - 128) * 0.0625);
  }
  if (!Tensor.CsrSeal(batch)) {
    return InvalidOwnedBatch();
  }
  return batch;
}
