export type CopelandProfile = "Copeland";

function Fib(n: int): int {
  if (n < 2) {
    return n;
  }
  return Fib(n - 1) + Fib(n - 2);
}

export function Run(size: int, seed: int): int {
  return Fib(size + seed % 2);
}
