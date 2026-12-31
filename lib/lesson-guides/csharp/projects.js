import { code as c } from '../code.js';

export default {
  'console-project': {
    why: '這個專案製作命令列記帳本，把前面學過的物件、集合、檔案與例外整合成可以每天使用的工具。先寫下使用方式：add 新增、list 查詢、report 統計，再決定程式結構。\n\n把程式分成三層：Program 處理參數與顯示；Ledger 負責規則；LedgerFile 負責讀寫。規則不直接呼叫 Console，因此容易測試，日後也能換成網站。\n\n金額使用 decimal，日期使用 DateOnly。資料先寫入暫存檔再取代，避免中途失敗而損壞；格式中加入版本號，方便日後升級。\n\n遵守命令列慣例：成功回傳 0，使用錯誤回傳 2，其他失敗回傳 1；結果寫到標準輸出，錯誤寫到標準錯誤，才能與其他工具串接。完成後可再加入刪除、CSV 匯出，並以 System.CommandLine 套件支援說明與自動完成。',
    code: c`#:property PublishAot=false
using System.Globalization;
using System.Text.Json;

if (args.Length > 0)                                   // 例：dotnet run Program.cs -- add 餐費 120 午餐
{
    return new App("ledger.json", Console.Out, Console.Error, TimeProvider.System).Run(args);
}

// 沒有參數時示範一連串操作
string folder = Directory.CreateTempSubdirectory("ledger-").FullName;
try
{
    string[] commands = ["add 餐費 120 午餐", "add 交通 35.5 公車", "add 餐費 80", "add 餐費 -5", "list 餐費", "report", "fly"];
    foreach (string command in commands)
    {
        Console.WriteLine($"> {command}");
        int code = new App(Path.Combine(folder, "ledger.json"), Console.Out, Console.Out, new Clock()).Run(command.Split(' '));
        if (code != 0) Console.WriteLine($"（結束代碼 {code}）");
    }
    return 0;
}
finally
{
    Directory.Delete(folder, recursive: true);
}

record Entry(int Id, DateOnly Date, string Category, decimal Amount, string Note);

sealed class Ledger(IEnumerable<Entry> initial)
{
    private readonly List<Entry> entries = [.. initial];
    public IReadOnlyList<Entry> Entries => entries;

    public Entry Add(DateOnly date, string category, decimal amount, string note)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(category);
        if (amount <= 0 || decimal.Round(amount, 2) != amount) throw new ArgumentException("金額必須大於 0，最多兩位小數");
        var entry = new Entry(entries.Count == 0 ? 1 : entries.Max(item => item.Id) + 1, date, category, amount, note);
        entries.Add(entry);
        return entry;
    }

    public IEnumerable<(string Category, int Count, decimal Total)> Report() => entries
        .GroupBy(entry => entry.Category)
        .Select(group => (group.Key, group.Count(), group.Sum(entry => entry.Amount)))
        .OrderByDescending(row => row.Item3);
}

sealed class LedgerFile(string path)
{
    private sealed record Document(int Version, List<Entry> Entries);

    public Ledger Load()
    {
        if (!File.Exists(path)) return new Ledger([]);
        var document = JsonSerializer.Deserialize<Document>(File.ReadAllText(path));
        return document is { Version: 1 } ? new Ledger(document.Entries) : throw new InvalidDataException("不支援的資料版本");
    }

    public void Save(Ledger ledger)
    {
        string temporary = path + ".tmp";
        File.WriteAllText(temporary, JsonSerializer.Serialize(new Document(1, [.. ledger.Entries])));
        File.Move(temporary, path, overwrite: true);
    }
}

sealed class App(string path, TextWriter output, TextWriter errors, TimeProvider time)
{
    public int Run(string[] args)
    {
        try
        {
            var file = new LedgerFile(path);
            Ledger ledger = file.Load();
            switch (args)
            {
                case ["add", var category, var text, .. var note] when decimal.TryParse(text, NumberStyles.Number, CultureInfo.InvariantCulture, out decimal amount):
                    Entry added = ledger.Add(DateOnly.FromDateTime(time.GetLocalNow().DateTime), category, amount, string.Join(' ', note));
                    file.Save(ledger);
                    output.WriteLine($"已新增 #{added.Id}");
                    return 0;
                case ["list", .. var filter]:
                    foreach (Entry entry in ledger.Entries.Where(entry => filter.Length == 0 || filter.Contains(entry.Category)))
                    {
                        output.WriteLine($"#{entry.Id} {entry.Date:yyyy-MM-dd} {entry.Category} {entry.Amount:0.00} {entry.Note}".TrimEnd());
                    }
                    return 0;
                case ["report"]:
                    foreach (var (category, count, total) in ledger.Report()) output.WriteLine($"{category} {count} 筆，{total:0.00} 元");
                    output.WriteLine($"合計 {ledger.Entries.Sum(entry => entry.Amount):0.00} 元");
                    return 0;
                default:
                    errors.WriteLine("用法：add <分類> <金額> [備註]｜list [分類]｜report");
                    return 2;
            }
        }
        catch (ArgumentException error)
        {
            errors.WriteLine($"輸入錯誤：{error.Message}");
            return 2;
        }
        catch (Exception error) when (error is IOException or JsonException or InvalidDataException or UnauthorizedAccessException)
        {
            errors.WriteLine($"無法讀寫資料：{error.Message}");
            return 1;
        }
    }
}

sealed class Clock : TimeProvider { public override DateTimeOffset GetUtcNow() => new(2026, 1, 10, 4, 0, 0, TimeSpan.Zero); }`,
    out: '> add 餐費 120 午餐\n已新增 #1\n> add 交通 35.5 公車\n已新增 #2\n> add 餐費 80\n已新增 #3\n> add 餐費 -5\n輸入錯誤：金額必須大於 0，最多兩位小數\n（結束代碼 2）\n> list 餐費\n#1 2026-01-10 餐費 120.00 午餐\n#3 2026-01-10 餐費 80.00\n> report\n餐費 2 筆，200.00 元\n交通 1 筆，35.50 元\n合計 235.50 元\n> fly\n用法：add <分類> <金額> [備註]｜list [分類]｜report\n（結束代碼 2）',
    walk: ['清單模式直接描述每個指令的格式，不必逐一檢查長度。', '每個指令都重新載入檔案，證明資料確實保存。', '輸入錯誤時沒有寫入檔案，原有資料不變。', '輸出與時間都由外部傳入，因此測試不需要攔截 Console。'],
    traps: [['資料檔損壞時當成空白帳本，下一次保存就覆蓋全部資料', '格式錯誤必須停止並回報，不可自動清空。'], ['以 double 保存金額，合計出現 35.499999', '使用 decimal。']],
    task: ['寫 static (string Category, decimal Amount)? ParseAdd(string[] args)：以清單模式比對 ["add", var category, var text]，且 decimal.TryParse 成功、金額大於 0 時回傳 tuple，否則回傳 null。', c`static (string Category, decimal Amount)? ParseAdd(string[] args)
{
    if (args is ["add", var category, var text]
        && decimal.TryParse(text, out decimal amount)
        && amount > 0)
    {
        return (category, amount);
    }
    return null;
}`, ['args is ["add", var category, var text]', 'decimal.TryParse(text, out decimal amount)', 'amount > 0', 'return (category, amount)', 'return null'], '清單模式會同時檢查長度與第一個內容。'],
    quiz: ['命令列程式發生使用錯誤時，應該怎麼做？', ['印出錯誤並回傳 0', '把說明寫到標準錯誤，並回傳非 0', '顯示完整堆疊', '不顯示任何內容'], 1, '其他程式與自動化流程會依結束代碼判斷是否成功。'],
    test: { cases: ['新增後可正確統計各分類。', '編號在既有資料之後繼續，沒有備註也可以。', '金額錯誤時拒絕，資料保持不變。'], code: c`using Xunit;

public record Entry(int Id, string Category, decimal Amount);
public sealed class Ledger(IEnumerable<Entry> initial)
{
    private readonly List<Entry> entries = [.. initial];
    public IReadOnlyList<Entry> Entries => entries;

    public Entry Add(string category, decimal amount)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(category);
        if (amount <= 0 || decimal.Round(amount, 2) != amount) throw new ArgumentException("金額錯誤", nameof(amount));
        var entry = new Entry(entries.Select(item => item.Id).DefaultIfEmpty().Max() + 1, category, amount);
        entries.Add(entry);
        return entry;
    }

    public Dictionary<string, decimal> Totals() => entries.GroupBy(entry => entry.Category).ToDictionary(group => group.Key, group => group.Sum(entry => entry.Amount));
}

public class LedgerTests
{
    [Fact]
    public void SummarizesCategories()
    {
        var ledger = new Ledger([]);
        ledger.Add("餐費", 120);
        ledger.Add("餐費", 0.5m);
        ledger.Add("交通", 35);
        Assert.Equal(120.5m, ledger.Totals()["餐費"]);
        Assert.Equal(35, ledger.Totals()["交通"]);
    }

    [Fact]
    public void ContinuesNumbering()
    {
        Assert.Equal(1, new Ledger([]).Add("a", 1).Id);
        Assert.Equal(8, new Ledger([new Entry(7, "a", 1)]).Add("a", 0.01m).Id);
    }

    [Theory]
    [InlineData("餐費", 0)]
    [InlineData("餐費", -1)]
    [InlineData("餐費", 1.005)]
    [InlineData(" ", 10)]
    public void RejectsInvalidEntry(string category, double amount)
    {
        var ledger = new Ledger([]);
        Assert.Throws<ArgumentException>(() => ledger.Add(category, (decimal)amount));
        Assert.Empty(ledger.Entries);
    }
}`, debug: '程式收到的參數與預期不同時，先印出 args 的數量與內容；含空白的文字要加引號。\n\n資料沒有保存，印出 Path.GetFullPath(path)，確認寫入哪個資料夾。', quiz: ['為什麼 App 從建構子接收 TextWriter？', ['讓程式變快', '檔案只能這樣讀取', '測試時可以傳入 StringWriter 檢查輸出', '避免使用 decimal'], 2, '不直接依賴 Console，輸出就能被測試或轉向。'] }
  },
  'library-project': {
    why: '這個專案把可重複使用的功能做成 NuGet 套件。類庫一旦發布，其他人就會依賴它，因此公開的介面越小越好：只有真正需要的型別設為 public，其餘使用 internal。\n\n公開 API 要有 XML 文件、清楚的例外與可空標示。套件資訊寫在 .csproj：PackageId、Version、說明、授權與 README。以多目標（net8.0;net10.0）支援不同使用者；依賴越少，版本衝突也越少。\n\n版本使用 SemVer：修正錯誤增加第三位，新增相容功能增加第二位，不相容變更增加第一位。啟用 package validation 可在打包時與上一版比較，發現不小心刪除的 API。要移除的功能先標示 [Obsolete]，至少經過一個主要版本再刪除。\n\n發布前在另一個專案安裝打包結果實際使用。啟用 Source Link 與 symbols，使用者才能進入原始碼除錯。發布以 CI 執行，金鑰不可放在專案。',
    code: c`<!-- 檔案：Academy.Pagination/Academy.Pagination.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFrameworks>net8.0;net10.0</TargetFrameworks>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <PackageId>Academy.Pagination</PackageId>
    <Version>1.1.0</Version>
    <Authors>Academy</Authors>
    <Description>計算分頁範圍的小型工具。</Description>
    <PackageLicenseExpression>MIT</PackageLicenseExpression>
    <PackageReadmeFile>README.md</PackageReadmeFile>
    <GenerateDocumentationFile>true</GenerateDocumentationFile>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <EnablePackageValidation>true</EnablePackageValidation>
    <IncludeSymbols>true</IncludeSymbols>
    <SymbolPackageFormat>snupkg</SymbolPackageFormat>
  </PropertyGroup>
  <ItemGroup>
    <None Include="README.md" Pack="true" PackagePath="/" />
  </ItemGroup>
</Project>
# 檔案：Academy.Pagination/README.md
計算分頁：´Page.Create(totalItems: 95, pageSize: 10, number: 3)´
// 檔案：Academy.Pagination/Page.cs
namespace Academy.Pagination;

/// <summary>某一頁的位置資訊，建立後不可改變。</summary>
/// <param name="Number">目前頁碼，從 1 開始。</param>
/// <param name="Size">每頁筆數。</param>
/// <param name="TotalPages">總頁數，沒有資料時為 1。</param>
public sealed record Page(int Number, int Size, int TotalPages)
{
    /// <summary>查詢資料時要略過的筆數。</summary>
    public int Skip => (Number - 1) * Size;

    /// <summary>是否還有下一頁。</summary>
    public bool HasNext => Number < TotalPages;

    /// <summary>建立分頁資訊；頁碼超出範圍時，會調整到最近的有效頁。</summary>
    /// <exception cref="ArgumentOutOfRangeException">筆數為負，或每頁筆數不是 1 到 100。</exception>
    public static Page Create(int totalItems, int pageSize, int number)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(totalItems);
        ArgumentOutOfRangeException.ThrowIfLessThan(pageSize, 1);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(pageSize, 100);
        int pages = PageMath.Count(totalItems, pageSize);
        return new Page(Math.Clamp(number, 1, pages), pageSize, pages);
    }

    /// <summary>舊名稱，請改用 <see cref="Create"/>。</summary>
    [Obsolete("請改用 Page.Create，將在 2.0 移除。")]
    public static Page Of(int totalItems, int pageSize, int number) => Create(totalItems, pageSize, number);
}

internal static class PageMath                     // 使用者看不到，日後可自由修改
{
    public static int Count(int totalItems, int pageSize) => Math.Max(1, (int)Math.Ceiling(totalItems / (double)pageSize));
}
<!-- 檔案：Consumer/Consumer.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
    <RestoreAdditionalProjectSources>../packages</RestoreAdditionalProjectSources>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Academy.Pagination" Version="1.1.0" />
  </ItemGroup>
</Project>
// 檔案：Consumer/Program.cs
using Academy.Pagination;

Page page = Page.Create(totalItems: 95, pageSize: 10, number: 3);
Console.WriteLine($"{page} Skip={page.Skip} HasNext={page.HasNext}");
Console.WriteLine($"超出範圍 → 第 {Page.Create(95, 10, 99).Number} 頁；沒有資料 → 共 {Page.Create(0, 10, 1).TotalPages} 頁");
try
{
    Page.Create(10, 0, 1);
}
catch (ArgumentOutOfRangeException error)
{
    Console.WriteLine($"{error.ParamName} 不正確");
}
Console.WriteLine($"公開型別：{string.Join("、", typeof(Page).Assembly.GetExportedTypes().Select(type => type.Name))}");`,
    out: '$ dotnet pack Academy.Pagination -o packages\n$ ls packages\nAcademy.Pagination.1.1.0.nupkg\nAcademy.Pagination.1.1.0.snupkg\n$ dotnet run --project Consumer\nPage { Number = 3, Size = 10, TotalPages = 10, Skip = 20, HasNext = True } Skip=20 HasNext=True\n超出範圍 → 第 10 頁；沒有資料 → 共 1 頁\npageSize 不正確\n公開型別：Page',
    walk: ['Consumer 安裝的是打包結果，不是直接參考專案，能發現遺漏檔案。', 'PageMath 為 internal，沒有成為公開承諾。', '缺少 XML 文件會產生警告，並因 TreatWarningsAsErrors 而使建置失敗。', '第一次發布後加入 PackageValidationBaselineVersion，打包時就會檢查與該版本是否相容。'],
    traps: [['在公開介面方法加入新參數，舊程式執行時出現 MissingMethodException', '新增多載並保留原方法，或提升主要版本。'], ['以相同版本重新打包，使用者仍得到舊內容', 'NuGet 依版本快取。每次修改都增加版本。']],
    task: ['寫 public static class Slug，含 XML <summary> 註解的 public static string Create(string text)：以 ArgumentException.ThrowIfNullOrWhiteSpace 檢查，再回傳 Trim、ToLowerInvariant 並將空白換成 - 的文字。', c`public static class Slug
{
    /// <summary>把標題轉成網址代稱。</summary>
    public static string Create(string text)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(text);
        return text.Trim().ToLowerInvariant().Replace(' ', '-');
    }
}`, ['public static class Slug', '/// <summary>', 'ArgumentException.ThrowIfNullOrWhiteSpace(text)', '.ToLowerInvariant()', ".Replace(' ', '-')"], 'XML 註解使用三個斜線，寫在方法上方。'],
    quiz: ['移除一個公開方法，依 SemVer 應如何改版本 1.4.2？', ['1.4.3', '1.5.0', '1.4.2-beta', '2.0.0'], 3, '這是不相容變更，需要增加主要版本。'],
    test: { cases: ['正常頁碼得到正確範圍。', '沒有資料、最後一頁與超出範圍的頁碼。', '公開 API 清單改變時，測試要提醒是否有意。'], code: c`using System.Reflection;
using Xunit;

public sealed record Page(int Number, int Size, int TotalPages)
{
    public int Skip => (Number - 1) * Size;
    public static Page Create(int totalItems, int pageSize, int number)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(totalItems);
        ArgumentOutOfRangeException.ThrowIfLessThan(pageSize, 1);
        int pages = Math.Max(1, (int)Math.Ceiling(totalItems / (double)pageSize));
        return new Page(Math.Clamp(number, 1, pages), pageSize, pages);
    }
}

public class PageTests
{
    [Fact]
    public void CalculatesSkip()
    {
        Assert.Equal(20, Page.Create(95, 10, 3).Skip);
        Assert.Equal(10, Page.Create(95, 10, 3).TotalPages);
    }

    [Theory]
    [InlineData(0, 1, 1, 1)]
    [InlineData(20, 2, 2, 2)]
    [InlineData(21, 99, 3, 3)]
    [InlineData(21, -5, 1, 3)]
    public void HandlesBoundaries(int total, int number, int expectedNumber, int expectedPages)
    {
        var page = Page.Create(total, 10, number);
        Assert.Equal((expectedNumber, expectedPages), (page.Number, page.TotalPages));
    }

    [Fact]
    public void KeepsPublicApi()
    {
        var names = typeof(Page).GetProperties(BindingFlags.Public | BindingFlags.Instance).Select(property => property.Name).Order();
        Assert.Equal(["Number", "Size", "Skip", "TotalPages"], names);
    }
}`, debug: '使用者找不到型別時，以 dotnet list package 確認安裝版本，再檢查 namespace 與目標框架。\n\n本機測試仍使用舊版，增加預覽版本號（例如 1.2.0-preview.2），不要清除整個 NuGet 快取。', quiz: ['為什麼內部工具類別使用 internal？', ['執行較快', '日後可以修改，不影響使用者', '才能寫入 XML 文件', 'NuGet 不接受 public'], 1, '每個 public 成員都是對使用者的承諾。'] }
  },
  'worker-project': {
    why: '這個專案製作可靠的背景工作服務：重新啟動不會遺失工作、可以同時執行多台、同一工作不會重複產生結果。\n\n工作保存在資料庫，而不是只放在記憶體。Worker 以一個 UPDATE 同時選取並標記工作，取得有期限的 lease；處理途中當機時，期限過後其他 worker 能接手。完成時檢查 lease 仍屬於自己，避免過期的 worker 覆蓋結果。\n\n由於仍可能重複執行，寫入結果要使用工作編號的唯一限制，也就是冪等。暫時失敗以遞增間隔重試，超過次數移到 dead letter，保留錯誤供人工檢查。\n\n停止服務時不再領取新工作，並等待進行中的完成。需要觀測的數字是等待數量、最舊工作的等待時間、成功與失敗次數；只看 CPU 無法發現工作堆積。PostgreSQL 可使用 FOR UPDATE SKIP LOCKED 提高效率。',
    code: c`#:package Microsoft.Data.Sqlite@10.0.*
#:package Microsoft.Extensions.Hosting@10.0.*
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

string path = Path.Combine(Path.GetTempPath(), $"jobs-{Guid.NewGuid():N}.db");
var store = new JobStore($"Data Source={path};Pooling=False");
store.Create();
foreach (string email in new[] { "amy@example.com", "retry@example.com", "broken@example.com", "bob@example.com" }) store.Enqueue(email);
store.Claim("已當機的 worker", TimeSpan.FromMilliseconds(-1));        // 模擬領取後當機，lease 已經過期

try
{
    var builder = Host.CreateApplicationBuilder(args);
    builder.Logging.ClearProviders();
    builder.Services.AddSingleton(store);
    builder.Services.AddSingleton<IHostedService>(new MailWorker(store, "worker-1"));
    builder.Services.AddSingleton<IHostedService>(new MailWorker(store, "worker-2"));
    using IHost host = builder.Build();
    await host.StartAsync();
    while (store.Count("queued", "running") > 0) await Task.Delay(10);
    await host.StopAsync();
    foreach (string line in store.Describe()) Console.WriteLine(line);
    Console.WriteLine($"寄出 {store.SentCount()} 封，沒有重複");
}
finally
{
    File.Delete(path);
}

sealed record Job(int Id, string Email, int Attempts);

sealed class JobStore(string connectionString)
{
    private T Execute<T>(string sql, Func<SqliteCommand, T> run, params (string Name, object Value)[] parameters)
    {
        using var connection = new SqliteConnection(connectionString);
        connection.Open();
        using SqliteCommand command = connection.CreateCommand();
        command.CommandText = sql;
        foreach (var (name, value) in parameters) command.Parameters.AddWithValue(name, value);
        return run(command);
    }

    private static double Now => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    public void Create() => Execute("""
        CREATE TABLE Jobs (Id INTEGER PRIMARY KEY, Email TEXT NOT NULL, Status TEXT NOT NULL DEFAULT 'queued',
            Attempts INTEGER NOT NULL DEFAULT 0, AvailableAt REAL NOT NULL, Owner TEXT, Error TEXT);
        CREATE TABLE Sent (JobId INTEGER PRIMARY KEY, Email TEXT NOT NULL);
        """, command => command.ExecuteNonQuery());

    public void Enqueue(string email) => Execute("INSERT INTO Jobs (Email, AvailableAt) VALUES ($email, $now)", command => command.ExecuteNonQuery(), ("$email", email), ("$now", Now));

    // 選取與標記在同一個 SQL 完成，兩個 worker 不會領到同一筆；AvailableAt 在執行期間代表 lease 到期時間
    public Job? Claim(string owner, TimeSpan lease) => Execute("""
        UPDATE Jobs SET Status = 'running', Owner = $owner, Attempts = Attempts + 1, AvailableAt = $until
        WHERE Id = (SELECT Id FROM Jobs WHERE Status IN ('queued', 'running') AND AvailableAt <= $now ORDER BY AvailableAt, Id LIMIT 1)
        RETURNING Id, Email, Attempts
        """, command =>
    {
        using SqliteDataReader reader = command.ExecuteReader();
        return reader.Read() ? new Job(reader.GetInt32(0), reader.GetString(1), reader.GetInt32(2)) : null;
    }, ("$owner", owner), ("$until", Now + lease.TotalMilliseconds), ("$now", Now));

    public void RecordSent(Job job) => Execute("INSERT INTO Sent (JobId, Email) VALUES ($id, $email) ON CONFLICT (JobId) DO NOTHING", command => command.ExecuteNonQuery(), ("$id", job.Id), ("$email", job.Email));

    // 只有仍持有 lease 的 worker 可以更新
    public bool Finish(Job job, string owner, string status, TimeSpan delay, string error) => Execute(
        "UPDATE Jobs SET Status = $status, AvailableAt = $at, Error = $error, Owner = NULL WHERE Id = $id AND Owner = $owner",
        command => command.ExecuteNonQuery() == 1, ("$status", status), ("$at", Now + delay.TotalMilliseconds), ("$error", error), ("$id", job.Id), ("$owner", owner));

    public long Count(params string[] statuses) => statuses.Sum(status => Execute("SELECT COUNT(*) FROM Jobs WHERE Status = $status", command => (long)command.ExecuteScalar()!, ("$status", status)));
    public long SentCount() => Execute("SELECT COUNT(*) FROM Sent", command => (long)command.ExecuteScalar()!);

    public List<string> Describe() => Execute("SELECT Email, Status, Attempts, Error FROM Jobs ORDER BY Id", command =>
    {
        var lines = new List<string>();
        using SqliteDataReader reader = command.ExecuteReader();
        while (reader.Read()) lines.Add($"{reader.GetString(0)} {reader.GetString(1)}，嘗試 {reader.GetInt32(2)} 次 {reader.GetString(3)}".TrimEnd());
        return lines;
    });
}

sealed class MailWorker(JobStore store, string name) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            if (store.Claim(name, TimeSpan.FromSeconds(30)) is not { } job)
            {
                try { await Task.Delay(10, stoppingToken); } catch (OperationCanceledException) { }
                continue;
            }
            try
            {
                await SendAsync(job);
                store.Finish(job, name, "done", TimeSpan.Zero, "");
            }
            catch (Exception error)
            {
                bool retry = job.Attempts < 3;
                store.Finish(job, name, retry ? "queued" : "dead", TimeSpan.FromMilliseconds(5 * Math.Pow(2, job.Attempts)), retry ? "" : error.Message);
            }
        }
    }

    private async Task SendAsync(Job job)
    {
        await Task.Delay(1);
        if (job.Email.StartsWith("broken") || (job.Email.StartsWith("retry") && job.Attempts < 2)) throw new IOException("郵件伺服器拒絕");
        store.RecordSent(job);                       // 實際寄信時，把工作編號交給郵件服務作為 idempotency key
    }
}`,
    out: 'amy@example.com done，嘗試 2 次\nretry@example.com done，嘗試 2 次\nbroken@example.com dead，嘗試 3 次 郵件伺服器拒絕\nbob@example.com done，嘗試 1 次\n寄出 3 封，沒有重複',
    walk: ['第一筆由已當機的 worker 領取，lease 過期後由其他 worker 接手，因此嘗試 2 次。', '兩個 worker 同時執行，每筆仍只有一個擁有者。', '失敗後調整 AvailableAt 延後再試，不會占用 worker 等待。', 'Finish 檢查 Owner，lease 被接手後，舊 worker 無法改變狀態。'],
    traps: [['先 SELECT 再 UPDATE 領取工作，兩個 worker 拿到同一筆', '在同一個 UPDATE 完成，或使用 FOR UPDATE SKIP LOCKED。'], ['工作時間比 lease 長，途中被其他 worker 接手', '定期延長 lease，或依實際時間設定較長期限。']],
    task: ['寫 static TimeSpan RetryDelay(int attempt)：以 1 秒為基礎，每次加倍（第 1 次為 1 秒），最多 60 秒。', c`static TimeSpan RetryDelay(int attempt)
{
    double seconds = Math.Pow(2, attempt - 1);
    return TimeSpan.FromSeconds(Math.Min(seconds, 60));
}`, ['Math.Pow(2, attempt - 1)', 'Math.Min(seconds, 60)', 'TimeSpan.FromSeconds('], '先計算指數，再限制最大值。'],
    quiz: ['為什麼領取的工作需要設定 lease 期限？', ['減少資料表欄位', '加快寄信', 'worker 當機後，其他 worker 才能接手', '避免使用資料庫'], 2, '沒有期限時，當機的工作會永遠停在執行中。'],
    test: { cases: ['領取後，其他 worker 不能取得相同工作。', 'lease 剛好到期時，可由其他人接手。', '已失去 lease 的 worker 不能標示完成。'], code: c`using Microsoft.Extensions.Time.Testing;
using Xunit;

public sealed class JobQueue(TimeProvider time)
{
    private sealed class Job { public required int Id; public string? Owner; public DateTimeOffset Until; public bool Done; }
    private readonly List<Job> jobs = [];
    private readonly Lock gate = new();

    public void Add(int id) { lock (gate) jobs.Add(new Job { Id = id }); }

    public int? Claim(string owner, TimeSpan lease)
    {
        lock (gate)
        {
            var job = jobs.Find(item => !item.Done && (item.Owner is null || item.Until <= time.GetUtcNow()));
            if (job is null) return null;
            (job.Owner, job.Until) = (owner, time.GetUtcNow() + lease);
            return job.Id;
        }
    }

    public bool Complete(int id, string owner)
    {
        lock (gate)
        {
            var job = jobs.Find(item => item.Id == id && !item.Done && item.Owner == owner && item.Until > time.GetUtcNow());
            if (job is null) return false;
            return job.Done = true;
        }
    }
}

public class JobQueueTests
{
    private static readonly TimeSpan Lease = TimeSpan.FromSeconds(30);
    private readonly FakeTimeProvider time = new();
    private readonly JobQueue queue;

    public JobQueueTests()
    {
        queue = new JobQueue(time);
        queue.Add(1);
    }

    [Fact]
    public void GivesJobToOneWorker()
    {
        Assert.Equal(1, queue.Claim("a", Lease));
        Assert.Null(queue.Claim("b", Lease));
        Assert.True(queue.Complete(1, "a"));
        Assert.False(queue.Complete(1, "a"));
    }

    [Fact]
    public void AllowsTakeoverAfterLease()
    {
        queue.Claim("a", Lease);
        time.Advance(Lease - TimeSpan.FromTicks(1));
        Assert.Null(queue.Claim("b", Lease));
        time.Advance(TimeSpan.FromTicks(1));
        Assert.Equal(1, queue.Claim("b", Lease));
    }

    [Fact]
    public void RejectsExpiredOwner()
    {
        queue.Claim("a", Lease);
        time.Advance(Lease);
        queue.Claim("b", Lease);
        Assert.False(queue.Complete(1, "a"));
        Assert.True(queue.Complete(1, "b"));
    }
}`, debug: '工作堆積時，先看最舊一筆等待多久，再分辨是處理太慢、不斷重試，還是 worker 沒有執行。\n\n出現重複結果，檢查 lease 是否短於處理時間，以及外部服務是否收到相同的 idempotency key。', quiz: ['dead letter 的用途是什麼？', ['保存多次失敗的工作，等待人工檢查', '刪除成功的工作', '加速資料庫', '儲存使用者密碼'], 0, '避免壞掉的工作無限重試，同時保留處理所需的資訊。'] }
  },
  'web-api-project': {
    why: '這個專案完成可供前端使用的課程 API。先定義契約：查詢支援搜尋與分頁；建立、修改需要教師權限；報名不可超過名額；進度以即時串流通知。\n\n資料以 EF Core 保存，DTO 與實體分開。列表使用固定排序與分頁上限，避免一次取出全部。修改採用 ETag：回應附上版本，用戶端以 If-Match 送回；沒有提供回傳 428，版本不符回傳 412，避免互相覆蓋。\n\n熱門查詢使用快取，寫入後清除。.NET 10 可用 TypedResults.ServerSentEvents 傳送即時進度，適合伺服器單向推送。\n\n錯誤一律採用 Problem Details，並產生 OpenAPI 文件，讓前端能自動建立型別。範例以標頭代表身分，方便專注在流程；正式專案必須改用 Cookie 或 JWT 驗證。',
    code: c`#:sdk Microsoft.NET.Sdk.Web
#:package Microsoft.EntityFrameworkCore.Sqlite@10.0.*
#:package Microsoft.AspNetCore.OpenApi@10.0.*
#:package Microsoft.Extensions.Caching.Hybrid@10.*
#:property PublishAot=false
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Runtime.CompilerServices;
using System.Text.RegularExpressions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Hybrid;

await using var connection = new SqliteConnection("Data Source=:memory:");
await connection.OpenAsync();
var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Services.AddDbContext<SchoolContext>(options => options.UseSqlite(connection));
builder.Services.AddHybridCache();
builder.Services.AddProblemDetails();
builder.Services.AddOpenApi();
var app = builder.Build();
await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<SchoolContext>();
    await db.Database.EnsureCreatedAsync();
    db.Courses.AddRange(new() { Title = "C# 基礎", Seats = 1 }, new() { Title = "C# 進階", Seats = 20 }, new() { Title = "LINQ", Seats = 5 });
    await db.SaveChangesAsync();
}
app.MapOpenApi();

RouteGroupBuilder courses = app.MapGroup("/api/courses");
courses.MapGet("/", async (SchoolContext db, HybridCache cache, CancellationToken token, string q = "", int page = 1, int size = 2) =>
{
    if (page < 1 || size is < 1 or > 50 || q.Length > 50) return Results.Problem("分頁或搜尋條件不正確", statusCode: 400);
    var result = await cache.GetOrCreateAsync($"courses:{q}:{page}:{size}", async cancel =>
    {
        IQueryable<Course> query = db.Courses.AsNoTracking().Where(course => course.Title.Contains(q));
        var items = await query.OrderBy(course => course.Id).Skip((page - 1) * size).Take(size)
            .Select(course => new CourseSummary(course.Id, course.Title, course.Seats)).ToListAsync(cancel);
        return new PageResult(items, await query.CountAsync(cancel));
    }, tags: ["courses"], cancellationToken: token);
    return Results.Ok(result);
});
courses.MapGet("/{id:int}", async (int id, SchoolContext db, HttpResponse response) =>
{
    if (await db.Courses.AsNoTracking().SingleOrDefaultAsync(course => course.Id == id) is not { } course) return Results.Problem("找不到課程", statusCode: 404);
    response.Headers.ETag = $"\"{course.Version}\"";
    return Results.Ok(new CourseSummary(course.Id, course.Title, course.Seats));
});

RouteGroupBuilder teacher = courses.MapGroup("").AddEndpointFilter(async (context, next) =>
    context.HttpContext.Request.Headers["X-Demo-Role"] == "teacher" ? await next(context) : Results.Problem("需要教師權限", statusCode: 403));
teacher.MapPut("/{id:int}", async (int id, CourseInput input, HttpRequest request, SchoolContext db, HybridCache cache) =>
{
    if (string.IsNullOrWhiteSpace(input.Title) || input.Title.Length > 50 || input.Seats is < 0 or > 500) return Results.Problem("課程資料不正確", statusCode: 400);
    if (!int.TryParse(request.Headers.IfMatch.ToString().Trim('"'), out int version)) return Results.Problem("請提供 If-Match", statusCode: 428);
    int changed = await db.Courses.Where(course => course.Id == id && course.Version == version).ExecuteUpdateAsync(set => set
        .SetProperty(course => course.Title, input.Title.Trim()).SetProperty(course => course.Seats, input.Seats).SetProperty(course => course.Version, version + 1));
    if (changed == 0) return Results.Problem("課程不存在或已被修改，請重新載入", statusCode: 412);
    await cache.RemoveByTagAsync("courses");
    return Results.NoContent();
});
courses.MapPost("/{id:int}/enroll", async (int id, SchoolContext db, HybridCache cache) =>
{
    int changed = await db.Courses.Where(course => course.Id == id && course.Seats > 0)
        .ExecuteUpdateAsync(set => set.SetProperty(course => course.Seats, course => course.Seats - 1).SetProperty(course => course.Version, course => course.Version + 1));
    if (changed == 0) return Results.Problem("名額已滿或課程不存在", statusCode: 409);
    await cache.RemoveByTagAsync("courses");
    return Results.NoContent();
});
courses.MapGet("/{id:int}/progress", (int id, CancellationToken token) => TypedResults.ServerSentEvents(Progress(token), eventType: "progress"));

app.Urls.Add("http://127.0.0.1:0");
await app.StartAsync();
using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };
await Show("搜尋", HttpMethod.Get, "/api/courses?q=C%23");
await Show("分頁過大", HttpMethod.Get, "/api/courses?size=999");
await Show("學生修改", HttpMethod.Put, "/api/courses/1", new CourseInput("C#", 1));
await Show("沒有版本", HttpMethod.Put, "/api/courses/1", new CourseInput("C#", 1), "teacher");
await Show("正確修改", HttpMethod.Put, "/api/courses/1", new CourseInput("C# 入門", 1), "teacher", "\"1\"");
await Show("舊版本", HttpMethod.Put, "/api/courses/1", new CourseInput("覆蓋", 9), "teacher", "\"1\"");
await Show("報名", HttpMethod.Post, "/api/courses/1/enroll");
await Show("額滿", HttpMethod.Post, "/api/courses/1/enroll");
await Show("最新列表", HttpMethod.Get, "/api/courses?q=C%23");
Console.WriteLine("進度：" + (await http.GetStringAsync("/api/courses/1/progress")).ReplaceLineEndings(" ").Trim());
Console.WriteLine($"文件包含報名端點：{(await http.GetStringAsync("/openapi/v1.json")).Contains("/api/courses/{id}/enroll")}");
await app.StopAsync();

async Task Show(string title, HttpMethod method, string url, object? body = null, string? role = null, string? version = null)
{
    using var request = new HttpRequestMessage(method, url) { Content = body is null ? null : JsonContent.Create(body) };
    if (role is not null) request.Headers.Add("X-Demo-Role", role);
    if (version is not null) request.Headers.IfMatch.Add(new EntityTagHeaderValue(version));
    using HttpResponseMessage response = await http.SendAsync(request);
    string text = Regex.Unescape(await response.Content.ReadAsStringAsync());
    Match detail = Regex.Match(text, "\"detail\":\"([^\"]*)\"");
    Console.WriteLine($"{title} {(int)response.StatusCode} {(detail.Success ? detail.Groups[1].Value : text)}".TrimEnd());
}
static async IAsyncEnumerable<int> Progress([EnumeratorCancellation] CancellationToken token)
{
    for (int percent = 50; percent <= 100; percent += 50)
    {
        await Task.Delay(1, token);
        yield return percent;
    }
}

record CourseInput(string Title, int Seats);
record CourseSummary(int Id, string Title, int Seats);
record PageResult(List<CourseSummary> Items, int Total);
class Course
{
    public int Id { get; set; }
    public required string Title { get; set; }
    public int Seats { get; set; }
    public int Version { get; set; } = 1;
}
class SchoolContext(DbContextOptions<SchoolContext> options) : DbContext(options) { public DbSet<Course> Courses => Set<Course>(); }`,
    out: '搜尋 200 {"items":[{"id":1,"title":"C# 基礎","seats":1},{"id":2,"title":"C# 進階","seats":20}],"total":2}\n分頁過大 400 分頁或搜尋條件不正確\n學生修改 403 需要教師權限\n沒有版本 428 請提供 If-Match\n正確修改 204\n舊版本 412 課程不存在或已被修改，請重新載入\n報名 204\n額滿 409 名額已滿或課程不存在\n最新列表 200 {"items":[{"id":1,"title":"C# 入門","seats":0},{"id":2,"title":"C# 進階","seats":20}],"total":2}\n進度：event: progress data: 50  event: progress data: 100\n文件包含報名端點：True',
    walk: ['修改與報名後以標籤清除快取，因此列表立即更新。', '版本檢查寫在 UPDATE 的條件中，不會在檢查後又被別人修改。', '教師權限以端點篩選器集中處理，群組內的端點都會套用。', '練習用單一 SQLite 連線，正式專案應使用連線字串，讓每個請求各自開啟連線。'],
    traps: [['快取鍵沒有限制搜尋文字長度，記憶體被塞滿', '限制條件長度與快取大小，並設定期限。'], ['API 同時負責寄信與產生報表，回應很慢', '保存工作後回傳 202，由背景服務處理。']],
    task: ['以 app.MapGet("/courses", async (SchoolContext db, int page = 1) => ...) 建立端點：page 小於 1 時回傳 Results.BadRequest()；否則依 Id 排序，每頁 20 筆，以 Results.Ok 回傳 await ToListAsync()。', c`app.MapGet("/courses", async (SchoolContext db, int page = 1) =>
{
    if (page < 1)
    {
        return Results.BadRequest();
    }
    var items = await db.Courses.AsNoTracking()
        .OrderBy(course => course.Id)
        .Skip((page - 1) * 20)
        .Take(20)
        .ToListAsync();
    return Results.Ok(items);
});`, ['app.MapGet("/courses"', 'page < 1', 'Results.BadRequest()', '.Skip((page - 1) * 20)', '.Take(20)', 'await db.Courses', 'Results.Ok(items)'], '先檢查頁碼，再建立查詢。'],
    quiz: ['用戶端修改資料時以 If-Match 送回 ETag，目的是什麼？', ['壓縮內容', '確認資料在讀取後沒有被其他人修改', '驗證使用者身分', '加快下載'], 1, '版本不符時回傳 412，避免覆蓋別人的修改。'],
    test: { cases: ['版本正確時更新，並得到新的 ETag。', '缺少 If-Match 時回傳 428。', '使用過期版本時回傳 412，資料保持不變。'], code: c`using System.Net;
using System.Net.Http.Headers;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.TestHost;
using Xunit;

public sealed class NoteApiTests : IAsyncLifetime
{
    private WebApplication app = null!;
    private HttpClient http = null!;

    public async Task InitializeAsync()
    {
        var builder = WebApplication.CreateBuilder();
        builder.WebHost.UseTestServer();
        app = builder.Build();
        (string Text, int Version) note = ("初稿", 1);
        var gate = new Lock();
        app.MapGet("/note", (HttpResponse response) => { response.Headers.ETag = $"\"{note.Version}\""; return note.Text; });
        app.MapPut("/note", (string text, HttpRequest request, HttpResponse response) =>
        {
            if (!int.TryParse(request.Headers.IfMatch.ToString().Trim('"'), out int version)) return Results.StatusCode(428);
            lock (gate)
            {
                if (version != note.Version) return Results.StatusCode(412);
                note = (text, version + 1);
            }
            response.Headers.ETag = $"\"{version + 1}\"";
            return Results.NoContent();
        });
        await app.StartAsync();
        http = app.GetTestClient();
    }

    public async Task DisposeAsync() => await app.DisposeAsync();

    private Task<HttpResponseMessage> Put(string text, string? tag)
    {
        var request = new HttpRequestMessage(HttpMethod.Put, $"/note?text={Uri.EscapeDataString(text)}");
        if (tag is not null) request.Headers.IfMatch.Add(new EntityTagHeaderValue(tag));
        return http.SendAsync(request);
    }

    [Fact]
    public async Task UpdatesCurrentVersion()
    {
        var current = await http.GetAsync("/note");
        var response = await Put("完稿", current.Headers.ETag!.Tag);
        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal("\"2\"", response.Headers.ETag!.Tag);
        Assert.Equal("完稿", await http.GetStringAsync("/note"));
    }

    [Fact]
    public async Task RequiresVersion()
    {
        Assert.Equal(HttpStatusCode.PreconditionRequired, (await Put("x", null)).StatusCode);
    }

    [Fact]
    public async Task RejectsStaleVersion()
    {
        await Put("第一人", "\"1\"");
        Assert.Equal(HttpStatusCode.PreconditionFailed, (await Put("第二人", "\"1\"")).StatusCode);
        Assert.Equal("第一人", await http.GetStringAsync("/note"));
    }
}`, debug: '前端與 API 結果不同時，先以 curl 重送同一請求；API 正確就檢查 CORS、Cookie 與快取。\n\n即時進度一次全部出現，通常是代理或壓縮造成緩衝，需要在該路徑關閉。', quiz: ['為什麼列表要限制每頁最大筆數？', ['HTTP 只能傳 50 筆', 'EF Core 不支援更多', '讓網址較短', '避免單一請求取出全部資料，拖慢資料庫與記憶體'], 3, '限制要由伺服器執行，不能只依賴前端。'] }
  },
  'blazor-project': {
    why: 'Blazor 以 Razor 與 C# 建立網頁介面。元件是 .razor 檔案，包含畫面與程式；資料以 [Parameter] 傳入，以 EventCallback 通知父元件，@bind 連結輸入欄位。\n\n每個元件可以選擇執行方式：Static SSR 只輸出 HTML，沒有互動；Interactive Server 在伺服器執行，透過 SignalR 更新畫面，載入快但需要持續連線；Interactive WebAssembly 在瀏覽器執行，可離線但首次下載較大；Auto 先使用 Server，之後改用 WebAssembly。依頁面需要選擇，不必整站互動。\n\n預設會先在伺服器預先產生畫面，因此初始化可能執行兩次；.NET 10 可用 [PersistentState] 保留第一次取得的資料。串流輸出（StreamRendering）能先顯示載入畫面。\n\n伺服器上的 Scoped 服務在同一條連線期間共用，Singleton 則由所有使用者共用，不可存放個人資料。權限仍由伺服器檢查，WebAssembly 的程式可以被使用者閱讀。',
    code: c`<!-- 檔案：Dashboard.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>
// 檔案：Program.cs
using Dashboard;
using Dashboard.Components;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddRazorComponents().AddInteractiveServerComponents();
builder.Services.AddScoped<CourseService>();
var app = builder.Build();
app.UseStatusCodePagesWithReExecute("/not-found");       // 直接開啟錯誤網址時也顯示找不到頁面
app.UseAntiforgery();
app.MapStaticAssets();
app.MapRazorComponents<App>().AddInteractiveServerRenderMode();
app.Run();
// 檔案：CourseService.cs
using System.ComponentModel.DataAnnotations;

namespace Dashboard;

public sealed record Course(int Id, string Title, bool Done);

public sealed class CourseInput
{
    [Required(ErrorMessage = "請輸入課程名稱"), StringLength(30, ErrorMessage = "最多 30 個字")]
    public string Title { get; set; } = "";
}

public sealed class CourseService                    // 練習用；正式專案改為讀寫資料庫
{
    private readonly List<Course> courses = [new(1, "C# 基礎", true), new(2, "LINQ", false)];
    public async Task<IReadOnlyList<Course>> GetAsync()
    {
        await Task.Delay(10);
        return [.. courses];
    }
    public void Add(string title) => courses.Add(new(courses.Count + 1, title.Trim(), false));
    public void Toggle(int id)
    {
        int index = courses.FindIndex(course => course.Id == id);
        if (index >= 0) courses[index] = courses[index] with { Done = !courses[index].Done };
    }
}
@* 檔案：Components/_Imports.razor *@
@using Microsoft.AspNetCore.Components.Forms
@using Microsoft.AspNetCore.Components.Routing
@using Microsoft.AspNetCore.Components.Web
@using static Microsoft.AspNetCore.Components.Web.RenderMode
@using Dashboard
@using Dashboard.Components
@* 檔案：Components/App.razor *@
<!DOCTYPE html>
<html lang="zh-Hant">
<head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base href="/" />
    <HeadOutlet />
</head>
<body>
    <Router AppAssembly="typeof(App).Assembly" NotFoundPage="typeof(NotFound)">
        <Found Context="routeData"><RouteView RouteData="routeData" /></Found>
    </Router>
    <script src="@Assets["_framework/blazor.web.js"]"></script>
</body>
</html>
@* 檔案：Components/NotFound.razor *@
@page "/not-found"
<main><h1>找不到頁面</h1></main>
@* 檔案：Components/ProgressCard.razor *@
<section>
    <p>完成 @Done / @Total（@Percent%）</p>
    <progress value="@Percent" max="100" aria-label="學習進度"></progress>
</section>

@code {
    [Parameter, EditorRequired] public int Done { get; set; }
    [Parameter, EditorRequired] public int Total { get; set; }
    private int Percent => Total == 0 ? 0 : Done * 100 / Total;
}
@* 檔案：Components/CourseRow.razor *@
<li>
    @(Course.Done ? "✓" : "○") @Course.Title
    <button type="button" @onclick="() => OnToggle.InvokeAsync(Course.Id)">切換@(Course.Title)</button>
</li>

@code {
    [Parameter, EditorRequired] public required Course Course { get; set; }
    [Parameter] public EventCallback<int> OnToggle { get; set; }
}
@* 檔案：Components/Home.razor *@
@page "/"
@rendermode InteractiveServer
@inject CourseService Service

<PageTitle>學習儀表板</PageTitle>
<main data-ready="@(RendererInfo.IsInteractive && courses is not null)">
    <h1>學習儀表板</h1>
    @if (courses is null)
    {
        <p>載入中</p>
    }
    else
    {
        <ProgressCard Done="@courses.Count(course => course.Done)" Total="@courses.Count" />
        <label>搜尋 <input @bind="keyword" @bind:event="oninput" /></label>
        <ul>
            @foreach (Course course in Visible)
            {
                <CourseRow @key="course.Id" Course="course" OnToggle="ToggleAsync" />
            }
        </ul>
        @if (!Visible.Any())
        {
            <p>沒有符合的課程</p>
        }
        <EditForm Model="input" OnValidSubmit="AddAsync" FormName="course">
            <DataAnnotationsValidator />
            <label>新課程 <InputText @bind-Value="input.Title" /></label>
            <button type="submit">新增</button>
            <ValidationMessage For="() => input.Title" />
        </EditForm>
    }
</main>

@code {
    private IReadOnlyList<Course>? courses;
    private CourseInput input = new();
    private string keyword = "";
    private IEnumerable<Course> Visible => courses!.Where(course => course.Title.Contains(keyword, StringComparison.OrdinalIgnoreCase));

    protected override async Task OnInitializedAsync() => courses = await Service.GetAsync();

    private async Task ToggleAsync(int id)
    {
        Service.Toggle(id);
        courses = await Service.GetAsync();
    }

    private async Task AddAsync()
    {
        Service.Add(input.Title);
        input = new();
        courses = await Service.GetAsync();
    }
}`,
    out: '學習儀表板\n完成 1 / 2（50%）\n搜尋\n✓ C# 基礎 切換C# 基礎\n○ LINQ 切換LINQ\n新課程 新增\n▶ 按「切換LINQ」\n學習儀表板\n完成 2 / 2（100%）\n搜尋\n✓ C# 基礎 切換C# 基礎\n✓ LINQ 切換LINQ\n新課程 新增\n▶ 按「新增」\n學習儀表板\n完成 2 / 2（100%）\n搜尋\n✓ C# 基礎 切換C# 基礎\n✓ LINQ 切換LINQ\n新課程 新增\n請輸入課程名稱\n▶ 在「新課程」輸入「Blazor」\n▶ 按「新增」\n學習儀表板\n完成 2 / 3（66%）\n搜尋\n✓ C# 基礎 切換C# 基礎\n✓ LINQ 切換LINQ\n○ Blazor 切換Blazor\n新課程 新增\n▶ 在「搜尋」輸入「bla」\n學習儀表板\n完成 2 / 3（66%）\n搜尋\n○ Blazor 切換Blazor\n新課程 新增',
    walk: ['存成標示的檔案後執行 dotnet run，再以瀏覽器開啟顯示的網址。', '子元件以 EventCallback 通知，資料仍由 Home 統一更新。', '@bind:event="oninput" 讓輸入時立即篩選，預設則在離開欄位後更新。', '@key 使用固定編號，清單改變時元件狀態不會錯位。', 'data-ready 只供自動測試判斷互動已經啟用。'],
    traps: [['按鈕沒有反應，也沒有錯誤', '元件沒有設定 @rendermode，只輸出了靜態 HTML。'], ['使用者資料放在 Singleton，所有人看到相同內容', '使用 Scoped 服務或資料庫，並依登入者查詢。']],
    task: ['寫 Razor 元件：顯示 <p>次數 @count</p> 與按鈕「增加」，@onclick 呼叫 Increase；@code 中宣告 private int count，Increase 將 count 加 1。', c`<p>次數 @count</p>
<button type="button" @onclick="Increase">增加</button>

@code {
    private int count;

    private void Increase()
    {
        count++;
    }
}`, ['<p>次數 @count</p>', '@onclick="Increase"', '@code {', 'private int count', 'count++'], '事件處理完成後，Blazor 會自動更新畫面。'],
    starter: '<p>次數 0</p>\n<button type="button">增加</button>\n\n@code {\n    // TODO：宣告 count，並完成 Increase\n}\n',
    quiz: ['元件需要按鈕互動，但沒有設定 render mode，會發生什麼事？', ['自動使用 WebAssembly', '編譯失敗', '只輸出 HTML，按下按鈕沒有反應', '自動重新整理'], 2, 'Static SSR 不會建立互動連線。'],
    test: { cases: ['點擊按鈕後更新畫面並通知父元件。', '沒有課程時顯示 0%，不能出現除以零。', '停用時點擊不能觸發事件。'], code: c`using Bunit;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.Web;
using Xunit;

// 平常寫在 ProgressCard.razor；這裡以 C# 撰寫相同內容，讓測試只需要一個檔案
public sealed class ProgressCard : ComponentBase
{
    [Parameter] public int Done { get; set; }
    [Parameter] public int Total { get; set; }
    [Parameter] public bool Disabled { get; set; }
    [Parameter] public EventCallback OnComplete { get; set; }

    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        builder.OpenElement(0, "p");
        builder.AddContent(1, $"{(Total == 0 ? 0 : Done * 100 / Total)}%");
        builder.CloseElement();
        builder.OpenElement(2, "button");
        builder.AddAttribute(3, "disabled", Disabled);
        builder.AddAttribute(4, "onclick", EventCallback.Factory.Create<MouseEventArgs>(this, CompleteAsync));
        builder.AddContent(5, "完成一課");
        builder.CloseElement();
    }

    private async Task CompleteAsync()
    {
        if (Disabled || Done >= Total) return;
        Done++;
        await OnComplete.InvokeAsync();
    }
}

public sealed class ProgressCardTests : BunitContext
{
    [Fact]
    public void UpdatesAfterClick()
    {
        int notified = 0;
        var card = Render<ProgressCard>(parameters => parameters.Add(p => p.Done, 1).Add(p => p.Total, 4).Add(p => p.OnComplete, () => { notified++; }));
        card.Find("button").Click();
        card.Find("p").MarkupMatches("<p>50%</p>");
        Assert.Equal(1, notified);
    }

    [Fact]
    public void HandlesNoCourses()
    {
        var card = Render<ProgressCard>();
        card.Find("button").Click();
        Assert.Equal("0%", card.Find("p").TextContent);
    }

    [Fact]
    public void IgnoresClickWhenDisabled()
    {
        var card = Render<ProgressCard>(parameters => parameters.Add(p => p.Done, 1).Add(p => p.Total, 4).Add(p => p.Disabled, true));
        Assert.True(card.Find("button").HasAttribute("disabled"));
        card.Find("button").Click();
        Assert.Equal("25%", card.Find("p").TextContent);
    }
}`, debug: '畫面沒有更新時，確認事件處理會改變元件狀態；若更新來自計時器或外部事件，要呼叫 InvokeAsync(StateHasChanged)。\n\n出現「Attempting to reconnect」，表示 SignalR 連線中斷，檢查伺服器日誌與代理的 WebSocket 設定。', quiz: ['bUnit 測試與瀏覽器測試最大的差別是什麼？', ['直接在記憶體中產生元件，不啟動瀏覽器，因此很快', 'bUnit 只能測試 CSS', '瀏覽器測試不能點擊', 'bUnit 會部署網站'], 0, '重要流程仍需少量真正的瀏覽器測試。'] }
  },
  'maui-project': {
    why: '.NET MAUI 以同一份 C# 專案建立 Android、iOS、macOS 與 Windows 應用。畫面用 XAML 描述，並以 MVVM 分工：View 只顯示，ViewModel 保存畫面狀態與命令，Model 與服務處理資料。ViewModel 不依賴畫面元件，因此可以單獨測試。\n\nCommunityToolkit.Mvvm 以 source generator 產生屬性變更通知與命令。XAML 加上 x:DataType 使用編譯式繫結，名稱錯誤會在編譯時發現，執行也較快。\n\n離線優先的做法是：所有修改先寫入本機 SQLite，立即顯示；另外記錄尚未同步的項目，有網路時再上傳。伺服器以版本或更新時間判斷衝突，刪除則保留標記，否則其他裝置會把它加回來。\n\n登入憑證使用 SecureStorage，不可放在 Preferences。長時間工作使用 async，避免畫面停住。iOS 與 macOS 的建置需要 Mac；發布前要在真正的裝置測試。',
    code: c`// 檔案：MauiProgram.cs
using Microsoft.Extensions.Logging;

namespace Notes;

public static class MauiProgram
{
    public static MauiApp CreateMauiApp()
    {
        MauiAppBuilder builder = MauiApp.CreateBuilder();
        builder.UseMauiApp<App>();
        builder.Services.AddSingleton(new NoteStore(Path.Combine(FileSystem.AppDataDirectory, "notes.db")));
        builder.Services.AddSingleton<INoteApi, NoteApi>();
        builder.Services.AddSingleton<SyncService>();
        builder.Services.AddTransient<NotesViewModel>();
        builder.Services.AddTransient<NotesPage>();
        return builder.Build();
    }
}

public sealed class App(IServiceProvider services) : Application
{
    protected override Window CreateWindow(IActivationState? state) => new(new NavigationPage(services.GetRequiredService<NotesPage>()));
}
// 檔案：NoteStore.cs
using SQLite;

namespace Notes;

public sealed class Note
{
    [PrimaryKey] public string Id { get; set; } = Guid.NewGuid().ToString("N");
    [MaxLength(200)] public string Text { get; set; } = "";
    public long UpdatedAt { get; set; }
    public bool Deleted { get; set; }                  // 保留標記，其他裝置才知道已刪除
    public bool Pending { get; set; }                  // 尚未上傳
}

public sealed class NoteStore(string path)
{
    private readonly SQLiteAsyncConnection database = new(path);

    public Task InitializeAsync() => database.CreateTableAsync<Note>();
    public Task<List<Note>> VisibleAsync() => database.Table<Note>().Where(note => !note.Deleted).OrderByDescending(note => note.UpdatedAt).ToListAsync();
    public Task<List<Note>> PendingAsync() => database.Table<Note>().Where(note => note.Pending).ToListAsync();
    public Task SaveAsync(Note note) => database.InsertOrReplaceAsync(note);
    public Task MarkSyncedAsync(Note note) =>          // 上傳期間又被修改時，保留待上傳狀態
        database.ExecuteAsync("UPDATE Note SET Pending = 0 WHERE Id = ? AND UpdatedAt = ?", note.Id, note.UpdatedAt);
}
// 檔案：SyncService.cs
using System.Net.Http.Json;

namespace Notes;

public interface INoteApi { Task UploadAsync(Note note, CancellationToken token); }

public sealed class NoteApi : INoteApi
{
    private static readonly HttpClient Http = new() { BaseAddress = new Uri("https://api.example.com") };
    public async Task UploadAsync(Note note, CancellationToken token) =>
        (await Http.PutAsJsonAsync($"/notes/{note.Id}", note, token)).EnsureSuccessStatusCode();
}

public sealed class SyncService(NoteStore store, INoteApi api)
{
    public async Task<string> SyncAsync(CancellationToken token = default)
    {
        int count = 0;
        try
        {
            foreach (Note note in await store.PendingAsync())
            {
                await api.UploadAsync(note, token);
                await store.MarkSyncedAsync(note);     // 每成功一筆就記錄，中斷後可以繼續
                count++;
            }
            return $"已同步 {count} 筆";
        }
        catch (HttpRequestException)
        {
            return $"離線，{(await store.PendingAsync()).Count} 筆待同步";
        }
    }
}
// 檔案：NotesViewModel.cs
using System.Collections.ObjectModel;
using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

namespace Notes;

public sealed partial class NotesViewModel(NoteStore store, SyncService sync) : ObservableObject
{
    public ObservableCollection<Note> Notes { get; } = [];

    [ObservableProperty, NotifyCanExecuteChangedFor(nameof(AddCommand))]
    public partial string Text { get; set; } = "";

    [ObservableProperty]
    public partial string Status { get; set; } = "";

    [RelayCommand]
    private async Task LoadAsync()
    {
        await store.InitializeAsync();
        await RefreshAsync();
    }

    private bool CanAdd() => Text.Trim().Length is > 0 and <= 200;

    [RelayCommand(CanExecute = nameof(CanAdd))]
    private async Task AddAsync()
    {
        await store.SaveAsync(new Note { Text = Text.Trim(), UpdatedAt = DateTime.UtcNow.Ticks, Pending = true });
        Text = "";
        await RefreshAsync();                          // 先顯示本機結果，再嘗試同步
        await SyncAsync();
    }

    [RelayCommand]
    private async Task DeleteAsync(Note note)
    {
        note.Deleted = note.Pending = true;
        note.UpdatedAt = DateTime.UtcNow.Ticks;
        await store.SaveAsync(note);
        await RefreshAsync();
        await SyncAsync();
    }

    [RelayCommand]
    private async Task SyncAsync() => Status = await sync.SyncAsync();

    private async Task RefreshAsync()
    {
        Notes.Clear();
        foreach (Note note in await store.VisibleAsync()) Notes.Add(note);
    }
}
<!-- 檔案：NotesPage.xaml -->
<?xml version="1.0" encoding="utf-8" ?>
<ContentPage xmlns="http://schemas.microsoft.com/dotnet/2021/maui"
             xmlns:x="http://schemas.microsoft.com/winfx/2009/xaml"
             xmlns:local="clr-namespace:Notes"
             x:Class="Notes.NotesPage"
             x:DataType="local:NotesViewModel"
             Title="離線筆記">
    <Grid RowDefinitions="Auto,Auto,*,Auto" Padding="16" RowSpacing="12">
        <Entry Text="{Binding Text}" Placeholder="輸入筆記" MaxLength="200" SemanticProperties.Description="筆記內容" />
        <Button Grid.Row="1" Text="新增" Command="{Binding AddCommand}" />
        <CollectionView Grid.Row="2" ItemsSource="{Binding Notes}" EmptyView="還沒有筆記">
            <CollectionView.ItemTemplate>
                <DataTemplate x:DataType="local:Note">
                    <Grid ColumnDefinitions="*,Auto" Padding="0,8">
                        <Label Text="{Binding Text}" VerticalOptions="Center" />
                        <Button Grid.Column="1" Text="刪除" SemanticProperties.Description="{Binding Text, StringFormat='刪除 {0}'}"
                                Command="{Binding DeleteCommand, Source={RelativeSource AncestorType={x:Type local:NotesViewModel}}, x:DataType=local:NotesViewModel}"
                                CommandParameter="{Binding .}" />
                    </Grid>
                </DataTemplate>
            </CollectionView.ItemTemplate>
        </CollectionView>
        <HorizontalStackLayout Grid.Row="3" Spacing="12">
            <Button Text="同步" Command="{Binding SyncCommand}" />
            <Label Text="{Binding Status}" VerticalOptions="Center" />
        </HorizontalStackLayout>
    </Grid>
</ContentPage>
// 檔案：NotesPage.xaml.cs
namespace Notes;

public partial class NotesPage : ContentPage
{
    private readonly NotesViewModel viewModel;

    public NotesPage(NotesViewModel viewModel)
    {
        InitializeComponent();
        BindingContext = this.viewModel = viewModel;
    }

    protected override async void OnAppearing()       // 事件方法可以使用 async void
    {
        base.OnAppearing();
        await viewModel.LoadCommand.ExecuteAsync(null);
    }
}`,
    out: '離線筆記\n還沒有筆記\n同步\n▶ 開啟飛航模式，輸入「買 C# 書」並新增\n買 C# 書 刪除\n同步 離線，1 筆待同步\n▶ 重新啟動 App\n買 C# 書 刪除\n同步\n▶ 恢復網路，按「同步」\n買 C# 書 刪除\n同步 已同步 1 筆\n▶ 按「刪除」\n還沒有筆記\n同步 已同步 1 筆',
    walk: ['執行 dotnet workload install maui 後，以 dotnet new maui -n Notes 建立專案，加入 sqlite-net-pcl 與 CommunityToolkit.Mvvm，再放入以上檔案；範本的 App.xaml 與 MainPage 可以刪除。', '沒有輸入內容時，AddCommand 的 CanExecute 為 false，按鈕自動停用。', '重新啟動後資料仍在，因為先保存到本機。', '刪除也會上傳，其他裝置才能同步移除。', 'api.example.com 是示範網址，需要換成自己的 API。'],
    traps: [['只在有網路時才保存，離線輸入的內容遺失', '先寫入本機資料庫，再處理同步。'], ['在 .Result 等待資料庫，App 停止回應', '全程使用 await，並以命令處理按鈕。']],
    task: ['建立 public partial class CounterViewModel : ObservableObject：以 [ObservableProperty] 宣告 public partial int Count { get; set; }，並以 [RelayCommand] 建立 private void Increase()，將 Count 加 1。', c`using CommunityToolkit.Mvvm.ComponentModel;
using CommunityToolkit.Mvvm.Input;

public partial class CounterViewModel : ObservableObject
{
    [ObservableProperty]
    public partial int Count { get; set; }

    [RelayCommand]
    private void Increase()
    {
        Count++;
    }
}`, ['public partial class CounterViewModel : ObservableObject', '[ObservableProperty]', 'public partial int Count { get; set; }', '[RelayCommand]', 'Count++'], '類別與屬性都要加上 partial，讓產生器補上內容。'],
    quiz: ['為什麼 ViewModel 不應直接操作 Entry 或 Label？', ['XAML 不支援文字', '保持與畫面分離，才能單獨測試並更換介面', 'C# 沒有權限', '會增加 App 圖示'], 1, '畫面以資料繫結反映 ViewModel 的狀態。'],
    test: { cases: ['離線新增後保留待同步，恢復網路後上傳。', '同步中斷時，已成功的項目不再重送。', '上傳期間又修改的內容，仍須保留待同步。'], code: c`using Xunit;

public sealed record Note(string Id, string Text, int Version, bool Pending);
public interface INoteApi { Task UploadAsync(Note note); }

public sealed class NoteSync(INoteApi api)
{
    private readonly Dictionary<string, Note> notes = [];
    public IEnumerable<Note> Pending => notes.Values.Where(note => note.Pending);

    public void Save(string id, string text) => notes[id] = new Note(id, text, notes.GetValueOrDefault(id)?.Version + 1 ?? 1, Pending: true);

    public async Task<bool> SyncAsync()
    {
        try
        {
            foreach (Note note in Pending.ToList())
            {
                await api.UploadAsync(note);
                if (notes[note.Id].Version == note.Version) notes[note.Id] = note with { Pending = false };
            }
            return true;
        }
        catch (HttpRequestException) { return false; }
    }
}

public class NoteSyncTests
{
    private sealed class FakeApi : INoteApi
    {
        public List<string> Uploaded { get; } = [];
        public Action<Note>? Before { get; set; }
        public Task UploadAsync(Note note) { Before?.Invoke(note); Uploaded.Add(note.Text); return Task.CompletedTask; }
    }

    private readonly FakeApi api = new();

    [Fact]
    public async Task UploadsAfterReconnecting()
    {
        var sync = new NoteSync(api);
        api.Before = _ => throw new HttpRequestException();
        sync.Save("1", "草稿");
        Assert.False(await sync.SyncAsync());
        Assert.Single(sync.Pending);
        api.Before = null;
        Assert.True(await sync.SyncAsync());
        Assert.Empty(sync.Pending);
    }

    [Fact]
    public async Task ContinuesAfterInterruption()
    {
        var sync = new NoteSync(api);
        sync.Save("1", "甲");
        sync.Save("2", "乙");
        api.Before = note => { if (note.Id == "2") throw new HttpRequestException(); };
        await sync.SyncAsync();
        api.Before = null;
        await sync.SyncAsync();
        Assert.Equal(["甲", "乙"], api.Uploaded);
    }

    [Fact]
    public async Task KeepsChangesMadeDuringUpload()
    {
        var sync = new NoteSync(api);
        sync.Save("1", "舊");
        api.Before = _ => { api.Before = null; sync.Save("1", "新"); };
        await sync.SyncAsync();
        Assert.Equal("新", Assert.Single(sync.Pending).Text);
    }
}`, debug: '畫面沒有更新，先查看輸出視窗的繫結警告，再確認屬性由 ObservableProperty 產生，以及 BindingContext 已設定。\n\n只有 Release 版本當機，常與 trimming 有關，檢查建置時的 IL 警告。', quiz: ['離線刪除筆記時，為什麼不直接移除該筆資料？', ['SQLite 不支援刪除', '節省電力', '畫面需要保留空白', '需要留下標記，才能把刪除同步到伺服器與其他裝置'], 3, '完全移除後就無法得知應該刪除哪一筆，其他裝置會再次同步回來。'] }
  },
  'unity-project': {
    why: '這個專案製作收集題目方塊的 2D 小遊戲。Unity 以 GameObject 與元件組成場景：Transform 決定位置，Rigidbody2D 處理物理，Collider2D 偵測碰撞，自己的行為寫成 MonoBehaviour。\n\n常用生命週期：Awake 取得元件，OnEnable 與 OnDisable 訂閱、取消事件，Update 每一格讀取輸入，FixedUpdate 以固定間隔處理物理。每格時間不同，移動要乘上 deltaTime。\n\n把規則寫成不依賴 Unity 的一般 C# 類別，例如計分與倒數，就能快速測試。關卡設定放在 ScriptableObject，設計者不改程式就能調整。\n\n反覆 Instantiate 與 Destroy 會造成垃圾回收與卡頓，大量出現的物件改用 ObjectPool。不要在 Update 中呼叫 Find 或 GetComponent，先在 Awake 保存。Unity 使用的 C# 版本比最新 .NET 舊，目前以 C# 9 為主，不能使用 required、主要建構子等新語法。',
    code: c`// 檔案：Assets/Scripts/GameSession.cs
using System;

public enum GameState { Playing, Won, Lost }

public sealed class GameSession                         // 只有規則，不依賴 Unity
{
    private readonly int target;
    public int Score { get; private set; }
    public int Lives { get; private set; }
    public float Remaining { get; private set; }
    public GameState State { get; private set; } = GameState.Playing;
    public event Action Changed;

    public GameSession(int target, int lives, float seconds)
    {
        if (target <= 0 || lives <= 0 || seconds <= 0) throw new ArgumentOutOfRangeException(nameof(target), "關卡設定必須大於 0");
        this.target = target;
        Lives = lives;
        Remaining = seconds;
    }

    public void Collect(bool correct)
    {
        if (State != GameState.Playing) return;         // 結束後不再計分
        if (correct) Score++; else Lives--;
        if (Score >= target) State = GameState.Won;
        else if (Lives <= 0) State = GameState.Lost;
        Changed?.Invoke();
    }

    public void Tick(float seconds)
    {
        if (State != GameState.Playing) return;
        Remaining = Math.Max(0, Remaining - seconds);
        if (Remaining <= 0) State = GameState.Lost;
        Changed?.Invoke();
    }

    public string Summary => State switch
    {
        GameState.Won => $"過關！剩餘 {Math.Ceiling(Remaining)} 秒",
        GameState.Lost => "再試一次",
        _ => $"分數 {Score}/{target}　生命 {Lives}　時間 {Math.Ceiling(Remaining)}"
    };
}
// 檔案：Assets/Scripts/LevelSettings.cs
using UnityEngine;

[CreateAssetMenu(menuName = "Game/Level Settings")]
public sealed class LevelSettings : ScriptableObject
{
    [Min(1)] public int target = 3;
    [Min(1)] public int lives = 2;
    [Min(1)] public float seconds = 30;
    [Min(0.1f)] public float spawnInterval = 1;
    [Range(0, 1)] public float correctChance = 0.6f;
}
// 檔案：Assets/Scripts/Player.cs
using UnityEngine;

[RequireComponent(typeof(Rigidbody2D))]
public sealed class Player : MonoBehaviour
{
    [SerializeField] private float speed = 6;
    [SerializeField] private float limit = 8;
    private Rigidbody2D body;
    private float direction;

    private void Awake() => body = GetComponent<Rigidbody2D>();
    private void Update() => direction = Input.GetAxisRaw("Horizontal");        // 每格讀取輸入

    private void FixedUpdate()                                                 // 物理移動
    {
        Vector2 next = body.position + Vector2.right * (direction * speed * Time.fixedDeltaTime);
        next.x = Mathf.Clamp(next.x, -limit, limit);
        body.MovePosition(next);
    }
}
// 檔案：Assets/Scripts/AnswerBlock.cs
using System;
using UnityEngine;

[RequireComponent(typeof(Rigidbody2D), typeof(Collider2D), typeof(SpriteRenderer))]
public sealed class AnswerBlock : MonoBehaviour
{
    private Action<AnswerBlock, bool> finished;
    private bool active;
    public bool Correct { get; private set; }

    public void Launch(Vector2 position, bool correct, Action<AnswerBlock, bool> onFinished)
    {
        transform.position = position;
        Correct = correct;
        finished = onFinished;
        active = true;
        GetComponent<SpriteRenderer>().color = correct ? Color.green : Color.red;
    }

    private void OnTriggerEnter2D(Collider2D other)
    {
        if (other.TryGetComponent<Player>(out _)) Finish(true);
    }

    private void Update()
    {
        if (transform.position.y < -6) Finish(false);
    }

    private void Finish(bool collected)
    {
        if (!active) return;                            // 避免同一格重複歸還
        active = false;
        finished(this, collected);
    }
}
// 檔案：Assets/Scripts/GameController.cs
using UnityEngine;
using UnityEngine.Pool;
using Label = UnityEngine.UIElements.Label;            // 只引用需要的型別，避免 ObjectPool 同名
using UIDocument = UnityEngine.UIElements.UIDocument;

public sealed class GameController : MonoBehaviour
{
    [SerializeField] private LevelSettings settings;
    [SerializeField] private AnswerBlock blockPrefab;
    [SerializeField] private UIDocument document;
    private GameSession session;
    private ObjectPool<AnswerBlock> pool;
    private Label status;
    private float untilSpawn;

    private void Awake()
    {
        session = new GameSession(settings.target, settings.lives, settings.seconds);
        pool = new ObjectPool<AnswerBlock>(
            createFunc: () => Instantiate(blockPrefab, transform),
            actionOnGet: block => block.gameObject.SetActive(true),
            actionOnRelease: block => block.gameObject.SetActive(false),
            actionOnDestroy: block => Destroy(block.gameObject),
            defaultCapacity: 10, maxSize: 30);
    }

    private void OnEnable()
    {
        status = UnityEngine.UIElements.UQueryExtensions.Q<Label>(document.rootVisualElement, "status");
        session.Changed += Refresh;
        Refresh();
    }

    private void OnDisable() => session.Changed -= Refresh;

    private void Update()
    {
        session.Tick(Time.deltaTime);
        if (session.State != GameState.Playing) return;
        untilSpawn -= Time.deltaTime;
        if (untilSpawn > 0) return;
        untilSpawn = settings.spawnInterval;
        AnswerBlock block = pool.Get();
        block.Launch(new Vector2(Random.Range(-7f, 7f), 6), Random.value < settings.correctChance, OnBlockFinished);
    }

    private void OnBlockFinished(AnswerBlock block, bool collected)
    {
        if (collected) session.Collect(block.Correct);
        pool.Release(block);
    }

    private void Refresh() => status.text = session.Summary;
}`,
    out: '▶ 開始遊戲\n分數 0/3　生命 2　時間 30\n▶ 接到綠色方塊\n分數 1/3　生命 2　時間 30\n▶ 接到紅色方塊\n分數 1/3　生命 1　時間 30\n▶ 經過 10 秒，再接到兩個綠色方塊\n過關！剩餘 20 秒\n▶ 過關後又接到紅色方塊\n過關！剩餘 20 秒',
    walk: ['在 Unity Hub 建立 2D 專案，把檔案放到 Assets/Scripts，再於場景建立玩家、方塊 prefab 與 UIDocument（內含名稱為 status 的 Label），並在 Inspector 指定欄位。', '玩家與方塊都需要 Collider2D，方塊勾選 Is Trigger；玩家的 Rigidbody2D 設為 Kinematic。', 'Player 使用舊版 Input；若專案只啟用 Input System，請在 Player Settings 把 Active Input Handling 設為 Both。', '結束後 GameSession 忽略所有事件，因此不會在過關後又扣生命。', '方塊離開畫面或被接住後歸還物件池，不會反覆建立與銷毀。'],
    traps: [['在 Update 以固定數值移動，快的電腦角色跑得更快', '乘上 Time.deltaTime；物理移動放在 FixedUpdate。'], ['訂閱事件後沒有取消，切換場景出現 MissingReferenceException', '在 OnEnable 訂閱，並在 OnDisable 取消。']],
    task: ['寫 public sealed class Health（不繼承 MonoBehaviour）：public int Value { get; private set; }，建構子接收 int max；public void Damage(int amount) 忽略小於等於 0 的數值，並以 Math.Max 避免低於 0；public bool IsDead 判斷 Value 是否為 0。', c`using System;

public sealed class Health
{
    public int Value { get; private set; }
    public bool IsDead => Value == 0;

    public Health(int max)
    {
        Value = max;
    }

    public void Damage(int amount)
    {
        if (amount <= 0) return;
        Value = Math.Max(0, Value - amount);
    }
}`, ['public int Value { get; private set; }', 'public bool IsDead => Value == 0', 'public Health(int max)', 'amount <= 0', 'Math.Max(0, Value - amount)'], '傷害超過剩餘生命時，結果應該是 0。'],
    quiz: ['為什麼把 GameSession 寫成一般 C# 類別？', ['MonoBehaviour 不能有屬性', '可以不開啟 Unity 就測試規則', '讓圖片更清楚', 'Unity 不支援事件'], 1, '規則與引擎分離，測試快速，也容易重複使用。'],
    test: { cases: ['收集足夠分數後過關。', '時間剛好用完時失敗，計時不會變成負數。', '遊戲結束後，任何操作都不能改變結果。'], code: c`using Xunit;

public enum GameState { Playing, Won, Lost }

public sealed class GameSession(int target, int lives, float seconds)
{
    public int Score { get; private set; }
    public int Lives { get; private set; } = lives;
    public float Remaining { get; private set; } = seconds;
    public GameState State { get; private set; } = GameState.Playing;

    public void Collect(bool correct)
    {
        if (State != GameState.Playing) return;
        if (correct) Score++; else Lives--;
        State = Score >= target ? GameState.Won : Lives <= 0 ? GameState.Lost : GameState.Playing;
    }

    public void Tick(float elapsed)
    {
        if (State != GameState.Playing) return;
        Remaining = Math.Max(0, Remaining - elapsed);
        if (Remaining == 0) State = GameState.Lost;
    }
}

public class GameSessionTests
{
    [Fact]
    public void WinsAfterReachingTarget()
    {
        var session = new GameSession(2, 1, 30);
        session.Collect(true);
        Assert.Equal(GameState.Playing, session.State);
        session.Collect(true);
        Assert.Equal(GameState.Won, session.State);
    }

    [Fact]
    public void LosesWhenTimeRunsOut()
    {
        var session = new GameSession(2, 1, 5);
        session.Tick(4.5f);
        Assert.Equal(GameState.Playing, session.State);
        session.Tick(3);
        Assert.Equal((GameState.Lost, 0f), (session.State, session.Remaining));
    }

    [Fact]
    public void IgnoresActionsAfterGameEnds()
    {
        var session = new GameSession(5, 1, 30);
        session.Collect(false);
        session.Collect(true);
        session.Tick(100);
        Assert.Equal((GameState.Lost, 0, 30f), (session.State, session.Score, session.Remaining));
    }
}`, debug: '沒有發生碰撞時，依序檢查：兩個物件都有 Collider2D、至少一個有 Rigidbody2D、使用的是 2D 版本的方法，以及圖層碰撞設定。\n\n畫面卡頓以 Profiler 查看 CPU 與 GC Alloc，找出每一格都在配置記憶體的程式。', quiz: ['大量方塊反覆出現與消失時，為什麼使用物件池？', ['讓方塊有顏色', '碰撞需要物件池', '可以不使用 prefab', '重複使用物件，減少建立、銷毀與垃圾回收'], 3, '避免遊戲進行中因配置與回收而卡頓。'] }
  },
  'csharp-capstone': {
    why: '總整專案建立多個組織共用的學習平台，整合架構、資料、安全、背景工作與部署。先完成一條可以上線的主要流程：教師建立課程、學生報名、系統寄出通知，再逐步擴充。\n\n最重要的規則是租戶隔離：資料都帶有組織編號，以 EF Core 的 global query filter 自動套用，並在寫入時由伺服器指定組織，不接受用戶端傳入。讀取其他組織的資料一律回傳 404，不透露是否存在。\n\n報名使用 idempotency key，重送不會建立兩筆。報名資料、稽核紀錄與待寄通知（outbox）寫在同一個交易，任何一項失敗就全部還原；之後由背景服務寄出。\n\n上線前確認：租戶交叉測試、備份與還原演練、資料庫 migration 可與上一版共存、健康檢查、警報與處理手冊、金鑰輪替，以及資料匯出與刪除流程。模組先放在同一個應用中，有明確需求再拆成微服務。',
    code: c`#:sdk Microsoft.NET.Sdk.Web
#:package Microsoft.EntityFrameworkCore.Sqlite@10.0.*
#:property PublishAot=false
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

await using var connection = new SqliteConnection("Data Source=:memory:");
await connection.OpenAsync();
var mailbox = new List<string>();
var builder = WebApplication.CreateBuilder(args);
builder.Logging.ClearProviders();
builder.Services.AddDbContext<PlatformContext>(options => options.UseSqlite(connection));
builder.Services.AddScoped<Tenant>();
builder.Services.AddScoped<EnrollmentService>();
builder.Services.AddScoped<OutboxDispatcher>();
builder.Services.AddSingleton<Action<string>>(mailbox.Add);
builder.Services.AddProblemDetails();
var app = builder.Build();

await using (var scope = app.Services.CreateAsyncScope())
{
    var db = scope.ServiceProvider.GetRequiredService<PlatformContext>();
    await db.Database.EnsureCreatedAsync();
    db.AddRange(new Member { Organization = "north", User = "amy", Role = "teacher" }, new Member { Organization = "north", User = "bob", Role = "student" },
        new Member { Organization = "south", User = "cat", Role = "teacher" });
    db.AddRange(new Course { Id = 1, Organization = "north", Title = "C#", Seats = 1 }, new Course { Id = 2, Organization = "south", Title = "南區課程", Seats = 9 });
    await db.SaveChangesAsync();
}

app.Use(async (context, next) =>                        // 由成員資格決定組織；練習以標頭代表登入者
{
    var db = context.RequestServices.GetRequiredService<PlatformContext>();
    string user = context.Request.Headers["X-Demo-User"].ToString();
    Member? member = await db.Members.AsNoTracking().SingleOrDefaultAsync(item => item.User == user);
    if (member is null)
    {
        await Results.Problem("請先登入", statusCode: 401).ExecuteAsync(context);
        return;
    }
    context.RequestServices.GetRequiredService<Tenant>().Set(member);
    await next(context);
});
app.MapGet("/courses/{id:int}", async (int id, PlatformContext db) =>
    await db.Courses.AsNoTracking().SingleOrDefaultAsync(course => course.Id == id) is { } course ? Results.Ok(new { course.Title, course.Seats }) : Results.Problem("找不到課程", statusCode: 404));
app.MapPost("/courses/{id:int}/enroll", async (int id, HttpRequest request, EnrollmentService service) =>
    await service.EnrollAsync(id, request.Headers["Idempotency-Key"].ToString()) switch
    {
        EnrollResult.Created => Results.Created(),
        EnrollResult.Repeated => Results.Ok(),
        EnrollResult.Full => Results.Problem("名額已滿", statusCode: 409),
        EnrollResult.InvalidKey => Results.Problem("缺少 Idempotency-Key", statusCode: 400),
        _ => Results.Problem("找不到課程", statusCode: 404)
    });
app.MapGet("/audits", async (Tenant tenant, PlatformContext db) => tenant.Role == "teacher"
    ? Results.Ok(await db.Audits.OrderBy(audit => audit.Id).Select(audit => audit.User + " " + audit.Action).ToListAsync()) : Results.Problem("需要教師權限", statusCode: 403));

app.Urls.Add("http://127.0.0.1:0");
await app.StartAsync();
using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };
await Show("未登入", HttpMethod.Get, "/courses/1", "nobody");
await Show("讀取其他組織", HttpMethod.Get, "/courses/2", "amy");
await Show("報名其他組織", HttpMethod.Post, "/courses/2/enroll", "bob", "key-other");
await Show("報名", HttpMethod.Post, "/courses/1/enroll", "bob", "key-0001");
await Show("重送相同請求", HttpMethod.Post, "/courses/1/enroll", "bob", "key-0001");
await Show("額滿", HttpMethod.Post, "/courses/1/enroll", "amy", "key-0002");
await Show("學生查看稽核", HttpMethod.Get, "/audits", "bob");
await Show("北區稽核", HttpMethod.Get, "/audits", "amy");
await Show("南區稽核", HttpMethod.Get, "/audits", "cat");
for (int round = 1; round <= 2; round++)                // 平常由 BackgroundService 定期執行
{
    await using var scope = app.Services.CreateAsyncScope();
    Console.WriteLine($"第 {round} 次寄送 {await scope.ServiceProvider.GetRequiredService<OutboxDispatcher>().DispatchAsync()} 封");
}
Console.WriteLine(string.Join("；", mailbox));
await app.StopAsync();

async Task Show(string title, HttpMethod method, string url, string user, string? key = null)
{
    using var request = new HttpRequestMessage(method, url) { Headers = { { "X-Demo-User", user } } };
    if (key is not null) request.Headers.Add("Idempotency-Key", key);
    using HttpResponseMessage response = await http.SendAsync(request);
    string text = Regex.Unescape(await response.Content.ReadAsStringAsync());
    Match detail = Regex.Match(text, "\"detail\":\"([^\"]*)\"");
    Console.WriteLine($"{title} {(int)response.StatusCode} {(detail.Success ? detail.Groups[1].Value : text)}".TrimEnd());
}

enum EnrollResult { Created, Repeated, Full, NotFound, InvalidKey }

sealed class Tenant
{
    public string Organization { get; private set; } = "";
    public string User { get; private set; } = "";
    public string Role { get; private set; } = "";
    public void Set(Member member) => (Organization, User, Role) = (member.Organization, member.User, member.Role);
}

interface ITenantOwned { string Organization { get; set; } }
class Member { public int Id { get; set; } public required string Organization { get; set; } public required string User { get; set; } public required string Role { get; set; } }
class Course : ITenantOwned { public int Id { get; set; } public string Organization { get; set; } = ""; public required string Title { get; set; } public int Seats { get; set; } }
class Enrollment : ITenantOwned { public int Id { get; set; } public string Organization { get; set; } = ""; public int CourseId { get; set; } public required string User { get; set; } public required string Key { get; set; } }
class Audit : ITenantOwned { public int Id { get; set; } public string Organization { get; set; } = ""; public required string User { get; set; } public required string Action { get; set; } }
class OutboxMessage { public int Id { get; set; } public required string Text { get; set; } public bool Sent { get; set; } }

class PlatformContext(DbContextOptions<PlatformContext> options, Tenant tenant) : DbContext(options)
{
    public DbSet<Member> Members => Set<Member>();
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<Enrollment> Enrollments => Set<Enrollment>();
    public DbSet<Audit> Audits => Set<Audit>();
    public DbSet<OutboxMessage> Outbox => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Member>().HasIndex(item => item.User).IsUnique();
        model.Entity<Course>().HasQueryFilter(item => item.Organization == tenant.Organization);          // 每次查詢自動套用
        model.Entity<Enrollment>().HasQueryFilter(item => item.Organization == tenant.Organization);
        model.Entity<Enrollment>().HasIndex(item => new { item.Organization, item.User, item.Key }).IsUnique();
        model.Entity<Audit>().HasQueryFilter(item => item.Organization == tenant.Organization);
    }

    public override Task<int> SaveChangesAsync(bool accept, CancellationToken token = default)
    {
        foreach (var entry in ChangeTracker.Entries<ITenantOwned>().Where(entry => entry.State == EntityState.Added && tenant.Organization != ""))
        {
            entry.Entity.Organization = tenant.Organization;                                             // 由伺服器指定
        }
        return base.SaveChangesAsync(accept, token);
    }
}

sealed class EnrollmentService(PlatformContext db, Tenant tenant)
{
    public async Task<EnrollResult> EnrollAsync(int courseId, string key)
    {
        if (key.Length is < 8 or > 64) return EnrollResult.InvalidKey;
        await using var transaction = await db.Database.BeginTransactionAsync();
        if (await db.Enrollments.AnyAsync(item => item.User == tenant.User && item.Key == key)) return EnrollResult.Repeated;
        if (await db.Courses.AsNoTracking().SingleOrDefaultAsync(item => item.Id == courseId) is not { } course) return EnrollResult.NotFound;
        int changed = await db.Courses.Where(item => item.Id == courseId && item.Seats > 0).ExecuteUpdateAsync(set => set.SetProperty(item => item.Seats, item => item.Seats - 1));
        if (changed == 0) return EnrollResult.Full;
        db.Add(new Enrollment { CourseId = courseId, User = tenant.User, Key = key });
        db.Add(new Audit { User = tenant.User, Action = $"報名 {course.Title}" });
        db.Add(new OutboxMessage { Text = $"{tenant.User} 已報名 {course.Title}" });
        await db.SaveChangesAsync();
        await transaction.CommitAsync();                                                                 // 三筆資料一起成功或失敗
        return EnrollResult.Created;
    }
}

sealed class OutboxDispatcher(PlatformContext db, Action<string> send)
{
    public async Task<int> DispatchAsync()
    {
        List<OutboxMessage> messages = await db.Outbox.Where(message => !message.Sent).OrderBy(message => message.Id).Take(50).ToListAsync();
        foreach (OutboxMessage message in messages)
        {
            send(message.Text);                                                                          // 可能重送，郵件服務以編號去除重複
            message.Sent = true;
            await db.SaveChangesAsync();
        }
        return messages.Count;
    }
}`,
    out: '未登入 401 請先登入\n讀取其他組織 404 找不到課程\n報名其他組織 404 找不到課程\n報名 201\n重送相同請求 200\n額滿 409 名額已滿\n學生查看稽核 403 需要教師權限\n北區稽核 200 ["bob 報名 C#"]\n南區稽核 200 []\n第 1 次寄送 1 封\n第 2 次寄送 0 封\nbob 已報名 C#',
    walk: ['所有查詢自動限定組織，即使忘記寫條件也不會讀到其他組織。', '其他組織的課程與不存在的課程，得到完全相同的結果。', '重送時回傳成功，但沒有再扣名額，也沒有再寄信。', '南區看不到北區的稽核紀錄。', '正式專案以 Identity 或 OpenID Connect 登入，並改用 PostgreSQL 與 Row Level Security 作為第二層保護。'],
    traps: [['為了方便使用 IgnoreQueryFilters 查詢，結果洩漏其他組織資料', '限制在管理用途並加入審查；一般流程不可使用。'], ['先寄信再提交交易，提交失敗但使用者已收到成功通知', '在交易中寫入 outbox，提交後才寄送。']],
    task: ['寫 static async Task<Course?> FindCourseAsync(PlatformContext db, string organization, int id)：以 SingleOrDefaultAsync 查詢同時符合 Id 與 Organization 的課程。', c`static async Task<Course?> FindCourseAsync(PlatformContext db, string organization, int id)
{
    return await db.Courses.SingleOrDefaultAsync(course =>
        course.Id == id && course.Organization == organization);
}`, ['SingleOrDefaultAsync(', 'course.Id == id', 'course.Organization == organization'], '兩個條件要放在同一個查詢中。'],
    quiz: ['為什麼報名紀錄與 outbox 訊息要寫在同一個交易？', ['讓郵件更漂亮', '避免只有其中一項成功', '減少組織數量', '不必登入'], 1, '兩者一起提交，才能保證有報名就會寄出通知。'],
    test: { cases: ['查詢自動限定目前組織。', '新增時由伺服器指定組織，忽略傳入的內容。', '以其他組織的真實編號更新或刪除，必須沒有任何影響。'], code: c`using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Xunit;

public class Course { public int Id { get; set; } public string Organization { get; set; } = ""; public required string Title { get; set; } }
public class PlatformContext(DbContextOptions<PlatformContext> options, string organization) : DbContext(options)
{
    public DbSet<Course> Courses => Set<Course>();
    protected override void OnModelCreating(ModelBuilder model) => model.Entity<Course>().HasQueryFilter(course => course.Organization == organization);
    public override Task<int> SaveChangesAsync(bool accept, CancellationToken token = default)
    {
        foreach (var entry in ChangeTracker.Entries<Course>().Where(entry => entry.State == EntityState.Added)) entry.Entity.Organization = organization;
        return base.SaveChangesAsync(accept, token);
    }
}

public sealed class TenantIsolationTests : IAsyncLifetime
{
    private readonly SqliteConnection connection = new("Data Source=:memory:");
    private PlatformContext Open(string organization) => new(new DbContextOptionsBuilder<PlatformContext>().UseSqlite(connection).Options, organization);

    public async Task InitializeAsync()
    {
        await connection.OpenAsync();
        await using var north = Open("north");
        await north.Database.EnsureCreatedAsync();
        north.Add(new Course { Id = 1, Title = "北區" });
        await north.SaveChangesAsync();
        await using var south = Open("south");
        south.Add(new Course { Id = 2, Title = "南區", Organization = "north" });     // 嘗試偽造組織
        await south.SaveChangesAsync();
    }

    public async Task DisposeAsync() => await connection.DisposeAsync();

    [Fact]
    public async Task ReadsOwnData()
    {
        await using var north = Open("north");
        Assert.Equal(["北區"], await north.Courses.Select(course => course.Title).ToListAsync());
    }

    [Fact]
    public async Task IgnoresSubmittedOrganization()
    {
        await using var south = Open("south");
        Assert.Equal("south", (await south.Courses.SingleAsync()).Organization);
    }

    [Fact]
    public async Task CannotChangeOtherOrganization()
    {
        await using (var north = Open("north"))
        {
            Assert.Null(await north.Courses.FirstOrDefaultAsync(course => course.Id == 2));
            Assert.Equal(0, await north.Courses.Where(course => course.Id == 2).ExecuteUpdateAsync(set => set.SetProperty(course => course.Title, "竄改")));
            Assert.Equal(0, await north.Courses.Where(course => course.Id == 2).ExecuteDeleteAsync());
        }
        await using var south = Open("south");
        Assert.Equal("南區", (await south.Courses.SingleAsync()).Title);
    }
}`, debug: '懷疑資料外洩時，以兩個組織的帳號交叉呼叫每個端點，並記錄實際 SQL，確認都有組織條件。\n\n通知遺漏，依序檢查 outbox 是否有資料、是否標為已寄出，以及背景服務是否執行。', quiz: ['已經有 query filter，為什麼仍要撰寫租戶隔離測試？', ['讓專案檔案變多', 'EF Core 一定會失敗', '原生 SQL 或 IgnoreQueryFilters 等程式可能繞過它', '測試可以取代登入'], 2, '測試能在有人不小心繞過保護時立即發現。'] }
  }
};
