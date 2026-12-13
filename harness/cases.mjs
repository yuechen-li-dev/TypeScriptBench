import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { root } from "./paths.mjs";
import { expectedDigest } from "./oracle.mjs";
import * as oracle from "../workloads/micro/oracle.mjs";
import { fixture as eventFixture, expected as eventDigest } from "../workloads/pipelines/jsonl-rollup/fixtures.mjs";
import * as binaryTelemetry from "../workloads/pipelines/binary-telemetry/fixtures.mjs";
import * as dependencyGraph from "../workloads/pipelines/dependency-graph/fixtures.mjs";
import * as textIndex from "../workloads/pipelines/text-index/fixtures.mjs";
import * as rayQuery from "../workloads/games/ray-query/fixtures.mjs";
import * as tessellation from "../workloads/games/tessellation/fixtures.mjs";
import * as msdf from "../workloads/games/msdf/fixtures.mjs";
import * as npcStateMachine from "../workloads/games/npc-state-machine/fixtures.mjs";
import * as sparse from "../workloads/numerics/csr-matvec/fixtures.mjs";
import * as fft from "../workloads/numerics/fft/fixtures.mjs";
import * as newton from "../workloads/numerics/newton/fixtures.mjs";
import * as service from "../workloads/services/catalog/fixtures.mjs";
import * as idiomaticOracle from "../workloads/idiomatic/oracle.mjs";

export const telemetry = {
  id: "telemetry",
  suite: "00",
  name: "Telemetry aggregation",
  description: "Group deterministic sensor readings into eight buckets and digest the counts and totals.",
  unit: "rows",
  sizes: [512, 32768, 262144],
  checks: [[0, 1, 0], [1, 1, 564107], [2, 2, 910573], [31, 65520, 209490]],
  ordinary: resolve(root, "workloads", "telemetry", "ordinary", "Telemetry.ts"),
  copeland: resolve(root, "workloads", "telemetry", "copeland", "Telemetry.ts"),
  expected: expectedDigest,
  // Also measured with Copeland compiled ahead of time by .NET NativeAOT, for the cold-start qualifier.
  coldStart: true,
};

function micro(id, name, description, unit, sizes, checks, expected) {
  const directory = resolve(root, "workloads", "micro", id);
  return {
    id, suite: "01", name, description, unit, sizes, checks, expected,
    ordinary: resolve(directory, "TypeScript.ts"),
    copeland: resolve(directory, "Copeland.ts"),
  };
}

export const microbenchmarks = [
  micro("integer-mix", "Integer mix", "Generate a sequence of bounded integers and fold it into a checksum.",
    "iterations", [4096, 262144, 4000000], [[1, 1, 139], [1024, 7, 481881]], oracle.integerMix),
  micro("fibonacci", "Recursive Fibonacci", "Compute Fibonacci numbers by direct recursion.",
    "base n", [20, 26, 31], [[8, 2, 21], [12, 3, 233]], oracle.fibonacci),
  micro("sieve", "Prime sieve", "Mark composites in a dense boolean array and count the primes.",
    "base limit", [8192, 65536, 3500000], [[10, 0, 4], [100, 0, 25]], oracle.sieve),
  micro("mandelbrot", "Mandelbrot", "Sum escape iterations for a square grid with a seeded horizontal offset.",
    "grid width", [32, 128, 768], [[2, 0, 83], [13, 7, 1821]], oracle.mandelbrot),
  {
    ...micro("matrix-multiply", "Matrix multiply",
      "Multiply square dense integer matrices and fold the weighted product entries.",
      "matrix width", [16, 56, 224], [[1, 0, 100072], [4, 3, 600899]], oracle.matrixMultiply),
    native: {
      source: resolve(root, "workloads", "micro", "matrix-multiply", "CopelandTensor.ts"),
      label: "Tensor.MatMul",
    },
  },
  micro("insertion-sort", "Insertion sort", "Sort a deterministic dense integer array and digest its order.",
    "elements", [128, 1024, 11000], [[1, 1, 39022], [32, 99, 913653]], oracle.insertionSort),
  micro("string-build", "String build and scan", "Concatenate ASCII chunks in bounded blocks and inspect sampled characters.",
    "chunks", [512, 8192, 1500000], [[1, 0, 19], [129, 1, 1381]], oracle.stringBuild),
  micro("closure-call", "Captured callable allocation and calls", "Create a callable with one captured integer per group and invoke it 16 times. Standard TypeScript uses a closure. Copeland uses explicit capture.",
    "groups", [256, 8192, 100000], [[1, 0, 1689], [3, 17, 11243]], oracle.closureCall),
  micro("record-allocation", "Record allocation", "Replace two-field records in a bounded ring and digest both evicted and retained values.",
    "records", [512, 16384, 1000000], [[1, 1, 608], [65, 13, 119147]], oracle.recordAllocation),
  micro("binary-search", "Binary search", "Find lower bounds for deterministic queries against a 4,096-element sorted table.",
    "queries", [1024, 16384, 240000], [[1, 1, 7], [17, 22, 39002]], oracle.binarySearch),
];

const rollup = resolve(root, "workloads", "pipelines", "jsonl-rollup");
const jsonlRollup = {
  id: "jsonl-rollup",
  suite: "02",
  name: "JSONL event rollup",
  description: "Validate JSONL event tuples, join settled events to a customer catalog, and rank the top five regions by total cents.",
  unit: "event rows",
  sizes: [256, 4096, 32768],
  checks: [[0, 1, 483639], [1, 0, 722291], [56, 7, 213515], [129, 42, 468503]],
  ordinary: resolve(rollup, "TypeScript.ts"),
  copeland: resolve(rollup, "Copeland.ts"),
  copelandCompanion: resolve(rollup, "CopelandAggregation.ts"),
  algorithm: {
    label: "Scan the input by offset instead of splitting it into lines",
    ordinary: resolve(rollup, "TypeScriptSingleBuffer.ts"),
    copeland: resolve(rollup, "CopelandSingleBuffer.ts"),
    copelandCompanion: resolve(rollup, "CopelandAggregation.ts"),
  },
  expected: eventDigest,
  pipeline: {
    fixture: eventFixture,
    stages: ["Parse and validate", "Join and aggregate", "Rank and digest"],
  },
};

function pipelineCase(id, {
  name, description, unit, sizes, checks, reference, stages, binary = false,
  suite = "02", group = "pipelines",
}) {
  const directory = resolve(root, "workloads", group, id);
  return {
    id, suite, name, description, unit, sizes, checks,
    ordinary: resolve(directory, "TypeScript.ts"),
    copeland: resolve(directory, "Copeland.ts"),
    expected: reference.expected,
    pipeline: { fixture: reference.fixture, stages, binary },
  };
}

const pipelineWorkloads = [
  jsonlRollup,
  pipelineCase("binary-telemetry", {
    name: "Binary telemetry decode",
    description: "Decode length-prefixed little-endian frames, count malformed and truncated frames, and build sensor and reading histograms.",
    unit: "frames",
    sizes: [512, 8192, 131072],
    checks: [[0, 1, 342658], [1, 7, 841828], [2, 3, 858989], [3, 11, 542032], [4, 17, 241529], [92, 43, 596545]],
    reference: binaryTelemetry,
    stages: ["Decode and validate", "Build histograms", "Digest"],
    binary: true,
  }),
  {
    ...pipelineCase("dependency-graph", {
      name: "Dependency graph invalidation",
      description: "Decode a package graph, find packages affected by changes, and emit a deterministic rebuild order that detects cycles.",
      unit: "packages",
      sizes: [512, 4096, 32768],
      checks: [[0, 1, 217433], [1, 5, 500931], [6, 17, 252541], [7, 11, 234594], [8, 9, 234594], [9, 17, 190417], [129, 27, 756992]],
      reference: dependencyGraph,
      stages: ["Decode and prepare", "Invalidate and order", "Digest"],
      binary: true,
    }),
    copelandCompanion: resolve(root, "workloads", "pipelines", "dependency-graph", "CopelandDigest.ts"),
    algorithm: {
      label: "Store dependents contiguously and build the reverse graph while decoding",
      ordinary: resolve(root, "workloads", "pipelines", "dependency-graph", "TypeScriptCompact.ts"),
      copeland: resolve(root, "workloads", "pipelines", "dependency-graph", "CopelandCompact.ts"),
      copelandCompanion: resolve(root, "workloads", "pipelines", "dependency-graph", "CopelandDigest.ts"),
    },
  },
  {
    ...pipelineCase("text-index", {
      name: "Text index build and query",
      description: "Tokenize and intern terms from a fixed corpus, build document postings, and intersect 96 pairs of posting lists.",
      unit: "documents",
      sizes: [256, 2048, 16384],
      checks: [[0, 1, 939535], [1, 17, 844364], [3, 11, 794247], [17, 9, 585700], [129, 42, 751888]],
      reference: textIndex,
      stages: ["Tokenize and intern", "Index and query", "Digest"],
    }),
    algorithm: {
      label: "Append tokens to a growable list instead of sizing a buffer from the input length",
      ordinary: resolve(root, "workloads", "pipelines", "text-index", "TypeScriptPackedTokens.ts"),
      copeland: resolve(root, "workloads", "pipelines", "text-index", "CopelandPackedTokens.ts"),
      copelandCompanion: resolve(root, "workloads", "pipelines", "text-index", "CopelandQueries.ts"),
    },
  },
];

const rayQueryDirectory = resolve(root, "workloads", "games", "ray-query");
const rayQueryWorkload = {
  ...pipelineCase("ray-query", {
    suite: "03",
    group: "games",
    name: "BVH build and ray queries",
    description: "Build a binary bounding volume hierarchy over a quantized triangle mesh, then find the closest hit for a batch of finite rays.",
    unit: "triangles",
    sizes: [512, 4096, 32768],
    checks: [[0, 1, 10188], [1, 0, 861645], [2, 5, 58797], [3, 9, 887989], [4, 17, 12305], [8, 2, 460984], [129, 43, 801259]],
    reference: rayQuery,
    stages: ["BVH build", "Closest-hit queries", "Digest"],
    binary: true,
  }),
  copelandCompanion: resolve(rayQueryDirectory, "CopelandQueries.ts"),
};

function gameCase(id, options) {
  return pipelineCase(id, { ...options, suite: "03", group: "games", binary: true });
}

const gameWorkloads = [
  rayQueryWorkload,
  gameCase("tessellation", {
    name: "Polygon tessellation",
    description: "Tessellate concave rectilinear outlines with holes into a conforming indexed triangle mesh.",
    unit: "outlines",
    sizes: [64, 512, 4096],
    checks: [[0, 1, 2228], [1, 17, 877151], [2, 4, 631987], [3, 17, 1000003], [13, 43, 44200]],
    reference: tessellation,
    stages: ["Validate contours", "Tessellate indexed triangles", "Digest"],
  }),
  gameCase("msdf", {
    name: "MSDF generation",
    description: "Color line-segment outlines and rasterize a signed distance field with three eight-bit channels per pixel.",
    unit: "outlines",
    sizes: [8, 48, 192],
    checks: [[0, 1, 2228], [1, 17, 809039], [2, 4, 272210], [3, 17, 1000003], [13, 43, 114683]],
    reference: msdf,
    stages: ["Validate and color edges", "Rasterize RGB distance fields", "Digest"],
  }),
  {
    ...gameCase("npc-state-machine", {
      name: "NPC state machines",
      description: "Replay events through Patrol, Investigate, Chase and Recover states and record each agent's state and action at every step.",
      unit: "agents",
      sizes: [64, 512, 8192],
      checks: [[0, 1, 2228], [1, 17, 662934], [2, 4, 270361], [3, 17, 1000003], [13, 43, 626683]],
      reference: npcStateMachine,
      stages: ["Validate and prepare", "Replay NPC events", "Digest"],
    }),
    sampleTimeoutMs: 60_000,
    deusMachina: resolve(root, "workloads", "games", "npc-state-machine", "DeusMachina.mts"),
    native: {
      source: resolve(root, "workloads", "games", "npc-state-machine", "CopelandFlow.ts"),
      label: "flow state machines",
    },
  },
];

function numericsCase(id, options) {
  return pipelineCase(id, { ...options, suite: "04", group: "numerics", binary: true });
}

const numericWorkloads = [
  {
    ...numericsCase("csr-matvec", {
      name: "CSR sparse matrix–vector multiply",
      description: "Decode a compressed sparse row matrix and multiply it by 32 dense vectors, using Float64 values.",
      unit: "matrix rows",
      sizes: [128, 1024, 8192],
      checks: [[0, 1, 2228], [1, 17, 189740], [2, 4, 950976], [3, 17, 1000003], [13, 43, 124665]],
      reference: sparse,
      stages: ["Decode CSR and vectors", "Multiply vectors", "Digest"],
    }),
    native: {
      source: resolve(root, "workloads", "numerics", "csr-matvec", "CopelandCsr.ts"),
      companion: resolve(root, "workloads", "numerics", "csr-matvec", "CopelandInput.ts"),
      label: "Tensor.CsrMatVec",
    },
    algorithm: {
      label: "Reuse each row entry across eight vectors",
      ordinary: resolve(root, "workloads", "numerics", "csr-matvec", "TypeScriptBlocked.ts"),
      copeland: resolve(root, "workloads", "numerics", "csr-matvec", "CopelandBlocked.ts"),
      copelandCompanion: resolve(root, "workloads", "numerics", "csr-matvec", "CopelandInput.ts"),
    },
  },
  {
    ...numericsCase("fft", {
      name: "Radix-2 complex FFT",
      description: "Compute 256 forward, unscaled complex transforms per batch using in-place radix-2 butterflies and shared Float64 twiddles.",
      unit: "samples per transform",
      sizes: [64, 256, 1024],
      checks: [[0, 1, 1000003], [1, 17, 423271], [2, 4, 901933], [3, 17, 1000003], [8, 43, 901461]],
      reference: fft,
      stages: ["Decode and prepare", "Compute FFTs", "Digest"],
    }),
    algorithm: {
      label: "Decode in bit-reversed order and share twiddles across blocks",
      ordinary: resolve(root, "workloads", "numerics", "fft", "TypeScriptFused.ts"),
      copeland: resolve(root, "workloads", "numerics", "fft", "CopelandFused.ts"),
    },
  },
  numericsCase("newton", {
    name: "Damped Newton optimization",
    description: "Minimize the two-dimensional Rosenbrock function from a batch of starting points, with an analytic Hessian and backtracking line search.",
    unit: "starting points",
    sizes: [64, 1024, 32768],
    checks: [[0, 1, 2228], [1, 17, 511949], [2, 4, 44666], [3, 17, 1000003], [13, 43, 112782]],
    reference: newton,
    stages: ["Decode starting points", "Optimize", "Validate and digest"],
  }),
];

function catalogCase(id, name, description, profile, checks) {
  const directory = resolve(root, "workloads", "services", "catalog");
  return {
    id, suite: "05", name, description, checks,
    unit: "primary requests",
    sizes: service.sizes,
    ordinary: resolve(directory, "TypeScript.ts"),
    copeland: resolve(directory, "Copeland.ts"),
    serviceHost: resolve(directory, "host.cjs"),
    expected: (size, seed) => service.expected(size, seed, profile),
    pipeline: {
      stages: ["Handle requests", "HTTP transport and client", "Validate and digest"],
      fixture: size => service.fixture(size, profile),
    },
  };
}

function catalogReplayCase(http, profile) {
  const directory = resolve(root, "workloads", "services", "catalog");
  const catalogReplays = 64;
  return {
    id: http.id + "-replay",
    suite: http.suite,
    name: http.name.replace("HTTP service", "in-process replay"),
    description: "Run the same catalog and request trace in-process, with the index resident across batches.",
    checks: http.checks.map(([size, seed, digest]) => [size, seed, service.repeatedDigest(digest, catalogReplays)]),
    unit: http.unit,
    sizes: http.sizes,
    ordinary: http.ordinary,
    copeland: http.copeland,
    ordinaryCompanion: resolve(directory, "TypeScriptReplay.ts"),
    copelandCompanion: resolve(directory, "CopelandReplay.ts"),
    expected: (size, seed) => service.repeatedDigest(http.expected(size, seed), catalogReplays),
    pipeline: {
      stages: ["Dispatch and digest replies"],
      binary: true,
      catalogReplays,
      fixture: size => service.replayFixture(size, profile),
    },
  };
}

const serviceWorkloads = [
  catalogCase("catalog-service", "Catalog HTTP service · development trace",
    "Update an in-memory catalog and query its category index over HTTP. The development trace spreads traffic across the catalog.",
    service.profiles.development, [[8, 17, 624451], [32, 43, 70344]]),
  catalogCase("catalog-service-heldout", "Catalog HTTP service · held-out trace",
    "Replay the same service with a more concentrated item distribution, fewer updates, and more category queries.",
    service.profiles.heldOut, [[8, 17, 625151], [32, 43, 622331]]),
];

const catalogReplays = [
  catalogReplayCase(serviceWorkloads[0], service.profiles.development),
  catalogReplayCase(serviceWorkloads[1], service.profiles.heldOut),
];

// Suite 06 measures idiomatic TypeScript: classes and dynamic dispatch, allocation churn, Map and Set,
// regular expressions, JSON, and closures. It runs TypeScript 7 and the native compilers only; these
// workloads have no Copeland implementation yet (ordinaryOnly).
function idiomatic(id, name, description, unit, sizes, checks, expected) {
  const directory = resolve(root, "workloads", "idiomatic", id);
  const copeland = resolve(directory, "Copeland.ts");
  if (existsSync(copeland)) {
    return {
      id, suite: "06", name, description, unit, sizes, checks, expected,
      ordinary: resolve(directory, "TypeScript.ts"),
      copeland,
    };
  }
  return {
    id, suite: "06", name, description, unit, sizes, checks, expected,
    ordinary: resolve(directory, "TypeScript.ts"),
    ordinaryOnly: true,
  };
}

const idiomaticWorkloads = [
  idiomatic("ast-interpreter", "AST interpreter",
    "Build an expression tree from six node classes and evaluate it repeatedly through virtual evaluate methods.",
    "evaluations", [1024, 4096, 16384], [[0, 1, 0], [1, 7, 64733], [37, 42, 531656]], idiomaticOracle.astInterpreter),
  idiomatic("binary-trees", "Binary trees",
    "Allocate and walk many short-lived binary trees next to one long-lived tree.",
    "maximum depth", [10, 12, 14], [[4, 0, 15407], [5, 3, 33698], [6, 11, 297438]], idiomaticOracle.binaryTrees),
  idiomatic("word-frequency", "Word frequency",
    "Build a text, tokenize it with a regular expression, count words with a Map, collect distinct bigrams with a Set, and rank the top words.",
    "words", [512, 8192, 131072], [[0, 1, 0], [1, 7, 573428], [50, 42, 146916]], idiomaticOracle.wordFrequency),
  idiomatic("json-orders", "JSON order report",
    "Serialize order records to JSON, parse them back, total paid orders with filter, reduce and a Map, and serialize a ranked report.",
    "orders", [64, 1024, 16384], [[0, 1, 907565], [1, 7, 879731], [20, 42, 116086]], idiomaticOracle.jsonOrders),
  idiomatic("higher-order", "Closures and array methods",
    "Generate values from a stateful closure, transform them through composed closures and map, filter, flatMap, reduce and sort.",
    "values", [8192, 32768, 131072], [[0, 1, 0], [1, 7, 148276], [300, 42, 734976]], idiomaticOracle.higherOrder),
];

export const suites = [
  {
    id: "00",
    name: "Telemetry sanity check",
    description: "Group sensor readings into eight buckets to verify the toolchains, timing protocol, and correctness checks.",
    workloads: [telemetry],
  },
  {
    id: "01",
    name: "Classic microbenchmarks",
    description: "Compare arithmetic, arrays, strings, records, captured calls, and matrix multiplication.",
    workloads: microbenchmarks,
  },
  {
    id: "02",
    name: "Data pipelines",
    description: "Measure stages, end-to-end time, and peak memory on workloads that transform shared input files.",
    workloads: pipelineWorkloads,
  },
  {
    id: "03",
    name: "Game primitives",
    description: "Measure CPU ray queries, polygon tessellation, distance fields, and NPC event replay.",
    workloads: gameWorkloads,
  },
  {
    id: "04",
    name: "Numerical algorithms",
    description: "Measure irregular sparse gathers, regular FFT butterflies, and iterative optimization in double precision.",
    workloads: numericWorkloads,
  },
  {
    id: "05",
    name: "Long-lived catalog service",
    description: "Measure the catalog over Node HTTP and replay the same development and held-out traces in-process across compilers.",
    workloads: [...serviceWorkloads, ...catalogReplays],
  },
  {
    id: "06",
    name: "Idiomatic TypeScript",
    description: "Measure classes and dynamic dispatch, allocation churn, Map and Set, regular expressions, JSON, and closures, the way TypeScript is usually written.",
    workloads: idiomaticWorkloads,
  },
];

export const workloads = suites.flatMap(suite => suite.workloads);
