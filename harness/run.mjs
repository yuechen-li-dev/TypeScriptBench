import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { arch, cpus, release } from "node:os";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { adaptersFor, buildAdapter, clang, newRunDirectory, stageWorkload, sourceFor } from "./adapters.mjs";
import { workloads } from "./cases.mjs";
import { dist, root, toolchains } from "./paths.mjs";
import { execute, succeeded } from "./process.mjs";

const { values: options } = parseArgs({
  options: {
    smoke: { type: "boolean" },
    case: { type: "string", default: process.env.BENCH_CASE || "telemetry" },
    runners: { type: "string" },
    output: { type: "string", default: process.env.BENCH_OUTPUT || resolve(dist, "results.json") },
  },
});
const smoke = options.smoke || process.env.BENCH_SMOKE === "1";
const workload = workloads.find(({ id }) => id === options.case);
if (!workload) {
  throw new Error("Unknown workload. Use " + workloads.map(({ id }) => id).join(", "));
}

const available = adaptersFor(workload);
const requested = new Set(options.runners?.split(",") ?? available.map(({ id }) => id));
const selected = available.filter(({ id }) => requested.has(id));
if (selected.length !== requested.size) {
  throw new Error("Unknown runner for " + workload.id + ". Use " + available.map(({ id }) => id).join(", "));
}

const checks = workload.checks.map(([size, seed, digest]) => ({ size, seed, digest }));
for (const { size, seed, digest } of checks) {
  if (workload.expected(size, seed) !== digest) {
    throw new Error(`Oracle failed its known answer for size ${size}, seed ${seed}.`);
  }
}

const protocol = {
  smoke,
  sizes: smoke ? workload.sizes.slice(0, 2) : workload.sizes,
  freshTrials: smoke ? 2 : 7,
  reusedTrials: smoke ? 1 : 3,
  batches: smoke ? 3 : 16,
  firstReportedTailBatch: smoke ? 2 : 9,
  checks,
};
const smallest = protocol.sizes[0];
const largest = protocol.sizes.at(-1);
const first = { size: smallest, seed: 17, rounds: 1 };
const freshTrials = protocol.sizes.flatMap((size) =>
  Array.from({ length: protocol.freshTrials }, (_, trial) => ({ size, seed: 101 + trial, rounds: 1 })));
const reuseTrials = Array.from({ length: protocol.reusedTrials }, (_, trial) => ({
  size: largest, seed: 277 + trial * protocol.batches, rounds: protocol.batches,
}));
const expected = new Map();
for (const { size, seed, rounds } of [first, ...freshTrials, ...reuseTrials]) {
  for (let batch = 0; batch < rounds; batch += 1) {
    expected.set(`${size}/${seed + batch}`, workload.expected(size, seed + batch));
  }
}
for (const { size, seed, digest } of checks) {
  expected.set(`${size}/${seed}`, digest);
}

const runDirectory = await newRunDirectory();
const input = await stageWorkload(workload, runDirectory);
const fixturePaths = new Map();
const fixtures = [];
if (workload.pipeline) {
  const sizes = new Set([...protocol.sizes, ...checks.map(({ size }) => size)]);
  for (const size of sizes) {
    const bytes = Buffer.from(workload.pipeline.fixture(size), "utf8");
    const path = resolve(runDirectory, `input-${size}.${workload.pipeline.binary ? "bin" : "txt"}`);
    await writeFile(path, bytes);
    fixturePaths.set(size, path);
    fixtures.push({ size, bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") });
  }
}
const results = [];
for (const adapter of selected) {
  const build = await buildAdapter(adapter, runDirectory, input);
  const source = sourceFor(workload, adapter.dialect);
  const companion = input.companions[adapter.dialect];
  const sourceSha256 = createHash("sha256").update(await readFile(source)).digest("hex");
  results.push({
    id: adapter.id,
    name: adapter.name,
    source: relative(root, source).replaceAll("\\", "/"),
    sourceSha256,
    inputSha256: input.inputSha256[adapter.inputDialect ?? adapter.dialect] ?? sourceSha256,
    ...(companion ? {
      companion: {
        source: relative(root, companion.path).replaceAll("\\", "/"),
        sha256: companion.sha256,
      },
    } : {}),
    clock: adapter.clock,
    build,
    status: build.status,
    firstLaunch: null,
    checks: [],
    fresh: Object.fromEntries(protocol.sizes.map((rows) => [rows, []])),
    reused: [],
    failure: null,
  });
  console.log(`${adapter.name} — ${build.status}`);
}

const timing = "(\\d+(?:\\.\\d+)?(?:[Ee][+-]?\\d+)?)";
const expectedTimings = 1 + (workload.pipeline?.stages.length ?? 0);
const latencyFields = workload.serviceHost ? ` (\\d+)${` ${timing}`.repeat(3)}` : "";
const resultLine = new RegExp(`^RESULT (\\d+)${` ${timing}`.repeat(expectedTimings)}${latencyFields}$`);

async function sample(result, { size, seed, rounds }, measureMemory = false) {
  const command = [...result.build.launch, ...[size, seed, rounds].map(String)];
  const fixture = fixturePaths.get(size);
  if (fixture) command.push(fixture);
  if (workload.pipeline?.catalogReplays) command.push(String(workload.pipeline.catalogReplays));
  const launch = measureMemory ? ["/usr/bin/time", "-f", "BENCH_RSS_KIB %M", ...command] : command;
  const execution = await execute(launch, { timeout: workload.sampleTimeoutMs ?? 30_000 });
  const invocation = { size, seed, rounds, ...execution };

  if (!succeeded(execution)) {
    result.status = execution.timedOut ? "timeout" : "runtime_error";
    result.failure = invocation;
    return null;
  }

  const lines = execution.stdout.trim().split(/\r?\n/);
  const batches = lines.map((line) => line.match(resultLine));
  if (batches.length !== rounds || batches.some((batch) => !batch)) {
    result.status = "protocol_error";
    result.failure = invocation;
    return null;
  }

  const values = [];
  for (const [index, [, digest, elapsed, ...fields]] of batches.entries()) {
    const batchSeed = seed + index;
    const key = `${size}/${batchSeed}`;
    if (Number(digest) !== expected.get(key)) {
      result.status = "wrong_result";
      result.failure = { ...invocation, batch: index + 1, expected: expected.get(key), actual: Number(digest) };
      return null;
    }
    const milliseconds = Number(elapsed);
    const stageMs = fields.slice(0, expectedTimings - 1).map(Number);
    const stageTotal = stageMs.reduce((sum, value) => sum + value, 0);
    if (!Number.isFinite(milliseconds) || stageMs.some(value => !Number.isFinite(value))
      || stageMs.length > 0 && Math.abs(milliseconds - stageTotal) > 0.001) {
      result.status = "protocol_error";
      result.failure = invocation;
      return null;
    }
    const value = { seed: batchSeed, digest: Number(digest), milliseconds, ...(stageMs.length ? { stageMs } : {}) };
    if (workload.serviceHost) {
      const [requests, p50, p95, p99] = fields.slice(expectedTimings - 1).map(Number);
      if (!Number.isSafeInteger(requests) || requests < size || !Number.isFinite(p99)
        || p50 <= 0 || p50 > p95 || p95 > p99 || p99 > milliseconds) {
        result.status = "protocol_error";
        result.failure = invocation;
        return null;
      }
      value.requestLatency = { requests, p50, p95, p99 };
    }
    values.push(value);
  }
  if (measureMemory) {
    const memory = execution.stderr.match(/^BENCH_RSS_KIB (\d+)\r?$/m);
    if (!memory || Number(memory[1]) <= 0) {
      result.status = "protocol_error";
      result.failure = invocation;
      return null;
    }
    return { size, seed, rounds, peakRssKiB: Number(memory[1]) };
  }
  return { size, seed, firstResultMs: execution.firstResultMs, processMs: execution.milliseconds, batches: values };
}

async function interleave(trials, invoke) {
  for (let trial = 0; trial < trials; trial += 1) {
    for (let offset = 0; offset < results.length; offset += 1) {
      const result = results[(trial + offset) % results.length];
      if (result.status === "built") {
        await invoke(result, trial);
      }
    }
  }
}

await interleave(1, async (result) => {
  result.firstLaunch = await sample(result, first);
});
for (const { size, seed } of checks) {
  await interleave(1, async (result) => {
    const check = await sample(result, { size, seed, rounds: 1 });
    if (check) {
      result.checks.push(check);
    }
  });
}
await interleave(freshTrials.length, async (result, trial) => {
  const spec = freshTrials[trial];
  const fresh = await sample(result, spec);
  if (fresh) {
    result.fresh[spec.size].push(fresh);
  }
});
await interleave(protocol.reusedTrials, async (result, trial) => {
  const reused = await sample(result, reuseTrials[trial]);
  if (reused) {
    result.reused.push(reused);
  }
});

if (workload.pipeline && process.platform === "linux") {
  await interleave(1, async (result) => {
    result.memory = await sample(result, reuseTrials[0], true);
  });
}

for (const result of results) {
  if (result.status === "built") {
    result.status = "pass";
  }
  console.log(`${result.name} — ${result.status}`);
  if (result.status !== "pass") {
    const diagnostic = result.failure ?? result.build.commands.at(-1);
    console.log(diagnostic?.stderr || diagnostic?.stdout || diagnostic?.error || result.build.diagnostic);
  }
}

async function version(command) {
  const result = await execute(command, { timeout: 10_000 });
  return succeeded(result) ? result.stdout.trim() : null;
}

const ts7Build = results.find(({ id }) => id === "ts7-node")?.build.commands[0];
const output = resolve(root, options.output);
await mkdir(resolve(output, ".."), { recursive: true });
await writeFile(output, JSON.stringify({
  schemaVersion: 2,
  workload: {
    id: workload.id, suite: workload.suite, name: workload.name, description: workload.description,
    unit: workload.unit, ...(workload.pipeline ? { stages: workload.pipeline.stages } : {}),
    ...(workload.pipeline?.catalogReplays ? { replaysPerBatch: workload.pipeline.catalogReplays } : {}),
  },
  ...(fixtures.length ? { fixtures } : {}),
  generatedAt: new Date().toISOString(),
  versions: {
    ...toolchains,
    node: process.versions.node,
    v8: process.versions.v8,
    typescript: ts7Build
      ? await version([ts7Build.command[0], "--version"])
      : null,
    dotnetSdk: await version(["dotnet", "--version"]),
    dotnetRuntimes: await version(["dotnet", "--list-runtimes"]),
    cxx: selected.some(({ id }) => id === "gea") ? await version([clang, "--version"]) : null,
    peers: JSON.parse(await readFile(resolve(root, "tools/peers/package.json"), "utf8")).devDependencies,
    ...(workload.deusMachina ? {
      machinalayout: JSON.parse(await readFile(resolve(root, "node_modules/machinalayout/package.json"), "utf8")).version,
    } : {}),
  },
  machine: {
    platform: process.platform, arch: arch(), osRelease: release(),
    cpu: cpus()[0]?.model, logicalCpus: cpus().length,
    runnerImage: process.env.ImageOS, runnerImageVersion: process.env.ImageVersion,
    githubRun: process.env.GITHUB_RUN_ID, commit: await version(["git", "rev-parse", "HEAD"]),
    dirty: (await version(["git", "status", "--porcelain"])) !== "",
  },
  protocol,
  replica: Number(process.env.BENCH_REPLICA || 1),
  results,
}, null, 2) + "\n");
console.log(`Wrote ${output}`);

const required = new Set(selected.filter(({ id, dialect }) => id === "ts7-node" || dialect !== "ordinary")
  .map(({ id }) => id));
if (results.some(({ id, status }) => required.has(id) && status !== "pass")) {
  process.exitCode = 1;
}
