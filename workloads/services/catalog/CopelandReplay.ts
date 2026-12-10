record CatalogReplay {
  catalog: Catalog;
  requests: MutableArray<int>;
}

function ReadCatalogWord(bytes: MutableArray<int>, offset: int): int {
  return bytes[offset] + bytes[offset + 1] * 256;
}

export function LoadCatalogReplay(bytes: MutableArray<int>): CatalogReplay {
  const slots: int = ReadCatalogWord(bytes, 0);
  const groups: int = ReadCatalogWord(bytes, 2);
  const initial: int = ReadCatalogWord(bytes, 4);
  const catalog: Catalog = Create(slots, groups);
  const requestStart: int = 6 + initial * 8;
  for (let offset: int = 6; offset < requestStart; offset = offset + 8) {
    Upsert(catalog, ReadCatalogWord(bytes, offset), ReadCatalogWord(bytes, offset + 2),
      ReadCatalogWord(bytes, offset + 4), ReadCatalogWord(bytes, offset + 6));
  }
  const requests: MutableArray<int> = MutableArray<int>((bytes.length - requestStart) / 2, 0);
  for (let index: int = 0; index < requests.length; index = index + 1) {
    requests[index] = ReadCatalogWord(bytes, requestStart + index * 2);
  }
  return { catalog, requests };
}

export function RunCatalogReplay(replay: CatalogReplay, seed: int, repetitions: int): int {
  const catalog: Catalog = replay.catalog;
  const requests: MutableArray<int> = replay.requests;
  let witness: int = 0;
  for (let cycle: int = 0; cycle < repetitions; cycle = cycle + 1) {
    let digest: int = (17 * 131 + seed) % 1000003;
    for (let offset: int = 0; offset < requests.length; offset = offset + 5) {
      const reply: MutableList<int> = Dispatch(catalog, requests[offset], requests[offset + 1],
        requests[offset + 2], requests[offset + 3], requests[offset + 4]);
      digest = (digest * 131 + reply.length) % 1000003;
      for (let index: int = 0; index < reply.length; index = index + 1) {
        digest = (digest * 131 + reply[index]) % 1000003;
      }
    }
    witness = (witness * 131 + digest) % 1000003;
  }
  return witness;
}
