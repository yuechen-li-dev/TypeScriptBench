function Run(size: number, seed: number): number {
  const limit: number = size + seed % 11;
  const composite: boolean[] = new Array<boolean>(limit + 1).fill(false);
  for (let prime: number = 2; prime * prime <= limit; prime = prime + 1) {
    if (!composite[prime]) {
      for (let multiple: number = prime * prime; multiple <= limit; multiple = multiple + prime) {
        composite[multiple] = true;
      }
    }
  }

  let count: number = 0;
  for (let index: number = 2; index <= limit; index = index + 1) {
    if (!composite[index]) {
      count = count + 1;
    }
  }
  return count;
}
