interface Replay {
  input: number[];
  agents: number;
  valid: boolean;
}

function Parse(input: number[], rows: number): Replay {
  if (input.length != rows * 128) { return { input: input, agents: rows, valid: false }; }
  for (let offset: number = 0; offset < input.length; offset = offset + 2) {
    if (input[offset] > 5) { return { input: input, agents: rows, valid: false }; }
  }
  return { input: input, agents: rows, valid: true };
}

function Rank(trace: number[]): number {
  if (trace[0] < 0) { return 1000003; }
  let digest: number = 17;
  for (let index: number = 0; index < trace.length; index = index + 1) {
    digest = (digest * 131 + trace[index]) % 1000003;
  }
  return digest;
}

function Dispatch(state: number, event: number, strength: number): number {
  if (event == 4) { return 28; }
  switch (state) {
    case 0:
      if (event == 1 && strength >= 64) { return 17; }
      if (event == 2) { return 10; }
      return 0;
    case 1:
      if (event == 1 && strength >= 64) { return 17; }
      if (event == 5) { return 5; }
      return 8;
    case 2:
      if (event == 1 && strength >= 64) { return 17; }
      if (event == 3) { return 11; }
      return 16;
    default:
      if (event == 5) { return 5; }
      return 24;
  }
}

function Rollup(replay: Replay, seed: number): number[] {
  const trace: number[] = new Array<number>(replay.agents * 64 + 1).fill(0);
  if (!replay.valid) { trace[0] = -1; return trace; }
  trace[0] = seed;
  let output: number = 1;
  let offset: number = 0;
  for (let agent: number = 0; agent < replay.agents; agent = agent + 1) {
    let state: number = 0;
    for (let tick: number = 0; tick < 64; tick = tick + 1) {
      const event: number = replay.input[offset];
      const strength: number = replay.input[offset + 1];
      offset = offset + 2;
      const transition: number = Dispatch(state, event, strength);
      state = transition >> 3;
      trace[output] = transition * 4 + (strength & 3);
      output = output + 1;
    }
  }
  return trace;
}