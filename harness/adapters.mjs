import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream, existsSync } from "node:fs";
import { appendFile, copyFile, mkdir, readdir, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { basename, dirname, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { pathToFileURL } from "node:url";
import { createZstdDecompress } from "node:zlib";
import { copeland, dist, packageBin, root, workload } from "./paths.mjs";
import { execute, succeeded } from "./process.mjs";

const ordinary = resolve(workload, "ordinary", "Telemetry.ts");
const copelandSource = resolve(workload, "copeland", "Telemetry.ts");
const peerRoot = resolve(root, "tools", "peers");
const executable = process.platform === "win32" ? "telemetry.exe" : "telemetry";

export const adapters = [
  { id: "ts7-node", name: "TypeScript 7 → Node", source: ordinary, clock: "Date.now (1 ms)", build: buildTs7 },
  { id: "copeland-node", name: "Copeland TS → JS → Node", source: copelandSource, clock: "performance.now", build: buildCopelandJs },
  { id: "copeland-dotnet", name: "Copeland TS → C# → .NET 10 RyuJIT", source: copelandSource, clock: "Stopwatch", build: buildCopelandClr },
  { id: "scriptc", name: "ScriptC → LLVM", source: ordinary, clock: "Date.now (1 ms)", build: buildScriptc },
  { id: "perry", name: "Perry → LLVM", source: ordinary, clock: "Date.now (1 ms)", build: buildPerry },
  { id: "gea", name: "GEA → C++ → Clang/LLVM", source: ordinary, clock: "Date.now (1 ms)", build: buildGea },
];

export const clang = process.env.CXX || "clang++";

export async function buildAdapter(adapter, runDirectory) {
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
    const artifact = await adapter.build(output, build);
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

async function buildTs7(output, build) {
  const resolverPath = resolve(root, "node_modules", "typescript", "lib", "getExePath.js");
  const { default: getExecutable } = await import(pathToFileURL(resolverPath));
  await build([getExecutable(), "-p", resolve(workload, "ordinary", "tsconfig.json"), "--outDir", output, "--pretty", "false"]);
  const js = resolve(output, "Telemetry.js");
  return { launch: [process.execPath, js], files: [js] };
}

async function buildCopelandJs(output, build) {
  const js = resolve(output, "telemetry.cjs");
  const host = resolve(output, "host.cjs");
  await build(copeland("compile", copelandSource, "--emit", "javascript", "--javascript-profile", "production", "--out", js));
  // Single-file CLI emission places the exported function in script scope.
  await appendFile(js, "\nmodule.exports = { Telemetry };\n");
  await copyFile(resolve(workload, "copeland", "host.cjs"), host);
  return { launch: [process.execPath, host], files: [js, host] };
}

async function buildCopelandClr(output, build) {
  const project = resolve(output, "Telemetry.csproj");
  const generated = resolve(output, "Telemetry.g.cs");
  const published = resolve(output, "publish");
  await copyFile(resolve(workload, "copeland", "Telemetry.csproj"), project);
  await copyFile(resolve(workload, "copeland", "Program.cs"), resolve(output, "Program.cs"));
  await build(copeland("compile", copelandSource, "--emit", "csharp", "--out", generated));
  await build(["dotnet", "restore", project, "--nologo"]);
  await build(["dotnet", "publish", project, "--no-restore", "--configuration", "Release", "--output", published, "--nologo"]);
  const files = (await readdir(published))
    .filter((name) => !name.endsWith(".pdb"))
    .map((name) => resolve(published, name));
  return { launch: ["dotnet", resolve(published, "Telemetry.dll")], files };
}

async function buildScriptc(output, build) {
  const binary = resolve(output, executable);
  await build([...packageBin(peerRoot, "scriptc", "scriptc"), "build", ordinary, "--backend", "llvm", "-o", binary]);
  return { launch: [binary], files: [binary] };
}

async function buildPerry(output, build) {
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

async function buildGea(output, build) {
  const probe = await execute([clang, "--version"], { timeout: 10_000 });
  if (!succeeded(probe) || !/\bclang version\b/i.test(probe.stdout)) {
    throw new Error(`GEA requires a Clang C++ compiler; ${clang} reported: ${probe.stdout || probe.stderr || probe.error}`);
  }
  const binary = resolve(output, executable);
  const hostBuilder = resolve(peerRoot, "node_modules", "@geastack", "node-compat", "scripts", "build.mjs");
  await build([
    process.execPath, hostBuilder, ordinary, "--globals",
    "--out", resolve(output, "cpp"), "--exe", binary,
  ], { timeout: 240_000, env: { CXX: clang } });
  return { launch: [binary], files: [binary] };
}

export async function newRunDirectory() {
  const directory = resolve(dist, "run-" + randomUUID());
  await mkdir(directory, { recursive: true });
  return directory;
}
