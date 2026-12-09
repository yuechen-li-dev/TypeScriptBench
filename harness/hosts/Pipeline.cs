using System.Diagnostics;
using System.Globalization;
using Copeland.Generated;

int rows = int.Parse(args[0], CultureInfo.InvariantCulture);
int seed = int.Parse(args[1], CultureInfo.InvariantCulture);
int rounds = int.Parse(args[2], CultureInfo.InvariantCulture);
#if BENCH_BINARY
int[] input = Array.ConvertAll(File.ReadAllBytes(args[3]), value => (int)value);
#else
string input = File.ReadAllText(args[3]);
#endif

for (int round = 0; round < rounds; round++)
{
    long started = Stopwatch.GetTimestamp();
    int[] events = CopelandModule.Parse(input, rows);
    long parsed = Stopwatch.GetTimestamp();
    int[] groups = CopelandModule.Rollup(events, seed + round);
    long rolled = Stopwatch.GetTimestamp();
    int digest = CopelandModule.Rank(groups);
    long finished = Stopwatch.GetTimestamp();
    double parseMs = Stopwatch.GetElapsedTime(started, parsed).TotalMilliseconds;
    double rollupMs = Stopwatch.GetElapsedTime(parsed, rolled).TotalMilliseconds;
    double rankMs = Stopwatch.GetElapsedTime(rolled, finished).TotalMilliseconds;
    double totalMs = Stopwatch.GetElapsedTime(started, finished).TotalMilliseconds;
    Console.WriteLine(FormattableString.Invariant($"RESULT {digest} {totalMs} {parseMs} {rollupMs} {rankMs}"));
}
