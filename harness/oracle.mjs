// The specification uses ordinary integer arithmetic. The oracle composes
// two PRNG steps algebraically and builds ordered maps before folding the report.
export function expectedDigest(rowCount, seed) {
  const buckets = Array.from({ length: 8 }, () => ({ count: 0, sum: 0 }));
  let state = seed;
  for (let row = 0; row < rowCount; row += 1) {
    const next = (25173 * state + 13849) % 65521;
    const bucket = buckets[next & 7];
    state = (26338 * state + 63006) % 65521;
    bucket.count += 1;
    bucket.sum += state % 401 - 200;
  }

  const report = buckets.flatMap(({ count, sum }) => [count, sum]);
  let digest = 0n;
  for (const value of report) {
    digest = (digest * 1013n + BigInt(value)) % 1000003n;
  }
  return Number((digest + 1000003n) % 1000003n);
}
