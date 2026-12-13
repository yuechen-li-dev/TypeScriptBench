export type CopelandProfile = "Copeland";

record Replay {
  input: int[];
  agents: int;
  valid: boolean;
}

export function Parse(input: int[], rows: int): Replay {
  if (input.length != rows * 128) { return { input: input, agents: rows, valid: false }; }
  for (let offset: int = 0; offset < input.length; offset = offset + 2) {
    if (input[offset] > 5) { return { input: input, agents: rows, valid: false }; }
  }
  return { input: input, agents: rows, valid: true };
}

export function Rank(trace: MutableArray<int>): int {
  if (trace[0] < 0) { return 1000003; }
  let digest: int = 17;
  for (let index: int = 0; index < trace.length; index = index + 1) {
    digest = (digest * 131 + trace[index]) % 1000003;
  }
  return digest;
}

function Dispatch(state: int, event: int, strength: int): int {
  if (event == 4) { return 28; }
  if (state == 0) {
    if (event == 1 && strength >= 64) { return 17; }
    if (event == 2) { return 10; }
    return 0;
  } else if (state == 1) {
    if (event == 1 && strength >= 64) { return 17; }
    if (event == 5) { return 5; }
    return 8;
  } else if (state == 2) {
    if (event == 1 && strength >= 64) { return 17; }
    if (event == 3) { return 11; }
    return 16;
  } else {
    if (event == 5) { return 5; }
    return 24;
  }
}

export function Rollup(replay: Replay, seed: int): MutableArray<int> {
  const trace: MutableArray<int> = MutableArray<int>(replay.agents * 64 + 1);
  if (!replay.valid) { trace[0] = -1; return trace; }
  trace[0] = seed;
  let output: int = 1;
  let offset: int = 0;
  for (let agent: int = 0; agent < replay.agents; agent = agent + 1) {
    let state: int = 0;
    for (let tick: int = 0; tick < 64; tick = tick + 1) {
      const event: int = replay.input[offset];
      const strength: int = replay.input[offset + 1];
      offset = offset + 2;
      const transition: int = Dispatch(state, event, strength);
      state = transition >> 3;
      trace[output] = transition * 4 + (strength & 3);
      output = output + 1;
    }
  }
  return trace;
}
