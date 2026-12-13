function InvalidGraph(rows: number): number[] {
  const invalid: number[] = new Array<number>(2).fill(0);
  invalid[0] = rows;
  invalid[1] = -1;
  return invalid;
}

function Parse(input: number[], rows: number): number[] {
  const recordOffsets: number[] = new Array<number>(rows).fill(0);
  const counts: number[] = new Array<number>(rows).fill(0);
  let offset: number = 0;
  let edges: number = 0;
  for (let node: number = 0; node < rows; node = node + 1) {
    if (offset >= input.length) {
      return InvalidGraph(rows);
    }
    const count: number = input[offset];
    recordOffsets[node] = offset;
    offset = offset + 1;
    if (count > 4 || count * 2 > input.length - offset) {
      return InvalidGraph(rows);
    }
    for (let edge: number = 0; edge < count; edge = edge + 1) {
      const parent: number = input[offset] + 256 * input[offset + 1];
      if (parent >= rows) {
        return InvalidGraph(rows);
      }
      counts[parent] = counts[parent] + 1;
      offset = offset + 2;
    }
    edges = edges + count;
  }
  if (offset !== input.length) {
    return InvalidGraph(rows);
  }

  // Header, one offset per parent and a final sentinel, then contiguous dependents.
  const firstEdge: number = rows + 2;
  const graph: number[] = new Array<number>(firstEdge + edges).fill(0);
  graph[0] = rows;
  let end: number = firstEdge;
  for (let parent: number = 0; parent < rows; parent = parent + 1) {
    end = end + counts[parent];
    graph[1 + parent] = end;
  }
  graph[1 + rows] = end;

  // Fill the parent segments backward so each one contains ascending dependent IDs.
  for (let node: number = rows - 1; node >= 0; node = node - 1) {
    let position: number = recordOffsets[node];
    const limit: number = position + 1 + input[position] * 2;
    position = position + 1;
    while (position < limit) {
      const parent: number = input[position] + 256 * input[position + 1];
      const stop: number = graph[1 + parent] - 1;
      graph[1 + parent] = stop;
      graph[stop] = node;
      position = position + 2;
    }
  }
  return graph;
}

function CountAffectedParents(seed: number, graph: number[], remaining: number[], order: number[]): number {
  const rows: number = remaining.length;
  if (rows === 0) {
    return 0;
  }
  const pool: number = (rows - rows % 32) / 32 + 1;
  let changed: number = 0;
  for (let root: number = 0; root < 12; root = root + 1) {
    const node: number = (seed + root * 17) % pool;
    if (remaining[node] === 0) {
      remaining[node] = 1;
      order[3 + changed] = node;
      changed = changed + 1;
    }
  }

  // Zero denotes an undiscovered package. An affected package stores one plus its affected indegree.
  for (let next: number = 0; next < changed; next = next + 1) {
    const parent: number = order[3 + next];
    const limit: number = graph[parent + 2];
    for (let edge: number = graph[parent + 1]; edge < limit; edge = edge + 1) {
      const node: number = graph[edge];
      const count: number = remaining[node];
      if (count === 0) {
        order[3 + changed] = node;
        changed = changed + 1;
        remaining[node] = 2;
      } else {
        remaining[node] = count + 1;
      }
    }
  }
  return changed;
}

function Rollup(graph: number[], seed: number): number[] {
  const rows: number = graph[0];
  const order: number[] = new Array<number>(rows + 3).fill(0);
  if (graph[1] < 0) {
    order[0] = 1;
    return order;
  }

  const remaining: number[] = new Array<number>(rows).fill(0);
  const changed: number = CountAffectedParents(seed, graph, remaining, order);
  order[1] = changed;

  // The discovery queue is no longer needed. The output also serves as the FIFO ready queue.
  let ready: number = 0;
  for (let node: number = 0; node < rows; node = node + 1) {
    if (remaining[node] === 1) {
      order[3 + ready] = node;
      ready = ready + 1;
    }
  }

  let emitted: number = 0;
  while (emitted < ready) {
    const parent: number = order[3 + emitted];
    emitted = emitted + 1;
    const limit: number = graph[parent + 2];
    for (let edge: number = graph[parent + 1]; edge < limit; edge = edge + 1) {
      const node: number = graph[edge];
      const count: number = remaining[node] - 1;
      remaining[node] = count;
      if (count === 1) {
        order[3 + ready] = node;
        ready = ready + 1;
      }
    }
  }
  order[2] = emitted;
  if (emitted !== changed) {
    order[0] = 2;
    for (let index: number = emitted; index < changed; index = index + 1) {
      order[3 + index] = 0;
    }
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
