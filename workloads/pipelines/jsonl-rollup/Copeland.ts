export type CopelandProfile = "Copeland";

function SkipSpace(line: string, start: int): int {
  let index: int = start;
  while (index < line.length) {
    const code: int = String.CodeAt(line, index);
    if (code != 32 && code != 9 && code != 13) {
      return index;
    }
    index = index + 1;
  }
  return index;
}

function Consume(line: string, cursor: MutableArray<int>, delimiter: int): boolean {
  const index: int = SkipSpace(line, cursor[0]);
  if (index == line.length || String.CodeAt(line, index) != delimiter) {
    return false;
  }
  cursor[0] = index + 1;
  return true;
}

function ReadInteger(line: string, cursor: MutableArray<int>, maximum: int): boolean {
  let index: int = SkipSpace(line, cursor[0]);
  const start: int = index;
  let value: int = 0;
  while (index < line.length) {
    const digit: int = String.CodeAt(line, index) - 48;
    if (digit < 0 || digit > 9) {
      break;
    }
    if (index > start && (String.CodeAt(line, start) == 48 || value > maximum)) {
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

function ParseRow(line: string, cursor: MutableArray<int>, output: MutableArray<int>, offset: int): boolean {
  cursor[0] = 0;
  if (!Consume(line, cursor, 91) || !ReadInteger(line, cursor, 20000000)) {
    return false;
  }
  const customer: int = cursor[1];
  if (customer == 0 || !Consume(line, cursor, 44) || !ReadInteger(line, cursor, 10000)) {
    return false;
  }
  const cents: int = cursor[1];
  if (!Consume(line, cursor, 44) || !ReadInteger(line, cursor, 1)) {
    return false;
  }
  const settled: int = cursor[1];
  if (!Consume(line, cursor, 93) || SkipSpace(line, cursor[0]) != line.length) {
    return false;
  }
  output[offset] = customer;
  output[offset + 1] = cents;
  output[offset + 2] = settled;
  return true;
}

export function Parse(input: string, rows: int): MutableArray<int> {
  const lines: string[] = String.Split(input, String.FromCode(10));
  let count: int = lines.length;
  if (lines[count - 1] == "") {
    count = count - 1;
  }
  const output: MutableArray<int> = MutableArray<int>(rows * 3 + 1);
  if (count != rows) {
    output[0] = -1;
    return output;
  }
  const cursor: MutableArray<int> = MutableArray<int>(2);
  for (let index: int = 0; index < rows; index = index + 1) {
    if (!ParseRow(lines[index], cursor, output, 1 + index * 3)) {
      output[0] = output[0] + 1;
    }
  }
  return output;
}
