interface Outlines {
  input: number[];
  offsets: number[];
  valid: boolean;
}

function Parse(input: number[], rows: number): Outlines {
  const offsets: number[] = new Array<number>(rows + 1).fill(0);
  let position: number = 0;
  for (let shape: number = 0; shape < rows; shape = shape + 1) {
    offsets[shape] = position;
    if (position >= input.length) { return { input: input, offsets: offsets, valid: false }; }
    const rings: number = input[position];
    position = position + 1;
    if (rings == 0) { return { input: input, offsets: offsets, valid: false }; }
    for (let ring: number = 0; ring < rings; ring = ring + 1) {
      if (position >= input.length) { return { input: input, offsets: offsets, valid: false }; }
      const vertices: number = input[position];
      position = position + 1;
      const end: number = position + vertices * 2;
      if (vertices < 4 || end > input.length) { return { input: input, offsets: offsets, valid: false }; }
      for (let vertex: number = position; vertex < end; vertex = vertex + 2) {
        let next: number = vertex + 2;
        if (next == end) { next = position; }
        const x: number = input[vertex];
        const y: number = input[vertex + 1];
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
function EmitBand(input: number[], start: number, bottom: number, top: number, xCuts: number[],
  crossings: number[], mesh: number[]): void {
  for (let x: number = 0; x < 32; x = x + 1) { crossings[x] = 0; }
  const rings: number = input[start];
  let cursor: number = start + 1;
  for (let ring: number = 0; ring < rings; ring = ring + 1) {
    const end: number = cursor + 1 + input[cursor] * 2;
    cursor = cursor + 1;
    let previous: number = end - 2;
    for (let vertex: number = cursor; vertex < end; vertex = vertex + 2) {
      const x: number = input[vertex];
      const y: number = input[vertex + 1];
      const previousY: number = input[previous + 1];
      if (x == input[previous] && ((y <= bottom && previousY >= top) || (previousY <= bottom && y >= top))) {
        crossings[x] = 1 - crossings[x];
      }
      previous = vertex;
    }
    cursor = end;
  }
  let inside: number = 0;
  let left: number = -1;
  for (let right: number = 0; right < 32; right = right + 1) {
    if (xCuts[right] == 0) { continue; }
    if (inside != 0) {
      const a: number = bottom * 32 + left;
      const b: number = bottom * 32 + right;
      const c: number = top * 32 + right;
      const d: number = top * 32 + left;
      mesh.push(a);
      mesh.push(b);
      mesh.push(c);
      mesh.push(a);
      mesh.push(c);
      mesh.push(d);
    }
    inside = (inside + crossings[right]) % 2;
    left = right;
  }
}

function Rollup(outlines: Outlines, seed: number): number[] {
  const mesh: number[] = [];
  if (!outlines.valid) { mesh.push(-1); return mesh; }
  mesh.push(seed);
  const xCuts: number[] = new Array<number>(32).fill(0);
  const yCuts: number[] = new Array<number>(32).fill(0);
  const crossings: number[] = new Array<number>(32).fill(0);
  const input: number[] = outlines.input;
  for (let shape: number = 0; shape + 1 < outlines.offsets.length; shape = shape + 1) {
    for (let axis: number = 0; axis < 32; axis = axis + 1) {
      xCuts[axis] = 0;
      yCuts[axis] = 0;
    }
    const start: number = outlines.offsets[shape];
    const rings: number = input[start];
    let cursor: number = start + 1;
    for (let ring: number = 0; ring < rings; ring = ring + 1) {
      const end: number = cursor + 1 + input[cursor] * 2;
      for (let vertex: number = cursor + 1; vertex < end; vertex = vertex + 2) {
        xCuts[input[vertex]] = 1;
        yCuts[input[vertex + 1]] = 1;
      }
      cursor = end;
    }
    mesh.push(1024);
    let bottom: number = -1;
    for (let top: number = 0; top < 32; top = top + 1) {
      if (yCuts[top] == 0) { continue; }
      if (bottom >= 0) { EmitBand(input, start, bottom, top, xCuts, crossings, mesh); }
      bottom = top;
    }
  }
  return mesh;
}

function Rank(mesh: number[]): number {
  if (mesh[0] < 0) { return 1000003; }
  let digest: number = 17;
  for (let index: number = 0; index < mesh.length; index = index + 1) {
    digest = (digest * 131 + mesh[index]) % 1000003;
  }
  return digest;
}