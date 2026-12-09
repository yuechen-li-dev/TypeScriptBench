function CustomerKey(index: int): int {
  return 17 + index * 7919 + index % 3 * 17;
}

export function Rollup(events: MutableArray<int>, seed: int): MutableArray<int> {
  const groups: MutableArray<int> = MutableArray<int>(68);
  groups[64] = events[0];
  if (events[0] < 0) {
    return groups;
  }
  const keys: MutableArray<int> = MutableArray<int>(2048);
  const regions: MutableArray<int> = MutableArray<int>(2048);
  const rotation: int = (seed % 64 + 64) % 64;
  for (let index: int = 0; index < 1024; index = index + 1) {
    if (index % 11 != 0) {
      const customer: int = CustomerKey(index);
      let slot: int = customer % 2048;
      while (keys[slot] != 0) {
        slot = (slot + 1) % 2048;
      }
      keys[slot] = customer;
      regions[slot] = (index * 7 + rotation) % 64;
    }
  }

  for (let offset: int = 1; offset < events.length; offset = offset + 3) {
    const customer: int = events[offset];
    if (customer == 0) {
      continue;
    }
    if (events[offset + 2] == 0) {
      groups[65] = groups[65] + 1;
      continue;
    }
    let slot: int = customer % 2048;
    while (keys[slot] != 0 && keys[slot] != customer) {
      slot = (slot + 1) % 2048;
    }
    if (keys[slot] == 0) {
      groups[66] = groups[66] + 1;
    } else {
      const region: int = regions[slot];
      groups[region] = groups[region] + events[offset + 1];
      groups[67] = groups[67] + 1;
    }
  }
  return groups;
}

function Mix(digest: int, value: int): int {
  return (digest * 131 + value) % 1000003;
}

export function Rank(groups: MutableArray<int>): int {
  if (groups[64] < 0) {
    return 1000003;
  }
  const order: MutableArray<int> = MutableArray<int>(64);
  for (let region: int = 0; region < 64; region = region + 1) {
    let slot: int = region;
    while (slot > 0 && groups[order[slot - 1]] < groups[region]) {
      order[slot] = order[slot - 1];
      slot = slot - 1;
    }
    order[slot] = region;
  }
  let digest: int = 17;
  for (let index: int = 64; index < 68; index = index + 1) {
    digest = Mix(digest, groups[index]);
  }
  for (let rank: int = 0; rank < 5; rank = rank + 1) {
    const region: int = order[rank];
    if (groups[region] > 0) {
      digest = Mix(Mix(digest, region + 1), groups[region]);
    }
  }
  return digest;
}
