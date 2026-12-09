// Starting points use an exact 1/32 grid, including the minimizer and
// points on both sides of the valley with a mixture of Hessian signs.
const starts = [
  [-40, 32], [0, 0], [-32, 0], [64, 120], [16, -16], [-60, 85], [-8, 28], [32, 32],
  [32, 8], [39, 76], [-24, -31], [40, 28], [-44, 20], [58, 97], [15, 70], [-63, 120],
  [0, 32], [-16, 52], [52, -12], [51, 85], [-25, 16], [22, -20], [-35, 37], [-2, -27],
  [-53, 15], [15, 30], [47, 74], [3, 12], [-9, 67], [8, -8], [27, 21], [42, 55],
];
const reference = new Map();
const indexFor = row => (row + 3 * Math.floor(row / starts.length)) % starts.length;
const objective = (x, y) => (1 - x) ** 2 + 100 * (y - x ** 2) ** 2;

function solveReference([initialX, initialY]) {
  let x = initialX / 32;
  let y = initialY / 32;
  let steps = 0;
  let trials = 0;
  for (let iteration = 0; iteration < 96; iteration++) {
    const residual = y - x ** 2;
    const gx = 2 * (x - 1) - 400 * x * residual;
    const gy = 200 * residual;
    const gradientSquared = gx ** 2 + gy ** 2;
    if (gradientSquared <= 1e-12) break;

    // Eliminate dy from the two Newton equations rather than computing
    // the Hessian determinant and both components with Cramer's rule.
    const pivot = 1 - 200 * residual;
    let dx = pivot > 2.5e-11 ? (1 - x) / pivot : -gx;
    let dy = pivot > 2.5e-11 ? 2 * x * dx - residual : -gy;
    let slope = gx * dx + gy * dy;
    if (slope >= 0) {
      dx = -gx;
      dy = -gy;
      slope = -gradientSquared;
    }

    const current = objective(x, y);
    let accepted = false;
    for (let attempt = 0; attempt < 32; attempt++) {
      const scale = 2 ** -attempt;
      const nextX = x + dx * scale;
      const nextY = y + dy * scale;
      trials++;
      if (objective(nextX, nextY) <= current + 1e-4 * scale * slope) {
        [x, y] = [nextX, nextY];
        steps++;
        accepted = true;
        break;
      }
    }
    if (!accepted) break;
  }
  if (!(objective(x, y) <= 1e-10)) throw new Error(`Reference failed to converge from ${initialX}, ${initialY}`);
  return { steps, trials };
}

export function fixture(rows) {
  if (rows === 3) return Uint8Array.of(1, 0);
  const bytes = new Uint8Array(2 * rows);
  for (let row = 0; row < rows; row++) {
    const [x, y] = starts[indexFor(row)];
    bytes[2 * row] = 128 + x;
    bytes[2 * row + 1] = 128 + y;
  }
  return bytes;
}

export function expected(rows, seed) {
  if (rows === 3) return 1000003;
  let digest = (17 * 131 + seed) % 1000003;
  for (let row = 0; row < rows; row++) {
    const index = indexFor(row);
    if (!reference.has(index)) reference.set(index, solveReference(starts[index]));
    const { steps, trials } = reference.get(index);
    digest = (digest * 131 + steps) % 1000003;
    digest = (digest * 131 + trials) % 1000003;
  }
  return digest;
}
