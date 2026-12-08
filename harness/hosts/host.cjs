const { Run } = require("./benchmark.cjs");

const [rows, seed, rounds] = process.argv.slice(2).map(Number);
for (let round = 0; round < rounds; round += 1) {
  const started = performance.now();
  const digest = Run(rows, seed + round);
  const milliseconds = performance.now() - started;
  console.log(`RESULT ${digest} ${milliseconds}`);
}
