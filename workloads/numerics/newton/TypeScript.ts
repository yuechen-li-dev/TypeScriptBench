interface StartingPoints {
  points: number[];
  rows: number;
  valid: boolean;
}

function Parse(input: number[], rows: number): StartingPoints {
  if (rows < 0 || rows > 32768 || input.length !== rows * 2) {
    return { points: new Array<number>(0).fill(0), rows: 0, valid: false };
  }
  const points: number[] = new Array<number>(input.length).fill(0);
  for (let index: number = 0; index < input.length; index = index + 1) {
    points[index] = (input[index] - 128) * 0.03125;
  }
  return { points: points, rows: rows, valid: true };
}

function Objective(x: number, y: number): number {
  const a: number = 1.0 - x;
  const b: number = y - x * x;
  return a * a + 100.0 * b * b;
}

function Solve(startX: number, startY: number, output: number[], base: number): void {
  let x: number = startX;
  let y: number = startY;
  let steps: number = 0;
  let trials: number = 0;
  for (let iteration: number = 0; iteration < 96; iteration = iteration + 1) {
    const residual: number = y - x * x;
    const gx: number = 2.0 * (x - 1.0) - 400.0 * x * residual;
    const gy: number = 200.0 * residual;
    if (gx * gx + gy * gy <= 0.000000000001) { break; }
    const hxx: number = 2.0 - 400.0 * residual + 800.0 * x * x;
    const hxy: number = -400.0 * x;
    const determinant: number = 200.0 * hxx - hxy * hxy;
    let dx: number = -gx;
    let dy: number = -gy;
    if (determinant > 0.00000001) {
      dx = (hxy * gy - 200.0 * gx) / determinant;
      dy = (hxy * gx - hxx * gy) / determinant;
    }
    let slope: number = gx * dx + gy * dy;
    if (slope >= 0.0) {
      dx = -gx;
      dy = -gy;
      slope = -(gx * gx + gy * gy);
    }
    const objective: number = Objective(x, y);
    let alpha: number = 1.0;
    let accepted: boolean = false;
    for (let attempt: number = 0; attempt < 32; attempt = attempt + 1) {
      const nextX: number = x + alpha * dx;
      const nextY: number = y + alpha * dy;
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
  output[base + 2] = steps;
  output[base + 3] = trials;
}

function Rollup(inputs: StartingPoints, seed: number): number[] {
  const output: number[] = new Array<number>(1 + 4 * inputs.rows).fill(0);
  if (!inputs.valid) { output[0] = -1.0; return output; }
  output[0] = seed;
  for (let row: number = 0; row < inputs.rows; row = row + 1) {
    Solve(inputs.points[row * 2], inputs.points[row * 2 + 1], output, 1 + row * 4);
  }
  return output;
}

function Rank(output: number[]): number {
  if (output[0] < 0.0) { return 1000003; }
  let digest: number = (17 * 131 + Math.floor(output[0])) % 1000003;
  for (let base: number = 1; base < output.length; base = base + 4) {
    const x: number = output[base];
    const y: number = output[base + 1];
    if (!(Objective(x, y) <= 0.0000000001)) { return 1000003; }
    digest = (digest * 131 + Math.floor(output[base + 2])) % 1000003;
    digest = (digest * 131 + Math.floor(output[base + 3])) % 1000003;
  }
  return digest;
}
