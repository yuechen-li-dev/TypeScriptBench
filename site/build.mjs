import { appendFile, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { copeland, dist, root } from "../harness/paths.mjs";
import { execute, succeeded } from "../harness/process.mjs";

const input = resolve(root, process.env.BENCH_RESULTS || "dist/results.json");
const raw = await readFile(input, "utf8");
const report = JSON.parse(raw);
if (report.schemaVersion !== 1 || !Array.isArray(report.results)) {
  throw new Error("Expected a TypeScriptBench schema v1 results file.");
}

const compiled = resolve(dist, "dashboard.cjs");
const output = resolve(dist, "site");
await mkdir(output, { recursive: true });
const compilation = await execute(copeland(
  "compile", resolve(root, "site", "Dashboard.ts"), "--emit", "javascript", "--out", compiled,
));
if (!succeeded(compilation)) {
  throw new Error(compilation.stderr || compilation.stdout || compilation.error);
}
await appendFile(compiled, "\nmodule.exports = { Page, Runner, Metric };\n");
const { Page, Runner, Metric } = createRequire(import.meta.url)(compiled);

const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (match) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[match]);
const format = (milliseconds) => milliseconds.toFixed(milliseconds >= 100 ? 1 : 2);

function median(samples) {
  const sorted = [...samples].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }
  return sorted[middle];
}

const largest = report.protocol.sizes.at(-1);
const revision = /^[a-f0-9]{40}$/.test(report.machine.commit) ? report.machine.commit : "main";
const sourceRoot = `https://github.com/yuechen-li-dev/TypeScriptBench/blob/${revision}`;
const passing = report.results.filter(({ status }) => status === "pass");
const summaries = passing.map((result) => ({
  id: result.id,
  metrics: [
    { label: "First launch · 512 rows", value: result.firstLaunch.firstResultMs },
    { label: "Fresh process · 512 rows", value: median(result.fresh[512].map((sample) => sample.firstResultMs)) },
    { label: `Late batches · ${largest.toLocaleString("en-US")} rows`, value: median(result.reused.flatMap(({ batches }) =>
      batches.slice(report.protocol.firstReportedTailBatch - 1).map(({ milliseconds }) => milliseconds))) },
    { label: "Build pipeline", value: result.build.buildMs },
  ],
}));
const maxima = summaries[0]?.metrics.map((_, index) => Math.max(...summaries.map(({ metrics }) => metrics[index].value))) ?? [];
const statuses = {
  pass: "Pass", build_error: "Build failed", build_timeout: "Build timed out", unavailable: "Unavailable",
  runtime_error: "Runtime error", timeout: "Timed out", protocol_error: "Invalid result protocol", wrong_result: "Wrong result",
};

function render(result) {
  const summary = summaries.find(({ id }) => id === result.id);
  if (!summary) {
    const evidence = result.failure ?? result.build.commands.at(-1);
    const diagnostic = evidence?.stderr || evidence?.stdout || evidence?.error || result.build.diagnostic;
    return Runner(escape(result.name), escape(statuses[result.status]), "Timing withheld.", `<details><summary>Diagnostic</summary><pre>${escape(diagnostic?.slice(0, 4000))}</pre></details>`);
  }
  const metrics = summary.metrics.map(({ label, value }, index) => {
    const width = maxima[index] === 0 ? 0 : value * 100 / maxima[index];
    const duration = index === 2 && value === 0 ? "&lt;1" : format(value);
    return Metric(escape(label), duration, width.toFixed(3));
  }).join("");
  const freshRows = report.protocol.sizes.map((size) => {
    const samples = result.fresh[size].map(({ firstResultMs }) => firstResultMs);
    return `<tr><th scope="row">${size.toLocaleString("en-US")}</th><td>${format(median(samples))}</td><td>${format(Math.min(...samples))}</td><td>${format(Math.max(...samples))}</td></tr>`;
  }).join("");
  const trace = result.reused[0].batches.map(({ milliseconds }, index) => {
    const duration = milliseconds === 0 ? "&lt;1" : format(milliseconds);
    return `<tr><th scope="row">${index + 1}</th><td>${duration}</td></tr>`;
  }).join("");
  const details = `<details><summary>Fresh processes and batch trace</summary>
<table><caption>Time to first result (ms)</caption><thead><tr><th scope="col">Rows</th><th scope="col">Median</th><th scope="col">Min</th><th scope="col">Max</th></tr></thead><tbody>${freshRows}</tbody></table>
<table><caption>First reused process (ms)</caption><thead><tr><th scope="col">Batch</th><th scope="col">Time</th></tr></thead><tbody>${trace}</tbody></table></details>`;
  return Runner(
    escape(result.name), "Pass",
    `${result.build.appBytes.toLocaleString("en-US")} application bytes · ${escape(result.clock)} · <a href="${sourceRoot}/${escape(result.source)}">Source</a>`,
    metrics + details,
  );
}

const machine = report.machine;
const description = "Synthetic sensor readings are grouped into eight buckets. Each run must match an independent digest before its timing is shown.";
const mode = report.protocol.smoke ? "Smoke run" : "Sanity suite";
const provenance = `${mode} · ${machine.platform}/${machine.arch} · ${machine.cpu} · ${report.generatedAt.slice(0, 10)}`;
const page = Page(
  escape(report.suite), description, escape(provenance),
  `${sourceRoot}/README.md#measurement`, report.results.map(render).join(""),
);
await writeFile(resolve(output, "index.html"), page);
await writeFile(resolve(output, "results.json"), raw);
await copyFile(resolve(root, "site", "dashboard.css"), resolve(output, "dashboard.css"));
console.log(`Wrote ${resolve(output, "index.html")}`);
