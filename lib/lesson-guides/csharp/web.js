import { code as c } from '../code.js';

export default {
  'minimal-apis': {
    why: 'Minimal API 以 MapGet、MapPost 等方法，把網址直接對應到處理函式。參數會自動綁定：路徑中的同名參數取自網址，簡單型別其次取自 query，已註冊的服務由 DI 提供，複雜型別則從 JSON body 讀取。\n\n回傳值以 TypedResults 建立，並用 Results<Ok<T>, NotFound> 列出可能的回應，編譯器與 OpenAPI 文件都能得知。狀態碼要表達結果：200 成功、201 已建立並附上 Location、204 沒有內容、400 格式錯誤、404 找不到、409 衝突。\n\n相同前綴以 MapGroup 集中設定授權與篩選器。.NET 10 加入 AddValidation，會自動檢查參數與 DTO 上的 DataAnnotations。端點變多時，依功能拆成擴充方法，不要全部放在 Program.cs。\n\n本階段的範例會啟動真正的網站，再對自己送出請求並印出結果；正式程式只需要 app.Run()。',
    code: c`#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
using System.ComponentModel.DataAnnotations;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Http.HttpResults;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Services.AddSingleton<CourseStore>();
builder.Services.AddValidation();                       // 自動檢查 DTO
var app = builder.Build();
app.MapCourses();

app.Urls.Add("http://127.0.0.1:0");                     // 0 表示使用任一可用的連接埠
await app.StartAsync();                                 // 正式程式改用 app.Run()
using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };
await Show("GET 全部", http.GetAsync("/courses?minMinutes=40"));
await Show("GET 不存在", http.GetAsync("/courses/9"));
await Show("GET 編號不是數字", http.GetAsync("/courses/abc"));
await Show("POST 正確", http.PostAsJsonAsync("/courses", new { title = "LINQ", minutes = 45 }));
await Show("POST 錯誤", http.PostAsJsonAsync("/courses", new { title = "", minutes = 45 }));
await Show("POST 重複", http.PostAsJsonAsync("/courses", new { title = "linq", minutes = 30 }));
await Show("DELETE", http.DeleteAsync("/courses/1"));
await app.StopAsync();

static async Task Show(string title, Task<HttpResponseMessage> request)
{
    using HttpResponseMessage response = await request;
    string body = Regex.Unescape(await response.Content.ReadAsStringAsync());      // 把 \uXXXX 還原成中文
    Match errors = Regex.Match(body, "\"errors\":.*}(?=}|,)|\"detail\":\"[^\"]*\"");
    Console.WriteLine($"{title}：{(int)response.StatusCode} {(errors.Success ? errors.Value : body.StartsWith("{\"type\"") ? "" : body)} {response.Headers.Location?.AbsolutePath}".TrimEnd());
}

record Course(int Id, string Title, int Minutes);
public record CreateCourse([Required(ErrorMessage = "請輸入標題"), StringLength(50)] string Title, [Range(1, 600)] int Minutes);

static class CourseEndpoints
{
    public static void MapCourses(this IEndpointRouteBuilder routes)
    {
        RouteGroupBuilder group = routes.MapGroup("/courses").WithTags("Courses");
        group.MapGet("/", (CourseStore store, int minMinutes = 0) => store.All().Where(course => course.Minutes >= minMinutes));
        group.MapGet("/{id:int}", Find).WithName("FindCourse");
        group.MapPost("/", Create);
        group.MapDelete("/{id:int}", Results<NoContent, NotFound> (int id, CourseStore store) =>
            store.Remove(id) ? TypedResults.NoContent() : TypedResults.NotFound());
    }

    private static Results<Ok<Course>, NotFound> Find(int id, CourseStore store) =>
        store.Find(id) is { } course ? TypedResults.Ok(course) : TypedResults.NotFound();

    private static Results<CreatedAtRoute<Course>, ProblemHttpResult> Create(CreateCourse input, CourseStore store) =>
        store.TryAdd(input, out Course? course)
            ? TypedResults.CreatedAtRoute(course, "FindCourse", new { id = course!.Id })
            : TypedResults.Problem("課程名稱重複", statusCode: StatusCodes.Status409Conflict);
}

sealed class CourseStore                                // 練習用，重新啟動就會清空
{
    private readonly Lock gate = new();
    private readonly List<Course> courses = [new(1, "C#", 60), new(2, "Go", 30)];
    private int nextId = 3;

    public Course[] All() { lock (gate) return [.. courses]; }
    public Course? Find(int id) { lock (gate) return courses.Find(course => course.Id == id); }
    public bool Remove(int id) { lock (gate) return courses.RemoveAll(course => course.Id == id) > 0; }
    public bool TryAdd(CreateCourse input, out Course? course)
    {
        lock (gate)                                     // 檢查與新增必須在同一段鎖定內
        {
            course = null;
            if (courses.Exists(item => item.Title.Equals(input.Title, StringComparison.OrdinalIgnoreCase))) return false;
            courses.Add(course = new Course(nextId++, input.Title, input.Minutes));
            return true;
        }
    }
}`,
    out: 'GET 全部：200 [{"id":1,"title":"C#","minutes":60}]\nGET 不存在：404\nGET 編號不是數字：404\nPOST 正確：201 {"id":3,"title":"LINQ","minutes":45} /courses/3\nPOST 錯誤：400 "errors":{"Title":["請輸入標題"]}\nPOST 重複：409 "detail":"課程名稱重複"\nDELETE：204',
    walk: ['{id:int} 限制編號必須是整數，abc 不符合任何路由，因此是 404。', 'DTO 必須宣告為 public，AddValidation 才會檢查；驗證失敗時，處理函式完全不會執行。', 'CreatedAtRoute 依路由名稱產生 Location，修改網址時不必改程式。', '開發時加入 Microsoft.AspNetCore.OpenApi 套件，以 AddOpenApi 與 MapOpenApi 產生文件。'],
    traps: [['所有結果都回傳 200，錯誤寫在內容裡', '用戶端與監控都無法判斷。使用正確狀態碼。'], ['把資料庫實體直接當作 POST 的參數', '使用者可能修改不該改的欄位。建立專用的輸入 DTO。']],
    task: ['以 app.MapGet("/health", ...) 建立端點，回傳 TypedResults.Ok，內容為 new { status = "ok" }。', c`app.MapGet("/health", () => TypedResults.Ok(new { status = "ok" }));`, ['app.MapGet("/health"', 'TypedResults.Ok(', 'status = "ok"'], '沒有參數時，處理函式寫成 () =>。'],
    quiz: ['成功建立資源後，最合適的回應是什麼？', ['200，內容為空', '204，附上完整資料', '302，導向首頁', '201，並提供 Location'], 3, '201 表示已建立，Location 指出新資源的網址。'],
    test: { cases: ['查詢存在的課程得到 200 與正確內容。', '分頁參數省略時使用預設值，超過上限時拒絕。', '不存在的課程得到 404，格式錯誤不能變成 500。'], code: c`using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Xunit;

public sealed class CourseApiTests : IAsyncLifetime
{
    private WebApplication app = null!;
    private HttpClient http = null!;

    public async Task InitializeAsync()
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();                 // 不開啟連接埠，直接在記憶體中傳送請求
        app = builder.Build();
        string[] titles = ["C#", "LINQ", "Go"];
        app.MapGet("/courses/{id:int}", (int id) => id >= 1 && id <= titles.Length ? Results.Ok(new { id, title = titles[id - 1] }) : Results.NotFound());
        app.MapGet("/courses", (int size = 2) => size is < 1 or > 50 ? Results.BadRequest() : Results.Ok(titles.Take(size)));
        await app.StartAsync();
        http = app.GetTestClient();
    }

    public async Task DisposeAsync() => await app.DisposeAsync();

    private sealed record Course(int Id, string Title);

    [Fact]
    public async Task ReturnsCourse()
    {
        Assert.Equal(new Course(1, "C#"), await http.GetFromJsonAsync<Course>("/courses/1"));
    }

    [Fact]
    public async Task LimitsPageSize()
    {
        Assert.Equal(["C#", "LINQ"], (await http.GetFromJsonAsync<string[]>("/courses"))!);
        Assert.Equal(HttpStatusCode.BadRequest, (await http.GetAsync("/courses?size=51")).StatusCode);
    }

    [Theory]
    [InlineData("/courses/99", HttpStatusCode.NotFound)]
    [InlineData("/courses/abc", HttpStatusCode.NotFound)]
    [InlineData("/courses?size=abc", HttpStatusCode.BadRequest)]
    public async Task HandlesInvalidRequests(string url, HttpStatusCode expected)
    {
        Assert.Equal(expected, (await http.GetAsync(url)).StatusCode);
    }
}`, debug: '得到 404 時，先確認方法與網址，再檢查路由限制；得到 415 表示缺少 Content-Type: application/json。\n\n參數沒有值，檢查名稱是否與路徑或 query 相同，並以 [FromQuery]、[FromBody] 明確指定。', quiz: ['UseTestServer 有什麼好處？', ['可發布到正式環境', '自動產生資料庫', '經過真正的路由與綁定，但不必開啟連接埠', '略過所有 middleware'], 2, '測試涵蓋完整請求流程，又不受連接埠衝突影響。'] }
  },
  'controllers-validation': {
    why: 'Controller 以類別組織相關的 API，適合端點多、需要共用篩選器或既有 MVC 的專案。與 Minimal API 使用相同的管線，可以並存。\n\n加上 [ApiController] 後，會自動從適當來源綁定參數，並在 DataAnnotations 驗證失敗時直接回傳 400 與 ValidationProblemDetails，不必自行檢查 ModelState。\n\n驗證分三層：DTO 的 attribute 檢查格式；IValidatableObject 檢查跨欄位規則，例如結束不可早於開始；需要查詢資料庫的規則由服務檢查，失敗時回傳 409 等狀態碼。\n\n錯誤一律使用 Problem Details，用戶端就能以相同方式處理。數值欄位沒有傳送時會得到 0，要求必填應宣告 int? 並加上 [Required]，或使用 required 屬性。建立與修改通常需要不同的 DTO；控制器只處理 HTTP，業務邏輯交給服務。',
    code: c`#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
using System.ComponentModel.DataAnnotations;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Services.AddControllers();
builder.Services.AddSingleton<EventService>();
var app = builder.Build();
app.MapControllers();

app.Urls.Add("http://127.0.0.1:0");
await app.StartAsync();
using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };
await Show("建立", http.PostAsJsonAsync("/api/events", new { title = "工作坊", start = "2026-03-01", end = "2026-03-02", seats = 20 }));
await Show("缺少欄位", http.PostAsJsonAsync("/api/events", new { title = "工", start = "2026-03-01", end = "2026-03-02" }));
await Show("日期顛倒", http.PostAsJsonAsync("/api/events", new { title = "工作坊二", start = "2026-03-05", end = "2026-03-02", seats = 5 }));
await Show("名稱重複", http.PostAsJsonAsync("/api/events", new { title = "工作坊", start = "2026-03-01", end = "2026-03-02", seats = 5 }));
await Show("查詢", http.GetAsync("/api/events/1"));
await Show("查詢不存在", http.GetAsync("/api/events/8"));
await app.StopAsync();

static async Task Show(string title, Task<HttpResponseMessage> request)
{
    using HttpResponseMessage response = await request;
    JsonNode? body = JsonNode.Parse(await response.Content.ReadAsStringAsync());
    JsonNode? content = body?["errors"] ?? body?["detail"] ?? (response.IsSuccessStatusCode ? body : body?["title"]);
    Console.WriteLine($"{title}：{(int)response.StatusCode} {Regex.Unescape(content?.ToJsonString() ?? "")}");
}

public record EventDto(int Id, string Title, DateOnly Start, DateOnly End, int Seats);

public class CreateEvent : IValidatableObject
{
    [Required, StringLength(50, MinimumLength = 2, ErrorMessage = "標題需為 2 到 50 個字")]
    public required string Title { get; init; }
    public DateOnly Start { get; init; }
    public DateOnly End { get; init; }
    [Required(ErrorMessage = "請輸入名額"), Range(1, 500)]
    public int? Seats { get; init; }                    // 可為 null，才能分辨沒有傳送

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (End < Start) yield return new ValidationResult("結束日期不可早於開始日期", [nameof(End)]);
    }
}

[ApiController]
[Route("api/events")]
public class EventsController(EventService service) : ControllerBase
{
    [HttpGet("{id:int}")]
    public ActionResult<EventDto> Get(int id) => service.Find(id) is { } item ? item : NotFound();

    [HttpPost]
    [ProducesResponseType<EventDto>(StatusCodes.Status201Created)]
    [ProducesResponseType<ProblemDetails>(StatusCodes.Status409Conflict)]
    public ActionResult<EventDto> Create(CreateEvent input)
    {
        if (service.Create(input) is not { } created)
        {
            return Problem("活動名稱重複", statusCode: StatusCodes.Status409Conflict);
        }
        return CreatedAtAction(nameof(Get), new { id = created.Id }, created);
    }
}

public class EventService
{
    private readonly Lock gate = new();
    private readonly List<EventDto> items = [];
    public EventDto? Find(int id) { lock (gate) return items.Find(item => item.Id == id); }
    public EventDto? Create(CreateEvent input)
    {
        lock (gate)
        {
            if (items.Exists(item => item.Title == input.Title)) return null;
            var created = new EventDto(items.Count + 1, input.Title, input.Start, input.End, input.Seats!.Value);
            items.Add(created);
            return created;
        }
    }
}`,
    out: '建立：201 {"id":1,"title":"工作坊","start":"2026-03-01","end":"2026-03-02","seats":20}\n缺少欄位：400 {"Seats":["請輸入名額"],"Title":["標題需為 2 到 50 個字"]}\n日期顛倒：400 {"End":["結束日期不可早於開始日期"]}\n名稱重複：409 "活動名稱重複"\n查詢：200 {"id":1,"title":"工作坊","start":"2026-03-01","end":"2026-03-02","seats":20}\n查詢不存在：404 "Not Found"',
    walk: ['一次回傳所有欄位錯誤，使用者不必逐項重試。', '跨欄位規則在個別欄位都正確後才執行。', '名稱是否重複需要資料，因此由服務檢查並回傳 409。', 'ActionResult<EventDto> 可以直接回傳資料，也能回傳 NotFound 等結果。'],
    traps: [['int Seats 沒有傳送時變成 0，錯誤訊息令人困惑', '改為 int? 並加上 [Required]。'], ['每個 action 都重複檢查 ModelState.IsValid', '加上 [ApiController] 就會自動處理。']],
    task: ['建立 class CreateCourse：public required string Title 加上 [Required, StringLength(50)]；public int? Minutes 加上 [Required, Range(1, 600)]。屬性皆使用 get; init;。', c`using System.ComponentModel.DataAnnotations;

class CreateCourse
{
    [Required, StringLength(50)]
    public required string Title { get; init; }

    [Required, Range(1, 600)]
    public int? Minutes { get; init; }
}`, ['[Required, StringLength(50)]', 'public required string Title { get; init; }', '[Required, Range(1, 600)]', 'public int? Minutes { get; init; }'], 'Minutes 使用 int?，才能發現沒有傳送。'],
    quiz: ['「結束日期不可早於開始日期」適合放在哪裡？', ['[Range]', 'IValidatableObject.Validate', '路由限制', 'CSS'], 1, '這項規則需要同時讀取兩個欄位。'],
    test: { cases: ['正確資料沒有任何錯誤。', '開始與結束在同一天、名額剛好為上下限。', '缺少欄位與日期顛倒，要指出正確的欄位名稱。'], code: c`using System.ComponentModel.DataAnnotations;
using Xunit;

public class CreateEvent : IValidatableObject
{
    [Required, StringLength(50, MinimumLength = 2)] public string? Title { get; init; }
    [Required, Range(1, 500)] public int? Seats { get; init; }
    public DateOnly Start { get; init; } = new(2026, 3, 1);
    public DateOnly End { get; init; } = new(2026, 3, 1);

    public IEnumerable<ValidationResult> Validate(ValidationContext context)
    {
        if (End < Start) yield return new ValidationResult("日期顛倒", [nameof(End)]);
    }
}

public class CreateEventTests
{
    private static string[] InvalidFields(CreateEvent input)
    {
        var results = new List<ValidationResult>();
        Validator.TryValidateObject(input, new ValidationContext(input), results, validateAllProperties: true);
        return results.SelectMany(result => result.MemberNames).Order().ToArray();
    }

    [Fact]
    public void AcceptsValidInput()
    {
        Assert.Empty(InvalidFields(new CreateEvent { Title = "工作坊", Seats = 20, End = new(2026, 3, 2) }));
    }

    [Theory]
    [InlineData(1, true)]
    [InlineData(500, true)]
    [InlineData(0, false)]
    [InlineData(501, false)]
    public void ChecksSeatLimits(int seats, bool valid)
    {
        Assert.Equal(valid, InvalidFields(new CreateEvent { Title = "活動", Seats = seats }).Length == 0);
    }

    [Fact]
    public void ReportsFields()
    {
        Assert.Equal(["Seats", "Title"], InvalidFields(new CreateEvent()));
        Assert.Equal(["End"], InvalidFields(new CreateEvent { Title = "活動", Seats = 1, End = new(2026, 2, 28) }));
    }
}`, debug: 'attribute 沒有作用時，確認類別有 [ApiController]，且參數是 DTO 而不是 JsonElement。\n\n以 record 的主要建構子參數定義 DTO 時，attribute 直接寫在參數上，不要加上 property:，否則 MVC 會拋出例外。', quiz: ['TryValidateObject 為什麼要設定 validateAllProperties: true？', ['加快檢查', '轉換 JSON', '忽略必填欄位', '預設只檢查 [Required]，其他規則不會執行'], 3, '忘記設定時，Range 與 StringLength 會被略過。'] }
  },
  'middleware-errors': {
    why: '每個請求依序經過一連串 middleware，回應再以相反順序返回，形成管線。每個 middleware 可以在 next 之前與之後做事，也可以不呼叫 next 直接回應。\n\n順序會改變行為：例外處理放在最前面，才能攔截後面的所有錯誤；接著是 HTTPS、靜態檔、路由、CORS、驗證（Authentication）、授權（Authorization），最後才是端點。\n\n未預期的例外由 IExceptionHandler 集中處理：伺服器記錄完整內容，使用者只看到一般訊息與追蹤編號，不可洩漏 SQL、路徑或堆疊。可預期的錯誤，例如找不到資料，應直接回傳對應結果，不必拋出例外。\n\nMiddleware 實例通常只建立一次，因此不能在建構子注入 Scoped 服務，要放在 InvokeAsync 的參數。回應開始傳送後，就不能再修改狀態碼與標頭。',
    code: c`#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Diagnostics;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
var logs = new List<string>();
builder.Services.AddSingleton(logs);
builder.Services.AddProblemDetails(options => options.CustomizeProblemDetails = context =>
    context.ProblemDetails.Extensions["requestId"] = context.HttpContext.Items["RequestId"]);
builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
var app = builder.Build();

app.UseMiddleware<RequestIdMiddleware>();               // 最外層，所有紀錄都有編號
app.UseExceptionHandler();                              // 攔截後面的例外
app.UseStatusCodePages();                               // 讓空白的 404 也使用 Problem Details
app.Use(async (context, next) =>
{
    if (context.Request.Headers["X-Maintenance"] == "on")
    {
        context.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
        return;                                         // 不呼叫 next，後面不會執行
    }
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    await next(context);
});
app.MapGet("/ok", () => "完成");
app.MapGet("/stock", string () => throw new OutOfStockException("C# 課程"));
app.MapGet("/crash", string () => throw new InvalidOperationException("db.internal 連線失敗"));

app.Urls.Add("http://127.0.0.1:0");
await app.StartAsync();
using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };
int number = 0;
foreach (string path in new[] { "/ok", "/stock", "/crash", "/none" }) await Show(path);
http.DefaultRequestHeaders.Add("X-Maintenance", "on");
await Show("/ok");
await app.StopAsync();
Console.WriteLine(string.Join("\n", logs));

async Task Show(string path)
{
    using var request = new HttpRequestMessage(HttpMethod.Get, path);
    request.Headers.Add("X-Request-Id", $"r{++number}");
    using HttpResponseMessage response = await http.SendAsync(request);
    string text = await response.Content.ReadAsStringAsync();
    if (text.StartsWith('{'))
    {
        JsonNode body = JsonNode.Parse(text)!;
        text = Regex.Unescape($"{body["title"]} / {body["detail"]} / {body["requestId"]}");
    }
    Console.WriteLine($"{path} {(int)response.StatusCode} {text} [{response.Headers.GetValues("X-Request-Id").Single()}]");
}

sealed class OutOfStockException(string title) : Exception($"{title}已額滿");

sealed partial class RequestIdMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context, List<string> logs)          // Scoped 服務也放在這裡
    {
        string? received = context.Request.Headers["X-Request-Id"];
        string id = received is not null && Safe().IsMatch(received) ? received : Guid.NewGuid().ToString("N");
        context.Items["RequestId"] = id;
        context.Response.OnStarting(() => { context.Response.Headers["X-Request-Id"] = id; return Task.CompletedTask; });
        await next(context);
        lock (logs) logs.Add($"{id} {context.Request.Path} {context.Response.StatusCode}");
    }

    [GeneratedRegex("^[A-Za-z0-9-]{1,40}$")]
    private static partial Regex Safe();
}

sealed class GlobalExceptionHandler(IProblemDetailsService problems, List<string> logs) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception error, CancellationToken cancellationToken)
    {
        (int status, string? detail) = error switch
        {
            OutOfStockException => (StatusCodes.Status409Conflict, error.Message),
            _ => (StatusCodes.Status500InternalServerError, "系統忙碌，請稍後再試")
        };
        if (status == 500) lock (logs) logs.Add($"錯誤 {context.Items["RequestId"]}：{error.Message}");
        context.Response.StatusCode = status;
        return await problems.TryWriteAsync(new ProblemDetailsContext { HttpContext = context, ProblemDetails = { Status = status, Detail = detail } });
    }
}`,
    out: '/ok 200 完成 [r1]\n/stock 409 Conflict / C# 課程已額滿 / r2 [r2]\n/crash 500 An error occurred while processing your request. / 系統忙碌，請稍後再試 / r3 [r3]\n/none 404 Not Found /  / r4 [r4]\n/ok 503 Service Unavailable /  / r5 [r5]\nr1 /ok 200\nr2 /stock 409\n錯誤 r3：db.internal 連線失敗\nr3 /crash 500\nr4 /none 404\nr5 /ok 503',
    walk: ['使用者看到追蹤編號，管理者可用它找到完整錯誤。', '內部主機名稱只留在日誌，沒有出現在回應。', '外部傳入的編號要先驗證，避免在日誌注入換行。', '維護模式提早結束，端點完全沒有執行。'],
    traps: [['把 UseExceptionHandler 放在最後，前面的錯誤沒有被處理', '放在管線最前面附近。'], ['在 await next(context) 之後修改標頭，出現 Headers are read-only', '回應已經開始。使用 Response.OnStarting。']],
    task: ['以 app.Use 加入 middleware：先呼叫 await next(context)，再於狀態碼大於或等於 500 時以 app.Logger.LogError 記錄 "失敗 {Path}" 與 context.Request.Path。', c`app.Use(async (context, next) =>
{
    await next(context);
    if (context.Response.StatusCode >= 500)
    {
        app.Logger.LogError("失敗 {Path}", context.Request.Path);
    }
});`, ['app.Use(async (context, next) =>', 'await next(context)', 'context.Response.StatusCode >= 500', 'app.Logger.LogError("失敗 {Path}", context.Request.Path)'], '狀態碼要等後面的管線完成後才能判斷。'],
    quiz: ['middleware 沒有呼叫 next，會發生什麼事？', ['請求在此結束，後面不會執行', '自動呼叫下一個', '伺服器停止', '拋出編譯錯誤'], 0, '這稱為短路，適合快取命中、拒絕存取與維護模式。'],
    test: { cases: ['正常請求加上標頭並取得內容。', '沒有提供或提供不合法的編號時，自動產生新的。', '例外轉成 500，且內容不包含內部訊息。'], code: c`using System.Net;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Xunit;

public sealed class PipelineTests : IAsyncLifetime
{
    private WebApplication app = null!;
    private HttpClient http = null!;

    public async Task InitializeAsync()
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        app = builder.Build();
        app.Use(async (context, next) =>
        {
            string? received = context.Request.Headers["X-Request-Id"];
            string id = received is { Length: > 0 and <= 20 } && received.All(char.IsAsciiLetterOrDigit) ? received : Guid.NewGuid().ToString("N");
            context.Response.OnStarting(() => { context.Response.Headers["X-Request-Id"] = id; return Task.CompletedTask; });
            await next(context);
        });
        app.UseExceptionHandler(branch => branch.Run(context => context.Response.WriteAsync("系統忙碌")));
        app.MapGet("/ok", () => "完成");
        app.MapGet("/crash", string () => throw new InvalidOperationException("secret"));
        await app.StartAsync();
        http = app.GetTestClient();
    }

    public async Task DisposeAsync() => await app.DisposeAsync();

    private async Task<(HttpResponseMessage Response, string Id)> Send(string path, string? id = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, path);
        if (id is not null) request.Headers.TryAddWithoutValidation("X-Request-Id", id);
        var response = await http.SendAsync(request);
        return (response, response.Headers.GetValues("X-Request-Id").Single());
    }

    [Fact]
    public async Task KeepsRequestId()
    {
        var (response, id) = await Send("/ok", "abc123");
        Assert.Equal("完成", await response.Content.ReadAsStringAsync());
        Assert.Equal("abc123", id);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("bad id!")]
    [InlineData("aaaaaaaaaaaaaaaaaaaaaaaaa")]
    public async Task ReplacesInvalidId(string? sent)
    {
        var (_, id) = await Send("/ok", sent);
        Assert.Equal(32, id.Length);
    }

    [Fact]
    public async Task HidesInternalError()
    {
        var (response, id) = await Send("/crash", "abc");
        Assert.Equal(HttpStatusCode.InternalServerError, response.StatusCode);
        Assert.Equal("系統忙碌", await response.Content.ReadAsStringAsync());
        Assert.Equal("abc", id);
    }
}`, debug: '功能完全沒有執行時，先列出 Program.cs 的 middleware 順序，確認前面沒有提早結束。\n\n取得使用者回報的編號後，用它搜尋日誌；沒有結果時，檢查請求是否在代理就已失敗。', quiz: ['為什麼不把例外的 Message 回傳給使用者？', ['訊息一定是英文', '會讓回應太短', '瀏覽器不能顯示', '可能包含連線、路徑等內部資訊'], 3, '詳細內容只留在伺服器日誌，使用者以追蹤編號回報。'] }
  },
  'identity-security': {
    why: '驗證（Authentication）確認你是誰，授權（Authorization）決定能做什麼。沒有登入回傳 401，已登入但權限不足回傳 403。\n\n瀏覽器網站適合使用加密的 Cookie，並設定 HttpOnly、Secure 與 SameSite；手機或其他服務呼叫 API 時使用短效的 JWT。一般專案直接使用 ASP.NET Core Identity，它已處理密碼雜湊、鎖定、兩步驟驗證與重設密碼，不要自行設計。\n\nClaims 是關於使用者的敘述，例如編號與角色。規則以 Policy 命名並集中管理。與特定資料有關的權限，例如「只能修改自己的筆記」，必須在取得資料後以 IAuthorizationService 檢查。\n\n以 FallbackPolicy 要求預設都要登入，公開的端點再標示 AllowAnonymous，忘記設定時就不會外洩。登入錯誤一律使用相同訊息，並限制嘗試次數。使用 Cookie 的寫入操作還要防範 CSRF。',
    code: c`#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
using System.Net.Http.Json;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Services.AddSingleton<Users>();
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
{
    options.Cookie.HttpOnly = true;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;               // 正式環境使用 Always
    options.ExpireTimeSpan = TimeSpan.FromHours(2);
    options.Events.OnRedirectToLogin = context => { context.Response.StatusCode = 401; return Task.CompletedTask; };
    options.Events.OnRedirectToAccessDenied = context => { context.Response.StatusCode = 403; return Task.CompletedTask; };
});
builder.Services.AddSingleton<IAuthorizationHandler, NoteOwnerHandler>();
builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build())      // 預設都要登入
    .AddPolicy("Teacher", policy => policy.RequireRole("teacher"))
    .AddPolicy("EditNote", policy => policy.AddRequirements(new NoteOwner()));

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();

var notes = new Dictionary<int, Note> { [1] = new(1, "amy", "Amy 的筆記"), [2] = new(2, "bob", "Bob 的筆記") };
app.MapPost("/login", async (LoginInput input, Users users, HttpContext context) =>
{
    if (users.Verify(input.Name, input.Password) is not { } role) return Results.Problem("帳號或密碼錯誤", statusCode: 401);
    var identity = new ClaimsIdentity([new(ClaimTypes.Name, input.Name), new(ClaimTypes.Role, role)], CookieAuthenticationDefaults.AuthenticationScheme);
    await context.SignInAsync(new ClaimsPrincipal(identity));
    return Results.NoContent();
}).AllowAnonymous();
app.MapGet("/me", (ClaimsPrincipal user) => user.Identity!.Name);
app.MapGet("/reports", () => "成績報表").RequireAuthorization("Teacher");
app.MapPut("/notes/{id:int}", async (int id, ClaimsPrincipal user, IAuthorizationService authorization) =>
{
    if (!notes.TryGetValue(id, out Note? note)) return Results.NotFound();
    AuthorizationResult result = await authorization.AuthorizeAsync(user, note, "EditNote");
    return result.Succeeded ? Results.Ok("已更新") : Results.Forbid();
});
app.MapPost("/logout", async (HttpContext context) => { await context.SignOutAsync(); return Results.NoContent(); });

app.Urls.Add("http://127.0.0.1:0");
await app.StartAsync();
using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };          // 預設會保存 Cookie
await Show("未登入", http.GetAsync("/me"));
await Show("錯誤密碼", http.PostAsJsonAsync("/login", new LoginInput("amy", "wrong")));
await Show("帳號不存在", http.PostAsJsonAsync("/login", new LoginInput("nobody", "wrong")));
await Show("登入", http.PostAsJsonAsync("/login", new LoginInput("amy", "demo-Pass-1")));
await Show("我的資料", http.GetAsync("/me"));
await Show("教師報表", http.GetAsync("/reports"));
await Show("修改自己的筆記", http.PutAsync("/notes/1", null));
await Show("修改別人的筆記", http.PutAsync("/notes/2", null));
await Show("登出", http.PostAsync("/logout", null));
await Show("登出後", http.GetAsync("/me"));
await app.StopAsync();

static async Task Show(string title, Task<HttpResponseMessage> request)
{
    using HttpResponseMessage response = await request;
    string cookie = response.Headers.TryGetValues("Set-Cookie", out var values) && title == "登入" ? $"HttpOnly：{values.First().Contains("httponly")}" : "";
    string body = response.IsSuccessStatusCode ? await response.Content.ReadAsStringAsync() : "";
    Console.WriteLine($"{title} {(int)response.StatusCode} {System.Text.RegularExpressions.Regex.Unescape(body)}{cookie}".TrimEnd());
}

record LoginInput(string Name, string Password);
record Note(int Id, string Owner, string Text);

sealed class NoteOwner : IAuthorizationRequirement;
sealed class NoteOwnerHandler : AuthorizationHandler<NoteOwner, Note>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext context, NoteOwner requirement, Note note)
    {
        if (context.User.Identity?.Name == note.Owner || context.User.IsInRole("admin")) context.Succeed(requirement);
        return Task.CompletedTask;
    }
}

sealed class Users
{
    private readonly PasswordHasher<string> hasher = new();
    private readonly Dictionary<string, (string Hash, string Role)> users;
    private readonly string dummy;

    public Users()
    {
        users = new() { ["amy"] = (hasher.HashPassword("amy", "demo-Pass-1"), "student") };      // 練習帳號
        dummy = hasher.HashPassword("", Guid.NewGuid().ToString());
    }

    public string? Verify(string name, string password)
    {
        bool exists = users.TryGetValue(name, out var user);
        var result = hasher.VerifyHashedPassword(name, exists ? user.Hash : dummy, password);    // 帳號不存在也花相同時間
        return exists && result != PasswordVerificationResult.Failed ? user.Role : null;
    }
}`,
    out: '未登入 401\n錯誤密碼 401\n帳號不存在 401\n登入 204 HttpOnly：True\n我的資料 200 amy\n教師報表 403\n修改自己的筆記 200 "已更新"\n修改別人的筆記 403\n登出 204\n登出後 401',
    walk: ['錯誤密碼與不存在的帳號結果相同，攻擊者無法探測帳號。', '一般角色以 Policy 檢查；筆記擁有者則需要先取得資料。', 'FallbackPolicy 讓 /me 不必另外標示也受到保護。', '範例帳號寫在程式中只供練習，正式專案使用 Identity 與資料庫。'],
    traps: [['UseAuthorization 放在 UseAuthentication 之前', '授權時還不知道使用者是誰，全部變成 401。'], ['把 JWT 存進 localStorage', 'XSS 就能取走。瀏覽器網站優先使用 HttpOnly Cookie。']],
    task: ['以 app.MapGet("/admin", ...) 建立端點，回傳 "管理首頁"，並以 RequireAuthorization 要求名稱為 "AdminOnly" 的 policy。', c`app.MapGet("/admin", () => "管理首頁").RequireAuthorization("AdminOnly");`, ['app.MapGet("/admin"', '"管理首頁"', '.RequireAuthorization("AdminOnly")'], 'RequireAuthorization 接在 MapGet 後面。'],
    quiz: ['已登入的學生開啟教師專用報表，應回傳什麼？', ['401', '403', '500', '200 空白內容'], 1, '身分已經確認，但權限不足。'],
    test: { cases: ['擁有者可以修改自己的資料。', '管理員可以修改任何人的資料。', '其他使用者與沒有登入的人都不能修改。'], code: c`using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

public sealed record Note(string OwnerId);
public sealed class NoteOwner : IAuthorizationRequirement;
public sealed class NoteOwnerHandler : AuthorizationHandler<NoteOwner, Note>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext context, NoteOwner requirement, Note note)
    {
        string? id = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
        if ((id is not null && id == note.OwnerId) || context.User.IsInRole("admin")) context.Succeed(requirement);
        return Task.CompletedTask;
    }
}

public sealed class NoteAuthorizationTests : IDisposable
{
    private readonly ServiceProvider provider = new ServiceCollection().AddLogging()
        .AddAuthorizationCore(options => options.AddPolicy("EditNote", policy => policy.RequireAuthenticatedUser().AddRequirements(new NoteOwner())))
        .AddSingleton<IAuthorizationHandler, NoteOwnerHandler>().BuildServiceProvider();

    public void Dispose() => provider.Dispose();

    private async Task<bool> CanEdit(string? id, string role = "student", bool signedIn = true)
    {
        var claims = new List<Claim> { new(ClaimTypes.Role, role) };
        if (id is not null) claims.Add(new(ClaimTypes.NameIdentifier, id));
        var user = new ClaimsPrincipal(new ClaimsIdentity(claims, signedIn ? "test" : null));
        return (await provider.GetRequiredService<IAuthorizationService>().AuthorizeAsync(user, new Note("u1"), "EditNote")).Succeeded;
    }

    [Fact]
    public async Task OwnerCanEdit()
    {
        Assert.True(await CanEdit("u1"));
    }

    [Fact]
    public async Task AdminCanEdit()
    {
        Assert.True(await CanEdit("u9", "admin"));
    }

    [Fact]
    public async Task OthersCannotEdit()
    {
        Assert.False(await CanEdit("u2"));
        Assert.False(await CanEdit(null));
        Assert.False(await CanEdit("u1", signedIn: false));
    }
}`, debug: '一直得到 401 時，先看瀏覽器是否送出 Cookie，再檢查 Secure、SameSite 與網域。部署多台主機時，需要共用 Data Protection 金鑰，否則其他主機無法解密。\n\n一直得到 403，記錄使用者的 claims，角色的 claim 名稱可能不同。', quiz: ['為什麼測試要包含「有正確編號但未登入」的情況？', ['確認規則真的要求已通過驗證', '增加資料量', '避免建立服務', 'Claims 不能包含編號'], 0, '只有經過驗證的身分才可信，光有 claim 不夠。'] }
  },
  'ef-core': {
    why: 'EF Core 把資料表對應成類別，並將 LINQ 轉成 SQL。DbContext 代表一次工作：追蹤讀取的物件，並在 SaveChangesAsync 時把變更放進同一個交易。它不是執行緒安全的，每個請求使用自己的一個。\n\n查詢效能的重點：只讀取需要的欄位（Select 投影）；純顯示時使用 AsNoTracking；在資料庫篩選與分頁，不要先 ToList；避免 N+1，也就是列表的每一筆又各查一次，改用投影或 Include。固定排序後才能分頁。\n\nLINQ 的變數會變成參數，因此能防止 SQL injection；需要原生 SQL 時使用 FromSql 的插值寫法，不要自行串接文字。\n\n長度、必填與唯一等限制要同時建立在資料庫，因為程式檢查無法阻擋同時寫入。大量更新使用 ExecuteUpdateAsync，不必逐筆載入。開發時記錄 SQL，確認實際執行的內容。',
    code: c`#:package Microsoft.EntityFrameworkCore.Sqlite@10.0.*
#:property PublishAot=false
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

var sql = new List<string>();
await using var connection = new SqliteConnection("Data Source=:memory:");
await connection.OpenAsync();                            // 記憶體資料庫在連線關閉後就會消失
SchoolContext Open() => new(new DbContextOptionsBuilder<SchoolContext>().UseSqlite(connection)
    .LogTo(text => { if (text.Contains("SELECT")) sql.Add(text); }, [Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.CommandExecuted]).Options);

await using (var db = Open())
{
    await db.Database.EnsureCreatedAsync();              // 練習用，正式專案使用 migration
    db.Courses.AddRange(
        new Course { Title = "C#", Minutes = 60, Students = { new() { Name = "Amy" }, new() { Name = "Bob" } } },
        new Course { Title = "LINQ", Minutes = 45, Students = { new() { Name = "Cat" } } },
        new Course { Title = "EF Core", Minutes = 90 });
    Console.WriteLine($"新增 {await db.SaveChangesAsync()} 筆");
}

await using (var db = Open())
{
    sql.Clear();
    string word = "' OR 1=1 --";
    Console.WriteLine($"惡意文字找到 {await db.Courses.CountAsync(course => course.Title == word)} 筆");

    var list = await db.Courses.AsNoTracking()
        .Where(course => course.Minutes >= 45)
        .OrderByDescending(course => course.Minutes).ThenBy(course => course.Id)
        .Skip(0).Take(2)
        .Select(course => new CourseSummary(course.Id, course.Title, course.Students.Count))
        .ToListAsync();
    Console.WriteLine($"{string.Join(" ", list)}，共 {sql.Count} 次查詢");

    sql.Clear();
    foreach (Course course in await db.Courses.ToListAsync())
    {
        await db.Entry(course).Collection(item => item.Students).LoadAsync();                // N+1，不要這樣寫
    }
    int slow = sql.Count;
    sql.Clear();
    var included = await Open().Courses.Include(course => course.Students).ToListAsync();
    Console.WriteLine($"逐筆載入 {slow} 次，Include {sql.Count} 次，學生 {included.Sum(course => course.Students.Count)} 人");
}

await using (var db = Open())
{
    Course course = await db.Courses.SingleAsync(item => item.Title == "C#");
    course.Minutes = 75;                                 // 由追蹤器發現變更
    Console.WriteLine($"{db.Entry(course).State} {await db.SaveChangesAsync()}");
    int updated = await db.Courses.Where(item => item.Minutes < 50).ExecuteUpdateAsync(set => set.SetProperty(item => item.Minutes, item => item.Minutes + 5));
    Console.WriteLine($"直接更新 {updated} 筆");

    db.Courses.Add(new Course { Title = "C#", Minutes = 10 });
    try
    {
        await db.SaveChangesAsync();
    }
    catch (DbUpdateException error) when (error.InnerException is SqliteException { SqliteErrorCode: 19 })
    {
        Console.WriteLine("課程名稱重複");
    }
}

record CourseSummary(int Id, string Title, int Students) { public override string ToString() => $"{Title}({Students})"; }

class Course
{
    public int Id { get; set; }
    public required string Title { get; set; }
    public int Minutes { get; set; }
    public List<Student> Students { get; } = [];
}
class Student
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public int CourseId { get; set; }
}
class SchoolContext(DbContextOptions<SchoolContext> options) : DbContext(options)
{
    public DbSet<Course> Courses => Set<Course>();

    protected override void OnModelCreating(ModelBuilder model) => model.Entity<Course>(course =>
    {
        course.Property(item => item.Title).HasMaxLength(50);
        course.HasIndex(item => item.Title).IsUnique();
        course.HasMany(item => item.Students).WithOne().HasForeignKey(student => student.CourseId).OnDelete(DeleteBehavior.Cascade);
    });
}`,
    out: '新增 6 筆\n惡意文字找到 0 筆\nEF Core(0) C#(2)，共 2 次查詢\n逐筆載入 4 次，Include 1 次，學生 3 人\nModified 1\n直接更新 1 筆\n課程名稱重複',
    walk: ['兩次查詢分別是 Count 與列表；列表的學生人數由同一段 SQL 計算。', '3 門課逐筆載入需要 1 + 3 次，資料越多越慢。', '修改已追蹤的物件後，只會更新改變的欄位。', '唯一限制由資料庫執行，兩人同時新增也只有一人成功。'],
    traps: [['先呼叫 ToListAsync 再 Where，整張表都被載入', '把條件放在 ToListAsync 之前。'], ['把 DbContext 註冊為 Singleton', '會造成同時操作錯誤，追蹤的資料也越來越多。使用 AddDbContext。']],
    task: ['寫 static Task<List<string>> TitlesAsync(SchoolContext db, int page)：不追蹤，依 Id 排序，每頁 20 筆（page 從 1 開始），只選取 Title，並以 ToListAsync 執行。', c`static Task<List<string>> TitlesAsync(SchoolContext db, int page)
{
    return db.Courses
        .AsNoTracking()
        .OrderBy(course => course.Id)
        .Skip((page - 1) * 20)
        .Take(20)
        .Select(course => course.Title)
        .ToListAsync();
}`, ['.AsNoTracking()', '.OrderBy(course => course.Id)', '.Skip((page - 1) * 20)', '.Take(20)', '.Select(course => course.Title)', '.ToListAsync()'], '先排序，再 Skip 與 Take。'],
    quiz: ['列表有 100 筆，每筆又各查詢一次關聯資料，這個問題稱為什麼？', ['死結', '快取穿透', 'N+1 查詢', '髒讀'], 2, '總共會執行 101 次查詢，應改用投影或 Include。'],
    test: { cases: ['查詢結果正確排序並計算關聯數量。', '頁數超過範圍時得到空清單，沒有學生的課程為 0。', '重複名稱必須由資料庫拒絕，原本資料不變。'], code: c`using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

public class Course { public int Id { get; set; } public required string Title { get; set; } public List<Student> Students { get; } = []; }
public class Student { public int Id { get; set; } public required string Name { get; set; } }
public class SchoolContext(DbContextOptions<SchoolContext> options) : DbContext(options)
{
    public DbSet<Course> Courses => Set<Course>();
    protected override void OnModelCreating(ModelBuilder model) => model.Entity<Course>().HasIndex(course => course.Title).IsUnique();

    public Task<List<string>> PageAsync(int page, int size) => Courses.AsNoTracking().OrderBy(course => course.Title)
        .Skip((page - 1) * size).Take(size).Select(course => course.Title + ":" + course.Students.Count).ToListAsync();
}

public sealed class SchoolContextTests : IAsyncLifetime
{
    private readonly SqliteConnection connection = new("Data Source=:memory:");
    private SchoolContext Open() => new(new DbContextOptionsBuilder<SchoolContext>().UseSqlite(connection).Options);

    public async Task InitializeAsync()
    {
        await connection.OpenAsync();
        await using var db = Open();
        await db.Database.EnsureCreatedAsync();
        db.AddRange(new Course { Title = "LINQ", Students = { new() { Name = "Amy" } } }, new Course { Title = "C#" });
        await db.SaveChangesAsync();
    }

    public async Task DisposeAsync() => await connection.DisposeAsync();

    [Fact]
    public async Task ReturnsPage()
    {
        await using var db = Open();
        Assert.Equal(["C#:0", "LINQ:1"], await db.PageAsync(1, 10));
    }

    [Fact]
    public async Task ReturnsEmptyPage()
    {
        await using var db = Open();
        Assert.Equal(["LINQ:1"], await db.PageAsync(2, 1));
        Assert.Empty(await db.PageAsync(3, 1));
    }

    [Fact]
    public async Task RejectsDuplicateTitle()
    {
        await using (var db = Open())
        {
            db.Add(new Course { Title = "C#" });
            await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        }
        await using var check = Open();
        Assert.Equal(2, await check.Courses.CountAsync());
    }
}`, debug: '結果或速度不如預期時，以 ToQueryString() 或 LogTo 查看 SQL，再到資料庫執行 EXPLAIN。\n\n出現 could not be translated，代表條件呼叫了資料庫不認識的 C# 方法；改寫條件，或先在資料庫縮小範圍再於記憶體處理。', quiz: ['為什麼測試使用 SQLite，而不是 EF Core 的 InMemory 提供者？', ['SQLite 會檢查唯一與外鍵，行為較接近真實資料庫', 'InMemory 不能新增資料', 'SQLite 不需要資料表', 'InMemory 一定較慢'], 0, 'InMemory 不執行 SQL 與關聯限制；最接近的方式仍是使用與正式環境相同的資料庫。'] }
  },
  'migrations-transactions': {
    why: 'Migration 把資料表的變更保存成程式，與原始碼一起審查並依序套用。以 dotnet ef migrations add 名稱 產生，檢查內容後再套用。正式環境建議產生 SQL 或 migration bundle，由部署流程執行一次，不要讓多台主機在啟動時同時更新。\n\n部署期間新舊程式會同時存在，因此變更要能相容：先新增可為空的欄位，部署會寫入新欄位的程式，補齊舊資料，最後才移除舊欄位。更名等同刪除加新增，要分階段進行。先備份，並用接近正式的資料量測試時間。\n\n多個寫入必須一起成功或失敗時使用交易；一次 SaveChanges 已經是一個交易。\n\n兩人同時編輯時，使用 concurrency token：更新時檢查版本，不符就拋出 DbUpdateConcurrencyException，再由使用者決定。扣除名額這類操作，使用帶條件的單一 UPDATE 最可靠。交易要短，期間不要呼叫外部 API。',
    code: c`#:package Microsoft.EntityFrameworkCore.Sqlite@10.0.*
#:property PublishAot=false
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

await using var connection = new SqliteConnection("Data Source=:memory:");
await connection.OpenAsync();
ShopContext Open() => new(new DbContextOptionsBuilder<ShopContext>().UseSqlite(connection).Options);

await using (var db = Open())
{
    IMigrator migrator = db.GetService<IMigrator>();
    await migrator.MigrateAsync("20260101000000_Initial");
    await db.Database.ExecuteSqlAsync($"INSERT INTO Courses (Title, Seats) VALUES ('C#', 1)");       // 舊資料
    await db.Database.MigrateAsync();                                                               // 套用其餘變更
    Console.WriteLine(string.Join(" ", (await db.Database.GetAppliedMigrationsAsync()).Select(name => name[15..])));
    Course course = await db.Courses.SingleAsync();
    Console.WriteLine($"{course.Title} 狀態 {course.Status} 版本 {course.Version}");
}

// 兩人同時編輯：後保存的人會發現版本不同
await using (ShopContext first = Open(), second = Open())
{
    Course a = await first.Courses.SingleAsync(), b = await second.Courses.SingleAsync();
    a.Title = "C# 入門";
    b.Title = "C# 進階";
    await first.SaveChangesAsync();
    try
    {
        await second.SaveChangesAsync();
    }
    catch (DbUpdateConcurrencyException error)
    {
        var current = await error.Entries.Single().GetDatabaseValuesAsync();
        Console.WriteLine($"衝突：資料庫目前是「{current![nameof(Course.Title)]}」，你輸入「{b.Title}」");
    }
}

// 最後一個名額：條件與扣除在同一個 UPDATE 完成
foreach (string student in new[] { "Amy", "Bob" })
{
    await using var db = Open();
    Console.WriteLine($"{student} 報名：{await EnrollAsync(db, 1, student)}");
}

// 第二步失敗時，第一步也要還原
await using (var db = Open())
{
    await using var transaction = await db.Database.BeginTransactionAsync();
    try
    {
        await db.Courses.ExecuteUpdateAsync(set => set.SetProperty(course => course.Seats, 99));
        throw new InvalidOperationException("模擬失敗");
    }
    catch (InvalidOperationException)
    {
        await transaction.RollbackAsync();
    }
    Console.WriteLine($"還原後名額 {(await db.Courses.AsNoTracking().SingleAsync()).Seats}，報名 {await db.Enrollments.CountAsync()} 筆");
}

static async Task<bool> EnrollAsync(ShopContext db, int courseId, string student)
{
    await using var transaction = await db.Database.BeginTransactionAsync();
    int changed = await db.Courses.Where(course => course.Id == courseId && course.Seats > 0)
        .ExecuteUpdateAsync(set => set.SetProperty(course => course.Seats, course => course.Seats - 1));
    if (changed == 0) return false;                      // 沒有 Commit，離開時自動還原
    db.Enrollments.Add(new Enrollment { CourseId = courseId, Student = student });
    await db.SaveChangesAsync();
    await transaction.CommitAsync();
    return true;
}

class Course
{
    public int Id { get; set; }
    public required string Title { get; set; }
    public int Seats { get; set; }
    public string Status { get; set; } = "draft";
    public int Version { get; set; }
}
class Enrollment { public int Id { get; set; } public int CourseId { get; set; } public required string Student { get; set; } }

class ShopContext(DbContextOptions<ShopContext> options) : DbContext(options)
{
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<Enrollment> Enrollments => Set<Enrollment>();
    protected override void OnModelCreating(ModelBuilder model) 
    {
        model.Entity<Course>().Property(course => course.Version).IsConcurrencyToken();
        model.Entity<Enrollment>().HasIndex(item => new { item.CourseId, item.Student }).IsUnique();
    }

    public override Task<int> SaveChangesAsync(bool accept, CancellationToken cancellationToken = default)
    {
        foreach (var entry in ChangeTracker.Entries<Course>().Where(entry => entry.State == EntityState.Modified)) entry.Entity.Version++;
        return base.SaveChangesAsync(accept, cancellationToken);
    }
}

// 以下平常由 dotnet ef migrations add 產生，這裡放在同一個檔案方便執行
[DbContext(typeof(ShopContext)), Migration("20260101000000_Initial")]
class Initial : Migration
{
    protected override void Up(MigrationBuilder migration)
    {
        migration.CreateTable("Courses", table => new
        {
            Id = table.Column<int>().Annotation("Sqlite:Autoincrement", true), Title = table.Column<string>(), Seats = table.Column<int>()
        }, constraints: table => table.PrimaryKey("PK_Courses", item => item.Id));
        migration.CreateTable("Enrollments", table => new
        {
            Id = table.Column<int>().Annotation("Sqlite:Autoincrement", true), CourseId = table.Column<int>(), Student = table.Column<string>()
        }, constraints: table => table.PrimaryKey("PK_Enrollments", item => item.Id));
        migration.CreateIndex("IX_Enrollments_CourseId_Student", "Enrollments", ["CourseId", "Student"], unique: true);
    }
}

[DbContext(typeof(ShopContext)), Migration("20260201000000_AddStatus")]
class AddStatus : Migration
{
    protected override void Up(MigrationBuilder migration)
    {
        migration.AddColumn<string>("Status", "Courses", nullable: false, defaultValue: "draft");
        migration.AddColumn<int>("Version", "Courses", nullable: false, defaultValue: 0);
        migration.Sql("UPDATE Courses SET Status = 'published' WHERE Seats > 0");               // 補齊既有資料
    }
    protected override void Down(MigrationBuilder migration)
    {
        migration.DropColumn("Status", "Courses");
        migration.DropColumn("Version", "Courses");
    }
}

[DbContext(typeof(ShopContext))]
class ShopSnapshot : ModelSnapshot
{
    protected override void BuildModel(ModelBuilder model)
    {
        model.HasAnnotation("ProductVersion", "10.0.0");
        model.Entity("Course", course =>
        {
            course.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("INTEGER");
            course.Property<int>("Seats").HasColumnType("INTEGER");
            course.Property<string>("Status").IsRequired().HasColumnType("TEXT");
            course.Property<string>("Title").IsRequired().HasColumnType("TEXT");
            course.Property<int>("Version").IsConcurrencyToken().HasColumnType("INTEGER");
            course.HasKey("Id");
            course.ToTable("Courses");
        });
        model.Entity("Enrollment", item =>
        {
            item.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("INTEGER");
            item.Property<int>("CourseId").HasColumnType("INTEGER");
            item.Property<string>("Student").IsRequired().HasColumnType("TEXT");
            item.HasKey("Id");
            item.HasIndex("CourseId", "Student").IsUnique();
            item.ToTable("Enrollments");
        });
    }
}`,
    out: 'Initial AddStatus\nC# 狀態 published 版本 0\n衝突：資料庫目前是「C# 入門」，你輸入「C# 進階」\nAmy 報名：True\nBob 報名：False\n還原後名額 0，報名 1 筆',
    walk: ['新增必填欄位時提供預設值，既有資料才能通過。', '更新條件包含舊版本，0 筆受影響就代表已被別人修改。', '以 UPDATE ... WHERE Seats > 0 扣除，同時報名也不會超賣。', '產生正式環境用的 SQL：dotnet ef migrations script --idempotent。'],
    traps: [['已經套用到正式環境的 migration 又被修改', '各環境會不一致。建立新的 migration 修正。'], ['在交易中等待付款 API，其他請求全部卡住', '先在外部完成或以狀態記錄步驟，交易只包含資料庫操作。']],
    task: ['寫 static async Task<bool> TakeSeatAsync(ShopContext db, int id)：以 ExecuteUpdateAsync 將 Id 相符且 Seats 大於 0 的課程名額減 1，回傳受影響筆數是否為 1。', c`static async Task<bool> TakeSeatAsync(ShopContext db, int id)
{
    int changed = await db.Courses
        .Where(course => course.Id == id && course.Seats > 0)
        .ExecuteUpdateAsync(set => set.SetProperty(course => course.Seats, course => course.Seats - 1));
    return changed == 1;
}`, ['course.Id == id && course.Seats > 0', '.ExecuteUpdateAsync(', 'course => course.Seats - 1', 'changed == 1'], '名額檢查寫在 Where，才會與扣除同時完成。'],
    quiz: ['新舊程式會同時執行時，要把欄位 Name 改名為 Title，應該怎麼做？', ['直接更名', '先新增 Title 並同步資料，確認後再移除 Name', '刪除整張表重建', '只修改 C# 屬性'], 1, '直接更名會使仍在執行的舊程式立即失敗。'],
    test: { cases: ['轉移點數後總和不變。', '剛好轉出全部點數可以成功。', '餘額不足或中途失敗時，兩邊都不改變。'], code: c`using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

public class Wallet { public int Id { get; set; } public int Points { get; set; } }
public class WalletContext(DbContextOptions<WalletContext> options) : DbContext(options)
{
    public DbSet<Wallet> Wallets => Set<Wallet>();

    public async Task<bool> TransferAsync(int from, int to, int points)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(points);
        await using var transaction = await Database.BeginTransactionAsync();
        int taken = await Wallets.Where(w => w.Id == from && w.Points >= points).ExecuteUpdateAsync(set => set.SetProperty(w => w.Points, w => w.Points - points));
        int given = await Wallets.Where(w => w.Id == to).ExecuteUpdateAsync(set => set.SetProperty(w => w.Points, w => w.Points + points));
        if (taken != 1 || given != 1) return false;
        await transaction.CommitAsync();
        return true;
    }
}

public sealed class TransferTests : IAsyncLifetime
{
    private readonly SqliteConnection connection = new("Data Source=:memory:");
    private WalletContext db = null!;

    public async Task InitializeAsync()
    {
        await connection.OpenAsync();
        db = new(new DbContextOptionsBuilder<WalletContext>().UseSqlite(connection).Options);
        await db.Database.EnsureCreatedAsync();
        db.AddRange(new Wallet { Id = 1, Points = 100 }, new Wallet { Id = 2, Points = 5 });
        await db.SaveChangesAsync();
    }

    public async Task DisposeAsync() { await db.DisposeAsync(); await connection.DisposeAsync(); }

    private Task<List<int>> Points() => db.Wallets.AsNoTracking().OrderBy(w => w.Id).Select(w => w.Points).ToListAsync();

    [Fact]
    public async Task MovesPoints()
    {
        Assert.True(await db.TransferAsync(1, 2, 30));
        Assert.Equal([70, 35], await Points());
    }

    [Fact]
    public async Task AllowsFullBalance()
    {
        Assert.True(await db.TransferAsync(1, 2, 100));
        Assert.Equal([0, 105], await Points());
    }

    [Theory]
    [InlineData(1, 2, 101)]
    [InlineData(1, 99, 10)]      // 收款者不存在，已扣除的點數必須還原
    public async Task RollsBackOnFailure(int from, int to, int points)
    {
        Assert.False(await db.TransferAsync(from, to, points));
        Assert.Equal([100, 5], await Points());
    }
}`, debug: 'PendingModelChangesWarning 表示修改模型後尚未新增 migration。執行 dotnet ef migrations add，並檢查產生的內容。\n\n資料庫鎖定或逾時，找出長時間未結束的交易；交易期間不應等待使用者或網路。', quiz: ['為什麼不先讀取名額，確認大於 0 後再更新？', ['讀取比較慢', 'LINQ 不支援', '會多一個欄位', '兩個請求可能同時讀到最後一個名額'], 3, '把檢查與更新放進同一個 SQL，資料庫才能保證只有一人成功。'] }
  },
  'caching-resilience': {
    why: '快取保存計算或查詢結果，以較舊的資料換取速度。先決定三件事：資料可以多舊、如何失效、是否因人而異。含有個人資料時，鍵必須包含使用者，或根本不要快取。\n\nHybridCache 結合本機記憶體與 Redis 等共用快取，並避免 stampede：快取過期瞬間大量請求只會有一個真正查詢。以標籤可以一次清除相關資料。\n\nRate limiting 限制每位使用者的請求次數，超過回傳 429，保護伺服器與登入端點。\n\n呼叫外部服務要假設它會失敗：設定逾時；暫時性錯誤以遞增間隔加上隨機值重試；連續失敗時由 circuit breaker 暫停呼叫。只有可以安全重複的操作才能自動重試，付款等 POST 需要 idempotency key。AddStandardResilienceHandler 已包含這些策略。多層都重試會使流量倍增，應集中在一層。',
    code: c`#:sdk Microsoft.NET.Sdk.Web
#:package Microsoft.Extensions.Caching.Hybrid@10.*
#:package Microsoft.Extensions.Http.Resilience@10.*
#:property PublishAot=false
using System.Net;
using System.Threading.RateLimiting;
using Microsoft.Extensions.Caching.Hybrid;
using Microsoft.Extensions.Http.Resilience;
using Polly;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Services.AddHybridCache(options => options.DefaultEntryOptions = new() { Expiration = TimeSpan.FromMinutes(5) });
builder.Services.AddSingleton<CourseService>();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("per-user", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Request.Headers["X-User"].ToString(),
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 2, Window = TimeSpan.FromMinutes(1) }));
});
var upstream = new FlakyHandler(failures: 2);            // 代替不穩定的外部服務
builder.Services.AddHttpClient("exchange", client => client.BaseAddress = new Uri("https://exchange.example"))
    .ConfigurePrimaryHttpMessageHandler(() => upstream)
    .AddStandardResilienceHandler(options =>
    {
        options.Retry.MaxRetryAttempts = 3;
        options.Retry.Delay = TimeSpan.FromMilliseconds(5);
        options.Retry.BackoffType = DelayBackoffType.Exponential;
        options.Retry.DisableForUnsafeHttpMethods();     // POST 等操作不自動重試
        options.AttemptTimeout.Timeout = TimeSpan.FromSeconds(2);
    });
var app = builder.Build();
app.UseRateLimiter();
app.MapGet("/search", () => "結果").RequireRateLimiting("per-user");
app.Urls.Add("http://127.0.0.1:0");
await app.StartAsync();

var courses = app.Services.GetRequiredService<CourseService>();
string[] titles = await Task.WhenAll(Enumerable.Range(0, 10).Select(_ => courses.GetAsync(1)));
Console.WriteLine($"10 個請求得到 {titles.Distinct().Single()}，實際查詢 {courses.Queries} 次");
await courses.RenameAsync(1, "C# 進階");
Console.WriteLine($"{await courses.GetAsync(1)}，查詢 {courses.Queries} 次");

using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };
foreach (string user in new[] { "amy", "amy", "amy", "bob" })
{
    using var request = new HttpRequestMessage(HttpMethod.Get, "/search") { Headers = { { "X-User", user } } };
    using HttpResponseMessage response = await http.SendAsync(request);
    Console.Write($"{user}:{(int)response.StatusCode} ");
}
Console.WriteLine();

HttpClient exchange = app.Services.GetRequiredService<IHttpClientFactory>().CreateClient("exchange");
Console.WriteLine($"GET {await exchange.GetStringAsync("/rate")}，共呼叫 {upstream.Calls} 次");
upstream.Reset(failures: 1);
using (HttpResponseMessage response = await exchange.PostAsync("/orders", null))
{
    Console.WriteLine($"POST {(int)response.StatusCode}，共呼叫 {upstream.Calls} 次");
}
await app.StopAsync();

sealed class CourseService(HybridCache cache)
{
    private readonly Dictionary<int, string> database = new() { [1] = "C#" };
    private int queries;
    public int Queries => queries;

    public async Task<string> GetAsync(int id) => await cache.GetOrCreateAsync($"course:{id}", async token =>
    {
        Interlocked.Increment(ref queries);
        await Task.Delay(20, token);
        return database[id];
    }, tags: ["courses"]);

    public async Task RenameAsync(int id, string title)
    {
        database[id] = title;                            // 先更新資料，再清除快取
        await cache.RemoveAsync($"course:{id}");
    }
}

sealed class FlakyHandler(int failures) : HttpMessageHandler
{
    private int remaining = failures;
    public int Calls { get; private set; }
    public void Reset(int failures) => (remaining, Calls) = (failures, 0);

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        Calls++;
        bool fail = remaining-- > 0;
        return Task.FromResult(new HttpResponseMessage(fail ? HttpStatusCode.ServiceUnavailable : HttpStatusCode.OK) { Content = new StringContent("31.5") });
    }
}`,
    out: '10 個請求得到 C#，實際查詢 1 次\nC# 進階，查詢 2 次\namy:200 amy:200 amy:429 bob:200 \nGET 31.5，共呼叫 3 次\nPOST 503，共呼叫 1 次',
    walk: ['同時到達的 10 個請求共用一次查詢，沒有壓垮資料庫。', '限制依使用者分開，Amy 超過上限不影響 Bob。', 'GET 失敗兩次後自動重試成功；POST 可能重複建立資料，因此只呼叫一次。', '正式環境以驗證後的使用者編號分組，不能相信自行填寫的標頭。'],
    traps: [['快取鍵沒有包含使用者，Amy 看到 Bob 的資料', '鍵要包含所有影響內容的因素，個人資料優先不快取。'], ['立即無限重試，使已經忙碌的服務更加癱瘓', '限制次數，加上間隔與隨機值，並使用 circuit breaker。']],
    task: ['寫 static async Task<string> LoadAsync(HybridCache cache, int id, Func<int, Task<string>> query)：以 GetOrCreateAsync 使用鍵 $"course:{id}"，沒有快取時呼叫 query(id)。', c`static async Task<string> LoadAsync(HybridCache cache, int id, Func<int, Task<string>> query)
{
    return await cache.GetOrCreateAsync($"course:{id}", async token => await query(id));
}`, ['cache.GetOrCreateAsync(', '$"course:{id}"', 'await query(id)'], 'GetOrCreateAsync 的第二個參數是沒有快取時執行的函式。'],
    quiz: ['哪一種請求不應該在沒有額外保護時自動重試？', ['GET 課程列表', 'HEAD 健康檢查', 'GET 匯率', 'POST 付款'], 3, '重試可能造成重複付款，需要 idempotency key。'],
    test: { cases: ['暫時失敗後重試成功。', '重試次數用盡時回傳最後的錯誤。', '格式錯誤等不可恢復的問題，不應重試。'], code: c`using Microsoft.Extensions.Time.Testing;
using Polly;
using Polly.Retry;
using Xunit;

public static class Policies
{
    public static ResiliencePipeline Create(TimeProvider time) => new ResiliencePipelineBuilder { TimeProvider = time }
        .AddRetry(new RetryStrategyOptions
        {
            MaxRetryAttempts = 2,
            Delay = TimeSpan.FromSeconds(10),
            BackoffType = DelayBackoffType.Exponential,
            ShouldHandle = new PredicateBuilder().Handle<HttpRequestException>().Handle<TimeoutException>()
        }).Build();
}

public class RetryTests
{
    private readonly FakeTimeProvider time = new() { AutoAdvanceAmount = TimeSpan.Zero };
    private int calls;

    private async Task<string> RunAsync(int failures, Func<Exception> error)
    {
        Task<string> task = Policies.Create(time).ExecuteAsync(async token =>
        {
            await Task.Yield();
            return ++calls <= failures ? throw error() : "完成";
        }).AsTask();
        while (!task.IsCompleted)
        {
            time.Advance(TimeSpan.FromSeconds(30));      // 不必真的等待重試間隔
            await Task.Delay(1);
        }
        return await task;
    }

    [Fact]
    public async Task RecoversFromTemporaryFailure()
    {
        Assert.Equal("完成", await RunAsync(2, () => new HttpRequestException()));
        Assert.Equal(3, calls);
    }

    [Fact]
    public async Task StopsAfterLimit()
    {
        await Assert.ThrowsAsync<TimeoutException>(() => RunAsync(9, () => new TimeoutException()));
        Assert.Equal(3, calls);
    }

    [Fact]
    public async Task DoesNotRetryPermanentError()
    {
        await Assert.ThrowsAsync<FormatException>(() => RunAsync(9, () => new FormatException()));
        Assert.Equal(1, calls);
    }
}`, debug: '更新後仍看到舊資料，依序檢查：瀏覽器快取、CDN、伺服器快取。暫時改變快取鍵，就能判斷是否由伺服器快取造成。\n\n下游恢復後仍持續失敗，可能是 circuit breaker 尚未關閉，查看它的狀態與等待時間。', quiz: ['為什麼重試間隔要加入隨機值？', ['加密請求', '避免所有用戶端在同一瞬間再次送出', '讓測試不穩定', '減少程式碼'], 1, '同時重試會形成新的尖峰，使服務更難恢復。'] }
  },
  'grpc-signalr': {
    why: 'gRPC 適合服務之間通訊。先以 .proto 定義方法與訊息，再產生雙方的 C# 程式，型別一致、資料小，並支援串流；它使用 HTTP/2，瀏覽器不能直接呼叫，需要 gRPC-Web 或另外提供 JSON API。proto 的欄位編號不能改變或重複使用，新增欄位才能維持相容。每次呼叫都應設定 deadline。\n\nSignalR 適合把更新即時推送給瀏覽器，例如聊天、進度與通知。它優先使用 WebSocket，不支援時自動改用其他方式。伺服器以 Hub 接收呼叫，並可傳送給所有人、特定使用者或群組。\n\nHub 每次呼叫都會建立新物件，不能把狀態放在欄位。連線會中斷，重新連線後必須重新加入群組並補取遺漏資料；訊息並不保證送達，重要資料仍要存入資料庫。多台主機需要 Redis backplane 或 Azure SignalR。加入群組前要檢查權限。',
    code: c`<!-- 檔案：Live.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Grpc.AspNetCore" Version="2.*" />
    <PackageReference Include="Microsoft.AspNetCore.SignalR.Client" Version="10.0.*" />
    <Protobuf Include="courses.proto" GrpcServices="Both" />
  </ItemGroup>
</Project>
// 檔案：courses.proto
syntax = "proto3";
option csharp_namespace = "Academy";

service Courses {
  rpc Find (FindRequest) returns (CourseReply);
  rpc Watch (FindRequest) returns (stream ProgressReply);
}
message FindRequest { int32 id = 1; }
message CourseReply { string title = 1; int32 minutes = 2; }
message ProgressReply { int32 percent = 1; }
// 檔案：Program.cs
using Academy;
using Grpc.Core;
using Grpc.Net.Client;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.WebHost.ConfigureKestrel(options =>
{
    options.ListenLocalhost(5601, listen => listen.Protocols = HttpProtocols.Http2);      // gRPC（練習未使用 TLS）
    options.ListenLocalhost(5602, listen => listen.Protocols = HttpProtocols.Http1);      // SignalR
});
builder.Services.AddGrpc();
builder.Services.AddSignalR();
var app = builder.Build();
app.MapGrpcService<CourseGrpc>();
app.MapHub<ClassHub>("/hubs/class");
await app.StartAsync();

using (var channel = GrpcChannel.ForAddress("http://localhost:5601"))
{
    var client = new Courses.CoursesClient(channel);
    CourseReply course = await client.FindAsync(new FindRequest { Id = 1 }, deadline: DateTime.UtcNow.AddSeconds(5));
    Console.WriteLine($"gRPC：{course.Title} {course.Minutes} 分鐘");
    try
    {
        await client.FindAsync(new FindRequest { Id = 9 });
    }
    catch (RpcException error)
    {
        Console.WriteLine($"gRPC 錯誤：{error.StatusCode} {error.Status.Detail}");
    }
    using var stream = client.Watch(new FindRequest { Id = 1 });
    await foreach (ProgressReply reply in stream.ResponseStream.ReadAllAsync()) Console.Write($"{reply.Percent}% ");
    Console.WriteLine();
}

var bobReceived = new TaskCompletionSource<string>();
int catMessages = 0;
await using HubConnection amy = await ConnectAsync(_ => { });
await using HubConnection bob = await ConnectAsync(text => bobReceived.TrySetResult(text));
await using HubConnection cat = await ConnectAsync(_ => catMessages++);
await amy.InvokeAsync("Join", "csharp");
await bob.InvokeAsync("Join", "csharp");
await cat.InvokeAsync("Join", "go");
await amy.InvokeAsync("Say", "csharp", "大家好");
Console.WriteLine($"Bob 收到：{await bobReceived.Task.WaitAsync(TimeSpan.FromSeconds(10))}");
try
{
    await cat.InvokeAsync("Say", "csharp", "我不在這個群組");
}
catch (HubException error)
{
    Console.WriteLine($"Cat 被拒絕：{error.Message.Split(": ")[^1]}，收到 {catMessages} 則訊息");
}
await app.StopAsync();

static async Task<HubConnection> ConnectAsync(Action<string> onMessage)
{
    var connection = new HubConnectionBuilder().WithUrl("http://localhost:5602/hubs/class").WithAutomaticReconnect().Build();
    connection.On("Message", onMessage);
    await connection.StartAsync();
    return connection;
}

sealed class CourseGrpc : Courses.CoursesBase
{
    public override Task<CourseReply> Find(FindRequest request, ServerCallContext context) => request.Id == 1
        ? Task.FromResult(new CourseReply { Title = "C#", Minutes = 60 })
        : throw new RpcException(new Status(StatusCode.NotFound, "找不到課程"));

    public override async Task Watch(FindRequest request, IServerStreamWriter<ProgressReply> stream, ServerCallContext context)
    {
        for (int percent = 50; percent <= 100; percent += 25)
        {
            await stream.WriteAsync(new ProgressReply { Percent = percent }, context.CancellationToken);
        }
    }
}

public interface IClassClient { Task Message(string text); }        // 強型別，避免打錯方法名稱

public sealed class ClassHub : Hub<IClassClient>
{
    public Task Join(string group)
    {
        Context.Items[group] = true;                                      // 正式專案先檢查是否為班級成員
        return Groups.AddToGroupAsync(Context.ConnectionId, group);
    }

    public Task Say(string group, string text)
    {
        if (!Context.Items.ContainsKey(group)) throw new HubException("請先加入群組");
        if (text.Length is 0 or > 200) throw new HubException("訊息需為 1 到 200 個字");
        return Clients.Group(group).Message(text);
    }
}`,
    out: 'gRPC：C# 60 分鐘\ngRPC 錯誤：NotFound 找不到課程\n50% 75% 100% \nBob 收到：大家好\nCat 被拒絕：請先加入群組，收到 0 則訊息',
    walk: ['存成標示的檔案後執行 dotnet run；Courses.CoursesClient 等類別由 .proto 自動產生。', '串流在同一次呼叫中送出多筆進度。', 'Bob 與 Amy 在同一群組，Cat 不會收到訊息。', '錯誤以 HubException 傳給用戶端；其他例外預設只顯示一般訊息。'],
    traps: [['重新命名 proto 欄位時也改變編號，舊用戶端讀到錯誤資料', '編號固定不變；刪除的編號以 reserved 保留。'], ['把線上使用者存在 Hub 的欄位，每次都是空的', 'Hub 每次呼叫重新建立。使用 Singleton 服務或外部儲存。']],
    task: ['建立 class CourseHub : Hub，含方法 public Task Join(int courseId)：以 Groups.AddToGroupAsync 把 Context.ConnectionId 加入群組 $"course-{courseId}"。', c`using Microsoft.AspNetCore.SignalR;

public class CourseHub : Hub
{
    public Task Join(int courseId)
    {
        return Groups.AddToGroupAsync(Context.ConnectionId, $"course-{courseId}");
    }
}`, ['class CourseHub : Hub', 'public Task Join(int courseId)', 'Groups.AddToGroupAsync(Context.ConnectionId', '$"course-{courseId}"'], 'Context 與 Groups 都由 Hub 提供。'],
    quiz: ['瀏覽器需要即時顯示其他人的操作，最合適的選擇是什麼？', ['一般 gRPC', '每毫秒重新整理', 'SignalR', 'P/Invoke'], 2, 'SignalR 為瀏覽器即時推送設計，並處理重新連線。'],
    test: { cases: ['同一群組的人收到訊息。', '其他群組的人不會收到。', '內容過長時拒絕，而且不傳送給任何人。'], code: c`using System.Threading.Channels;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

public sealed class ChatHub : Hub
{
    public Task Join(string group) => Groups.AddToGroupAsync(Context.ConnectionId, group);
    public Task Say(string group, string text) => text.Length is > 0 and <= 20
        ? Clients.Group(group).SendAsync("Message", text)
        : throw new HubException("長度錯誤");
}

public sealed class ChatHubTests : IAsyncLifetime
{
    private WebApplication app = null!;

    public async Task InitializeAsync()
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Services.AddSignalR();
        app = builder.Build();
        app.MapHub<ChatHub>("/chat");
        await app.StartAsync();
    }

    public async Task DisposeAsync() => await app.DisposeAsync();

    private async Task<(HubConnection Connection, ChannelReader<string> Messages)> Connect(string group)
    {
        var messages = Channel.CreateUnbounded<string>();
        var connection = new HubConnectionBuilder().WithUrl("http://localhost/chat", options =>
        {
            options.HttpMessageHandlerFactory = _ => app.GetTestServer().CreateHandler();
            options.Transports = Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;
        }).Build();
        connection.On<string>("Message", text => { messages.Writer.TryWrite(text); });
        await connection.StartAsync();
        await connection.InvokeAsync("Join", group);
        return (connection, messages.Reader);
    }

    private static async Task<string> Next(ChannelReader<string> messages)
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        return await messages.ReadAsync(timeout.Token);
    }

    [Fact]
    public async Task DeliversOnlyToGroup()
    {
        var (amy, amyMessages) = await Connect("csharp");
        var (bob, bobMessages) = await Connect("go");
        await using (amy) await using (bob)
        {
            await amy.InvokeAsync("Say", "csharp", "你好");
            await bob.InvokeAsync("Say", "go", "結束");
            Assert.Equal("你好", await Next(amyMessages));
            Assert.Equal("結束", await Next(bobMessages));      // 第一則就是自己的群組，代表沒有收到別組訊息
        }
    }

    [Fact]
    public async Task RejectsInvalidText()
    {
        var (amy, messages) = await Connect("csharp");
        await using (amy)
        {
            await Assert.ThrowsAsync<HubException>(() => amy.InvokeAsync("Say", "csharp", new string('a', 21)));
            await amy.InvokeAsync("Say", "csharp", new string('b', 20));
            Assert.Equal(new string('b', 20), await Next(messages));
        }
    }
}`, debug: 'SignalR 連線失敗時，在瀏覽器 Network 查看 negotiate 與 WebSocket；代理必須允許 Upgrade，多台主機還需要 sticky session。\n\ngRPC 出現 HTTP/2 相關錯誤，檢查伺服器通訊協定、TLS 與中間代理是否支援。', quiz: ['測試為什麼以「自己的訊息最先收到」確認沒有收到別組訊息？', ['不必任意等待一段時間來證明沒有發生', 'SignalR 不保存訊息', 'Channel 只能讀一次', '群組必須排序'], 0, '固定等待會讓測試變慢或偶發失敗；以後續訊息作為界線較可靠。'] }
  },
  'background-services': {
    why: '寄信、轉檔與報表等耗時工作不應讓使用者等待。API 只保存工作並回傳 202，再由背景服務處理，用戶端以編號查詢進度。\n\nBackgroundService 在應用啟動時執行 ExecuteAsync，停止時透過 token 通知。它是 Singleton，需要 DbContext 時必須自行建立 scope。單筆工作的例外要在迴圈內捕捉，否則預設會使整個應用停止。\n\n記憶體佇列（Channel）簡單，但程序重新啟動時會遺失尚未處理的工作。重要工作應先寫入資料庫或 RabbitMQ、Azure Service Bus 等訊息佇列。\n\n訊息佇列通常保證「至少一次」，因此同一工作可能重複送達，處理必須冪等：以工作編號記錄已完成，或使用唯一限制。「保存訂單」與「送出訊息」要一致時，使用 outbox：在同一個交易寫入訂單與待送訊息，再由背景服務送出。失敗要限制重試次數，最後移到需要人工檢查的清單。',
    code: c`#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
using System.Collections.Concurrent;
using System.Net.Http.Json;
using System.Threading.Channels;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Services.AddSingleton<JobQueue>();
builder.Services.AddSingleton<MailGateway>();
builder.Services.AddScoped<MailSender>();
builder.Services.AddHostedService<MailWorker>();
builder.Services.Configure<HostOptions>(options => options.ShutdownTimeout = TimeSpan.FromSeconds(20));
var app = builder.Build();
app.MapPost("/mails", async (MailInput input, JobQueue queue, CancellationToken token) =>
{
    Job job = await queue.EnqueueAsync(input.To, token);
    return Results.Accepted($"/mails/{job.Id}", new { job.Id });
});
app.MapGet("/mails/{id:guid}", (Guid id, JobQueue queue) => queue.Find(id) is { } job ? Results.Ok(new { job.Status, job.Attempts }) : Results.NotFound());

app.Urls.Add("http://127.0.0.1:0");
await app.StartAsync();
using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };
foreach (string to in new[] { "amy@example.com", "retry@example.com", "broken@example.com" })
{
    using HttpResponseMessage response = await http.PostAsJsonAsync("/mails", new MailInput(to));
    JobView view;
    do
    {
        await Task.Delay(10);
        view = (await http.GetFromJsonAsync<JobView>(response.Headers.Location))!;      // 用戶端查詢進度
    } while (view.Status is "queued" or "running");
    Console.WriteLine($"{to}：{(int)response.StatusCode} → {view.Status}，嘗試 {view.Attempts} 次");
}
var mailQueue = app.Services.GetRequiredService<JobQueue>();
Job repeated = mailQueue.All.Single(job => job.To == "amy@example.com");
await mailQueue.RequeueAsync(repeated);                                                 // 模擬佇列重複送達
Job last = await mailQueue.EnqueueAsync("last@example.com", default);
await app.StopAsync();                                                                  // 等待目前工作完成
Console.WriteLine($"關閉後 {last.Status}；寄給 amy {app.Services.GetRequiredService<MailGateway>().Sent.Count(to => to.StartsWith("amy"))} 次");

record MailInput(string To);
record JobView(string Status, int Attempts);
sealed class Job(string to)
{
    public Guid Id { get; } = Guid.NewGuid();
    public string To { get; } = to;
    public string Status { get; set; } = "queued";
    public int Attempts { get; set; }
}

sealed class JobQueue
{
    private readonly Channel<Job> channel = Channel.CreateBounded<Job>(100);            // 滿了就等待，不會無限增加
    private readonly ConcurrentDictionary<Guid, Job> jobs = new();
    public IEnumerable<Job> All => jobs.Values;
    public ChannelReader<Job> Reader => channel.Reader;
    public Job? Find(Guid id) => jobs.GetValueOrDefault(id);
    public void Complete() => channel.Writer.TryComplete();
    public ValueTask RequeueAsync(Job job) => channel.Writer.WriteAsync(job);
    public async Task<Job> EnqueueAsync(string to, CancellationToken token)
    {
        var job = new Job(to);
        jobs[job.Id] = job;
        await channel.Writer.WriteAsync(job, token);
        return job;
    }
}

sealed class MailWorker(JobQueue queue, IServiceScopeFactory scopes) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var registration = stoppingToken.Register(queue.Complete);                // 停止接受新工作，處理完剩餘的
        await foreach (Job job in queue.Reader.ReadAllAsync(CancellationToken.None))
        {
            if (job.Status == "done") continue;                                         // 重複送達，不再處理
            job.Status = "running";
            for (job.Attempts = 1; ; job.Attempts++)
            {
                try
                {
                    await using AsyncServiceScope scope = scopes.CreateAsyncScope();    // 每次工作使用新的 scope
                    await scope.ServiceProvider.GetRequiredService<MailSender>().SendAsync(job);
                    job.Status = "done";
                    break;
                }
                catch (Exception) when (job.Attempts < 3)
                {
                    await Task.Delay(5 * job.Attempts, CancellationToken.None);
                }
                catch (Exception)
                {
                    job.Status = "failed";                                              // 留給人工檢查，不影響下一筆
                    break;
                }
            }
        }
    }
}

sealed class MailGateway { public ConcurrentQueue<string> Sent { get; } = new(); }
sealed class MailSender(MailGateway gateway)
{
    public async Task SendAsync(Job job)
    {
        await Task.Delay(1);
        if (job.To.StartsWith("broken") || (job.To.StartsWith("retry") && job.Attempts < 3)) throw new IOException("郵件伺服器忙碌");
        gateway.Sent.Enqueue(job.To);
    }
}`,
    out: 'amy@example.com：202 → done，嘗試 1 次\nretry@example.com：202 → done，嘗試 3 次\nbroken@example.com：202 → failed，嘗試 3 次\n關閉後 done；寄給 amy 1 次',
    walk: ['API 立即回傳 202 與查詢網址，不等待寄信。', '壞掉的工作標為 failed，後面的工作仍繼續執行。', '重複送達的工作因狀態已完成而略過。', '關閉時停止接受新工作，並在期限內處理完剩餘內容；超過 ShutdownTimeout 仍會被中斷。'],
    traps: [['在 API 中以 Task.Run 執行後立刻回應', '例外沒有人處理，關閉時也會直接中斷。交給 BackgroundService。'], ['BackgroundService 的建構子注入 DbContext，啟動失敗', '它是 Singleton。注入 IServiceScopeFactory，並為每筆工作建立 scope。']],
    task: ['建立 sealed class CleanupWorker(TimeProvider time) : BackgroundService，覆寫 ExecuteAsync：以 PeriodicTimer（1 小時，傳入 time）建立迴圈，每次 WaitForNextTickAsync(stoppingToken) 為 true 時呼叫 await CleanAsync(stoppingToken)；另寫 private static Task CleanAsync(CancellationToken token) 回傳 Task.CompletedTask。', c`using Microsoft.Extensions.Hosting;

sealed class CleanupWorker(TimeProvider time) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1), time);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            await CleanAsync(stoppingToken);
        }
    }

    private static Task CleanAsync(CancellationToken token) => Task.CompletedTask;
}`, [': BackgroundService', 'protected override async Task ExecuteAsync(CancellationToken stoppingToken)', 'new PeriodicTimer(TimeSpan.FromHours(1), time)', 'await timer.WaitForNextTickAsync(stoppingToken)', 'await CleanAsync(stoppingToken)'], 'PeriodicTimer 會等前一次工作完成，不會同時執行兩次。'],
    quiz: ['訊息佇列保證「至少一次」送達，處理程式必須具備什麼特性？', ['只能執行一次', '冪等，重複處理也不會造成重複結果', '一定要同步', '不能保存資料'], 1, '同一訊息可能再次送達，必須能安全略過或得到相同結果。'],
    test: { cases: ['工作依序處理並完成。', '同一工作送達兩次，只產生一次結果。', '一筆工作失敗後，後面的仍要處理。'], code: c`using System.Threading.Channels;
using Microsoft.Extensions.Hosting;
using Xunit;

public sealed record Job(string Id);

public sealed class JobWorker(ChannelReader<Job> jobs, Func<Job, Task> handle) : BackgroundService
{
    private readonly HashSet<string> done = [];
    public List<string> Failed { get; } = [];

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (Job job in jobs.ReadAllAsync(stoppingToken))
        {
            if (done.Contains(job.Id)) continue;
            try { await handle(job); done.Add(job.Id); }
            catch (Exception) { Failed.Add(job.Id); }
        }
    }
}

public class JobWorkerTests
{
    private readonly List<string> handled = [];

    private async Task<JobWorker> RunAsync(params string[] ids)
    {
        var channel = Channel.CreateUnbounded<Job>();
        foreach (string id in ids) channel.Writer.TryWrite(new Job(id));
        channel.Writer.Complete();
        var worker = new JobWorker(channel.Reader, job =>
        {
            if (job.Id == "bad") throw new InvalidOperationException();
            handled.Add(job.Id);
            return Task.CompletedTask;
        });
        await worker.StartAsync(CancellationToken.None);
        await worker.ExecuteTask!.WaitAsync(TimeSpan.FromSeconds(10));
        return worker;
    }

    [Fact]
    public async Task HandlesInOrder()
    {
        await RunAsync("a", "b");
        Assert.Equal(["a", "b"], handled);
    }

    [Fact]
    public async Task IgnoresDuplicates()
    {
        await RunAsync("a", "a", "b", "a");
        Assert.Equal(["a", "b"], handled);
    }

    [Fact]
    public async Task ContinuesAfterFailure()
    {
        var worker = await RunAsync("bad", "b");
        Assert.Equal(["b"], handled);
        Assert.Equal(["bad"], worker.Failed);
    }
}`, debug: '工作完全沒有執行時，確認已呼叫 AddHostedService，並查看啟動紀錄；ExecuteAsync 在第一個 await 前若長時間執行，會延遲啟動。\n\n工作偶爾遺失，檢查佇列是否只在記憶體，以及是否在完成前就確認訊息。', quiz: ['outbox 模式解決什麼問題？', ['加快查詢', '壓縮郵件', '讓工作同步執行', '避免資料已保存但訊息沒有送出'], 3, '兩者先寫進同一個交易，再由背景服務可靠地送出。'] }
  }
};
