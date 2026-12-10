const { readFileSync } = require("node:fs");
const { Agent, createServer, request } = require("node:http");
const { once } = require("node:events");

function isBetween(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function valid(command, slots, groups) {
  if (!Array.isArray(command) || command.length !== 5 || !command.every(Number.isInteger)) return false;
  const [op, a, b, c, d] = command;
  if (op === 3) {
    return isBetween(a, 0, groups - 1) && isBetween(b, 0, slots - 1)
      && isBetween(c, 0, 31) && isBetween(d, 1, 12);
  }
  if (!isBetween(a, 0, slots - 1)) return false;
  if (op === 0) {
    return isBetween(b, 0, groups - 1) && isBetween(c, 0, 31) && isBetween(d, 1, 1000);
  }
  return op === 1 || op === 2;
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
        if (incoming.statusCode === 200) resolve(body);
        else reject(new Error(`HTTP ${incoming.statusCode}: ${body}`));
      });
    });
    outgoing.on("error", reject);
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
  const [modulePath, size, seed, rounds, fixture] = process.argv.slice(2);
  const { Create, Dispatch, Upsert } = require(modulePath);
  const { slots, groups, initial, requests } = JSON.parse(readFileSync(fixture, "utf8"));
  if (requests.length < Number(size)) throw new Error("Incomplete trace");
  const catalog = Create(slots, groups);
  for (const item of initial) Upsert(catalog, ...item);

  let handlerMs = 0;
  const server = createServer(async (incoming, response) => {
    if (incoming.method !== "POST" || incoming.url !== "/catalog") {
      response.writeHead(404).end();
      return;
    }
    try {
      const chunks = [];
      for await (const chunk of incoming) chunks.push(chunk);
      const start = performance.now();
      const command = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!valid(command, slots, groups)) {
        response.writeHead(400).end();
        return;
      }
      const body = JSON.stringify(Dispatch(catalog, ...command));
      handlerMs += performance.now() - start;
      response.writeHead(200, { "content-type": "application/json" }).end(body);
    } catch (error) {
      response.writeHead(error instanceof SyntaxError ? 400 : 500).end(error.message);
    }
  });
  const agent = new Agent({ keepAlive: true, maxSockets: 1 });
  try {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address();
    for (let round = 0; round < Number(rounds); round += 1) {
      handlerMs = 0;
      const replies = [];
      const latency = [];
      const start = performance.now();
      for (const command of requests) {
        const sent = performance.now();
        replies.push(await post(port, agent, command));
        latency.push(performance.now() - sent);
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
    server.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
