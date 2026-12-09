import { readFileSync } from "node:fs";

function ReadBenchmarkInput(path: string): number[] {
  const raw = readFileSync(path);
  const input = new Array<number>(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    input[index] = raw.readUInt8(index);
  }
  return input;
}
