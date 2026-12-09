export type CopelandProfile = "Copeland";

function SkipSpace(input: string, start: int, end: int): int {
  let index: int = start;
  while (index < end) {
    const code: int = String.CodeAt(input, index);
    if (code != 32 && code != 9 && code != 13) {
      return index;
    }
    index = index + 1;
  }
  return index;
}

function Consume(input: string, cursor: MutableArray<int>, delimiter: int, end: int): boolean {
  const index: int = SkipSpace(input, cursor[0], end);
  if (index == end || String.CodeAt(input, index) != delimiter) {
    return false;
  }
  cursor[0] = index + 1;
  return true;
}

function ReadInteger(input: string, cursor: MutableArray<int>, maximum: int, end: int): boolean {
  let index: int = SkipSpace(input, cursor[0], end);
  const start: int = index;
  let value: int = 0;
  while (index < end) {
    const digit: int = String.CodeAt(input, index) - 48;
    if (digit < 0 || digit > 9) {
      break;
    }
    if (index > start && (String.CodeAt(input, start) == 48 || value > maximum)) {
      return false;
    }
    value = value * 10 + digit;
    index = index + 1;
  }
  if (index == start || value > maximum) {
    return false;
  }
  cursor[0] = index;
  cursor[1] = value;
  return true;
}

function ParseRow(input: string, cursor: MutableArray<int>, output: MutableArray<int>, offset: int, start: int, end: int): boolean {
  cursor[0] = start;
  if (!Consume(input, cursor, 91, end) || !ReadInteger(input, cursor, 20000000, end)) {
    return false;
  }
  const customer: int = cursor[1];
  if (customer == 0 || !Consume(input, cursor, 44, end) || !ReadInteger(input, cursor, 10000, end)) {
    return false;
  }
  const cents: int = cursor[1];
  if (!Consume(input, cursor, 44, end) || !ReadInteger(input, cursor, 1, end)) {
    return false;
  }
  const settled: int = cursor[1];
  if (!Consume(input, cursor, 93, end) || SkipSpace(input, cursor[0], end) != end) {
    return false;
  }
  output[offset] = customer;
  output[offset + 1] = cents;
  output[offset + 2] = settled;
  return true;
}

export function Parse(input: string, rows: int): MutableArray<int> {
  const outputLength: int = rows * 3 + 1;
  const output: MutableArray<int> = MutableArray<int>(outputLength);
  const cursor: MutableArray<int> = MutableArray<int>(2);
  const newline: string = String.FromCode(10);
  const length: int = input.length;
  let row: int = 0;
  let start: int = 0;
  while (row < rows && start < length) {
    const next: int = String.IndexOf(input, newline, start);
    let end: int = next;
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
  if (row != rows || start < length) {
    const invalid: MutableArray<int> = MutableArray<int>(outputLength);
    invalid[0] = -1;
    return invalid;
  }
  return output;
}
