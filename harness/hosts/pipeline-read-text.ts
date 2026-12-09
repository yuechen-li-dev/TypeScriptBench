function ReadBenchmarkInput(path: string): string {
  return require("node:fs").readFileSync(path, "utf8");
}
