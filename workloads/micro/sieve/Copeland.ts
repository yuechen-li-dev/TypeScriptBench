export type CopelandProfile = "Copeland";

export function Run(size: int, seed: int): int {
  const limit: int = size + seed % 11;
  const composite: MutableArray<boolean> = MutableArray<boolean>(limit + 1);
  for (let prime: int = 2; prime * prime <= limit; prime = prime + 1) {
    if (!composite[prime]) {
      for (let multiple: int = prime * prime; multiple <= limit; multiple = multiple + prime) {
        composite[multiple] = true;
      }
    }
  }

  let count: int = 0;
  for (let index: int = 2; index <= limit; index = index + 1) {
    if (!composite[index]) {
      count = count + 1;
    }
  }
  return count;
}
