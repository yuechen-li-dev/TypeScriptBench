export function tiledKernel(source, width) {
  if (width !== 4 && width !== 8) throw new Error("Unsupported CSR tile width");
  const start = source.indexOf("export function Rollup(");
  const end = source.indexOf("export function Rank(", start);
  if (start < 0 || end < 0) throw new Error("Missing CSR benchmark entry points");

  const lanes = Array.from({ length: width }, (_, lane) => lane);
  const bases = lanes.map(lane =>
    "    const base" + lane + ": int = Tensor.CsrVectorBase(batch, first + " + lane + ");");
  const accumulators = lanes.map(lane => "      let sum" + lane + ": float = 0.0;");
  const sums = lanes.map(lane =>
    "        sum" + lane + " = sum" + lane + " + weight * Tensor.CsrValue(batch, base" + lane + ", entry);");
  const stores = lanes.map(lane =>
    "      output[1 + (first + " + lane + ") * rows + row] = sum" + lane + ";");

  const rollup = [
    "export function Rollup(batch: CsrBatch, seed: int): MutableArray<float> {",
    "  if (!Tensor.CsrValid(batch)) { return MutableArray<float>(1, -1.0); }",
    "  const rows: int = Tensor.CsrRows(batch);",
    "  const count: int = Tensor.CsrVectorCount(batch);",
    "  const output: MutableArray<float> = MutableArray<float>(1 + rows * count);",
    "  output[0] = Float.From(seed);",
    "  const tiledCount: int = count - count % " + width + ";",
    "  for (let first: int = 0; first < tiledCount; first = first + " + width + ") {",
    ...bases,
    "    for (let row: int = 0; row < rows; row = row + 1) {",
    ...accumulators,
    "      const end: int = Tensor.CsrRowEnd(batch, row);",
    "      for (let entry: int = Tensor.CsrRowStart(batch, row); entry < end; entry = entry + 1) {",
    "        const weight: float = Tensor.CsrWeight(batch, entry);",
    ...sums,
    "      }",
    ...stores,
    "    }",
    "  }",
    "  for (let vector: int = tiledCount; vector < count; vector = vector + 1) {",
    "    const base: int = Tensor.CsrVectorBase(batch, vector);",
    "    for (let row: int = 0; row < rows; row = row + 1) {",
    "      let sum: float = 0.0;",
    "      const end: int = Tensor.CsrRowEnd(batch, row);",
    "      for (let entry: int = Tensor.CsrRowStart(batch, row); entry < end; entry = entry + 1) {",
    "        sum = sum + Tensor.CsrWeight(batch, entry) * Tensor.CsrValue(batch, base, entry);",
    "      }",
    "      output[1 + vector * rows + row] = sum;",
    "    }",
    "  }",
    "  return output;",
    "}",
    "",
    "",
  ].join("\n");
  return source.slice(0, start) + rollup + source.slice(end);
}
