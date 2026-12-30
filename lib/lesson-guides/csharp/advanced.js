import { code as c } from '../code.js';

export default {
  'memory-span': {
    why: '.NET 由垃圾回收（GC）釋放不再使用的物件。物件依存活時間分為 Gen 0、1、2：多數物件很快就不用，因此 Gen 0 回收頻繁而便宜；存活越久越少檢查。85,000 bytes 以上的物件放在 Large Object Heap，成本較高。仍被引用的物件不會回收，static 集合與未取消的事件是常見的洩漏來源。\n\nSpan<T> 是連續記憶體的一個檢視，不複製就能切割陣列、字串或 stack 上的資料。ReadOnlySpan<char> 適合解析文字，避免 Substring 產生許多小字串。Span 只能存在 stack，不能放進 class 欄位或跨越 await；需要時改用 Memory<T>。\n\nArrayPool 可重複使用大型緩衝區，歸還後就不能再使用。先量測確認配置是瓶頸，再使用這些技巧；一般程式以清楚為優先。',
    code: c`using System.Buffers;
using System.Globalization;

int[] numbers = [1, 2, 3, 4, 5];
Span<int> middle = numbers.AsSpan(1, 3);
middle[0] = 20;                                         // 沒有複製，直接修改原陣列
middle.Reverse();
Console.WriteLine(string.Join(",", numbers));

const string line = "2026-01-10,小明,80,95,78";
Console.WriteLine($"總分 {SumScores(line)}");
long before = GC.GetAllocatedBytesForCurrentThread();
for (int i = 0; i < 10_000; i++) SumScores(line);
long spanBytes = GC.GetAllocatedBytesForCurrentThread() - before;
before = GC.GetAllocatedBytesForCurrentThread();
for (int i = 0; i < 10_000; i++) SumWithSplit(line);
long splitBytes = GC.GetAllocatedBytesForCurrentThread() - before;
Console.WriteLine($"平均每次配置：Span {spanBytes / 10_000} bytes，Split 超過 100 bytes：{splitBytes / 10_000 > 100}");

Span<char> buffer = stackalloc char[16];                // 小型暫存空間放在 stack
1234.5m.TryFormat(buffer, out int written, "N1", CultureInfo.InvariantCulture);
Console.WriteLine(buffer[..written].ToString());

string masked = string.Create(8, "12345678", (span, source) =>
{
    span.Fill('*');
    source.AsSpan(^3..).CopyTo(span[^3..]);
});
Console.WriteLine(masked);

byte[] rented = ArrayPool<byte>.Shared.Rent(1000);
try
{
    Console.WriteLine($"租用的長度至少 1000：{rented.Length >= 1000}");
    rented.AsSpan(0, 1000).Clear();                     // 可能殘留舊資料，只使用需要的範圍
}
finally
{
    ArrayPool<byte>.Shared.Return(rented, clearArray: true);
}

WeakReference reference = CreateObject();
GC.Collect();                                           // 只為示範，正式程式不要呼叫
GC.WaitForPendingFinalizers();
Console.WriteLine($"沒有引用後仍存在：{reference.IsAlive}");
Console.WriteLine($"大型陣列屬於第 {GC.GetGeneration(new byte[100_000])} 代");

[System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
static WeakReference CreateObject() => new(new byte[1000]);

static int SumScores(ReadOnlySpan<char> line)
{
    int total = 0, column = 0;
    foreach (Range range in line.Split(','))
    {
        if (column++ >= 2) total += int.Parse(line[range], CultureInfo.InvariantCulture);
    }
    return total;
}
static int SumWithSplit(string line) => line.Split(',').Skip(2).Sum(int.Parse);`,
    out: '1,4,3,20,5\n總分 253\n平均每次配置：Span 0 bytes，Split 超過 100 bytes：True\n1,234.5\n*****678\n租用的長度至少 1000：True\n沒有引用後仍存在：False\n大型陣列屬於第 2 代',
    walk: ['line.Split 在 Span 上回傳範圍，沒有建立任何字串。', 'GetAllocatedBytesForCurrentThread 能直接驗證是否真的減少配置。', 'Rent 可能給更長的陣列，因此不能使用 rented.Length 當作資料長度。', '大型物件一開始就視為第 2 代，頻繁建立會增加完整回收。'],
    traps: [['歸還 ArrayPool 後仍使用該陣列，資料隨機改變', '其他程式可能已經租用。歸還放在 finally，之後不再存取。'], ['在迴圈內使用 stackalloc，造成 StackOverflow', '移到迴圈外並限制大小，超過約 1 KB 改用 ArrayPool。']],
    task: ['寫 static int CountSpaces(ReadOnlySpan<char> text)：以 foreach 計算空白字元（char.IsWhiteSpace）的數量，不建立任何字串。', c`static int CountSpaces(ReadOnlySpan<char> text)
{
    int count = 0;
    foreach (char ch in text)
    {
        if (char.IsWhiteSpace(ch))
        {
            count++;
        }
    }
    return count;
}`, ['ReadOnlySpan<char> text', 'foreach (char ch in text)', 'char.IsWhiteSpace(ch)', 'return count'], 'string 可以直接傳給 ReadOnlySpan<char> 參數。'],
    quiz: ['為什麼 Span<T> 不能保存成 class 的欄位？', ['它可能指向 stack 上已失效的記憶體', '它只能保存文字', '它一定很大', '它不能傳入方法'], 0, '編譯器限制它只能存在 stack，避免使用失效的記憶體。'],
    test: { cases: ['從 key=value 文字中找出指定鍵的值。', '值為空白、鍵是其他鍵的一部分，以及沒有資料。', '解析過程不能配置記憶體。'], code: c`using Xunit;

public static class Query
{
    public static bool TryGet(ReadOnlySpan<char> query, ReadOnlySpan<char> key, out ReadOnlySpan<char> value)
    {
        foreach (Range range in query.Split('&'))
        {
            ReadOnlySpan<char> pair = query[range];
            int index = pair.IndexOf('=');
            if (index > 0 && pair[..index].SequenceEqual(key))
            {
                value = pair[(index + 1)..];
                return true;
            }
        }
        value = default;
        return false;
    }
}

public class QueryTests
{
    [Fact]
    public void FindsValue()
    {
        Assert.True(Query.TryGet("page=2&sort=name", "sort", out var value));
        Assert.Equal("name", value.ToString());
    }

    [Fact]
    public void HandlesBoundaries()
    {
        Assert.True(Query.TryGet("a=&b=1", "a", out var empty));
        Assert.True(empty.IsEmpty);
        Assert.False(Query.TryGet("subpage=2", "page", out _));
        Assert.False(Query.TryGet("", "page", out _));
    }

    [Fact]
    public void DoesNotAllocate()
    {
        Query.TryGet("page=2&sort=name", "sort", out _);      // 先執行一次，排除第一次載入的成本
        long before = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 10_000; i++) Query.TryGet("page=2&sort=name", "sort", out _);
        long average = (GC.GetAllocatedBytesForCurrentThread() - before) / 10_000;
        Assert.Equal(0, average);
    }
}`, debug: '記憶體持續成長時，以 dotnet-counters monitor 觀察 GC heap 大小，再用 dotnet-gcdump collect 比較兩個時間點，找出數量增加的型別與保留它的參考。\n\n平均配置不為 0，常見原因是 lambda 捕捉、boxing 與字串插值。', quiz: ['為什麼量測前先執行一次？', ['清除所有資料', 'xUnit 要求', '讓 GC 停止', '第一次執行會有 JIT 與初始化成本'], 3, '先暖機，量到的才是穩定狀態。'] }
  },
  'async-await': {
    why: 'await 在等待檔案、網路或資料庫時釋放執行緒，讓它處理其他工作；等待完成後再繼續後面的程式。它的目的是提高同時處理的數量，不會讓單一操作變快。\n\nasync 方法回傳 Task 或 Task<T>，名稱以 Async 結尾。呼叫時就開始執行，因此先建立多個 Task 再一起等待，便能同時進行：Task.WhenAll 等待全部，Task.WhenAny 等待最先完成，Task.WhenEach 則依完成順序處理。互相依賴的步驟仍要依序 await。\n\n一路使用 await，不要以 .Result 或 .Wait() 阻擋，否則可能造成 deadlock 或耗盡執行緒。async void 無法等待，例外也接不到，只用於事件處理。大量 CPU 運算不會因 async 而加快，需要另外使用 Task.Run 或 Parallel。',
    code: c`using System.Diagnostics;

var watch = Stopwatch.StartNew();
string first = await LoadAsync("甲", 100);
string second = await LoadAsync("乙", 100);
long sequential = watch.ElapsedMilliseconds;

watch.Restart();
Task<string> taskA = LoadAsync("丙", 100);              // 呼叫時已經開始
Task<string> taskB = LoadAsync("丁", 100);
string[] results = await Task.WhenAll(taskA, taskB);
Console.WriteLine($"{first}{second} {string.Join("", results)}，同時執行較快：{watch.ElapsedMilliseconds < sequential}");

await foreach (Task<string> task in Task.WhenEach(LoadAsync("慢", 150), LoadAsync("快", 10)))
{
    Console.Write(await task + " ");
}
Console.WriteLine();

Task all = Task.WhenAll(FailAsync("A"), FailAsync("B"));
try
{
    await all;
}
catch (InvalidOperationException error)
{
    Console.WriteLine($"await 只拋出 {error.Message}，實際共有 {all.Exception!.InnerExceptions.Count} 個錯誤");
}

await foreach (int page in ReadPagesAsync(3))
{
    Console.Write($"第 {page} 頁 ");
}
Console.WriteLine();

var cache = new TitleCache();
Console.WriteLine($"{await cache.GetAsync(1)} {await cache.GetAsync(1)} 查詢 {cache.Loads} 次");

int[] inputs = [1, 2, 3, 4, 5, 6];
int running = 0, highest = 0;
using var limit = new SemaphoreSlim(2);                 // 同時最多兩個
await Task.WhenAll(inputs.Select(async id =>
{
    await limit.WaitAsync();
    try
    {
        int now = Interlocked.Increment(ref running);
        InterlockedMax(ref highest, now);
        await Task.Delay(20);
        Interlocked.Decrement(ref running);
    }
    finally
    {
        limit.Release();
    }
}));
Console.WriteLine($"同時執行最多 {highest} 個");

static async Task<string> LoadAsync(string name, int milliseconds)
{
    await Task.Delay(milliseconds);                     // 代替網路或資料庫
    return name;
}
static async Task FailAsync(string name)
{
    await Task.Yield();
    throw new InvalidOperationException(name);
}
static async IAsyncEnumerable<int> ReadPagesAsync(int count)
{
    for (int page = 1; page <= count; page++)
    {
        await Task.Delay(1);
        yield return page;
    }
}
static void InterlockedMax(ref int target, int value)
{
    int current;
    while (value > (current = Volatile.Read(ref target)) && Interlocked.CompareExchange(ref target, value, current) != current) { }
}

sealed class TitleCache
{
    private readonly Dictionary<int, string> titles = [];
    public int Loads { get; private set; }

    public async ValueTask<string> GetAsync(int id)     // 多數情況直接從快取回傳
    {
        if (titles.TryGetValue(id, out string? title)) return title;
        await Task.Delay(1);
        Loads++;
        return titles[id] = $"課程 {id}";
    }
}`,
    out: '甲乙 丙丁，同時執行較快：True\n快 慢 \nawait 只拋出 A，實際共有 2 個錯誤\n第 1 頁 第 2 頁 第 3 頁 \n課程 1 課程 1 查詢 1 次\n同時執行最多 2 個',
    walk: ['先建立兩個 Task 再等待，兩段延遲會重疊。', 'WhenAll 有多個失敗時，await 只拋出第一個，其餘要從 Exception 讀取。', 'IAsyncEnumerable 能一邊取得、一邊處理分頁資料。', 'ValueTask 只適合經常立即完成的情況，而且只能 await 一次。'],
    traps: [['忘記 await，方法提早結束且錯誤消失', '留意警告 CS4014。確實要背景執行時，交給 BackgroundService。'], ['對同一個 DbContext 同時執行多個查詢', 'DbContext 不支援同時操作。依序 await，或各自建立。']],
    task: ['寫 static async Task<int> TotalAsync(IEnumerable<Task<int>> tasks)：以 Task.WhenAll 等待全部，回傳結果總和。', c`static async Task<int> TotalAsync(IEnumerable<Task<int>> tasks)
{
    int[] results = await Task.WhenAll(tasks);
    return results.Sum();
}`, ['static async Task<int> TotalAsync(', 'await Task.WhenAll(tasks)', '.Sum()'], 'WhenAll 會依原本順序回傳結果陣列。'],
    quiz: ['伺服器使用 async 的主要好處是什麼？', ['單次查詢變快', 'CPU 運算自動平行', '等待期間不占用執行緒，可處理更多請求', '不會發生例外'], 2, '等待 I/O 時不需要執行緒空等。'],
    test: { cases: ['同時送出的相同請求只實際載入一次。', '不同鍵分別載入，完成後可直接取得。', '載入失敗後不能保留錯誤，下一次要重新嘗試。'], code: c`using System.Collections.Concurrent;
using Xunit;

public sealed class AsyncCache<TKey, TValue>(Func<TKey, Task<TValue>> load) where TKey : notnull
{
    private readonly ConcurrentDictionary<TKey, Lazy<Task<TValue>>> items = new();

    public async Task<TValue> GetAsync(TKey key)
    {
        var item = items.GetOrAdd(key, k => new Lazy<Task<TValue>>(() => load(k)));
        try
        {
            return await item.Value;
        }
        catch
        {
            items.TryRemove(KeyValuePair.Create(key, item));
            throw;
        }
    }
}

public class AsyncCacheTests
{
    [Fact]
    public async Task SharesOneLoad()
    {
        int loads = 0;
        var gate = new TaskCompletionSource<string>();
        var cache = new AsyncCache<int, string>(_ => { Interlocked.Increment(ref loads); return gate.Task; });
        var tasks = Enumerable.Range(0, 5).Select(_ => cache.GetAsync(1)).ToArray();
        gate.SetResult("C#");
        Assert.All(await Task.WhenAll(tasks), value => Assert.Equal("C#", value));
        Assert.Equal(1, loads);
    }

    [Fact]
    public async Task LoadsEachKey()
    {
        var cache = new AsyncCache<int, int>(key => Task.FromResult(key * 10));
        Assert.Equal(10, await cache.GetAsync(1));
        Assert.Equal(20, await cache.GetAsync(2));
    }

    [Fact]
    public async Task RetriesAfterFailure()
    {
        int loads = 0;
        var cache = new AsyncCache<int, int>(_ => ++loads == 1 ? Task.FromException<int>(new IOException()) : Task.FromResult(7));
        await Assert.ThrowsAsync<IOException>(() => cache.GetAsync(1));
        Assert.Equal(7, await cache.GetAsync(1));
    }
}`, debug: '程式停住不動時，搜尋 .Result、.Wait() 與 GetAwaiter().GetResult()，並改成 await。\n\n測試偶爾失敗，通常依賴 Task.Delay 的時間；改以 TaskCompletionSource 精確控制何時完成。', quiz: ['TaskCompletionSource 在測試中的用途是什麼？', ['增加執行緒', '由測試決定工作何時完成，不必猜測等待時間', '自動重試', '取消所有工作'], 1, '可控制的完成時機讓並行測試穩定。'] }
  },
  'cancellation-timeouts': {
    why: '使用者離開頁面、服務關閉或等待過久時，應停止不再需要的工作。.NET 以 CancellationToken 合作式取消：CancellationTokenSource 發出要求，收到 token 的方法自行在安全的地方停止，不會被強制中斷。\n\n非同步方法把 CancellationToken 放在最後一個參數，並一路傳給 HttpClient、EF Core、檔案等 API。純運算迴圈定期呼叫 ThrowIfCancellationRequested。\n\n逾時以 CancellationTokenSource(TimeSpan) 建立，再用 CreateLinkedTokenSource 結合外部取消。捕捉 OperationCanceledException 時，要分辨是使用者取消還是逾時，兩者處理不同。\n\n已經提交的操作不能靠取消還原，例如付款；進入不可中斷的階段後應改傳 CancellationToken.None。Task.WaitAsync 只是停止等待，背後的工作仍可能繼續。',
    code: c`using var source = new CancellationTokenSource();
var progress = new List<int>();
Task work = ProcessAsync(progress, source.Token);
while (progress.Count < 3) await Task.Delay(1);
source.Cancel();
try
{
    await work;
}
catch (OperationCanceledException)
{
    Console.WriteLine($"已取消，至少完成 3 筆：{progress.Count >= 3}，狀態 {work.Status}");
}

Console.WriteLine(await FetchAsync(TimeSpan.FromMilliseconds(1), TimeSpan.FromSeconds(5), CancellationToken.None));
Console.WriteLine(await FetchAsync(TimeSpan.FromSeconds(5), TimeSpan.FromMilliseconds(30), CancellationToken.None));
using (var user = new CancellationTokenSource(30))
{
    try
    {
        await FetchAsync(TimeSpan.FromSeconds(5), TimeSpan.FromSeconds(5), user.Token);
    }
    catch (OperationCanceledException)
    {
        Console.WriteLine("使用者取消");
    }
}

using (var cleanup = new CancellationTokenSource())
using (cleanup.Token.Register(() => Console.WriteLine("執行取消時的清理")))
{
    cleanup.Cancel();
    cleanup.Cancel();                                    // 重複取消沒有影響
}

try
{
    await Task.Delay(5000).WaitAsync(TimeSpan.FromMilliseconds(20));
}
catch (TimeoutException)
{
    Console.WriteLine("停止等待，但原本的工作沒有被取消");
}

using var stopped = new CancellationTokenSource();
stopped.Cancel();
try
{
    Console.WriteLine(CountPrimes(100_000, stopped.Token));
}
catch (OperationCanceledException)
{
    Console.WriteLine("運算在下一次檢查時停止");
}

static async Task ProcessAsync(List<int> progress, CancellationToken cancellationToken)
{
    for (int i = 0; ; i++)
    {
        await Task.Delay(1, cancellationToken);
        progress.Add(i);
    }
}

static async Task<string> FetchAsync(TimeSpan duration, TimeSpan timeout, CancellationToken cancellationToken)
{
    using var linked = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
    linked.CancelAfter(timeout);
    try
    {
        await Task.Delay(duration, linked.Token);        // 代替網路請求
        return "取得資料";
    }
    catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
    {
        return "逾時，改用快取";                           // 外部沒有要求取消，因此是逾時
    }
}

static int CountPrimes(int max, CancellationToken cancellationToken)
{
    int count = 0;
    for (int number = 2; number <= max; number++)
    {
        if (number % 1000 == 0) cancellationToken.ThrowIfCancellationRequested();
        bool prime = true;
        for (int divisor = 2; divisor * divisor <= number && prime; divisor++) prime = number % divisor != 0;
        if (prime) count++;
    }
    return count;
}`,
    out: '已取消，至少完成 3 筆：True，狀態 Canceled\n取得資料\n逾時，改用快取\n使用者取消\n執行取消時的清理\n停止等待，但原本的工作沒有被取消\n運算在下一次檢查時停止',
    walk: ['取消後 Task 的狀態是 Canceled，不是 Faulted。', 'when 條件檢查外部 token，藉此區分逾時與使用者取消。', 'Register 的回呼只執行一次；不再需要時要釋放註冊。', '每 1000 次才檢查一次，兼顧反應速度與效能。'],
    traps: [['方法接收 token，卻沒有傳給內部呼叫', '取消不會生效。啟用分析規則 CA2016 找出遺漏。'], ['把 OperationCanceledException 當成錯誤記錄，產生大量警報', '取消是預期行為，應獨立處理。']],
    task: ['寫 static async Task<T> WithTimeoutAsync<T>(Func<CancellationToken, Task<T>> action, TimeSpan timeout, CancellationToken cancellationToken)：建立連結的來源並設定 CancelAfter，回傳 await action(連結 token)。', c`static async Task<T> WithTimeoutAsync<T>(Func<CancellationToken, Task<T>> action, TimeSpan timeout, CancellationToken cancellationToken)
{
    using var linked = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
    linked.CancelAfter(timeout);
    return await action(linked.Token);
}`, ['CancellationTokenSource.CreateLinkedTokenSource(cancellationToken)', 'linked.CancelAfter(timeout)', 'await action(linked.Token)'], '以 using 宣告來源，並在方法內 await，避免太早釋放。'],
    quiz: ['呼叫 source.Cancel() 後，正在執行的方法會怎麼樣？', ['立即被強制終止', '自動還原資料', '一定拋出 TimeoutException', '收到要求，需自行檢查並停止'], 3, '.NET 使用合作式取消，方法必須配合檢查 token。'],
    test: { cases: ['及時完成時回傳結果。', '開始前就已取消，不應執行工作。', '逾時與使用者取消要得到不同例外。'], code: c`using Microsoft.Extensions.Time.Testing;
using Xunit;

public static class Limited
{
    public static async Task<T> RunAsync<T>(Func<CancellationToken, Task<T>> action, TimeSpan timeout, TimeProvider time, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        using var limit = new CancellationTokenSource(timeout, time);
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken, limit.Token);
        try
        {
            return await action(linked.Token);
        }
        catch (OperationCanceledException error) when (limit.IsCancellationRequested && !cancellationToken.IsCancellationRequested)
        {
            throw new TimeoutException("工作逾時", error);
        }
    }
}

public class LimitedTests
{
    private readonly FakeTimeProvider time = new();
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(30);
    private static async Task<int> WaitForever(CancellationToken token)
    {
        await Task.Delay(System.Threading.Timeout.Infinite, token);
        return 1;
    }

    [Fact]
    public async Task ReturnsResult()
    {
        Assert.Equal(5, await Limited.RunAsync(_ => Task.FromResult(5), Timeout, time, CancellationToken.None));
    }

    [Fact]
    public async Task SkipsWorkWhenAlreadyCanceled()
    {
        bool called = false;
        await Assert.ThrowsAsync<OperationCanceledException>(() =>
            Limited.RunAsync(_ => { called = true; return Task.FromResult(1); }, Timeout, time, new CancellationToken(true)));
        Assert.False(called);
    }

    [Fact]
    public async Task DistinguishesTimeoutFromCancellation()
    {
        Task<int> slow = Limited.RunAsync(WaitForever, Timeout, time, CancellationToken.None);
        time.Advance(Timeout);
        await Assert.ThrowsAsync<TimeoutException>(() => slow);

        using var user = new CancellationTokenSource();
        Task<int> canceled = Limited.RunAsync(WaitForever, Timeout, time, user.Token);
        user.Cancel();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => canceled);
    }
}`, debug: '取消沒有效果時，從最外層開始檢查每一層是否都把 token 傳下去，再看迴圈是否檢查。\n\nHttpClient 逾時會拋出 TaskCanceledException，其 InnerException 是 TimeoutException，可據此區分。', quiz: ['為什麼使用 FakeTimeProvider 測試 30 秒逾時？', ['真實計時不準確', '不必真的等待，測試立即完成', 'CancellationToken 只接受假時間', '避免使用 async'], 1, '推進假時間就能觸發計時器，測試快速而穩定。'] }
  },
  'parallel-channels': {
    why: '先判斷工作類型。CPU 運算（影像處理、大量計算）需要多核心同時執行，使用 Parallel.For 或 PLINQ；等待 I/O 的工作使用 async，並以 Parallel.ForEachAsync 限制同時數量。\n\n多個執行緒修改同一份資料會造成 race condition：count++ 其實包含讀取、加一、寫回三步。計數使用 Interlocked，一組相關修改使用 lock，字典使用 ConcurrentDictionary。更好的做法是避免共用，各自計算後再合併。C# 13 起，鎖定物件可使用專用的 System.Threading.Lock；lock 內不能 await，需要時使用 SemaphoreSlim。\n\nChannel<T> 是生產者與消費者之間的非同步佇列。有上限的 channel 滿了之後，生產者必須等待，這稱為反壓，避免記憶體無限增加。生產完成要呼叫 Complete，消費者才知道何時結束。',
    code: c`using System.Collections.Concurrent;
using System.Threading.Channels;

int safe = 0;
Parallel.For(0, 100_000, _ => Interlocked.Increment(ref safe));
Console.WriteLine($"Interlocked：{safe}");

long total = 0;
Parallel.For(1, 1_000_001, () => 0L, (number, _, local) => local + number, local => Interlocked.Add(ref total, local));
Console.WriteLine($"各自加總再合併：{total}");

var account = new Account();
Parallel.For(0, 1000, _ => account.Deposit(1));
Console.WriteLine($"lock：{account.Balance}，紀錄 {account.Entries} 筆");

var words = new ConcurrentDictionary<string, int>();
Parallel.ForEach(["go", "c#", "go", "rust", "go"], word => words.AddOrUpdate(word, 1, (_, count) => count + 1));
Console.WriteLine($"go 出現 {words["go"]} 次");
Console.WriteLine(string.Join(",", Enumerable.Range(1, 5).AsParallel().AsOrdered().Select(number => number * number)));

var downloaded = new ConcurrentBag<int>();
await Parallel.ForEachAsync(Enumerable.Range(1, 6), new ParallelOptions { MaxDegreeOfParallelism = 2 }, async (id, token) =>
{
    await Task.Delay(5, token);
    downloaded.Add(id);
});
Console.WriteLine($"下載 {downloaded.Count} 個，總和 {downloaded.Sum()}");

var channel = Channel.CreateBounded<int>(new BoundedChannelOptions(2) { FullMode = BoundedChannelFullMode.Wait });
Console.WriteLine($"{channel.Writer.TryWrite(1)} {channel.Writer.TryWrite(2)} {channel.Writer.TryWrite(3)}");
Task producer = Task.Run(async () =>
{
    try
    {
        for (int item = 3; item <= 10; item++) await channel.Writer.WriteAsync(item);     // 滿了就等待
        channel.Writer.Complete();
    }
    catch (Exception error)
    {
        channel.Writer.Complete(error);                                                   // 把錯誤告訴消費者
    }
});
Task<int>[] consumers = Enumerable.Range(0, 2).Select(_ => Task.Run(async () =>
{
    int sum = 0;
    await foreach (int item in channel.Reader.ReadAllAsync()) sum += item;
    return sum;
})).ToArray();
await producer;
Console.WriteLine($"兩個消費者合計 {(await Task.WhenAll(consumers)).Sum()}");

sealed class Account
{
    private readonly Lock gate = new();
    public int Balance { get; private set; }
    public int Entries { get; private set; }

    public void Deposit(int amount)
    {
        lock (gate)                    // 兩個欄位必須一起更新
        {
            Balance += amount;
            Entries++;
        }
    }
}`,
    out: 'Interlocked：100000\n各自加總再合併：500000500000\nlock：1000，紀錄 1000 筆\ngo 出現 3 次\n1,4,9,16,25\n下載 6 個，總和 21\nTrue True False\n兩個消費者合計 55',
    walk: ['每個執行緒先累加自己的 local，最後才合併，鎖定次數最少。', 'PLINQ 預設不保證順序，需要時加上 AsOrdered。', 'channel 容量為 2，第三次 TryWrite 因此失敗，WriteAsync 則會等待。', '每一筆只會交給其中一個消費者，不會重複。'],
    traps: [['Parallel.ForEach 搭配 async lambda，方法提早結束', '它不會等待 async。改用 Parallel.ForEachAsync。'], ['先檢查 ConcurrentDictionary.ContainsKey 再寫入', '兩步之間可能被其他執行緒插入。使用 TryAdd、GetOrAdd 或 AddOrUpdate。']],
    task: ['寫 static async Task<int> DrainAsync(ChannelReader<int> reader, CancellationToken cancellationToken)：以 await foreach 讀取 ReadAllAsync 的所有項目並回傳總和。', c`using System.Threading.Channels;

static async Task<int> DrainAsync(ChannelReader<int> reader, CancellationToken cancellationToken)
{
    int total = 0;
    await foreach (int item in reader.ReadAllAsync(cancellationToken))
    {
        total += item;
    }
    return total;
}`, ['await foreach (int item in reader.ReadAllAsync(cancellationToken))', 'total += item', 'return total'], 'ReadAllAsync 會在 channel 完成後結束。'],
    quiz: ['有上限的 channel 已滿時，WriteAsync 會做什麼？', ['等待出現空間', '刪除全部資料', '拋出 OutOfMemoryException', '自動加大容量'], 0, '生產者被迫放慢，這就是反壓。'],
    test: { cases: ['所有項目都處理一次，沒有遺漏。', '同時處理的數量不超過上限；空清單立即完成。', '其中一筆失敗時，錯誤要傳回呼叫者。'], code: c`using System.Collections.Concurrent;
using System.Threading.Channels;
using Xunit;

public static class Pipeline
{
    public static async Task RunAsync<T>(IEnumerable<T> items, int workers, Func<T, Task> handle)
    {
        var channel = Channel.CreateBounded<T>(workers);
        using var stop = new CancellationTokenSource();
        Task[] consumers = Enumerable.Range(0, workers).Select(_ => Task.Run(async () =>
        {
            try { await foreach (T item in channel.Reader.ReadAllAsync(stop.Token)) await handle(item); }
            catch { stop.Cancel(); throw; }             // 任一失敗就停止其他人
        })).ToArray();
        try
        {
            foreach (T item in items) await channel.Writer.WriteAsync(item, stop.Token);
        }
        catch (OperationCanceledException) { }          // 真正的原因由消費者回報
        channel.Writer.Complete();
        await Task.WhenAll(consumers);
    }
}

public class PipelineTests
{
    [Fact]
    public async Task HandlesEveryItemOnce()
    {
        var handled = new ConcurrentBag<int>();
        await Pipeline.RunAsync(Enumerable.Range(1, 200), 4, item => { handled.Add(item); return Task.CompletedTask; });
        Assert.Equal(Enumerable.Range(1, 200), handled.Order());
    }

    [Fact]
    public async Task LimitsConcurrency()
    {
        int running = 0;
        var observed = new ConcurrentBag<int>();
        await Pipeline.RunAsync(Enumerable.Range(1, 20), 3, async _ =>
        {
            observed.Add(Interlocked.Increment(ref running));
            await Task.Delay(1);
            Interlocked.Decrement(ref running);
        });
        Assert.InRange(observed.Max(), 1, 3);
        await Pipeline.RunAsync(Array.Empty<int>(), 3, _ => throw new InvalidOperationException());
    }

    [Fact]
    public async Task ReportsFailure()
    {
        var error = await Assert.ThrowsAsync<FormatException>(() =>
            Pipeline.RunAsync(Enumerable.Range(1, 1000), 2, item => item == 5 ? throw new FormatException("第 5 筆") : Task.CompletedTask));
        Assert.Equal("第 5 筆", error.Message);
    }
}`, debug: '結果每次不同，多半有共用資料未受保護；搜尋 lambda 內修改的外部變數。\n\n程式永遠不結束，檢查 channel 是否呼叫 Complete，以及生產者失敗時是否也有完成。', quiz: ['為什麼 count++ 在多執行緒下可能少算？', ['int 太小', '迴圈提早結束', '編譯器刪除程式', '讀取、加一、寫回之間可能被其他執行緒插入'], 3, '兩個執行緒讀到相同數值時，其中一次增加就會遺失。'] }
  },
  'dependency-injection': {
    why: '依賴注入由外部提供類別需要的物件，類別只宣告需求，不自行 new。這讓實作可以替換，也容易測試。.NET 內建容器依註冊資訊建立物件，並在範圍結束時釋放。\n\n三種生命週期：Singleton 整個應用只有一個，必須能安全地同時使用；Scoped 每個範圍一個，ASP.NET Core 的每個請求就是一個範圍，DbContext 屬於此類；Transient 每次取得都建立新的。\n\n最常見的錯誤是 Singleton 直接依賴 Scoped，使短期物件被長期保留。啟用 ValidateScopes 與 ValidateOnBuild 就能在啟動時發現；真的需要時，注入 IServiceScopeFactory 並自行建立範圍。\n\n設定值以 Options 模式綁定並驗證。避免到處傳遞 IServiceProvider 自行取物件，這會隱藏真正的依賴。建構子參數過多，通常表示類別負責太多事情。',
    code: c`#:package Microsoft.Extensions.Hosting@10.0.*
#:package Microsoft.Extensions.Options.DataAnnotations@10.0.*
#:property PublishAot=false
using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

var configuration = new ConfigurationBuilder()
    .AddInMemoryCollection(new Dictionary<string, string?> { ["School:Name"] = "程式學院", ["School:MaxCourses"] = "3" }).Build();

var services = new ServiceCollection();
services.AddSingleton<Counter>();
services.AddScoped<RequestId>();
services.AddTransient<EnrollmentService>();
services.AddScoped<INotifier, EmailNotifier>();
services.AddScoped<INotifier, SmsNotifier>();               // 同一介面可註冊多個
services.AddKeyedSingleton<IPrice, StudentPrice>("student");
services.AddKeyedSingleton<IPrice, NormalPrice>("normal");
services.AddOptions<SchoolOptions>().Bind(configuration.GetSection("School")).ValidateDataAnnotations();

var strict = new ServiceProviderOptions { ValidateScopes = true, ValidateOnBuild = true };
await using (ServiceProvider provider = services.BuildServiceProvider(strict))
{
    for (int request = 1; request <= 2; request++)
    {
        await using AsyncServiceScope scope = provider.CreateAsyncScope();
        var first = scope.ServiceProvider.GetRequiredService<EnrollmentService>();
        var second = scope.ServiceProvider.GetRequiredService<EnrollmentService>();
        Console.WriteLine($"請求 {request}：{first.Enroll("小明")}，Transient 相同 {first == second}，Scoped 相同 {first.Request == second.Request}");
    }
    Console.WriteLine($"{provider.GetRequiredKeyedService<IPrice>("student").Get(1000)} {provider.GetRequiredKeyedService<IPrice>("normal").Get(1000)}");
    Console.WriteLine(provider.GetRequiredService<IOptions<SchoolOptions>>().Value.Name);
}

var wrong = new ServiceCollection();
wrong.AddSingleton<Counter>().AddScoped<RequestId>();
wrong.AddSingleton<Cache>();
try
{
    wrong.BuildServiceProvider(strict);
}
catch (AggregateException error)
{
    Console.WriteLine(error.InnerException!.Message.Contains("Cannot consume scoped service") ? "Singleton 不能依賴 Scoped" : error.Message);
}

sealed class Counter { private int value; public int Next() => Interlocked.Increment(ref value); }
sealed class RequestId(Counter counter) : IDisposable
{
    public int Value { get; } = counter.Next();
    public void Dispose() => Console.WriteLine($"釋放請求 {Value}");
}
interface INotifier { string Name { get; } }
sealed class EmailNotifier : INotifier { public string Name => "Email"; }
sealed class SmsNotifier : INotifier { public string Name => "SMS"; }

sealed class EnrollmentService(RequestId request, IEnumerable<INotifier> notifiers, IOptions<SchoolOptions> options)
{
    public RequestId Request => request;
    public string Enroll(string student) =>
        $"{student} 可選 {options.Value.MaxCourses} 門，通知 {string.Join("+", notifiers.Select(notifier => notifier.Name))}";
}

interface IPrice { decimal Get(decimal price); }
sealed class StudentPrice : IPrice { public decimal Get(decimal price) => price * 0.8m; }
sealed class NormalPrice : IPrice { public decimal Get(decimal price) => price; }

sealed class SchoolOptions
{
    [Required] public string Name { get; set; } = "";
    [Range(1, 10)] public int MaxCourses { get; set; }
}
sealed class Cache(RequestId request) { public int Id => request.Value; }`,
    out: '請求 1：小明 可選 3 門，通知 Email+SMS，Transient 相同 False，Scoped 相同 True\n釋放請求 1\n請求 2：小明 可選 3 門，通知 Email+SMS，Transient 相同 False，Scoped 相同 True\n釋放請求 2\n800.0 1000\n程式學院\nSingleton 不能依賴 Scoped',
    walk: ['同一個範圍內的 RequestId 相同，新的請求則重新建立。', '範圍結束時，容器自動釋放由它建立的物件。', '注入 IEnumerable<INotifier> 會得到全部實作。', 'ValidateOnBuild 在啟動時就發現錯誤，不必等到使用者操作。'],
    traps: [['在 Singleton 中保存 DbContext', '它不支援同時使用，資料也會越積越多。以 IServiceScopeFactory 建立短期範圍。'], ['自己從容器取得物件後又呼叫 Dispose', '由容器建立的物件交給容器釋放。']],
    task: ['寫擴充方法 static IServiceCollection AddCourses(this IServiceCollection services)：把 ICourseService 以 Scoped 註冊為 CourseService，TimeProvider.System 註冊為 Singleton，並回傳 services。', c`using Microsoft.Extensions.DependencyInjection;

public static class CourseRegistration
{
    public static IServiceCollection AddCourses(this IServiceCollection services)
    {
        services.AddScoped<ICourseService, CourseService>();
        services.AddSingleton(TimeProvider.System);
        return services;
    }
}`, ['this IServiceCollection services', 'AddScoped<ICourseService, CourseService>()', 'AddSingleton(TimeProvider.System)', 'return services'], '擴充方法必須放在 static class 中。'],
    quiz: ['EF Core 的 DbContext 通常使用哪一種生命週期？', ['Singleton', '每行程式一個', 'Scoped', 'static 欄位'], 2, '同一個請求共用，結束後釋放，也不會被多個請求同時使用。'],
    test: { cases: ['容器能組合出服務，並使用替換後的實作。', '不同範圍取得不同物件，離開時會釋放。', '缺少註冊時，啟動階段就要失敗。'], code: c`using Microsoft.Extensions.DependencyInjection;
using Xunit;

public interface IClock { int Hour { get; } }
public sealed class SystemClock : IClock { public int Hour => DateTime.Now.Hour; }
public sealed class Session : IDisposable { public bool Disposed { get; private set; } public void Dispose() => Disposed = true; }
public sealed class Greeter(IClock clock, Session session)
{
    public Session Session => session;
    public string Greet() => clock.Hour < 12 ? "早安" : "午安";
}

public static class Registration
{
    public static IServiceCollection AddGreeting(this IServiceCollection services) =>
        services.AddSingleton<IClock, SystemClock>().AddScoped<Session>().AddScoped<Greeter>();
}

public class RegistrationTests
{
    private static readonly ServiceProviderOptions Strict = new() { ValidateScopes = true, ValidateOnBuild = true };
    private sealed record FakeClock(int Hour) : IClock;

    [Theory]
    [InlineData(11, "早安")]
    [InlineData(12, "午安")]
    public void UsesReplacement(int hour, string expected)
    {
        using var provider = new ServiceCollection().AddGreeting().AddSingleton<IClock>(new FakeClock(hour)).BuildServiceProvider(Strict);
        using var scope = provider.CreateScope();
        Assert.Equal(expected, scope.ServiceProvider.GetRequiredService<Greeter>().Greet());
    }

    [Fact]
    public void CreatesObjectsPerScope()
    {
        using var provider = new ServiceCollection().AddGreeting().BuildServiceProvider(Strict);
        using var first = provider.CreateScope();
        using var second = provider.CreateScope();
        Session session = first.ServiceProvider.GetRequiredService<Greeter>().Session;
        Assert.NotSame(session, second.ServiceProvider.GetRequiredService<Session>());
        first.Dispose();
        Assert.True(session.Disposed);
    }

    [Fact]
    public void FailsWhenServiceIsMissing()
    {
        Assert.Throws<AggregateException>(() => new ServiceCollection().AddScoped<Greeter>().BuildServiceProvider(Strict));
    }
}`, debug: 'Unable to resolve service for type 表示缺少註冊，訊息會指出哪個類別需要它。\n\n資料在不同請求間互相影響，檢查是否有 Singleton 保存使用者狀態。', quiz: ['測試時為什麼能在最後再次註冊 IClock？', ['取得單一服務時使用最後註冊的實作', '前面的註冊會被編譯器刪除', 'Singleton 只能註冊兩次', 'xUnit 會重新排序'], 0, '後註冊者優先，因此容易替換成測試版本。'] }
  },
  'solid-architecture': {
    why: '架構的目的，是讓常改變的部分不影響核心規則。SOLID 提供判斷方向：\n\n- 單一職責：一個類別只因一種原因修改。\n- 開放封閉：新增功能時以加入程式為主，少改既有程式。\n- 里氏替換：子型別可以取代父型別，不破壞預期。\n- 介面隔離：使用者只依賴需要的方法。\n- 依賴反轉：核心定義介面，資料庫與網路去實作。\n\nClean Architecture 把程式分層：Domain 放規則，Application 放使用案例與需要的介面，Infrastructure 實作資料庫與外部服務，Web 接收請求並組合。依賴一律由外向內，Domain 不知道 EF Core 或 HTTP。\n\n規則應放在領域物件，不要散落在 controller。小型程式不需要一開始就分四個專案；先以資料夾與介面區分，複雜度增加再拆。沒有替換需求時，不必替每個類別建立介面。',
    code: c`// ---- Web：接收輸入，把結果轉成回應 ----
var courses = new MemoryCourses([new Course(1, "C#", seats: 1), new Course(2, "LINQ", seats: 5)]);
var outbox = new List<string>();
var useCase = new EnrollStudent(courses, new ListNotifier(outbox), [new SeatRule(), new DuplicateRule(), new LimitRule(max: 1)]);

foreach (var (student, courseId) in new[] { ("小明", 1), ("小華", 1), ("小明", 2), ("小華", 9) })
{
    Result result = useCase.Execute(student, courseId);
    Console.WriteLine($"{student}：{(result.Succeeded ? 201 : 409)} {result.Message}");
}
Console.WriteLine(string.Join("；", outbox));

// ---- Domain：只有業務規則，沒有資料庫或 HTTP ----
sealed class Course(int id, string title, int seats)
{
    private readonly HashSet<string> students = [];
    public int Id { get; } = id;
    public string Title { get; } = title;
    public bool Full => students.Count >= seats;
    public bool Has(string student) => students.Contains(student);
    public void Add(string student)
    {
        if (Full) throw new InvalidOperationException("名額已滿");      // 物件自己維持正確
        students.Add(student);
    }
}

// ---- Application：使用案例，以及它需要的介面 ----
interface ICourses { Course? Find(int id); int CountOf(string student); void Save(Course course); }
interface INotifier { void Send(string message); }
interface IEnrollmentRule { string? Check(string student, Course course, ICourses courses); }

sealed class SeatRule : IEnrollmentRule
{
    public string? Check(string student, Course course, ICourses courses) => course.Full ? "名額已滿" : null;
}
sealed class DuplicateRule : IEnrollmentRule
{
    public string? Check(string student, Course course, ICourses courses) => course.Has(student) ? "已經報名" : null;
}
sealed class LimitRule(int max) : IEnrollmentRule
{
    public string? Check(string student, Course course, ICourses courses) => courses.CountOf(student) >= max ? $"最多報名 {max} 門" : null;
}

record Result(bool Succeeded, string Message);

sealed class EnrollStudent(ICourses courses, INotifier notifier, IReadOnlyList<IEnrollmentRule> rules)
{
    public Result Execute(string student, int courseId)
    {
        if (courses.Find(courseId) is not { } course) return new(false, "找不到課程");
        if (rules.Select(rule => rule.Check(student, course, courses)).FirstOrDefault(reason => reason is not null) is { } problem)
        {
            return new(false, problem);
        }
        course.Add(student);
        courses.Save(course);
        notifier.Send($"{student} 報名 {course.Title}");
        return new(true, "報名成功");
    }
}

// ---- Infrastructure：實作介面，可換成資料庫與電子郵件 ----
sealed class MemoryCourses(IEnumerable<Course> initial) : ICourses
{
    private readonly Dictionary<int, Course> items = initial.ToDictionary(course => course.Id);
    public Course? Find(int id) => items.GetValueOrDefault(id);
    public int CountOf(string student) => items.Values.Count(course => course.Has(student));
    public void Save(Course course) => items[course.Id] = course;
}
sealed class ListNotifier(List<string> output) : INotifier { public void Send(string message) => output.Add(message); }`,
    out: '小明：201 報名成功\n小華：409 名額已滿\n小明：409 最多報名 1 門\n小華：409 找不到課程\n小明 報名 C#',
    walk: ['新增規則時只要加入一個類別，EnrollStudent 不必修改。', 'ICourses 由 Application 定義、Infrastructure 實作，因此依賴方向朝內。', '規則提供容易理解的原因，Course 本身仍保護最後的正確性。', 'Web 只負責把 Result 轉成狀態碼，不含業務判斷。'],
    traps: [['controller 直接查詢資料庫、計算、寄信，方法超過兩百行', '把流程移到使用案例，規則移到領域物件。'], ['每個類別都建立介面、mapper 與 repository，修改一個欄位要動十個檔案', '只在有替換、測試或邊界需求時加入抽象。']],
    task: ['建立 interface IDiscount { decimal Apply(decimal price); }，並寫 sealed class PriceCalculator(IEnumerable<IDiscount> discounts)，其 public decimal Total(decimal price) 依序套用所有折扣，結果不可小於 0。', c`interface IDiscount
{
    decimal Apply(decimal price);
}

sealed class PriceCalculator(IEnumerable<IDiscount> discounts)
{
    public decimal Total(decimal price)
    {
        foreach (IDiscount discount in discounts)
        {
            price = discount.Apply(price);
        }
        return Math.Max(0, price);
    }
}`, ['interface IDiscount', 'PriceCalculator(IEnumerable<IDiscount> discounts)', 'discount.Apply(price)', 'Math.Max(0, price)'], '每次以前一個折扣的結果作為下一個輸入。'],
    quiz: ['在 Clean Architecture 中，ICourses 介面應由哪一層定義？', ['Infrastructure', '需要使用它的 Application', '資料庫', '瀏覽器'], 1, '由使用者定義需要什麼，外層再提供實作，依賴才會反轉。'],
    test: { cases: ['報名成功後保存資料並通知。', '最後一個名額可報名，之後則拒絕。', '保存失敗時，不能先寄出成功通知。'], code: c`using NSubstitute;
using NSubstitute.ExceptionExtensions;
using Xunit;

public sealed class Course(string title, int seats)
{
    public string Title { get; } = title;
    public int Remaining { get; private set; } = seats;
    public bool TryTakeSeat() { if (Remaining == 0) return false; Remaining--; return true; }
}
public interface ICourses { Task<Course?> FindAsync(int id); Task SaveAsync(Course course); }
public interface INotifier { Task SendAsync(string message); }

public sealed class EnrollStudent(ICourses courses, INotifier notifier)
{
    public async Task<string> ExecuteAsync(string student, int id)
    {
        if (await courses.FindAsync(id) is not { } course) return "找不到課程";
        if (!course.TryTakeSeat()) return "名額已滿";
        await courses.SaveAsync(course);
        await notifier.SendAsync($"{student}：{course.Title}");
        return "成功";
    }
}

public class EnrollStudentTests
{
    private readonly ICourses courses = Substitute.For<ICourses>();
    private readonly INotifier notifier = Substitute.For<INotifier>();

    [Fact]
    public async Task SavesAndNotifies()
    {
        courses.FindAsync(1).Returns(new Course("C#", 2));
        Assert.Equal("成功", await new EnrollStudent(courses, notifier).ExecuteAsync("Amy", 1));
        await notifier.Received(1).SendAsync("Amy：C#");
    }

    [Fact]
    public async Task HandlesLastSeat()
    {
        courses.FindAsync(1).Returns(new Course("C#", 1));
        var useCase = new EnrollStudent(courses, notifier);
        Assert.Equal("成功", await useCase.ExecuteAsync("Amy", 1));
        Assert.Equal("名額已滿", await useCase.ExecuteAsync("Bob", 1));
        Assert.Equal("找不到課程", await useCase.ExecuteAsync("Bob", 9));
    }

    [Fact]
    public async Task DoesNotNotifyWhenSaveFails()
    {
        courses.FindAsync(1).Returns(new Course("C#", 1));
        courses.SaveAsync(Arg.Any<Course>()).ThrowsAsync(new IOException());
        await Assert.ThrowsAsync<IOException>(() => new EnrollStudent(courses, notifier).ExecuteAsync("Amy", 1));
        await notifier.DidNotReceiveWithAnyArgs().SendAsync(default!);
    }
}`, debug: '測試核心規則時若必須啟動資料庫或網站，表示依賴方向錯誤，找出直接 new 外部服務的位置並改成注入。\n\n修改一個功能牽動許多檔案，觀察它們是否因相同原因改變；是的話應該放在一起。', quiz: ['哪個現象最能說明依賴方向正確？', ['每個類別都有介面', '專案數量很多', '更換資料庫時，Domain 不需要修改', '所有類別都是 static'], 2, '核心規則不受外部技術影響，才是分層的目的。'] }
  },
  'source-generators': {
    why: 'Source generator 在編譯期間讀取你的程式並產生額外的 C# 檔案。原本執行時以反射完成的工作，可以提前到編譯時：啟動更快、錯誤更早發現，也支援 trimming 與 Native AOT。\n\n先使用現成的：[GeneratedRegex] 產生正規表示式、[LoggerMessage] 產生高效日誌、JsonSerializerContext 處理 JSON、LibraryImport 處理原生呼叫。\n\n自行撰寫時，建立目標為 netstandard2.0 的類庫，實作 IIncrementalGenerator，以 ForAttributeWithMetadataName 找出標示的類別，再輸出程式。被擴充的類別必須是 partial。管線中只傳遞可比較的簡單資料，不要保存 symbol 或語法節點，否則每次輸入文字都會重新執行，拖慢編輯器。\n\n產生器只能新增程式，不能修改既有檔案。設定錯誤時應回報 diagnostic，讓使用者看到清楚的說明。',
    code: c`<!-- 檔案：Generator/Generator.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>netstandard2.0</TargetFramework>
    <LangVersion>latest</LangVersion>
    <Nullable>enable</Nullable>
    <IsRoslynComponent>true</IsRoslynComponent>
    <EnforceExtendedAnalyzerRules>true</EnforceExtendedAnalyzerRules>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.CodeAnalysis.CSharp" Version="5.0.0" PrivateAssets="all" />
  </ItemGroup>
</Project>
// 檔案：Generator/EnumTextGenerator.cs
using System.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;

[Generator]
public sealed class EnumTextGenerator : IIncrementalGenerator
{
    private const string Attribute = """
        [System.AttributeUsage(System.AttributeTargets.Enum)]
        internal sealed class FastTextAttribute : System.Attribute { }
        """;

    public void Initialize(IncrementalGeneratorInitializationContext context)
    {
        context.RegisterPostInitializationOutput(output => output.AddSource("FastTextAttribute.g.cs", Attribute));

        var enums = context.SyntaxProvider.ForAttributeWithMetadataName(
            "FastTextAttribute",
            (node, _) => node is EnumDeclarationSyntax,
            (match, _) => (                                             // 只保留文字，方便比較是否改變
                Name: match.TargetSymbol.ToDisplayString(SymbolDisplayFormat.FullyQualifiedFormat),
                Members: string.Join(",", ((INamedTypeSymbol)match.TargetSymbol).GetMembers().OfType<IFieldSymbol>().Select(field => field.Name))));

        context.RegisterSourceOutput(enums, (output, item) =>
        {
            string cases = string.Join("\n", item.Members.Split(',').Select(member => $"        {item.Name}.{member} => \"{member}\","));
            output.AddSource($"{item.Name.Replace("global::", "").Replace('.', '_')}.g.cs", $$"""
                internal static partial class FastText
                {
                    public static string ToFastText(this {{item.Name}} value) => value switch
                    {
                {{cases}}
                        _ => value.ToString()
                    };
                }
                """);
        });
    }
}
<!-- 檔案：App/App.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="../Generator/Generator.csproj" OutputItemType="Analyzer" ReferenceOutputAssembly="false" />
  </ItemGroup>
</Project>
// 檔案：App/Program.cs
using System.Text.RegularExpressions;

Console.WriteLine($"{Level.Advanced.ToFastText()} {((Level)99).ToFastText()}");
_ = Level.Beginner.ToFastText();
long before = GC.GetAllocatedBytesForCurrentThread();
for (int i = 0; i < 10_000; i++) Level.Beginner.ToFastText();
Console.WriteLine($"平均每次配置 {(GC.GetAllocatedBytesForCurrentThread() - before) / 10_000} bytes");

Match match = Patterns.CourseCode().Match("課號 CS-101 開課");
Console.WriteLine($"{match.Groups["dept"].Value} {match.Groups["number"].Value}");

[FastText]
enum Level { Beginner, Advanced }

static partial class Patterns
{
    [GeneratedRegex(@"(?<dept>[A-Z]{2,4})-(?<number>\d{3})", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 200)]
    public static partial Regex CourseCode();
}`,
    out: 'Advanced 99\n平均每次配置 0 bytes\nCS 101',
    walk: ['依標示的路徑存檔，再以 dotnet run --project App 執行。', 'OutputItemType="Analyzer" 表示編譯時使用，不會成為執行時的依賴。', 'ToFastText 由產生器建立，專案內找不到它的原始檔。', '加上 EmitCompilerGeneratedFiles=true，產生的程式會寫到 obj，方便檢查。'],
    traps: [['產生器專案的目標設為 net10.0，編輯器無法載入', '必須使用 netstandard2.0。'], ['修改產生器後沒有變化', '編輯器會保留舊版本。執行 dotnet build-server shutdown，或重新啟動編輯器。']],
    task: ['在 static partial class Patterns 中，以 [GeneratedRegex(@"^\\d{8}$")] 宣告 public static partial Regex StudentNumber();，並另寫 public static bool IsValid(string text) 呼叫 IsMatch。', c`using System.Text.RegularExpressions;

static partial class Patterns
{
    [GeneratedRegex(@"^\d{8}$")]
    public static partial Regex StudentNumber();

    public static bool IsValid(string text) => StudentNumber().IsMatch(text);
}`, ['static partial class Patterns', '[GeneratedRegex(', 'public static partial Regex StudentNumber();', 'StudentNumber().IsMatch(text)'], '方法只有宣告，內容由編譯器產生。'],
    quiz: ['為什麼被 source generator 擴充的類別要加上 partial？', ['讓類別可以繼承', '使方法變成非同步', '節省記憶體', '產生的程式在另一個檔案補上其他成員'], 3, 'partial 允許同一個類別分散在多個檔案。'],
    test: { cases: ['標示的類別會產生正確方法。', '沒有標示的類別不產生任何內容。', '產生後的程式必須能通過編譯，沒有錯誤。'], code: c`using System.Collections.Immutable;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Xunit;

#pragma warning disable RS1041, RS1036        // 正式的產生器要放在獨立的 netstandard2.0 專案
[Generator]
public sealed class NameGenerator : IIncrementalGenerator
{
    public void Initialize(IncrementalGeneratorInitializationContext context)
    {
        var names = context.SyntaxProvider.CreateSyntaxProvider(
            (node, _) => node is ClassDeclarationSyntax { AttributeLists.Count: > 0 } type && type.AttributeLists.ToString().Contains("[Named]"),
            (match, _) => ((ClassDeclarationSyntax)match.Node).Identifier.Text);
        context.RegisterSourceOutput(names, (output, name) =>
            output.AddSource($"{name}.g.cs", $"partial class {name} {{ public static string TypeName => \"{name}\"; }}"));
    }
}

public class NameGeneratorTests
{
    private const string Header = "[System.AttributeUsage(System.AttributeTargets.Class)] class NamedAttribute : System.Attribute { }\n";

    private static (GeneratorDriverRunResult Result, ImmutableArray<Diagnostic> Errors) Run(string source)
    {
        var compilation = CSharpCompilation.Create("Test", [CSharpSyntaxTree.ParseText(Header + source)],
            [MetadataReference.CreateFromFile(typeof(object).Assembly.Location)], new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));
        var driver = CSharpGeneratorDriver.Create(new NameGenerator()).RunGeneratorsAndUpdateCompilation(compilation, out var output, out _);
        return (driver.GetRunResult(), [.. output.GetDiagnostics().Where(item => item.Severity == DiagnosticSeverity.Error)]);
    }

    [Fact]
    public void GeneratesProperty()
    {
        var (result, errors) = Run("[Named] partial class Course { }");
        Assert.Empty(errors);
        Assert.Contains("TypeName => \"Course\"", Assert.Single(result.GeneratedTrees).ToString());
    }

    [Fact]
    public void IgnoresOtherClasses()
    {
        Assert.Empty(Run("partial class Course { }").Result.GeneratedTrees);
    }

    [Fact]
    public void ReportsMissingPartial()
    {
        var (_, errors) = Run("[Named] class Course { }");
        Assert.Contains(errors, error => error.Id == "CS0260");
    }
}`, debug: '產生的方法不存在時，先看建置輸出是否有 CS8784 或 CS8785，這代表產生器本身失敗。\n\n再檢查 attribute 的完整名稱（包含 namespace）是否與 ForAttributeWithMetadataName 相同。', quiz: ['Source generator 與執行時反射相比，主要優點是什麼？', ['可以修改既有檔案', '在編譯時完成工作，啟動快並支援 AOT', '不需要編譯', '能存取使用者資料庫'], 1, '工作提前完成，執行時就不必查詢型別資訊。'] }
  },
  'native-interop': {
    why: '需要使用 C 函式庫、作業系統功能或硬體 SDK 時，以 P/Invoke 呼叫原生程式。新程式使用 [LibraryImport]，它在編譯時產生轉換程式，並支援 Native AOT；舊的 [DllImport] 則在執行時處理。\n\n雙方必須同意相同的 ABI：整數大小、字串編碼、struct 欄位順序與呼叫慣例。C 的 int 對應 int，size_t 對應 nuint，long 在 Windows 與 Linux 大小不同，應使用 CLong。struct 加上 [StructLayout(LayoutKind.Sequential)]。\n\n原生資源不受 GC 管理。以 SafeHandle 保存，能確保只釋放一次，也不會在呼叫期間被回收。誰配置的記憶體，就由同一方釋放。\n\n錯誤的宣告可能破壞記憶體並使整個程式結束，catch 也接不到。把所有原生呼叫集中在一個類別，對外只提供安全的 C# 方法。已有可靠的 NuGet 套件時優先使用。',
    code: c`// 檔案：course.c
#include <stdlib.h>
#include <string.h>

typedef struct { int minutes; double score; } summary;
typedef struct { int total; int count; } counter;

int count_bytes(const char *text) { return (int)strlen(text); }

int summarize(const int *values, int length, summary *result) {
    if (values == NULL || result == NULL || length <= 0) return -1;
    int total = 0;
    for (int i = 0; i < length; i++) total += values[i];
    result->minutes = total;
    result->score = (double)total / length;
    return 0;
}

void each(int count, void (*callback)(int)) { for (int i = 1; i <= count; i++) callback(i); }

counter *counter_create(void) { return calloc(1, sizeof(counter)); }
int counter_add(counter *item, int value) { item->total += value; return ++item->count; }
void counter_free(counter *item) { free(item); }
// 檔案：Program.cs
#:property AllowUnsafeBlocks=true
using System.Reflection;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

NativeLibrary.SetDllImportResolver(Assembly.GetExecutingAssembly(), (name, _, _) =>
    name == Native.Library ? NativeLibrary.Load(Path.GetFullPath("libcourse.so")) : IntPtr.Zero);

Console.WriteLine($"{Native.CountBytes("C#")} {Native.CountBytes("課程")}");

int[] minutes = [30, 45, 60];
int status = Native.Summarize(minutes, minutes.Length, out Summary summary);
Console.WriteLine($"{status} {summary.Minutes} {summary.Score}");
Console.WriteLine($"空陣列：{Native.Summarize([], 0, out _)}");

int sum = 0;
Native.Callback callback = value => sum += value;
Native.Each(4, callback);
GC.KeepAlive(callback);                       // 避免原生程式仍在使用時被回收
Console.WriteLine(sum);

using (var counter = CounterHandle.Create())
{
    counter.Add(10);
    Console.WriteLine($"加入 {counter.Add(20)} 次");
}
Console.WriteLine($"struct 大小 {Marshal.SizeOf<Summary>()} bytes");

[StructLayout(LayoutKind.Sequential)]
struct Summary { public int Minutes; public double Score; }

static partial class Native
{
    public const string Library = "course";

    [LibraryImport(Library, EntryPoint = "count_bytes", StringMarshalling = StringMarshalling.Utf8)]
    public static partial int CountBytes(string text);

    [LibraryImport(Library, EntryPoint = "summarize")]
    public static partial int Summarize([In] int[] values, int length, out Summary result);

    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    public delegate void Callback(int value);

    [LibraryImport(Library, EntryPoint = "each")]
    public static partial void Each(int count, Callback callback);

    [LibraryImport(Library, EntryPoint = "counter_create")]
    public static partial CounterHandle CounterCreate();

    [LibraryImport(Library, EntryPoint = "counter_add")]
    public static partial int CounterAdd(CounterHandle handle, int value);

    [LibraryImport(Library, EntryPoint = "counter_free")]
    public static partial void CounterFree(IntPtr handle);
}

sealed class CounterHandle : SafeHandleZeroOrMinusOneIsInvalid
{
    public CounterHandle() : base(ownsHandle: true) { }

    public static CounterHandle Create()
    {
        CounterHandle handle = Native.CounterCreate();
        return handle.IsInvalid ? throw new OutOfMemoryException("無法建立計數器") : handle;
    }

    public int Add(int value) => Native.CounterAdd(this, value);

    protected override bool ReleaseHandle()
    {
        Native.CounterFree(handle);
        Console.WriteLine("釋放原生記憶體");
        return true;
    }
}`,
    out: '2 6\n0 135 45\n空陣列：-1\n10\n加入 2 次\n釋放原生記憶體\nstruct 大小 16 bytes',
    walk: ['Linux 先執行 gcc -shared -fPIC -o libcourse.so course.c，再執行 dotnet run Program.cs；Windows 產生 .dll，macOS 產生 .dylib。', '「課程」在 UTF-8 佔 6 bytes，因此字串編碼必須明確指定。', 'int 之後為了對齊會留 4 bytes，C 與 C# 的 struct 都是 16 bytes。', 'CounterHandle 離開 using 時釋放；忘記釋放時，finalizer 仍會處理。'],
    traps: [['出現 DllNotFoundException，但檔案明明存在', '可能是 CPU 架構不同，或缺少它依賴的函式庫。以 ldd 檢查。'], ['以 IntPtr 保存並手動釋放，發生重複釋放而當機', '建立專用的 SafeHandle。']],
    task: ['宣告 static partial class Libc，以 LibraryImport("libc", EntryPoint = "getpid") 匯入 public static partial int GetProcessId();。', c`using System.Runtime.InteropServices;

static partial class Libc
{
    [LibraryImport("libc", EntryPoint = "getpid")]
    public static partial int GetProcessId();
}`, ['static partial class Libc', '[LibraryImport("libc", EntryPoint = "getpid")]', 'public static partial int GetProcessId();'], '方法沒有內容，由編譯時產生。'],
    quiz: ['原生函式回傳需要釋放的指標，最合適的保存方式是什麼？', ['int', 'SafeHandle 的子類別', 'object', 'string'], 1, 'SafeHandle 能保證釋放，並避免呼叫期間被回收。'],
    test: { cases: ['正確配置、寫入與讀回原生記憶體。', '大小為 0 的緩衝區，以及存取範圍的邊界。', '釋放後再使用必須拋出例外，不能讀取失效記憶體。'], code: c`using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
using Xunit;

public sealed class NativeBuffer : SafeHandleZeroOrMinusOneIsInvalid
{
    public int Length { get; }

    public NativeBuffer(int length) : base(ownsHandle: true)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(length);
        Length = length;
        SetHandle(Marshal.AllocHGlobal(Math.Max(1, length)));
    }

    public byte this[int index]
    {
        get { Check(index); return Marshal.ReadByte(handle, index); }
        set { Check(index); Marshal.WriteByte(handle, index, value); }
    }

    private void Check(int index)
    {
        ObjectDisposedException.ThrowIf(IsClosed, this);
        if ((uint)index >= (uint)Length) throw new ArgumentOutOfRangeException(nameof(index));
    }

    protected override bool ReleaseHandle() { Marshal.FreeHGlobal(handle); return true; }
}

public class NativeBufferTests
{
    [Fact]
    public void StoresBytes()
    {
        using var buffer = new NativeBuffer(4);
        buffer[3] = 200;
        Assert.Equal(200, buffer[3]);
    }

    [Fact]
    public void ChecksRange()
    {
        using var empty = new NativeBuffer(0);
        Assert.Throws<ArgumentOutOfRangeException>(() => empty[0]);
        using var buffer = new NativeBuffer(2);
        Assert.Throws<ArgumentOutOfRangeException>(() => buffer[-1]);
        Assert.Throws<ArgumentOutOfRangeException>(() => buffer[2] = 1);
    }

    [Fact]
    public void RejectsUseAfterDispose()
    {
        var buffer = new NativeBuffer(2);
        buffer.Dispose();
        buffer.Dispose();
        Assert.Throws<ObjectDisposedException>(() => buffer[0]);
    }
}`, debug: 'EntryPointNotFoundException 表示函式名稱不符；C++ 會改變名稱，需要 extern "C"。以 nm -D 查看實際名稱。\n\n數值錯亂時，先比較兩邊的 struct 大小與每個欄位的位移（Marshal.OffsetOf）。', quiz: ['為什麼索引檢查要放在 C# 端？', ['原生記憶體不會自動檢查範圍，越界可能破壞其他資料', 'C 不支援整數', '可以避免編譯', '讓 GC 更快'], 0, '陣列有範圍保護，原生指標沒有。'] }
  },
  benchmarking: {
    why: '效能調整先量測，再修改，最後重新量測。先決定目標，例如「95% 的請求在 200 ms 內」，再找出真正耗時的地方；多數時間通常花在資料庫與網路，而不是語法選擇。\n\n比較小段程式使用 BenchmarkDotNet。它會處理暖機、重複執行、統計誤差與最佳化，結果比自行使用 Stopwatch 可靠。一定要以 Release 執行，並回傳計算結果，避免編譯器移除沒有使用的程式。MemoryDiagnoser 可顯示配置量。\n\n整個應用則使用剖析工具：dotnet-counters 觀察 CPU、GC 與執行緒；dotnet-trace 記錄時間花在哪些方法；dotnet-gcdump 分析記憶體。\n\n測試資料的大小與分布要接近實際情況。差異小於誤差範圍時，視為沒有差別，優先選擇清楚的寫法。',
    code: c`<!-- 檔案：Bench.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net10.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="BenchmarkDotNet" Version="0.15.8" />
  </ItemGroup>
</Project>
// 檔案：Program.cs
using System.Text;
using BenchmarkDotNet.Attributes;
using BenchmarkDotNet.Running;

if (args.Contains("bench"))
{
    BenchmarkRunner.Run<JoinBenchmark>();
    return;
}

// 先確認各種寫法結果相同，再比較速度
var sample = new JoinBenchmark { Count = 1000 };
sample.Setup();
string expected = sample.Concat();
Console.WriteLine($"結果相同：{expected == sample.Builder() && expected == sample.Join()}，長度 {expected.Length}");

long concat = Allocated(sample.Concat);
long builder = Allocated(sample.Builder);
long join = Allocated(sample.Join);
Console.WriteLine($"+= 的配置量超過 StringBuilder 的 100 倍：{concat > builder * 100}");
Console.WriteLine($"string.Join 的配置量最少：{join < builder}");

static long Allocated(Func<string> action)
{
    action();                                              // 暖機
    long before = GC.GetAllocatedBytesForCurrentThread();
    action();
    return GC.GetAllocatedBytesForCurrentThread() - before;
}

[MemoryDiagnoser]
public class JoinBenchmark
{
    private string[] words = [];

    [Params(10, 1000)] public int Count { get; set; }

    [GlobalSetup]
    public void Setup() => words = Enumerable.Range(0, Count).Select(index => $"word{index % 10}").ToArray();

    [Benchmark(Baseline = true)]
    public string Concat()
    {
        string text = "";
        foreach (string word in words) text += word;
        return text;                                       // 回傳結果，避免被最佳化移除
    }

    [Benchmark]
    public string Builder()
    {
        var text = new StringBuilder();
        foreach (string word in words) text.Append(word);
        return text.ToString();
    }

    [Benchmark]
    public string Join() => string.Join("", words);
}`,
    out: '結果相同：True，長度 5000\n+= 的配置量超過 StringBuilder 的 100 倍：True\nstring.Join 的配置量最少：True',
    walk: ['執行 dotnet run -c Release 會顯示以上結果；加上 -- bench 才進行完整的時間量測，約需數分鐘。', '報表的 Mean 是平均時間，Error 是誤差，Ratio 與基準比較，Allocated 則是配置量。', 'Params 讓同一測試使用不同大小，能看出成長趨勢。', '先比較結果是否相同；更快但錯誤的程式沒有意義。'],
    traps: [['以 Debug 執行，或只用 Stopwatch 量一次', 'Debug 沒有最佳化，第一次又包含 JIT。使用 Release 與 BenchmarkDotNet。'], ['為了省下幾奈秒，把程式改得難以理解', '先確認它在整體時間的占比，再決定是否值得。']],
    task: ['建立 [MemoryDiagnoser] 的 public class SearchBenchmark，含欄位 HashSet<int> items（內容為 0 到 999），以及標示 [Benchmark] 的 public bool Contains() 回傳 items.Contains(500)。', c`using BenchmarkDotNet.Attributes;

[MemoryDiagnoser]
public class SearchBenchmark
{
    private readonly HashSet<int> items = Enumerable.Range(0, 1000).ToHashSet();

    [Benchmark]
    public bool Contains() => items.Contains(500);
}`, ['[MemoryDiagnoser]', 'public class SearchBenchmark', '[Benchmark]', 'public bool Contains() => items.Contains(500)'], '準備資料的時間不應算在被測方法內。'],
    quiz: ['為什麼 benchmark 方法要回傳計算結果？', ['顯示在網頁上', 'BenchmarkDotNet 只接受 string', '讓測試執行更久', '避免編譯器判斷沒有使用而移除計算'], 3, '沒有使用的計算可能被最佳化移除，量到的就不是真正工作。'],
    test: { cases: ['新舊兩種實作得到相同結果。', '資料量增加十倍時，操作次數沒有平方成長。', '配置量超過預算時，測試必須失敗。'], code: c`using Xunit;

public static class Duplicates
{
    public static List<int> Find(IReadOnlyList<int> items, Action? onStep = null)
    {
        var seen = new HashSet<int>();
        var reported = new HashSet<int>();
        var result = new List<int>();
        foreach (int item in items)
        {
            onStep?.Invoke();
            if (!seen.Add(item) && reported.Add(item)) result.Add(item);
        }
        return result;
    }

    public static List<int> FindSimple(IReadOnlyList<int> items) =>
        items.Where((item, index) => items.Take(index).Count(other => other == item) == 1).ToList();
}

public class DuplicatesTests
{
    [Fact]
    public void MatchesSimpleVersion()
    {
        var random = new Random(42);                       // 固定種子，每次資料相同
        for (int round = 0; round < 50; round++)
        {
            int[] items = Enumerable.Range(0, 30).Select(_ => random.Next(15)).ToArray();
            Assert.Equal(Duplicates.FindSimple(items), Duplicates.Find(items));
        }
        Assert.Empty(Duplicates.Find([]));
    }

    [Theory]
    [InlineData(100)]
    [InlineData(1000)]
    public void GrowsLinearly(int count)
    {
        int steps = 0;
        Duplicates.Find(Enumerable.Repeat(1, count).ToArray(), () => steps++);
        Assert.Equal(count, steps);
    }

    [Fact]
    public void StaysWithinAllocationBudget()
    {
        int[] items = Enumerable.Range(0, 1000).ToArray();
        Duplicates.Find(items);
        long before = GC.GetAllocatedBytesForCurrentThread();
        Duplicates.Find(items);
        Assert.InRange(GC.GetAllocatedBytesForCurrentThread() - before, 0, 200_000);
    }
}`, debug: '每次量測差異很大時，關閉其他程式、接上電源，並查看報表的 Error 與 StdDev。\n\nbenchmark 變快但網站沒有改善，表示它不是瓶頸；用 dotnet-trace 記錄真實請求，從占比最高的部分處理。', quiz: ['為什麼自動測試檢查步驟數，而不是執行毫秒數？', ['毫秒不能比較', '步驟數不受電腦快慢影響，結果穩定', 'xUnit 沒有時間', '步驟數一定較小'], 1, '時間受主機負載影響，容易偶發失敗；時間比較交給專用的 benchmark。'] }
  }
};
