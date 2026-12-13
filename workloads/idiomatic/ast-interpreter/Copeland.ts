// Copeland port of the class-hierarchy interpreter. Copeland has no inheritance or instance
// methods, so the node classes become one payload enum and evaluate becomes one exhaustive match.
// Copeland has no module-level constants, so the modulus 65521 is written inline.


enum Expression {
  Literal(value: float),
  Variable(slot: int),
  Add(left: Expression, right: Expression),
  Subtract(left: Expression, right: Expression),
  Multiply(left: Expression, right: Expression),
  Less(left: Expression, right: Expression),
  When(left: Expression, right: Expression),
  Let(slot: int, value: Expression, body: Expression),
}

function evaluate(expression: Expression, env: MutableArray<float>): float {
  return match expression {
    Literal(value) => value,
    Variable(slot) => env[slot],
    Add(left, right) => (evaluate(left, env) + evaluate(right, env)) % 65521.0,
    Subtract(left, right) => (evaluate(left, env) - evaluate(right, env) + 65521.0) % 65521.0,
    Multiply(left, right) => (evaluate(left, env) * evaluate(right, env) + 1.0) % 65521.0,
    Less(left, right) => less(evaluate(left, env), evaluate(right, env)),
    When(left, right) => when(evaluate(left, env), right, env),
    Let(slot, value, body) => bind(slot, value, body, env),
  };
}

function less(left: float, right: float): float {
  if (left < right) { return left + 1.0; }
  return right + 2.0;
}

function when(test: float, right: Expression, env: MutableArray<float>): float {
  if (test % 2.0 == 1.0) { return evaluate(right, env); }
  return test + 7.0;
}

function bind(slot: int, value: Expression, body: Expression, env: MutableArray<float>): float {
  env[slot] = evaluate(value, env);
  return evaluate(body, env);
}

// The Random class becomes a one-element state cell.
function next(random: MutableArray<int>): int {
  random[0] = (random[0] * 25173 + 13849) % 65521;
  return random[0];
}

function build(random: MutableArray<int>, depth: int): Expression {
  if (depth == 0) {
    if (next(random) % 2 == 0) {
      return Expression.Literal(Float.From(next(random) % 1000));
    }
    return Expression.Variable(next(random) % 4);
  }
  const kind: int = next(random) % 6;
  if (kind == 5) {
    const slot: int = next(random) % 4;
    const value: Expression = build(random, depth - 1);
    const body: Expression = build(random, depth - 1);
    return Expression.Let(slot, value, body);
  }
  const left: Expression = build(random, depth - 1);
  const right: Expression = build(random, depth - 1);
  if (kind == 0) { return Expression.Add(left, right); }
  if (kind == 1) { return Expression.Subtract(left, right); }
  if (kind == 2) { return Expression.Multiply(left, right); }
  if (kind == 3) { return Expression.Less(left, right); }
  return Expression.When(left, right);
}

export function Run(size: int, seed: int): int {
  const random: MutableArray<int> = MutableArray<int>(1);
  random[0] = seed % 65521;
  const program: Expression = build(random, 7);
  const env: MutableArray<float> = MutableArray<float>(4);
  let digest: float = 0.0;
  for (let step: int = 0; step < size; step = step + 1) {
    env[0] = Float.From(step) % 65521.0;
    digest = (digest * 31.0 + evaluate(program, env)) % 1000003.0;
  }
  return Int.Truncate(digest);
}
