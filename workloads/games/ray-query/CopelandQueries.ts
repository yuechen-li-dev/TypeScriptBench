function IntersectsBox(nodes: MutableArray<int>, base: int, input: int[], ray: int, closest: float): boolean {
  let near: float = 0.0;
  let far: float = closest;
  for (let axis: int = 0; axis < 3; axis = axis + 1) {
    const origin: int = input[ray + axis];
    const direction: int = input[ray + axis + 3] - origin;
    const low: int = nodes[base + axis] - origin;
    const high: int = nodes[base + axis + 3] - origin;
    if (direction == 0) {
      if (low > 0 || high < 0) { return false; }
    } else {
      let entry: float = Float.From(low) / Float.From(direction);
      let exit: float = Float.From(high) / Float.From(direction);
      if (direction < 0) {
        const oldEntry: float = entry;
        entry = exit;
        exit = oldEntry;
      }
      if (entry > near) { near = entry; }
      if (exit < far) { far = exit; }
      if (far < near) { return false; }
    }
  }
  return true;
}

// Integer Möller–Trumbore predicates keep edge hits exact for byte coordinates.
// The determinant and all numerator sums fit in a signed 32-bit integer.
function HitDistance(input: int[], face: int, ox: int, oy: int, oz: int,
  dx: int, dy: int, dz: int): float {
  const ax: int = input[face];
  const ay: int = input[face + 1];
  const az: int = input[face + 2];
  const abx: int = input[face + 3] - ax;
  const aby: int = input[face + 4] - ay;
  const abz: int = input[face + 5] - az;
  const acx: int = input[face + 6] - ax;
  const acy: int = input[face + 7] - ay;
  const acz: int = input[face + 8] - az;
  const px: int = dy * acz - dz * acy;
  const py: int = dz * acx - dx * acz;
  const pz: int = dx * acy - dy * acx;
  let determinant: int = abx * px + aby * py + abz * pz;
  if (determinant == 0) { return 2.0; }
  const tx: int = ox - ax;
  const ty: int = oy - ay;
  const tz: int = oz - az;
  let u: int = tx * px + ty * py + tz * pz;
  if (determinant > 0 && (u < 0 || u > determinant)) { return 2.0; }
  if (determinant < 0 && (u > 0 || u < determinant)) { return 2.0; }
  const qx: int = ty * abz - tz * aby;
  const qy: int = tz * abx - tx * abz;
  const qz: int = tx * aby - ty * abx;
  let v: int = dx * qx + dy * qy + dz * qz;
  let numerator: int = acx * qx + acy * qy + acz * qz;
  if (determinant < 0) {
    determinant = -determinant;
    u = -u;
    v = -v;
    numerator = -numerator;
  }
  if (v < 0 || u + v > determinant || numerator < 0 || numerator > determinant) { return 2.0; }
  return Float.From(numerator) / Float.From(determinant);
}

function CastRay(tree: Bvh, ray: int, stack: MutableArray<int>, hits: MutableArray<int>, output: int): void {
  const input: int[] = tree.input;
  const nodes: MutableArray<int> = tree.nodes;
  const order: MutableArray<int> = tree.order;
  const ox: int = input[ray];
  const oy: int = input[ray + 1];
  const oz: int = input[ray + 2];
  const dx: int = input[ray + 3] - ox;
  const dy: int = input[ray + 4] - oy;
  const dz: int = input[ray + 5] - oz;
  let closest: float = 1.0;
  let closestId: int = order.length;
  let depth: int = 1;
  stack[0] = 0;
  while (depth > 0) {
    depth = depth - 1;
    const base: int = stack[depth] * 8;
    if (!IntersectsBox(nodes, base, input, ray, closest)) { continue; }
    const first: int = nodes[base + 6];
    const count: int = nodes[base + 7];
    if (count < 0) {
      stack[depth] = -count;
      stack[depth + 1] = first;
      depth = depth + 2;
    } else {
      for (let index: int = first; index < first + count; index = index + 1) {
        const id: int = order[index];
        const distance: float = HitDistance(input, id * 9, ox, oy, oz, dx, dy, dz);
        if (distance < closest || (distance == closest && id < closestId)) {
          closest = distance;
          closestId = id;
        }
      }
    }
  }
  if (closestId < order.length) {
    hits[output] = closestId + 1;
    hits[output + 1] = Int.Floor(closest * 65536.0);
  }
}

export function Rollup(tree: Bvh, seed: int): MutableArray<int> {
  const hits: MutableArray<int> = MutableArray<int>(tree.rayCount * 2);
  if (tree.order.length == 0 || tree.rayCount == 0) { return hits; }
  const stack: MutableArray<int> = MutableArray<int>(tree.order.length);
  let ray: int = seed % tree.rayCount;
  for (let index: int = 0; index < tree.rayCount; index = index + 1) {
    CastRay(tree, tree.rayOffset + ray * 6, stack, hits, index * 2);
    ray = ray + 1;
    if (ray == tree.rayCount) { ray = 0; }
  }
  return hits;
}

export function Rank(hits: MutableArray<int>): int {
  let digest: int = 17;
  for (let index: int = 0; index < hits.length; index = index + 1) {
    digest = (digest * 131 + hits[index]) % 1000003;
  }
  return digest;
}
