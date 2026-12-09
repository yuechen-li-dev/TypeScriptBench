const rows = Number(process.argv[2]);
const seed = Number(process.argv[3]);
const rounds = Number(process.argv[4]);
const input = require("node:fs").readFileSync(process.argv[5], "utf8");

for (let round = 0; round < rounds; round += 1) {
  const started = Date.now();
  const events = Parse(input, rows);
  const parsed = Date.now();
  const groups = Rollup(events, seed + round);
  const rolled = Date.now();
  const digest = Rank(groups);
  const finished = Date.now();
  console.log(`RESULT ${digest} ${finished - started} ${parsed - started} ${rolled - parsed} ${finished - rolled}`);
}
