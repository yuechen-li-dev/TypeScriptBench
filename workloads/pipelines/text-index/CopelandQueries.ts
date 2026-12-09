function QueryPostings(terms: int, seed: int, heads: MutableArray<int>, links: MutableArray<int>, documents: MutableArray<int>, results: MutableArray<int>): void {
  for (let query: int = 0; query < 96; query = query + 1) {
    let pool: int = terms;
    if (query % 4 == 0 && terms > 12) {
      pool = 12;
    }
    const leftTerm: int = 1 + (seed + query * 17) % pool;
    let rightTerm: int = 1 + (seed * 3 + query * 31 + 5) % pool;
    if (query % 11 == 0) {
      rightTerm = leftTerm;
    }
    let left: int = heads[leftTerm];
    let right: int = heads[rightTerm];
    let hits: int = 0;
    let sum: int = 0;
    while (left != 0 && right != 0) {
      const a: int = documents[left];
      const b: int = documents[right];
      if (a == b) {
        hits = hits + 1;
        sum = (sum + a) % 1000003;
        left = links[left];
        right = links[right];
      } else if (a < b) {
        left = links[left];
      } else {
        right = links[right];
      }
    }
    results[3 + query * 2] = hits;
    results[4 + query * 2] = sum;
  }
}

export function Rank(results: MutableArray<int>): int {
  if (results[0] < 0) {
    return 1000003;
  }
  let digest: int = 17;
  for (let index: int = 0; index < results.length; index = index + 1) {
    digest = (digest * 131 + results[index]) % 1000003;
  }
  return digest;
}
