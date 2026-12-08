export type CopelandProfile = "Copeland";

export function Run(size: int, seed: int): int {
  let state: int = seed;
  let digest: int = 0;
  for (let index: int = 0; index < size; index = index + 1) {
    state = (state * 25173 + 13849) % 65521;
    digest = (digest + state % 997) % 1000003;
  }
  return digest;
}
