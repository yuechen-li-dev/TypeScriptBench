// A tree-walking interpreter: each node kind is a class with its own evaluate method, so the
// call sites inside evaluate see every node kind (megamorphic dispatch).

const modulus: number = 65521;

abstract class Expression {
  abstract evaluate(env: number[]): number;
}

class Literal extends Expression {
  constructor(private readonly value: number) { super(); }
  evaluate(_env: number[]): number { return this.value; }
}

class Variable extends Expression {
  constructor(private readonly slot: number) { super(); }
  evaluate(env: number[]): number { return env[this.slot]; }
}

abstract class Binary extends Expression {
  constructor(protected readonly left: Expression, protected readonly right: Expression) { super(); }
}

class Add extends Binary {
  evaluate(env: number[]): number { return (this.left.evaluate(env) + this.right.evaluate(env)) % modulus; }
}

class Subtract extends Binary {
  evaluate(env: number[]): number { return (this.left.evaluate(env) - this.right.evaluate(env) + modulus) % modulus; }
}

class Multiply extends Binary {
  evaluate(env: number[]): number { return (this.left.evaluate(env) * this.right.evaluate(env) + 1) % modulus; }
}

class Less extends Binary {
  evaluate(env: number[]): number {
    const left: number = this.left.evaluate(env);
    const right: number = this.right.evaluate(env);
    return left < right ? left + 1 : right + 2;
  }
}

class When extends Binary {
  evaluate(env: number[]): number {
    const test: number = this.left.evaluate(env);
    return test % 2 === 1 ? this.right.evaluate(env) : test + 7;
  }
}

class Let extends Binary {
  constructor(private readonly slot: number, value: Expression, body: Expression) { super(value, body); }
  evaluate(env: number[]): number {
    env[this.slot] = this.left.evaluate(env);
    return this.right.evaluate(env);
  }
}

class Random {
  constructor(private state: number) {}
  next(): number {
    this.state = (this.state * 25173 + 13849) % 65521;
    return this.state;
  }
}

function build(random: Random, depth: number): Expression {
  if (depth === 0) {
    if (random.next() % 2 === 0) {
      return new Literal(random.next() % 1000);
    }
    return new Variable(random.next() % 4);
  }
  const kind: number = random.next() % 6;
  if (kind === 5) {
    const slot: number = random.next() % 4;
    return new Let(slot, build(random, depth - 1), build(random, depth - 1));
  }
  const left: Expression = build(random, depth - 1);
  const right: Expression = build(random, depth - 1);
  switch (kind) {
    case 0: return new Add(left, right);
    case 1: return new Subtract(left, right);
    case 2: return new Multiply(left, right);
    case 3: return new Less(left, right);
    default: return new When(left, right);
  }
}

function Run(size: number, seed: number): number {
  const program: Expression = build(new Random(seed % 65521), 7);
  const env: number[] = [0, 0, 0, 0];
  let digest: number = 0;
  for (let step: number = 0; step < size; step = step + 1) {
    env[0] = step % modulus;
    digest = (digest * 31 + program.evaluate(env)) % 1000003;
  }
  return digest;
}
