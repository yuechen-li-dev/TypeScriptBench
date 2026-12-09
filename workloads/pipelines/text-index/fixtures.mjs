const files = new Map();
const indexes = new Map();
const common = ["sensor", "system", "report", "build", "graph", "index", "queue", "packet", "search", "point", "record", "field"];

function term(index) {
  return "term" + String.fromCharCode(97 + Math.floor(index / 676), 97 + Math.floor(index / 26) % 26, 97 + index % 26);
}

export function fixture(rows) {
  if (files.has(rows)) return files.get(rows);
  const lines = [];
  let state = 873291;
  for (let row = 0; row < rows; row++) {
    if (row % 17 === 16) {
      lines.push("");
      continue;
    }
    const words = [common[row % common.length], common[(row + Math.floor(row / 12)) % common.length]];
    const count = 12 + row % 9;
    for (let index = 0; index < count; index++) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      words.push(term((state >>> 8) % 1800));
    }
    if (row % 5 === 0) words.push(words[0], words.at(-1));
    if (row % 31 === 0) words.push("ASCII", "mañana", "42");
    const separator = row % 3 === 0 ? ", " : row % 3 === 1 ? "-" : "\t";
    lines.push(words.join(separator) + (row % 19 === 0 ? "\r" : ""));
  }
  const text = lines.join("\n") + (rows && rows !== 3 ? "\n" : "");
  files.set(rows, text);
  return text;
}

function indexCorpus(rows) {
  if (indexes.has(rows)) return indexes.get(rows);
  const text = fixture(rows);
  const lines = text.endsWith("\n") ? text.slice(0, -1).split("\n") : text ? text.split("\n") : [];
  const words = new Map();
  for (const [index, line] of lines.entries()) {
    for (const word of new Set(line.match(/[a-z]+/g) ?? [])) {
      if (!words.has(word)) words.set(word, new Set());
      words.get(word).add(index + 1);
    }
  }
  const postings = [...words.values()];
  const total = postings.reduce((sum, documents) => sum + documents.size, 0);
  const result = { postings, total, rows: lines.length };
  indexes.set(rows, result);
  return result;
}

export function expected(rows, seed) {
  const index = indexCorpus(rows);
  const terms = index.postings.length;
  if (index.rows !== rows || terms > 4095) return 1_000_003;
  const output = [terms, rows, index.total];
  for (let query = 0; query < 96; query++) {
    if (!terms) {
      output.push(0, 0);
      continue;
    }
    const pool = query % 4 === 0 ? Math.min(12, terms) : terms;
    const left = (seed + 17 * query) % pool;
    const right = query % 11 === 0 ? left : (3 * seed + 31 * query + 5) % pool;
    const matches = [...index.postings[left]].filter(document => index.postings[right].has(document));
    output.push(matches.length, matches.reduce((sum, document) => sum + document, 0) % 1_000_003);
  }
  return output.reduce((digest, value) => (digest * 131 + value) % 1_000_003, 17);
}
