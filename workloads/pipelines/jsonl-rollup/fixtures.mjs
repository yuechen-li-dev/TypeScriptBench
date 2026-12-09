const fixtures = new Map();
const parsed = new Map();
const lexeme = "(?:0|[1-9][0-9]*)";
const tuple = new RegExp(String.raw`^[ \t\r]*\[[ \t\r]*${lexeme}[ \t\r]*,[ \t\r]*${lexeme}[ \t\r]*,[ \t\r]*${lexeme}[ \t\r]*\][ \t\r]*$`);

function customerKey(index) {
  return 17 + 7919 * index + 17 * (index % 3);
}

export function fixture(rows) {
  if (fixtures.has(rows)) return fixtures.get(rows);
  let state = 92741;
  const lines = [];
  for (let row = 0; row < rows; row++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const customer = customerKey(state % 1280);
    const cents = (state >>> 10) % 4000;
    const settled = row % 7 === 0 ? 0 : 1;
    let line;
    if (row === 0) line = "[7953,100,1]";
    else if (row % 23 === 0) line = "[17,]";
    else if (row % 41 === 0) line = JSON.stringify([customer, 10001, settled]);
    else if (row % 53 === 0) line = `[ ${customer}, ${cents}, ${settled} ]\r`;
    else line = JSON.stringify([customer, cents, settled]);
    lines.push(line);
  }
  const text = lines.length ? lines.join("\n") + "\n" : "";
  fixtures.set(rows, text);
  return text;
}

function decode(rows) {
  if (parsed.has(rows)) return parsed.get(rows);
  const lines = fixture(rows).split("\n").slice(0, -1);
  const events = lines.map(line => {
    if (!tuple.test(line)) return null;
    const [id, cents, settled] = JSON.parse(line);
    if (id < 1 || id > 20_000_000 || cents > 10_000 || settled > 1) return null;
    return { id, cents, settled };
  });
  parsed.set(rows, events);
  return events;
}

export function expected(rows, seed) {
  const lookup = new Map();
  for (let index = 1; index < 1024; index++) {
    if (index % 11 !== 0) lookup.set(customerKey(index), ((index * 7 + seed) % 64 + 64) % 64);
  }
  const totals = new Map();
  let rejected = 0;
  let filtered = 0;
  let missing = 0;
  let matched = 0;
  for (const event of decode(rows)) {
    if (!event) {
      rejected++;
    } else if (!event.settled) {
      filtered++;
    } else {
      const region = lookup.get(event.id);
      if (region === undefined) {
        missing++;
      } else {
        matched++;
        totals.set(region, (totals.get(region) ?? 0) + event.cents);
      }
    }
  }
  const winners = [...totals.entries()]
    .filter(([, total]) => total > 0)
    .sort(([left, a], [right, b]) => b - a || left - right)
    .slice(0, 5);
  const values = [rejected, filtered, missing, matched, ...winners.flatMap(([key, value]) => [key + 1, value])];
  return values.reduce((digest, value) => (digest * 131 + value) % 1_000_003, 17);
}
