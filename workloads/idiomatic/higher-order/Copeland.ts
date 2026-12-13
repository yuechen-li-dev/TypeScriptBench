// Copeland closures and collections: explicit-capture closures and composition, one collect
// block for the map/filter/flatMap pipeline, and intent builtins for sorting and counting.

type Step = (value: int) => int;

function scaleBy(factor: int): Step {
  return capture { factor } (value: int) => (value * factor) % 10007;
}

function offsetBy(amount: int): Step {
  return capture { amount } (value: int) => (value + amount) % 10007;
}

function compose(steps: Step[]): Step {
  let composed: Step = (value: int) => value;
  for (const step of steps) {
    const previous: Step = composed;
    composed = capture { previous, step } (value: int) => step(previous(value));
  }
  return composed;
}

function next(state: MutableArray<int>): int {
  state[0] = (state[0] * 25173 + 13849) % 65521;
  return state[0];
}

export function Run(size: int, seed: int): int {
  const state: MutableArray<int> = MutableArray<int>(1);
  state[0] = seed % 65521;
  const values: int[] = collect (const index of 0..size) {
    yield next(state) % 10007;
  };
  const transform: Step = compose([scaleBy(3), offsetBy(17), scaleBy(seed % 7 + 2), offsetBy(5)]);

  const transformed: int[] = collect (const value of values) {
    const mapped: int = transform(value);
    if (mapped % 3 != 0) {
      yield mapped;
      if (mapped % 5 == 0) {
        yield mapped >> 1;
      }
    }
  };
  const sorted: int[] = SortedByDescending(transformed, value => value);
  let sum: int = 0;
  let weighted: int = 0;
  for (let index: int = 0; index < sorted.length; index = index + 1) {
    sum = (sum + sorted[index]) % 1000003;
    weighted = (weighted + sorted[index] * (index % 13 + 1)) % 1000003;
  }
  const large: int = Count(sorted, value => value > 5000);
  return (sum * 31 + weighted * 7 + large) % 1000003;
}
