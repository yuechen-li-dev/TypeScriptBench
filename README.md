# TypeScriptBench

[Browse benchmark suites](https://yuechen-li-dev.github.io/TypeScriptBench/)

## What this benchmark tests

Several projects now compile TypeScript ahead of time to native code: ScriptC
and Perry through LLVM, GEA through C++ and Clang. The implied promise is that
native code beats a JavaScript engine. We test that promise against the obvious
baseline: the same TypeScript compiled by TypeScript 7 and run on Node's V8.

V8 is not an interpreter that LLVM can simply outrun. It specializes code for
the types it observes, speeds up property access with inline caches, allocates
in a generational heap, and ships heavily optimized builtins. A compiler that
drops the JIT has to do that work itself, ahead of time, without seeing the
program run. Our hypothesis is that emitting native code does not, by itself,
make TypeScript faster than V8.

The suite has a second purpose. We develop
[Copeland](https://github.com/yuechen-li-dev/Copeland), a TypeScript dialect
that compiles to JavaScript and to C# on .NET, and we use this benchmark to find
and fix its performance problems on both backends. That makes us an interested
party, so the setup is built to be checked: every toolchain version is pinned,
every result is verified against an independent reference before it is timed,
each Copeland port is mechanically checked against its TypeScript source, and
anyone can fork the repository and rerun it.

The workloads are deliberately ordinary: sorting, parsing, hashing, matrix
math, a small HTTP service. All speeds are relative to TypeScript 7 on Node,
which is 1.00×.

## Suites

[**Suite 00**](https://yuechen-li-dev.github.io/TypeScriptBench/suite-00.html) is the telemetry sanity check. It verifies the compiler, result
protocol, and reporting path with a deterministic sensor aggregation workload.
[**Suite 01**](https://yuechen-li-dev.github.io/TypeScriptBench/suite-01.html) contains ten classic microbenchmarks. Each fixture uses three
declared work sizes and verifies the results before reporting timings.
[**Suite 02**](https://yuechen-li-dev.github.io/TypeScriptBench/suite-02.html) measures file-backed data pipelines.

[**Suite 03**](https://yuechen-li-dev.github.io/TypeScriptBench/suite-03.html) measures CPU game primitives for collision, mesh generation, text rendering, and NPC behavior.

[**Suite 04**](https://yuechen-li-dev.github.io/TypeScriptBench/suite-04.html) measures sparse matrix–vector multiplication, FFT, and numerical optimization.

**Suite 05** measures a long-lived catalog service over HTTP and in-process on development and held-out request traces.

[**Suite 06**](https://yuechen-li-dev.github.io/TypeScriptBench/suite-06.html) measures idiomatic TypeScript: virtual dispatch, allocation churn, closures and array methods, Map and Set, regular expressions, and JSON. It runs TypeScript 7, the three native compilers, and Copeland where Copeland can express the workload; see [Suite 06](#suite-06--idiomatic-typescript).

| Suite 01 workload | Main operation |
| --- | --- |
| Integer mix | Bounded recurrence and integer remainder |
| Recursive Fibonacci | Recursive calls |
| Prime sieve | Dense boolean array reads and writes |
| Mandelbrot | Floating-point escape iterations |
| Matrix multiply | Dense integer multiply and accumulate |
| Insertion sort | Comparison and indexed writes |
| String build and scan | ASCII concatenation in bounded blocks and character sampling |
| Captured callable allocation and calls | Standard TypeScript closures and Copeland explicit captures |
| Record allocation | Object lifetime and property reads over a fixed-size ring |
| Binary search | Branches and indexed reads during lower-bound searches |

All four ordinary TypeScript lanes compile the same kernel and equivalent hosts.
Sizes, known-answer cases, and oracle assignments are declared in
[cases.mjs](harness/cases.mjs). The
[microbenchmark oracle](workloads/micro/oracle.mjs) computes expected digests
independently of the timed executables.

| Lane | Compiler and runtime |
| --- | --- |
| TypeScript 7 | Go-based `typescript@7.0.2` with Node/V8 |
| Copeland ported → JS | Copeland production JavaScript emission on the same Node/V8 |
| Copeland ported → .NET | Generated C# on .NET 10 RyuJIT |
| ScriptC | Native through LLVM |
| Perry | Native through LLVM |
| GEA | Node-compatible C++ through Clang/LLVM |

## Implementations

Each workload has up to three kinds of implementation. Both Copeland backends
compile the same Copeland file for each kind.

- **Copeland ported** (`Copeland.ts`, every workload in suites 00 to 05) is the TypeScript source
  with only the changes the Copeland dialect forces: `number` becomes `int` or
  `float`, `switch` and ternaries become `if`/`else`, interfaces become records,
  growable arrays become `MutableArray` or `MutableList`, string methods become
  `String.*`, and closures name their captures. [check-ports.mjs](tools/check-ports.mjs)
  verifies that every port keeps the TypeScript functions, parameter counts,
  loop nests, and call graph, and uses no Copeland-exclusive construct:
  `node tools/check-ports.mjs`.
- **Copeland native** uses Copeland-exclusive constructs, such as the
  `Tensor.MatMul` and `Tensor.CsrMatVec` builtins or execution flows. A native
  lane is kept only where it beats the port on at least one backend.
- **Same improved algorithm in both dialects.** Where a faster algorithm exists,
  it is written in TypeScript and in Copeland, and both run against the original
  TypeScript baseline. This keeps algorithm changes separate from compiler
  differences.

## Reproduce

Install the Node and TSPack versions in [toolchains.json](toolchains.json) and
the .NET SDK in [global.json](global.json). Build
`src/Copeland/Copeland.Cli/Copeland.Cli.csproj` from the pinned
[Copeland](https://github.com/yuechen-li-dev/Copeland) revision with
`dotnet build <project> -c Release -f net10.0` from this directory so the
benchmark's SDK pin applies. Set `COPELAND_CLI_DLL` to that
`bin/Release/net10.0/Copeland.Cli.dll`.

```sh
tspack sync
npm ci --prefix tools/peers --ignore-scripts --no-audit --no-fund
npm rebuild --prefix tools/peers scriptc
BENCH_CASE=mandelbrot tspack run benchmark
tspack run dashboard
```

Open `dist/site/index.html`. The default case is `telemetry`. For a local
check of the three managed runtime lanes, use
`node harness/run.mjs --case mandelbrot --smoke --runners ts7-node,copeland-node,copeland-dotnet`.
For GEA, use `clang++` on PATH or select another Clang executable with
`CXX`. Its floating-point contraction is disabled. Each native compiler
uses its own runtime, optimization defaults, target CPU defaults, and
platform linker.

The [GitHub Actions workflow](.github/workflows/benchmark.yml) runs the
complete suites on Ubuntu x64 and uploads the dashboard with the raw reports
from both VMs per workload. The hosted build writes the suite index to
`dist/site/index.html`, with one overview page per suite and a detail page per
workload. To rebuild that dashboard, collect the
`results-*` artifacts from one workflow run into a directory and set
`BENCH_REPORTS` to that directory before `tspack run dashboard`.

## Measurement

- **Fresh process.** Measure from spawn to receipt of the first complete
  result line. The first observed launch has its own value. The next seven
  trials at each size use identical seeds for each contender. OS caches may
  already be warm. Process-to-exit time is retained in the raw data.
- **Reused process.** At the largest size, launch three processes that run
  16 batches with distinct seeds. The median over batches 9–16 is the
  reported late-batch time. The raw data contains every batch, and the
  dashboard shows the first process's full trace.
- **VM replication.** Run all contenders for a workload sequentially on one
  VM and rotate their order. Repeat on a fresh VM. The suite table shows the
  median of the two ratios to Node measured on those VMs. All Node lanes
  use `performance.now()` for stages and batches. Native peer hosts use
  `Date.now()` and ratios are withheld below 2 ms with that clock.
  Copeland on .NET uses the monotonic Stopwatch timer.
- **Build and size.** Time the actual Go `tsc` process, Copeland emission,
  and the necessary native link or framework-dependent Release publish.
  The .NET build pipeline includes restore. Toolchain installation and
  fixture staging are outside the timer. Payload sizes exclude separately
  installed runtimes and .NET debug symbols.
- **Cold start qualifier.** The telemetry workload also runs Copeland through
  .NET NativeAOT, so time to first result compares ahead-of-time binaries with
  ahead-of-time binaries. The front page reports it with each lane's build
  time, because time to first result alone leaves out compilation.
- **GEA input.** GEA's Node compatibility layer has no CommonJS `require` and no
  synchronous `readFileSync`, so GEA reads pipeline fixtures with
  `fs.promises.readFile` inside an async entry point. Its timed loop is the same
  host text as every other lane's.
- **Correctness.** Check known-answer cases and verify every recorded batch
  against its oracle. Build failures, incorrect results, crashes, timeouts,
  and malformed output remain visible with diagnostics and no timing bar.
  All measured TypeScript 7 and Copeland lanes are required for the workflow to pass.

TSPack installs the locked TypeScript compiler and MachinaLayout package and
runs the declared benchmark and dashboard targets. Peer compilers use a
separate npm lock. The root npm lock describes the corresponding package
request for separate install experiments. TypeScript 7's platform-specific optional packages can produce
different materialized trees between package managers; file and byte counts
matter in any install comparison.

## Suite 05 · Long-lived catalog service

The kernels maintain the same in-memory category index for catalog updates,
removals, lookups, and filtered category pages. Each trace ends with ordinary
requests that restore the initial catalog. The index stays live across all 16
batches of a reused trial.

The HTTP workloads use one sequential keep-alive client over loopback. It
launches a separate server process for every lane. Both JavaScript lanes use
the same [Node host](workloads/services/catalog/server.cjs). The generated
C# kernel runs in an [ASP.NET Core host](workloads/services/catalog/Server.cs).
Fresh-process time includes client and server startup and catalog bootstrap.
Batch time covers the HTTP replay and response verification. The handler
stage covers request JSON decoding, validation, dispatch, and response
encoding. Request latency covers the round trip through receipt of the full
response. The detail page shows the median of the per-batch p50, p95, and p99
across the late batches. Peak RSS is the maximum for a single process.

The in-process workloads give all six lanes the same catalog kernel contract.
Each batch replays the trace 64 times, including digesting the replies on
every replay. This keeps the batch above the resolution of the native clocks
and leaves the catalog resident. The binary encoding contains the same
bootstrap and commands as the HTTP fixture. File loading and catalog bootstrap
are included in first-result time. In-process batch timing starts at dispatch.
Declared sizes count primary requests per trace. Both forms also execute the
reconciliation requests. The GEA host loads the binary with the compatibility
runtime's asynchronous file API and enters the same timed TypeScript replay.

The independent oracle uses a map and sorts category results on demand.
The development and held-out generators were committed before writing the
timed kernels. The held-out trace has a different operation mix and hotter
item IDs. The two traces are reported separately with their fixture hashes
and raw timings.

## Suite 02 · JSONL event rollup

Each lane reads the same UTF-8 fixture. A line is a JSON tuple of three
nonnegative decimal integers representing a customer ID, an amount in cents,
and a settlement flag. Malformed lines and values outside the schema count as
rejections. The kernel filters unsettled events, joins settled events against
a 1,024-key customer catalog with exclusions, and ranks the five regions with
the largest positive totals. Ties favor the lower region ID. The digest
covers rejection, filter, missing-join, and match counts as well as the ranked
results. The oracle decodes the fixtures with `JSON.parse`, joins using a
`Map`, and sorts the aggregates independently of the timed parser and hash
table.

Fresh process timing includes loading the input file. Batch timing starts
once the bytes are loaded and covers parsing and validation, joining and
aggregation, and ranking and digesting. The detail page gives per-stage
medians over the same late batches as the end-to-end median. On Linux, a
separate process under GNU `time` measures peak RSS for the largest fixture
and the first reused trial's batch count. That value includes the runtime and
input buffer. Reports record the SHA-256 and size of each shared fixture.

The improved **single-buffer** algorithm, in both TypeScript and Copeland,
scans the input by offset with `indexOf(newline, start)` instead of splitting
it into lines. It builds the same event buffer and uses the same aggregation
and ranking as the original, with the same fixtures, digests, and timing
protocol.

### Additional pipelines

| Workload | Work sizes | Output checked by the oracle |
| --- | --- | --- |
| Binary telemetry decode | 512, 8,192, 131,072 frames | Accepted, malformed, truncated, and filtered frame counts, sensor and reading histograms, and a signed-reading checksum |
| Dependency graph invalidation | 512, 4,096, 32,768 packages | Affected count, FIFO rebuild order with ascending dependent lists, and cycle or invalid-input status |
| Text index build and query | 256, 2,048, 16,384 documents | Interned term and posting counts, plus match counts and document ID checksums for 96 intersections |

The binary telemetry and graph workloads read shared little-endian files.
Each host widens the file bytes to integer array entries once at startup.
Fresh timing and peak RSS include that conversion. Reused batches begin
with the integer array ready to decode. The text index uses one document
per line, recognizes lowercase ASCII words, and assigns term IDs in order
of first occurrence. Its postings contain each matching document once.

The improved **compact graph** algorithm, in both dialects, builds contiguous
dependent lists during decoding, counts affected parents during invalidation,
then reuses the output buffer as the FIFO rebuild queue. It produces the same
rebuild order and cycle result as the original. End-to-end timing compares all
three stages, including reverse graph construction wherever it runs.

The improved **packed tokens** algorithm, in both dialects, appends term IDs and
document separators to a growable list during tokenization. The original
reserves one slot per UTF-16 code unit plus room for the header and a final
separator. Both use the same term-ID ordering and posting intersection rules.

```sh
BENCH_CASE=jsonl-rollup tspack run benchmark
tspack run dashboard
```

## Suite 03 · Game primitives

The ray-query workload uses generated meshes of 512, 4,096, and 32,768
triangles with 128, 1,024, and 4,096 rays, respectively. All lanes load the
same byte-quantized vertices and ray endpoints into integer arrays before
the batch timer starts.

**BVH build** computes triangle bounds and partitions the mesh on the
longest centroid axis into a binary hierarchy with at most four triangles
per leaf. **Closest-hit queries** traverses that hierarchy and writes the
nearest triangle ID and normalized distance along each ray segment. Equal-distance
hits favor the lowest triangle ID. The digest folds the hit IDs and
quantized distances in query order. The independent brute-force oracle
intersects the triangle planes and checks the projected edges. Known
answers include empty meshes, equal-distance hits, degenerate faces,
and segment endpoints.

| Workload | Sizes | Measured stages and checks |
| --- | --- | --- |
| Polygon tessellation | 64, 512, 4,096 outlines | Validate concave rectilinear contours with up to two holes, then emit indexed, counterclockwise triangles on a shared lattice. An independent point-in-polygon oracle checks coverage and verifies the expected mesh area against the contour area. |
| MSDF generation | 8, 48, 192 outlines | Validate and color straight edges, then compute a 32×32 RGB distance field for each outline. A separate per-channel reference selects the nearest eligible edge and checks the quantized output. This measures raw fields before artifact correction or atlas packing. |
| NPC state machines | 64, 512, 8,192 agents | Replay 64 events per agent through Patrol, Investigate, Chase, and Recover. The oracle checks state and action after every event, including the sight threshold and recovery. |

The NPC port keeps the TypeScript `Dispatch` function, with its `switch`
written as `if`/`else`. The Copeland native lanes run each agent as a Copeland
execution flow with one state per behavior. Both use the same input tape,
replay length, and oracle.
A separate TS7/Node lane, on the workload page, uses the locked
`machinalayout/deus` package. The DeusMachina lane includes its machine validation,
snapshot creation, and diagnostic trace work. The application payload metric
counts the compiled benchmark and excludes the separately installed npm package.

```sh
BENCH_CASE=ray-query tspack run benchmark
```

## Suite 04 · Numerical algorithms

The TypeScript and Copeland kernels use double-precision values and the same
binary fixtures. Reused batches time decoding, the numerical kernel, and the
output check separately. Fixture generation and file loading are outside the
reused batch timer.

| Workload | Sizes | Computation and correctness |
| --- | --- | --- |
| CSR sparse matrix–vector multiply | 128, 1,024, 8,192 rows | Multiply a square matrix with uneven row lengths by 32 dense vectors. An independent column-wise scatter computes every output numerator with exact integer arithmetic. |
| Radix-2 complex FFT | 64, 256, 1,024 samples per transform | Compute a batch of 256 forward, unscaled complex transforms. Read shared twiddle coefficients with 46 fractional bits so each lane runs the same butterflies. An independent direct DFT checks every complex bin at 1/64 resolution. [FFTW transform convention](https://www.fftw.org/doc/Complex-One_002dDimensional-DFTs.html) |
| Damped Newton optimization | 64, 1,024, 32,768 starting points | Minimize the two-dimensional Rosenbrock function using an analytic Hessian and Armijo backtracking. The kernel checks that every final objective is at most 1e-10. An independent Hessian solve checks accepted steps and objective trials. [NEOS line search](https://neos-guide.org/guide/algorithms/line-search/) |

The CSR native lanes use the **Tensor.CsrMatVec** builtin with the same input
format, fixtures, and digest as the ported loops. Their multiply stage includes
the builtin's validation of the CSR offsets, column indices, and buffer lengths
before computing all 32 products.

The improved **eight vectors at a time** CSR algorithm keeps eight accumulators
per row so both languages can reuse each sparse entry. Its Copeland version
validates two equal row views before walking their columns and weights. The
improved **fused FFT** algorithm loads samples directly in bit-reversed order
and reuses each twiddle across blocks at a stage. Both improved algorithms use
the same fixture, arithmetic order for each result, and oracle as the originals.

```sh
BENCH_CASE=csr-matvec tspack run benchmark
BENCH_CASE=fft tspack run benchmark
BENCH_CASE=newton tspack run benchmark
```

## Suite 06 · Idiomatic TypeScript

Suites 00 to 05 are written so that a mechanical Copeland port exists, which
keeps them close to the code shapes AOT compilers handle best: dense numeric
arrays, plain loops, monomorphic records. Suite 06 is the other half of the
claim. Its sources are written the way application TypeScript is usually
written, and they exercise the parts of V8 that a native compiler has to
replace ahead of time.

| Workload | What it stresses |
| --- | --- |
| AST interpreter | A class hierarchy of eight expression nodes; megamorphic `evaluate` calls, the inline-cache case |
| Binary trees | Millions of short-lived class instances; generational GC under allocation churn |
| Word frequency | `join`, `toLowerCase`, a global regex `match`, `Map` counts, a `Set` of bigrams, sort with a comparator |
| JSON orders | `JSON.stringify` and `JSON.parse` of nested records, `filter`/`forEach`/`reduce`, a `Map` rollup |
| Higher-order pipeline | Closures returning closures, `reduce`-composed functions, `Array.from`, `map`/`filter`/`flatMap`/`sort` |

TypeScript 7, ScriptC, Perry and GEA run every workload. Copeland runs only
the workloads it can express so far, and these are adapted ports rather than
mechanical ones, so [check-ports.mjs](tools/check-ports.mjs) does not cover
them:

- **AST interpreter**: Copeland has no inheritance or instance methods, so the
  node classes become one recursive payload enum and `evaluate` becomes one
  exhaustive `match`. `Random` becomes a one-element state array, and the
  modulus is inlined because Copeland has no module-level constants.
- **Binary trees**: `record TreeNode { left: Option<TreeNode>; right:
  Option<TreeNode>; }`, the TypeScript class with `Option` in place of `null`.
- **Word frequency**: `String.AsciiLower` and `String.Matches(text, "[a-z]+")`
  for tokenizing, `Tally` for counts, a `MutableSet` for bigrams, and stable
  `SortedBy` plus `Top` for the ranking. The newline separator is built with
  `String.FromCode(10)` because Copeland string literals keep backslashes.
- **Closures and array methods**: explicit `capture` closures and a loop for
  composition, one `collect` block for the map/filter/flatMap pipeline,
  `SortedByDescending` and `Count`.
- **JSON orders**: the interfaces become records, `JSON.stringify` becomes
  `jsonEncode(value)!` and `JSON.parse(text) as Order[]` becomes the checked
  `jsonDecode<Order[]>(text)!`. Records list their fields in the same order as
  the TypeScript object literals, so the encoded text is byte-identical to
  `JSON.stringify` and the digest needs no adapter. The `filter` becomes a
  `collect` block, the `Map` rollup a `MutableMap`, and the comparator sort
  stable `SortedBy` plus `Top`.

Suite 06 results are summarized separately from the headline findings. The [idiomatic oracle](workloads/idiomatic/oracle.mjs) computes every
digest with a different method from the timed source (tagged arrays instead
of classes, the closed form for tree node counts, word indices instead of a
regex and a `Map`, plain loops instead of array methods). Sizes are set so
the largest TypeScript 7 late batch takes roughly 20 to 60 ms.

