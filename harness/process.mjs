import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";
import { root } from "./paths.mjs";

export async function execute(command, { cwd = root, env = {}, timeout = 120_000 } = {}) {
  return new Promise((resolve) => {
    const started = performance.now();
    const child = spawn(command[0], command.slice(1), {
      cwd,
      env: { ...process.env, ...env },
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let stdout = "";
    let stderr = "";
    let firstResultMs = null;
    let timedOut = false;
    let error = null;

    const timer = setTimeout(() => {
      timedOut = true;
      if (process.platform !== "win32" && child.pid !== undefined) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch (killError) {
          if (killError.code !== "ESRCH") {
            error = killError.message;
            child.kill("SIGKILL");
          }
        }
      } else {
        child.kill("SIGKILL");
      }
    }, timeout);

    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
      if (firstResultMs === null && /^RESULT .*\r?\n/m.test(stdout)) {
        firstResultMs = performance.now() - started;
      }
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (cause) => {
      error = cause.message;
    });
    child.on("close", (exitCode, signal) => {
      clearTimeout(timer);
      resolve({
        command,
        cwd,
        env,
        exitCode,
        signal,
        error,
        timedOut,
        stdout,
        stderr,
        milliseconds: performance.now() - started,
        firstResultMs,
      });
    });
  });
}

export function succeeded(result) {
  return result.exitCode === 0 && result.error === null && !result.timedOut;
}
