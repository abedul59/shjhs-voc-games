import { code as c } from '../code.js';

export default {
  collections: {
    why: '選擇集合時先問三件事：順序是否重要、如何查找、能否重複。\n\n- List<T>：有順序，依索引讀取很快，中間插入或搜尋需要逐一移動或比對。\n- Dictionary<TKey, TValue>：以鍵快速查找，鍵不可重複。\n- HashSet<T>：只關心是否存在，並可做交集與差集。\n- Queue<T> 先進先出，Stack<T> 後進先出，PriorityQueue 先取優先值最小者。\n\n字典讀取不存在的鍵會拋出例外，應使用 TryGetValue。Dictionary 與 HashSet 不保證列舉順序；需要排序時使用 SortedDictionary，或在輸出時排序。\n\n對外提供集合時，回傳 IReadOnlyList 只能阻止一般修改，內容仍可能由擁有者改變；要保證永不改變，使用 ImmutableArray 或複製一份。建立後只讀取、查找頻繁的資料適合 FrozenDictionary。一般集合都不能讓多個執行緒同時修改。',
    code: c`using System.Collections.Frozen;
using System.Collections.Immutable;

var list = new List<string> { "c#", "go", "rust" };
list.Insert(1, "java");
list.Remove("go");
Console.WriteLine($"{string.Join(",", list)} {list.IndexOf("rust")} {list.Contains("php")}");

var minutes = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase) { ["C#"] = 45, ["Go"] = 30 };
minutes["c#"] = 60;                                   // 相同的鍵，更新內容
Console.WriteLine($"{minutes.Count} {minutes["C#"]} {(minutes.TryGetValue("PHP", out int value) ? value : "沒有資料")}");
try
{
    minutes.Add("GO", 1);
}
catch (ArgumentException)
{
    Console.WriteLine("鍵已存在");
}

var counts = new SortedDictionary<char, int>();
foreach (char ch in "banana")
{
    counts[ch] = counts.GetValueOrDefault(ch) + 1;
}
Console.WriteLine(string.Join(" ", counts.Select(pair => $"{pair.Key}={pair.Value}")));

HashSet<int> morning = [1, 2, 3];
HashSet<int> evening = [3, 4];
Console.WriteLine($"{morning.Add(3)} 重疊 {string.Join(",", morning.Intersect(evening))} 只有早上 {string.Join(",", morning.Except(evening))}");

var queue = new Queue<string>(["甲", "乙"]);
var stack = new Stack<string>(["甲", "乙"]);
Console.WriteLine($"{queue.Dequeue()} {stack.Pop()}");

var jobs = new PriorityQueue<string, int>();
jobs.Enqueue("寄信", 5);
jobs.Enqueue("付款", 1);
Console.WriteLine(jobs.Dequeue());

ImmutableList<int> before = [1, 2];
ImmutableList<int> after = before.Add(3);
Console.WriteLine($"{before.Count} {after.Count}");

FrozenDictionary<string, int> prices = new Dictionary<string, int> { ["csharp"] = 800 }.ToFrozenDictionary();
Console.WriteLine(prices["csharp"]);

IReadOnlyList<string> view = list.AsReadOnly();
list.Add("kotlin");
Console.WriteLine(view.Count);                        // 唯讀外觀，但仍看得到原清單的變化`,
    out: 'c#,java,rust 2 False\n2 60 沒有資料\n鍵已存在\na=3 b=1 n=2\nFalse 重疊 3 只有早上 1,2\n甲 乙\n付款\n2 3\n800\n4',
    walk: ['索引子 [] 會新增或更新，Add 遇到重複的鍵則會拋出例外。', '建立字典時指定比較方式，C# 與 c# 就視為相同。', 'before.Add(3) 沒有改變 before，而是回傳新的集合。', 'AsReadOnly 只是檢視原資料；需要快照時使用 ToImmutableArray。'],
    traps: [['在大型 List 中反覆使用 Contains，速度很慢', '改用 HashSet 或 Dictionary，查找時間幾乎不隨數量增加。'], ['直接回傳內部的 List，外部修改後破壞規則', '回傳唯讀檢視或複本，並由方法負責新增。']],
    task: ['寫 static Dictionary<string, int> CountWords(IEnumerable<string> words)：不分大小寫統計每個單字出現的次數。', c`static Dictionary<string, int> CountWords(IEnumerable<string> words)
{
    var counts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
    foreach (string word in words)
    {
        counts[word] = counts.GetValueOrDefault(word) + 1;
    }
    return counts;
}`, ['StringComparer.OrdinalIgnoreCase', 'foreach (string word in words)', 'counts.GetValueOrDefault(word) + 1', 'return counts'], '把比較方式傳給 Dictionary 的建構子。'],
    quiz: ['需要快速判斷編號是否出現過，而且不在意順序，應使用什麼？', ['List<int>', 'Queue<int>', 'int[]', 'HashSet<int>'], 3, 'HashSet 專門用於判斷存在與去除重複。'],
    test: { cases: ['加入、讀取與淘汰最久未使用的項目。', '讀取會更新使用順序；重複加入只更新內容。', '容量不合理時必須拒絕。'], code: c`using Xunit;

public sealed class LruCache<TKey, TValue> where TKey : notnull
{
    private readonly int capacity;
    private readonly Dictionary<TKey, LinkedListNode<(TKey Key, TValue Value)>> nodes = [];
    private readonly LinkedList<(TKey Key, TValue Value)> order = [];

    public LruCache(int capacity)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(capacity);
        this.capacity = capacity;
    }

    public int Count => nodes.Count;

    public bool TryGet(TKey key, out TValue? value)
    {
        value = default;
        if (!nodes.TryGetValue(key, out var node)) return false;
        order.Remove(node);
        order.AddFirst(node);
        value = node.Value.Value;
        return true;
    }

    public void Set(TKey key, TValue value)
    {
        if (nodes.Remove(key, out var existing)) order.Remove(existing);
        nodes[key] = order.AddFirst((key, value));
        if (nodes.Count > capacity)
        {
            nodes.Remove(order.Last!.Value.Key);
            order.RemoveLast();
        }
    }
}

public class LruCacheTests
{
    [Fact]
    public void RemovesOldestItem()
    {
        var cache = new LruCache<string, int>(2);
        cache.Set("a", 1);
        cache.Set("b", 2);
        cache.Set("c", 3);
        Assert.False(cache.TryGet("a", out _));
        Assert.True(cache.TryGet("c", out int value));
        Assert.Equal(3, value);
    }

    [Fact]
    public void ReadingAndUpdatingChangeOrder()
    {
        var cache = new LruCache<string, int>(2);
        cache.Set("a", 1);
        cache.Set("b", 2);
        cache.TryGet("a", out _);
        cache.Set("c", 3);
        cache.Set("a", 10);
        Assert.False(cache.TryGet("b", out _));
        Assert.Equal(2, cache.Count);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void RejectsInvalidCapacity(int capacity)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => new LruCache<string, int>(capacity));
    }
}`, debug: 'KeyNotFoundException 的訊息會列出缺少的鍵，先檢查大小寫與前後空白。\n\n自訂型別當作鍵卻找不到，確認有正確實作 Equals 與 GetHashCode；使用 record 通常就能解決。', quiz: ['為什麼不應該依賴 Dictionary 的列舉順序？', ['每次都是相反順序', '文件沒有保證，刪除後再加入就可能改變', '列舉一定失敗', '只能列舉一次'], 1, '需要固定順序時，應明確排序或使用排序集合。'] }
  },
  linq: {
    why: 'LINQ 以一致的方法查詢集合：Where 篩選、Select 轉換、OrderBy 排序、GroupBy 分組、Join 合併。程式描述「要什麼」，而不是迴圈細節。\n\n多數方法採用延遲執行：建立查詢時還沒有讀取資料，直到 foreach、ToList、Count、First 等操作才開始。這讓多個步驟可以串接，但也代表每次列舉都會重新執行；結果會重複使用時，先以 ToList 保存。\n\nFirst 沒有資料時拋出例外，FirstOrDefault 則回傳預設值；預期剛好一筆時使用 Single，能發現重複資料。判斷是否有資料使用 Any，不要寫 Count() > 0。\n\n用於資料庫時，IQueryable 會把條件轉成 SQL；若太早呼叫 ToList 或 AsEnumerable，就會先取出所有資料。查詢中不要修改外部狀態。',
    code: c`Course[] courses =
[
    new("C#", "語言", 60, true), new("LINQ", "語言", 45, true), new("EF Core", "後端", 90, true),
    new("Blazor", "前端", 80, false), new("SignalR", "後端", 40, true)
];

var titles = courses
    .Where(course => course.Published && course.Minutes >= 45)
    .OrderByDescending(course => course.Minutes)
    .ThenBy(course => course.Title)
    .Select(course => course.Title);
Console.WriteLine(string.Join("、", titles));

var groups = courses.GroupBy(course => course.Stage)
    .Select(group => new { Stage = group.Key, Count = group.Count(), Total = group.Sum(course => course.Minutes) })
    .OrderBy(group => group.Total);
foreach (var group in groups)
{
    Console.WriteLine($"{group.Stage} {group.Count} 門，{group.Total} 分鐘");
}
Console.WriteLine(string.Join(" ", courses.CountBy(course => course.Published)));

(string Student, string Course)[] enrollments = [("Amy", "C#"), ("Bob", "LINQ"), ("Amy", "Blazor")];
var joined = enrollments.Join(courses, item => item.Course, course => course.Title,
    (item, course) => $"{item.Student}:{course.Minutes}");
Console.WriteLine(string.Join(" ", joined));

int executed = 0;
IEnumerable<int> query = new[] { 1, 2, 3 }.Select(number => { executed++; return number * 10; });
Console.Write($"建立後 {executed} 次，");
_ = query.Count(number => number > 10);
_ = query.ToList();
Console.WriteLine($"列舉兩次後 {executed} 次");
executed = 0;
_ = query.First();
Console.WriteLine($"First 只處理 {executed} 筆");

var empty = Array.Empty<int>();
Console.WriteLine($"{empty.FirstOrDefault(-1)} {empty.Sum()} {empty.Any()} {empty.DefaultIfEmpty(0).Average()}");
try
{
    courses.Single(course => course.Stage == "語言");
}
catch (InvalidOperationException)
{
    Console.WriteLine("Single 發現不只一筆");
}
Console.WriteLine(string.Join(" | ", courses.Chunk(2).Select(chunk => string.Join(",", chunk.Select(course => course.Title)))));
var (page, size) = (2, 2);
Console.WriteLine(string.Join(",", courses.Skip((page - 1) * size).Take(size).Select(course => course.Title)));
Console.WriteLine($"{courses.MaxBy(course => course.Minutes)!.Title} {courses.SelectMany(course => course.Title).Distinct().Count()}");

record Course(string Title, string Stage, int Minutes, bool Published);`,
    out: 'EF Core、C#、LINQ\n前端 1 門，80 分鐘\n語言 2 門，105 分鐘\n後端 2 門，130 分鐘\n[True, 4] [False, 1]\nAmy:60 Bob:45 Amy:80\n建立後 0 次，列舉兩次後 6 次\nFirst 只處理 1 筆\n-1 0 False 0\nSingle 發現不只一筆\nC#,LINQ | EF Core,Blazor | SignalR\nEF Core,Blazor\nEF Core 21',
    walk: ['建立 query 時 Select 尚未執行，每次列舉則會重新計算全部。', 'ThenBy 在時間相同時再依名稱排序，結果才固定。', '空集合的 Average 會拋出例外，因此先加入預設值。', 'SelectMany 把每個標題的字元攤平成同一個序列。'],
    traps: [['連續使用 OrderBy(...).OrderBy(...)，前一次排序失去作用', '第二個條件使用 ThenBy。'], ['查詢資料庫時先 ToList 再 Where', '會讀取整張表。先組好條件，最後才 ToListAsync。']],
    task: ['寫 static List<string> Search(IEnumerable<Course> courses, string word)：篩選標題包含 word（不分大小寫）的課程，依標題排序，取前 10 筆標題並回傳 List。', c`static List<string> Search(IEnumerable<Course> courses, string word)
{
    return courses
        .Where(course => course.Title.Contains(word, StringComparison.OrdinalIgnoreCase))
        .Select(course => course.Title)
        .Order(StringComparer.Ordinal)
        .Take(10)
        .ToList();
}

record Course(string Title);`, ['.Where(', 'StringComparison.OrdinalIgnoreCase', '.Select(course => course.Title)', '.Take(10)', '.ToList()'], '先篩選與排序，最後才取 10 筆。'],
    starter: 'static List<string> Search(IEnumerable<Course> courses, string word)\n{\n    // TODO：在這裡完成\n}\n\nrecord Course(string Title);',
    quiz: ['對同一個 LINQ 查詢做兩次 foreach，會發生什麼事？', ['第二次沒有資料', '編譯失敗', '重新執行整個查詢', '自動使用快取'], 2, '延遲查詢保存的是步驟，不是結果。'],
    test: { cases: ['依階段統計數量與平均分鐘。', '沒有資料時回傳空清單；相同數量依名稱排序。', '來源在查詢後改變，已取得的報表不受影響。'], code: c`using Xunit;

public record Course(string Title, string Stage, int Minutes);
public record StageReport(string Stage, int Count, double Average);

public static class Report
{
    public static IReadOnlyList<StageReport> Create(IEnumerable<Course> courses) => courses
        .GroupBy(course => course.Stage)
        .Select(group => new StageReport(group.Key, group.Count(), group.Average(course => course.Minutes)))
        .OrderByDescending(item => item.Count)
        .ThenBy(item => item.Stage, StringComparer.Ordinal)
        .ToList();
}

public class ReportTests
{
    [Fact]
    public void SummarizesStages()
    {
        var report = Report.Create([new("a", "web", 30), new("b", "web", 60), new("c", "core", 45)]);
        Assert.Equal([new StageReport("web", 2, 45), new StageReport("core", 1, 45)], report);
    }

    [Fact]
    public void HandlesEmptyAndEqualCounts()
    {
        Assert.Empty(Report.Create([]));
        Assert.Equal(["a", "b"], Report.Create([new("x", "b", 1), new("y", "a", 1)]).Select(item => item.Stage));
    }

    [Fact]
    public void ReturnsSnapshot()
    {
        List<Course> source = [new("a", "web", 30)];
        var report = Report.Create(source);
        source.Add(new("b", "web", 90));
        Assert.Equal(1, Assert.Single(report).Count);
    }
}`, debug: '結果不正確時，把長查詢拆成數個變數，逐段呼叫 ToList 查看內容。\n\n出現 Sequence contains no elements，代表 First、Single、Max 或 Average 遇到空集合。', quiz: ['為什麼 Create 最後要呼叫 ToList？', ['保存當下結果，不受來源後續變化影響', 'OrderBy 必須轉換', '減少記憶體', '避免使用 record'], 0, '若回傳延遲查詢，每次讀取都可能得到不同內容。'] }
  },
  'delegates-events': {
    why: 'delegate 是「方法的型別」，讓方法可以存進變數、當作參數或回傳值。平常使用內建的 Func（有回傳值）、Action（沒有回傳值）與 Predicate 就足夠。Lambda 是撰寫這類方法的簡潔語法。\n\nLambda 可以使用外部變數，稱為捕捉；捕捉的是變數本身，不是當時的數值，因此之後的變化也看得到。加上 static 可以禁止捕捉，避免無意間配置物件。\n\nevent 建立在 delegate 之上，用於發布與訂閱：外部只能 += 訂閱或 -= 取消，只有擁有者能觸發。以 ?.Invoke 觸發可避免沒有訂閱者時出錯。\n\n發布者會保留訂閱者的參考；長時間存在的發布者若沒有取消訂閱，訂閱者就不會被回收。任何一個訂閱者拋出例外，後面的就不會執行。',
    code: c`Func<int, int, int> add = (a, b) => a + b;
Predicate<int> even = number => number % 2 == 0;
Action<string> print = Console.WriteLine;
print($"{add(2, 3)} {even(4)}");

Console.WriteLine(string.Join(",", Apply([1, 2, 3], number => number * number)));

int factor = 2;
Func<int, int> scale = number => number * factor;
factor = 10;
Console.WriteLine(scale(3));                      // 捕捉變數，使用目前的 10

Func<int> counter = CreateCounter();
Console.WriteLine($"{counter()} {counter()} {CreateCounter()()}");

Action steps = () => Console.Write("甲 ");
steps += () => Console.WriteLine("乙");           // 依序執行多個方法
steps();

var progress = new CourseProgress();
progress.Update(10);                              // 沒有訂閱者也不會出錯
using (new Logger(progress, "紀錄"))
{
    progress.Update(50);
}
progress.Update(80);                              // 已取消訂閱
progress.Changed += (sender, args) => throw new InvalidOperationException("訂閱者失敗");
try
{
    progress.Update(100);
}
catch (InvalidOperationException error)
{
    Console.WriteLine($"{error.Message}，進度 {progress.Percent}");
}

static List<TOut> Apply<TIn, TOut>(IEnumerable<TIn> items, Func<TIn, TOut> convert)
{
    var result = new List<TOut>();
    foreach (TIn item in items) result.Add(convert(item));
    return result;
}
static Func<int> CreateCounter()
{
    int count = 0;
    return () => ++count;
}

sealed class ProgressChangedEventArgs(int previous, int current) : EventArgs
{
    public int Previous { get; } = previous;
    public int Current { get; } = current;
}

sealed class CourseProgress
{
    public event EventHandler<ProgressChangedEventArgs>? Changed;
    public int Percent { get; private set; }

    public void Update(int percent)
    {
        var args = new ProgressChangedEventArgs(Percent, percent);
        Percent = percent;
        Changed?.Invoke(this, args);
    }
}

sealed class Logger : IDisposable
{
    private readonly CourseProgress progress;
    private readonly string name;

    public Logger(CourseProgress progress, string name)
    {
        (this.progress, this.name) = (progress, name);
        progress.Changed += OnChanged;
    }

    private void OnChanged(object? sender, ProgressChangedEventArgs args) =>
        Console.WriteLine($"{name}：{args.Previous} → {args.Current}");

    public void Dispose() => progress.Changed -= OnChanged;
}`,
    out: '5 True\n1,4,9\n30\n1 2 1\n甲 乙\n紀錄：10 → 50\n訂閱者失敗，進度 100',
    walk: ['Apply 接收轉換方式，因此同一個方法能做許多不同工作。', '每次呼叫 CreateCounter 都有自己的 count。', 'Logger 在 Dispose 取消訂閱，80 的更新就沒有紀錄。', '先更新狀態再觸發事件，訂閱者讀到的就是新內容。'],
    traps: [['以 lambda 訂閱後，再寫一個相同的 lambda 取消，結果無效', '兩個 lambda 是不同的物件。使用具名方法，或先保存在變數。'], ['async 方法訂閱 Action 後變成 async void，例外使程式結束', '定義 Func<Task> 並逐一 await，或在處理函式內捕捉例外。']],
    task: ['寫 static Func<int, bool> InRange(int min, int max)：回傳一個函式，檢查數字是否介於 min 與 max（含兩端）。', c`static Func<int, bool> InRange(int min, int max)
{
    return number => number >= min && number <= max;
}`, ['static Func<int, bool> InRange(int min, int max)', 'return number =>', 'number >= min && number <= max'], '回傳的 lambda 會記住 min 與 max。'],
    quiz: ['event 與公開的 delegate 欄位最重要的差別是什麼？', ['event 比較快', '外部不能直接觸發或清除所有訂閱', 'event 只能有一個訂閱者', 'event 一定是非同步'], 1, '外部只能使用 += 與 -=，控制權保留在擁有者。'],
    test: { cases: ['發布後，訂閱者收到內容。', '取消訂閱後不再收到，重複取消也不會出錯。', '一個訂閱者失敗時，其他人仍收到通知，錯誤也要回報。'], code: c`using Xunit;

public sealed class EventBus<T>
{
    private readonly List<Action<T>> handlers = [];

    public IDisposable Subscribe(Action<T> handler)
    {
        handlers.Add(handler);
        return new Subscription(() => handlers.Remove(handler));
    }

    public void Publish(T message)
    {
        var errors = new List<Exception>();
        foreach (var handler in handlers.ToArray())     // 複製後，處理期間可以安全取消訂閱
        {
            try { handler(message); }
            catch (Exception error) { errors.Add(error); }
        }
        if (errors.Count > 0) throw new AggregateException(errors);
    }

    private sealed class Subscription(Action remove) : IDisposable
    {
        private Action? remove = remove;
        public void Dispose() => Interlocked.Exchange(ref remove, null)?.Invoke();
    }
}

public class EventBusTests
{
    private readonly EventBus<int> bus = new();
    private readonly List<int> received = [];

    [Fact]
    public void DeliversMessage()
    {
        bus.Subscribe(received.Add);
        bus.Publish(5);
        Assert.Equal([5], received);
    }

    [Fact]
    public void StopsAfterDispose()
    {
        var first = bus.Subscribe(received.Add);
        bus.Subscribe(received.Add);
        first.Dispose();
        first.Dispose();
        bus.Publish(1);
        Assert.Equal([1], received);
    }

    [Fact]
    public void ContinuesAfterFailure()
    {
        bus.Subscribe(_ => throw new InvalidOperationException());
        bus.Subscribe(received.Add);
        Assert.Throws<AggregateException>(() => bus.Publish(7));
        Assert.Equal([7], received);
    }
}`, debug: '事件觸發兩次，通常是重複訂閱；在訂閱與取消的位置各加一行紀錄，數量應該相同。\n\n迴圈內建立的 lambda 都得到最後一個數值，表示捕捉了 for 的變數；在迴圈內另外宣告變數保存。', quiz: ['為什麼發布前先以 ToArray 複製訂閱清單？', ['排序訂閱者', '減少記憶體', '轉換成唯讀文字', '訂閱者可能在處理時取消，不能同時修改正在列舉的清單'], 3, '列舉 List 時修改它，會拋出 InvalidOperationException。'] }
  },
  'pattern-matching': {
    why: '模式比對同時檢查資料的形狀並取出需要的內容，可取代一連串的型別檢查、轉型與 null 判斷。\n\n- 型別模式：shape is Circle circle。\n- 屬性模式：order is { Status: "paid", Total: > 1000 }，遇到 null 會得到 false。\n- 位置模式：配合 record 或 tuple 拆解。\n- 清單模式：[var first, .., var last] 比對長度與元素。\n- 邏輯模式：and、or、not。\n\nis not null 是最清楚的 null 檢查，不受運算子多載影響。var 模式永遠成立，包含 null，使用時要留意。\n\n以 abstract record 搭配數個 sealed 子型別，能表示「只會是這幾種」的狀態。規則集中在一處、依資料種類變化時適合模式比對；行為屬於物件本身時，多型通常更合適。',
    code: c`Payment[] payments = [new Card("1234", 1500), new Transfer("012", 800), new Cash(300), new Card("9999", 50)];
foreach (var payment in payments)
{
    Console.WriteLine(Describe(payment));
}

static string Describe(Payment payment) => payment switch
{
    Card { Amount: > 1000 } card => $"大額刷卡，末四碼 {card.Last4}",
    Card(var last4, _) => $"刷卡 {last4}",
    Transfer { Bank: "012" or "013" } => "特約銀行轉帳",
    Transfer or Cash => $"一般付款 {payment.Amount}",
    _ => throw new NotSupportedException(payment.GetType().Name)
};

static string Command(string text) => text.Split(' ', StringSplitOptions.RemoveEmptyEntries) switch
{
    [] => "沒有輸入",
    ["add", var title] => $"新增 {title}",
    ["add", var title, .. var tags] => $"新增 {title}，標籤 {string.Join("+", tags)}",
    ["done", var id] when int.TryParse(id, out int number) => $"完成第 {number} 項",
    [var name, ..] => $"不認識 {name}"
};
foreach (string text in new[] { "", "add C#", "add Web api mvc", "done 3", "done x" })
{
    Console.WriteLine(Command(text));
}

object?[] values = [42, -1, "文字", "", null, new[] { 1, 2, 3 }, new DateOnly(2026, 1, 10)];
foreach (object? value in values)
{
    string kind = value switch
    {
        null => "空值",
        int and > 0 => "正整數",
        int => "其他整數",
        string { Length: 0 } => "空字串",
        string content => $"文字 {content.Length} 字",
        int[] and [1, .., var last] => $"以 1 開頭，最後是 {last}",
        DateOnly { Month: 1 or 2 or 12 } => "冬季",
        _ => "其他"
    };
    Console.Write(kind + "；");
}
Console.WriteLine();

User? user = new User("Amy", new Address("台北"));
Console.WriteLine($"{user is { Address.City: "台北" }} {user is { Address: null }}");
if (user is not { Address.City: var city })
{
    return;
}
Console.WriteLine(city);

abstract record Payment(decimal Amount);
sealed record Card(string Last4, decimal Amount) : Payment(Amount);
sealed record Transfer(string Bank, decimal Amount) : Payment(Amount);
sealed record Cash(decimal Amount) : Payment(Amount);
record Address(string City);
record User(string Name, Address? Address);`,
    out: '大額刷卡，末四碼 1234\n特約銀行轉帳\n一般付款 300\n刷卡 9999\n沒有輸入\n新增 C#\n新增 Web，標籤 api+mvc\n完成第 3 項\n不認識 done\n正整數；其他整數；文字 2 字；空字串；空值；以 1 開頭，最後是 3；冬季；\nTrue False\n台北',
    walk: ['大額刷卡的條件較嚴格，因此放在一般 Card 之前。', '清單模式同時檢查長度與內容，不會超出索引。', 'done x 不符合 when 條件，繼續往下比對到最後一個分支。', '屬性模式能處理 null：Address 不存在時只會得到 false。'],
    traps: [['寫成 value is not 1 or 2，結果幾乎永遠成立', 'not 只作用在 1。應寫成 value is not (1 or 2)。'], ['在多處重複相同的型別 switch', '新增型別時容易遺漏。集中到一個方法，或改用多型。']],
    task: ['寫 static bool IsWeekend(DateOnly date)，以 is 與 or 模式判斷 DayOfWeek 是否為星期六或星期日。', c`static bool IsWeekend(DateOnly date)
{
    return date.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday;
}`, ['date.DayOfWeek is', 'DayOfWeek.Saturday or DayOfWeek.Sunday'], 'or 左右都是模式，不必再重複 date.DayOfWeek。'],
    quiz: ['user 為 null 時，user is { Name: "Amy" } 的結果是什麼？', ['拋出 NullReferenceException', 'null', 'false', 'true'], 2, '屬性模式會先確認物件不是 null。'],
    test: { cases: ['每種訂單狀態都能取得正確說明。', '剛好達到免運門檻，以及 null 訂單。', '出現不支援的狀態時必須失敗，不能默默使用預設文字。'], code: c`using Xunit;

public abstract record OrderState;
public sealed record Pending : OrderState;
public sealed record Paid(decimal Amount) : OrderState;
public sealed record Shipped(string Number) : OrderState;
public sealed record Unknown : OrderState;

public static class OrderText
{
    public static string For(OrderState? state) => state switch
    {
        null => "沒有訂單",
        Pending => "等待付款",
        Paid { Amount: >= 1000 } => "已付款，免運",
        Paid => "已付款",
        Shipped { Number: { Length: > 0 } number } => $"已寄出 {number}",
        Shipped => "已寄出",
        _ => throw new NotSupportedException(state.GetType().Name)
    };
}

public class OrderTextTests
{
    [Fact]
    public void DescribesState()
    {
        Assert.Equal("等待付款", OrderText.For(new Pending()));
        Assert.Equal("已寄出 A1", OrderText.For(new Shipped("A1")));
    }

    [Fact]
    public void HandlesBoundaries()
    {
        Assert.Equal("已付款，免運", OrderText.For(new Paid(1000)));
        Assert.Equal("已付款", OrderText.For(new Paid(999.99m)));
        Assert.Equal("已寄出", OrderText.For(new Shipped("")));
        Assert.Equal("沒有訂單", OrderText.For(null));
    }

    [Fact]
    public void RejectsUnknownState()
    {
        Assert.Throws<NotSupportedException>(() => OrderText.For(new Unknown()));
    }
}`, debug: '進入錯誤分支時，由上往下檢查第一個會成立的條件；編譯器回報 CS8120 表示該分支已被前面涵蓋。\n\n警告 CS8509 會指出未處理的情況，應補上分支而不是關閉警告。', quiz: ['為什麼不讓未知狀態回傳「處理中」？', ['文字太短', '會隱藏新增狀態後忘記更新的錯誤', 'switch 不允許', 'null 才能如此'], 1, '明確失敗能讓問題在測試階段被發現。'] }
  },
  'nullable-references': {
    why: '啟用 nullable 之後，string 表示「不應該是 null」，string? 表示「可能沒有」。編譯器會追蹤流程，在可能對 null 取值時提出警告，把常見的 NullReferenceException 提早到編譯時發現。\n\n常用運算子：?. 遇到 null 就停止並得到 null；?? 提供替代值；??= 只在為 null 時指派；C# 14 起，?. 也能放在指派左側。\n\n! 只是告訴編譯器「我確定不是 null」，不會產生任何執行時檢查，應盡量避免，並在旁說明原因。\n\n這項功能只在編譯時有效。從 JSON、資料庫、未啟用的套件或外部呼叫傳入的資料仍可能是 null，邊界處要以 ArgumentNullException.ThrowIfNull 或驗證規則檢查。回傳集合時，沒有資料就回傳空集合，不要回傳 null。',
    code: c`using System.Diagnostics.CodeAnalysis;

string? nickname = null;
Console.WriteLine(nickname?.Length ?? 0);
nickname ??= "訪客";
Console.WriteLine(nickname.Length);                    // 編譯器知道此處已不是 null

var directory = new Directory();
Console.WriteLine(directory.Find(1)?.Address?.City ?? "沒有地址");
Console.WriteLine(directory.Find(2)?.Address?.City ?? "沒有地址");
Console.WriteLine(directory.Find(9)?.Name ?? "找不到使用者");

if (directory.TryFind(2, out User? user))
{
    Console.WriteLine(user.Name.ToUpperInvariant());   // NotNullWhen 讓編譯器知道成功時有內容
}

User? missing = directory.Find(9);
missing?.Address = new Address("台中");                // C# 14：為 null 時不執行指派
Console.WriteLine(missing is null);

Console.WriteLine($"[{Clean("  C#  ")}] [{Clean("   ")}] [{Clean(null)}]");
Console.WriteLine(directory.Tags(9).Count);

try
{
    _ = new User(null!);                               // 只騙過編譯器，執行時仍要檢查
}
catch (ArgumentNullException error)
{
    Console.WriteLine($"{error.ParamName} 不可為 null");
}

static string? Clean(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();

record Address(string City);

class User
{
    public User(string name)
    {
        ArgumentNullException.ThrowIfNull(name);
        Name = name;
    }
    public string Name { get; }
    public Address? Address { get; set; }              // 地址是選填
}

class Directory
{
    private readonly Dictionary<int, User> users = new()
    {
        [1] = new User("Amy") { Address = new Address("台北") },
        [2] = new User("Bob")
    };

    public User? Find(int id) => users.GetValueOrDefault(id);
    public bool TryFind(int id, [NotNullWhen(true)] out User? user) => users.TryGetValue(id, out user);
    public IReadOnlyList<string> Tags(int id) => users.ContainsKey(id) ? ["student"] : [];
}`,
    out: '0\n2\n台北\n沒有地址\n找不到使用者\nBOB\nTrue\n[C#] [] []\n0\nname 不可為 null',
    walk: ['?. 可以連續使用，任何一段為 null 就停止。', 'Find 回傳 User?，呼叫者因此必須處理找不到的情況。', 'NotNullWhen(true) 描述「回傳 true 時 out 不是 null」。', 'null! 沒有保護作用，因此公開建構子仍要檢查。'],
    traps: [['到處加上 ! 消除警告', '等於關閉檢查。先修正型別，或提早處理 null。'], ['為了消除警告，把所有屬性都改成可為 null', '必填資料使用 required 或建構子，只有真的選填才加 ?。']],
    task: ['寫 static string DisplayName(string? nickname, string account)：nickname 去除空白後有內容就回傳它，否則回傳 account。', c`static string DisplayName(string? nickname, string account)
{
    return string.IsNullOrWhiteSpace(nickname) ? account : nickname.Trim();
}`, ['string.IsNullOrWhiteSpace(nickname)', '? account : nickname.Trim()'], 'IsNullOrWhiteSpace 同時處理 null、空字串與空白。'],
    quiz: ['運算子 ! 在執行時會做什麼？', ['檢查並拋出例外', '改成預設值', '記錄警告', '什麼都不做'], 3, '它只影響編譯器分析，內容仍可能是 null。'],
    test: { cases: ['有完整資料時顯示名稱與城市。', '缺少選填資料時使用替代文字。', '外部傳入 null 時立即拋出例外，並指出參數。'], code: c`using Xunit;

public record Address(string? City);
public record User(string Name, Address? Address = null);

public static class Label
{
    public static string For(User user)
    {
        ArgumentNullException.ThrowIfNull(user);
        return $"{user.Name}（{user.Address?.City ?? "未提供"}）";
    }
}

public class LabelTests
{
    [Fact]
    public void ShowsCity()
    {
        Assert.Equal("Amy（台北）", Label.For(new User("Amy", new Address("台北"))));
    }

    [Fact]
    public void HandlesMissingOptionalData()
    {
        Assert.Equal("Bob（未提供）", Label.For(new User("Bob")));
        Assert.Equal("Bob（未提供）", Label.For(new User("Bob", new Address(null))));
    }

    [Fact]
    public void RejectsNullUser()
    {
        var error = Assert.Throws<ArgumentNullException>(() => Label.For(null!));
        Assert.Equal("user", error.ParamName);
    }
}`, debug: 'NullReferenceException 的堆疊會指出行號；若該行有多個點號，拆成數行就能知道哪一段為 null。\n\n舊專案警告太多時，可先以 #nullable enable 逐檔啟用。', quiz: ['已啟用 nullable，為什麼公開方法仍要檢查 null？', ['其他程式可能忽略警告或未啟用此功能', '編譯器不支援方法', '執行速度更快', '避免使用 ?'], 0, 'nullable 是編譯時的提醒，不是執行時保證。'] }
  },
  'files-streams': {
    why: 'File.ReadAllText 簡單，但會把整個檔案放進記憶體，適合小檔案。大檔案以 File.ReadLinesAsync 逐行處理，或用 Stream 每次讀取一小段，記憶體用量就與檔案大小無關。\n\nStream 是連續的 bytes，檔案、網路與壓縮都使用相同介面，並能層層包裝，例如 FileStream 外面加上 GZipStream。StreamReader 與 StreamWriter 負責文字與 bytes 之間的編碼，應明確使用 UTF-8。\n\n路徑以 Path.Combine 組合，不要自行加上斜線。使用者提供的檔名可能含有 ../，組合後要以 GetFullPath 確認仍在允許的資料夾。\n\n直接覆寫檔案時若中途失敗，內容就會損壞；先寫到同資料夾的暫存檔，再以 File.Move 取代。先 File.Exists 再開啟仍可能失敗，因為期間檔案可能被刪除，仍需處理例外。',
    code: c`using System.IO.Compression;
using System.Text;

string root = Directory.CreateTempSubdirectory("notes-").FullName;
try
{
    string path = Path.Combine(root, "scores.csv");
    await File.WriteAllLinesAsync(path, ["name,score", "小明,80", "小華,95", "", "錯誤,abc"], Encoding.UTF8);

    int total = 0, line = 0;
    await foreach (string text in File.ReadLinesAsync(path))
    {
        line++;
        if (line == 1 || text == "") continue;
        string[] parts = text.Split(',');
        if (parts is [_, var value] && int.TryParse(value, out int score)) total += score;
        else Console.WriteLine($"第 {line} 行格式錯誤");
    }
    Console.WriteLine($"總分 {total}");

    // 先寫暫存檔，完成後才取代
    string temporary = path + ".tmp";
    await using (var writer = new StreamWriter(temporary, append: false, Encoding.UTF8))
    {
        await writer.WriteLineAsync("name,score");
        await writer.WriteLineAsync("小明,85");
    }
    File.Move(temporary, path, overwrite: true);
    Console.WriteLine((await File.ReadAllLinesAsync(path))[1]);

    string source = Path.Combine(root, "big.txt");
    await File.WriteAllTextAsync(source, new string('a', 100_000));
    string zipped = source + ".gz";
    await using (var input = File.OpenRead(source))
    await using (var output = File.Create(zipped))
    await using (var gzip = new GZipStream(output, CompressionLevel.Optimal))
    {
        await input.CopyToAsync(gzip);                  // 每次只複製一小段
    }
    Console.WriteLine($"{new FileInfo(source).Length} → 小於 1000：{new FileInfo(zipped).Length < 1000}");

    byte[] buffer = new byte[4];
    await using (var stream = File.OpenRead(source))
    {
        stream.Seek(-2, SeekOrigin.End);
        Console.WriteLine($"只讀到 {await stream.ReadAsync(buffer)} bytes");
    }

    foreach (string name in new[] { "a.txt", "../secret.txt" })
    {
        Console.WriteLine($"{name}：{SafePath(root, name) is not null}");
    }
    try
    {
        using var missing = File.OpenRead(Path.Combine(root, "none.txt"));
    }
    catch (FileNotFoundException error)
    {
        Console.WriteLine($"找不到 {Path.GetFileName(error.FileName)}");
    }
    Console.WriteLine(string.Join(" ", Directory.EnumerateFiles(root).Select(Path.GetFileName).Order()));
}
finally
{
    Directory.Delete(root, recursive: true);
}

static string? SafePath(string root, string name)
{
    string full = Path.GetFullPath(Path.Combine(root, name));
    return full.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.Ordinal) ? full : null;
}`,
    out: '第 5 行格式錯誤\n總分 175\n小明,85\n100000 → 小於 1000：True\n只讀到 2 bytes\na.txt：True\n../secret.txt：False\n找不到 none.txt\nbig.txt big.txt.gz scores.csv',
    walk: ['ReadLinesAsync 逐行讀取，再大的檔案也不會耗盡記憶體。', 'GZipStream 必須先釋放才會寫完結尾，因此放在獨立區塊。', 'ReadAsync 可能讀到比要求更少的資料，一定要使用回傳的數量。', '../secret.txt 會離開允許的資料夾，因此被拒絕。'],
    traps: [['寫入後立刻讀取，內容不完整', 'StreamWriter 有緩衝。先釋放，或呼叫 FlushAsync。'], ['CSV 直接以逗號切割，名稱含有逗號時錯位', '正式資料使用 CsvHelper 等套件處理引號與換行。']],
    task: ['寫 static async Task CopyAsync(string source, string target)：以 await using 開啟來源讀取與目標寫入的串流，再以 CopyToAsync 複製。', c`static async Task CopyAsync(string source, string target)
{
    await using var input = File.OpenRead(source);
    await using var output = File.Create(target);
    await input.CopyToAsync(output);
}`, ['await using var input = File.OpenRead(source)', 'await using var output = File.Create(target)', 'await input.CopyToAsync(output)'], '兩個串流都要以 await using 釋放。'],
    quiz: ['處理 5 GB 的記錄檔，應使用哪一種方式？', ['File.ReadAllText', 'File.ReadLinesAsync', 'File.ReadAllBytes', '先全部放入 List'], 1, '逐行處理時，記憶體用量不會隨檔案大小增加。'],
    test: { cases: ['保存後可讀回相同內容，包含中文。', '覆寫時完整取代舊內容，且沒有留下暫存檔。', '寫入中途失敗時，原本的檔案不變。'], code: c`using Xunit;

public static class AtomicFile
{
    public static async Task WriteAsync(string path, Func<StreamWriter, Task> write)
    {
        string temporary = $"{path}.{Guid.NewGuid():N}.tmp";
        try
        {
            await using (var writer = new StreamWriter(temporary)) await write(writer);
            File.Move(temporary, path, overwrite: true);
        }
        finally
        {
            File.Delete(temporary);       // 檔案不存在時不會出錯
        }
    }
}

public sealed class AtomicFileTests : IDisposable
{
    private readonly string folder = Directory.CreateTempSubdirectory().FullName;
    private string FilePath => Path.Combine(folder, "a.txt");
    public void Dispose() => Directory.Delete(folder, recursive: true);

    [Fact]
    public async Task WritesText()
    {
        await AtomicFile.WriteAsync(FilePath, writer => writer.WriteAsync("課程 ✓"));
        Assert.Equal("課程 ✓", await File.ReadAllTextAsync(FilePath));
    }

    [Fact]
    public async Task ReplacesOldContent()
    {
        await File.WriteAllTextAsync(FilePath, "很長的舊內容");
        await AtomicFile.WriteAsync(FilePath, writer => writer.WriteAsync("新"));
        Assert.Equal("新", await File.ReadAllTextAsync(FilePath));
        Assert.Single(Directory.GetFiles(folder));
    }

    [Fact]
    public async Task KeepsOldFileAfterFailure()
    {
        await File.WriteAllTextAsync(FilePath, "舊");
        await Assert.ThrowsAsync<IOException>(() => AtomicFile.WriteAsync(FilePath, async writer =>
        {
            await writer.WriteAsync("一半");
            throw new IOException("磁碟已滿");
        }));
        Assert.Equal("舊", await File.ReadAllTextAsync(FilePath));
        Assert.Single(Directory.GetFiles(folder));
    }
}`, debug: '檔案被其他程序使用時，檢查是否有串流未釋放，再確認 FileShare 設定。\n\n中文變成亂碼，先確認來源編碼；舊的繁體中文檔可能是 Big5，需要安裝 System.Text.Encoding.CodePages 並註冊。', quiz: ['為什麼每個測試使用獨立的暫存資料夾？', ['檔案會自動加密', '暫存檔較小', '避免測試互相影響，結束後也容易清除', 'xUnit 規定'], 2, '測試可能同時執行，共用檔案會造成偶發失敗。'] }
  },
  'date-time': {
    why: '先分清楚要表示什麼：\n\n- 已發生的瞬間，例如付款時間：DateTimeOffset，並以 UTC 保存。\n- 只有日期，例如生日：DateOnly。\n- 只有時間，例如每日上課時間：TimeOnly。\n- 一段長度：TimeSpan。\n\nDateTime 的 Kind 容易遺失，跨電腦時可能被當成不同時區，新程式優先使用 DateTimeOffset。\n\n顯示時才轉成使用者的時區，使用 IANA 名稱，例如 Asia/Taipei。offset（+08:00）不等於時區，因為日光節約時間會改變 offset。未來的約定，例如「每週一上午九點」，應保存當地時間與時區名稱，執行前再換算。\n\n程式不要直接呼叫 DateTimeOffset.UtcNow，而是接收 TimeProvider，測試就能控制時間。傳輸與保存使用 ISO 8601，也就是格式 "O"。',
    code: c`using System.Globalization;

var paid = new DateTimeOffset(2026, 1, 10, 16, 30, 0, TimeSpan.Zero);
TimeZoneInfo taipei = TimeZoneInfo.FindSystemTimeZoneById("Asia/Taipei");
TimeZoneInfo newYork = TimeZoneInfo.FindSystemTimeZoneById("America/New_York");
Console.WriteLine(paid.ToString("O", CultureInfo.InvariantCulture));
Console.WriteLine($"{TimeZoneInfo.ConvertTime(paid, taipei):yyyy-MM-dd HH:mm zzz}");
Console.WriteLine(paid == TimeZoneInfo.ConvertTime(paid, taipei));     // 同一個瞬間

// 日光節約時間：同樣加 24 小時，當地時間卻不是同一時刻
var before = new DateTime(2026, 3, 7, 9, 0, 0);
var start = new DateTimeOffset(before, newYork.GetUtcOffset(before));
Console.WriteLine($"{TimeZoneInfo.ConvertTime(start.AddHours(24), newYork):MM-dd HH:mm}");
var skipped = new DateTime(2026, 3, 8, 2, 30, 0);
Console.WriteLine($"不存在的時間：{newYork.IsInvalidTime(skipped)}");

var birthday = new DateOnly(2008, 2, 29);
Console.WriteLine($"{Age(birthday, new DateOnly(2026, 2, 28))} {Age(birthday, new DateOnly(2026, 3, 1))}");
Console.WriteLine($"{new DateOnly(2026, 1, 31).AddMonths(1):yyyy-MM-dd} {birthday.DayOfWeek}");
Console.WriteLine($"{new DateOnly(2026, 12, 31).DayNumber - new DateOnly(2026, 1, 1).DayNumber} 天");
Console.WriteLine($"{new TimeOnly(23, 30).AddHours(1):HH:mm} {TimeSpan.FromMinutes(135):h\\:mm}");

bool valid = DateOnly.TryParseExact("2026-02-30", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);
Console.WriteLine($"2 月 30 日有效：{valid}");
var culture = new CultureInfo("zh-TW");
culture.DateTimeFormat.Calendar = new TaiwanCalendar();
Console.WriteLine(new DateTime(2026, 9, 1).ToString("民國 y 年 M 月 d 日", culture));

var coupon = new Coupon(paid.AddDays(1));
Console.WriteLine($"{coupon.IsExpired(new FixedTime(paid))} {coupon.IsExpired(new FixedTime(paid.AddDays(1)))}");

static int Age(DateOnly birthday, DateOnly today)
{
    int age = today.Year - birthday.Year;
    return birthday.AddYears(age) > today ? age - 1 : age;
}

sealed record Coupon(DateTimeOffset ExpiresAt)
{
    public bool IsExpired(TimeProvider time) => time.GetUtcNow() >= ExpiresAt;
}
sealed class FixedTime(DateTimeOffset now) : TimeProvider
{
    public override DateTimeOffset GetUtcNow() => now;
}`,
    out: '2026-01-10T16:30:00.0000000+00:00\n2026-01-11 00:30 +08:00\nTrue\n03-08 10:00\n不存在的時間：True\n18 18\n2026-02-28 Friday\n364 天\n00:30 2:15\n2 月 30 日有效：False\n民國 115 年 9 月 1 日\nFalse True',
    walk: ['UTC 的 1 月 10 日，在台北已經是 1 月 11 日，因此「今天」必須指定時區。', '紐約在 3 月 8 日調快一小時，加 24 小時後變成 10:00。', '2 月 29 日出生者在平年何時滿歲屬於業務規則；AddYears 會使用 2 月 28 日。', '正式環境傳入 TimeProvider.System，測試則傳入固定時間。'],
    traps: [['以伺服器的 DateTime.Now 判斷當天，部署後日期錯誤', '取得 UTC 後，轉換成指定時區再取日期。'], ['解析 03/04/2026 時，不同電腦得到不同日期', '以 TryParseExact 指定格式與 InvariantCulture。']],
    task: ['寫 static DateOnly TodayIn(TimeProvider time, string zoneId)：把目前 UTC 時間轉換到指定時區，回傳當地日期。', c`static DateOnly TodayIn(TimeProvider time, string zoneId)
{
    TimeZoneInfo zone = TimeZoneInfo.FindSystemTimeZoneById(zoneId);
    DateTimeOffset local = TimeZoneInfo.ConvertTime(time.GetUtcNow(), zone);
    return DateOnly.FromDateTime(local.DateTime);
}`, ['TimeZoneInfo.FindSystemTimeZoneById(zoneId)', 'time.GetUtcNow()', 'TimeZoneInfo.ConvertTime(', 'DateOnly.FromDateTime('], '先換算時區，再取出日期。'],
    quiz: ['使用者的生日應以哪個型別保存？', ['DateOnly', 'DateTimeOffset', 'TimeSpan', 'long'], 0, '生日沒有時間與時區，轉換時區可能讓日期差一天。'],
    test: { cases: ['跨午夜時，依指定時區得到正確日期。', '剛好到期的瞬間視為過期。', '不存在的時區名稱必須拋出例外。'], code: c`using Microsoft.Extensions.Time.Testing;
using Xunit;

public sealed class Deadline(TimeProvider time)
{
    public DateOnly Today(string zone) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTime(time.GetUtcNow(), TimeZoneInfo.FindSystemTimeZoneById(zone)).DateTime);

    public bool IsPast(DateTimeOffset deadline) => time.GetUtcNow() >= deadline;
}

public class DeadlineTests
{
    private readonly FakeTimeProvider time = new(new DateTimeOffset(2026, 1, 10, 15, 59, 0, TimeSpan.Zero));

    [Fact]
    public void UsesLocalDate()
    {
        var deadline = new Deadline(time);
        Assert.Equal(new DateOnly(2026, 1, 10), deadline.Today("Asia/Taipei"));
        time.Advance(TimeSpan.FromMinutes(1));
        Assert.Equal(new DateOnly(2026, 1, 11), deadline.Today("Asia/Taipei"));
        Assert.Equal(new DateOnly(2026, 1, 10), deadline.Today("America/New_York"));
    }

    [Fact]
    public void ExpiresAtExactMoment()
    {
        var limit = new DateTimeOffset(2026, 1, 11, 0, 0, 0, TimeSpan.FromHours(8));
        Assert.False(new Deadline(time).IsPast(limit));
        time.Advance(TimeSpan.FromMinutes(1));
        Assert.True(new Deadline(time).IsPast(limit));
    }

    [Fact]
    public void RejectsUnknownZone()
    {
        Assert.Throws<TimeZoneNotFoundException>(() => new Deadline(time).Today("Asia/Nowhere"));
    }
}`, debug: '時間差 8 小時，通常是把 UTC 當成當地時間，或轉換了兩次。以格式 "O" 印出每一步，確認 offset。\n\n容器中找不到時區，檢查映像檔是否包含 tzdata；精簡版 Alpine 需要另外安裝。', quiz: ['為什麼測試使用 FakeTimeProvider？', ['時區只能模擬', '正式程式也需要', '可以精確控制時間，不必真的等待', '避免使用 DateOnly'], 2, '依賴真實時間的測試，在午夜或較慢的電腦上可能失敗。'] }
  },
  'attributes-reflection': {
    why: 'Attribute 是附加在類別、方法或屬性上的說明，本身不會執行任何動作；必須有框架或程式讀取它才有效果，例如 [Fact] 由 xUnit 尋找、[Required] 由驗證工具檢查。\n\nReflection 在執行時查詢型別、屬性與方法，也能建立物件或呼叫方法，適合撰寫驗證、序列化與外掛等通用工具。\n\n代價是較慢、編譯時無法檢查名稱，而且 trimming 與 Native AOT 可能移除看似沒有使用的成員。啟動時讀取一次並快取結果；已知的型別改用泛型或介面；大量使用時考慮 source generator。\n\n不要把使用者輸入直接當成類別或方法名稱，否則可能執行非預期的程式。只允許事先登記的清單。',
    code: c`#:property PublishAot=false
using System.Collections.Concurrent;
using System.Reflection;

Type type = typeof(Course);
Console.WriteLine($"{type.Name}：{string.Join(", ", type.GetProperties().Select(item => $"{item.Name} {item.PropertyType.Name}"))}");

foreach (var course in new[] { new Course { Title = "C#", Minutes = 45 }, new Course { Title = " ", Minutes = 900 } })
{
    IReadOnlyList<string> errors = Validator.Validate(course);
    Console.WriteLine(errors.Count == 0 ? "通過" : string.Join("；", errors));
}

var commands = CommandTable.Create(typeof(Commands));
Console.WriteLine(string.Join(" ", commands.Keys.Order()));
Console.WriteLine(commands["hello"]("小明"));
Console.WriteLine(commands.ContainsKey("DeleteAll"));       // 沒有標示的方法不會開放

object list = Activator.CreateInstance(typeof(List<>).MakeGenericType(typeof(int)))!;
Console.WriteLine($"{list.GetType().GenericTypeArguments[0].Name} {type.GetProperty("Missing") is null}");
try
{
    typeof(Commands).GetMethod(nameof(Commands.Fail))!.Invoke(null, ["x"]);
}
catch (TargetInvocationException error)
{
    Console.WriteLine(error.InnerException!.Message);       // 原本的例外包在裡面
}

[AttributeUsage(AttributeTargets.Property)]
sealed class LengthRangeAttribute(int min, int max) : Attribute
{
    public int Min { get; } = min;
    public int Max { get; } = max;
}
[AttributeUsage(AttributeTargets.Method)]
sealed class CommandAttribute(string name) : Attribute
{
    public string Name { get; } = name;
}

class Course
{
    [LengthRange(1, 50)] public required string Title { get; init; }
    public int Minutes { get; init; }
}

static class Validator
{
    private static readonly ConcurrentDictionary<Type, (PropertyInfo Property, LengthRangeAttribute Rule)[]> Rules = new();

    public static IReadOnlyList<string> Validate(object item)
    {
        var rules = Rules.GetOrAdd(item.GetType(), type => type.GetProperties()
            .Select(property => (property, rule: property.GetCustomAttribute<LengthRangeAttribute>()))
            .Where(pair => pair.rule is not null)
            .Select(pair => (pair.property, pair.rule!)).ToArray());          // 每個型別只查詢一次
        return rules
            .Where(pair => (pair.Property.GetValue(item) as string)?.Trim().Length is not int length || length < pair.Rule.Min || length > pair.Rule.Max)
            .Select(pair => $"{pair.Property.Name} 長度需為 {pair.Rule.Min} 到 {pair.Rule.Max}").ToList();
    }
}

static class CommandTable
{
    public static Dictionary<string, Func<string, string>> Create(Type type) => type.GetMethods(BindingFlags.Public | BindingFlags.Static)
        .Select(method => (method, command: method.GetCustomAttribute<CommandAttribute>()))
        .Where(pair => pair.command is not null)
        .ToDictionary(pair => pair.command!.Name, pair => pair.method.CreateDelegate<Func<string, string>>());
}

static class Commands
{
    [Command("hello")] public static string Hello(string name) => $"你好，{name}";
    [Command("upper")] public static string Upper(string text) => text.ToUpperInvariant();
    public static string DeleteAll(string text) => "危險操作";
    public static string Fail(string text) => throw new InvalidOperationException("執行失敗");
}`,
    out: 'Course：Title String, Minutes Int32\n通過\nTitle 長度需為 1 到 50\nhello upper\n你好，小明\nFalse\nInt32 True\n執行失敗',
    walk: ['單檔程式預設使用 Native AOT 設定，大量使用反射時以 PublishAot=false 關閉。', 'Validator 不認識 Course，只依 attribute 工作，因此適用任何類別。', '只有標示 [Command] 的方法會被公開，不會意外開放其他方法。', 'CreateDelegate 之後的呼叫速度接近一般方法，也不會包裝例外。'],
    traps: [['加上自訂 attribute 後沒有任何效果', '必須另外撰寫讀取並執行規則的程式。'], ['以 GetMethod("DoWork") 呼叫，方法改名後執行時才失敗', '使用 nameof，並檢查結果是否為 null。']],
    task: ['寫 static string[] StringProperties(Type type)：取得型別所有公開屬性，篩選型別為 string 的，依名稱排序並回傳名稱陣列。', c`static string[] StringProperties(Type type)
{
    return type.GetProperties()
        .Where(property => property.PropertyType == typeof(string))
        .Select(property => property.Name)
        .Order(StringComparer.Ordinal)
        .ToArray();
}`, ['type.GetProperties()', 'property.PropertyType == typeof(string)', 'property.Name', '.ToArray()'], 'PropertyType 可直接與 typeof(string) 比較。'],
    quiz: ['只在屬性加上自訂的 [LengthRange]，但沒有其他程式，會發生什麼事？', ['自動驗證', '編譯失敗', '拋出例外', '沒有任何檢查'], 3, 'Attribute 只是資料，需要有程式讀取。'],
    test: { cases: ['找出所有標示的指令並正確執行。', '沒有標示的方法與空類別不能出現。', '兩個方法使用相同名稱時，啟動時就要失敗。'], code: c`using System.Reflection;
using Xunit;

[AttributeUsage(AttributeTargets.Method)]
public sealed class CommandAttribute(string name) : Attribute { public string Name { get; } = name; }

public static class Commands
{
    public static Dictionary<string, Func<string, string>> Find(Type type) => type
        .GetMethods(BindingFlags.Public | BindingFlags.Static)
        .Where(method => method.IsDefined(typeof(CommandAttribute)))
        .ToDictionary(method => method.GetCustomAttribute<CommandAttribute>()!.Name, method => method.CreateDelegate<Func<string, string>>());
}

public class CommandsTests
{
    private static class Valid
    {
        [Command("up")] public static string Upper(string text) => text.ToUpperInvariant();
        public static string Hidden(string text) => text;
    }
    private static class Empty { }
    private static class Duplicate
    {
        [Command("x")] public static string First(string text) => text;
        [Command("x")] public static string Second(string text) => text;
    }

    [Fact]
    public void RunsCommand()
    {
        Assert.Equal("ABC", Commands.Find(typeof(Valid))["up"]("abc"));
    }

    [Fact]
    public void IgnoresUnmarkedMethods()
    {
        Assert.Equal(["up"], Commands.Find(typeof(Valid)).Keys);
        Assert.Empty(Commands.Find(typeof(Empty)));
    }

    [Fact]
    public void RejectsDuplicateNames()
    {
        Assert.Throws<ArgumentException>(() => Commands.Find(typeof(Duplicate)));
    }
}`, debug: '找不到成員時，先確認 BindingFlags：非公開成員需要 NonPublic，並同時指定 Instance 或 Static。\n\n只有發布後才失敗，查看 trimming 警告（IL 開頭），並以 DynamicallyAccessedMembers 標示或改用 source generator。', quiz: ['為什麼把反射結果放進 ConcurrentDictionary？', ['反射只能執行一次', '避免每次重複查詢，且多個執行緒可安全使用', '讓 attribute 可以修改', '加密型別名稱'], 1, '型別資訊在執行期間不會改變，適合快取。'] }
  },
  'json-serialization': {
    why: 'System.Text.Json 負責物件與 JSON 之間的轉換。外部格式應以專用的 DTO 表示，不要直接序列化資料庫實體，否則容易洩漏欄位，或因內部改名而破壞 API。\n\n預設屬性名稱保持原樣且區分大小寫；JsonSerializerDefaults.Web 使用 camelCase、讀取時不分大小寫，適合 Web API。JsonSerializerOptions 會保存型別資訊，應建立一次並重複使用。\n\n反序列化成功不等於資料正確：必填欄位使用 required，數值範圍仍要另外驗證。預設會忽略不認識的欄位，可設定 UnmappedMemberHandling 拒絕。\n\n格式改變時，只新增選填欄位通常相容；移除或改變意義則需要新版本。JsonSerializerContext 由 source generator 在編譯時產生程式，啟動更快，也支援 Native AOT。不要讓外部資料指定要建立的 .NET 型別。',
    code: c`using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Unicode;

var course = new CourseDto { Id = 1, Title = "C# 入門", Level = Level.Advanced, Published = new DateOnly(2026, 1, 10) };
string json = JsonSerializer.Serialize(course, Api.Json.CourseDto);
Console.WriteLine(json);

CourseDto? copy = JsonSerializer.Deserialize(json, Api.Json.CourseDto);
Console.WriteLine(copy == course);

string[] inputs =
[
    """{"id":2,"title":"LINQ","level":"beginner","published":"2026-02-01"}""",
    """{"id":3}""",
    """{"id":"x","title":"A","level":"beginner","published":"2026-02-01"}""",
    """{"id":4,"title":"A","level":"beginner","published":"2026-02-01","isAdmin":true}""",
    """{"id":5,}""",
    "null"
];
foreach (string input in inputs)
{
    try
    {
        var item = JsonSerializer.Deserialize(input, Api.Json.CourseDto);
        Console.WriteLine(item is null ? "內容是 null" : $"讀取 {item.Title}，標籤 {item.Tags.Count} 個");
    }
    catch (JsonException error)
    {
        Console.WriteLine($"拒絕：{(error.Message.Contains("required") ? "缺少必填欄位" : error.Message.Contains("could not be mapped") ? "未知欄位" : $"位置 {error.Path}")}");
    }
}

using JsonDocument document = JsonDocument.Parse("""{"version":2,"data":{"items":[10,20]}}""");
JsonElement root = document.RootElement;
Console.WriteLine($"{root.GetProperty("data").GetProperty("items")[1].GetInt32()} {root.TryGetProperty("error", out _)}");

Shape[] shapes = [new Circle(2), new Square(3)];
string text = JsonSerializer.Serialize(shapes, Api.Json.ShapeArray);
Console.WriteLine(text);
Console.WriteLine(JsonSerializer.Deserialize(text, Api.Json.ShapeArray)![1]);

static class Api
{
    public static readonly ApiJson Json = new(new JsonSerializerOptions(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = JavaScriptEncoder.Create(UnicodeRanges.All),        // 中文不轉成 \uXXXX
        Converters = { new JsonStringEnumConverter<Level>(JsonNamingPolicy.CamelCase) }
    });
}

[JsonSerializable(typeof(CourseDto))]
[JsonSerializable(typeof(Shape[]))]
partial class ApiJson : JsonSerializerContext;

enum Level { Beginner, Advanced }

record CourseDto
{
    public int Id { get; init; }
    public required string Title { get; init; }
    public Level Level { get; init; }
    public DateOnly Published { get; init; }
    public string? Note { get; init; }
    [JsonIgnore] public IReadOnlyList<string> Tags => [];
}

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(Circle), "circle")]
[JsonDerivedType(typeof(Square), "square")]
abstract record Shape;
record Circle(double Radius) : Shape;
record Square(double Size) : Shape;`,
    out: '{"id":1,"title":"C# 入門","level":"advanced","published":"2026-01-10"}\nTrue\n讀取 LINQ，標籤 0 個\n拒絕：缺少必填欄位\n拒絕：位置 $.id\n拒絕：未知欄位\n拒絕：位置 $\n內容是 null\n20 False\n[{"type":"circle","radius":2},{"type":"square","size":3}]\nSquare { Size = 3 }',
    walk: ['Note 為 null 時沒有輸出，日期與 enum 使用容易閱讀的文字。', 'required 讓缺少標題的資料立即失敗，而不是得到空字串。', '拒絕未知欄位能發現拼字錯誤；公開 API 若要保留相容彈性，可以選擇忽略。', '多型以事先登記的 type 名稱判斷，外部不能指定任意型別。'],
    traps: [['每次呼叫都建立新的 JsonSerializerOptions，速度很慢', '保存成 static readonly 並重複使用。'], ['int 欄位沒有傳送時得到 0，誤以為使用者輸入 0', '加上 required，或使用 int? 區分沒有提供。']],
    task: ['寫 static T Parse<T>(string json, JsonTypeInfo<T> info) where T : class：反序列化 JSON，結果為 null 時拋出 JsonException，否則回傳。', c`using System.Text.Json;
using System.Text.Json.Serialization.Metadata;

static T Parse<T>(string json, JsonTypeInfo<T> info) where T : class
{
    return JsonSerializer.Deserialize(json, info)
        ?? throw new JsonException("內容不可為 null");
}`, ['where T : class', 'JsonSerializer.Deserialize(json, info)', '?? throw new JsonException('], 'JSON 的內容可以是合法的 null，因此要另外檢查。'],
    quiz: ['為什麼不直接把 EF Core 實體序列化成 API 回應？', ['EF Core 不支援 JSON', '速度一定較慢', '可能洩漏內部欄位，且改動資料表會破壞 API', '無法使用中文'], 2, 'DTO 讓對外契約與內部資料結構各自演進。'],
    test: { cases: ['序列化後再讀回，內容相同。', '舊版資料缺少新的選填欄位時，仍可讀取。', '型別錯誤與缺少必填欄位都要失敗。'], code: c`using System.Text.Json;
using Xunit;

public record Settings
{
    public required string Theme { get; init; }
    public int PageSize { get; init; } = 20;      // 第 2 版新增，舊資料沒有
}

public static class SettingsJson
{
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web);
    public static string Write(Settings settings) => JsonSerializer.Serialize(settings, Options);
    public static Settings Read(string json) => JsonSerializer.Deserialize<Settings>(json, Options) ?? throw new JsonException("內容是 null");
}

public class SettingsJsonTests
{
    [Fact]
    public void RoundTrips()
    {
        var settings = new Settings { Theme = "深色", PageSize = 50 };
        Assert.Equal(settings, SettingsJson.Read(SettingsJson.Write(settings)));
    }

    [Fact]
    public void ReadsOlderVersion()
    {
        Assert.Equal(20, SettingsJson.Read("""{"theme":"dark"}""").PageSize);
        Assert.Equal("dark", SettingsJson.Read("""{"theme":"dark","unknown":1}""").Theme);
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("null")]
    [InlineData("{\"theme\":1}")]
    [InlineData("{\"theme\":")]
    public void RejectsInvalidData(string json)
    {
        Assert.Throws<JsonException>(() => SettingsJson.Read(json));
    }
}`, debug: 'JsonException 的 Path、LineNumber 與 BytePositionInLine 會指出錯誤位置。先確認收到的真的是 JSON，錯誤頁面常是以 < 開頭的 HTML。\n\n屬性都是預設值，通常是大小寫或命名規則不同，檢查使用的 options。', quiz: ['新增哪一種變更通常能與舊用戶端相容？', ['新增選填欄位', '把數字改成文字', '移除欄位', '改變欄位意義'], 0, '舊用戶端可以忽略新欄位，新程式也能處理缺少的情況。'] }
  }
};
