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

enum NpcEvent { Tick, Sight, Noise, Lost, Stun, Clear }

function DecodeEvent(code: int): NpcEvent {
  if (code <= 0) { return NpcEvent.Tick; }
  if (code == 1) { return NpcEvent.Sight; }
  if (code == 2) { return NpcEvent.Noise; }
  if (code == 3) { return NpcEvent.Lost; }
  if (code == 4) { return NpcEvent.Stun; }
  if (code == 5) { return NpcEvent.Clear; }
  return NpcEvent.Tick;
}

flow Agent(tape: int[], start: int) -> int {
  board {
    offset: int = start;
    trace: int = 0;
  }

  state Patrol initial {
    const event = DecodeEvent(tape[board.offset]);
    const strength: int = tape[board.offset + 1];
    const sample: int = strength & 3;
    const nextOffset: int = board.offset + 2;
    transition match event {
      Tick => {
        board = { offset: nextOffset, trace: sample };
        yield;
      },
      Sight => {
        if (strength >= 64) {
          board = { offset: nextOffset, trace: 17 * 4 + sample };
          transition Chase;
        }
        board = { offset: nextOffset, trace: sample };
        yield;
      },
      Noise => {
        board = { offset: nextOffset, trace: 10 * 4 + sample };
        transition Investigate;
      },
      Lost => {
        board = { offset: nextOffset, trace: sample };
        yield;
      },
      Stun => {
        board = { offset: nextOffset, trace: 28 * 4 + sample };
        transition Recover;
      },
      Clear => {
        board = { offset: nextOffset, trace: sample };
        yield;
      },
    }
  }

  state Investigate {
    const event = DecodeEvent(tape[board.offset]);
    const strength: int = tape[board.offset + 1];
    const sample: int = strength & 3;
    const nextOffset: int = board.offset + 2;
    transition match event {
      Tick => {
        board = { offset: nextOffset, trace: 8 * 4 + sample };
        yield;
      },
      Sight => {
        if (strength >= 64) {
          board = { offset: nextOffset, trace: 17 * 4 + sample };
          transition Chase;
        }
        board = { offset: nextOffset, trace: 8 * 4 + sample };
        yield;
      },
      Noise => {
        board = { offset: nextOffset, trace: 8 * 4 + sample };
        yield;
      },
      Lost => {
        board = { offset: nextOffset, trace: 8 * 4 + sample };
        yield;
      },
      Stun => {
        board = { offset: nextOffset, trace: 28 * 4 + sample };
        transition Recover;
      },
      Clear => {
        board = { offset: nextOffset, trace: 5 * 4 + sample };
        transition Patrol;
      },
    }
  }

  state Chase {
    const event = DecodeEvent(tape[board.offset]);
    const strength: int = tape[board.offset + 1];
    const sample: int = strength & 3;
    const nextOffset: int = board.offset + 2;
    transition match event {
      Tick => {
        board = { offset: nextOffset, trace: 16 * 4 + sample };
        yield;
      },
      Sight => {
        if (strength >= 64) {
          board = { offset: nextOffset, trace: 17 * 4 + sample };
          transition Chase;
        }
        board = { offset: nextOffset, trace: 16 * 4 + sample };
        yield;
      },
      Noise => {
        board = { offset: nextOffset, trace: 16 * 4 + sample };
        yield;
      },
      Lost => {
        board = { offset: nextOffset, trace: 11 * 4 + sample };
        transition Investigate;
      },
      Stun => {
        board = { offset: nextOffset, trace: 28 * 4 + sample };
        transition Recover;
      },
      Clear => {
        board = { offset: nextOffset, trace: 16 * 4 + sample };
        yield;
      },
    }
  }

  state Recover {
    const event = DecodeEvent(tape[board.offset]);
    const sample: int = tape[board.offset + 1] & 3;
    const nextOffset: int = board.offset + 2;
    transition match event {
      Tick => {
        board = { offset: nextOffset, trace: 24 * 4 + sample };
        yield;
      },
      Sight => {
        board = { offset: nextOffset, trace: 24 * 4 + sample };
        yield;
      },
      Noise => {
        board = { offset: nextOffset, trace: 24 * 4 + sample };
        yield;
      },
      Lost => {
        board = { offset: nextOffset, trace: 24 * 4 + sample };
        yield;
      },
      Stun => {
        board = { offset: nextOffset, trace: 28 * 4 + sample };
        transition Recover;
      },
      Clear => {
        board = { offset: nextOffset, trace: 5 * 4 + sample };
        transition Patrol;
      },
    }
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
