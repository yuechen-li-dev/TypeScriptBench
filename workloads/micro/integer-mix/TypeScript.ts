function Run(size: number, seed: number): number {
  let state: number = seed;
  let digest: number = 0;
  for (let index: number = 0; index < size; index = index + 1) {
    state = (state * 25173 + 13849) % 65521;
    digest = (digest + state % 997) % 1000003;
  }
  return digest;
}
