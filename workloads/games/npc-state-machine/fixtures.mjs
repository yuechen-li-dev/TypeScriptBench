const rules = [
  {target: 2, action: 1, event: 1, states: [0, 1, 2], minimum: 64},
  {target: 1, action: 2, event: 2, states: [0], minimum: 0},
  {target: 1, action: 3, event: 3, states: [2], minimum: 0},
  {target: 3, action: 4, event: 4, states: [0, 1, 2, 3], minimum: 0},
  {target: 0, action: 5, event: 5, states: [1, 3], minimum: 0},
];
const lead = [[2, 18], [1, 63], [1, 64], [1, 97], [3, 19], [5, 7], [4, 8], [1, 99], [4, 9], [5, 63], [0, 0]];
const eventBySample = [0, 0, 0, 0, 1, 2, 3, 4, 5, 1];
const fixtures = new Map();
const traces = new Map();

export function fixture(rows) {
  if (fixtures.has(rows)) return fixtures.get(rows);
  if (rows === 3) return Uint8Array.of(0, 6, 1);
  let state = 72361;
  const input = new Uint8Array(rows * 128);
  for (let agent = 0; agent < rows; agent++) {
    for (let tick = 0; tick < 64; tick++) {
      const offset = agent * 128 + tick * 2;
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      if (agent % 7 === 0 && tick < lead.length) {
        input.set(lead[tick], offset);
      } else {
        input[offset] = eventBySample[(state >>> 11) % eventBySample.length];
        input[offset + 1] = state >>> 25;
      }
    }
  }
  fixtures.set(rows, input);
  return input;
}

function reference(rows) {
  const input = fixture(rows);
  const trace = [];
  for (let agent = 0; agent < rows; agent++) {
    let state = 0;
    for (let index = agent * 128; index < (agent + 1) * 128; index += 2) {
      const event = input[index], strength = input[index + 1];
      const match = rules.find(rule => rule.event === event && rule.states.includes(state) && strength >= rule.minimum);
      if (match) state = match.target;
      trace.push(state * 32 + (match?.action ?? 0) * 4 + (strength % 4));
    }
  }
  return trace;
}

export function expected(rows, seed) {
  if (rows === 3) return 1000003;
  if (!traces.has(rows)) traces.set(rows, reference(rows));
  let digest = (17 * 131 + seed) % 1000003;
  for (const value of traces.get(rows)) digest = (digest * 131 + value) % 1000003;
  return digest;
}
