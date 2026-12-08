const rows = Number(process.argv[2]);
const seed = Number(process.argv[3]);
const rounds = Number(process.argv[4]);
for (let round = 0; round < rounds; round += 1) {
  const started = Date.now();
  const digest = Run(rows, seed + round);
  const milliseconds = Date.now() - started;
  console.log(`RESULT ${digest} ${milliseconds}`);
}
