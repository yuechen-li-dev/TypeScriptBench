function Fib(n: number): number {
  if (n < 2) {
    return n;
  }
  return Fib(n - 1) + Fib(n - 2);
}

function Run(size: number, seed: number): number {
  return Fib(size + seed % 2);
}
