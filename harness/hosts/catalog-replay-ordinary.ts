function ReplayCatalogBatches(input: number[]): void {
  const seed: number = Number(process.argv[3]);
  const rounds: number = Number(process.argv[4]);
  const repetitions: number = Number(process.argv[6]);
  const replay: CatalogReplay = LoadCatalogReplay(input);
  for (let round: number = 0; round < rounds; round = round + 1) {
    const started: number = Date.now();
    const digest: number = RunCatalogReplay(replay, seed + round, repetitions);
    const elapsed: number = Date.now() - started;
    console.log(`RESULT ${digest} ${elapsed} ${elapsed}`);
  }
}
