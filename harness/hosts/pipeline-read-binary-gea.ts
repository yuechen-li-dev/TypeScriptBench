import { promises } from "node:fs";

// GEA's Node compatibility layer has no CommonJS `require` and no synchronous
// `readFileSync`, so GEA reads the same fixture with the promise API.
async function ReadBenchmarkInputAsync(path: string): Promise<number[]> {
  const raw = await promises.readFile(path);
  const length: number = raw.length;
  const input: number[] = new Array<number>(length);
  for (let index = 0; index < length; index += 1) {
    input[index] = raw.readUInt8(index);
  }
  return input;
}
