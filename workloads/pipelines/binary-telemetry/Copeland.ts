export type CopelandProfile = "Copeland";

export function Parse(input: int[], rows: int): MutableArray<int> {
  const events: MutableArray<int> = MutableArray<int>(rows * 4 + 3);
  let frame: int = 0;
  let offset: int = 0;
  while (offset < input.length && frame < rows) {
    const output: int = 3 + frame * 4;
    frame = frame + 1;
    if (input.length - offset < 2) {
      events[2] = events[2] + 1;
      offset = input.length;
      break;
    }
    const length: int = input[offset] + 256 * input[offset + 1];
    offset = offset + 2;
    if (length > input.length - offset) {
      events[2] = events[2] + 1;
      offset = input.length;
      break;
    }
    if (length < 8) {
      events[1] = events[1] + 1;
      offset = offset + length;
      continue;
    }
    const sensor: int = input[offset];
    const flags: int = input[offset + 1];
    if (sensor > 31 || flags > 3) {
      events[1] = events[1] + 1;
      offset = offset + length;
      continue;
    }
    let high: int = input[offset + 5];
    if (high >= 128) {
      high = high - 256;
    }
    const value: int = input[offset + 2] + 256 * input[offset + 3]
      + 65536 * input[offset + 4] + 16777216 * high;
    events[output] = sensor + 1;
    events[output + 1] = flags;
    events[output + 2] = value;
    events[output + 3] = input[offset + 6] + 256 * input[offset + 7];
    events[0] = events[0] + 1;
    offset = offset + length;
  }
  if (frame != rows || offset != input.length) {
    events[0] = -1;
  }
  return events;
}

export function Rollup(events: MutableArray<int>, seed: int): MutableArray<int> {
  const bins: MutableArray<int> = MutableArray<int>(69);
  bins[64] = events[0];
  if (events[0] < 0) {
    return bins;
  }
  bins[65] = events[1];
  bins[66] = events[2];
  for (let offset: int = 3; offset < events.length; offset = offset + 4) {
    const sensor: int = events[offset];
    if (sensor == 0) {
      continue;
    }
    if (events[offset + 1] % 2 == 0) {
      bins[67] = bins[67] + 1;
      continue;
    }
    const value: int = events[offset + 2];
    const magnitude: int = (value % 8191 + 8191) % 8191;
    const band: int = (magnitude + events[offset + 3] + seed) % 32;
    bins[sensor - 1] = bins[sensor - 1] + 1;
    bins[32 + band] = bins[32 + band] + 1;
    bins[68] = (bins[68] + (magnitude + 1) * sensor) % 1000003;
  }
  return bins;
}

export function Rank(bins: MutableArray<int>): int {
  if (bins[64] < 0) {
    return 1000003;
  }
  let digest: int = 17;
  for (let index: int = 0; index < bins.length; index = index + 1) {
    digest = (digest * 131 + bins[index]) % 1000003;
  }
  return digest;
}
