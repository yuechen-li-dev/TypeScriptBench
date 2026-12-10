using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using Copeland.Generated;

using var fixture = JsonDocument.Parse(File.ReadAllBytes(args[0]));
int slots = fixture.RootElement.GetProperty("slots").GetInt32();
int groups = fixture.RootElement.GetProperty("groups").GetInt32();
var catalog = CopelandModule.Create(slots, groups);
foreach (var item in fixture.RootElement.GetProperty("initial").EnumerateArray())
{
    CopelandModule.Upsert(catalog, item[0].GetInt32(), item[1].GetInt32(),
        item[2].GetInt32(), item[3].GetInt32());
}

var builder = WebApplication.CreateSlimBuilder();
builder.Logging.ClearProviders();
builder.WebHost.UseUrls("http://127.0.0.1:0");
await using var app = builder.Build();
app.Run(async context =>
{
    if (!HttpMethods.IsPost(context.Request.Method) || context.Request.Path != "/catalog")
    {
        context.Response.StatusCode = StatusCodes.Status404NotFound;
        return;
    }

    using var body = new MemoryStream();
    await context.Request.Body.CopyToAsync(body, context.RequestAborted);
    long started = Stopwatch.GetTimestamp();
    int[]? command;
    try
    {
        command = JsonSerializer.Deserialize<int[]>(body.GetBuffer().AsSpan(0, (int)body.Length));
    }
    catch (JsonException)
    {
        command = null;
    }
    if (command is not { Length: 5 } || !Valid(command, slots, groups))
    {
        context.Response.StatusCode = StatusCodes.Status400BadRequest;
        return;
    }

    var reply = CopelandModule.Dispatch(catalog, command[0], command[1], command[2], command[3], command[4]);
    byte[] bytes = JsonSerializer.SerializeToUtf8Bytes(reply);
    double elapsed = Stopwatch.GetElapsedTime(started).TotalMilliseconds;
    context.Response.ContentType = "application/json";
    context.Response.Headers["X-Bench-Handler-Ms"] = elapsed.ToString(CultureInfo.InvariantCulture);
    await context.Response.Body.WriteAsync(bytes, context.RequestAborted);
});

await app.StartAsync();
Console.WriteLine($"PORT {new Uri(app.Urls.Single()).Port}");
await app.WaitForShutdownAsync();

static bool Valid(int[] command, int slots, int groups)
{
    int op = command[0];
    int a = command[1];
    int b = command[2];
    int c = command[3];
    int d = command[4];
    if (op == 3)
    {
        return a >= 0 && a < groups && b >= 0 && b < slots && c is >= 0 and <= 31 && d is >= 1 and <= 12;
    }
    if (a < 0 || a >= slots)
    {
        return false;
    }
    if (op == 0)
    {
        return b >= 0 && b < groups && c is >= 0 and <= 31 && d is >= 1 and <= 1000;
    }
    return op is 1 or 2;
}
