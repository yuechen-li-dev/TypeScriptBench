// Pure computations behind the front page. Every sentence the dashboard states about a compiler is
// derived here from the comparison data of the run being rendered, so the page cannot drift from it.

export const mainLanes = [
  { id: "copeland-node", label: "Copeland ported · Node", compiler: "Copeland ported to JavaScript" },
  { id: "copeland-native-node", label: "Copeland native · Node", compiler: "Copeland native to JavaScript" },
  { id: "copeland-dotnet", label: "Copeland ported · .NET", compiler: "Copeland ported to .NET" },
  { id: "copeland-native-dotnet", label: "Copeland native · .NET", compiler: "Copeland native to .NET" },
  { id: "scriptc", label: "ScriptC", compiler: "ScriptC" },
  { id: "perry", label: "Perry", compiler: "Perry" },
  { id: "gea", label: "GEA", compiler: "GEA" },
];

export const algorithmLanes = [
  { id: "ts7-algorithm-node", label: "TS 7 · Node" },
  { id: "copeland-algorithm-node", label: "Copeland · Node" },
  { id: "copeland-algorithm-dotnet", label: "Copeland · .NET" },
];

export const statusLabels = {
  pass: "Pass",
  build_error: "Build failed",
  build_timeout: "Build timed out",
  unavailable: "Unavailable",
  runtime_error: "Runtime error",
  timeout: "Timed out",
  protocol_error: "Invalid result protocol",
  wrong_result: "Wrong result",
};

export function median(values) {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[middle - 1] + sorted[middle]) / 2;
  }
  return sorted[middle];
}

// A lane failed a workload when any replica did not pass. The first failing status is reported.
function failureStatus(result) {
  const failed = result.observations.find(({ status }) => status !== "pass");
  if (failed === undefined) {
    return null;
  }
  return failed.status;
}

// Summarizes one lane across every workload it ran in this comparison set.
export function summarizeLane(laneId, comparisons) {
  const attempted = [];
  const failures = new Map();
  const ratios = [];
  for (const comparison of comparisons) {
    const result = comparison.comparisons.find(({ id }) => id === laneId);
    if (result === undefined) {
      continue;
    }
    attempted.push(comparison.id);
    const status = failureStatus(result);
    if (status !== null) {
      failures.set(status, (failures.get(status) ?? 0) + 1);
      continue;
    }
    if (result.speedup !== null) {
      ratios.push({ workload: comparison.id, name: comparison.name, speedup: result.speedup });
    }
  }
  const failed = [...failures.values()].reduce((sum, count) => sum + count, 0);
  let slowest = null;
  for (const ratio of ratios) {
    if (slowest === null || ratio.speedup < slowest.speedup) {
      slowest = ratio;
    }
  }
  return {
    laneId,
    attempted: attempted.length,
    correct: attempted.length - failed,
    failures: [...failures.entries()].map(([status, count]) => ({ status, count })),
    timed: ratios.length,
    median: ratios.length > 0 ? median(ratios.map(({ speedup }) => speedup)) : null,
    fasterThanTs7: ratios.filter(({ speedup }) => speedup > 1).length,
    slowest,
  };
}

function plural(count, singular, pluralForm) {
  if (count === 1) {
    return `${count} ${singular}`;
  }
  return `${count} ${pluralForm}`;
}

function failureText(summary) {
  if (summary.failures.length === 0) {
    return "";
  }
  const parts = summary.failures.map(({ status, count }) => {
    const label = statusLabels[status] ?? status;
    return `${count} × ${label.toLowerCase()}`;
  });
  return ` (${parts.join(", ")})`;
}

// One factual sentence per lane, generated from its summary.
export function laneFinding(lane, summary, totalWorkloads, notRunReason = "that need a Node HTTP server") {
  if (summary.attempted === 0) {
    return null;
  }
  let sentence = `${lane.compiler} produced the correct result on ${summary.correct} of ${summary.attempted} workloads${failureText(summary)}.`;
  if (summary.median !== null) {
    sentence += ` Its median speed is ${summary.median.toFixed(2)}× TypeScript 7 on Node`;
    sentence += `, it is faster than TypeScript 7 on ${plural(summary.fasterThanTs7, "workload", "workloads")}`;
    if (summary.slowest !== null) {
      sentence += `, and its slowest result is ${summary.slowest.speedup.toFixed(2)}× on ${summary.slowest.name}`;
    }
    sentence += ".";
  }
  const notRun = totalWorkloads - summary.attempted;
  if (notRun > 0 && !lane.id.includes("native")) {
    sentence += ` It does not run the ${plural(notRun, "workload", "workloads")} ${notRunReason}.`;
  }
  return sentence;
}

// The newest installed Microsoft.NETCore.App 10.0 patch, which a net10.0 app rolls forward to by default.
export function dotnetRuntimeUsed(runtimeList) {
  if (!runtimeList) {
    return null;
  }
  let newest = null;
  for (const line of runtimeList.split("\n")) {
    const match = /^Microsoft\.NETCore\.App (10\.0\.(\d+))\b/.exec(line.trim());
    if (match === null) {
      continue;
    }
    const patch = Number(match[2]);
    if (newest === null || patch > newest.patch) {
      newest = { version: match[1], patch };
    }
  }
  return newest === null ? null : newest.version;
}

// Counts how many reports ran on each distinct value of a machine field (CPU model, runner image).
export function machineCounts(reports, field) {
  const counts = new Map();
  for (const report of reports) {
    const value = report.machine[field] ?? "unknown";
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort((left, right) => right[1] - left[1]);
}

// Values every report must agree on. Returns the shared value, or every distinct value if they differ.
export function sharedVersion(reports, read) {
  const values = new Set(reports.map(read).filter(value => value !== undefined && value !== null));
  return [...values];
}
