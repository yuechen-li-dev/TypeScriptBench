import { promises } from "node:fs";

// GEA's Node compatibility layer has no CommonJS `require` and no synchronous
// `readFileSync`, so GEA reads the same fixture with the promise API.
async function ReadBenchmarkInputAsync(path: string): Promise<string> {
  return await promises.readFile(path, "utf8");
}
