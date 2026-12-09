export type CopelandProfile = "Copeland";

record ColoredOutlines {
  edges: MutableArray<int>;
  offsets: MutableArray<int>;
  valid: boolean;
}

export function Parse(input: int[], rows: int): ColoredOutlines {
  const edges: MutableArray<int> = MutableArray<int>(input.length * 3);
  const offsets: MutableArray<int> = MutableArray<int>(rows + 1);
  let cursor: int = 0;
  let written: int = 0;
  for (let shape: int = 0; shape < rows; shape = shape + 1) {
    offsets[shape] = written;
    if (cursor >= input.length) { return { edges: edges, offsets: offsets, valid: false }; }
    const count: int = input[cursor];
    cursor = cursor + 1;
    const end: int = cursor + count * 2;
    if (count < 3 || end > input.length) { return { edges: edges, offsets: offsets, valid: false }; }
    for (let edge: int = 0; edge < count; edge = edge + 1) {
      const vertex: int = cursor + edge * 2;
      const next: int = cursor + ((edge + 1) % count) * 2;
      const ax: int = input[vertex] * 2;
      const ay: int = input[vertex + 1] * 2;
      const bx: int = input[next] * 2;
      const by: int = input[next + 1] * 2;
      const dx: int = bx - ax;
      const dy: int = by - ay;
      const lengthSquared: int = dx * dx + dy * dy;
      if (ax >= 64 || ay >= 64 || bx >= 64 || by >= 64 || lengthSquared == 0) {
        return { edges: edges, offsets: offsets, valid: false };
      }
      const color: int = edge % 3;
      let mask: int = 3;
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
function Quantize(cross: int, lengthSquared: int): int {
  const target: float = Float.From(cross) * Float.From(cross) * 64.0;
  let low: int = 0;
  let high: int = 129;
  while (high - low > 1) {
    const middle: int = (low + high) >> 1;
    if (Float.From(middle * middle * lengthSquared) <= target) {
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
function Sample(edges: MutableArray<int>, start: int, end: int, x: int, y: int,
  closest: MutableArray<int>, image: MutableArray<int>, output: int): void {
  for (let channel: int = 0; channel < 3; channel = channel + 1) {
    closest[channel] = 1000000;
    closest[channel + 3] = 1;
    closest[channel + 6] = 0;
    closest[channel + 9] = 1;
  }
  for (let edge: int = start; edge < end; edge = edge + 6) {
    const dx: int = edges[edge + 2];
    const dy: int = edges[edge + 3];
    const qx: int = x - edges[edge];
    const qy: int = y - edges[edge + 1];
    const lengthSquared: int = edges[edge + 4];
    const mask: int = edges[edge + 5];
    const cross: int = dx * qy - dy * qx;
    const dot: int = dx * qx + dy * qy;
    let numerator: int = cross * cross;
    let denominator: int = lengthSquared;
    if (dot <= 0) {
      numerator = qx * qx + qy * qy;
      denominator = 1;
    } else if (dot >= lengthSquared) {
      const ex: int = qx - dx;
      const ey: int = qy - dy;
      numerator = ex * ex + ey * ey;
      denominator = 1;
    }
    for (let channel: int = 0; channel < 3; channel = channel + 1) {
      if ((mask & (1 << channel)) == 0) { continue; }
      const candidate: float = Float.From(numerator) * Float.From(closest[channel + 3]);
      const incumbent: float = Float.From(closest[channel]) * Float.From(denominator);
      const previousCross: int = closest[channel + 6];
      if (candidate < incumbent
        || (candidate == incumbent
          && Float.From(cross * cross) * Float.From(closest[channel + 9])
            > Float.From(previousCross * previousCross) * Float.From(lengthSquared))) {
        closest[channel] = numerator;
        closest[channel + 3] = denominator;
        closest[channel + 6] = cross;
        closest[channel + 9] = lengthSquared;
      }
    }
  }
  for (let channel: int = 0; channel < 3; channel = channel + 1) {
    image[output + channel] = Quantize(closest[channel + 6], closest[channel + 9]);
  }
}

export function Rollup(outlines: ColoredOutlines, seed: int): MutableArray<int> {
  const rows: int = outlines.offsets.length - 1;
  const image: MutableArray<int> = MutableArray<int>(1 + rows * 3072);
  if (!outlines.valid) { image[0] = -1; return image; }
  image[0] = seed;
  const closest: MutableArray<int> = MutableArray<int>(12);
  let output: int = 1;
  for (let shape: int = 0; shape < rows; shape = shape + 1) {
    const start: int = outlines.offsets[shape];
    const end: int = outlines.offsets[shape + 1];
    for (let y: int = 1; y < 64; y = y + 2) {
      for (let x: int = 1; x < 64; x = x + 2) {
        Sample(outlines.edges, start, end, x, y, closest, image, output);
        output = output + 3;
      }
    }
  }
  return image;
}

export function Rank(image: MutableArray<int>): int {
  if (image[0] < 0) { return 1000003; }
  let digest: int = 17;
  for (let index: int = 0; index < image.length; index = index + 1) {
    digest = (digest * 131 + image[index]) % 1000003;
  }
  return digest;
}