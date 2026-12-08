const { Telemetry } = require("./telemetry.cjs");

const [rows, seed, rounds] = process.argv.slice(2).map(Number);
for (let round = 0; round < rounds; round += 1) {
  const started = performance.now();
  const digest = Telemetry(rows, seed + round);
  const milliseconds = performance.now() - started;
  console.log(`RESULT ${digest} ${milliseconds}`);
}
