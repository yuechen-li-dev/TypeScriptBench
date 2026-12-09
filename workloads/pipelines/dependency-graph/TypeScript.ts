function Parse(input: number[], rows: number): number[] {
  const graph: number[] = new Array<number>(rows * 5 + 1).fill(0);
  let offset: number = 0;
  let edges: number = 0;
  for (let node: number = 0; node < rows; node = node + 1) {
    if (offset >= input.length) {
      graph[0] = -1;
      return graph;
    }
    const count: number = input[offset];
    offset = offset + 1;
    if (count > 4 || count * 2 > input.length - offset) {
      graph[0] = -1;
      return graph;
    }
    const base: number = 1 + node * 5;
    graph[base] = count;
    for (let edge: number = 0; edge < count; edge = edge + 1) {
      const dependency: number = input[offset] + 256 * input[offset + 1];
      if (dependency >= rows) {
        graph[0] = -1;
        return graph;
      }
      graph[base + edge + 1] = dependency;
      offset = offset + 2;
    }
    edges = edges + count;
  }
  if (offset !== input.length) {
    graph[0] = -1;
    return graph;
  }
  graph[0] = edges;
  return graph;
}

function LinkDependents(graph: number[], heads: number[], children: number[], links: number[]): void {
  let next: number = 1;
  for (let node: number = heads.length - 1; node >= 0; node = node - 1) {
    const base: number = 1 + node * 5;
    for (let edge: number = 0; edge < graph[base]; edge = edge + 1) {
      const dependency: number = graph[base + edge + 1];
      children[next] = node;
      links[next] = heads[dependency];
      heads[dependency] = next;
      next = next + 1;
    }
  }
}

function MarkAffected(seed: number, heads: number[], children: number[], links: number[], affected: number[], queue: number[]): number {
  const rows: number = heads.length;
  if (rows === 0) {
    return 0;
  }
  const pool: number = (rows - rows % 32) / 32 + 1;
  let written: number = 0;
  for (let root: number = 0; root < 12; root = root + 1) {
    const node: number = (seed + root * 17) % pool;
    if (affected[node] === 0) {
      affected[node] = 1;
      queue[written] = node;
      written = written + 1;
    }
  }
  for (let next: number = 0; next < written; next = next + 1) {
    let edge: number = heads[queue[next]];
    while (edge !== 0) {
      const node: number = children[edge];
      if (affected[node] === 0) {
        affected[node] = 1;
        queue[written] = node;
        written = written + 1;
      }
      edge = links[edge];
    }
  }
  return written;
}

function Rollup(graph: number[], seed: number): number[] {
  const rows: number = (graph.length - 1) / 5;
  const order: number[] = new Array<number>(rows + 3).fill(0);
  const edges: number = graph[0];
  if (edges < 0) {
    order[0] = 1;
    return order;
  }
  const heads: number[] = new Array<number>(rows).fill(0);
  const children: number[] = new Array<number>(edges + 1).fill(0);
  const links: number[] = new Array<number>(edges + 1).fill(0);
  LinkDependents(graph, heads, children, links);
  const affected: number[] = new Array<number>(rows).fill(0);
  const queue: number[] = new Array<number>(rows).fill(0);
  const remaining: number[] = new Array<number>(rows).fill(0);
  const changed: number = MarkAffected(seed, heads, children, links, affected, queue);
  order[1] = changed;

  let ready: number = 0;
  for (let node: number = 0; node < rows; node = node + 1) {
    if (affected[node] === 0) {
      continue;
    }
    const base: number = 1 + node * 5;
    let count: number = 0;
    for (let edge: number = 0; edge < graph[base]; edge = edge + 1) {
      count = count + affected[graph[base + edge + 1]];
    }
    remaining[node] = count;
    if (count === 0) {
      queue[ready] = node;
      ready = ready + 1;
    }
  }

  let emitted: number = 0;
  while (emitted < ready) {
    const node: number = queue[emitted];
    order[3 + emitted] = node;
    emitted = emitted + 1;
    let edge: number = heads[node];
    while (edge !== 0) {
      const dependent: number = children[edge];
      remaining[dependent] = remaining[dependent] - 1;
      if (remaining[dependent] === 0) {
        queue[ready] = dependent;
        ready = ready + 1;
      }
      edge = links[edge];
    }
  }
  order[2] = emitted;
  if (emitted !== changed) {
    order[0] = 2;
  }
  return order;
}

function Rank(order: number[]): number {
  let digest: number = 17;
  for (let index: number = 0; index < 3 + order[2]; index = index + 1) {
    digest = (digest * 131 + order[index]) % 1000003;
  }
  return digest;
}
