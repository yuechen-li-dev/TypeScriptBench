const { readFileSync } = require("node:fs");
const { Parse, Rollup, Rank } = require("./benchmark.cjs");

const [rows, seed, rounds] = process.argv.slice(2, 5).map(Number);
const input = readFileSync(process.argv[5], "utf8");
for (let round = 0; round < rounds; round += 1) {
  const started = performance.now();
  const events = Parse(input, rows);
  const parsed = performance.now();
  const groups = Rollup(events, seed + round);
  const rolled = performance.now();
  const digest = Rank(groups);
  const finished = performance.now();
  console.log(`RESULT ${digest} ${finished - started} ${parsed - started} ${rolled - parsed} ${finished - rolled}`);
}
