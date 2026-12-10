const { spawn } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { Agent, request } = require("node:http");
const { createInterface } = require("node:readline");

function ready(server) {
  const lines = createInterface({ input: server.stdout });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Catalog server did not announce its port")), 10_000);
    server.once("error", reject);
    server.once("close", (code, signal) => {
      clearTimeout(timer);
      reject(new Error(`Catalog server stopped (exit ${code}, signal ${signal})`));
    });
    lines.on("line", line => {
      const match = /^PORT (\d+)$/.exec(line);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
  });
}

function post(port, agent, command) {
  const input = JSON.stringify(command);
  return new Promise((resolve, reject) => {
    const outgoing = request({
      host: "127.0.0.1",
      port,
      agent,
      method: "POST",
      path: "/catalog",
      headers: { "content-type": "application/json", "content-length": Buffer.byteLength(input) },
    }, incoming => {
      incoming.on("error", reject);
      incoming.setEncoding("utf8");
      let body = "";
      incoming.on("data", chunk => { body += chunk; });
      incoming.on("end", () => {
        if (incoming.statusCode !== 200) {
          reject(new Error(`HTTP ${incoming.statusCode}: ${body}`));
          return;
        }
        const handlerMs = Number(incoming.headers["x-bench-handler-ms"]);
        if (!Number.isFinite(handlerMs) || handlerMs < 0) {
          reject(new Error("Invalid server timing header"));
          return;
        }
        resolve({ body, handlerMs });
      });
    });
    outgoing.on("error", reject);
    outgoing.setTimeout(5_000, () => outgoing.destroy(new Error("Catalog request timed out")));
    outgoing.end(input);
  });
}

function digestReplies(replies, seed) {
  let digest = (17 * 131 + seed) % 1_000_003;
  for (const body of replies) {
    const reply = JSON.parse(body);
    if (!Array.isArray(reply) || !reply.every(Number.isInteger)) {
      throw new Error("Invalid catalog reply");
    }
    digest = (digest * 131 + reply.length) % 1_000_003;
    for (const value of reply) digest = (digest * 131 + value) % 1_000_003;
  }
  return digest;
}

async function main() {
  const [runtime, entry, kernel, size, seed, rounds, fixture] = process.argv.slice(2);
  const { requests } = JSON.parse(readFileSync(fixture, "utf8"));
  if (requests.length < Number(size)) throw new Error("Incomplete trace");

  const args = kernel ? [entry, fixture, kernel] : [entry, fixture];
  const server = spawn(runtime, args, { stdio: ["ignore", "pipe", "inherit"], windowsHide: true });
  const closed = new Promise(resolve => server.once("close", resolve));
  const agent = new Agent({ keepAlive: true, maxSockets: 1 });
  try {
    const port = await ready(server);
    for (let round = 0; round < Number(rounds); round += 1) {
      let handlerMs = 0;
      const replies = [];
      const latency = [];
      const start = performance.now();
      for (const command of requests) {
        const sent = performance.now();
        const reply = await post(port, agent, command);
        latency.push(performance.now() - sent);
        handlerMs += reply.handlerMs;
        replies.push(reply.body);
      }
      const replayEnd = performance.now();
      const digest = digestReplies(replies, Number(seed) + round);
      const end = performance.now();
      latency.sort((a, b) => a - b);
      const quantile = fraction => latency[Math.ceil(fraction * latency.length) - 1];
      const fields = [
        end - start, handlerMs, replayEnd - start - handlerMs, end - replayEnd,
        latency.length, quantile(0.5), quantile(0.95), quantile(0.99),
      ];
      process.stdout.write(`RESULT ${digest} ${fields.join(" ")}\n`);
    }
  } finally {
    agent.destroy();
    server.kill();
    await closed;
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
