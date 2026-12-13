// Checks that each "Copeland ported" source is a mechanical port of its TypeScript source.
//
// A port may only make the changes the Copeland dialect forces: number -> int/float, switch and
// ternaries -> if/else, do/while -> while, interfaces -> record types, growable arrays ->
// MutableArray/MutableList, string methods -> String.*, Math.* -> Copeland numerics, and explicit
// `capture { ... }` for closures. Because switch -> if/else is forced, branch structure is not
// compared. What a port must keep is compared:
//
//   1. the same set of top-level functions,
//   2. the same loop nests in each function (kind-insensitive: for, while, do all count as a loop),
//   3. the same call graph between those functions,
//   4. the same number of parameters for each function (no dialect rule changes arity),
//   5. no Copeland-exclusive constructs (flows, match, tables, tensor intrinsics, ranges and views).
//
// Usage: node tools/check-ports.mjs            (all workloads, exit code 1 on drift)
//        node tools/check-ports.mjs --verbose  (print every compared function)

import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { workloads } from "../harness/cases.mjs";
import { root } from "../harness/paths.mjs";

const exclusiveConstructs = [
  { name: "flow", pattern: /^\s*(export\s+)?flow\s+\w+/m },
  { name: "match", pattern: /\bmatch\s*\(/ },
  { name: "table", pattern: /^\s*(export\s+)?table\s+\w+/m },
  { name: "Tensor intrinsic", pattern: /\bTensor\./ },
  // `a .. b` builds Copeland ranges and array views; `...` (spread) is ordinary TypeScript.
  { name: "range or array view", pattern: /(?<!\.)\.\.(?!\.)/ },
];

// Removes comments, string literals and template literals, so keywords inside them are ignored.
function stripNoise(source) {
  let output = "";
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    const next = source[index + 1];
    if (character === "/" && next === "/") {
      while (index < source.length && source[index] !== "\n") {
        index = index + 1;
      }
      continue;
    }
    if (character === "/" && next === "*") {
      const end = source.indexOf("*/", index + 2);
      index = end === -1 ? source.length : end + 2;
      continue;
    }
    if (character === '"' || character === "'" || character === "`") {
      index = index + 1;
      while (index < source.length && source[index] !== character) {
        if (source[index] === "\\") {
          index = index + 1;
        }
        index = index + 1;
      }
      index = index + 1;
      output = output + '""';
      continue;
    }
    output = output + character;
    index = index + 1;
  }
  return output;
}

// Splits a source file into its top-level functions: name -> body text.
function topLevelFunctions(source) {
  const functions = new Map();
  const header = /(?:^|\n)\s*(?:export\s+)?function\s+(\w+)\s*(?:<[^>]*>)?\s*\(/g;
  let match = header.exec(source);
  while (match !== null) {
    const name = match[1];
    let cursor = header.lastIndex;
    let parentheses = 1;
    while (cursor < source.length && parentheses > 0) {
      if (source[cursor] === "(") {
        parentheses = parentheses + 1;
      } else if (source[cursor] === ")") {
        parentheses = parentheses - 1;
      }
      cursor = cursor + 1;
    }
    const open = source.indexOf("{", cursor);
    let depth = 1;
    let end = open + 1;
    while (end < source.length && depth > 0) {
      if (source[end] === "{") {
        depth = depth + 1;
      } else if (source[end] === "}") {
        depth = depth - 1;
      }
      end = end + 1;
    }
    const parameters = source.slice(header.lastIndex, cursor - 1);
    functions.set(name, { body: source.slice(open, end), arity: countParameters(parameters) });
    header.lastIndex = end;
    match = header.exec(source);
  }
  return functions;
}

// Counts top-level commas, so generic or function-typed parameters count once.
function countParameters(list) {
  if (list.trim() === "") {
    return 0;
  }
  let depth = 0;
  let count = 1;
  for (const character of list) {
    if (character === "(" || character === "<" || character === "{" || character === "[") {
      depth = depth + 1;
    } else if (character === ")" || character === ">" || character === "}" || character === "]") {
      depth = depth - 1;
    } else if (character === "," && depth === 0) {
      count = count + 1;
    }
  }
  return count;
}

// Loop nesting skeleton, e.g. "L(L()L())" for a loop containing two sibling loops.
function loopSkeleton(body) {
  const tokens = body.match(/\bfor\b|\bwhile\b|\bdo\b|[{}]/g) ?? [];
  const braceIsLoop = [];
  let pendingLoop = false;
  let pendingDoWhile = 0;
  let skeleton = "";
  for (const token of tokens) {
    if (token === "for" || token === "do") {
      pendingLoop = true;
      if (token === "do") {
        pendingDoWhile = pendingDoWhile + 1;
      }
    } else if (token === "while") {
      if (pendingDoWhile > 0 && !pendingLoop) {
        // The `while` that closes a do/while body is not a second loop.
        pendingDoWhile = pendingDoWhile - 1;
      } else {
        pendingLoop = true;
      }
    } else if (token === "{") {
      braceIsLoop.push(pendingLoop);
      if (pendingLoop) {
        skeleton = skeleton + "L(";
      }
      pendingLoop = false;
    } else {
      if (braceIsLoop.pop()) {
        skeleton = skeleton + ")";
      }
    }
  }
  return skeleton;
}

function callees(body, functionNames) {
  const called = new Set();
  for (const name of functionNames) {
    if (new RegExp(`\\b${name}\\s*\\(`).test(body)) {
      called.add(name);
    }
  }
  return [...called].sort();
}

function readSources(paths) {
  return paths.filter(Boolean).map(path => readFileSync(path, "utf8")).join("\n");
}

function portedSources(workload) {
  return [workload.copeland, workload.copelandCompanion];
}

function ordinarySources(workload) {
  return [workload.ordinary, workload.ordinaryCompanion];
}

export function checkWorkload(workload) {
  const problems = [];
  const ordinarySource = stripNoise(readSources(ordinarySources(workload)));
  const portedRaw = readSources(portedSources(workload));
  const portedSource = stripNoise(portedRaw);

  for (const construct of exclusiveConstructs) {
    if (construct.pattern.test(portedSource)) {
      problems.push(`uses a Copeland-exclusive construct: ${construct.name}`);
    }
  }

  const ordinary = topLevelFunctions(ordinarySource);
  const ported = topLevelFunctions(portedSource);
  const missing = [...ordinary.keys()].filter(name => !ported.has(name));
  const extra = [...ported.keys()].filter(name => !ordinary.has(name));
  if (missing.length > 0) {
    problems.push(`functions missing from the port: ${missing.join(", ")}`);
  }
  if (extra.length > 0) {
    problems.push(`functions only in the port: ${extra.join(", ")}`);
  }

  const shared = [...ordinary.keys()].filter(name => ported.has(name));
  const details = [];
  for (const name of shared) {
    const ordinaryFunction = ordinary.get(name);
    const portedFunction = ported.get(name);
    if (ordinaryFunction.arity !== portedFunction.arity) {
      problems.push(`${name}: parameter counts differ (TypeScript ${ordinaryFunction.arity}, port ${portedFunction.arity})`);
    }
    const ordinaryLoops = loopSkeleton(ordinaryFunction.body);
    const portedLoops = loopSkeleton(portedFunction.body);
    if (ordinaryLoops !== portedLoops) {
      problems.push(`${name}: loop nests differ (TypeScript ${ordinaryLoops || "none"}, port ${portedLoops || "none"})`);
    }
    const ordinaryCalls = callees(ordinaryFunction.body, shared).join(",");
    const portedCalls = callees(portedFunction.body, shared).join(",");
    if (ordinaryCalls !== portedCalls) {
      problems.push(`${name}: calls differ (TypeScript [${ordinaryCalls}], port [${portedCalls}])`);
    }
    details.push(`${name}/${ordinaryFunction.arity} loops=${ordinaryLoops || "none"} calls=[${ordinaryCalls}]`);
  }
  return { problems, details };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop());
if (isMain) {
  const verbose = process.argv.includes("--verbose");
  let failures = 0;
  // Suite 06 sources are idiomatic TypeScript (class hierarchies, nullable references) with no
  // mechanical Copeland equivalent; their Copeland versions are adaptations, described in the README.
  const ported = workloads.filter(workload => workload.copeland && workload.suite !== "06");
  for (const workload of ported) {
    const { problems, details } = checkWorkload(workload);
    const source = relative(root, workload.copeland);
    if (problems.length === 0) {
      console.log(`ok    ${workload.id}  (${source})`);
    } else {
      failures = failures + 1;
      console.log(`DRIFT ${workload.id}  (${source})`);
      for (const problem of problems) {
        console.log(`        ${problem}`);
      }
    }
    if (verbose) {
      for (const line of details) {
        console.log(`        ${line}`);
      }
    }
  }
  console.log(`\n${ported.length - failures} of ${ported.length} Copeland ports match their TypeScript source.`);
  if (failures > 0) {
    process.exitCode = 1;
  }
}
