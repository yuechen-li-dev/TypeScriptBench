interface Catalog {
  head: number[];
  next: number[];
  previous: number[];
  category: number[];
  quantity: number[];
  price: number[];
}

export function Create(slots: number, groups: number): Catalog {
  return {
    head: new Array<number>(groups).fill(-1),
    next: new Array<number>(slots).fill(-1),
    previous: new Array<number>(slots).fill(-1),
    category: new Array<number>(slots).fill(-1),
    quantity: new Array<number>(slots).fill(0),
    price: new Array<number>(slots).fill(0),
  };
}

function Unlink(catalog: Catalog, id: number, group: number): void {
  const previous: number = catalog.previous[id];
  const next: number = catalog.next[id];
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

function Link(catalog: Catalog, id: number, group: number): void {
  let previous: number = -1;
  let next: number = catalog.head[group];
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

export function Upsert(catalog: Catalog, id: number, group: number, quantity: number, price: number): void {
  const current: number = catalog.category[id];
  if (current !== group) {
    if (current >= 0) {
      Unlink(catalog, id, current);
    }
    Link(catalog, id, group);
  }
  catalog.quantity[id] = quantity;
  catalog.price[id] = price;
}

export function Dispatch(catalog: Catalog, operation: number, a: number, b: number, c: number, d: number): number[] {
  const reply: number[] = [];
  if (operation === 0) {
    Upsert(catalog, a, b, c, d);
    reply.push(1);
  } else if (operation === 1) {
    const group: number = catalog.category[a];
    if (group >= 0) {
      Unlink(catalog, a, group);
      reply.push(1);
    } else {
      reply.push(0);
    }
  } else if (operation === 2) {
    const group: number = catalog.category[a];
    if (group >= 0) {
      reply.push(group);
      reply.push(catalog.quantity[a]);
      reply.push(catalog.price[a]);
    }
  } else {
    let id: number = catalog.head[a];
    let count: number = 0;
    while (id >= 0 && count < d) {
      if (id >= b && catalog.quantity[id] >= c) {
        reply.push(id);
        reply.push(catalog.quantity[id]);
        reply.push(catalog.price[id]);
        count = count + 1;
      }
      id = catalog.next[id];
    }
  }
  return reply;
}
