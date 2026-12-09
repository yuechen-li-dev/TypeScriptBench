export type CopelandProfile = "Copeland";

record StartingPoints {
  points: MutableArray<float>;
  rows: int;
  valid: boolean;
}

export function Parse(input: int[], rows: int): StartingPoints {
  if (rows < 0 || rows > 32768 || input.length != rows * 2) {
    return { points: MutableArray<float>(0), rows: 0, valid: false };
  }
  const points: MutableArray<float> = MutableArray<float>(input.length);
  for (let index: int = 0; index < input.length; index = index + 1) {
    points[index] = Float.From(input[index] - 128) * 0.03125;
  }
  return { points: points, rows: rows, valid: true };
}

function Objective(x: float, y: float): float {
  const a: float = 1.0 - x;
  const b: float = y - x * x;
  return a * a + 100.0 * b * b;
}

function Solve(startX: float, startY: float, output: MutableArray<float>, base: int): void {
  let x: float = startX;
  let y: float = startY;
  let steps: int = 0;
  let trials: int = 0;
  for (let iteration: int = 0; iteration < 96; iteration = iteration + 1) {
    const residual: float = y - x * x;
    const gx: float = 2.0 * (x - 1.0) - 400.0 * x * residual;
    const gy: float = 200.0 * residual;
    if (gx * gx + gy * gy <= 0.000000000001) { break; }
    const hxx: float = 2.0 - 400.0 * residual + 800.0 * x * x;
    const hxy: float = -400.0 * x;
    const determinant: float = 200.0 * hxx - hxy * hxy;
    let dx: float = -gx;
    let dy: float = -gy;
    if (determinant > 0.00000001) {
      dx = (hxy * gy - 200.0 * gx) / determinant;
      dy = (hxy * gx - hxx * gy) / determinant;
    }
    let slope: float = gx * dx + gy * dy;
    if (slope >= 0.0) {
      dx = -gx;
      dy = -gy;
      slope = -(gx * gx + gy * gy);
    }
    const objective: float = Objective(x, y);
    let alpha: float = 1.0;
    let accepted: boolean = false;
    for (let attempt: int = 0; attempt < 32; attempt = attempt + 1) {
      const nextX: float = x + alpha * dx;
      const nextY: float = y + alpha * dy;
      trials = trials + 1;
      if (Objective(nextX, nextY) <= objective + 0.0001 * alpha * slope) {
        x = nextX;
        y = nextY;
        steps = steps + 1;
        accepted = true;
        break;
      }
      alpha = alpha * 0.5;
    }
    if (!accepted) { break; }
  }
  output[base] = x;
  output[base + 1] = y;
  output[base + 2] = Float.From(steps);
  output[base + 3] = Float.From(trials);
}

export function Rollup(inputs: StartingPoints, seed: int): MutableArray<float> {
  const output: MutableArray<float> = MutableArray<float>(1 + 4 * inputs.rows);
  if (!inputs.valid) { output[0] = -1.0; return output; }
  output[0] = Float.From(seed);
  for (let row: int = 0; row < inputs.rows; row = row + 1) {
    Solve(inputs.points[row * 2], inputs.points[row * 2 + 1], output, 1 + row * 4);
  }
  return output;
}

export function Rank(output: MutableArray<float>): int {
  if (output[0] < 0.0) { return 1000003; }
  let digest: int = (17 * 131 + Int.Floor(output[0])) % 1000003;
  for (let base: int = 1; base < output.length; base = base + 4) {
    const x: float = output[base];
    const y: float = output[base + 1];
    if (!(Objective(x, y) <= 0.0000000001)) { return 1000003; }
    digest = (digest * 131 + Int.Floor(output[base + 2])) % 1000003;
    digest = (digest * 131 + Int.Floor(output[base + 3])) % 1000003;
  }
  return digest;
}
