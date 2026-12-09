interface Bvh {
  input: number[];
  nodes: number[];
  order: number[];
  rayOffset: number;
  rayCount: number;
}

// Each primitive stores three minima, three maxima, and three centroid sums.
function PrepareTriangles(input: number[], order: number[]): number[] {
  const bounds: number[] = new Array<number>(order.length * 9).fill(0);
  for (let triangle: number = 0; triangle < order.length; triangle = triangle + 1) {
    const base: number = triangle * 9;
    order[triangle] = triangle;
    for (let axis: number = 0; axis < 3; axis = axis + 1) {
      const a: number = input[base + axis];
      const b: number = input[base + axis + 3];
      const c: number = input[base + axis + 6];
      let low: number = a;
      let high: number = a;
      if (b < low) { low = b; }
      if (c < low) { low = c; }
      if (b > high) { high = b; }
      if (c > high) { high = c; }
      bounds[base + axis] = low;
      bounds[base + axis + 3] = high;
      bounds[base + axis + 6] = a + b + c;
    }
  }
  return bounds;
}

// Nodes are depth-first. A positive final field is a leaf count.
// Interior nodes store the left index and the negated right index.
function BuildNode(nodes: number[], bounds: number[], order: number[],
  node: number, first: number, end: number): number {
  const base: number = node * 8;
  let splitAxis: number = 0;
  let splitWidth: number = -1;
  let splitSum: number = 0;
  for (let axis: number = 0; axis < 3; axis = axis + 1) {
    let low: number = 255;
    let high: number = 0;
    let centroidLow: number = 765;
    let centroidHigh: number = 0;
    for (let index: number = first; index < end; index = index + 1) {
      const slot: number = order[index] * 9 + axis;
      const minimum: number = bounds[slot];
      const maximum: number = bounds[slot + 3];
      const centroid: number = bounds[slot + 6];
      if (minimum < low) { low = minimum; }
      if (maximum > high) { high = maximum; }
      if (centroid < centroidLow) { centroidLow = centroid; }
      if (centroid > centroidHigh) { centroidHigh = centroid; }
    }
    nodes[base + axis] = low;
    nodes[base + axis + 3] = high;
    const width: number = centroidHigh - centroidLow;
    if (width > splitWidth) {
      splitWidth = width;
      splitAxis = axis;
      splitSum = centroidLow + centroidHigh;
    }
  }
  if (end - first <= 4) {
    nodes[base + 6] = first;
    nodes[base + 7] = end - first;
    return node + 1;
  }
  let middle: number = first;
  for (let index: number = first; index < end; index = index + 1) {
    const id: number = order[index];
    if (2 * bounds[id * 9 + 6 + splitAxis] < splitSum) {
      order[index] = order[middle];
      order[middle] = id;
      middle = middle + 1;
    }
  }
  if (middle == first || middle == end) {
    middle = first + ((end - first) >> 1);
  }
  const left: number = node + 1;
  const right: number = BuildNode(nodes, bounds, order, left, first, middle);
  const next: number = BuildNode(nodes, bounds, order, right, middle, end);
  nodes[base + 6] = left;
  nodes[base + 7] = -right;
  return next;
}

function Parse(input: number[], triangles: number): Bvh {
  const rayOffset: number = triangles * 9;
  const rayCount: number = (input.length - rayOffset) / 6;
  const order: number[] = new Array<number>(triangles).fill(0);
  const nodes: number[] = new Array<number>(triangles * 16).fill(0);
  if (triangles > 0) {
    const bounds: number[] = PrepareTriangles(input, order);
    BuildNode(nodes, bounds, order, 0, 0, triangles);
  }
  return { input: input, nodes: nodes, order: order, rayOffset: rayOffset, rayCount: rayCount };
}

function IntersectsBox(nodes: number[], base: number, input: number[], ray: number, closest: number): boolean {
  let near: number = 0.0;
  let far: number = closest;
  for (let axis: number = 0; axis < 3; axis = axis + 1) {
    const origin: number = input[ray + axis];
    const direction: number = input[ray + axis + 3] - origin;
    const low: number = nodes[base + axis] - origin;
    const high: number = nodes[base + axis + 3] - origin;
    if (direction == 0) {
      if (low > 0 || high < 0) { return false; }
    } else {
      let entry: number = low / direction;
      let exit: number = high / direction;
      if (direction < 0) {
        const oldEntry: number = entry;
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
function HitDistance(input: number[], face: number, ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number): number {
  const ax: number = input[face];
  const ay: number = input[face + 1];
  const az: number = input[face + 2];
  const abx: number = input[face + 3] - ax;
  const aby: number = input[face + 4] - ay;
  const abz: number = input[face + 5] - az;
  const acx: number = input[face + 6] - ax;
  const acy: number = input[face + 7] - ay;
  const acz: number = input[face + 8] - az;
  const px: number = dy * acz - dz * acy;
  const py: number = dz * acx - dx * acz;
  const pz: number = dx * acy - dy * acx;
  let determinant: number = abx * px + aby * py + abz * pz;
  if (determinant == 0) { return 2.0; }
  const tx: number = ox - ax;
  const ty: number = oy - ay;
  const tz: number = oz - az;
  let u: number = tx * px + ty * py + tz * pz;
  if (determinant > 0 && (u < 0 || u > determinant)) { return 2.0; }
  if (determinant < 0 && (u > 0 || u < determinant)) { return 2.0; }
  const qx: number = ty * abz - tz * aby;
  const qy: number = tz * abx - tx * abz;
  const qz: number = tx * aby - ty * abx;
  let v: number = dx * qx + dy * qy + dz * qz;
  let numerator: number = acx * qx + acy * qy + acz * qz;
  if (determinant < 0) {
    determinant = -determinant;
    u = -u;
    v = -v;
    numerator = -numerator;
  }
  if (v < 0 || u + v > determinant || numerator < 0 || numerator > determinant) { return 2.0; }
  return numerator / determinant;
}

function CastRay(tree: Bvh, ray: number, stack: number[], hits: number[], output: number): void {
  const input: number[] = tree.input;
  const nodes: number[] = tree.nodes;
  const order: number[] = tree.order;
  const ox: number = input[ray];
  const oy: number = input[ray + 1];
  const oz: number = input[ray + 2];
  const dx: number = input[ray + 3] - ox;
  const dy: number = input[ray + 4] - oy;
  const dz: number = input[ray + 5] - oz;
  let closest: number = 1.0;
  let closestId: number = order.length;
  let depth: number = 1;
  stack[0] = 0;
  while (depth > 0) {
    depth = depth - 1;
    const base: number = stack[depth] * 8;
    if (!IntersectsBox(nodes, base, input, ray, closest)) { continue; }
    const first: number = nodes[base + 6];
    const count: number = nodes[base + 7];
    if (count < 0) {
      stack[depth] = -count;
      stack[depth + 1] = first;
      depth = depth + 2;
    } else {
      for (let index: number = first; index < first + count; index = index + 1) {
        const id: number = order[index];
        const distance: number = HitDistance(input, id * 9, ox, oy, oz, dx, dy, dz);
        if (distance < closest || (distance == closest && id < closestId)) {
          closest = distance;
          closestId = id;
        }
      }
    }
  }
  if (closestId < order.length) {
    hits[output] = closestId + 1;
    hits[output + 1] = Math.floor(closest * 65536.0) | 0;
  }
}

function Rollup(tree: Bvh, seed: number): number[] {
  const hits: number[] = new Array<number>(tree.rayCount * 2).fill(0);
  if (tree.order.length == 0 || tree.rayCount == 0) { return hits; }
  const stack: number[] = new Array<number>(tree.order.length).fill(0);
  let ray: number = seed % tree.rayCount;
  for (let index: number = 0; index < tree.rayCount; index = index + 1) {
    CastRay(tree, tree.rayOffset + ray * 6, stack, hits, index * 2);
    ray = ray + 1;
    if (ray == tree.rayCount) { ray = 0; }
  }
  return hits;
}

function Rank(hits: number[]): number {
  let digest: number = 17;
  for (let index: number = 0; index < hits.length; index = index + 1) {
    digest = (digest * 131 + hits[index]) % 1000003;
  }
  return digest;
}
