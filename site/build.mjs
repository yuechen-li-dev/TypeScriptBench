import { appendFile, copyFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { adapters, adaptersFor } from "../harness/adapters.mjs";
import { suites, workloads } from "../harness/cases.mjs";
import { copeland, dist, root } from "../harness/paths.mjs";
import { execute, succeeded } from "../harness/process.mjs";

const output = resolve(dist, "site");
const compiled = resolve(dist, "dashboard.cjs");
await mkdir(output, { recursive: true });
const compilation = await execute(copeland(
  "compile", resolve(root, "site", "Dashboard.ts"), "--emit", "javascript", "--out", compiled,
));
if (!succeeded(compilation)) {
  throw new Error(compilation.stderr || compilation.stdout || compilation.error);
}
await appendFile(compiled, "\nmodule.exports = { Page, Section, Runner, Metric, SuiteCard, SuiteIndex, SuiteTable, SuiteRow };\n");
const { Page, Section, Runner, Metric, SuiteCard, SuiteIndex, SuiteTable, SuiteRow } = createRequire(import.meta.url)(compiled);

const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (match) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[match]);
const format = (milliseconds) => milliseconds.toFixed(milliseconds >= 100 ? 1 : 2);
const formatSize = (size) => size.toLocaleString("en-US");
const statuses = {
  pass: "Pass", build_error: "Build failed", build_timeout: "Build timed out", unavailable: "Unavailable",
  runtime_error: "Runtime error", timeout: "Timed out", protocol_error: "Invalid result protocol", wrong_result: "Wrong result",
};

function median(samples) {
  const sorted = [...samples].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }
  return sorted[middle];
}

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
    comparisons.push({ id: adapter.id, observations, speedup });
  }
  const extraSummaries = [...(workload.extraSummaries ?? [])];
  if (workload.pairedSummary) extraSummaries.push(workload.pairedSummary);
  return {
    id: workload.id,
    name: workload.name,
    summary: workload.summary,
    tunedSummary: workload.tunedSummary,
    extraSummaries,
    comparisons,
  };
}

function renderComparison(comparison, laneIds, tunedSummary) {
  const summary = tunedSummary ?? comparison.summary;
  const cells = laneIds.map(id => {
    if (tunedSummary && !tunedSummary.lanes[id]) {
      return '<td aria-label="No separate variant measured">—</td>';
    }
    const lane = summary?.lanes[id] ?? id;
    const result = comparison.comparisons.find((item) => item.id === lane);
    if (!result) {
      if (summary?.lanes[id]) throw new Error(`Missing summary lane ${lane} for ${comparison.id}.`);
      return '<td aria-label="Lane unavailable for this workload">—</td>';
    }
    const { observations, speedup } = result;
    if (speedup !== null) {
      const samples = observations.map((item) => `VM ${item.replica} ${item.speedup.toFixed(2)}×`).join(" · ");
      return `<td title="${escape(samples)}"><strong>${speedup.toFixed(2)}×</strong></td>`;
    }
    const failures = observations.filter(({ status }) => status !== "pass");
    const label = failures.length === 0 ? "—" : `${observations.length - failures.length}/${observations.length} pass`;
    return `<td aria-label="${escape(failures.length ? label : "Below clock resolution or baseline unavailable")}">${escape(label)}</td>`;
  }).join("");
  return SuiteRow(comparison.id + ".html", escape(tunedSummary?.name ?? comparison.name), escape(summary?.label), cells);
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
  const allSuites = link("index.html", "All suites");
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

  const shortNames = {
    "ts7-node": "TS 7 · Node", "copeland-node": "Copeland · Node", "copeland-dotnet": "Copeland · RyuJIT",
    scriptc: "ScriptC", perry: "Perry", gea: "GEA",
  };
  const runLinks = [
    link("suite-results.json", "Comparison data"),
    methodology,
    link(`https://github.com/yuechen-li-dev/TypeScriptBench/actions/runs/${machine.githubRun}`, "CI run"),
  ].join("");
  const note = '<p class="method-note">Each ratio is the median of two comparisons against Node on the same VM. A dash indicates an unmeasured variant, a result below the clock threshold, or a missing baseline. Select a workload to see exact timings, build outcomes, sources and raw samples.</p>';
  for (const suite of suites) {
    const suiteLanes = new Set(suite.workloads.flatMap(workload => adaptersFor(workload).map(({ id }) => id)));
    const laneIds = adapters.map(({ id }) => id).filter(id => suiteLanes.has(id));
    const columns = laneIds.map(id => `<th scope="col">${escape(shortNames[id])}</th>`).join("");
    const rows = suite.workloads.map(({ id }) => {
      const comparison = comparisons.get(id);
      const variants = comparison.tunedSummary
        ? [comparison.tunedSummary, ...comparison.extraSummaries]
        : comparison.extraSummaries;
      return renderComparison(comparison, laneIds) + variants.map(summary => renderComparison(comparison, laneIds, summary)).join("");
    }).join("");
    await writeFile(resolve(output, suiteHref(suite.id)),
      Page(escape(`Suite ${suite.id} · ${suite.name}`), escape(suite.description), allSuites + runLinks,
        SuiteTable(columns, rows) + note));
  }

  const cards = suites.map(suite => {
    const count = suite.workloads.length;
    return SuiteCard(escape(suiteHref(suite.id)), escape(`Suite ${suite.id}`), escape(suite.name),
      escape(suite.description), `${count} ${count === 1 ? "workload" : "workloads"}`);
  }).join("");
  await writeFile(resolve(output, "index.html"),
    Page("Benchmark suites", "Compare TypeScript compilers and runtimes across two Linux replicas.", runLinks, SuiteIndex(cards)));
  await writeFile(resolve(output, "suite-results.json"), JSON.stringify({
    schemaVersion: 2, run: machine.githubRun, revision: machine.commit, copeland: versions.copeland,
    comparisons: [...comparisons.values()],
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
