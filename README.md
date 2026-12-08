# TypeScriptBench

The first suite, **Telemetry aggregation**, generates deterministic readings,
groups them by sensor, and returns a digest of the eight counts and signed
totals. It exercises arithmetic, record construction, branching and indexed
updates without depending on a JSON library or filesystem cache. The smallest
case is mainly a startup probe. The largest gives the same process enough work
to make JIT and allocation behavior visible.

| Lane | Compiler and runtime |
| --- | --- |
| TypeScript 7 | The published Go-based `typescript@7.0.2` executable emits JavaScript for Node/V8 |
| Copeland JS | Copeland TS production JavaScript emission on the same Node/V8 |
| Copeland .NET | The same Copeland source emits C# and runs on .NET 10 RyuJIT |
| ScriptC | Standard TypeScript compiled to a native executable through LLVM |
| Perry | Standard TypeScript compiled to a native executable through LLVM |
| GEA | Standard TypeScript through GEA's Node-compatible C++ build with Clang/LLVM |

The Copeland and ordinary TypeScript programs are separately authored against
the [same contract](workloads/telemetry/README.md). Both Copeland lanes use the
same file with the explicit `CopelandProfile = "Copeland"` type header.

## Reproduce

Install the Node and TSPack versions in [toolchains.json](toolchains.json) and
the .NET SDK in [global.json](global.json). Build
`src/Copeland/Copeland.Cli/Copeland.Cli.csproj` from the pinned
[Copeland](https://github.com/yuechen-li-dev/Copeland) checkout with
`dotnet build <project> -c Release -f net10.0` from this directory so the
benchmark SDK pin applies. Set `COPELAND_CLI_DLL` to the resulting
`bin/Release/net10.0/Copeland.Cli.dll`.

```sh
tspack sync
npm ci --prefix tools/peers --ignore-scripts --no-audit --no-fund
npm rebuild --prefix tools/peers scriptc
tspack run benchmark
tspack run dashboard
```

Open `dist/site/index.html`. The [GitHub Actions workflow](.github/workflows/benchmark.yml)
installs the native prerequisites on Ubuntu x64 and uploads the site together
with `results.json`. For a local check without the native peer packages, run
`node harness/run.mjs --smoke --runners ts7-node,copeland-node,copeland-dotnet`
after `tspack sync`. Use `BENCH_SMOKE=1` to select the short protocol through
TSPack. The npm root lock documents the equivalent direct compiler request
for the npm workflow. Peer compiler packages have their own npm lock and
installation happens before any benchmark timing.

For GEA, use `clang++` on PATH or set `CXX` to another Clang executable. The
native lanes use LLVM code generation with each toolchain's own runtime,
optimization settings, target CPU defaults, and platform linker.

## Measurement

- **Fresh process.** Spawn to receipt of the first complete result line from
  stdout. The first observed launch has its own value. Subsequent launches
  use the same sequence of seeds per contender. Earlier builds and samples may
  have warmed the OS file cache. Process-to-exit time is recorded in JSON.
- **Reused process.** The largest case runs consecutive batches with different
  seeds in the same process. The dashboard shows the median from batches
  9–16 across three processes in a full run. It also shows the first process's
  full trace. These are fixed analysis windows. Ordinary TypeScript uses the
  shared one-millisecond `Date.now()` clock, which can quantize shorter batches.
  Copeland's hosts use their runtime's monotonic high-resolution clock.
- **Build and size.** The sum of timed build commands covers the actual native
  Go `tsc` process, Copeland emission, and any publish or native link commands.
  The .NET lane includes restore and a Release framework-dependent publish.
  Toolchain installation, Perry runtime decompression, and fixture staging
  happen outside the build timer. Sizes count the application payload and
  exclude separately installed runtimes and .NET debug symbols.
- **Correctness.** Four known-answer cases validate an independent oracle.
  Every recorded result from every process is checked before timing is shown.
  A rejected build, wrong digest, crash, timeout, and malformed result remain
  visible. The workflow requires TypeScript 7 and both Copeland lanes to pass.
- **Runner.** Trials run sequentially on the same machine, with contender order
  rotated between trials. JSON contains raw values, the available build logs,
  commands and environment metadata. One VM is a sanity run. General
  comparisons need replication across independent runners.

TSPack resolves the locked compiler package and exposes the benchmark and
dashboard as declared run targets. This suite measures compilers and runtimes.
TypeScript 7's npm package uses platform-specific optional dependencies. A
package-manager experiment needs to report which files each tool actually
downloads and materializes before comparing time or disk use.
