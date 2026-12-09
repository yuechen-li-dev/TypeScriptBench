export function Rank(order: MutableArray<int>): int {
  let digest: int = 17;
  for (let index: int = 0; index < 3 + order[2]; index = index + 1) {
    digest = (digest * 131 + order[index]) % 1000003;
  }
  return digest;
}
