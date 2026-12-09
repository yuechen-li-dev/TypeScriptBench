const vectorCount = 32;
const cache = new Map();

function makeFixture(rows) {
  let state = 80341;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state >>> 8;
  }

  const matrix = [];
  const byColumn = Array.from({ length: rows }, () => []);
  for (let row = 0; row < rows; row++) {
    const count = Math.min(rows, row % 8 === 0 ? 32 : 4 + random() % 16);
    const selected = new Set();
    while (selected.size < count) selected.add(random() % rows);
    const columns = [...selected].sort((a, b) => a - b);
    matrix.push(count);
    for (const column of columns) {
      const code = random() % 256;
      matrix.push(column & 255, column >> 8, code);
      byColumn[column].push({ row, weight: code - 128 });
    }
  }

  const bytes = new Uint8Array(matrix.length + rows * vectorCount);
  bytes.set(matrix);
  for (let index = matrix.length; index < bytes.length; index++) {
    bytes[index] = random() % 256;
  }
  return { bytes, byColumn, vectorOffset: matrix.length };
}

function data(rows) {
  if (!cache.has(rows)) cache.set(rows, makeFixture(rows));
  return cache.get(rows);
}

export function fixture(rows) {
  if (rows === 3) return Uint8Array.of(1, 0);
  return data(rows).bytes;
}

export function expected(rows, seed) {
  if (rows === 3) return 1000003;
  const entry = data(rows);
  if (!entry.reference) {
    // Scatter integer numerators by column. Every product has denominator 256.
    const values = new Int32Array(rows * vectorCount);
    for (let vector = 0; vector < vectorCount; vector++) {
      const base = vector * rows;
      for (let column = 0; column < rows; column++) {
        const x = entry.bytes[entry.vectorOffset + base + column] - 128;
        for (const { row, weight } of entry.byColumn[column]) {
          values[base + row] += weight * x;
        }
      }
    }
    entry.reference = values;
  }

  let digest = (17 * 131 + seed) % 1000003;
  for (const value of entry.reference) digest = (digest * 131 + value + 655360) % 1000003;
  return digest;
}
