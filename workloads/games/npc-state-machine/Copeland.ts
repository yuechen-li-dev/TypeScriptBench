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

flow Agent(tape: int[], start: int) -> int {
  board {
    offset: int = start;
    trace: int = 0;
  }

  state Patrol initial {
    const event: int = tape[board.offset];
    const strength: int = tape[board.offset + 1];
    board.offset = board.offset + 2;
    if (event == 4) {
      board.trace = 28 * 4 + (strength & 3);
      transition Recover;
    }
    if (event == 1 && strength >= 64) {
      board.trace = 17 * 4 + (strength & 3);
      transition Chase;
    }
    if (event == 2) {
      board.trace = 10 * 4 + (strength & 3);
      transition Investigate;
    }
    board.trace = 0 * 4 + (strength & 3);
    yield;
  }

  state Investigate {
    const event: int = tape[board.offset];
    const strength: int = tape[board.offset + 1];
    board.offset = board.offset + 2;
    if (event == 4) {
      board.trace = 28 * 4 + (strength & 3);
      transition Recover;
    }
    if (event == 1 && strength >= 64) {
      board.trace = 17 * 4 + (strength & 3);
      transition Chase;
    }
    if (event == 5) {
      board.trace = 5 * 4 + (strength & 3);
      transition Patrol;
    }
    board.trace = 8 * 4 + (strength & 3);
    yield;
  }

  state Chase {
    const event: int = tape[board.offset];
    const strength: int = tape[board.offset + 1];
    board.offset = board.offset + 2;
    if (event == 4) {
      board.trace = 28 * 4 + (strength & 3);
      transition Recover;
    }
    if (event == 3) {
      board.trace = 11 * 4 + (strength & 3);
      transition Investigate;
    }
    if (event == 1 && strength >= 64) {
      board.trace = 17 * 4 + (strength & 3);
      transition Chase;
    }
    board.trace = 16 * 4 + (strength & 3);
    yield;
  }

  state Recover {
    const event: int = tape[board.offset];
    const strength: int = tape[board.offset + 1];
    board.offset = board.offset + 2;
    if (event == 4) {
      board.trace = 28 * 4 + (strength & 3);
      transition Recover;
    }
    if (event == 5) {
      board.trace = 5 * 4 + (strength & 3);
      transition Patrol;
    }
    board.trace = 24 * 4 + (strength & 3);
    yield;
  }
}

export function Rollup(replay: Replay, seed: int): MutableArray<int> {
  const trace: MutableArray<int> = MutableArray<int>(replay.agents * 64 + 1);
  if (!replay.valid) { trace[0] = -1; return trace; }
  trace[0] = seed;
  let output: int = 1;
  for (let agent: int = 0; agent < replay.agents; agent = agent + 1) {
    let frame = Agent.start(replay.input, agent * 128);
    for (let tick: int = 0; tick < 64; tick = tick + 1) {
      frame = Agent.step(frame);
      trace[output] = frame.board.trace;
      output = output + 1;
    }
  }
  return trace;
}