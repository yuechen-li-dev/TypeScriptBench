using System.Diagnostics;
using System.Globalization;
using Copeland.Generated;

int seed = int.Parse(args[1], CultureInfo.InvariantCulture);
int rounds = int.Parse(args[2], CultureInfo.InvariantCulture);
int[] bytes = Array.ConvertAll(File.ReadAllBytes(args[3]), value => (int)value);
int repetitions = int.Parse(args[4], CultureInfo.InvariantCulture);
var replay = CopelandModule.LoadCatalogReplay(bytes);
for (int round = 0; round < rounds; round++)
{
    long started = Stopwatch.GetTimestamp();
    int digest = CopelandModule.RunCatalogReplay(replay, seed + round, repetitions);
    double elapsed = Stopwatch.GetElapsedTime(started).TotalMilliseconds;
    Console.WriteLine(FormattableString.Invariant($"RESULT {digest} {elapsed} {elapsed}"));
}
