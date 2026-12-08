import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("..", import.meta.url));
export const dist = resolve(root, "dist");
export const workload = resolve(root, "workloads", "telemetry");
export const toolchains = JSON.parse(readFileSync(resolve(root, "toolchains.json"), "utf8"));

export function copeland(...args) {
  const dll = process.env.COPELAND_CLI_DLL;
  if (!dll) {
    throw new Error("Set COPELAND_CLI_DLL to the pinned Copeland.Cli.dll.");
  }
  return ["dotnet", resolve(root, dll), ...args];
}

export function packageBin(directory, name, bin) {
  const manifest = resolve(directory, "node_modules", name, "package.json");
  const metadata = JSON.parse(readFileSync(manifest, "utf8"));
  const entry = resolve(dirname(manifest), metadata.bin[bin]);
  const bytes = readFileSync(entry);
  if (bytes.subarray(0, 2).toString() === "#!" || entry.endsWith(".js")) {
    const firstLine = bytes.subarray(0, bytes.indexOf(10)).toString();
    if (entry.endsWith(".js") || firstLine.includes("node")) {
      return [process.execPath, entry];
    }
  }
  return [entry];
}
