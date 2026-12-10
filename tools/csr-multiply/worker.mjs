import { readFileSync } from "node:fs";
import { fixture, expected } from "../../workloads/numerics/csr-matvec/fixtures.mjs";

const [plan, name] = process.argv.slice(2);
const files = JSON.parse(readFileSync(plan, "utf8"));
function load(id, adapt = false) {
  let code = readFileSync(files[id], "utf8");
  if (!files[id].endsWith(".cjs")) {
    const boundary = code.indexOf("const rows = Number(process.argv[2]);");
    if (boundary < 0) throw Error("Unknown TS7 output");
    return Function(code.slice(0, boundary) + "\nreturn { Parse, Rollup, Rank };")();
  }
  if (adapt) {
    for (const [from, into] of [
      ["__cope_native_CsrCreate.borrow(batch);", "batch.storage;"],
      ["__cope_native_CsrValid(batch)))", "batch.valid))"],
      ["__cope_native_CsrRows(batch);", "batch.rows;"],
      ["__cope_native_CsrVectorCount(batch);", "batch.count;"],
    ]) {
      if (!code.includes(from)) throw Error("Scalar diagnostic no longer matches emitted code");
      code = code.replace(from, into);
    }
  }
  const module = { exports: {} };
  const expose = id === "copeland-csr-node" ? "" : "\nreturn __cope_native_CsrCreate;";
  const create = Function("module", code + expose)(module);
  return { ...module.exports, create };
}

const rows = 8192;
const input = Array.from(fixture(rows));
expected(rows, 277);
const cross = name.includes("-on-");
let lane;
let decoded;
let elements;
if (cross) {
  const [compiler, , provider] = name.split("-");
  const owner = load(provider === "ts7" ? "ts7-node" : "copeland-node");
  const batch = owner.Parse(input, rows);
  const data = provider === "ts7"
    ? { offsets: batch.offsets, indices: batch.columns, weights: batch.weights, vectors: batch.vectors, columns: rows }
    : owner.create.borrow(batch);
  elements = Object.fromEntries(["offsets", "indices", "weights", "vectors"].map(key => [
    key, { smi: %HasSmiElements(data[key]), double: %HasDoubleElements(data[key]), holey: %HasHoleyElements(data[key]) },
  ]));
  if (compiler === "ts7") {
    lane = load("ts7-node");
    decoded = { rows, offsets: data.offsets, columns: data.indices, weights: data.weights, vectors: data.vectors, valid: true };
  } else {
    lane = load("copeland-node", true);
    decoded = { storage: data, rows, count: 32, valid: true };
  }
} else {
  lane = load(name);
}

const observations = [];
const tracing = process.execArgv.includes("--trace-opt");
for (let round = 0; round < 80; round++) {
  if (tracing && (round === 8 || round === 16 || round === 48)) console.log("CSR_PHASE " + round);
  const seed = 277 + round;
  const began = performance.now();
  const batch = cross ? decoded : lane.Parse(input, rows);
  const parsed = performance.now();
  const output = lane.Rollup(batch, seed);
  const multiplied = performance.now();
  const digest = lane.Rank(output);
  const finished = performance.now();
  if (digest !== expected(rows, seed)) throw Error("Incorrect digest for " + name + " at round " + round);
  observations.push({
    decode: parsed - began,
    multiply: multiplied - parsed,
    digest: finished - multiplied,
    full: finished - began,
  });
}

function sameOutput(actual, wanted, label) {
  if (actual.length !== wanted.length || wanted.some((number, index) => !Object.is(number, actual[index]))) {
    throw Error("Output mismatch in " + label);
  }
}
if (name.startsWith("copeland-tile-")) {
  const ordinary = load("ts7-node");
  for (const size of [0, 1, 2, 3, 13, 128, 1024, rows]) {
    const bytes = Array.from(fixture(size));
    const wanted = ordinary.Rollup(ordinary.Parse(bytes, size), 101);
    const actual = lane.Rollup(lane.Parse(bytes, size), 101);
    sameOutput(actual, wanted, name + " fixture " + size);
  }

  // Rectangular matrix with repeat columns, an empty row, and cancellation.
  for (const count of [0, 1, 3, 4, 5, 7, 8, 9, 13, 31, 32]) {
    const batch = lane.create(3, 4, 7, count);
    batch.startRow();
    batch.append(0, 1e16);
    batch.append(0, 1);
    batch.append(0, -1e16);
    batch.startRow();
    batch.append(0, 1e16);
    batch.append(0, -1e16);
    batch.append(0, 1);
    batch.append(3, 2);
    batch.startRow();
    for (let vector = 0; vector < count; vector++) {
      batch.appendVector(1);
      batch.appendVector(-0);
      batch.appendVector(3);
      batch.appendVector(vector + 1);
    }
    if (!batch.seal()) throw Error("Invalid tail test batch");
    const wanted = [101];
    for (let vector = 0; vector < count; vector++) wanted.push(0, 1 + 2 * (vector + 1), 0);
    sameOutput(lane.Rollup(batch, 101), wanted, "tail at count " + count);
  }
}

function summarize(begin, end) {
  const samples = observations.slice(begin, end);
  const summary = {};
  for (const stage of ["decode", "multiply", "digest", "full"]) {
    const sorted = samples.map(sample => sample[stage]).sort((a, b) => a - b);
    summary[stage] = (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
  }
  return summary;
}
console.log("CSR_RESULT " + JSON.stringify({
  early: summarize(8, 16), late: summarize(48, 80), elements, observations,
}));
