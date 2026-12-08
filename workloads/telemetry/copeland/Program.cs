using System.Diagnostics;
using System.Globalization;

var rows = int.Parse(args[0], CultureInfo.InvariantCulture);
var seed = int.Parse(args[1], CultureInfo.InvariantCulture);
var rounds = int.Parse(args[2], CultureInfo.InvariantCulture);

for (var round = 0; round < rounds; round++)
{
    var started = Stopwatch.GetTimestamp();
    var digest = Copeland.Generated.CopelandModule.Telemetry(rows, seed + round);
    var elapsed = Stopwatch.GetElapsedTime(started);
    Console.WriteLine(FormattableString.Invariant($"RESULT {digest} {elapsed.TotalMilliseconds}"));
}
