const { readFileSync } = require("node:fs");
const { createServer } = require("node:http");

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

const [fixture, modulePath] = process.argv.slice(2);
const { Create, Dispatch, Upsert } = require(modulePath);
const { slots, groups, initial } = JSON.parse(readFileSync(fixture, "utf8"));
const catalog = Create(slots, groups);
for (const item of initial) Upsert(catalog, ...item);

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
    response.writeHead(200, {
      "content-type": "application/json",
      "x-bench-handler-ms": String(performance.now() - start),
    }).end(body);
  } catch (error) {
    response.writeHead(error instanceof SyntaxError ? 400 : 500).end(error.message);
  }
});

server.listen(0, "127.0.0.1", () => {
  console.log(`PORT ${server.address().port}`);
});
