// Closures and array methods: a generator closure with captured state, map/filter/flatMap/reduce
// chains, a closure factory, function composition and a comparator sort.

type Step = (value: number) => number;

function scaleBy(factor: number): Step {
  return value => (value * factor) % 10007;
}

function offsetBy(amount: number): Step {
  return value => (value + amount) % 10007;
}

function compose(steps: Step[]): Step {
  return steps.reduce((composed, step) => value => step(composed(value)), (value: number) => value);
}

function Run(size: number, seed: number): number {
  let state: number = seed % 65521;
  const next = (): number => {
    state = (state * 25173 + 13849) % 65521;
    return state;
  };
  const values: number[] = Array.from({ length: size }, () => next() % 10007);
  const transform: Step = compose([scaleBy(3), offsetBy(17), scaleBy(seed % 7 + 2), offsetBy(5)]);

  const transformed: number[] = values
    .map(transform)
    .filter(value => value % 3 !== 0)
    .flatMap(value => (value % 5 === 0 ? [value, value >> 1] : [value]));
  const sorted: number[] = [...transformed].sort((left, right) => right - left);
  const sum: number = sorted.reduce((total, value) => (total + value) % 1000003, 0);
  const large: number = sorted.filter(value => value > 5000).length;
  let weighted: number = 0;
  sorted.forEach((value, index) => {
    weighted = (weighted + value * (index % 13 + 1)) % 1000003;
  });
  return (sum * 31 + weighted * 7 + large) % 1000003;
}
