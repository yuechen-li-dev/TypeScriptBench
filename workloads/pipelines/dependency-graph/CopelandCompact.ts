export type CopelandProfile = "Copeland";

function InvalidGraph(rows: int): MutableArray<int> {
  const invalid: MutableArray<int> = MutableArray<int>(2);
  invalid[0] = rows;
  invalid[1] = -1;
  return invalid;
}

export function Parse(input: int[], rows: int): MutableArray<int> {
  const recordOffsets: MutableArray<int> = MutableArray<int>(rows);
  const counts: MutableArray<int> = MutableArray<int>(rows);
  let offset: int = 0;
  let edges: int = 0;
  for (let node: int = 0; node < rows; node = node + 1) {
    if (offset >= input.length) {
      return InvalidGraph(rows);
    }
    const count: int = input[offset];
    recordOffsets[node] = offset;
    offset = offset + 1;
    if (count > 4 || count * 2 > input.length - offset) {
      return InvalidGraph(rows);
    }
    for (let edge: int = 0; edge < count; edge = edge + 1) {
      const parent: int = input[offset] + 256 * input[offset + 1];
      if (parent >= rows) {
        return InvalidGraph(rows);
      }
      counts[parent] = counts[parent] + 1;
      offset = offset + 2;
    }
    edges = edges + count;
  }
  if (offset != input.length) {
    return InvalidGraph(rows);
  }

  // Header, one offset per parent and a final sentinel, then contiguous dependents.
  const firstEdge: int = rows + 2;
  const graph: MutableArray<int> = MutableArray<int>(firstEdge + edges);
  graph[0] = rows;
  let end: int = firstEdge;
  for (let parent: int = 0; parent < rows; parent = parent + 1) {
    end = end + counts[parent];
    graph[1 + parent] = end;
  }
  graph[1 + rows] = end;

  // Fill the parent segments backward so each one contains ascending dependent IDs.
  for (let node: int = rows - 1; node >= 0; node = node - 1) {
    let position: int = recordOffsets[node];
    const limit: int = position + 1 + input[position] * 2;
    position = position + 1;
    while (position < limit) {
      const parent: int = input[position] + 256 * input[position + 1];
      const stop: int = graph[1 + parent] - 1;
      graph[1 + parent] = stop;
      graph[stop] = node;
      position = position + 2;
    }
  }
  return graph;
}

function CountAffectedParents(seed: int, graph: MutableArray<int>, remaining: MutableArray<int>, order: MutableArray<int>): int {
  const rows: int = remaining.length;
  if (rows == 0) {
    return 0;
  }
  const pool: int = (rows - rows % 32) / 32 + 1;
  let changed: int = 0;
  for (let root: int = 0; root < 12; root = root + 1) {
    const node: int = (seed + root * 17) % pool;
    if (remaining[node] == 0) {
      remaining[node] = 1;
      order[3 + changed] = node;
      changed = changed + 1;
    }
  }

  // Zero denotes an undiscovered package. An affected package stores one plus its affected indegree.
  for (let next: int = 0; next < changed; next = next + 1) {
    const parent: int = order[3 + next];
    const limit: int = graph[parent + 2];
    for (let edge: int = graph[parent + 1]; edge < limit; edge = edge + 1) {
      const node: int = graph[edge];
      const count: int = remaining[node];
      if (count == 0) {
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

export function Rollup(graph: MutableArray<int>, seed: int): MutableArray<int> {
  const rows: int = graph[0];
  const order: MutableArray<int> = MutableArray<int>(rows + 3);
  if (graph[1] < 0) {
    order[0] = 1;
    return order;
  }

  const remaining: MutableArray<int> = MutableArray<int>(rows);
  const changed: int = CountAffectedParents(seed, graph, remaining, order);
  order[1] = changed;

  // The discovery queue is no longer needed. The output also serves as the FIFO ready queue.
  let ready: int = 0;
  for (let node: int = 0; node < rows; node = node + 1) {
    if (remaining[node] == 1) {
      order[3 + ready] = node;
      ready = ready + 1;
    }
  }

  let emitted: int = 0;
  while (emitted < ready) {
    const parent: int = order[3 + emitted];
    emitted = emitted + 1;
    const limit: int = graph[parent + 2];
    for (let edge: int = graph[parent + 1]; edge < limit; edge = edge + 1) {
      const node: int = graph[edge];
      const count: int = remaining[node] - 1;
      remaining[node] = count;
      if (count == 1) {
        order[3 + ready] = node;
        ready = ready + 1;
      }
    }
  }
  order[2] = emitted;
  if (emitted != changed) {
    order[0] = 2;
    for (let index: int = emitted; index < changed; index = index + 1) {
      order[3 + index] = 0;
    }
  }
  return order;
}
