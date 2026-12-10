# CSR multiply experiment

This branch runs a focused benchmark on six standard Ubuntu GitHub runners.
It builds the pinned Suite 04 TS7, Copeland scalar, and builtin programs
through the regular benchmark adapters. It also generates and compiles
handwritten four- and eight-vector Copeland kernels. The tiled kernels keep
vector-major input and output buffers and visit sparse entries in order for
each result. The benchmark checks each fixture against its independent
oracle and checks varied tail sizes against explicit expected outputs.

`*-on-*` samples time only the multiply. Both scalar loops consume buffers
from each decoder. The Copeland diagnostic adapts its parameter access so it
can take the TS7 decoder's buffers. Regular pipeline samples use the emitted
functions directly and time decode, multiply, and digest separately. Each
variant runs three times in fresh Node processes, on one high-resolution
timer. Early medians cover batches 9–16. Late medians cover batches 49–80.

The driver collects V8 optimization and deoptimization traces in separate
processes after timing. Each artifact includes the runner CPU, emitted
source, authored input, per-batch measurements, and traces.

For a local run, set `COPELAND_CLI_DLL` to the pinned CLI, run `tspack sync`,
and run `node tools/csr-multiply/run.mjs`. Use a fresh `CSR_PROBE_OUTPUT`
directory for each additional run.
