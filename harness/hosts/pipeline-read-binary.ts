function ReadBenchmarkInput(path: string): number[] {
  const raw = require("node:fs").readFileSync(path);
  const length: number = raw.length;
  const input: number[] = new Array<number>(length);
  for (let index = 0; index < length; index += 1) {
    input[index] = raw.readUInt8(index);
  }
  return input;
}
