// Independent reference implementations for suite 06. Each one follows the workload's specification
// (the shared pseudo-random sequence and arithmetic rules) without the constructs being measured:
// no class dispatch, no regular expressions, no Map or Set, no composed closures.

const modulus = 1000003;

function generator(seed) {
  let state = seed % 65521;
  return () => {
    state = (state * 25173 + 13849) % 65521;
    return state;
  };
}

function hashText(digest, text) {
  let value = digest;
  for (let index = 0; index < text.length; index += 1) {
    value = (value * 131 + text.charCodeAt(index)) % modulus;
  }
  return value;
}

// Trees are tagged arrays evaluated by one switch.
const LITERAL = 0, VARIABLE = 1, ADD = 2, SUBTRACT = 3, MULTIPLY = 4, LESS = 5, WHEN = 6, LET = 7;

function buildTree(next, depth) {
  if (depth === 0) {
    if (next() % 2 === 0) {
      return [LITERAL, next() % 1000];
    }
    return [VARIABLE, next() % 4];
  }
  const kind = next() % 6;
  if (kind === 5) {
    const slot = next() % 4;
    const value = buildTree(next, depth - 1);
    const body = buildTree(next, depth - 1);
    return [LET, slot, value, body];
  }
  const left = buildTree(next, depth - 1);
  const right = buildTree(next, depth - 1);
  return [[ADD, SUBTRACT, MULTIPLY, LESS, WHEN][kind], left, right];
}

function evaluateTree(node, env) {
  const m = 65521;
  switch (node[0]) {
    case LITERAL: return node[1];
    case VARIABLE: return env[node[1]];
    case ADD: return (evaluateTree(node[1], env) + evaluateTree(node[2], env)) % m;
    case SUBTRACT: return (evaluateTree(node[1], env) - evaluateTree(node[2], env) + m) % m;
    case MULTIPLY: return (evaluateTree(node[1], env) * evaluateTree(node[2], env) + 1) % m;
    case LESS: {
      const left = evaluateTree(node[1], env);
      const right = evaluateTree(node[2], env);
      return left < right ? left + 1 : right + 2;
    }
    case WHEN: {
      const test = evaluateTree(node[1], env);
      return test % 2 === 1 ? evaluateTree(node[2], env) : test + 7;
    }
    case LET: {
      env[node[1]] = evaluateTree(node[2], env);
      return evaluateTree(node[3], env);
    }
    default: throw new Error("unknown node");
  }
}

export function astInterpreter(size, seed) {
  const tree = buildTree(generator(seed), 7);
  const env = [0, 0, 0, 0];
  let digest = 0;
  for (let step = 0; step < size; step += 1) {
    env[0] = step % 65521;
    digest = (digest * 31 + evaluateTree(tree, env)) % modulus;
  }
  return digest;
}

// A complete tree of depth d has 2^(d+1) - 1 nodes, so no tree is built.
export function binaryTrees(size, seed) {
  const nodes = (depth) => 2 ** (depth + 1) - 1;
  let digest = seed % modulus;
  for (let depth = 4; depth <= size; depth += 2) {
    const iterations = 2 ** (size - depth + 4);
    const total = BigInt(iterations) * BigInt(nodes(depth));
    digest = Number((BigInt(digest) * 31n + total) % BigInt(modulus));
  }
  return (digest * 31 + nodes(size)) % modulus;
}

const vocabulary = [
  "alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel",
  "india", "juliet", "kilo", "lima", "mike", "november", "oscar", "papa",
  "quebec", "romeo", "sierra", "tango", "uniform", "victor", "whiskey", "xray",
  "yankee", "zulu", "anchor", "harbor", "signal", "beacon", "compass", "lantern",
  "meadow", "river", "summit", "valley", "canyon", "glacier", "forest", "island",
  "orbit", "comet", "nebula", "quasar", "pulsar", "galaxy", "photon", "plasma",
  "copper", "silver", "cobalt", "nickel", "carbon", "argon", "helium", "neon",
  "maple", "cedar", "willow", "birch", "aspen", "spruce", "alder", "rowan",
];

// Every generated word is lowercase a-z and every separator is non-letters, so the tokens are
// exactly the generated word indices; counting uses arrays indexed by word.
export function wordFrequency(size, seed) {
  const next = generator(seed);
  const words = [];
  for (let index = 0; index < size; index += 1) {
    words.push(next() % vocabulary.length);
    next(); // capitalization choice: lowercasing undoes it
    next(); // separator choice
  }
  const counts = new Array(vocabulary.length).fill(0);
  for (const word of words) {
    counts[word] += 1;
  }
  const seen = new Uint8Array(vocabulary.length * vocabulary.length);
  let distinctBigrams = 0;
  for (let index = 0; index + 1 < words.length; index += 1) {
    const key = words[index] * vocabulary.length + words[index + 1];
    if (seen[key] === 0) {
      seen[key] = 1;
      distinctBigrams += 1;
    }
  }
  const ranked = [];
  for (let word = 0; word < vocabulary.length; word += 1) {
    if (counts[word] > 0) {
      ranked.push(word);
    }
  }
  ranked.sort((left, right) => {
    if (counts[left] !== counts[right]) {
      return counts[right] - counts[left];
    }
    return vocabulary[left] < vocabulary[right] ? -1 : 1;
  });
  let top = "";
  for (let rank = 0; rank < Math.min(10, ranked.length); rank += 1) {
    if (rank > 0) {
      top += ",";
    }
    top += vocabulary[ranked[rank]] + ":" + counts[ranked[rank]];
  }
  return hashText((words.length * 31 + distinctBigrams) % modulus, top);
}

const statuses = ["paid", "paid", "paid", "refunded", "open"];
const tagNames = ["gift", "express", "bulk", "fragile", "repeat"];

// Builds the same records, measures their JSON text, and totals paid orders with plain loops.
export function jsonOrders(size, seed) {
  const next = generator(seed);
  const orders = [];
  for (let id = 0; id < size; id += 1) {
    const customer = "c" + (next() % 97);
    const status = statuses[next() % statuses.length];
    const itemCount = 1 + next() % 4;
    const items = [];
    for (let item = 0; item < itemCount; item += 1) {
      const sku = "sku-" + (next() % 500);
      const quantity = 1 + next() % 5;
      const cents = 100 + next() % 9900;
      items.push({ sku, quantity, cents });
    }
    const tags = [];
    for (let index = 0; index < tagNames.length; index += 1) {
      if ((next() + index) % 3 === 0) {
        tags.push(tagNames[index]);
      }
    }
    orders.push({ id, customer, status, items, tags });
  }
  const text = JSON.stringify(orders);

  const totals = Object.create(null);
  const customers = [];
  let paid = 0;
  for (const order of orders) {
    if (order.status !== "paid") {
      continue;
    }
    paid += 1;
    let cents = 0;
    for (const item of order.items) {
      cents += item.quantity * item.cents;
    }
    if (!(order.customer in totals)) {
      totals[order.customer] = 0;
      customers.push(order.customer);
    }
    totals[order.customer] += cents;
  }
  customers.sort((left, right) => {
    if (totals[left] !== totals[right]) {
      return totals[right] - totals[left];
    }
    return left < right ? -1 : 1;
  });
  const report = customers.slice(0, 8).map(customer => ({ customer, cents: totals[customer] }));
  const output = JSON.stringify({ orders: orders.length, paid, report });
  return hashText(text.length % modulus, output);
}

export function higherOrder(size, seed) {
  const next = generator(seed);
  const factor = seed % 7 + 2;
  const transformed = [];
  for (let index = 0; index < size; index += 1) {
    let value = next() % 10007;
    value = (value * 3) % 10007;
    value = (value + 17) % 10007;
    value = (value * factor) % 10007;
    value = (value + 5) % 10007;
    if (value % 3 === 0) {
      continue;
    }
    transformed.push(value);
    if (value % 5 === 0) {
      transformed.push(value >> 1);
    }
  }
  transformed.sort((left, right) => right - left);
  let sum = 0;
  let large = 0;
  let weighted = 0;
  for (let index = 0; index < transformed.length; index += 1) {
    const value = transformed[index];
    sum = (sum + value) % modulus;
    if (value > 5000) {
      large += 1;
    }
    weighted = (weighted + value * (index % 13 + 1)) % modulus;
  }
  return (sum * 31 + weighted * 7 + large) % modulus;
}
