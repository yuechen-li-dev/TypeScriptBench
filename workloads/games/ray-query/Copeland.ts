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
  for (let triangle: int = 0; triangle < order.length; triangle = triangle + 1) {
    const base: int = triangle * 9;
    order[triangle] = triangle;
    for (let axis: int = 0; axis < 3; axis = axis + 1) {
      const a: int = input[base + axis];
      const b: int = input[base + axis + 3];
      const c: int = input[base + axis + 6];
      let low: int = a;
      let high: int = a;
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
function BuildNode(nodes: MutableArray<int>, bounds: MutableArray<int>, order: MutableArray<int>,
  node: int, first: int, end: int): int {
  const base: int = node * 8;
  let splitAxis: int = 0;
  let splitWidth: int = -1;
  let splitSum: int = 0;
  for (let axis: int = 0; axis < 3; axis = axis + 1) {
    let low: int = 255;
    let high: int = 0;
    let centroidLow: int = 765;
    let centroidHigh: int = 0;
    for (let index: int = first; index < end; index = index + 1) {
      const slot: int = order[index] * 9 + axis;
      const minimum: int = bounds[slot];
      const maximum: int = bounds[slot + 3];
      const centroid: int = bounds[slot + 6];
      if (minimum < low) { low = minimum; }
      if (maximum > high) { high = maximum; }
      if (centroid < centroidLow) { centroidLow = centroid; }
      if (centroid > centroidHigh) { centroidHigh = centroid; }
    }
    nodes[base + axis] = low;
    nodes[base + axis + 3] = high;
    const width: int = centroidHigh - centroidLow;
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
  let middle: int = first;
  for (let index: int = first; index < end; index = index + 1) {
    const id: int = order[index];
    if (2 * bounds[id * 9 + 6 + splitAxis] < splitSum) {
      order[index] = order[middle];
      order[middle] = id;
      middle = middle + 1;
    }
  }
  if (middle == first || middle == end) {
    middle = first + ((end - first) >> 1);
  }
  const left: int = node + 1;
  const right: int = BuildNode(nodes, bounds, order, left, first, middle);
  const next: int = BuildNode(nodes, bounds, order, right, middle, end);
  nodes[base + 6] = left;
  nodes[base + 7] = -right;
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
