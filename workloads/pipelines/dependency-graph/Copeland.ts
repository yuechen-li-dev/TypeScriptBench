export type CopelandProfile = "Copeland";

export function Parse(input: int[], rows: int): MutableArray<int> {
  const graph: MutableArray<int> = MutableArray<int>(rows * 5 + 1);
  let offset: int = 0;
  let edges: int = 0;
  for (let node: int = 0; node < rows; node = node + 1) {
    if (offset >= input.length) {
      graph[0] = -1;
      return graph;
    }
    const count: int = input[offset];
    offset = offset + 1;
    if (count > 4 || count * 2 > input.length - offset) {
      graph[0] = -1;
      return graph;
    }
    const base: int = 1 + node * 5;
    graph[base] = count;
    for (let edge: int = 0; edge < count; edge = edge + 1) {
      const dependency: int = input[offset] + 256 * input[offset + 1];
      if (dependency >= rows) {
        graph[0] = -1;
        return graph;
      }
      graph[base + edge + 1] = dependency;
      offset = offset + 2;
    }
    edges = edges + count;
  }
  if (offset != input.length) {
    graph[0] = -1;
    return graph;
  }
  graph[0] = edges;
  return graph;
}

function LinkDependents(graph: MutableArray<int>, heads: MutableArray<int>, children: MutableArray<int>, links: MutableArray<int>): void {
  let next: int = 1;
  for (let node: int = heads.length - 1; node >= 0; node = node - 1) {
    const base: int = 1 + node * 5;
    for (let edge: int = 0; edge < graph[base]; edge = edge + 1) {
      const dependency: int = graph[base + edge + 1];
      children[next] = node;
      links[next] = heads[dependency];
      heads[dependency] = next;
      next = next + 1;
    }
  }
}

function MarkAffected(seed: int, heads: MutableArray<int>, children: MutableArray<int>, links: MutableArray<int>, affected: MutableArray<int>, queue: MutableArray<int>): int {
  const rows: int = heads.length;
  if (rows == 0) {
    return 0;
  }
  const pool: int = (rows - rows % 32) / 32 + 1;
  let written: int = 0;
  for (let root: int = 0; root < 12; root = root + 1) {
    const node: int = (seed + root * 17) % pool;
    if (affected[node] == 0) {
      affected[node] = 1;
      queue[written] = node;
      written = written + 1;
    }
  }
  for (let next: int = 0; next < written; next = next + 1) {
    let edge: int = heads[queue[next]];
    while (edge != 0) {
      const node: int = children[edge];
      if (affected[node] == 0) {
        affected[node] = 1;
        queue[written] = node;
        written = written + 1;
      }
      edge = links[edge];
    }
  }
  return written;
}

export function Rollup(graph: MutableArray<int>, seed: int): MutableArray<int> {
  const rows: int = (graph.length - 1) / 5;
  const order: MutableArray<int> = MutableArray<int>(rows + 3);
  const edges: int = graph[0];
  if (edges < 0) {
    order[0] = 1;
    return order;
  }
  const heads: MutableArray<int> = MutableArray<int>(rows);
  const children: MutableArray<int> = MutableArray<int>(edges + 1);
  const links: MutableArray<int> = MutableArray<int>(edges + 1);
  LinkDependents(graph, heads, children, links);
  const affected: MutableArray<int> = MutableArray<int>(rows);
  const queue: MutableArray<int> = MutableArray<int>(rows);
  const remaining: MutableArray<int> = MutableArray<int>(rows);
  const changed: int = MarkAffected(seed, heads, children, links, affected, queue);
  order[1] = changed;

  let ready: int = 0;
  for (let node: int = 0; node < rows; node = node + 1) {
    if (affected[node] == 0) {
      continue;
    }
    const base: int = 1 + node * 5;
    let count: int = 0;
    for (let edge: int = 0; edge < graph[base]; edge = edge + 1) {
      count = count + affected[graph[base + edge + 1]];
    }
    remaining[node] = count;
    if (count == 0) {
      queue[ready] = node;
      ready = ready + 1;
    }
  }

  let emitted: int = 0;
  while (emitted < ready) {
    const node: int = queue[emitted];
    order[3 + emitted] = node;
    emitted = emitted + 1;
    let edge: int = heads[node];
    while (edge != 0) {
      const dependent: int = children[edge];
      remaining[dependent] = remaining[dependent] - 1;
      if (remaining[dependent] == 0) {
        queue[ready] = dependent;
        ready = ready + 1;
      }
      edge = links[edge];
    }
  }
  order[2] = emitted;
  if (emitted != changed) {
    order[0] = 2;
  }
  return order;
}

export function Rank(order: MutableArray<int>): int {
  let digest: int = 17;
  for (let index: int = 0; index < 3 + order[2]; index = index + 1) {
    digest = (digest * 131 + order[index]) % 1000003;
  }
  return digest;
}
