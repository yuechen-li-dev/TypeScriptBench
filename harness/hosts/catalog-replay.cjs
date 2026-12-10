const { readFileSync } = require("node:fs");
const { LoadCatalogReplay, RunCatalogReplay } = require("./benchmark.cjs");

const seed = Number(process.argv[3]);
const rounds = Number(process.argv[4]);
const bytes = Array.from(readFileSync(process.argv[5]));
const repetitions = Number(process.argv[6]);
const replay = LoadCatalogReplay(bytes);
for (let round = 0; round < rounds; round += 1) {
  const started = performance.now();
  const digest = RunCatalogReplay(replay, seed + round, repetitions);
  const elapsed = performance.now() - started;
  console.log(`RESULT ${digest} ${elapsed} ${elapsed}`);
}
