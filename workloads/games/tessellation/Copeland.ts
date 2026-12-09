export type CopelandProfile = "Copeland";

record Outlines {
  input: int[];
  offsets: MutableArray<int>;
  valid: boolean;
}

export function Parse(input: int[], rows: int): Outlines {
  const offsets: MutableArray<int> = MutableArray<int>(rows + 1);
  let position: int = 0;
  for (let shape: int = 0; shape < rows; shape = shape + 1) {
    offsets[shape] = position;
    if (position >= input.length) { return { input: input, offsets: offsets, valid: false }; }
    const rings: int = input[position];
    position = position + 1;
    if (rings == 0) { return { input: input, offsets: offsets, valid: false }; }
    for (let ring: int = 0; ring < rings; ring = ring + 1) {
      if (position >= input.length) { return { input: input, offsets: offsets, valid: false }; }
      const vertices: int = input[position];
      position = position + 1;
      const end: int = position + vertices * 2;
      if (vertices < 4 || end > input.length) { return { input: input, offsets: offsets, valid: false }; }
      for (let vertex: int = position; vertex < end; vertex = vertex + 2) {
        let next: int = vertex + 2;
        if (next == end) { next = position; }
        const x: int = input[vertex];
        const y: int = input[vertex + 1];
        const sameX: boolean = x == input[next];
        const sameY: boolean = y == input[next + 1];
        if (x >= 32 || y >= 32 || sameX == sameY) {
          return { input: input, offsets: offsets, valid: false };
        }
      }
      position = end;
    }
  }
  offsets[rows] = position;
  return { input: input, offsets: offsets, valid: position == input.length };
}

// All shapes share the integer lattice. A mesh index is y * 32 + x.
function EmitBand(input: int[], start: int, bottom: int, top: int, xCuts: MutableArray<int>,
  crossings: MutableArray<int>, mesh: MutableList<int>): void {
  for (let x: int = 0; x < 32; x = x + 1) { crossings[x] = 0; }
  const rings: int = input[start];
  let cursor: int = start + 1;
  for (let ring: int = 0; ring < rings; ring = ring + 1) {
    const end: int = cursor + 1 + input[cursor] * 2;
    cursor = cursor + 1;
    let previous: int = end - 2;
    for (let vertex: int = cursor; vertex < end; vertex = vertex + 2) {
      const x: int = input[vertex];
      const y: int = input[vertex + 1];
      const previousY: int = input[previous + 1];
      if (x == input[previous] && ((y <= bottom && previousY >= top) || (previousY <= bottom && y >= top))) {
        crossings[x] = 1 - crossings[x];
      }
      previous = vertex;
    }
    cursor = end;
  }
  let inside: int = 0;
  let left: int = -1;
  for (let right: int = 0; right < 32; right = right + 1) {
    if (xCuts[right] == 0) { continue; }
    if (inside != 0) {
      const a: int = bottom * 32 + left;
      const b: int = bottom * 32 + right;
      const c: int = top * 32 + right;
      const d: int = top * 32 + left;
      mesh.append(a);
      mesh.append(b);
      mesh.append(c);
      mesh.append(a);
      mesh.append(c);
      mesh.append(d);
    }
    inside = (inside + crossings[right]) % 2;
    left = right;
  }
}

export function Rollup(outlines: Outlines, seed: int): MutableList<int> {
  const mesh: MutableList<int> = MutableList<int>();
  if (!outlines.valid) { mesh.append(-1); return mesh; }
  mesh.append(seed);
  const xCuts: MutableArray<int> = MutableArray<int>(32);
  const yCuts: MutableArray<int> = MutableArray<int>(32);
  const crossings: MutableArray<int> = MutableArray<int>(32);
  const input: int[] = outlines.input;
  for (let shape: int = 0; shape + 1 < outlines.offsets.length; shape = shape + 1) {
    for (let axis: int = 0; axis < 32; axis = axis + 1) {
      xCuts[axis] = 0;
      yCuts[axis] = 0;
    }
    const start: int = outlines.offsets[shape];
    const rings: int = input[start];
    let cursor: int = start + 1;
    for (let ring: int = 0; ring < rings; ring = ring + 1) {
      const end: int = cursor + 1 + input[cursor] * 2;
      for (let vertex: int = cursor + 1; vertex < end; vertex = vertex + 2) {
        xCuts[input[vertex]] = 1;
        yCuts[input[vertex + 1]] = 1;
      }
      cursor = end;
    }
    mesh.append(1024);
    let bottom: int = -1;
    for (let top: int = 0; top < 32; top = top + 1) {
      if (yCuts[top] == 0) { continue; }
      if (bottom >= 0) { EmitBand(input, start, bottom, top, xCuts, crossings, mesh); }
      bottom = top;
    }
  }
  return mesh;
}

export function Rank(mesh: MutableList<int>): int {
  if (mesh[0] < 0) { return 1000003; }
  let digest: int = 17;
  for (let index: int = 0; index < mesh.length; index = index + 1) {
    digest = (digest * 131 + mesh[index]) % 1000003;
  }
  return digest;
}