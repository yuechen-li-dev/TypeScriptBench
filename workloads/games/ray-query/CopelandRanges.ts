export type CopelandProfile = "Copeland";

record Bvh {
  input: int[];
  nodes: MutableArray<int>;
  order: MutableArray<int>;
  rayOffset: int;
  rayCount: int;
}

// Each primitive stores three minima, three maxima, and three centroid sums.
function PrepareTriangles(input: int[], order: MutableArray<int>): MutableArray<int> {
  const bounds: MutableArray<int> = MutableArray<int>(order.length * 9);
  const triangleOrder = order[0 .. order.length];
  for (const triangle of 0 .. triangleOrder.length) {
    const base: int = triangle * 9;
    const face = input[base .. base + 9];
    const faceBounds = bounds[base .. base + 9];
    triangleOrder[triangle] = triangle;
    for (const axis of 0 .. 3) {
      const a: int = face[axis];
      const b: int = face[axis + 3];
      const c: int = face[axis + 6];
      let low: int = a;
      let high: int = a;
      if (b < low) { low = b; }
      if (c < low) { low = c; }
      if (b > high) { high = b; }
      if (c > high) { high = c; }
      faceBounds[axis] = low;
      faceBounds[axis + 3] = high;
      faceBounds[axis + 6] = a + b + c;
    }
  }
  return bounds;
}

// Nodes are depth-first. A positive final field is a leaf count.
// Interior nodes store the left index and the negated right index.
function BuildNode(nodes: MutableArray<int>, bounds: MutableArray<int>, order: MutableArray<int>,
  node: int, first: int, end: int): int {
  const base: int = node * 8;
  const fields = nodes[base .. base + 8];
  const entries = order[first .. end];
  let splitAxis: int = 0;
  let splitWidth: int = -1;
  let splitSum: int = 0;
  for (const axis of 0 .. 3) {
    let low: int = 255;
    let high: int = 0;
    let centroidLow: int = 765;
    let centroidHigh: int = 0;
    for (const index of 0 .. entries.length) {
      const triangleBase: int = entries[index] * 9;
      const primitive = bounds[triangleBase .. triangleBase + 9];
      const minimum: int = primitive[axis];
      const maximum: int = primitive[axis + 3];
      const centroid: int = primitive[axis + 6];
      if (minimum < low) { low = minimum; }
      if (maximum > high) { high = maximum; }
      if (centroid < centroidLow) { centroidLow = centroid; }
      if (centroid > centroidHigh) { centroidHigh = centroid; }
    }
    fields[axis] = low;
    fields[axis + 3] = high;
    const width: int = centroidHigh - centroidLow;
    if (width > splitWidth) {
      splitWidth = width;
      splitAxis = axis;
      splitSum = centroidLow + centroidHigh;
    }
  }
  if (end - first <= 4) {
    fields[6] = first;
    fields[7] = end - first;
    return node + 1;
  }
  let partition: int = 0;
  for (const index of 0 .. entries.length) {
    const id: int = entries[index];
    if (2 * bounds[id * 9 + 6 + splitAxis] < splitSum) {
      entries[index] = entries[partition];
      entries[partition] = id;
      partition = partition + 1;
    }
  }
  let middle: int = first + partition;
  if (middle == first || middle == end) {
    middle = first + ((end - first) >> 1);
  }
  const left: int = node + 1;
  const right: int = BuildNode(nodes, bounds, order, left, first, middle);
  const next: int = BuildNode(nodes, bounds, order, right, middle, end);
  fields[6] = left;
  fields[7] = -right;
  return next;
}

export function Parse(input: int[], triangles: int): Bvh {
  const rayOffset: int = triangles * 9;
  const rayCount: int = (input.length - rayOffset) / 6;
  const order: MutableArray<int> = MutableArray<int>(triangles);
  const nodes: MutableArray<int> = MutableArray<int>(triangles * 16);
  if (triangles > 0) {
    const bounds: MutableArray<int> = PrepareTriangles(input, order);
    BuildNode(nodes, bounds, order, 0, 0, triangles);
  }
  return { input: input, nodes: nodes, order: order, rayOffset: rayOffset, rayCount: rayCount };
}
