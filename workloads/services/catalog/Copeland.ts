export type CopelandProfile = "Copeland";

record Catalog {
  head: MutableArray<int>;
  next: MutableArray<int>;
  previous: MutableArray<int>;
  category: MutableArray<int>;
  quantity: MutableArray<int>;
  price: MutableArray<int>;
}

export function Create(slots: int, groups: int): Catalog {
  return {
    head: MutableArray<int>(groups, -1),
    next: MutableArray<int>(slots, -1),
    previous: MutableArray<int>(slots, -1),
    category: MutableArray<int>(slots, -1),
    quantity: MutableArray<int>(slots, 0),
    price: MutableArray<int>(slots, 0),
  };
}

function Unlink(catalog: Catalog, id: int, group: int): void {
  const previous: int = catalog.previous[id];
  const next: int = catalog.next[id];
  if (previous < 0) {
    catalog.head[group] = next;
  } else {
    catalog.next[previous] = next;
  }
  if (next >= 0) {
    catalog.previous[next] = previous;
  }
  catalog.category[id] = -1;
}

function Link(catalog: Catalog, id: int, group: int): void {
  let previous: int = -1;
  let next: int = catalog.head[group];
  while (next >= 0 && next < id) {
    previous = next;
    next = catalog.next[next];
  }
  if (previous < 0) {
    catalog.head[group] = id;
  } else {
    catalog.next[previous] = id;
  }
  if (next >= 0) {
    catalog.previous[next] = id;
  }
  catalog.previous[id] = previous;
  catalog.next[id] = next;
  catalog.category[id] = group;
}

export function Upsert(catalog: Catalog, id: int, group: int, quantity: int, price: int): void {
  const current: int = catalog.category[id];
  if (current != group) {
    if (current >= 0) {
      Unlink(catalog, id, current);
    }
    Link(catalog, id, group);
  }
  catalog.quantity[id] = quantity;
  catalog.price[id] = price;
}

export function Dispatch(catalog: Catalog, operation: int, a: int, b: int, c: int, d: int): MutableList<int> {
  const reply: MutableList<int> = MutableList<int>();
  if (operation == 0) {
    Upsert(catalog, a, b, c, d);
    reply.append(1);
  } else if (operation == 1) {
    const group: int = catalog.category[a];
    if (group >= 0) {
      Unlink(catalog, a, group);
      reply.append(1);
    } else {
      reply.append(0);
    }
  } else if (operation == 2) {
    const group: int = catalog.category[a];
    if (group >= 0) {
      reply.append(group);
      reply.append(catalog.quantity[a]);
      reply.append(catalog.price[a]);
    }
  } else {
    let id: int = catalog.head[a];
    let count: int = 0;
    while (id >= 0 && count < d) {
      if (id >= b && catalog.quantity[id] >= c) {
        reply.append(id);
        reply.append(catalog.quantity[id]);
        reply.append(catalog.price[id]);
        count = count + 1;
      }
      id = catalog.next[id];
    }
  }
  return reply;
}
