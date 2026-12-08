# Telemetry workload contract

The caller chooses a nonnegative row count up to 262,144, an initial state
from 0 through 65,520, and a batch count. The benchmark starts each subsequent
batch from the next seed, which stays in range.

For every row:

1. Advance the state as `(state × 25,173 + 13,849) mod 65,521` and take
   the sensor number as the resulting state modulo 8.
2. Advance the state again. Take the reading as the new state modulo 401
   minus 200.
3. Add one to the sensor count and add the reading to its signed total.

Start the report digest at 0. In sensor order, fold each count and then its
signed total with `digest = (digest × 1013 + field) mod 1,000,003`, using a
nonnegative mathematical remainder. Intermediates fit in a signed 32-bit
integer at the tested sizes.

The executable receives `rows seed rounds` as arguments and emits one
`RESULT digest milliseconds` line per batch. The batch elapsed time covers
the aggregation and digest. Argument parsing and output sit outside it.

| Rows | Seed | Digest |
| ---: | ---: | ---: |
| 0 | 1 | 0 |
| 1 | 1 | 564107 |
| 2 | 2 | 910573 |
| 31 | 65520 | 209490 |

The [oracle](../../harness/oracle.mjs) composes two state transitions and folds
signed report values with exact `bigint` arithmetic. The single-row anchor,
for example, yields sensor 6 and a value of −36. Folding that count and total
and the remaining zero bucket gives 564107.
