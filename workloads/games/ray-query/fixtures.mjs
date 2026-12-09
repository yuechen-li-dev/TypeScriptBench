const fixtures = new Map();
const referenceHits = new Map();

const knownFaces = [
  [84, 70, 96, 114, 70, 96, 84, 100, 96],
  [84, 100, 96, 114, 70, 96, 84, 70, 96], // same face, reversed winding
  [84, 70, 48, 84, 70, 48, 84, 70, 48], // degenerate
  [84, 70, 144, 114, 70, 144, 84, 100, 144],
];
const knownRays = [
  [90, 76, 0, 90, 76, 192],
  [84, 70, 0, 84, 70, 192], // vertex
  [99, 85, 192, 99, 85, 0], // edge, reversed direction
  [90, 76, 0, 90, 76, 96], // hit at end of segment
  [90, 76, 96, 90, 76, 0], // hit at start
  [90, 76, 90, 90, 76, 90], // zero direction
  [90, 76, 96, 200, 76, 96], // coplanar
  [130, 76, 0, 130, 76, 192], // miss
  [31, 19, 0, 149, 133, 192], // oblique
];

export function fixture(triangles) {
  if (fixtures.has(triangles)) return fixtures.get(triangles);
  const rayCount = Math.min(4096, Math.max(16, triangles >> 2));
  const bytes = new Uint8Array(triangles * 9 + rayCount * 6);
  let state = 372669;
  function random(limit) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state >>> 8) % limit;
  }

  for (let id = 0; id < triangles; id++) {
    if (triangles === 8) {
      // Identical centroids force the fallback split and put ties across leaves.
      bytes.set(knownFaces[id % 2], id * 9);
      continue;
    }
    if (id < knownFaces.length) {
      bytes.set(knownFaces[id], id * 9);
      continue;
    }
    const a = [12 + random(216), 12 + random(216), 12 + random(216)];
    const width = 2 + random(15);
    const height = 2 + random(15);
    const first = id % 3;
    const second = (first + 1) % 3;
    const third = (first + 2) % 3;
    const b = a.slice();
    const c = a.slice();
    b[first] += width;
    c[second] += height;
    b[third] += random(13) - 6;
    c[third] += random(13) - 6;
    bytes.set([...a, ...b, ...c], id * 9);
  }

  const start = triangles * 9;
  for (let index = 0; index < rayCount; index++) {
    const output = start + index * 6;
    if (index < knownRays.length) {
      bytes.set(knownRays[index], output);
    } else if (index % 4 === 0) {
      bytes.set([0, 0, 0, 0, 0, 255], output);
    } else if (index % 4 <= 2) {
      const x = 12 + random(231);
      const y = 12 + random(231);
      bytes.set([x, y, 0, x, y, 255], output);
    } else {
      bytes.set([random(256), random(256), 0, random(256), random(256), 255], output);
    }
  }

  fixtures.set(triangles, bytes);
  return bytes;
}

// Reference intersects the supporting plane and tests the three oriented
// edges in its dominant-axis projection. It enumerates every triangle.
function prepareFace(input, offset) {
  const a = [...input.subarray(offset, offset + 3)];
  const b = [...input.subarray(offset + 3, offset + 6)];
  const c = [...input.subarray(offset + 6, offset + 9)];
  const ab = b.map((value, axis) => value - a[axis]);
  const ac = c.map((value, axis) => value - a[axis]);
  const normal = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ];
  let dominant = 0;
  for (let axis = 1; axis < 3; axis++) {
    if (Math.abs(normal[axis]) > Math.abs(normal[dominant])) dominant = axis;
  }
  const x = (dominant + 1) % 3;
  const y = (dominant + 2) % 3;
  return {
    nx: normal[0], ny: normal[1], nz: normal[2],
    plane: normal[0] * a[0] + normal[1] * a[1] + normal[2] * a[2],
    x, y, orientation: Math.sign(normal[dominant]),
    ax: a[x], ay: a[y], bx: b[x], by: b[y], cx: c[x], cy: c[y],
  };
}

export function reference(input, triangles) {
  const faces = Array.from({ length: triangles }, (_, id) => prepareFace(input, id * 9));
  const hits = [];
  for (let offset = triangles * 9; offset < input.length; offset += 6) {
    const origin = [...input.subarray(offset, offset + 3)];
    const vector = origin.map((value, axis) => input[offset + axis + 3] - value);
    let best = 2;
    let bestId = -1;
    for (let id = 0; id < faces.length; id++) {
      const face = faces[id];
      let denominator = face.nx * vector[0] + face.ny * vector[1] + face.nz * vector[2];
      if (denominator === 0) continue;
      let numerator = face.plane - (face.nx * origin[0] + face.ny * origin[1] + face.nz * origin[2]);
      if (denominator < 0) {
        denominator = -denominator;
        numerator = -numerator;
      }
      if (numerator < 0 || numerator > denominator) continue;
      const distance = numerator / denominator;
      if (distance >= best) continue;
      const x = origin[face.x] * denominator + vector[face.x] * numerator;
      const y = origin[face.y] * denominator + vector[face.y] * numerator;
      const { ax, ay, bx, by, cx, cy, orientation } = face;
      const first = (bx - ax) * (y - ay * denominator) - (by - ay) * (x - ax * denominator);
      const second = (cx - bx) * (y - by * denominator) - (cy - by) * (x - bx * denominator);
      const third = (ax - cx) * (y - cy * denominator) - (ay - cy) * (x - cx * denominator);
      if (first * orientation < 0 || second * orientation < 0 || third * orientation < 0) continue;
      best = distance;
      bestId = id;
    }
    hits.push(bestId + 1, bestId < 0 || best === 0 ? 0 : Math.floor(best * 65536));
  }
  return hits;
}

export function expected(triangles, seed) {
  if (!referenceHits.has(triangles)) referenceHits.set(triangles, reference(fixture(triangles), triangles));
  const hits = referenceHits.get(triangles);
  let digest = 17;
  let index = (seed * 2) % hits.length;
  for (let field = 0; field < hits.length; field++) {
    digest = (digest * 131 + hits[index]) % 1000003;
    index = (index + 1) % hits.length;
  }
  return digest;
}
