function SkipSpace(line: string, start: number): number {
  let index: number = start;
  while (index < line.length) {
    const code: number = line.charCodeAt(index);
    if (code !== 32 && code !== 9 && code !== 13) {
      return index;
    }
    index = index + 1;
  }
  return index;
}

function Consume(line: string, cursor: number[], delimiter: number): boolean {
  const index: number = SkipSpace(line, cursor[0]);
  if (index === line.length || line.charCodeAt(index) !== delimiter) {
    return false;
  }
  cursor[0] = index + 1;
  return true;
}

function ReadInteger(line: string, cursor: number[], maximum: number): boolean {
  let index: number = SkipSpace(line, cursor[0]);
  const start: number = index;
  let value: number = 0;
  while (index < line.length) {
    const digit: number = line.charCodeAt(index) - 48;
    if (digit < 0 || digit > 9) {
      break;
    }
    if (index > start && (line.charCodeAt(start) === 48 || value > maximum)) {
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

function ParseRow(line: string, cursor: number[], output: number[], offset: number): boolean {
  cursor[0] = 0;
  if (!Consume(line, cursor, 91) || !ReadInteger(line, cursor, 20000000)) {
    return false;
  }
  const customer: number = cursor[1];
  if (customer === 0 || !Consume(line, cursor, 44) || !ReadInteger(line, cursor, 10000)) {
    return false;
  }
  const cents: number = cursor[1];
  if (!Consume(line, cursor, 44) || !ReadInteger(line, cursor, 1)) {
    return false;
  }
  const settled: number = cursor[1];
  if (!Consume(line, cursor, 93) || SkipSpace(line, cursor[0]) !== line.length) {
    return false;
  }
  output[offset] = customer;
  output[offset + 1] = cents;
  output[offset + 2] = settled;
  return true;
}

function Parse(input: string, rows: number): number[] {
  const lines: string[] = input.split("\n");
  let count: number = lines.length;
  if (lines[count - 1] === "") {
    count = count - 1;
  }
  const output: number[] = new Array<number>(rows * 3 + 1).fill(0);
  if (count !== rows) {
    output[0] = -1;
    return output;
  }
  const cursor: number[] = new Array<number>(2).fill(0);
  for (let index: number = 0; index < rows; index = index + 1) {
    if (!ParseRow(lines[index], cursor, output, 1 + index * 3)) {
      output[0] = output[0] + 1;
    }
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
