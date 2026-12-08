import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { arch, cpus, release } from "node:os";
import { relative, resolve } from "node:path";
import { parseArgs } from "node:util";
import { adapters, buildAdapter, clang, newRunDirectory } from "./adapters.mjs";
import { expectedDigest } from "./oracle.mjs";
import { dist, root, toolchains } from "./paths.mjs";
import { execute, succeeded } from "./process.mjs";

const { values: options } = parseArgs({
  options: {
    smoke: { type: "boolean" },
    runners: { type: "string", default: adapters.map(({ id }) => id).join(",") },
    output: { type: "string", default: resolve(dist, "results.json") },
  },
});
const requested = new Set(options.runners.split(","));
const selected = adapters.filter(({ id }) => requested.has(id));
if (selected.length !== requested.size) {
  throw new Error("Unknown runner. Use " + adapters.map(({ id }) => id).join(", "));
}
const smoke = options.smoke || process.env.BENCH_SMOKE === "1";

const checks = [
  { rows: 0, seed: 1, digest: 0 },
  { rows: 1, seed: 1, digest: 564107 },
  { rows: 2, seed: 2, digest: 910573 },
  { rows: 31, seed: 65520, digest: 209490 },
];
for (const { rows, seed, digest } of checks) {
  if (expectedDigest(rows, seed) !== digest) {
    throw new Error(`Oracle failed its known answer for ${rows} rows, seed ${seed}.`);
  }
}

const protocol = {
  smoke,
  sizes: smoke ? [512, 32768] : [512, 32768, 262144],
  freshTrials: smoke ? 2 : 7,
  reusedTrials: smoke ? 1 : 3,
  batches: smoke ? 3 : 16,
  firstReportedTailBatch: smoke ? 2 : 9,
  checks,
};
const runDirectory = await newRunDirectory();
const results = [];
for (const adapter of selected) {
  const build = await buildAdapter(adapter, runDirectory);
  results.push({
    id: adapter.id,
    name: adapter.name,
    source: relative(root, adapter.source).replaceAll("\\", "/"),
    sourceSha256: createHash("sha256").update(await readFile(adapter.source)).digest("hex"),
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

const largest = protocol.sizes.at(-1);
const expected = new Map();

async function sample(result, rows, seed, rounds) {
  const execution = await execute([...result.build.launch, ...[rows, seed, rounds].map(String)], {
    timeout: 30_000,
  });
  const invocation = { rows, seed, rounds, ...execution };

  if (!succeeded(execution)) {
    result.status = execution.timedOut ? "timeout" : "runtime_error";
    result.failure = invocation;
    return null;
  }

  const lines = execution.stdout.trim().split(/\r?\n/);
  const batches = lines.map((line) => line.match(/^RESULT (\d+) (\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?)$/));
  if (batches.length !== rounds || batches.some((batch) => !batch)) {
    result.status = "protocol_error";
    result.failure = invocation;
    return null;
  }

  const values = [];
  for (const [index, [, digest, elapsed]] of batches.entries()) {
    const batchSeed = seed + index;
    const key = `${rows}/${batchSeed}`;
    if (!expected.has(key)) {
      expected.set(key, expectedDigest(rows, batchSeed));
    }
    if (Number(digest) !== expected.get(key)) {
      result.status = "wrong_result";
      result.failure = { ...invocation, batch: index + 1, expected: expected.get(key), actual: Number(digest) };
      return null;
    }
    const milliseconds = Number(elapsed);
    if (!Number.isFinite(milliseconds)) {
      result.status = "protocol_error";
      result.failure = invocation;
      return null;
    }
    values.push({ seed: batchSeed, digest: Number(digest), milliseconds });
  }
  return { rows, seed, firstResultMs: execution.firstResultMs, processMs: execution.milliseconds, batches: values };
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
  result.firstLaunch = await sample(result, 512, 17, 1);
});
for (const { rows, seed } of checks) {
  await interleave(1, async (result) => {
    const check = await sample(result, rows, seed, 1);
    if (check) {
      result.checks.push(check);
    }
  });
}
for (const rows of protocol.sizes) {
  await interleave(protocol.freshTrials, async (result, trial) => {
    const fresh = await sample(result, rows, 101 + trial, 1);
    if (fresh) {
      result.fresh[rows].push(fresh);
    }
  });
}
await interleave(protocol.reusedTrials, async (result, trial) => {
  const reused = await sample(result, largest, 277 + trial * protocol.batches, protocol.batches);
  if (reused) {
    result.reused.push(reused);
  }
});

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
  schemaVersion: 1,
  suite: "Telemetry aggregation",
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
  },
  machine: {
    platform: process.platform, arch: arch(), osRelease: release(),
    cpu: cpus()[0]?.model, logicalCpus: cpus().length,
    runnerImage: process.env.ImageOS, runnerImageVersion: process.env.ImageVersion,
    githubRun: process.env.GITHUB_RUN_ID, commit: await version(["git", "rev-parse", "HEAD"]),
    dirty: (await version(["git", "status", "--porcelain"])) !== "",
  },
  protocol,
  results,
}, null, 2) + "\n");
console.log(`Wrote ${output}`);

const required = new Set(["ts7-node", "copeland-node", "copeland-dotnet"]);
if (results.some(({ id, status }) => required.has(id) && status !== "pass")) {
  process.exitCode = 1;
}
