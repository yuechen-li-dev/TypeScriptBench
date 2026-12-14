// Copeland JSON orders: the same orders encoded with jsonEncode, decoded back into typed records
// with jsonDecode, totalled per customer in a MutableMap, ranked with stable SortedBy and Top, and
// the report encoded again. Record field order matches the TypeScript object literals, so the
// encoded text is byte-identical to JSON.stringify and the digest matches the oracle.

record LineItem { sku: string; quantity: int; cents: int; }
record Order { id: int; customer: string; status: string; items: LineItem[]; tags: string[]; }
record CustomerTotal { customer: string; cents: int; }
record Summary { orders: int; paid: int; report: CustomerTotal[]; }

function statuses(): string[] {
  return ["paid", "paid", "paid", "refunded", "open"];
}

function tagNames(): string[] {
  return ["gift", "express", "bulk", "fragile", "repeat"];
}

function next(state: MutableArray<int>): int {
  state[0] = (state[0] * 25173 + 13849) % 65521;
  return state[0];
}

function makeOrders(size: int, seed: int): Order[] {
  const statusNames: string[] = statuses();
  const tagOptions: string[] = tagNames();
  const state: MutableArray<int> = MutableArray<int>(1);
  state[0] = seed % 65521;
  const orders: MutableList<Order> = MutableList<Order>();
  for (let id: int = 0; id < size; id = id + 1) {
    const customer: string = `c${next(state) % 97}`;
    const status: string = statusNames[next(state) % statusNames.length];
    const itemCount: int = 1 + next(state) % 4;
    const items: MutableList<LineItem> = MutableList<LineItem>();
    for (let item: int = 0; item < itemCount; item = item + 1) {
      const sku: string = `sku-${next(state) % 500}`;
      const quantity: int = 1 + next(state) % 5;
      const cents: int = 100 + next(state) % 9900;
      items.append({ sku: sku, quantity: quantity, cents: cents });
    }
    const tags: MutableList<string> = MutableList<string>();
    for (let index: int = 0; index < tagOptions.length; index = index + 1) {
      if ((next(state) + index) % 3 == 0) {
        tags.append(tagOptions[index]);
      }
    }
    orders.append({ id: id, customer: customer, status: status, items: items.freeze(), tags: tags.freeze() });
  }
  return orders.freeze();
}

export function Run(size: int, seed: int): int {
  const text: string = jsonEncode(makeOrders(size, seed))!;
  const orders: Order[] = jsonDecode<Order[]>(text)!;

  const paid: Order[] = collect (const order of orders) {
    if (order.status == "paid") {
      yield order;
    }
  };
  const totals: MutableMap<string, int> = MutableMap<string, int>();
  for (const order of paid) {
    let cents: int = 0;
    for (const item of order.items) {
      cents = cents + item.quantity * item.cents;
    }
    totals.set(order.customer, (totals.get(order.customer) ?? 0) + cents);
  }
  const entries: CustomerTotal[] = collect (const customer of totals.keys()) {
    yield { customer: customer, cents: totals.get(customer) ?? 0 };
  };
  // Cents descending, then customer ascending: a stable top-k over entries already in name order.
  const alphabetical: CustomerTotal[] = SortedBy(entries, entry => entry.customer);
  const report: CustomerTotal[] = Top(alphabetical, 8, entry => entry.cents);
  const summary: Summary = { orders: orders.length, paid: paid.length, report: report };
  const output: string = jsonEncode(summary)!;

  let digest: int = text.length % 1000003;
  for (let index: int = 0; index < output.length; index = index + 1) {
    digest = (digest * 131 + String.CodeAt(output, index)) % 1000003;
  }
  return digest;
}
