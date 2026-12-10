export const sizes = [128, 1024, 4096];
export const profiles = {
  development: { seed: 0x5eed0511, groups: 32, update: 45, remove: 10, get: 25, hot: false },
  heldOut: { seed: 0x5eed0587, groups: 16, update: 30, remove: 15, get: 20, hot: true },
};

function makeTrace(size, profile) {
  const slots = Math.max(8, Math.min(size, 2048));
  const { groups } = profile;
  let state = profile.seed ^ size;
  function draw(limit) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) % limit;
  }

  const initial = [];
  for (let id = 0; id < slots; id += 1) {
    if (id % 4 !== 3) initial.push([id, draw(groups), draw(32), 1 + draw(1000)]);
  }
  const requests = [];
  const touched = new Set();
  for (let index = 0; index < size; index += 1) {
    const id = draw(profile.hot && draw(4) !== 0 ? Math.max(1, slots >> 3) : slots);
    const op = draw(100);
    if (op < profile.update) {
      requests.push([0, id, draw(groups), draw(32), 1 + draw(1000)]);
      touched.add(id);
    } else if (op < profile.update + profile.remove) {
      requests.push([1, id, 0, 0, 0]);
      touched.add(id);
    } else if (op < profile.update + profile.remove + profile.get) {
      requests.push([2, id, 0, 0, 0]);
    } else {
      requests.push([3, draw(groups), draw(slots), draw(16), 1 + draw(12)]);
    }
  }

  // Reconciliation is ordinary traffic. A reused process starts each replay with
  // the same logical catalog by replaying updates, with its index still resident.
  const bootstrap = new Map(initial.map(item => [item[0], item]));
  for (const id of [...touched].sort((a, b) => a - b)) {
    const item = bootstrap.get(id);
    requests.push(item ? [0, ...item] : [1, id, 0, 0, 0]);
  }
  return { slots, groups, initial, requests };
}

export function fixture(size, profile) {
  return JSON.stringify(makeTrace(size, profile));
}

export function replayFixture(size, profile) {
  const { slots, groups, initial, requests } = makeTrace(size, profile);
  // Each field is an unsigned little-endian 16-bit value.
  const words = [slots, groups, initial.length, ...initial.flat(), ...requests.flat()];
  const bytes = Buffer.alloc(words.length * 2);
  for (let index = 0; index < words.length; index += 1) {
    bytes.writeUInt16LE(words[index], index * 2);
  }
  return bytes;
}

export function repeatedDigest(digest, repeats) {
  let witness = 0;
  for (let cycle = 0; cycle < repeats; cycle += 1) {
    witness = (witness * 131 + digest) % 1_000_003;
  }
  return witness;
}

export function expected(size, seed, profile) {
  const { initial, requests } = makeTrace(size, profile);
  const catalog = new Map(initial.map(item => [item[0], item]));
  let digest = (17 * 131 + seed) % 1_000_003;
  for (const [op, a, b, c, d] of requests) {
    let reply;
    switch (op) {
      case 0:
        catalog.set(a, [a, b, c, d]);
        reply = [1];
        break;
      case 1:
        reply = [Number(catalog.delete(a))];
        break;
      case 2:
        reply = catalog.get(a)?.slice(1) ?? [];
        break;
      case 3:
        reply = [...catalog.values()]
          .filter(([id, group, quantity]) => group === a && id >= b && quantity >= c)
          .sort((left, right) => left[0] - right[0])
          .slice(0, d)
          .flatMap(([id, , quantity, price]) => [id, quantity, price]);
        break;
    }
    digest = (digest * 131 + reply.length) % 1_000_003;
    for (const value of reply) digest = (digest * 131 + value) % 1_000_003;
  }
  return digest;
}
