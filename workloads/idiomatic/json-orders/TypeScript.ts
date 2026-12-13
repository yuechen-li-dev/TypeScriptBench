// Serializes order records to JSON, parses them back, filters and totals them with array methods
// and a Map, and serializes a ranked report.

interface LineItem {
  sku: string;
  quantity: number;
  cents: number;
}

interface Order {
  id: number;
  customer: string;
  status: string;
  items: LineItem[];
  tags: string[];
}

interface CustomerTotal {
  customer: string;
  cents: number;
}

const statuses: string[] = ["paid", "paid", "paid", "refunded", "open"];
const tagNames: string[] = ["gift", "express", "bulk", "fragile", "repeat"];

function makeOrders(size: number, seed: number): Order[] {
  let state: number = seed % 65521;
  const next = (): number => {
    state = (state * 25173 + 13849) % 65521;
    return state;
  };
  const orders: Order[] = [];
  for (let id: number = 0; id < size; id = id + 1) {
    const customer: string = "c" + (next() % 97);
    const status: string = statuses[next() % statuses.length];
    const itemCount: number = 1 + next() % 4;
    const items: LineItem[] = [];
    for (let item: number = 0; item < itemCount; item = item + 1) {
      items.push({ sku: "sku-" + (next() % 500), quantity: 1 + next() % 5, cents: 100 + next() % 9900 });
    }
    const tags: string[] = tagNames.filter((_tag, index) => (next() + index) % 3 === 0);
    orders.push({ id, customer, status, items, tags });
  }
  return orders;
}

function Run(size: number, seed: number): number {
  const text: string = JSON.stringify(makeOrders(size, seed));
  const orders = JSON.parse(text) as Order[];

  const paid: Order[] = orders.filter(order => order.status === "paid");
  const totals = new Map<string, number>();
  paid.forEach(order => {
    const cents: number = order.items.reduce((sum, item) => sum + item.quantity * item.cents, 0);
    totals.set(order.customer, (totals.get(order.customer) ?? 0) + cents);
  });
  const report: CustomerTotal[] = [...totals]
    .map(([customer, cents]) => ({ customer, cents }))
    .sort((left, right) => right.cents - left.cents || (left.customer < right.customer ? -1 : 1))
    .slice(0, 8);
  const output: string = JSON.stringify({ orders: orders.length, paid: paid.length, report });

  let digest: number = text.length % 1000003;
  for (let index: number = 0; index < output.length; index = index + 1) {
    digest = (digest * 131 + output.charCodeAt(index)) % 1000003;
  }
  return digest;
}
