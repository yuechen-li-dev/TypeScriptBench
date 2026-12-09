const files = new Map();
const decoded = new Map();
const mixedCycle = [[], [0, 0], [1], [2, 4], [3], [4], [], [6], [7]];

export function fixture(rows) {
  if (files.has(rows)) return files.get(rows);
  const records = [];
  let state = 425931;
  for (let node = 0; node < rows; node++) {
    const parents = new Set();
    if (rows === 6) {
      parents.add(node === 0 ? 1 : node - 1);
    } else if (node > 0 && node % 13 !== 0) {
      parents.add(node - 1);
      const extra = node % 4;
      for (let edge = 0; edge < extra; edge++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        parents.add(state % node);
      }
    }
    const dependencies = rows === mixedCycle.length ? mixedCycle[node] : [...parents];
    const record = Buffer.alloc(1 + dependencies.length * 2);
    record[0] = dependencies.length;
    let offset = 1;
    for (const parent of dependencies) {
      record.writeUInt16LE(parent, offset);
      offset += 2;
    }
    records.push(record);
  }
  let file = Buffer.concat(records);
  if (rows === 7) file = file.subarray(0, file.length - 1);
  if (rows === 8) file.writeUInt16LE(rows, 2);
  files.set(rows, file);
  return file;
}

function decode(rows) {
  if (decoded.has(rows)) return decoded.get(rows);
  const input = fixture(rows);
  const parents = [];
  const children = Array.from({length: rows}, () => []);
  let offset = 0;
  for (let node = 0; node < rows; node++) {
    if (offset >= input.length) return null;
    const count = input[offset++];
    if (count > 4 || offset + 2 * count > input.length) return null;
    const dependencies = [];
    for (let edge = 0; edge < count; edge++) {
      const parent = input.readUInt16LE(offset);
      if (parent >= rows) return null;
      offset += 2;
      dependencies.push(parent);
      children[parent].push(node);
    }
    parents.push(dependencies);
  }
  if (offset !== input.length) return null;
  const result = { parents, children };
  decoded.set(rows, result);
  return result;
}

const fold = fields => fields.reduce((digest, field) => (digest * 131 + field) % 1_000_003, 17);

export function expected(rows, seed) {
  const graph = decode(rows);
  if (!graph) return fold([1, 0, 0]);
  if (rows === 0) return fold([0, 0, 0]);
  const rootPool = Math.floor(rows / 32) + 1;
  const stack = Array.from({length: 12}, (_, index) => (seed + 17 * index) % rootPool);
  const affected = new Set();
  while (stack.length) {
    const node = stack.pop();
    if (affected.has(node)) continue;
    affected.add(node);
    for (const child of graph.children[node]) stack.push(child);
  }
  const pending = new Map();
  const order = [];
  for (const node of [...affected].sort((left, right) => left - right)) {
    const count = graph.parents[node].filter(parent => affected.has(parent)).length;
    if (count === 0) order.push(node);
    pending.set(node, count);
  }
  for (const node of order) {
    for (const child of graph.children[node]) {
      const count = pending.get(child) - 1;
      if (count === 0) order.push(child);
      pending.set(child, count);
    }
  }
  return fold([order.length < affected.size ? 2 : 0, affected.size, order.length, ...order]);
}
