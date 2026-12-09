const presets = [
  [[[2, 2], [28, 2], [28, 12], [20, 12], [20, 19], [28, 19], [28, 28], [2, 28], [2, 19], [10, 19], [10, 12], [2, 12]],
    [[12, 7], [18, 7], [18, 23], [12, 23]]],
  [[[3, 3], [27, 3], [27, 8], [18, 8], [18, 14], [24, 14], [24, 21], [18, 21], [18, 28], [3, 28]],
    [[6, 7], [10, 7], [10, 11], [6, 11]], [[6, 19], [14, 19], [14, 25], [6, 25]]],
  [[[3, 4], [23, 4], [23, 11], [17, 11], [17, 20], [27, 20], [27, 28], [3, 28]]],
  [[[3, 3], [28, 3], [28, 28], [3, 28]], [[8, 8], [23, 8], [23, 23], [8, 23]]],
];

const geometries = Array.from({length: 32}, (_, index) => {
  const shape = presets[index % presets.length];
  const rotate = (index >> 2) % 4;
  const reflect = index >= 16;
  return shape.map((ring, ringId) => {
    const points = ring.map(([x, y]) => {
      if (reflect) x = 31 - x;
      for (let turn = 0; turn < rotate; turn++) [x, y] = [31 - y, x];
      return [x, y];
    });
    return ringId % 2 ? points.reverse() : points;
  });
});

export function fixture(rows) {
  if (rows === 3) return Uint8Array.of(1, 4, 1, 1);
  const bytes = [];
  for (let index = 0; index < rows; index++) {
    const rings = geometries[index % geometries.length];
    bytes.push(rings.length);
    for (const ring of rings) bytes.push(ring.length, ...ring.flat());
  }
  return Uint8Array.from(bytes);
}

function insideRing(ring, x, y) {
  let inside = false;
  for (let prev = ring.length - 1, i = 0; i < ring.length; prev = i, i++) {
    const [a, b] = ring[prev];
    const [c, d] = ring[i];
    if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) inside = !inside;
  }
  return inside;
}

function signedDoubleArea(ring) {
  return ring.reduce((area, [x, y], i) => {
    const [nextX, nextY] = ring[(i + 1) % ring.length];
    return area + x * nextY - y * nextX;
  }, 0);
}

function referenceMesh(rings) {
  const coords = rings.flat();
  const cuts = axis => [...new Set(coords.map(point => point[axis]))].sort((a, b) => a - b);
  const xs = cuts(0), ys = cuts(1);
  const result = [1024];
  let doubledArea = 0;
  for (let j = 1; j < ys.length; j++) {
    for (let i = 1; i < xs.length; i++) {
      const left = xs[i - 1], right = xs[i], bottom = ys[j - 1], top = ys[j];
      const inside = rings.filter(ring => insideRing(ring, (left + right) / 2, (bottom + top) / 2)).length % 2 === 1;
      if (!inside) continue;
      const a = bottom * 32 + left, b = bottom * 32 + right, c = top * 32 + right, d = top * 32 + left;
      result.push(a, b, c, a, c, d);
      doubledArea += 2 * (right - left) * (top - bottom);
    }
  }
  const area = Math.abs(signedDoubleArea(rings[0])) - rings.slice(1).reduce((value, ring) => value + Math.abs(signedDoubleArea(ring)), 0);
  if (doubledArea !== area) throw new Error("Tessellation fixture area mismatch");
  return result;
}

const meshes = geometries.map(referenceMesh);
export function expected(rows, seed) {
  if (rows === 3) return 1000003;
  let digest = (17 * 131 + seed) % 1000003;
  for (let index = 0; index < rows; index++) {
    for (const field of meshes[index % meshes.length]) digest = (digest * 131 + field) % 1000003;
  }
  return digest;
}