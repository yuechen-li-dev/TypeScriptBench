function SkipSpace(input: string, start: number, end: number): number {
  let index: number = start;
  while (index < end) {
    const code: number = input.charCodeAt(index);
    if (code !== 32 && code !== 9 && code !== 13) {
      return index;
    }
    index = index + 1;
  }
  return index;
}

function Consume(input: string, cursor: number[], delimiter: number, end: number): boolean {
  const index: number = SkipSpace(input, cursor[0], end);
  if (index === end || input.charCodeAt(index) !== delimiter) {
    return false;
  }
  cursor[0] = index + 1;
  return true;
}

function ReadInteger(input: string, cursor: number[], maximum: number, end: number): boolean {
  let index: number = SkipSpace(input, cursor[0], end);
  const start: number = index;
  let value: number = 0;
  while (index < end) {
    const digit: number = input.charCodeAt(index) - 48;
    if (digit < 0 || digit > 9) {
      break;
    }
    if (index > start && (input.charCodeAt(start) === 48 || value > maximum)) {
      return false;
    }
    value = value * 10 + digit;
    index = index + 1;
  }
  if (index === start || value > maximum) {
    return false;
  }
  cursor[0] = index;
  cursor[1] = value;
  return true;
}

function ParseRow(input: string, cursor: number[], output: number[], offset: number, start: number, end: number): boolean {
  cursor[0] = start;
  if (!Consume(input, cursor, 91, end) || !ReadInteger(input, cursor, 20000000, end)) {
    return false;
  }
  const customer: number = cursor[1];
  if (customer === 0 || !Consume(input, cursor, 44, end) || !ReadInteger(input, cursor, 10000, end)) {
    return false;
  }
  const cents: number = cursor[1];
  if (!Consume(input, cursor, 44, end) || !ReadInteger(input, cursor, 1, end)) {
    return false;
  }
  const settled: number = cursor[1];
  if (!Consume(input, cursor, 93, end) || SkipSpace(input, cursor[0], end) !== end) {
    return false;
  }
  output[offset] = customer;
  output[offset + 1] = cents;
  output[offset + 2] = settled;
  return true;
}

function Parse(input: string, rows: number): number[] {
  const outputLength: number = rows * 3 + 1;
  const output: number[] = new Array<number>(outputLength).fill(0);
  const cursor: number[] = new Array<number>(2).fill(0);
  const newline: string = "\n";
  const length: number = input.length;
  let row: number = 0;
  let start: number = 0;
  while (row < rows && start < length) {
    const next: number = input.indexOf(newline, start);
    let end: number = next;
    if (next < 0) {
      end = length;
    }
    if (!ParseRow(input, cursor, output, 1 + row * 3, start, end)) {
      output[0] = output[0] + 1;
    }
    start = end;
    if (next >= 0) {
      start = next + 1;
    }
    row = row + 1;
  }
  if (row !== rows || start < length) {
    const invalid: number[] = new Array<number>(outputLength).fill(0);
    invalid[0] = -1;
    return invalid;
  }
  return output;
}

function CustomerKey(index: number): number {
  return 17 + index * 7919 + index % 3 * 17;
}

function Rollup(events: number[], seed: number): number[] {
  const groups: number[] = new Array<number>(68).fill(0);
  groups[64] = events[0];
  if (events[0] < 0) {
    return groups;
  }
  const keys: number[] = new Array<number>(2048).fill(0);
  const regions: number[] = new Array<number>(2048).fill(0);
  const rotation: number = (seed % 64 + 64) % 64;
  for (let index: number = 0; index < 1024; index = index + 1) {
    if (index % 11 !== 0) {
      const customer: number = CustomerKey(index);
      let slot: number = customer % 2048;
      while (keys[slot] !== 0) {
        slot = (slot + 1) % 2048;
      }
      keys[slot] = customer;
      regions[slot] = (index * 7 + rotation) % 64;
    }
  }

  for (let offset: number = 1; offset < events.length; offset = offset + 3) {
    const customer: number = events[offset];
    if (customer === 0) {
      continue;
    }
    if (events[offset + 2] === 0) {
      groups[65] = groups[65] + 1;
      continue;
    }
    let slot: number = customer % 2048;
    while (keys[slot] !== 0 && keys[slot] !== customer) {
      slot = (slot + 1) % 2048;
    }
    if (keys[slot] === 0) {
      groups[66] = groups[66] + 1;
    } else {
      const region: number = regions[slot];
      groups[region] = groups[region] + events[offset + 1];
      groups[67] = groups[67] + 1;
    }
  }
  return groups;
}

function Mix(digest: number, value: number): number {
  return (digest * 131 + value) % 1000003;
}

function Rank(groups: number[]): number {
  if (groups[64] < 0) {
    return 1000003;
  }
  const order: number[] = new Array<number>(64).fill(0);
  for (let region: number = 0; region < 64; region = region + 1) {
    let slot: number = region;
    while (slot > 0 && groups[order[slot - 1]] < groups[region]) {
      order[slot] = order[slot - 1];
      slot = slot - 1;
    }
    order[slot] = region;
  }
  let digest: number = 17;
  for (let index: number = 64; index < 68; index = index + 1) {
    digest = Mix(digest, groups[index]);
  }
  for (let rank: number = 0; rank < 5; rank = rank + 1) {
    const region: number = order[rank];
    if (groups[region] > 0) {
      digest = Mix(Mix(digest, region + 1), groups[region]);
    }
  }
  return digest;
}
