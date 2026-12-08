interface Entry {
  first: number;
  second: number;
}

function Run(size: number, seed: number): number {
  const empty: Entry = { first: 0, second: 0 };
  const ring: Entry[] = new Array<Entry>(64).fill(empty);
  let state: number = seed;
  let digest: number = 0;
  for (let index: number = 0; index < size; index = index + 1) {
    const slot: number = index % 64;
    const previous: Entry = ring[slot];
    digest = (digest + previous.first * 3 + previous.second) % 1000003;
    state = (state * 25173 + 13849) % 65521;
    ring[slot] = { first: state % 97, second: (state + seed) % 131 };
  }

  for (let index: number = 0; index < 64; index = index + 1) {
    const entry: Entry = ring[index];
    digest = (digest + entry.first * (index + 1) + entry.second * 5) % 1000003;
  }
  return digest;
}
