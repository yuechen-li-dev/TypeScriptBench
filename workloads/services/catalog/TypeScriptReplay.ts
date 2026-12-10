interface CatalogReplay {
  catalog: Catalog;
  requests: number[];
}

function ReadCatalogWord(bytes: number[], offset: number): number {
  return bytes[offset] + bytes[offset + 1] * 256;
}

export function LoadCatalogReplay(bytes: number[]): CatalogReplay {
  const slots: number = ReadCatalogWord(bytes, 0);
  const groups: number = ReadCatalogWord(bytes, 2);
  const initial: number = ReadCatalogWord(bytes, 4);
  const catalog: Catalog = Create(slots, groups);
  const requestStart: number = 6 + initial * 8;
  for (let offset: number = 6; offset < requestStart; offset = offset + 8) {
    Upsert(catalog, ReadCatalogWord(bytes, offset), ReadCatalogWord(bytes, offset + 2),
      ReadCatalogWord(bytes, offset + 4), ReadCatalogWord(bytes, offset + 6));
  }
  const requests: number[] = new Array<number>((bytes.length - requestStart) / 2).fill(0);
  for (let index: number = 0; index < requests.length; index = index + 1) {
    requests[index] = ReadCatalogWord(bytes, requestStart + index * 2);
  }
  return { catalog, requests };
}

export function RunCatalogReplay(replay: CatalogReplay, seed: number, repetitions: number): number {
  const catalog: Catalog = replay.catalog;
  const requests: number[] = replay.requests;
  let witness: number = 0;
  for (let cycle: number = 0; cycle < repetitions; cycle = cycle + 1) {
    let digest: number = (17 * 131 + seed) % 1000003;
    for (let offset: number = 0; offset < requests.length; offset = offset + 5) {
      const reply: number[] = Dispatch(catalog, requests[offset], requests[offset + 1],
        requests[offset + 2], requests[offset + 3], requests[offset + 4]);
      digest = (digest * 131 + reply.length) % 1000003;
      for (let index: number = 0; index < reply.length; index = index + 1) {
        digest = (digest * 131 + reply[index]) % 1000003;
      }
    }
    witness = (witness * 131 + digest) % 1000003;
  }
  return witness;
}
