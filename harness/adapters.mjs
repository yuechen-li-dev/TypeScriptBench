import { createHash, randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { appendFile, copyFile, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { createZstdDecompress } from "node:zlib";
import { copeland, dist, packageBin, root } from "./paths.mjs";
import { execute, succeeded } from "./process.mjs";

const hosts = resolve(root, "harness", "hosts");
const peerRoot = resolve(root, "tools", "peers");
const executable = process.platform === "win32" ? "benchmark.exe" : "benchmark";

// Every workload runs these lanes. "Copeland ported" is the TypeScript source with only the changes the
// Copeland dialect forces (checked by tools/check-ports.mjs).
export const adapters = [
  { id: "ts7-node", name: "TypeScript 7 → Node", dialect: "ordinary", inputDialect: "ordinaryNode", clock: "performance.now", build: buildTs7 },
  { id: "copeland-node", name: "Copeland ported → JS → Node", dialect: "copeland", clock: "performance.now", build: buildCopelandJs },
  { id: "copeland-dotnet", name: "Copeland ported → C# → .NET 10 RyuJIT", dialect: "copeland", clock: "Stopwatch", build: buildCopelandClr },
  { id: "scriptc", name: "ScriptC → LLVM", dialect: "ordinary", clock: "Date.now (1 ms)", build: buildScriptc },
  { id: "perry", name: "Perry → LLVM", dialect: "ordinary", clock: "Date.now (1 ms)", build: buildPerry },
  { id: "gea", name: "GEA → C++ → Clang/LLVM", dialect: "ordinary", clock: "Date.now (1 ms)", build: buildGea },
];

// Lanes a workload adds when it has a Copeland-native implementation (Copeland-exclusive constructs).
export function nativeAdapters(workload) {
  if (!workload.native) {
    return [];
  }
  const label = workload.native.label;
  return [
    { id: "copeland-native-node", name: `Copeland native (${label}) → JS → Node`, dialect: "copelandNative", clock: "performance.now", build: buildCopelandJs },
    { id: "copeland-native-dotnet", name: `Copeland native (${label}) → C# → .NET 10 RyuJIT`, dialect: "copelandNative", clock: "Stopwatch", build: buildCopelandClr },
  ];
}

// The cold-start qualifier: one workload also runs Copeland ahead-of-time compiled by .NET NativeAOT,
// so time to first result compares native executables with native executables.
export function coldStartAdapters(workload) {
  if (!workload.coldStart) {
    return [];
  }
  return [
    { id: "copeland-nativeaot", name: "Copeland ported → C# → .NET 10 NativeAOT", dialect: "copeland", clock: "Stopwatch", build: buildCopelandAot },
  ];
}

// Lanes a workload adds when the same improved algorithm is written in both dialects.
export function algorithmAdapters(workload) {
  if (!workload.algorithm) {
    return [];
  }
  return [
    { id: "ts7-algorithm-node", name: "TypeScript 7, improved algorithm → Node", dialect: "ordinaryAlgorithm", clock: "performance.now", build: buildTs7 },
    { id: "copeland-algorithm-node", name: "Copeland, improved algorithm → JS → Node", dialect: "copelandAlgorithm", clock: "performance.now", build: buildCopelandJs },
    { id: "copeland-algorithm-dotnet", name: "Copeland, improved algorithm → C# → .NET 10 RyuJIT", dialect: "copelandAlgorithm", clock: "Stopwatch", build: buildCopelandClr },
  ];
}

export function adaptersFor(workload) {
  if (workload.serviceHost) {
    return [
      { ...adapters[0], inputDialect: "ordinary", build: buildTs7Service },
      { ...adapters[1], build: buildCopelandService },
      { ...adapters[2], name: "Copeland TS → ASP.NET Core → .NET 10 RyuJIT",
        inputDialect: "copelandHttpClr", clock: "performance.now + Stopwatch", build: buildCopelandHttpClr },
    ];
  }
  if (workload.ordinaryOnly) {
    return adapters.filter(({ dialect }) => dialect === "ordinary");
  }
  return [
    ...adapters.map(adapter => workload.pipeline && adapter.id === "gea"
      ? { ...adapter, inputDialect: "ordinaryGea" }
      : adapter),
    ...nativeAdapters(workload),
    ...algorithmAdapters(workload),
    ...coldStartAdapters(workload),
    ...(workload.deusMachina ? [deusAdapter] : []),
  ];
}

// The checked-in source file a lane is built from (before any companion is appended).
export function sourceFor(workload, dialect) {
  if (dialect === "copelandNative") {
    return workload.native.source;
  }
  if (dialect === "copelandAlgorithm") {
    return workload.algorithm.copeland;
  }
  if (dialect === "ordinaryAlgorithm") {
    return workload.algorithm.ordinary;
  }
  return workload[dialect];
}

const deusAdapter = {
  id: "deusmachina-node",
  name: "TypeScript 7 + DeusMachina → Node",
  dialect: "deusMachina",
  clock: "performance.now",
  build: (output, build, source) => buildTs7Entry(output, build, source, "Benchmark.mjs"),
};

export const clang = process.env.CXX || "clang++";

export async function stageWorkload(workload, directory) {
  if (workload.serviceHost) return stageService(workload, directory);

  const ordinary = resolve(directory, "Benchmark.ts");
  let kernel = await readFile(workload.ordinary, "utf8");
  const pipeline = Boolean(workload.pipeline);
  const binary = workload.pipeline?.binary === true;
  const catalogReplay = Boolean(workload.pipeline?.catalogReplays);
  const defaultHost = pipeline ? "pipeline-ordinary.ts" : "ordinary.ts";
  const hostName = catalogReplay ? "catalog-replay-ordinary.ts" : defaultHost;
  const host = await readFile(resolve(hosts, hostName), "utf8");
  let loader = pipeline ? await readFile(resolve(hosts, binary ? "pipeline-read-binary.ts" : "pipeline-read-text.ts"), "utf8") : "";
  if (catalogReplay) loader += "\nReplayCatalogBatches(ReadBenchmarkInput(process.argv[5]));\n";
  const companions = {};
  if (workload.ordinaryCompanion) {
    const bytes = await readFile(workload.ordinaryCompanion);
    kernel += "\n" + bytes.toString("utf8");
    companions.ordinary = {
      path: workload.ordinaryCompanion,
      sha256: createHash("sha256").update(bytes).digest("hex"),
    };
  }
  const input = kernel + "\n" + host + (pipeline ? "\n" + loader : "");
  await writeFile(ordinary, input);
  await copyFile(resolve(hosts, pipeline ? "pipeline-runtime.d.ts" : "runtime.d.ts"), resolve(directory, "runtime.d.ts"));
  await copyFile(resolve(hosts, "tsconfig.json"), resolve(directory, "tsconfig.json"));
  // Each Copeland implementation is its source plus an optional companion file appended to it.
  const copelandImplementations = {
    copeland: { source: workload.copeland, companion: workload.copelandCompanion },
    copelandNative: { source: workload.native?.source, companion: workload.native?.companion },
    copelandAlgorithm: { source: workload.algorithm?.copeland, companion: workload.algorithm?.copelandCompanion },
  };
  const copelandSources = {};
  const inputSha256 = { ordinary: createHash("sha256").update(input).digest("hex") };
  let ordinaryGea;
  if (catalogReplay) {
    ordinaryGea = resolve(directory, "CatalogGea.ts");
    const geaLoader = await readFile(resolve(hosts, "catalog-replay-gea.ts"), "utf8");
    const geaSource = kernel + "\n" + host + "\n" + geaLoader;
    await writeFile(ordinaryGea, geaSource);
    inputSha256.ordinaryGea = createHash("sha256").update(geaSource).digest("hex");
  } else if (pipeline) {
    ordinaryGea = resolve(directory, "PipelineGea.ts");
    const geaLoader = await readFile(resolve(hosts, binary ? "pipeline-read-binary-gea.ts" : "pipeline-read-text-gea.ts"), "utf8");
    const geaSource = geaLoader + "\n" + kernel + "\n" + asyncPipelineHost(host);
    await writeFile(ordinaryGea, geaSource);
    inputSha256.ordinaryGea = createHash("sha256").update(geaSource).digest("hex");
  }
  for (const [dialect, { source, companion }] of Object.entries(copelandImplementations)) {
    if (!source) {
      continue;
    }
    if (!companion) {
      copelandSources[dialect] = source;
      continue;
    }
    const companionBytes = await readFile(companion);
    const combined = Buffer.concat([await readFile(source), Buffer.from("\n"), companionBytes]);
    const staged = resolve(directory, dialect + ".ts");
    await writeFile(staged, combined);
    copelandSources[dialect] = staged;
    inputSha256[dialect] = createHash("sha256").update(combined).digest("hex");
    companions[dialect] = { path: companion, sha256: createHash("sha256").update(companionBytes).digest("hex") };
  }
  const nodeHost = host.replaceAll("Date.now()", "performance.now()");
  async function stageNode(directoryName, kernelSource) {
    const moduleDirectory = resolve(directory, directoryName);
    await mkdir(moduleDirectory);
    const source = resolve(moduleDirectory, "Benchmark.ts");
    const combined = kernelSource + "\n" + nodeHost + (pipeline ? "\n" + loader : "");
    await writeFile(source, combined);
    await copyFile(resolve(directory, "runtime.d.ts"), resolve(moduleDirectory, "runtime.d.ts"));
    await copyFile(resolve(directory, "tsconfig.json"), resolve(moduleDirectory, "tsconfig.json"));
    return { source, sha256: createHash("sha256").update(combined).digest("hex") };
  }
  const node = await stageNode("node", kernel);
  inputSha256.ordinaryNode = node.sha256;
  let ordinaryAlgorithm;
  if (workload.algorithm) {
    const algorithm = await stageNode("algorithm", await readFile(workload.algorithm.ordinary, "utf8"));
    ordinaryAlgorithm = algorithm.source;
    inputSha256.ordinaryAlgorithm = algorithm.sha256;
  }
  let deusMachina;
  if (workload.deusMachina) {
    const moduleDirectory = resolve(directory, "deus");
    await mkdir(moduleDirectory);
    deusMachina = resolve(moduleDirectory, "Benchmark.mts");
    const source = await readFile(workload.deusMachina, "utf8");
    const nodeLoader = await readFile(resolve(hosts, "pipeline-read-binary-node.mts"), "utf8");
    const combined = source + "\n" + nodeHost + "\n" + nodeLoader;
    await writeFile(deusMachina, combined);
    await copyFile(resolve(hosts, "node-fs-runtime.d.ts"), resolve(moduleDirectory, "node-fs-runtime.d.ts"));
    await writeFile(resolve(moduleDirectory, "tsconfig.json"), JSON.stringify({
      extends: "../tsconfig.json",
      compilerOptions: { module: "NodeNext", moduleResolution: "NodeNext", skipLibCheck: true },
      files: ["../runtime.d.ts", "node-fs-runtime.d.ts", "Benchmark.mts"],
    }));
    inputSha256.deusMachina = createHash("sha256").update(combined).digest("hex");
  }
  return {
    ordinary, ordinaryNode: node.source, ordinaryAlgorithm, ordinaryGea, ...copelandSources, deusMachina,
    pipeline, binary, catalogReplay, inputSha256, companions,
  };
}

// GEA cannot read files synchronously, so its pipeline host is the shared host text with the input
// line awaited inside an async entry point. The timed loop stays byte-identical to every other lane's.
function asyncPipelineHost(host) {
  const inputLine = "const input = ReadBenchmarkInput(process.argv[5]);";
  if (!host.includes(inputLine)) {
    throw new Error("The pipeline host no longer reads its input with the expected line.");
  }
  const body = host.replace(inputLine, "const input = await ReadBenchmarkInputAsync(process.argv[5]);");
  return "async function RunBenchmark(): Promise<void> {\n" + body + "\n}\n\nvoid RunBenchmark();\n";
}

async function stageService(workload, directory) {
  const ordinary = resolve(directory, "Benchmark.ts");
  const serviceHost = workload.serviceHost;
  const hostBytes = await readFile(serviceHost);
  const sha256 = createHash("sha256").update(hostBytes).digest("hex");
  const companion = { path: serviceHost, sha256 };
  const nodeServer = await readFile(resolve(dirname(serviceHost), "server.cjs"));
  const aspnetServer = await readFile(resolve(dirname(serviceHost), "Server.cs"));
  const aspnetProject = await readFile(resolve(dirname(serviceHost), "Server.csproj"));
  const inputSha256 = {};
  for (const dialect of ["ordinary", "copeland"]) {
    const kernel = await readFile(workload[dialect]);
    const hash = createHash("sha256").update(kernel).update("\n").update(hostBytes).update("\n");
    inputSha256[dialect] = hash.copy().update(nodeServer).digest("hex");
    if (dialect === "copeland") {
      inputSha256.copelandHttpClr = hash.update(aspnetServer).update("\n").update(aspnetProject).digest("hex");
    }
  }
  await copyFile(workload.ordinary, ordinary);
  await copyFile(resolve(hosts, "runtime.d.ts"), resolve(directory, "runtime.d.ts"));
  await copyFile(resolve(hosts, "tsconfig.json"), resolve(directory, "tsconfig.json"));
  return {
    ordinary, copeland: workload.copeland, copelandHttpClr: workload.copeland, serviceHost, inputSha256,
    companions: { ordinary: companion, copeland: companion },
  };
}

export async function buildAdapter(adapter, runDirectory, input) {
  const output = resolve(runDirectory, adapter.id);
  await mkdir(output);
  const commands = [];
  const build = async (command, options) => {
    const result = await execute(command, options);
    commands.push(result);
    if (!succeeded(result)) {
      throw new Error("Build command failed.");
    }
  };

  try {
    const source = input[adapter.inputDialect ?? adapter.dialect];
    const artifact = await adapter.build(output, build, source, input);
    const files = await Promise.all(artifact.files.map(async (file) => ({
      name: basename(file),
      bytes: (await stat(file)).size,
    })));
    return {
      status: "built",
      launch: artifact.launch,
      buildMs: commands.reduce((sum, command) => sum + command.milliseconds, 0),
      commands,
      files,
      appBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    };
  } catch (error) {
    const last = commands.at(-1);
    let status = "build_error";
    if (error.code === "ENOENT" || last?.error) {
      status = "unavailable";
    } else if (last?.timedOut) {
      status = "build_timeout";
    }
    return { status, commands, diagnostic: error.message };
  }
}

function buildTs7(output, build, ordinary) {
  return buildTs7Entry(output, build, ordinary, "Benchmark.js");
}

async function buildTs7Entry(output, build, source, entry) {
  const resolverPath = resolve(root, "node_modules", "typescript", "lib", "getExePath.js");
  const { default: getExecutable } = await import(pathToFileURL(resolverPath));
  await build([getExecutable(), "-p", resolve(dirname(source), "tsconfig.json"), "--outDir", output, "--pretty", "false"]);
  const js = resolve(output, entry);
  return { launch: [process.execPath, js], files: [js] };
}

async function launchService(output, serviceHost, serverCommand, files) {
  const host = resolve(output, "host.cjs");
  await copyFile(serviceHost, host);
  return { launch: [process.execPath, host, ...serverCommand], files: [host, ...files] };
}

async function launchNodeService(output, serviceHost, js) {
  const server = resolve(output, "server.cjs");
  await copyFile(resolve(dirname(serviceHost), "server.cjs"), server);
  return launchService(output, serviceHost, [process.execPath, server, js], [js, server]);
}

async function buildTs7Service(output, build, source, { serviceHost }) {
  const { files: [js] } = await buildTs7(output, build, source);
  return launchNodeService(output, serviceHost, js);
}

async function buildCopelandService(output, build, source, { serviceHost }) {
  const js = resolve(output, "benchmark.cjs");
  await emitCopelandJs(build, source, js, "Create, Dispatch, Upsert");
  return launchNodeService(output, serviceHost, js);
}

async function buildCopelandHttpClr(output, build, source, { serviceHost }) {
  const directory = dirname(serviceHost);
  const { launch, files } = await publishCopelandClr(
    output, build, source, resolve(directory, "Server.csproj"), resolve(directory, "Server.cs"),
  );
  return launchService(output, serviceHost, [...launch, ""], files);
}

async function emitCopelandJs(build, source, js, exports) {
  await build(copeland("compile", source, "--emit", "javascript", "--javascript-profile", "production", "--out", js));
  // Single-file CLI emission places the exported functions in script scope.
  await appendFile(js, `\nmodule.exports = { ${exports} };\n`);
}

async function buildCopelandJs(output, build, copelandSource, { pipeline, catalogReplay }) {
  const js = resolve(output, "benchmark.cjs");
  const host = resolve(output, "host.cjs");
  const defaultExports = pipeline ? "Parse, Rollup, Rank" : "Run";
  const defaultHost = pipeline ? "pipeline-host.cjs" : "host.cjs";
  const exports = catalogReplay ? "LoadCatalogReplay, RunCatalogReplay" : defaultExports;
  const hostName = catalogReplay ? "catalog-replay.cjs" : defaultHost;
  await emitCopelandJs(build, copelandSource, js, exports);
  await copyFile(resolve(hosts, hostName), host);
  return { launch: [process.execPath, host], files: [js, host] };
}

async function buildCopelandClr(output, build, copelandSource, { pipeline, binary, catalogReplay }) {
  const defaultHost = pipeline ? "Pipeline.cs" : "Program.cs";
  const hostName = catalogReplay ? "CatalogReplay.cs" : defaultHost;
  const publishFlags = binary ? ["-p:DefineConstants=BENCH_BINARY"] : [];
  return publishCopelandClr(output, build, copelandSource,
    resolve(hosts, "Benchmark.csproj"), resolve(hosts, hostName), publishFlags);
}

async function buildCopelandAot(output, build, copelandSource) {
  const project = resolve(output, "Benchmark.csproj");
  const generated = resolve(output, "Benchmark.g.cs");
  const published = resolve(output, "publish");
  const runtime = process.arch === "arm64" ? "linux-arm64" : "linux-x64";
  await copyFile(resolve(hosts, "BenchmarkAot.csproj"), project);
  await copyFile(resolve(hosts, "Program.cs"), resolve(output, "Program.cs"));
  await build(copeland("compile", copelandSource, "--emit", "csharp", "--out", generated));
  await build(["dotnet", "restore", project, "--runtime", runtime, "--nologo"]);
  await build(["dotnet", "publish", project, "--no-restore", "--configuration", "Release", "--runtime", runtime,
    "--output", published, "--nologo"]);
  const binary = resolve(published, "Benchmark");
  return { launch: [binary], files: [binary] };
}

async function publishCopelandClr(output, build, source, projectTemplate, host, publishFlags = []) {
  const project = resolve(output, "Benchmark.csproj");
  const generated = resolve(output, "Benchmark.g.cs");
  const published = resolve(output, "publish");
  await copyFile(projectTemplate, project);
  await copyFile(host, resolve(output, "Program.cs"));
  await build(copeland("compile", source, "--emit", "csharp", "--out", generated));
  await build(["dotnet", "restore", project, "--nologo"]);
  await build(["dotnet", "publish", project, "--no-restore", "--configuration", "Release", "--output", published, "--nologo", ...publishFlags]);
  const files = (await readdir(published))
    .filter((name) => !name.endsWith(".pdb"))
    .map((name) => resolve(published, name));
  return { launch: ["dotnet", resolve(published, "Benchmark.dll")], files };
}

async function buildScriptc(output, build, ordinary) {
  const binary = resolve(output, executable);
  await build([...packageBin(peerRoot, "scriptc", "scriptc"), "build", ordinary, "--backend", "llvm", "-o", binary]);
  return { launch: [binary], files: [binary] };
}

async function buildPerry(output, build, ordinary) {
  const binary = resolve(output, executable);
  const [, launcher] = packageBin(peerRoot, "@perryts/perry", "perry");
  const require = createRequire(launcher);
  const { detectPlatform, readHost, PLATFORM_PACKAGES } = require("./detect.cjs");
  const candidates = detectPlatform(readHost()).candidates;
  const perryExecutable = process.platform === "win32" ? "perry.exe" : "perry";
  const installations = candidates.map((platform) =>
    resolve(peerRoot, "node_modules", PLATFORM_PACKAGES[platform], "bin", perryExecutable));
  const compiler = installations.find((file) => existsSync(file));
  if (!compiler) {
    throw new Error("Perry has no installed compiler for this platform.");
  }
  const source = resolve(dirname(compiler), "..", "lib");
  const libraries = await readdir(source);
  const runtime = resolve(output, "perry-lib");
  await mkdir(runtime);
  for (const file of libraries) {
    if (file.endsWith(".zst")) {
      await pipeline(
        createReadStream(resolve(source, file)),
        createZstdDecompress(),
        createWriteStream(resolve(runtime, file.slice(0, -4))),
      );
    } else {
      await copyFile(resolve(source, file), resolve(runtime, file));
    }
  }
  await build([compiler, "compile", ordinary, "--no-cache", "-o", binary], {
    env: { PERRY_RUNTIME_DIR: runtime },
  });
  return { launch: [binary], files: [binary] };
}

async function buildGea(output, build, ordinary) {
  const probe = await execute([clang, "--version"], { timeout: 10_000 });
  if (!succeeded(probe) || !/\bclang version\b/i.test(probe.stdout)) {
    throw new Error(`GEA requires a Clang C++ compiler; ${clang} reported: ${probe.stdout || probe.stderr || probe.error}`);
  }
  const binary = resolve(output, executable);
  const hostBuilder = resolve(peerRoot, "node_modules", "@geastack", "node-compat", "scripts", "build.mjs");
  await build([
    process.execPath, hostBuilder, ordinary, "--globals",
    "--out", resolve(output, "cpp"), "--exe", binary,
  ], { timeout: 240_000, env: { CXX: clang, GEA_CXX_EXTRA: "-ffp-contract=off" } });
  return { launch: [binary], files: [binary] };
}

export async function newRunDirectory() {
  const directory = resolve(dist, "run-" + randomUUID());
  await mkdir(directory, { recursive: true });
  return directory;
}
