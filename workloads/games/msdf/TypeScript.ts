interface ColoredOutlines {
  edges: number[];
  offsets: number[];
  valid: boolean;
}

function Parse(input: number[], rows: number): ColoredOutlines {
  const edges: number[] = new Array<number>(input.length * 3).fill(0);
  const offsets: number[] = new Array<number>(rows + 1).fill(0);
  let cursor: number = 0;
  let written: number = 0;
  for (let shape: number = 0; shape < rows; shape = shape + 1) {
    offsets[shape] = written;
    if (cursor >= input.length) { return { edges: edges, offsets: offsets, valid: false }; }
    const count: number = input[cursor];
    cursor = cursor + 1;
    const end: number = cursor + count * 2;
    if (count < 3 || end > input.length) { return { edges: edges, offsets: offsets, valid: false }; }
    for (let edge: number = 0; edge < count; edge = edge + 1) {
      const vertex: number = cursor + edge * 2;
      const next: number = cursor + ((edge + 1) % count) * 2;
      const ax: number = input[vertex] * 2;
      const ay: number = input[vertex + 1] * 2;
      const bx: number = input[next] * 2;
      const by: number = input[next + 1] * 2;
      const dx: number = bx - ax;
      const dy: number = by - ay;
      const lengthSquared: number = dx * dx + dy * dy;
      if (ax >= 64 || ay >= 64 || bx >= 64 || by >= 64 || lengthSquared == 0) {
        return { edges: edges, offsets: offsets, valid: false };
      }
      const color: number = edge % 3;
      let mask: number = 3;
      if (color == 1 || (edge + 1 == count && color == 0)) {
        mask = 6;
      } else if (color == 2) {
        mask = 5;
      }
      edges[written] = ax;
      edges[written + 1] = ay;
      edges[written + 2] = dx;
      edges[written + 3] = dy;
      edges[written + 4] = lengthSquared;
      edges[written + 5] = mask;
      written = written + 6;
    }
    cursor = end;
  }
  offsets[rows] = written;
  return { edges: edges, offsets: offsets, valid: cursor == input.length };
}

// Quantize signed perpendicular distance to an unsigned eight-bit channel.
// Compare squared thresholds so the same integer quantization works on both targets.
function Quantize(cross: number, lengthSquared: number): number {
  const target: number = (cross) * (cross) * 64.0;
  let low: number = 0;
  let high: number = 129;
  while (high - low > 1) {
    const middle: number = (low + high) >> 1;
    if ((middle * middle * lengthSquared) <= target) {
      low = middle;
    } else {
      high = middle;
    }
  }
  if (cross < 0) { return 128 - low; }
  if (low >= 127) { return 255; }
  return 128 + low;
}

// Store the closest edge per channel. At equal endpoint distances, prefer the
// edge more perpendicular to the sample-to-endpoint vector.
function Sample(edges: number[], start: number, end: number, x: number, y: number,
  closest: number[], image: number[], output: number): void {
  for (let channel: number = 0; channel < 3; channel = channel + 1) {
    closest[channel] = 1000000;
    closest[channel + 3] = 1;
    closest[channel + 6] = 0;
    closest[channel + 9] = 1;
  }
  for (let edge: number = start; edge < end; edge = edge + 6) {
    const dx: number = edges[edge + 2];
    const dy: number = edges[edge + 3];
    const qx: number = x - edges[edge];
    const qy: number = y - edges[edge + 1];
    const lengthSquared: number = edges[edge + 4];
    const mask: number = edges[edge + 5];
    const cross: number = dx * qy - dy * qx;
    const dot: number = dx * qx + dy * qy;
    let numerator: number = cross * cross;
    let denominator: number = lengthSquared;
    if (dot <= 0) {
      numerator = qx * qx + qy * qy;
      denominator = 1;
    } else if (dot >= lengthSquared) {
      const ex: number = qx - dx;
      const ey: number = qy - dy;
      numerator = ex * ex + ey * ey;
      denominator = 1;
    }
    for (let channel: number = 0; channel < 3; channel = channel + 1) {
      if ((mask & (1 << channel)) == 0) { continue; }
      const candidate: number = (numerator) * (closest[channel + 3]);
      const incumbent: number = (closest[channel]) * (denominator);
      const previousCross: number = closest[channel + 6];
      if (candidate < incumbent
        || (candidate == incumbent
          && (cross * cross) * (closest[channel + 9])
            > (previousCross * previousCross) * (lengthSquared))) {
        closest[channel] = numerator;
        closest[channel + 3] = denominator;
        closest[channel + 6] = cross;
        closest[channel + 9] = lengthSquared;
      }
    }
  }
  for (let channel: number = 0; channel < 3; channel = channel + 1) {
    image[output + channel] = Quantize(closest[channel + 6], closest[channel + 9]);
  }
}

function Rollup(outlines: ColoredOutlines, seed: number): number[] {
  const rows: number = outlines.offsets.length - 1;
  const image: number[] = new Array<number>(1 + rows * 3072).fill(0);
  if (!outlines.valid) { image[0] = -1; return image; }
  image[0] = seed;
  const closest: number[] = new Array<number>(12).fill(0);
  let output: number = 1;
  for (let shape: number = 0; shape < rows; shape = shape + 1) {
    const start: number = outlines.offsets[shape];
    const end: number = outlines.offsets[shape + 1];
    for (let y: number = 1; y < 64; y = y + 2) {
      for (let x: number = 1; x < 64; x = x + 2) {
        Sample(outlines.edges, start, end, x, y, closest, image, output);
        output = output + 3;
      }
    }
  }
  return image;
}

function Rank(image: number[]): number {
  if (image[0] < 0) { return 1000003; }
  let digest: number = 17;
  for (let index: number = 0; index < image.length; index = index + 1) {
    digest = (digest * 131 + image[index]) % 1000003;
  }
  return digest;
}