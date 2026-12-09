import { createDeusSnapshot, defineDeusMachine, stepDeusMachine } from "machinalayout/deus";
import type { DeusMachine, DeusTransitionRow } from "machinalayout/deus";

type Board = { action: number };
type Event = { type: string; strength: number };

interface Replay {
  input: number[];
  agents: number;
  machine: DeusMachine<Board, Event> | null;
}

function MakeMachine(): DeusMachine<Board, Event> {
  const pathNames = ["patrol", "investigate", "chase", "recover"];
  const row = (
    key: string, from: number, event: string, to: number, action: number,
    when?: (board: Board, event: Event) => boolean,
  ): DeusTransitionRow<Board, Event> => ({
    key,
    from: [pathNames[from]],
    event,
    to: [pathNames[to]],
    do: board => { board.action = action; },
    when,
  });
  const visible = (_board: Board, event: Event): boolean => event.strength >= 64;
  return defineDeusMachine<Board, Event>({
    initial: ["patrol"],
    states: pathNames.map(name => ({ path: [name] })),
    transitions: [
      row("patrol-spot", 0, "sight", 2, 1, visible),
      row("patrol-hear", 0, "noise", 1, 2),
      row("investigate-spot", 1, "sight", 2, 1, visible),
      row("investigate-clear", 1, "clear", 0, 5),
      row("chase-track", 2, "sight", 2, 1, visible),
      row("chase-lost", 2, "lost", 1, 3),
      row("recover-clear", 3, "clear", 0, 5),
      ...pathNames.map((name, state) => row(name + "-stunned", state, "stun", 3, 4)),
    ],
  });
}

function Parse(input: number[], rows: number): Replay {
  if (input.length !== rows * 128) return { input, agents: rows, machine: null };
  for (let offset = 0; offset < input.length; offset += 2) {
    if (input[offset] > 5) return { input, agents: rows, machine: null };
  }
  return { input, agents: rows, machine: MakeMachine() };
}

function Rollup(replay: Replay, seed: number): number[] {
  const trace = new Array<number>(replay.agents * 64 + 1).fill(0);
  const machine = replay.machine;
  if (machine === null) {
    trace[0] = -1;
    return trace;
  }
  trace[0] = seed;
  const types = ["tick", "sight", "noise", "lost", "stun", "clear"];
  const stateIds: Record<string, number> = { patrol: 0, investigate: 1, chase: 2, recover: 3 };
  let output = 1;
  let offset = 0;
  for (let agent = 0; agent < replay.agents; agent++) {
    let snapshot = createDeusSnapshot(machine, { action: 0 });
    for (let tick = 0; tick < 64; tick++) {
      const event = { type: types[replay.input[offset]], strength: replay.input[offset + 1] };
      offset += 2;
      snapshot.board.action = 0;
      snapshot = stepDeusMachine(machine, snapshot, event).snapshot;
      trace[output++] = (stateIds[snapshot.state[0]] * 8 + snapshot.board.action) * 4 + (event.strength & 3);
    }
  }
  return trace;
}

function Rank(trace: number[]): number {
  if (trace[0] < 0) { return 1000003; }
  let digest: number = 17;
  for (let index: number = 0; index < trace.length; index = index + 1) {
    digest = (digest * 131 + trace[index]) % 1000003;
  }
  return digest;
}