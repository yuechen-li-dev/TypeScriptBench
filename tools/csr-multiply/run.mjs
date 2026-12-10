import { spawnSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { cpus, release } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { adaptersFor, buildAdapter, stageWorkload } from "../../harness/adapters.mjs";
import { workloads } from "../../harness/cases.mjs";
import { root, toolchains } from "../../harness/paths.mjs";
import { tiledKernel } from "./tiled.mjs";

const output = resolve(root, process.env.CSR_PROBE_OUTPUT || "dist/csr-multiply");
const builds = resolve(output, "builds");
const inputs = resolve(output, "authored");
const logs = resolve(output, "traces");
await mkdir(output, { recursive: true });
for (const directory of [builds, inputs, logs]) await mkdir(directory);
const workload = workloads.find(item => item.id === "csr-matvec");
const staged = await stageWorkload(workload, inputs);
const adapters = new Map(adaptersFor(workload).map(adapter => [adapter.id, adapter]));
const scalar = adapters.get("copeland-node");
const manifest = {};
async function compile(adapter, input) {
  const build = await buildAdapter(adapter, builds, input);
  if (build.status !== "built") throw Error(JSON.stringify(build, null, 2));
  const executable = build.launch.at(-1);
  manifest[adapter.id] = executable.endsWith("host.cjs")
    ? resolve(dirname(executable), "benchmark.cjs")
    : executable;
}
for (const id of ["ts7-node", "ts7-blocked-csr-node", "copeland-node", "copeland-csr-node"]) {
  await compile(adapters.get(id), staged);
}
const original = await readFile(staged.copeland, "utf8");
for (const width of [4, 8]) {
  const file = resolve(inputs, "csr-tile-" + width + ".ts");
  await writeFile(file, tiledKernel(original, width));
  const id = "copeland-tile-" + width;
  await compile({ ...scalar, id }, { ...staged, copeland: file });
  const js = await readFile(manifest[id], "utf8");
  const loop = js.slice(0, js.indexOf("function Rank("));
  if (!loop.includes("_csr_weights_") || !loop.includes("_csr_vectors_") ||
      /__cope_native_Csr(?:Weight|Value)\(/.test(loop)) {
    throw Error("A tiled read did not carry the decoder proof in " + id);
  }
}
const plan = resolve(output, "manifest.json");
await writeFile(plan, JSON.stringify(manifest, null, 2));
const worker = fileURLToPath(new URL("./worker.mjs", import.meta.url));
const cases = [
  "ts7-on-ts7", "ts7-on-cope", "cope-on-ts7", "cope-on-cope",
  "ts7-node", "ts7-blocked-csr-node", "copeland-node",
  "copeland-tile-4", "copeland-tile-8", "copeland-csr-node",
];
const results = {};
for (const name of cases) results[name] = [];

function sample(name, trace) {
  const flags = trace ? ["--trace-opt", "--trace-deopt"] : [];
  const child = spawnSync(process.execPath, ["--allow-natives-syntax", ...flags, worker, plan, name], {
    cwd: root, encoding: "utf8", maxBuffer: 8 * 1024 * 1024, timeout: 90_000,
  });
  if (child.status !== 0) throw Error(JSON.stringify({ name, status: child.status,
    error: child.error?.message, stdout: child.stdout, stderr: child.stderr }));
  if (trace) return { trace: child.stdout + child.stderr };
  const line = child.stdout.split(/\r?\n/).find(value => value.startsWith("CSR_RESULT "));
  if (!line) throw Error("Missing measurement for " + name);
  const record = JSON.parse(line.slice("CSR_RESULT ".length));
  return { record };
}

for (let replica = 0; replica < 3; replica++) {
  for (let index = 0; index < cases.length; index++) {
    const name = cases[(index + replica * 3) % cases.length];
    results[name].push(sample(name, false).record);
  }
}
for (const name of ["ts7-on-ts7", "cope-on-ts7", "ts7-node", "copeland-node", "copeland-tile-4", "copeland-tile-8"]) {
  const { trace } = sample(name, true);
  await writeFile(resolve(logs, name + ".log"), trace);
}
const report = {
  machine: { cpu: cpus()[0].model, logicalCpus: cpus().length, os: release() },
  versions: { node: process.version, v8: process.versions.v8, copeland: toolchains.copeland },
  run: process.env.GITHUB_RUN_ID ?? null,
  commit: process.env.GITHUB_SHA ?? null,
  results,
};
await writeFile(resolve(output, "results.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report.machine, ...report.versions }));
for (const [name, samples] of Object.entries(results)) {
  console.log(name, samples.map(({ early, late }) =>
    "early " + early.multiply.toFixed(2) + ", late " + late.multiply.toFixed(2) + " ms").join(" | "));
}
