import { code as c } from '../code.js';

export default {
  'unit-testing': {
    why: '單元測試快速驗證一小段行為，讓你能放心修改程式。xUnit 以 [Fact] 表示單一案例，[Theory] 搭配 InlineData 或 MemberData 表示多組資料；NUnit 使用 [Test] 與 [TestCase]，觀念相同。\n\n每個測試分成三段：準備資料、執行一次動作、檢查結果。名稱說明情境與預期。xUnit 會為每個測試建立新的類別物件，因此欄位不會互相影響；需要非同步準備時實作 IAsyncLifetime，昂貴資源以 IClassFixture 共用。\n\nTest double 代替外部依賴：stub 提供固定資料，mock 檢查是否呼叫，fake 是簡化但能運作的版本。只替換郵件、時間、網路等邊界，不要替換自己的領域物件，否則測到的只是假設。\n\n檢查結果，而不是內部呼叫順序。測試不可依賴時間、亂數、執行順序與網路。覆蓋率只能指出沒有測到的地方，不能證明正確。',
    code: c`<!-- 檔案：Tests.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="17.14.*" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.*" />
    <PackageReference Include="NSubstitute" Version="6.*" />
  </ItemGroup>
</Project>
// 檔案：Checkout.cs
public record Item(string Name, decimal Price, int Quantity);
public interface IPaymentGateway { Task<bool> ChargeAsync(decimal amount, CancellationToken cancellationToken = default); }

public sealed class Checkout(IPaymentGateway gateway, TimeProvider time)
{
    public static decimal Total(IEnumerable<Item> items, bool holiday)
    {
        decimal subtotal = items.Sum(item => item.Price * item.Quantity);
        decimal discounted = holiday ? subtotal * 0.9m : subtotal;
        return discounted is > 0 and < 1000 ? discounted + 60 : discounted;     // 未滿 1000 元加運費
    }

    public async Task<string> PayAsync(IReadOnlyList<Item> items)
    {
        if (items.Count == 0) throw new InvalidOperationException("購物車是空的");
        bool holiday = time.GetUtcNow() is { Month: 1, Day: 1 };
        return await gateway.ChargeAsync(Total(items, holiday)) ? "已付款" : "付款失敗";
    }
}
// 檔案：CheckoutTests.cs
using NSubstitute;
using Xunit;

public class CheckoutTests
{
    private readonly IPaymentGateway gateway = Substitute.For<IPaymentGateway>();
    private readonly List<Item> items = [new("C# 書", 500, 2)];

    [Theory]
    [InlineData(999, 1059)]
    [InlineData(1000, 1000)]
    [InlineData(0, 0)]
    public void 未滿一千元加運費(int price, int expected)
    {
        Assert.Equal(expected, Checkout.Total([new("商品", price, 1)], holiday: false));
    }

    [Fact]
    public async Task 節日享有九折()
    {
        // 準備
        gateway.ChargeAsync(default).ReturnsForAnyArgs(true);
        var checkout = new Checkout(gateway, new FixedTime(new(2026, 1, 1, 0, 0, 0, TimeSpan.Zero)));
        // 執行
        string result = await checkout.PayAsync(items);
        // 檢查
        Assert.Equal("已付款", result);
        await gateway.Received(1).ChargeAsync(960);        // 1000 × 0.9 + 60
    }

    [Fact]
    public async Task 付款被拒絕時回報失敗()
    {
        gateway.ChargeAsync(default).ReturnsForAnyArgs(false);
        Assert.Equal("付款失敗", await new Checkout(gateway, TimeProvider.System).PayAsync(items));
    }

    [Fact]
    public async Task 空購物車不可呼叫付款()
    {
        await Assert.ThrowsAsync<InvalidOperationException>(() => new Checkout(gateway, TimeProvider.System).PayAsync([]));
        await gateway.DidNotReceiveWithAnyArgs().ChargeAsync(default);
    }

    private sealed class FixedTime(DateTimeOffset now) : TimeProvider { public override DateTimeOffset GetUtcNow() => now; }
}`,
    out: 'Passed CheckoutTests.付款被拒絕時回報失敗\nPassed CheckoutTests.未滿一千元加運費(price: 0, expected: 0)\nPassed CheckoutTests.未滿一千元加運費(price: 1000, expected: 1000)\nPassed CheckoutTests.未滿一千元加運費(price: 999, expected: 1059)\nPassed CheckoutTests.空購物車不可呼叫付款\nPassed CheckoutTests.節日享有九折\nTotal tests: 6\n     Passed: 6',
    walk: ['存成三個檔案後執行 dotnet test --logger "console;verbosity=normal"；結果已省略時間並排序。', '運費的分界測試 999 與 1000，兩側各一個值。', '付款服務是外部邊界，因此使用替身，並檢查實際金額。', '傳入固定時間，測試在任何日期執行都有相同結果。', '只執行部分測試：dotnet test --filter "FullyQualifiedName~Checkout"。'],
    traps: [['測試方法寫成 async void，失敗時沒有回報', '使用 async Task，並以 await Assert.ThrowsAsync 檢查例外。'], ['一個測試檢查十件不同的事，失敗時不知道原因', '依情境拆開，每個測試只驗證一個行為。']],
    task: ['寫 xUnit 測試：[Theory] 的 public void Adds(int left, int right, int expected)，以 [InlineData(1, 2, 3)] 與 [InlineData(-1, 1, 0)] 驗證 left + right。', c`using Xunit;

public class AddTests
{
    [Theory]
    [InlineData(1, 2, 3)]
    [InlineData(-1, 1, 0)]
    public void Adds(int left, int right, int expected)
    {
        Assert.Equal(expected, left + right);
    }
}`, ['[Theory]', '[InlineData(1, 2, 3)]', '[InlineData(-1, 1, 0)]', 'Assert.Equal(expected, left + right)'], 'Assert.Equal 的第一個參數是預期結果。'],
    quiz: ['下列哪一項最適合使用測試替身？', ['計算總額的方法', 'record 資料', '外部付款服務', 'int 加法'], 2, '外部服務緩慢、可能失敗，也不應在測試中真的付款。'],
    test: { cases: ['符合規則的密碼通過。', '長度剛好在上下限。', '一次列出所有不符合的規則。'], code: c`using Xunit;

public static class PasswordRules
{
    public static IReadOnlyList<string> Check(string password)
    {
        var problems = new List<string>();
        if (password.Length is < 12 or > 64) problems.Add("長度");
        if (!password.Any(char.IsDigit)) problems.Add("數字");
        if (password.Distinct().Count() < 5) problems.Add("重複");
        return problems;
    }
}

public class PasswordRulesTests
{
    public static TheoryData<string, string[]> Invalid => new()
    {
        { "short1", ["長度"] },
        { "aaaaaaaaaaaa", ["數字", "重複"] },
        { "", ["長度", "數字", "重複"] }
    };

    [Fact]
    public void AcceptsStrongPassword()
    {
        Assert.Empty(PasswordRules.Check("correct horse 7"));
    }

    [Theory]
    [InlineData(11, false)]
    [InlineData(12, true)]
    [InlineData(64, true)]
    [InlineData(65, false)]
    public void ChecksLength(int length, bool valid)
    {
        string password = "abcd1".PadRight(length, 'x');
        Assert.Equal(valid, PasswordRules.Check(password).Count == 0);
    }

    [Theory]
    [MemberData(nameof(Invalid))]
    public void ListsEveryProblem(string password, string[] expected)
    {
        Assert.Equal(expected, PasswordRules.Check(password));
    }
}`, debug: '測試單獨執行會過、一起執行卻失敗，代表有共用狀態，例如 static 欄位、檔案或環境變數。\n\n測試沒有被發現時，確認類別與方法都是 public，並已安裝 xunit.runner.visualstudio。', quiz: ['MemberData 適合什麼情況？', ['測試資料較複雜，無法寫成編譯期常數', '只有一個案例', '需要略過測試', '測試私有方法'], 0, 'InlineData 只接受常數；物件與計算後的資料使用 MemberData。'] }
  },
  'integration-testing': {
    why: '整合測試驗證各部分真的能一起運作：路由、JSON、授權、資料庫限制與交易。單元測試使用替身，無法發現 SQL 錯誤或設定遺漏。\n\nWebApplicationFactory<Program> 在記憶體中啟動真正的應用，不需要開啟連接埠，並能以 ConfigureTestServices 替換郵件等外部服務。\n\nTestcontainers 為測試啟動與正式環境相同的資料庫容器，結束後自動移除。使用真正的 PostgreSQL，才能驗證唯一限制、交易隔離與 migration。啟動容器較慢，因此整個測試類別共用一個，每個測試開始前再清空資料。\n\n測試金字塔的概念是：大量快速的單元測試，適量的整合測試，少量瀏覽器測試。整合測試優先涵蓋重要流程，以及授權失敗、重複資料等情況。絕對不要連線到正式資料庫。',
    code: c`<!-- 檔案：Api/Api.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Npgsql.EntityFrameworkCore.PostgreSQL" Version="10.0.*" />
  </ItemGroup>
</Project>
// 檔案：Api/Program.cs
using Microsoft.EntityFrameworkCore;
using Npgsql;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddDbContext<SchoolContext>(options => options.UseNpgsql(builder.Configuration.GetConnectionString("Database")));
builder.Services.AddSingleton<INotifier, EmailNotifier>();
var app = builder.Build();
app.MapGet("/courses", (SchoolContext db) => db.Courses.OrderBy(course => course.Id).Select(course => course.Title).ToListAsync());
app.MapPost("/courses", async (NewCourse input, SchoolContext db, INotifier notifier) =>
{
    db.Courses.Add(new Course { Title = input.Title });
    try
    {
        await db.SaveChangesAsync();
    }
    catch (DbUpdateException error) when (error.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
    {
        return Results.Conflict();
    }
    await notifier.SendAsync($"新增 {input.Title}");
    return Results.Created("/courses", input.Title);
});
app.Run();

public record NewCourse(string Title);
public interface INotifier { Task SendAsync(string message); }
public sealed class EmailNotifier : INotifier
{
    public Task SendAsync(string message) => throw new NotSupportedException("練習未設定郵件伺服器");
}
public class Course { public int Id { get; set; } public required string Title { get; set; } }
public class SchoolContext(DbContextOptions<SchoolContext> options) : DbContext(options)
{
    public DbSet<Course> Courses => Set<Course>();
    protected override void OnModelCreating(ModelBuilder model) => model.Entity<Course>().HasIndex(course => course.Title).IsUnique();
}
<!-- 檔案：Tests/Tests.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.AspNetCore.Mvc.Testing" Version="10.0.*" />
    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="17.14.*" />
    <PackageReference Include="Testcontainers.PostgreSql" Version="4.*" />
    <PackageReference Include="xunit" Version="2.9.3" />
    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.*" />
    <ProjectReference Include="../Api/Api.csproj" />
  </ItemGroup>
</Project>
// 檔案：Tests/CourseApiTests.cs
using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Testcontainers.PostgreSql;
using Xunit;

public sealed class ApiFixture : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly PostgreSqlContainer database = new PostgreSqlBuilder("postgres:17-alpine").Build();
    public FakeNotifier Notifier { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("ConnectionStrings:Database", database.GetConnectionString());
        builder.ConfigureTestServices(services => services.AddSingleton<INotifier>(Notifier));      // 只替換郵件
    }

    public async Task InitializeAsync()
    {
        await database.StartAsync();
        await using var scope = Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<SchoolContext>().Database.EnsureCreatedAsync();
    }

    public async Task ResetAsync()
    {
        Notifier.Messages.Clear();
        await using var scope = Services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<SchoolContext>().Courses.ExecuteDeleteAsync();
    }

    async Task IAsyncLifetime.DisposeAsync()
    {
        await base.DisposeAsync();
        await database.DisposeAsync();
    }
}

public sealed class FakeNotifier : INotifier
{
    public ConcurrentQueue<string> Messages { get; } = new();
    public Task SendAsync(string message) { Messages.Enqueue(message); return Task.CompletedTask; }
}

public sealed class CourseApiTests(ApiFixture fixture) : IClassFixture<ApiFixture>, IAsyncLifetime
{
    private readonly HttpClient http = fixture.CreateClient();
    public Task InitializeAsync() => fixture.ResetAsync();         // 每個測試從空資料開始
    public Task DisposeAsync() => Task.CompletedTask;

    [Fact]
    public async Task 新增後可以查詢並送出通知()
    {
        var response = await http.PostAsJsonAsync("/courses", new NewCourse("C#"));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.Equal(["C#"], await http.GetFromJsonAsync<string[]>("/courses") ?? []);
        Assert.Equal(["新增 C#"], fixture.Notifier.Messages);
    }

    [Fact]
    public async Task 沒有資料時回傳空清單()
    {
        Assert.Empty(await http.GetFromJsonAsync<string[]>("/courses") ?? []);
    }

    [Fact]
    public async Task 同時新增相同名稱只有一個成功()
    {
        var responses = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => http.PostAsJsonAsync("/courses", new NewCourse("LINQ"))));
        Assert.Single(responses, response => response.StatusCode == HttpStatusCode.Created);
        Assert.Equal(4, responses.Count(response => response.StatusCode == HttpStatusCode.Conflict));
        Assert.Single(fixture.Notifier.Messages);
    }
}`,
    out: 'Passed CourseApiTests.同時新增相同名稱只有一個成功\nPassed CourseApiTests.新增後可以查詢並送出通知\nPassed CourseApiTests.沒有資料時回傳空清單\nTotal tests: 3\n     Passed: 3',
    walk: ['先啟動 Docker，再執行 dotnet test Tests --logger "console;verbosity=normal"；結果已省略時間並排序。', '第一次需要下載資料庫映像檔，之後就會快很多。', '同時送出五個相同請求，由真正的唯一限制決定只有一個成功。', '練習以 EnsureCreated 建表；正式專案改用 MigrateAsync，順便驗證 migration。'],
    traps: [['測試共用資料，順序改變後失敗', '每個測試開始前清空，或使用不重複的資料。'], ['連線字串沒有覆寫，測試清掉開發資料庫', '測試設定只使用容器提供的連線字串，並在程式中拒絕已知的正式主機。']],
    task: ['寫 public class HealthTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>，含 [Fact] 測試：以 factory.CreateClient() 取得 /health，檢查狀態碼為 HttpStatusCode.OK。', c`using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

public class HealthTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task ReturnsOk()
    {
        using HttpClient http = factory.CreateClient();
        using HttpResponseMessage response = await http.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}`, ['IClassFixture<WebApplicationFactory<Program>>', 'factory.CreateClient()', 'GetAsync("/health")', 'Assert.Equal(HttpStatusCode.OK, response.StatusCode)'], '測試類別的所有測試共用同一個 factory。'],
    quiz: ['為什麼要用真正的 PostgreSQL 執行整合測試？', ['單元測試不能執行', '唯一限制、交易與 SQL 行為才會和正式環境一致', '容器一定比較快', '可以省略 migration'], 1, '記憶體替代品沒有相同的 SQL 與限制行為。'],
    test: { cases: ['替換外部服務後，請求能走完整流程。', '沒有登入得到 401，權限不足得到 403。', '外部服務失敗時回傳 503，不能當成成功。'], code: c`using System.Net;
using System.Security.Claims;
using System.Text.Encodings.Web;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Xunit;

public interface IGradeService { Task<int> GetAsync(string student); }

public sealed class TestAuth(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder)
    : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        string? role = Request.Headers["X-Test-Role"];
        if (string.IsNullOrEmpty(role)) return Task.FromResult(AuthenticateResult.NoResult());
        var user = new ClaimsPrincipal(new ClaimsIdentity([new(ClaimTypes.Name, "amy"), new(ClaimTypes.Role, role)], Scheme.Name));
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(user, Scheme.Name)));
    }
}

public class GradeApiTests
{
    private sealed class FakeGrades(bool fail) : IGradeService
    {
        public Task<int> GetAsync(string student) => fail ? Task.FromException<int>(new HttpRequestException()) : Task.FromResult(90);
    }

    private static async Task<(HttpStatusCode Status, string Body)> Get(string? role, bool fail = false)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Services.AddSingleton<IGradeService>(new FakeGrades(fail));
        builder.Services.AddAuthentication("Test").AddScheme<AuthenticationSchemeOptions, TestAuth>("Test", null);
        builder.Services.AddAuthorization();
        await using var app = builder.Build();
        app.UseAuthentication();
        app.UseAuthorization();
        app.MapGet("/grade", async (IGradeService grades, ClaimsPrincipal user) =>
        {
            try { return Results.Text((await grades.GetAsync(user.Identity!.Name!)).ToString()); }
            catch (HttpRequestException) { return Results.StatusCode(503); }
        }).RequireAuthorization(policy => policy.RequireRole("teacher"));
        await app.StartAsync();
        using var http = app.GetTestClient();
        if (role is not null) http.DefaultRequestHeaders.Add("X-Test-Role", role);
        using var response = await http.GetAsync("/grade");
        return (response.StatusCode, await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task ReturnsGrade()
    {
        Assert.Equal((HttpStatusCode.OK, "90"), await Get("teacher"));
    }

    [Fact]
    public async Task ChecksPermission()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await Get(null)).Status);
        Assert.Equal(HttpStatusCode.Forbidden, (await Get("student")).Status);
    }

    [Fact]
    public async Task ReportsUnavailableService()
    {
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Get("teacher", fail: true)).Status);
    }
}`, debug: '測試得到 500 時，在測試環境查看例外頁內容，或把日誌輸出到 ITestOutputHelper。\n\nTestcontainers 無法啟動，先以 docker info 確認服務正常；CI 需要提供可用的 Docker。', quiz: ['TestAuth 只能用在哪裡？', ['所有環境', '正式環境的管理員', '測試專案', '瀏覽器'], 2, '它相信請求標頭，若部署到正式環境，任何人都能取得權限。'] }
  },
  'web-security': {
    why: '安全的基本原則：不相信輸入、只給必要權限、預設拒絕。OWASP Top 10 列出最常見的風險，其中權限檢查不足居首，因此每個端點都要驗證擁有者，而不只是隱藏按鈕。\n\n常見攻擊與防護：\n\n- SQL injection：使用參數化查詢，不串接文字。\n- XSS：輸出時編碼；Razor 預設會編碼，避免使用 Html.Raw，並加上 CSP。\n- CSRF：Cookie 驗證的寫入操作使用 antiforgery token 與 SameSite。\n- SSRF：伺服器依使用者網址發送請求前，限制協定與允許的主機，且不自動跟隨轉址。\n- 開放轉址：只允許站內路徑。\n\n金鑰放在 user-secrets（開發）或 Key Vault 等服務（正式），不能進入 Git；外洩時必須更換，刪除檔案並不足夠。以 dotnet list package --vulnerable --include-transitive 檢查套件，並啟用 lock file。',
    code: c`#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
using System.Net;
using System.Text.Encodings.Web;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Antiforgery;

var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.WebHost.ConfigureKestrel(options =>
{
    options.AddServerHeader = false;
    options.Limits.MaxRequestBodySize = 1_000_000;
});
builder.Services.AddWebEncoders();                    // 提供 HtmlEncoder
builder.Services.AddAntiforgery();
var app = builder.Build();
app.Use((context, next) =>
{
    IHeaderDictionary headers = context.Response.Headers;
    headers.ContentSecurityPolicy = "default-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";
    headers.XContentTypeOptions = "nosniff";
    headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    return next(context);
});
app.UseAntiforgery();

app.MapGet("/search", (string q, HtmlEncoder encoder) => Results.Content($"<p>搜尋：{encoder.Encode(q)}</p>", "text/html; charset=utf-8"));
app.MapGet("/form", (HttpContext context, IAntiforgery antiforgery) =>
{
    AntiforgeryTokenSet tokens = antiforgery.GetAndStoreTokens(context);
    return Results.Content($"<form method=post action=/transfer><input type=hidden name={tokens.FormFieldName} value={tokens.RequestToken}></form>", "text/html");
});
app.MapPost("/transfer", (IFormCollection form) => $"轉出 {form["points"]} 點");           // 讀取表單時自動檢查 token
app.MapGet("/go", (string next) => SafeLinks.IsLocal(next) ? Results.LocalRedirect(next) : Results.BadRequest());
app.MapGet("/preview", (string url) => SafeLinks.IsAllowed(url) ? "可以取得" : "拒絕");

app.Urls.Add("http://127.0.0.1:0");
await app.StartAsync();
using var handler = new HttpClientHandler { AllowAutoRedirect = false };
using var http = new HttpClient(handler) { BaseAddress = new Uri(app.Urls.First()) };

using HttpResponseMessage search = await http.GetAsync("/search?q=" + Uri.EscapeDataString("<script>alert(1)</script>"));
Console.WriteLine(await search.Content.ReadAsStringAsync());
Console.WriteLine($"CSP：{search.Headers.Contains("Content-Security-Policy")}，Server 標頭：{search.Headers.Server.Count}");

using HttpResponseMessage forged = await http.PostAsync("/transfer", new FormUrlEncodedContent([new("points", "100")]));
Console.WriteLine($"沒有 token：{(int)forged.StatusCode}");
string token = Regex.Match(await http.GetStringAsync("/form"), "value=([^>]+)>").Groups[1].Value;
using HttpResponseMessage valid = await http.PostAsync("/transfer", new FormUrlEncodedContent([new("points", "100"), new("__RequestVerificationToken", token)]));
Console.WriteLine($"有 token：{(int)valid.StatusCode} {await valid.Content.ReadAsStringAsync()}");

foreach (string next in new[] { "/courses", "https://evil.example", "//evil.example" })
{
    Console.Write($"{next} {(int)(await http.GetAsync("/go?next=" + Uri.EscapeDataString(next))).StatusCode}  ");
}
Console.WriteLine();
foreach (string url in new[] { "https://images.example.com/a.png", "http://169.254.169.254/latest/meta-data", "https://images.example.com@evil.example/", "file:///etc/passwd" })
{
    Console.WriteLine($"{url} {await http.GetStringAsync("/preview?url=" + Uri.EscapeDataString(url))}");
}
await app.StopAsync();

static class SafeLinks
{
    private static readonly HashSet<string> Hosts = new(StringComparer.OrdinalIgnoreCase) { "images.example.com" };

    public static bool IsLocal(string path) => path.StartsWith('/') && !path.StartsWith("//") && !path.StartsWith("/\\");

    public static bool IsAllowed(string text) => Uri.TryCreate(text, UriKind.Absolute, out Uri? url)
        && url.Scheme == Uri.UriSchemeHttps && url.IsDefaultPort && url.UserInfo == ""
        && Hosts.Contains(url.IdnHost);                                                       // 只允許清單內的主機
}`,
    out: '<p>搜尋：&lt;script&gt;alert(1)&lt;/script&gt;</p>\nCSP：True，Server 標頭：0\n沒有 token：400\n有 token：200 轉出 100 點\n/courses 302  https://evil.example 400  //evil.example 400  \nhttps://images.example.com/a.png 可以取得\nhttp://169.254.169.254/latest/meta-data 拒絕\nhttps://images.example.com@evil.example/ 拒絕\nfile:///etc/passwd 拒絕',
    walk: ['惡意標籤被編碼成文字，瀏覽器不會執行。', '其他網站無法取得正確 token，因此無法代替使用者送出。', '//evil.example 看似路徑，實際會前往外站。', '169.254.169.254 是雲端主機的內部資訊位址，SSRF 攻擊常以它竊取憑證。'],
    traps: [['以黑名單過濾 <script> 或單引號', '有許多繞過方式。輸出編碼、參數化查詢與允許清單才可靠。'], ['把連線字串提交到 Git，之後再刪除', '歷史紀錄仍存在。立即更換憑證。']],
    task: ['寫 static bool IsAllowedImage(string text)：以 Uri.TryCreate 解析絕對網址，只有協定為 https 且 Host 等於 "images.example.com" 時回傳 true。', c`static bool IsAllowedImage(string text)
{
    return Uri.TryCreate(text, UriKind.Absolute, out Uri? url)
        && url.Scheme == Uri.UriSchemeHttps
        && url.Host == "images.example.com";
}`, ['Uri.TryCreate(text, UriKind.Absolute, out Uri? url)', 'url.Scheme == Uri.UriSchemeHttps', 'url.Host == "images.example.com"'], '不要以 StartsWith 或 Contains 判斷網址。'],
    quiz: ['為什麼不能以 url.Contains("images.example.com") 檢查網址？', ['Contains 太慢', '網址不能是文字', 'https 不支援', '攻擊者可把這段文字放在路徑或帳號部分'], 3, '必須解析後比較真正的主機名稱。'],
    test: { cases: ['允許站內路徑與指定的外部主機。', '各種偽裝的外站網址都要拒絕。', '擁有者以外的人讀取資料，結果與不存在相同。'], code: c`using System.Text.Encodings.Web;
using Xunit;

public static class Safe
{
    public static string ReturnUrl(string? path) =>
        path is ['/', ..] && !path.StartsWith("//") && !path.StartsWith("/\\") && !path.Any(char.IsControl) ? path : "/";

    public static string Comment(string text) => $"<p>{HtmlEncoder.Default.Encode(text)}</p>";

    public static T? Owned<T>(IReadOnlyDictionary<int, (string Owner, T Value)> items, int id, string user) where T : class =>
        items.TryGetValue(id, out var item) && item.Owner == user ? item.Value : null;
}

public class SafeTests
{
    [Fact]
    public void KeepsLocalPath()
    {
        Assert.Equal("/courses?page=2", Safe.ReturnUrl("/courses?page=2"));
    }

    [Theory]
    [InlineData("https://evil.example")]
    [InlineData("//evil.example")]
    [InlineData("/\\evil.example")]
    [InlineData("/ok\r\nSet-Cookie: a=b")]
    [InlineData("")]
    [InlineData(null)]
    public void RejectsUnsafeRedirect(string? path)
    {
        Assert.Equal("/", Safe.ReturnUrl(path));
    }

    [Fact]
    public void EncodesHtml()
    {
        Assert.DoesNotContain("<img", Safe.Comment("<img src=x onerror=alert(1)>"));
    }

    [Fact]
    public void HidesOtherUsersData()
    {
        var notes = new Dictionary<int, (string, string)> { [1] = ("amy", "祕密") };
        Assert.Equal("祕密", Safe.Owned(notes, 1, "amy"));
        Assert.Null(Safe.Owned(notes, 1, "bob"));
        Assert.Null(Safe.Owned(notes, 2, "bob"));
    }
}`, debug: 'CSP 使功能失效時，瀏覽器 Console 會列出被阻擋的來源；先使用 Content-Security-Policy-Report-Only 觀察，再正式啟用。\n\n出現 antiforgery 錯誤，檢查表單是否包含 token，以及多台主機是否共用 Data Protection 金鑰。', quiz: ['API 金鑰已經推送到公開儲存庫，第一步應該做什麼？', ['刪除檔案即可', '立即撤銷並更換金鑰', '改變檔名', '等待是否有人使用'], 1, '公開後就應視為外洩，歷史紀錄與自動掃描都可能取得它。'] }
  },
  observability: {
    why: '可觀測性讓你從外部資料了解系統發生什麼事。三種訊號互相配合：logs 記錄單一事件的細節；metrics 以數字呈現趨勢與警報；traces 顯示一個請求經過哪些服務、各花多久。相同的 trace ID 能把三者連起來。\n\n.NET 內建 ILogger、Meter 與 ActivitySource，OpenTelemetry 負責收集並以標準 OTLP 格式送到 Jaeger、Prometheus、Grafana 或雲端服務，不必綁定單一廠商。\n\n日誌使用具名欄位的訊息範本，例如 "課程 {CourseId} 已建立"，不要使用字串插值，否則無法依欄位搜尋。[LoggerMessage] 效能更好。密碼、token 與個資不可記錄。\n\nMetrics 的標籤只能使用種類有限的值，例如狀態與方法；放入使用者編號會產生大量組合並拖垮系統。警報依使用者感受設定，例如錯誤率與延遲，而且每個警報都要有處理方式。',
    code: c`#:sdk Microsoft.NET.Sdk.Web
#:package OpenTelemetry.Extensions.Hosting@1.*
#:package OpenTelemetry.Instrumentation.AspNetCore@1.*
#:package OpenTelemetry.Exporter.InMemory@1.*
#:property PublishAot=false
using System.Diagnostics;
using System.Diagnostics.Metrics;
using OpenTelemetry.Logs;
using OpenTelemetry.Metrics;
using OpenTelemetry.Resources;
using OpenTelemetry.Trace;

var spans = new List<Activity>();
var metrics = new List<Metric>();
var logs = new List<LogRecord>();
var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Logging.AddFilter("Microsoft", LogLevel.Warning);
builder.Services.AddSingleton<EnrollmentService>();
builder.Services.AddOpenTelemetry()
    .ConfigureResource(resource => resource.AddService("academy-api", serviceVersion: "1.0.0"))
    .WithTracing(tracing => tracing.AddAspNetCoreInstrumentation().AddSource(Telemetry.Name).AddInMemoryExporter(spans))
    .WithMetrics(meters => meters.AddMeter(Telemetry.Name).AddInMemoryExporter(metrics))
    .WithLogging(logging => logging.AddInMemoryExporter(logs), options => options.IncludeFormattedMessage = true);  // 正式環境都改用 AddOtlpExporter
var app = builder.Build();
app.MapPost("/courses/{id:int}/enroll", async (int id, EnrollmentService service) =>
    await service.EnrollAsync(id) ? Results.NoContent() : Results.Conflict());
app.Urls.Add("http://127.0.0.1:0");
await app.StartAsync();

using (var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) })
{
    using var request = new HttpRequestMessage(HttpMethod.Post, "/courses/1/enroll");
    request.Headers.Add("traceparent", "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01");     // 上游服務傳來
    using var first = await http.SendAsync(request);
    using var second = await http.PostAsync("/courses/2/enroll", null);
    Console.WriteLine($"{(int)first.StatusCode} {(int)second.StatusCode}");
}
app.Services.GetRequiredService<MeterProvider>().ForceFlush();
await app.StopAsync();

ActivityTraceId trace = ActivityTraceId.CreateFromString("0af7651916cd43dd8448eb211c80319c");
foreach (Activity span in spans.Where(span => span.TraceId == trace).OrderBy(span => span.StartTimeUtc))
{
    Activity? parent = spans.Find(item => item.SpanId == span.ParentSpanId);
    Console.WriteLine($"span {span.DisplayName} ← {parent?.DisplayName ?? "上游"}");
}
foreach (LogRecord log in logs.Where(log => log.CategoryName == nameof(EnrollmentService)))
{
    Console.WriteLine($"log {log.LogLevel} {log.FormattedMessage}，欄位 {string.Join(",", log.Attributes!.Select(item => item.Key))}，同一 trace：{log.TraceId == trace}");
}
foreach (ref readonly MetricPoint point in metrics.Last(metric => metric.Name == "academy.enrollments").GetMetricPoints())
{
    foreach (var tag in point.Tags) Console.Write($"metric {tag.Key}={tag.Value} ");
    Console.WriteLine(point.GetSumLong());
}
Console.WriteLine($"失敗的 span：{spans.Single(span => span.Status == ActivityStatusCode.Error).DisplayName}");

static class Telemetry
{
    public const string Name = "Academy.Enrollment";
    public static readonly ActivitySource Source = new(Name);
}

sealed partial class EnrollmentService(ILogger<EnrollmentService> logger, IMeterFactory meters)
{
    private readonly Counter<long> enrollments = meters.Create(Telemetry.Name).CreateCounter<long>("academy.enrollments", description: "報名次數");

    public async Task<bool> EnrollAsync(int courseId)
    {
        using Activity? activity = Telemetry.Source.StartActivity("enroll");
        activity?.SetTag("course.id", courseId);                       // 細節放在 trace
        await Task.Delay(1);
        bool success = courseId == 1;
        enrollments.Add(1, new KeyValuePair<string, object?>("result", success ? "success" : "full"));      // 標籤種類有限
        if (success) Enrolled(courseId);
        else
        {
            activity?.SetStatus(ActivityStatusCode.Error, "名額已滿");
            Rejected(courseId);
        }
        return success;
    }

    [LoggerMessage(Level = LogLevel.Information, Message = "課程 {CourseId} 報名成功")]
    private partial void Enrolled(int courseId);

    [LoggerMessage(Level = LogLevel.Warning, Message = "課程 {CourseId} 名額已滿")]
    private partial void Rejected(int courseId);
}`,
    out: '204 409\nspan POST /courses/{id:int}/enroll ← 上游\nspan enroll ← POST /courses/{id:int}/enroll\nlog Information 課程 1 報名成功，欄位 CourseId,{OriginalFormat}，同一 trace：True\nlog Warning 課程 2 名額已滿，欄位 CourseId,{OriginalFormat}，同一 trace：False\nmetric result=success 1\nmetric result=full 1\n失敗的 span：enroll',
    walk: ['請求沿用上游的 trace ID，因此能串起多個服務。', '日誌保留 CourseId 欄位，可以直接篩選某一門課。', '指標只以 success 與 full 分類，不包含課程或使用者編號。', '本機可用 Aspire Dashboard 或 Jaeger 接收 OTLP 並以圖形查看。'],
    traps: [['寫成 logger.LogInformation($"課程 {id}")', '欄位資訊消失，且即使不輸出也會先產生字串。使用訊息範本。'], ['把使用者編號當成 metrics 標籤', '每人產生一組數列，費用與記憶體暴增。放在 log 或 trace。']],
    task: ['寫 static void LogPaid(ILogger logger, int orderId, decimal amount)：以 LogInformation 使用訊息範本「訂單 {OrderId} 已付款 {Amount}」，並依序傳入兩個值。', c`using Microsoft.Extensions.Logging;

static void LogPaid(ILogger logger, int orderId, decimal amount)
{
    logger.LogInformation("訂單 {OrderId} 已付款 {Amount}", orderId, amount);
}`, ['logger.LogInformation(', '"訂單 {OrderId} 已付款 {Amount}"', 'orderId, amount'], '字串前面不要加 $。'],
    quiz: ['想知道一個請求慢在哪個服務，最適合查看什麼？', ['trace', '磁碟大小', 'Git 紀錄', '單元測試'], 0, 'trace 以時間軸顯示每個步驟花費的時間。'],
    test: { cases: ['成功操作增加一次計數，並產生 span。', '結果標籤只能是預先定義的種類。', '失敗時 span 標示錯誤，日誌不能含有密碼。'], code: c`using System.Diagnostics;
using System.Diagnostics.Metrics;
using Xunit;

public sealed class LoginService(Action<string> log) : IDisposable
{
    public static readonly ActivitySource Source = new("Demo.Login");
    private readonly Meter meter = new("Demo.Login");
    private Counter<int>? counter;

    public bool Login(string name, string password)
    {
        using Activity? activity = Source.StartActivity("login");
        bool success = password == "correct";
        (counter ??= meter.CreateCounter<int>("logins")).Add(1, new KeyValuePair<string, object?>("result", success ? "success" : "failure"));
        if (!success) activity?.SetStatus(ActivityStatusCode.Error);
        log($"登入 {name} 結果 {success}");
        return success;
    }

    public void Dispose() => meter.Dispose();
}

public sealed class LoginServiceTests : IDisposable
{
    private readonly List<Activity> spans = [];
    private readonly List<(int Value, string Tag)> counts = [];
    private readonly List<string> logs = [];
    private readonly ActivityListener activities;
    private readonly MeterListener meters = new();
    private readonly LoginService service;

    public LoginServiceTests()
    {
        activities = new() { ShouldListenTo = source => source.Name == "Demo.Login", Sample = (ref ActivityCreationOptions<ActivityContext> _) => ActivitySamplingResult.AllData, ActivityStopped = spans.Add };
        ActivitySource.AddActivityListener(activities);
        meters.InstrumentPublished = (instrument, listener) => { if (instrument.Meter.Name == "Demo.Login") listener.EnableMeasurementEvents(instrument); };
        meters.SetMeasurementEventCallback<int>((_, value, tags, _) => counts.Add((value, $"{tags[0].Key}={tags[0].Value}")));
        meters.Start();
        service = new LoginService(logs.Add);
    }

    public void Dispose() { service.Dispose(); activities.Dispose(); meters.Dispose(); }

    [Fact]
    public void RecordsSuccess()
    {
        service.Login("amy", "correct");
        Assert.Equal([(1, "result=success")], counts);
        Assert.Equal(ActivityStatusCode.Unset, Assert.Single(spans).Status);
    }

    [Fact]
    public void UsesLimitedTags()
    {
        foreach (string name in new[] { "a", "b", "c" }) service.Login(name, "x");
        Assert.Equal("result=failure", Assert.Single(counts.Select(count => count.Tag).Distinct()));
    }

    [Fact]
    public void MarksFailureWithoutLeakingPassword()
    {
        service.Login("amy", "secret-123");
        Assert.Equal(ActivityStatusCode.Error, Assert.Single(spans).Status);
        Assert.DoesNotContain(logs, line => line.Contains("secret-123"));
    }
}`, debug: '沒有 trace 時，確認 AddSource 的名稱與 ActivitySource 完全相同，再檢查 OTEL_EXPORTER_OTLP_ENDPOINT 與取樣設定。\n\nStartActivity 回傳 null 代表沒有人監聽，因此一律以 ?. 使用。', quiz: ['為什麼 metrics 標籤不能使用電子郵件？', ['電子郵件太短', '只能使用數字', '會洩漏個資，也會產生無限多組數列', '標籤不能重複'], 2, '標籤的每種組合都會成為一條數列，種類必須有限。'] }
  },
  'containers-ci': {
    why: '容器把應用與執行環境一起打包，讓開發、測試與正式環境執行相同內容。使用多階段建置：以 SDK 映像檔編譯，最後只複製結果到較小的 ASP.NET Runtime 映像檔。先複製 .csproj 並還原套件，再複製其他檔案，套件沒有改變時就能使用快取。\n\nchiseled 映像檔沒有 shell 與套件管理工具，也不以 root 執行，可減少攻擊面。設定以環境變數提供，雙底線代表階層，例如 ConnectionStrings__Database。\n\nCI 依序還原（使用 lock file）、檢查格式、建置、測試、掃描漏洞，最後產生映像檔。同一個映像檔依序部署到測試與正式環境，並以 commit 編號標記，不要重新建置，也不要依賴 latest。\n\n提供兩種健康檢查：live 確認程序沒有卡死，ready 確認依賴可用。部署失敗時切回上一個映像檔；資料庫變更必須與上一版相容，才能真正回復。',
    code: c`<!-- 檔案：App.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>
  </PropertyGroup>
</Project>
// 檔案：Program.cs
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.Extensions.Diagnostics.HealthChecks;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddHealthChecks().AddCheck("database", () => builder.Configuration.GetConnectionString("Database") is { Length: > 0 }
    ? HealthCheckResult.Healthy() : HealthCheckResult.Unhealthy("沒有連線字串"), tags: ["ready"]);      // 正式專案實際連線測試
var app = builder.Build();
app.MapGet("/", () => new { version = app.Configuration["RELEASE"] ?? "dev", user = Environment.UserName });
app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false });                  // 只確認程序能回應
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Tags.Contains("ready") });
app.Run();
# 檔案：Dockerfile
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /source
COPY *.csproj packages.lock.jso[n] ./
RUN dotnet restore
COPY . .
RUN dotnet publish -c Release -o /app --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled
WORKDIR /app
ARG RELEASE=dev
ENV RELEASE=$RELEASE
COPY --from=build /app .
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "App.dll"]
# 檔案：.dockerignore
bin
obj
.git
**/*.user
**/appsettings.Development.json
# 檔案：.github/workflows/ci.yml
name: CI
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
jobs:
  build:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-dotnet@v4
        with:
          dotnet-version: 10.0.x
      - run: dotnet restore --locked-mode
      - run: dotnet format --verify-no-changes --no-restore
      - run: dotnet build -c Release --no-restore
      - run: dotnet test -c Release --no-build
      - run: dotnet list package --vulnerable --include-transitive
      - uses: docker/login-action@v3
        if: github.ref == 'refs/heads/main'
        with:
          registry: ghcr.io
          username: §{{ github.actor }}
          password: §{{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v6
        with:
          push: §{{ github.ref == 'refs/heads/main' }}
          build-args: RELEASE=§{{ github.sha }}
          tags: ghcr.io/§{{ github.repository }}:§{{ github.sha }}`,
    out: '$ docker build -t academy --build-arg RELEASE=a1b2c3d .\n$ docker run -d --name academy --read-only --tmpfs /tmp -p 8080:8080 academy\n$ curl localhost:8080/\n{"version":"a1b2c3d","user":"app"}\n$ curl localhost:8080/health/live\nHealthy\n$ curl localhost:8080/health/ready\nUnhealthy（503）\n$ docker rm -f academy\n$ docker run -d --name academy -e ConnectionStrings__Database=Host=db -p 8080:8080 academy\n$ curl localhost:8080/health/ready\nHealthy',
    walk: ['建置過程的輸出已省略。.NET 容器預設監聽 8080，不需要 root 權限。', '沒有連線字串時，live 仍正常，ready 則阻止流量進入。', '--read-only 讓檔案系統唯讀，需要暫存時才開放 /tmp。', '版本編號由建置參數寫入，能立即確認正式環境執行哪個 commit。', '第一次在專案執行 dotnet restore，並提交產生的 packages.lock.json。'],
    traps: [['先 COPY . . 再 restore，每次修改程式都重新下載套件', '先只複製 .csproj 與 lock file。'], ['以 ARG 或 ENV 傳入密碼', '會留在映像檔中。建置使用 secret mount，執行時由平台注入。']],
    task: ['寫 Dockerfile 的執行階段：FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled、WORKDIR /app、COPY --from=build /app .、USER $APP_UID，ENTRYPOINT 以 JSON 陣列執行 dotnet App.dll。', c`FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled
WORKDIR /app
COPY --from=build /app .
USER $APP_UID
ENTRYPOINT ["dotnet", "App.dll"]`, ['FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble-chiseled', 'WORKDIR /app', 'COPY --from=build /app .', 'USER $APP_UID', 'ENTRYPOINT ["dotnet", "App.dll"]'], 'chiseled 沒有 shell，因此 ENTRYPOINT 必須使用陣列寫法。'],
    quiz: ['為什麼正式環境不應使用 latest 標籤？', ['latest 不能下載', '無法確定執行哪個版本，也難以準確回復', '映像檔會較大', '只能在 Windows 使用'], 1, '以 commit 或 digest 固定，部署與回復才有明確目標。'],
    test: { cases: ['依賴正常時，live 與 ready 都成功。', '依賴失敗時，只有 ready 回傳 503。', '檢查逾時或拋出例外，也要視為失敗，且不洩漏原因。'], code: c`using System.Net;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Xunit;

public class HealthTests
{
    private static async Task<(HttpStatusCode Live, HttpStatusCode Ready, string Body)> Check(Func<CancellationToken, Task<HealthCheckResult>> check)
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        builder.Services.AddHealthChecks().AddAsyncCheck("database", check, tags: ["ready"], timeout: TimeSpan.FromMilliseconds(50));
        await using var app = builder.Build();
        app.MapHealthChecks("/live", new HealthCheckOptions { Predicate = _ => false });
        app.MapHealthChecks("/ready", new HealthCheckOptions { Predicate = item => item.Tags.Contains("ready") });
        await app.StartAsync();
        using var http = app.GetTestClient();
        using var live = await http.GetAsync("/live");
        using var ready = await http.GetAsync("/ready");
        return (live.StatusCode, ready.StatusCode, await ready.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task ReportsHealthy()
    {
        var result = await Check(_ => Task.FromResult(HealthCheckResult.Healthy()));
        Assert.Equal((HttpStatusCode.OK, HttpStatusCode.OK, "Healthy"), result);
    }

    [Fact]
    public async Task KeepsProcessAliveWhenDependencyFails()
    {
        var result = await Check(_ => Task.FromResult(HealthCheckResult.Unhealthy("db.internal")));
        Assert.Equal((HttpStatusCode.OK, HttpStatusCode.ServiceUnavailable, "Unhealthy"), result);
    }

    [Fact]
    public async Task TreatsTimeoutAndExceptionAsFailure()
    {
        var timeout = await Check(async token => { await Task.Delay(Timeout.Infinite, token); return HealthCheckResult.Healthy(); });
        Assert.Equal(HttpStatusCode.ServiceUnavailable, timeout.Ready);
        var crash = await Check(_ => throw new InvalidOperationException("password=1"));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, crash.Ready);
        Assert.DoesNotContain("password", crash.Body);
    }
}`, debug: '容器啟動後立即結束，以 docker logs 查看錯誤；chiseled 沒有 shell，不能以 docker exec sh 進入，需要時暫時換成一般版本。\n\n無法連線，確認發布的是 8080，且程式監聽所有介面而不是 localhost。', quiz: ['回復到上一版映像檔後仍然錯誤，最可能的原因是什麼？', ['Git 沒有紀錄', '映像檔太小', '健康檢查太快', '資料庫已套用不相容的變更'], 3, '程式可以切回，但資料庫結構不會自動還原，因此變更要相容。'] }
  },
  'aspire-cloud': {
    why: 'Aspire 以 C# 描述整個系統由哪些服務、資料庫與快取組成，並在本機一次啟動，提供連線資訊、服務探索與可觀測儀表板。它取代手動開啟多個終端機、複製連線字串的流程。\n\n主要角色有兩個：AppHost 是編排專案，以 AddDotnetProject、AddPostgres、AddRedis 加入資源，WithReference 傳遞連線資訊，WaitFor 決定啟動順序；ServiceDefaults 是共用設定，統一加入 OpenTelemetry、健康檢查、服務探索與重試。\n\n服務探索讓程式使用邏輯名稱 http://api 呼叫，實際位址由環境決定，程式不必寫死主機與連接埠。\n\nAppHost 只在開發與產生部署設定時使用，正式環境並不執行它；可用 aspire publish 產生 Docker Compose、Kubernetes 或 Azure 的部署檔。只有單一服務的小專案不一定需要 Aspire。微服務會增加網路失敗與部署成本，先以清楚的模組開始。',
    code: c`<!-- 檔案：AppHost/AppHost.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Aspire.Hosting.AppHost" Version="17.0.2" />
    <PackageReference Include="Aspire.Hosting.Dotnet" Version="17.0.2" />
  </ItemGroup>
</Project>
// 檔案：AppHost/Program.cs
using Aspire.Hosting.ApplicationModel;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

var builder = DistributedApplication.CreateBuilder(new DistributedApplicationOptions { Args = args, DisableDashboard = true });
builder.Services.AddLogging(logging => logging.ClearProviders());

var api = builder.AddDotnetProject("api", "../Api/Api.csproj")
    .WithHttpHealthCheck("/health")
    .WithEnvironment("Courses__Featured", "C#");
var web = builder.AddDotnetProject("web", "../Web/Web.csproj")
    .WithReference(api)                                   // 提供 api 的實際位址
    .WaitFor(api)                                         // 等 api 健康後才啟動
    .WithHttpHealthCheck("/health")
    .WithExternalHttpEndpoints();

await using DistributedApplication app = builder.Build();
await app.StartAsync();                                   // 平常只需要 builder.Build().Run();
using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(1));
await app.ResourceNotifications.WaitForResourceHealthyAsync("web", timeout.Token);
Console.WriteLine($"資源：{string.Join("、", new[] { api.Resource.Name, web.Resource.Name })}");

using var http = new HttpClient { BaseAddress = new Uri(web.GetEndpoint("http").Url) };
Console.WriteLine($"首頁：{await http.GetStringAsync("/", timeout.Token)}");
await app.StopAsync();
<!-- 檔案：Api/Api.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>
// 檔案：Api/Program.cs
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddHealthChecks();
var app = builder.Build();
app.MapGet("/featured", (IConfiguration configuration) => configuration["Courses:Featured"]);
app.MapHealthChecks("/health");
app.Run();
// 檔案：Api/Properties/launchSettings.json
{ "profiles": { "http": { "commandName": "Project", "applicationUrl": "http://localhost:5611" } } }
<!-- 檔案：Web/Web.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.Extensions.ServiceDiscovery" Version="10.*" />
    <PackageReference Include="Microsoft.Extensions.Http.Resilience" Version="10.*" />
  </ItemGroup>
</Project>
// 檔案：Web/Properties/launchSettings.json
{ "profiles": { "http": { "commandName": "Project", "applicationUrl": "http://localhost:5612" } } }
// 檔案：Web/Program.cs
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddServiceDiscovery();                    // 以下平常放在共用的 ServiceDefaults 專案
builder.Services.ConfigureHttpClientDefaults(http =>
{
    http.AddStandardResilienceHandler();
    http.AddServiceDiscovery();
});
builder.Services.AddHttpClient("api", client => client.BaseAddress = new Uri("http://api"));      // 邏輯名稱
builder.Services.AddHealthChecks();
var app = builder.Build();
app.MapGet("/", async (IHttpClientFactory clients) => $"推薦課程 {await clients.CreateClient("api").GetStringAsync("/featured")}");
app.MapHealthChecks("/health");
app.Run();`,
    out: '資源：api、web\n首頁：推薦課程 C#',
    walk: ['先執行 dotnet tool install -g Aspire.Cli。存檔後以 dotnet build AppHost 建置，再執行 dotnet AppHost/bin/Debug/net10.0/AppHost.dll，就能看到以上結果。', '平常不必關閉儀表板，在 AppHost 資料夾執行 aspire run，即可在瀏覽器查看每個服務的狀態、日誌與 trace。', 'Web 只知道名稱 api，AppHost 以環境變數提供實際位址。', 'WaitFor 避免 Web 在 API 尚未準備好時就開始接收請求。', '需要資料庫時，安裝 Aspire.Hosting.PostgreSQL，再以 builder.AddPostgres("db").AddDatabase("school") 加入；這需要 Docker 或 Podman。'],
    traps: [['在 Web 中寫死 http://localhost:5001', '部署後無法連線。使用服務名稱與 WithReference。'], ['把 AppHost 部署到正式主機', '它是開發與產生設定的工具。正式環境部署各個服務。']],
    task: ['以 builder.AddDotnetProject("web", "../Web/Web.csproj") 加入網站，WithReference 連到變數 api，並以 WaitFor 等待 api。', c`builder.AddDotnetProject("web", "../Web/Web.csproj")
    .WithReference(api)
    .WaitFor(api);`, ['builder.AddDotnetProject("web", "../Web/Web.csproj")', '.WithReference(api)', '.WaitFor(api)'], 'WithReference 傳遞位址，WaitFor 決定啟動順序。'],
    quiz: ['WithReference(api) 的主要作用是什麼？', ['把 api 的原始碼複製過來', '讓兩個服務合併成一個', '自動建立資料表', '把 api 的連線資訊提供給使用它的服務'], 3, '服務透過設定取得位址，因此換環境時不必修改程式。'],
    test: { cases: ['邏輯名稱解析成設定的實際位址。', '沒有設定的名稱維持原樣，交由 DNS 處理。', '必要設定缺少時，啟動階段就要失敗。'], code: c`using System.ComponentModel.DataAnnotations;
using System.Net;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.ServiceDiscovery;
using Xunit;

public sealed class ApiOptions { [Required] public string? Featured { get; set; } }

public class ServiceDiscoveryTests
{
    private sealed class CaptureHandler : HttpMessageHandler
    {
        public Uri? Address { get; private set; }
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Address = request.RequestUri;
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK));
        }
    }

    private static async Task<Uri?> Resolve(string address)
    {
        var configuration = new ConfigurationBuilder().AddInMemoryCollection([new("services:api:http:0", "http://10.0.0.5:8080")]).Build();
        var handler = new CaptureHandler();
        var services = new ServiceCollection().AddSingleton<IConfiguration>(configuration).AddLogging().AddServiceDiscovery();
        services.AddHttpClient("test").AddServiceDiscovery().ConfigurePrimaryHttpMessageHandler(() => handler);
        await using var provider = services.BuildServiceProvider();
        await provider.GetRequiredService<IHttpClientFactory>().CreateClient("test").GetAsync(address);
        return handler.Address;
    }

    [Fact]
    public async Task ResolvesServiceName()
    {
        Assert.Equal(new Uri("http://10.0.0.5:8080/courses"), await Resolve("http://api/courses"));
    }

    [Fact]
    public async Task KeepsUnknownName()
    {
        Assert.Equal(new Uri("http://other/courses"), await Resolve("http://other/courses"));
    }

    [Fact]
    public async Task FailsAtStartupWhenSettingIsMissing()
    {
        var builder = Host.CreateApplicationBuilder();
        builder.Services.AddOptions<ApiOptions>().ValidateDataAnnotations().ValidateOnStart();
        using var host = builder.Build();
        await Assert.ThrowsAsync<OptionsValidationException>(() => host.StartAsync());
    }
}`, debug: '服務一直停在 Waiting，查看它等待的資源是否健康，再看該資源的主控台紀錄。\n\n找不到主機 api 時，檢查 WithReference、AddServiceDiscovery，以及 HttpClient 是否由 IHttpClientFactory 建立。', quiz: ['ValidateOnStart 有什麼好處？', ['設定錯誤時立即停止，不必等到使用者操作才失敗', '讓服務永遠不會停止', '自動產生正確設定', '略過健康檢查'], 0, '提早失敗能阻止有問題的版本接收流量。'] }
  }
};
