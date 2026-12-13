import { appendFile, copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { adaptersFor } from "../harness/adapters.mjs";
import { suites, workloads } from "../harness/cases.mjs";
import { copeland, dist, root } from "../harness/paths.mjs";
import { execute, succeeded } from "../harness/process.mjs";
import {
  algorithmLanes, dotnetRuntimeUsed, laneFinding, machineCounts, mainLanes, median, sharedVersion,
  statusLabels, summarizeLane,
} from "./summary.mjs";

const output = resolve(dist, "site");
const compiled = resolve(dist, "dashboard.cjs");
await mkdir(output, { recursive: true });
const compilation = await execute(copeland(
  "compile", resolve(root, "site", "Dashboard.ts"), "--emit", "javascript", "--out", compiled,
));
if (!succeeded(compilation)) {
  throw new Error(compilation.stderr || compilation.stdout || compilation.error);
}
await appendFile(compiled, "\nmodule.exports = { Page, Section, Runner, Metric, SuiteCard, SuiteIndex, SuiteTable, SuiteRow, Panel, DataTable };\n");
const {
  Page, Section, Runner, Metric, SuiteCard, SuiteIndex, SuiteTable, SuiteRow, Panel, DataTable,
} = createRequire(import.meta.url)(compiled);

const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (match) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[match]);
const format = (milliseconds) => milliseconds.toFixed(milliseconds >= 100 ? 1 : 2);
const formatSize = (size) => size.toLocaleString("en-US");
const statuses = statusLabels;

function lateBatches(report, row) {
  return row.reused.flatMap(({ batches }) => batches.slice(report.protocol.firstReportedTailBatch - 1));
}

function lateMedian(report, row) {
  return median(lateBatches(report, row).map(({ milliseconds }) => milliseconds));
}

function sourceRoot(report) {
  const revision = /^[a-f0-9]{40}$/.test(report.machine.commit) ? report.machine.commit : "main";
  return `https://github.com/yuechen-li-dev/TypeScriptBench/blob/${revision}`;
}

function link(href, label) {
  return `<a href="${escape(href)}">${escape(label)}</a>`;
}

function suiteHref(id) {
  return `suite-${id}.html`;
}

function provenance(report) {
  const { platform, arch, cpu } = report.machine;
  const mode = report.protocol.smoke ? "Smoke run · " : "";
  return `${mode}${platform}/${arch} · ${cpu} · ${report.generatedAt.slice(0, 10)}`;
}

function durations(values) {
  return [median(values), Math.min(...values), Math.max(...values)].map(format);
}

function pipelineMetrics(report, result) {
  if (!report.workload.stages) return "";
  const batches = lateBatches(report, result);
  const stages = report.workload.stages.map((name, index) => {
    const milliseconds = median(batches.map(batch => batch.stageMs[index]));
    const duration = milliseconds === 0 ? "&lt;1" : format(milliseconds);
    return `<tr><th scope="row">${escape(name)}</th><td>${duration}</td></tr>`;
  }).join("");
  const latency = batches[0]?.requestLatency
    ? `<table><caption>Median request latency across late batches (ms)</caption><tbody>${
      ["p50", "p95", "p99"].map(percentile => {
        const duration = median(batches.map(batch => batch.requestLatency[percentile]));
        return `<tr><th scope="row">${percentile}</th><td>${format(duration)}</td></tr>`;
      }).join("")
    }</tbody></table><p>${formatSize(batches[0].requestLatency.requests)} HTTP requests per batch</p>`
    : "";
  const memory = result.memory ? `<p>Peak RSS ${format(result.memory.peakRssKiB / 1024)} MiB</p>` : "";
  return `<table><caption>Late-batch stages (ms)</caption><tbody>${stages}</tbody></table>${latency}${memory}`;
}

function resultCard(report, result, summary, maxima) {
  if (!summary) {
    const failed = result.build.commands.at(-1);
    const witness = result.failure;
    let diagnostic = result.build.diagnostic || failed?.stderr || failed?.stdout || failed?.error;
    if (witness) {
      diagnostic = witness.stderr || witness.stdout || witness.error;
      if (result.status === "wrong_result") {
        diagnostic = `Size ${witness.size}, seed ${witness.seed}, batch ${witness.batch}. Expected ${witness.expected}, got ${witness.actual}.\n${diagnostic ?? ""}`;
      }
    } else if (failed?.stderr || failed?.stdout) {
      diagnostic = failed.stderr || failed.stdout;
    }
    return Runner(escape(result.name), escape(statuses[result.status]), "Timing withheld.",
      `<details><summary>Diagnostic</summary><pre>${escape(diagnostic?.slice(0, 4000))}</pre></details>`);
  }
  const metrics = summary.map(({ label, value }, index) => {
    const width = maxima[index] > 0 ? value * 100 / maxima[index] : 0;
    const duration = value === 0 ? "&lt;1" : format(value);
    return Metric(escape(label), duration, width.toFixed(3));
  }).join("");
  const freshRows = report.protocol.sizes.map((size) => {
    const samples = result.fresh[size].map(({ firstResultMs }) => firstResultMs);
    const [center, low, high] = durations(samples);
    return `<tr><th scope="row">${formatSize(size)}</th><td>${center}</td><td>${low}</td><td>${high}</td></tr>`;
  }).join("");
  const trace = result.reused[0].batches.map(({ milliseconds }, index) => {
    const duration = milliseconds === 0 ? "&lt;1" : format(milliseconds);
    return `<tr><th scope="row">${index + 1}</th><td>${duration}</td></tr>`;
  }).join("");
  const details = `<details><summary>Fresh processes and batch trace</summary>
<table><caption>Time to first result (ms)</caption><thead><tr><th scope="col">${escape(report.workload.unit)}</th><th scope="col">Median</th><th scope="col">Min</th><th scope="col">Max</th></tr></thead><tbody>${freshRows}</tbody></table>
<table><caption>First reused process (ms)</caption><thead><tr><th scope="col">Batch</th><th scope="col">Time</th></tr></thead><tbody>${trace}</tbody></table></details>`;
  const sourceLinks = [link(sourceRoot(report) + "/" + result.source, "Source")];
  if (result.companion) {
    sourceLinks.push(link(sourceRoot(report) + "/" + result.companion.source, "Shared source"));
  }
  return Runner(escape(result.name), "Pass",
    `${formatSize(result.build.appBytes)} application bytes · ${escape(result.clock)} · ${sourceLinks.join(" · ")}`,
    metrics + pipelineMetrics(report, result) + details);
}

function renderReport(report, title) {
  const firstSize = report.protocol.sizes[0];
  const largest = report.protocol.sizes.at(-1);
  const summaries = new Map();
  for (const row of report.results.filter(({ status }) => status === "pass")) {
    summaries.set(row.id, [
      { label: "First launch", value: row.firstLaunch.firstResultMs },
      { label: "Fresh process", value: median(row.fresh[firstSize].map(({ firstResultMs }) => firstResultMs)) },
      { label: report.workload.stages ? "End-to-end batch" : "Late batches", value: lateMedian(report, row) },
      { label: "Build pipeline", value: row.build.buildMs },
    ]);
  }
  const maxima = [...summaries.values()][0]?.map((_, index) =>
    Math.max(...[...summaries.values()].map((row) => row[index].value))) ?? [];
  const cards = report.results.map((row) => resultCard(report, row, summaries.get(row.id), maxima)).join("");
  const sizeLabel = `Sizes (${report.workload.unit}) ${formatSize(firstSize)} fresh · ${formatSize(largest)} late`;
  const replayLabel = report.workload.replaysPerBatch ? ` · ${report.workload.replaysPerBatch} replays per batch` : "";
  return Section(escape(title), escape(`${provenance(report)} · ${sizeLabel}${replayLabel}`), cards);
}

function validateReport(report, path) {
  if (report.schemaVersion !== 2 || !report.workload?.id || !Array.isArray(report.results)) {
    throw new Error(`Expected a TypeScriptBench schema v2 results file: ${path}`);
  }
  return report;
}

async function readReport(path) {
  return validateReport(JSON.parse(await readFile(path, "utf8")), path);
}

function compare(workload, reports) {
  const comparisons = [];
  for (const adapter of adaptersFor(workload)) {
    const observations = reports.map((report) => {
      const row = report.results.find(({ id }) => id === adapter.id);
      const node = report.results.find(({ id }) => id === "ts7-node");
      const status = row?.status ?? "unavailable";
      if (status !== "pass" || node?.status !== "pass") {
        return { replica: report.replica, status, speedup: null };
      }
      const contenderMs = lateMedian(report, row);
      const nodeMs = lateMedian(report, node);
      const belowResolution = (row.clock.startsWith("Date.now") && contenderMs < 2)
        || (node.clock.startsWith("Date.now") && nodeMs < 2);
      return { replica: report.replica, status, contenderMs, nodeMs, speedup: belowResolution ? null : nodeMs / contenderMs };
    });
    const usable = observations.filter(({ speedup }) => speedup !== null);
    const speedup = usable.length === reports.length ? median(usable.map((item) => item.speedup)) : null;
    comparisons.push({ id: adapter.id, name: adapter.name, observations, speedup });
  }
  return {
    id: workload.id,
    suite: workload.suite,
    name: workload.name,
    native: workload.native ? { label: workload.native.label } : null,
    algorithm: workload.algorithm ? { label: workload.algorithm.label } : null,
    ordinaryOnly: workload.ordinaryOnly === true,
    comparisons,
  };
}

function ratioCell(comparison, laneId, missingLabel) {
  const result = comparison.comparisons.find((item) => item.id === laneId);
  if (!result) {
    return `<td class="absent" aria-label="${escape(missingLabel)}">—</td>`;
  }
  const { observations, speedup } = result;
  if (speedup !== null) {
    const samples = observations.map((item) => `VM ${item.replica} ${item.speedup.toFixed(2)}×`).join(" · ");
    const tone = speedup >= 1 ? "faster" : "slower";
    return `<td class="${tone}" title="${escape(samples)}"><strong>${speedup.toFixed(2)}×</strong></td>`;
  }
  const failures = observations.filter(({ status }) => status !== "pass");
  if (failures.length === 0) {
    return '<td aria-label="Below clock resolution or baseline unavailable">—</td>';
  }
  const label = failures.length === observations.length
    ? statuses[failures[0].status] ?? failures[0].status
    : `${observations.length - failures.length}/${observations.length} pass`;
  return `<td class="failed">${escape(label)}</td>`;
}

function workloadRow(comparison) {
  const cells = mainLanes.map(({ id }) => {
    let missing = "Not run for this workload";
    if (comparison.ordinaryOnly && id.startsWith("copeland")) {
      missing = "No Copeland implementation yet";
    } else if (id.includes("native")) {
      missing = "No Copeland-native implementation";
    }
    return ratioCell(comparison, id, missing);
  }).join("");
  let note = "";
  if (comparison.native) {
    note = `Copeland native uses ${comparison.native.label}`;
  }
  return SuiteRow(comparison.id + ".html", escape(comparison.name), escape(note), cells);
}

function algorithmRow(comparison) {
  const cells = algorithmLanes.map(({ id }) => ratioCell(comparison, id, "Not measured")).join("");
  const typescript = comparison.comparisons.find(({ id }) => id === "ts7-algorithm-node");
  const copeland = comparison.comparisons.find(({ id }) => id === "copeland-algorithm-node");
  let sameAlgorithm = '<td aria-label="Not available">—</td>';
  if (typescript?.speedup && copeland?.speedup) {
    const ratio = copeland.speedup / typescript.speedup;
    sameAlgorithm = `<td class="${ratio >= 1 ? "faster" : "slower"}"><strong>${ratio.toFixed(2)}×</strong></td>`;
  }
  return SuiteRow(comparison.id + ".html", escape(comparison.name), escape(comparison.algorithm.label), cells + sameAlgorithm);
}

function mainTable(comparisons, groupBySuite) {
  const head = '<th scope="col">Workload</th>' + mainLanes.map(({ label }) => `<th scope="col">${escape(label)}</th>`).join("");
  let rows = "";
  for (const suite of suites) {
    const members = comparisons.filter(({ suite: id }) => id === suite.id);
    if (members.length === 0) {
      continue;
    }
    if (groupBySuite) {
      rows += `<tr class="group"><th scope="rowgroup" colspan="${mainLanes.length + 1}"><a href="${escape(suiteHref(suite.id))}">Suite ${escape(suite.id)} · ${escape(suite.name)}</a></th></tr>`;
    }
    rows += members.map(workloadRow).join("");
  }
  return DataTable("Workload comparison",
    "Late-batch speed relative to TypeScript 7 on Node (1.00×) on the same VM, median of two VMs. Higher is faster.",
    head, rows);
}

function algorithmTable(comparisons) {
  const members = comparisons.filter(({ algorithm }) => algorithm !== null);
  if (members.length === 0) {
    return "";
  }
  const head = '<th scope="col">Workload and algorithm change</th>'
    + algorithmLanes.map(({ label }) => `<th scope="col">${escape(label)}</th>`).join("")
    + '<th scope="col">Copeland vs TS 7, same algorithm</th>';
  return DataTable("Improved algorithms in both dialects",
    "Speed relative to the original TypeScript 7 version on Node. The last column compares the two improved versions directly.",
    head, members.map(algorithmRow).join(""));
}

// The human-facing statement of what the benchmark investigates. It is fixed text, not run data.
function abstract() {
  const paragraphs = [
    "Several projects now compile TypeScript ahead of time to native code: ScriptC and Perry through LLVM, GEA through C++ and Clang. "
      + "The implied promise is that native code beats a JavaScript engine. We test that promise against the obvious baseline: "
      + "the same TypeScript compiled by TypeScript 7 and run on Node's V8.",
    "V8 is not an interpreter that LLVM can simply outrun. It specializes code for the types it observes, speeds up property access "
      + "with inline caches, allocates in a generational heap, and ships heavily optimized builtins. A compiler that drops the JIT has to "
      + "do that work itself, ahead of time, without seeing the program run. Our hypothesis is that emitting native code does not, "
      + "by itself, make TypeScript faster than V8.",
    "The suite has a second purpose. We develop Copeland, a TypeScript dialect that compiles to JavaScript and to C# on .NET, and we use "
      + "this benchmark to find and fix its performance problems on both backends. That makes us an interested party, so the setup is "
      + "built to be checked: every toolchain version is pinned, every result is verified against an independent reference before it is "
      + "timed, each Copeland port in suites 00 to 05 is mechanically checked against its TypeScript source, and anyone can fork the repository and rerun it.",
    "The workloads are deliberately ordinary: sorting, parsing, hashing, matrix math, a small HTTP service. "
      + "All speeds are relative to TypeScript 7 on Node, which is 1.00×.",
    "Suite 06 is written the way most TypeScript is written: class hierarchies with virtual calls, short-lived objects, "
      + "closures and array methods, Map and Set, regular expressions, and JSON. It measures TypeScript 7 and the three native "
      + "compilers on every workload and Copeland only where Copeland can express it, and is summarized separately from the "
      + "findings for suites 00 to 05.",
  ];
  const body = paragraphs.map(paragraph => `<p>${escape(paragraph)}</p>`).join("");
  return Panel("What this benchmark tests", "", `<div class="abstract">${body}</div>`);
}

const idiomaticLanes = mainLanes.filter(({ id }) => !id.startsWith("copeland-native"));

function findings(comparisons, lanes, title, introText, notRunReason) {
  const items = [];
  const rows = [];
  for (const lane of lanes) {
    const summary = summarizeLane(lane.id, comparisons);
    const sentence = laneFinding(lane, summary, comparisons.length, notRunReason);
    if (sentence === null) {
      continue;
    }
    items.push(`<li>${escape(sentence)}</li>`);
    const medianCell = summary.median === null ? "—" : `${summary.median.toFixed(2)}×`;
    const slowestCell = summary.slowest === null
      ? "—"
      : `${summary.slowest.speedup.toFixed(2)}× · ${escape(summary.slowest.name)}`;
    rows.push(`<tr><th scope="row">${escape(lane.label)}</th><td>${summary.correct} / ${summary.attempted}</td>`
      + `<td>${medianCell}</td><td>${summary.fasterThanTs7} / ${summary.timed}</td><td>${slowestCell}</td></tr>`);
  }
  const head = '<th scope="col">Lane</th><th scope="col">Correct results</th><th scope="col">Median vs TS 7</th>'
    + '<th scope="col">Faster than TS 7</th><th scope="col">Slowest result</th>';
  const table = DataTable("Lane summary",
    "Computed from this run. Medians and counts cover workloads with correct results on both VMs.",
    head, rows.join(""));
  const intro = `<p>${escape(introText)}</p>`;
  return Panel(title, intro, `<ul class="findings">${items.join("")}</ul>${table}`);
}

function formatBytes(bytes) {
  if (bytes < 1048576) {
    return `${(bytes / 1024).toFixed(1)} KiB`;
  }
  return `${(bytes / 1048576).toFixed(2)} MiB`;
}

const coldStartLanes = [
  { id: "ts7-node", label: "TypeScript 7 → Node" },
  { id: "copeland-node", label: "Copeland ported → JS → Node" },
  { id: "copeland-dotnet", label: "Copeland ported → .NET RyuJIT" },
  { id: "copeland-nativeaot", label: "Copeland ported → .NET NativeAOT" },
  { id: "scriptc", label: "ScriptC" },
  { id: "perry", label: "Perry" },
  { id: "gea", label: "GEA" },
];

// The cold-start qualifier: time to first result, build time and payload for the one workload that also
// runs Copeland through NativeAOT. Each value is the median over both VMs of that VM's own median.
function coldStart(reports) {
  const workload = workloads.find(({ coldStart: flagged }) => flagged);
  if (!workload) {
    return "";
  }
  const replicas = reports.filter(({ workload: candidate }) => candidate.id === workload.id);
  const size = workload.sizes[0];
  const builds = [];
  const rows = coldStartLanes.map(lane => {
    const firstResults = [];
    const buildTimes = [];
    let bytes = null;
    let failed = null;
    for (const report of replicas) {
      const row = report.results.find(({ id }) => id === lane.id);
      if (!row || row.status !== "pass") {
        failed = row ? statuses[row.status] ?? row.status : "Not measured";
        continue;
      }
      firstResults.push(median(row.fresh[size].map(({ firstResultMs }) => firstResultMs)));
      buildTimes.push(row.build.buildMs);
      bytes = row.build.appBytes;
    }
    if (failed !== null || firstResults.length === 0) {
      return `<tr><th scope="row">${escape(lane.label)}</th><td class="failed" colspan="3">${escape(failed ?? "Not measured")}</td></tr>`;
    }
    const buildMs = median(buildTimes);
    builds.push(buildMs);
    return `<tr><th scope="row">${escape(lane.label)}</th><td>${format(median(firstResults))} ms</td>`
      + `<td>${(buildMs / 1000).toFixed(1)} s</td><td>${formatBytes(bytes)}</td></tr>`;
  }).join("");
  const head = '<th scope="col">Lane</th><th scope="col">Time to first result</th><th scope="col">Build</th><th scope="col">Application payload</th>';
  const table = DataTable("Cold start",
    `${escape(workload.name)} at ${formatSize(size)} ${escape(workload.unit)}, fresh processes. Payload excludes a separately installed Node or .NET runtime.`,
    head, rows);
  const fastestBuild = Math.min(...builds) / 1000;
  const slowestBuild = Math.max(...builds) / 1000;
  const intro = "<p>Ahead-of-time binaries reach their first result sooner than Node, because they skip starting the engine and compiling "
    + "JavaScript. This holds for any ahead-of-time compiler, which is why Copeland also appears here through .NET NativeAOT. "
    + `It is a qualifier, not a result: time to first result leaves out the build, which takes ${fastestBuild.toFixed(1)}–${slowestBuild.toFixed(1)} s here, `
    + "and a process doing real work spends almost all of its life after startup, where the comparisons above apply.</p>";
  return Panel("Cold start, for completeness", intro, table);
}

function setupRow(label, value) {
  return `<tr><th scope="row">${escape(label)}</th><td>${value}</td></tr>`;
}

function listOrValue(values) {
  if (values.length === 0) {
    return "—";
  }
  return values.map(value => escape(value)).join("<br>");
}

function experimentalSetup(reports) {
  const first = reports[0];
  const versions = (read) => listOrValue(sharedVersion(reports, read));
  const peer = (name) => versions(report => report.versions.peers?.[name]);
  const copelandCommit = first.versions.copeland;
  const benchmarkCommit = first.machine.commit;
  const runtimes = sharedVersion(reports, report => dotnetRuntimeUsed(report.versions.dotnetRuntimes));
  const clangLines = sharedVersion(reports, report => report.versions.cxx?.split("\n")[0]);
  const toolchainRows = [
    setupRow("TypeScriptBench", link(`https://github.com/yuechen-li-dev/TypeScriptBench/commit/${benchmarkCommit}`, benchmarkCommit.slice(0, 12))),
    setupRow("Copeland", link(`https://github.com/yuechen-li-dev/Copeland/commit/${copelandCommit}`, copelandCommit.slice(0, 12))),
    setupRow("TypeScript", versions(report => report.versions.typescript)),
    setupRow("Node.js", versions(report => report.versions.node)),
    setupRow("V8", versions(report => report.versions.v8)),
    setupRow(".NET SDK", versions(report => report.versions.dotnetSdk)),
    setupRow(".NET runtime", `${listOrValue(runtimes)} <small>(newest installed 10.0 patch; net10.0 apps roll forward to it by default)</small>`),
    setupRow("TSPack", versions(report => report.versions.tspack)),
    setupRow("ScriptC", peer("scriptc")),
    setupRow("Perry", peer("@perryts/perry")),
    setupRow("GEA", `compiler ${peer("@geastack/compiler")} · core ${peer("@geastack/core")} · host ${peer("@geastack/host")}`),
    setupRow("Clang (GEA backend)", listOrValue(clangLines)),
    setupRow("MachinaLayout (DeusMachina)", versions(report => report.versions.machinalayout)),
  ].join("");
  const cpuRows = machineCounts(reports, "cpu")
    .map(([cpu, count]) => `${escape(cpu)} <small>(${count} reports)</small>`).join("<br>");
  const imageReports = reports.map(report => ({
    machine: { image: `${report.machine.runnerImage} ${report.machine.runnerImageVersion}` },
  }));
  const imageRows = machineCounts(imageReports, "image")
    .map(([image, count]) => `${escape(image)} <small>(${count} reports)</small>`).join("<br>");
  const protocol = first.protocol;
  const machineRows = [
    setupRow("Runner", `GitHub-hosted ubuntu-24.04, ${escape(first.machine.platform)}/${escape(first.machine.arch)}, ${versions(report => report.machine.logicalCpus)} logical CPUs`),
    setupRow("Runner image", imageRows),
    setupRow("CPU models seen", cpuRows),
    setupRow("Kernel", versions(report => report.machine.osRelease)),
    setupRow("Replicas", `Every workload runs on two separate VMs; each ratio is the median of the two same-VM comparisons. ${reports.length} reports in this run.`),
    setupRow("Timing", `${protocol.freshTrials} fresh processes per size for time to first result; ${protocol.reusedTrials} reused processes × ${protocol.batches} batches, of which batches ${protocol.firstReportedTailBatch}–${protocol.batches} are reported (late batches).`),
    setupRow("Correctness", "Every lane's digest is checked against an independent JavaScript reference for every checked size and seed before any timing is reported."),
    setupRow("CI run", link(`https://github.com/yuechen-li-dev/TypeScriptBench/actions/runs/${first.machine.githubRun}`, first.machine.githubRun)),
  ].join("");
  const intro = "<p>Every version below is read from the run's own reports. Hosted runners vary in hardware between runs, so compare ratios within a run rather than across runs.</p>";
  const tables = `<div class="table-scroll"><table class="setup-table"><caption>Toolchains</caption><tbody>${toolchainRows}</tbody></table></div>`
    + `<div class="table-scroll"><table class="setup-table"><caption>Machines and protocol</caption><tbody>${machineRows}</tbody></table></div>`;
  return Panel("Experimental setup", intro, tables);
}

function reproduce(report) {
  const commands = [
    "tspack sync",
    "npm ci --prefix tools/peers --ignore-scripts --no-audit --no-fund",
    "npm rebuild --prefix tools/peers scriptc",
    "BENCH_CASE=mandelbrot tspack run benchmark",
    "tspack run dashboard",
  ].join("\n");
  const readme = link(sourceRoot(report) + "/README.md#reproduce", "full instructions");
  const body = `<p>Fork the repository, install the pinned toolchains, and run any workload. See the ${readme}.</p><pre>${escape(commands)}</pre>`;
  return Panel("Reproduce", "", body);
}

async function renderHostedDashboard(directory) {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const reports = [];
  for (const entry of entries.filter((item) => item.isFile() && item.name.endsWith(".json"))) {
    reports.push(await readReport(resolve(entry.parentPath, entry.name)));
  }
  const { machine, versions } = reports[0] ?? {};
  if (reports.length !== workloads.length * 2 || !machine?.githubRun || !/^[a-f0-9]{40}$/.test(machine.commit)) {
    throw new Error("Expected both hosted VM reports for every workload with verified source provenance.");
  }
  const rawDir = resolve(output, "runs");
  await mkdir(rawDir, { recursive: true });
  const comparisons = new Map();
  const methodology = link(sourceRoot(reports[0]) + "/README.md#measurement", "Methodology");
  const allSuites = link("index.html", "Overview");
  for (const workload of workloads) {
    const replicas = reports.filter(({ workload: candidate }) => candidate.id === workload.id)
      .sort((left, right) => left.replica - right.replica);
    if (replicas.length !== 2 || replicas[0].replica !== 1 || replicas[1].replica !== 2) {
      throw new Error(`Expected two distinct replicas for ${workload.id}.`);
    }
    const expectedAdapters = adaptersFor(workload);
    for (const report of replicas) {
      if (report.protocol.smoke || report.machine.dirty || report.machine.githubRun !== machine.githubRun
        || report.machine.commit !== machine.commit || report.versions.copeland !== versions.copeland
        || report.machine.platform !== "linux" || report.machine.arch !== "x64"
        || report.workload.suite !== workload.suite
        || report.protocol.sizes.join(",") !== workload.sizes.join(",")
        || report.results.length !== expectedAdapters.length
        || expectedAdapters.some(({ id }) => !report.results.some((row) => row.id === id))) {
        throw new Error(`Incompatible report for ${workload.id}, replica ${report.replica}.`);
      }
      if (workload.pipeline) {
        if (JSON.stringify(report.workload.stages) !== JSON.stringify(workload.pipeline.stages)
          || report.workload.replaysPerBatch !== workload.pipeline.catalogReplays
          || !report.fixtures?.length || JSON.stringify(report.fixtures) !== JSON.stringify(replicas[0].fixtures)
          || report.results.some(row => row.status === "pass" && !(row.memory?.peakRssKiB > 0))) {
          throw new Error(`Missing or inconsistent pipeline evidence for ${workload.id}, replica ${report.replica}.`);
        }
      }
      const raw = resolve(rawDir, `${workload.id}-vm${report.replica}.json`);
      await writeFile(raw, JSON.stringify(report, null, 2) + "\n");
    }
    comparisons.set(workload.id, compare(workload, replicas));
    const links = [
      allSuites,
      link(suiteHref(workload.suite), `Suite ${workload.suite} overview`),
      ...replicas.map(({ replica }) => link(`runs/${workload.id}-vm${replica}.json`, `VM ${replica} raw results`)),
      methodology,
    ].join("");
    const sections = replicas.map((report) => renderReport(report, `VM ${report.replica}`)).join("");
    await writeFile(resolve(output, workload.id + ".html"),
      Page(escape(`Suite ${workload.suite} · ${workload.name}`), escape(workload.description), links, sections));
  }

  const all = [...comparisons.values()];
  const runLinks = [
    link("suite-results.json", "Comparison data"),
    methodology,
    link(`https://github.com/yuechen-li-dev/TypeScriptBench/actions/runs/${machine.githubRun}`, "CI run"),
  ].join("");
  const legend = '<p class="method-note">Copeland ported is the TypeScript source with only the changes the Copeland dialect forces, checked by tools/check-ports.mjs. Copeland native uses Copeland-exclusive constructs and is included only where it beats the port on at least one backend. A dash means the lane does not apply; a status means the lane ran and failed. Select a workload for exact timings, build output, sources and raw samples.</p>';
  for (const suite of suites) {
    const members = all.filter(({ suite: id }) => id === suite.id);
    const contents = Panel("Workloads", "", mainTable(members, false) + legend)
      + (members.some(({ algorithm }) => algorithm !== null)
        ? Panel("Same improved algorithm in both dialects", "", algorithmTable(members))
        : "");
    await writeFile(resolve(output, suiteHref(suite.id)),
      Page(escape(`Suite ${suite.id} · ${suite.name}`), escape(suite.description), allSuites + runLinks, contents));
  }

  const cards = suites.map(suite => {
    const count = suite.workloads.length;
    return SuiteCard(escape(suiteHref(suite.id)), escape(`Suite ${suite.id}`), escape(suite.name),
      escape(suite.description), `${count} ${count === 1 ? "workload" : "workloads"}`);
  }).join("");
  const algorithmIntro = "<p>Where a faster algorithm exists, it is written in both dialects, so the comparison stays like for like.</p>";
  const core = all.filter(({ suite }) => suite !== "06");
  const idiomatic = all.filter(({ suite }) => suite === "06");
  const idiomaticFindings = idiomatic.length === 0 ? "" : findings(idiomatic, idiomaticLanes,
    "Findings · Idiomatic TypeScript",
    "Suite 06 only. Generated from this run's data. Copeland runs only the workloads it can express so far, as adapted ports.",
    "that it cannot express yet");
  const front = abstract()
    + findings(core, mainLanes, "Findings",
      "Suites 00 to 05. Generated from this run's data each time the dashboard is built.")
    + idiomaticFindings
    + Panel("All workloads", "", mainTable(all, true) + legend)
    + Panel("Same improved algorithm in both dialects", algorithmIntro, algorithmTable(all))
    + coldStart(reports)
    + experimentalSetup(reports)
    + reproduce(reports[0])
    + Panel("Suites", "", SuiteIndex(cards));
  await writeFile(resolve(output, "index.html"),
    Page("How fast are the TypeScript-to-native compilers, really?",
      "TypeScript 7 on Node, Copeland to JavaScript and .NET, and three compilers that turn TypeScript into native code, on the same ordinary workloads.",
      runLinks, front));
  const laneSummaries = mainLanes.map(lane => summarizeLane(lane.id, core));
  const idiomaticSummaries = idiomaticLanes.map(lane => summarizeLane(lane.id, idiomatic));
  await writeFile(resolve(output, "suite-results.json"), JSON.stringify({
    schemaVersion: 3, run: machine.githubRun, revision: machine.commit, copeland: versions.copeland,
    lanes: { main: mainLanes, algorithm: algorithmLanes },
    laneSummaries,
    idiomaticSummaries,
    comparisons: all,
  }, null, 2) + "\n");
}

if (process.env.BENCH_REPORTS) {
  await renderHostedDashboard(resolve(root, process.env.BENCH_REPORTS));
} else {
  const input = resolve(root, process.env.BENCH_RESULTS || "dist/results.json");
  const report = await readReport(input);
  const links = link("results.json", "Raw results") + link(sourceRoot(report) + "/README.md#measurement", "Methodology");
  await writeFile(resolve(output, "index.html"), Page(
    escape(`Suite ${report.workload.suite} · ${report.workload.name}`),
    escape(report.workload.description), links, renderReport(report, "Compiler results"),
  ));
  await copyFile(input, resolve(output, "results.json"));
}
await copyFile(resolve(root, "site", "dashboard.css"), resolve(output, "dashboard.css"));
console.log(`Wrote ${resolve(output, "index.html")}`);
