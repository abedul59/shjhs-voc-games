import { code as c } from '../code.js';

export default {
  'dotnet-toolchain': {
    why: 'C# 是程式語言，.NET 則包含執行環境、標準函式庫與開發工具。C# 編譯成中介語言（IL），執行時再由 CLR 轉為該電腦的機器碼，因此同一份程式可以在 Windows、macOS 與 Linux 執行。\n\n安裝 SDK 就能開發，只執行程式的主機安裝 Runtime 即可。偶數版（例如 .NET 10）是長期支援版，適合正式專案。先以 dotnet --info 確認版本；專案可用 global.json 固定 SDK 版本，避免每個人環境不同。\n\n單檔程式最適合練習：存成 Program.cs，執行 dotnet run Program.cs。本專區除非另外標示檔名，範例都是這樣執行。檔案開頭的 #:package 可加入套件，#:property 則調整設定。需要多個檔案時，以 dotnet new console 建立專案；常用指令是 dotnet build、dotnet test、dotnet format 與 dotnet publish。',
    code: c`#:property Version=1.2.0
using System.Reflection;
using System.Runtime.InteropServices;

Console.WriteLine($"主要版本：{Environment.Version.Major}");
Console.WriteLine($"支援的作業系統：{RuntimeInformation.IsOSPlatform(OSPlatform.Windows) || OperatingSystem.IsLinux() || OperatingSystem.IsMacOS()}");

string? version = Assembly.GetExecutingAssembly()
    .GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0];
Console.WriteLine($"程式版本：{version}");

// 執行 dotnet run Program.cs -- 小明 時，args 會收到「小明」
string name = args.Length > 0 ? args[0] : "同學";
Console.WriteLine(Greeting.For(name));

#if DEBUG
Console.WriteLine("建置設定：Debug");
#else
Console.WriteLine("建置設定：Release");
#endif

Environment.ExitCode = 0; // 0 表示成功，其他數字表示失敗

static class Greeting
{
    public static string For(string name) => $"你好，{name.Trim()}！";
}`,
    out: '主要版本：10\n支援的作業系統：True\n程式版本：1.2.0\n你好，同學！\n建置設定：Debug',
    walk: ['沒有 Main 方法也能執行，這種寫法稱為 top-level statements；類別要放在這些敘述之後。', '#:property 只用於單檔程式；專案則把 <Version> 寫在 .csproj。', '兩個減號（--）之後的內容會傳給程式，而不是 dotnet 指令。', '開發時使用 Debug；發布時以 -c Release 啟用最佳化。'],
    traps: [['只安裝 Runtime，執行 dotnet build 卻顯示找不到 SDK', '開發需要安裝 SDK，並以 dotnet --list-sdks 確認。'], ['把 bin 與 obj 提交到 Git', '這些是建置產物。執行 dotnet new gitignore 建立忽略清單。']],
    task: ['寫方法 static string Describe(string[] args)：沒有參數時回傳「用法：app <名稱>」，否則回傳「你好，」加上第一個參數。', c`static string Describe(string[] args)
{
    if (args.Length == 0)
    {
        return "用法：app <名稱>";
    }
    return $"你好，{args[0]}";
}`, ['static string Describe(string[] args)', 'args.Length == 0', '用法：app <名稱>', 'args[0]'], '先檢查長度，再讀取第一個參數。'],
    quiz: ['只需要執行已發布 .NET 程式的伺服器，應安裝什麼？', ['.NET SDK', '.NET Runtime', 'Visual Studio', 'NuGet'], 1, 'SDK 包含編譯工具，只有開發與建置時需要。'],
    test: { cases: ['主要版本相同且不低於需求時，視為相容。', '版本完全相同，以及數字超過一位的比較。', '格式錯誤的版本文字必須拒絕，不能當成 0。'], code: c`using Xunit;

public static class SdkCheck
{
    public static bool IsCompatible(string required, string installed)
    {
        if (!Version.TryParse(required, out var need) || !Version.TryParse(installed, out var have))
        {
            throw new FormatException("版本格式錯誤");
        }
        return have.Major == need.Major && have >= need;
    }
}

public class SdkCheckTests
{
    [Fact]
    public void AcceptsNewerPatch()
    {
        Assert.True(SdkCheck.IsCompatible("10.0.100", "10.0.116"));
        Assert.False(SdkCheck.IsCompatible("10.0.100", "8.0.400"));
    }

    [Fact]
    public void ComparesNumbersInsteadOfText()
    {
        Assert.True(SdkCheck.IsCompatible("10.0.9", "10.0.10"));
        Assert.True(SdkCheck.IsCompatible("10.0.9", "10.0.9"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("latest")]
    [InlineData("10.x")]
    public void RejectsInvalidVersion(string version)
    {
        Assert.Throws<FormatException>(() => SdkCheck.IsCompatible("10.0.100", version));
    }
}`, debug: '建置失敗時，從第一個 error 開始處理，後面的錯誤常是連帶造成。CS 開頭是編譯錯誤，NU 開頭與套件有關，NETSDK 則與 SDK 設定有關。\n\n在別人電腦才失敗時，比較 dotnet --info 與 global.json。', quiz: ['為什麼不能直接用文字比較 "10.0.9" 與 "10.0.10"？', ['文字不能比較', '點號會造成錯誤', '逐字比較時 9 大於 1，結果相反', 'C# 不允許數字文字'], 2, '版本要拆成數字比較，使用 Version 類別最可靠。'] }
  },
  'types-variables': {
    why: 'C# 的每個變數都有固定型別，由編譯器在執行前檢查。型別分為兩類：value type（int、double、bool、decimal、struct、enum）的變數直接保存資料，指派時會複製；reference type（class、陣列、string）的變數保存指向物件的參考，指派後兩個變數指向同一個物件。\n\nvar 只是讓編譯器推斷型別，型別仍然固定。右側能清楚看出型別時使用 var，看不出來就明確寫出。\n\n金額使用 decimal，避免二進位小數誤差；科學計算使用 double。整數溢位預設不會報錯，會直接繞回，重要計算應使用 checked。value type 加上 ? 可以表示「沒有值」，例如 int?。文字轉數字使用 TryParse，不要假設使用者一定輸入正確。',
    code: c`int count = 42;
var title = "C# 入門";           // 推斷為 string，之後不能改放數字
decimal price = 199.90m;        // 金額使用 decimal，數字加 m
double ratio = 0.1 + 0.2;
Console.WriteLine($"{count.GetType().Name} {title.GetType().Name} {price * 3}");
Console.WriteLine($"double：{ratio == 0.3}，decimal：{0.1m + 0.2m == 0.3m}");

int first = 1;
int second = first;             // 複製數值
second = 99;
int[] original = [1, 2, 3];
int[] alias = original;         // 複製參考，仍是同一個陣列
alias[0] = 99;
Console.WriteLine($"{first} {original[0]}");

int max = int.MaxValue;
Console.WriteLine(unchecked(max + 1));
try
{
    Console.WriteLine(checked(max + 1));
}
catch (OverflowException)
{
    Console.WriteLine("整數溢位");
}

int? score = null;
Console.WriteLine($"{score.HasValue} {score ?? 0} {score + 5 is null}");
score = 80;
Console.WriteLine(score.Value + 5);

Console.WriteLine($"{7 / 2} {7 / 2.0} {(int)3.99} {Math.Round(2.5)} {Math.Round(2.5, MidpointRounding.AwayFromZero)}");
Console.WriteLine(int.TryParse("12a", out int parsed) ? $"數字 {parsed}" : "不是整數");

const int DaysPerWeek = 7;
Console.WriteLine($"{DaysPerWeek * 2} {default(int)} {default(bool)}");`,
    out: 'Int32 String 599.70\ndouble：False，decimal：True\n1 99\n-2147483648\n整數溢位\nFalse 0 True\n85\n3 3.5 3 2 3\n不是整數\n14 0 False',
    walk: ['修改 second 不影響 first；修改 alias 則會改到 original。', 'null 參與計算後仍為 null，因此 score + 5 也是 null。', '兩個整數相除會捨去小數；其中一個是 double 才得到 3.5。', 'Math.Round 預設把剛好一半的數字取到偶數，四捨五入要指定 AwayFromZero。'],
    traps: [['以 double 計算金額，總額出現 0.30000000000000004', '金額使用 decimal，並明確決定何時四捨五入。'], ['對空的 int? 直接讀取 Value，發生 InvalidOperationException', '先檢查 HasValue，或以 ?? 提供預設值。']],
    task: ['寫方法 static int ParseOrDefault(string? text, int fallback)：以 int.TryParse 轉換，成功時回傳數字，否則回傳 fallback。', c`static int ParseOrDefault(string? text, int fallback)
{
    return int.TryParse(text, out int value) ? value : fallback;
}`, ['int.TryParse(text, out int value)', '? value : fallback'], 'TryParse 遇到 null 也會回傳 false。'],
    quiz: ['int[] b = a; 之後修改 b[0]，a[0] 會如何？', ['不變', '變成 0', '編譯失敗', '一起改變'], 3, '陣列是 reference type，兩個變數指向同一個陣列。'],
    test: { cases: ['依單價與數量計算含稅總額。', '剛好一半時採四捨五入，數量 0 得到 0。', '超過整數範圍時必須拋出例外，不能變成負數。'], code: c`using Xunit;

public static class Price
{
    public static decimal WithTax(decimal price, int quantity, decimal rate) =>
        Math.Round(price * quantity * (1 + rate), 0, MidpointRounding.AwayFromZero);

    public static int TotalPoints(int points, int times) => checked(points * times);
}

public class PriceTests
{
    [Theory]
    [InlineData(100, 3, 315)]
    [InlineData(10, 1, 11)]   // 10.5 四捨五入
    [InlineData(100, 0, 0)]
    public void CalculatesTax(int price, int quantity, int expected)
    {
        Assert.Equal(expected, Price.WithTax(price, quantity, 0.05m));
    }

    [Fact]
    public void KeepsDecimalPrecision()
    {
        Assert.Equal(0.3m, 0.1m + 0.2m);
        Assert.NotEqual(0.3, 0.1 + 0.2);
    }

    [Fact]
    public void DetectsOverflow()
    {
        Assert.Equal(20, Price.TotalPoints(10, 2));
        Assert.Throws<OverflowException>(() => Price.TotalPoints(int.MaxValue, 2));
    }
}`, debug: '數字差一點點時，先確認是否混用 double 與 decimal，再檢查四捨五入發生在每筆還是總額。\n\n資料意外被修改，檢查是否把同一個陣列或物件交給多個變數。', quiz: ['為什麼 InlineData 使用整數，而不直接寫 0.05m？', ['decimal 不能測試', 'attribute 的參數不允許 decimal', 'xUnit 只接受文字', '整數執行較快'], 1, 'attribute 只接受編譯期常數型別；decimal 要在測試內轉換，或改用 MemberData。'] }
  },
  'control-patterns': {
    why: 'if 適合表達一兩個條件；條件很多而且都在判斷同一個值時，switch expression 更清楚。它直接產生結果，每個分支寫成「模式 => 值」，由上往下比對，第一個符合的生效。\n\n模式可以是固定值、範圍（>= 60 and < 80）、型別或 tuple。when 加上額外條件，_ 代表其他所有情況。沒有涵蓋所有可能時，編譯器會警告；執行時真的沒有符合的分支，則拋出 SwitchExpressionException。\n\n迴圈方面，逐一讀取用 foreach，需要索引用 for，次數不明用 while。先處理不合格的情況並提早 return，主要流程就不會層層縮排。foreach 進行中不能增刪同一個 List。',
    code: c`static string Grade(int score) => score switch
{
    < 0 or > 100 => throw new ArgumentOutOfRangeException(nameof(score), "分數必須是 0 到 100"),
    >= 90 => "優等",
    >= 60 => "及格",
    _ => "加強"
};

static decimal Fee(string member, bool weekend) => (member, weekend) switch
{
    ("vip", _) => 0m,
    ("student", false) => 50m,
    ("student", true) => 80m,
    _ => 120m
};

foreach (int score in new[] { 95, 60, 59 })
{
    Console.WriteLine($"{score}：{Grade(score)}");
}
try
{
    Grade(101);
}
catch (ArgumentOutOfRangeException error)
{
    Console.WriteLine(error.ParamName);
}
Console.WriteLine($"{Fee("vip", true)} {Fee("student", true)} {Fee("guest", false)}");

for (int row = 1; row <= 5; row++)
{
    if (row == 2) continue;         // 跳過本次
    if (row == 5) break;            // 結束迴圈
    Console.Write($"第 {row} 列 ");
}
Console.WriteLine();

int number = 6, steps = 0;
while (number != 1)
{
    number = number % 2 == 0 ? number / 2 : number * 3 + 1;
    steps++;
}
Console.WriteLine($"共 {steps} 步");

var names = new List<string> { "vue", "", "go" };
try
{
    foreach (string name in names)
    {
        if (name == "") names.Remove(name);
    }
}
catch (InvalidOperationException)
{
    Console.WriteLine("foreach 期間不能修改清單");
}
names.RemoveAll(string.IsNullOrEmpty);
Console.WriteLine(string.Join("、", names));`,
    out: '95：優等\n60：及格\n59：加強\nscore\n0 80 120\n第 1 列 第 3 列 第 4 列 \n共 8 步\nforeach 期間不能修改清單\nvue、go',
    walk: ['分支由上往下比對，因此 >= 60 不必再寫「而且小於 90」。', 'throw 也能作為分支的結果，直接拒絕不合理的分數。', '以 tuple 同時判斷會員與日期，不必寫多層 if。', '要依條件刪除，使用 RemoveAll 或建立新清單。'],
    traps: [['把範圍大的條件放在前面，後面的分支永遠不會執行', '由嚴格到寬鬆排列；完全被涵蓋時編譯器會報錯。'], ['以 _ 隱藏新加入的 enum 值', '不應默默接受時，在 _ 分支拋出例外。']],
    task: ['以 switch expression 寫 static int Days(int month, bool leap)：2 月依 leap 為 29 或 28；4、6、9、11 月為 30；其他 1 到 12 月為 31；否則拋出 ArgumentOutOfRangeException。', c`static int Days(int month, bool leap) => month switch
{
    2 => leap ? 29 : 28,
    4 or 6 or 9 or 11 => 30,
    >= 1 and <= 12 => 31,
    _ => throw new ArgumentOutOfRangeException(nameof(month))
};`, ['month switch', 'leap ? 29 : 28', '4 or 6 or 9 or 11 => 30', '>= 1 and <= 12 => 31', 'throw new ArgumentOutOfRangeException('], '特殊月份寫在前面，範圍寫在後面。'],
    quiz: ['switch expression 執行時沒有任何分支符合，會發生什麼事？', ['拋出 SwitchExpressionException', '回傳 null', '使用第一個分支', '回傳 0'], 0, '它必須產生結果，無法產生時就拋出例外。'],
    test: { cases: ['一般分數對應正確等第。', '測試 0、59、60、89、90、100 這些分界。', '範圍外的分數必須拋出例外並指出參數名稱。'], code: c`using Xunit;

public static class Grades
{
    public static string For(int score) => score switch
    {
        < 0 or > 100 => throw new ArgumentOutOfRangeException(nameof(score)),
        >= 90 => "A",
        >= 60 => "B",
        _ => "C"
    };
}

public class GradesTests
{
    [Fact]
    public void ReturnsGrade()
    {
        Assert.Equal("B", Grades.For(75));
    }

    [Theory]
    [InlineData(0, "C")]
    [InlineData(59, "C")]
    [InlineData(60, "B")]
    [InlineData(89, "B")]
    [InlineData(90, "A")]
    [InlineData(100, "A")]
    public void HandlesBoundaries(int score, string expected)
    {
        Assert.Equal(expected, Grades.For(score));
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(101)]
    public void RejectsOutOfRange(int score)
    {
        var error = Assert.Throws<ArgumentOutOfRangeException>(() => Grades.For(score));
        Assert.Equal("score", error.ParamName);
    }
}`, debug: '結果落在錯誤的分支時，把該數值由上往下逐條比對，通常是前面的條件太寬。\n\n迴圈沒有停止，在迴圈內印出控制變數，確認它每次都有接近結束條件。', quiz: ['為什麼要特別測試 59 與 60？', ['數字較好記', 'xUnit 規定', '避免測試太快', '分界最容易把 > 與 >= 寫錯'], 3, '分界兩側各測一個值，才能確認條件正確。'] }
  },
  'methods-parameters': {
    why: '方法把一件事命名並重複使用。好的方法名稱以動詞開頭，參數不多，並以型別說明接受與回傳什麼。\n\n參數預設以值傳遞：value type 複製資料，reference type 複製參考。因此方法內可以修改傳入物件的內容，但重新指派參數不會影響呼叫者。需要改變時使用 ref；out 用於額外回傳，必須在方法內指派；in 以唯讀方式傳遞較大的 struct。\n\n要回傳多個值時，tuple 適合小範圍使用；會被多處使用的結果應建立 record。預設參數減少多載，命名參數讓呼叫更易讀。params 接受不定數量的引數。擴充方法以 this 標示第一個參數，能替既有型別加上方法，但不要把重要商業規則藏在裡面。',
    code: c`static (int Min, int Max, double Average) Analyze(params int[] values)
{
    if (values.Length == 0)
    {
        throw new ArgumentException("至少需要一個數字", nameof(values));
    }
    return (values.Min(), values.Max(), values.Average());
}

static string Format(string title, int minutes = 30, bool upper = false)
{
    string text = $"{title}（{minutes} 分鐘）";
    return upper ? text.ToUpperInvariant() : text;
}

static bool TrySplit(string text, out string key, out string value)
{
    int index = text.IndexOf('=');
    (key, value) = index > 0 ? (text[..index], text[(index + 1)..]) : ("", "");
    return index > 0;
}

static void AddItem(List<string> list) => list.Add("新項目");
static void Replace(List<string> list) => list = ["不會影響呼叫者"];
static void Swap(ref int a, ref int b) => (a, b) = (b, a);

var (min, max, average) = Analyze(3, 9, 6);
Console.WriteLine($"{min} {max} {average}");
Console.WriteLine(Format("Linq"));
Console.WriteLine(Format("Linq", upper: true));

Console.WriteLine(TrySplit("mode=dark", out string key, out string value) ? $"{key} → {value}" : "格式錯誤");
Console.WriteLine(TrySplit("mode", out _, out _));

var items = new List<string>();
AddItem(items);
Replace(items);
Console.WriteLine($"{items.Count} {items[0]}");

int left = 1, right = 2;
Swap(ref left, ref right);
Console.WriteLine($"{left} {right}");

int Factorial(int n) => n <= 1 ? 1 : checked(n * Factorial(n - 1));   // 區域函式也能遞迴
Console.WriteLine(Factorial(5));
Console.WriteLine("  hello  world ".Squeeze());

static class TextExtensions
{
    public static string Squeeze(this string text) =>
        string.Join(' ', text.Split(' ', StringSplitOptions.RemoveEmptyEntries));
}`,
    out: '3 9 6\nLinq（30 分鐘）\nLINQ（30 分鐘）\nmode → dark\nFalse\n1 新項目\n2 1\n120\nhello world',
    walk: ['tuple 的欄位可以命名，也能直接拆成多個變數。', '命名參數 upper: true 可跳過 minutes，也讓 true 的意義清楚。', 'AddItem 修改同一個清單；Replace 只改變自己的參數。', 'Try 開頭的方法以 bool 表示成敗，適合「失敗很正常」的情況。'],
    traps: [['呼叫 Create("Vue", true, false, true)，看不出每個 true 的意思', '使用命名參數，或改以選項物件傳入。'], ['公開類庫修改預設參數，舊程式沒有跟著改變', '預設值會寫進呼叫端的編譯結果，必須重新編譯。公開 API 可改用多載。']],
    task: ['寫 static (int Quotient, int Remainder) Divide(int left, int right)：right 為 0 時拋出 ArgumentException；否則回傳商與餘數。', c`static (int Quotient, int Remainder) Divide(int left, int right)
{
    if (right == 0)
    {
        throw new ArgumentException("除數不能是 0", nameof(right));
    }
    return (left / right, left % right);
}`, ['(int Quotient, int Remainder) Divide(', 'right == 0', 'throw new ArgumentException(', '(left / right, left % right)'], '以括號包住兩個值就能回傳 tuple。'],
    quiz: ['方法內把 List 參數指派為新的清單，呼叫者的變數會如何？', ['變成新清單', '變成 null', '不受影響', '清單被清空'], 2, '參數保存的是參考的複本；要改變呼叫者的變數必須使用 ref。'],
    test: { cases: ['正確拆出鍵與值。', '值可以是空白，也可以包含等號。', '沒有等號或沒有鍵時回傳 false，out 也有明確內容。'], code: c`using Xunit;

public static class Pair
{
    public static bool TryParse(string? text, out string key, out string value)
    {
        int index = text?.IndexOf('=') ?? -1;
        (key, value) = index > 0 ? (text![..index].Trim(), text[(index + 1)..].Trim()) : ("", "");
        return key != "";
    }
}

public class PairTests
{
    [Fact]
    public void SplitsKeyAndValue()
    {
        Assert.True(Pair.TryParse(" mode = dark ", out var key, out var value));
        Assert.Equal(("mode", "dark"), (key, value));
    }

    [Theory]
    [InlineData("empty=", "")]
    [InlineData("query=a=b", "a=b")]
    public void KeepsUnusualValues(string text, string expected)
    {
        Assert.True(Pair.TryParse(text, out _, out var value));
        Assert.Equal(expected, value);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("mode")]
    [InlineData("=dark")]
    public void RejectsInvalidText(string? text)
    {
        Assert.False(Pair.TryParse(text, out var key, out var value));
        Assert.Equal("", key + value);
    }
}`, debug: '呼叫後資料沒有改變，檢查方法是修改物件內容還是只重新指派參數。\n\n編譯器表示呼叫不明確時，通常是多個多載都符合；明確指定型別或使用命名參數。', quiz: ['何時適合提供 TryParse，而不是直接拋出例外？', ['所有方法都要', '輸入錯誤屬於正常且常見的情況', '程式沒有測試時', '回傳型別是 string 時'], 1, '例外適合表示非預期情況；使用者輸入錯誤很常見，以 bool 表示較簡單。'] }
  },
  'strings-collections-basics': {
    why: 'string 不能修改，每次「修改」都產生新字串。少量組合使用插值 $"..."；在迴圈中大量累加時使用 StringBuilder。\n\n比較文字要明確指定規則：代碼、檔名、協定使用 StringComparison.Ordinal 或 OrdinalIgnoreCase；依使用者語言排序才使用文化相關的比較。格式化數字與日期也有相同問題：畫面依使用者文化，寫入檔案或傳輸則使用 InvariantCulture。\n\nLength 計算的是 UTF-16 單位，不是看到的字數；一個表情符號可能是 2 以上。需要依「看到的字」切割時使用 StringInfo。\n\n陣列長度固定，索引從 0 開始；^1 表示最後一個，1..3 取出索引 1 與 2。超出範圍會拋出例外。原始字串 """ 適合撰寫 JSON 與多行文字，不必跳脫引號。',
    code: c`using System.Globalization;
using System.Text;

string name = " Ada Lovelace ";
string clean = name.Trim();
Console.WriteLine($"[{clean}] {clean.Length} {clean.ToUpperInvariant()}");
Console.WriteLine($"{clean.Replace("Ada", "A.")} {clean.Split(' ')[^1]} {clean[..3]}");

double price = 1234.5;
Console.WriteLine($"{price:N2} | {7:D3} | {0.256:P1} | {"左",-4}|{"右",4}|");
Console.WriteLine(price.ToString("N1", CultureInfo.GetCultureInfo("de-DE")));
Console.WriteLine(price.ToString(CultureInfo.InvariantCulture));

Console.WriteLine("Course".Equals("COURSE", StringComparison.OrdinalIgnoreCase));
Console.WriteLine($"{string.IsNullOrWhiteSpace("  ")} {"a,,b".Split(',', StringSplitOptions.RemoveEmptyEntries).Length}");

string emoji = "好👍🏽";
Console.WriteLine($"Length {emoji.Length}，看到 {new StringInfo(emoji).LengthInTextElements} 個字，UTF-8 {Encoding.UTF8.GetByteCount(emoji)} bytes");

var builder = new StringBuilder();
for (int i = 1; i <= 3; i++)
{
    builder.Append("第").Append(i).Append("課 ");
}
Console.WriteLine(builder.ToString().TrimEnd());

int[] numbers = [10, 20, 30, 40, 50];
int[] joined = [0, .. numbers[1..3], 99];
Console.WriteLine($"{numbers[0]} {numbers[^1]} {string.Join(",", numbers[1..3])} {string.Join(",", joined)}");
try
{
    Console.WriteLine(numbers[5]);
}
catch (IndexOutOfRangeException)
{
    Console.WriteLine("索引超出範圍");
}

int[,] board = { { 1, 2 }, { 3, 4 } };
Console.WriteLine($"{board[1, 0]} {board.GetLength(0)}x{board.GetLength(1)}");

string title = "C#";
string json = $$"""
    { "title": "{{title}}", "path": "C:\\code" }
    """;
Console.WriteLine(json);`,
    out: '[Ada Lovelace] 12 ADA LOVELACE\nA. Lovelace Lovelace Ada\n1,234.50 | 007 | 25.6 % | 左   |   右|\n1.234,5\n1234.5\nTrue\nTrue 2\nLength 5，看到 2 個字，UTF-8 11 bytes\n第1課 第2課 第3課\n10 50 20,30 0,20,30,99\n索引超出範圍\n3 2x2\n{ "title": "C#", "path": "C:\\\\code" }',
    walk: ['Trim 回傳新字串，原本的 name 沒有改變。', '德文使用句點分隔千位、逗號表示小數，因此資料交換必須固定格式。', '一個帶膚色的表情佔 4 個 UTF-16 單位，以 Length 切割可能把它切壞。', '.. 可把一個集合展開到另一個集合。$$ 表示用兩個大括號插入變數。'],
    traps: [['呼叫 text.Replace("a", "b"); 後內容沒有改變', '字串不可變，要接收回傳值。'], ['以 ToLower() 比較，在土耳其語系出現錯誤', 'I 的小寫不同。使用 StringComparison.OrdinalIgnoreCase。']],
    task: ['寫 static string Mask(string text)：長度 4 以下時全部換成 *；否則只保留最後 4 個字元，前面換成相同數量的 *。', c`static string Mask(string text)
{
    if (text.Length <= 4)
    {
        return new string('*', text.Length);
    }
    return new string('*', text.Length - 4) + text[^4..];
}`, ['text.Length <= 4', "new string('*', text.Length)", "new string('*', text.Length - 4)", 'text[^4..]'], '^4.. 表示從倒數第 4 個到結尾。'],
    quiz: ['在迴圈中累加一萬段文字，應使用什麼？', ['string +=', 'char', 'StringBuilder', 'object'], 2, '每次 += 都會複製全部內容，次數越多越慢。'],
    test: { cases: ['把標題轉成以連字號分隔的網址代稱。', '連續空白、前後符號與全形文字。', '沒有可用內容時拋出例外，不能產生空網址。'], code: c`using System.Text;
using Xunit;

public static class Slug
{
    public static string From(string title)
    {
        var builder = new StringBuilder();
        foreach (char ch in title.Normalize(NormalizationForm.FormKC).ToLowerInvariant())
        {
            if (char.IsLetterOrDigit(ch)) builder.Append(ch);
            else if (builder.Length > 0 && builder[^1] != '-') builder.Append('-');
        }
        string slug = builder.ToString().TrimEnd('-');
        return slug != "" ? slug : throw new ArgumentException("標題沒有可用文字", nameof(title));
    }
}

public class SlugTests
{
    [Fact]
    public void ConvertsTitle()
    {
        Assert.Equal("hello-world", Slug.From("Hello World"));
    }

    [Theory]
    [InlineData("  C# -- 入門!  ", "c-入門")]
    [InlineData("ＡＢＣ１２", "abc12")]
    public void NormalizesText(string title, string expected)
    {
        Assert.Equal(expected, Slug.From(title));
    }

    [Theory]
    [InlineData("")]
    [InlineData(" !? ")]
    public void RejectsEmptyResult(string title)
    {
        Assert.Throws<ArgumentException>(() => Slug.From(title));
    }
}`, debug: '兩段看起來相同的文字不相等，可能含有全形、不可見空白或不同的組合方式。印出每個字元的編號 (int)ch 比較。\n\n換了電腦後格式改變，檢查是否未指定文化就格式化日期或數字。', quiz: ['為什麼先以 FormKC 正規化？', ['加快速度', '讓全形 Ａ 與半形 A 得到相同結果', '移除所有中文', '避免使用迴圈'], 1, '不同輸入法可能產生外觀相近但編號不同的字元。'] }
  },
  'exceptions-disposal': {
    why: '例外表示方法無法完成承諾的工作。拋出後會沿呼叫順序往上，直到有 catch 處理；都沒有就結束程式。只捕捉「知道如何處理」的例外，其餘讓它往上，由最外層統一記錄。\n\n重新拋出時寫 throw;，保留原本的堆疊；寫 throw error; 會遺失最初的位置。需要加入說明時，建立新例外並把原本的放在 innerException。catch ... when 可以附加條件。\n\n檔案、連線等資源必須及早釋放，不能等待垃圾回收。實作 IDisposable 的物件以 using 宣告，離開範圍時無論成功或失敗都會呼叫 Dispose；非同步資源使用 await using。多個資源依宣告的相反順序釋放。Dispose 應該可以重複呼叫，也不應拋出例外。',
    code: c`static int ReadMinutes(string text)
{
    try
    {
        int value = int.Parse(text);
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(value);
        return value;
    }
    catch (FormatException error)
    {
        throw new CourseException($"「{text}」不是分鐘數", error);
    }
    finally
    {
        Console.Write($"[檢查 {text}] ");
    }
}

foreach (string text in new[] { "45", "abc", "-3" })
{
    try
    {
        Console.WriteLine(ReadMinutes(text));
    }
    catch (CourseException error)
    {
        Console.WriteLine($"{error.Message}，原因 {error.InnerException?.GetType().Name}");
    }
    catch (ArgumentException error) when (error.ParamName == "value")
    {
        Console.WriteLine("必須大於 0");
    }
}

try
{
    using var file = new Resource("檔案");
    using var connection = new Resource("連線");
    Console.WriteLine("使用中");
    throw new InvalidOperationException("處理失敗");
}
catch (InvalidOperationException error)
{
    Console.WriteLine(error.Message);
}

try
{
    try
    {
        ReadMinutes("0");
    }
    catch (Exception)
    {
        throw;               // 保留原本的堆疊
    }
}
catch (Exception error)
{
    Console.WriteLine(error.StackTrace!.Contains("ReadMinutes"));
}

class CourseException(string message, Exception inner) : Exception(message, inner);

sealed class Resource(string name) : IDisposable
{
    private bool disposed;
    public void Dispose()
    {
        if (disposed) return;
        disposed = true;
        Console.WriteLine($"釋放{name}");
    }
}`,
    out: '[檢查 45] 45\n[檢查 abc] 「abc」不是分鐘數，原因 FormatException\n[檢查 -3] 必須大於 0\n使用中\n釋放連線\n釋放檔案\n處理失敗\n[檢查 0] True',
    walk: ['finally 不論成功或失敗都會執行。', 'CourseException 使用目前情境的說明，並保留原始原因供除錯。', '發生例外時，兩個資源仍依相反順序釋放，之後才執行 catch。', '類別名稱後直接寫參數稱為主要建構子（primary constructor）。'],
    traps: [['catch (Exception) { } 忽略所有錯誤', '資料已經錯誤卻沒有任何線索。移除它，或至少記錄並重新拋出。'], ['以例外控制一般流程，例如用 Parse 判斷是否為數字', '例外成本高且難讀。使用 TryParse。']],
    task: ['寫 static async Task<int> CountLinesAsync(string path)：以 using 開啟 StreamReader，逐行 ReadLineAsync，回傳行數。', c`static async Task<int> CountLinesAsync(string path)
{
    using var reader = new StreamReader(path);
    int count = 0;
    while (await reader.ReadLineAsync() is not null)
    {
        count++;
    }
    return count;
}`, ['using var reader = new StreamReader(path)', 'await reader.ReadLineAsync() is not null', 'count++', 'return count'], '讀到檔案結尾時，ReadLineAsync 會得到 null。'],
    quiz: ['在 catch 區塊中，哪種寫法能保留原本的堆疊？', ['throw error;', 'throw new Exception();', 'return error;', 'throw;'], 3, 'throw error; 會把堆疊起點改成目前這一行。'],
    test: { cases: ['正常完成時釋放資源。', '重複釋放只執行一次清理。', '工作失敗時仍釋放資源，並讓原本的例外繼續傳出。'], code: c`using Xunit;

public sealed class Lease(Action release) : IDisposable
{
    private bool disposed;

    public void Dispose()
    {
        if (disposed) return;
        disposed = true;
        release();
    }
}

public static class Work
{
    public static T Run<T>(Func<IDisposable> open, Func<T> action)
    {
        using var resource = open();
        return action();
    }
}

public class DisposalTests
{
    private int released;
    private Lease Open() => new(() => released++);

    [Fact]
    public void ReleasesAfterSuccess()
    {
        Assert.Equal(7, Work.Run(Open, () => 7));
        Assert.Equal(1, released);
    }

    [Fact]
    public void DisposesOnlyOnce()
    {
        var lease = Open();
        lease.Dispose();
        lease.Dispose();
        Assert.Equal(1, released);
    }

    [Fact]
    public void ReleasesAfterFailure()
    {
        var error = Assert.Throws<InvalidOperationException>(() => Work.Run<int>(Open, () => throw new InvalidOperationException("失敗")));
        Assert.Equal("失敗", error.Message);
        Assert.Equal(1, released);
    }
}`, debug: '閱讀例外時先看型別與訊息，再從堆疊最上方找第一行自己的程式；有 InnerException 時，最內層通常才是原因。\n\n檔案被占用或連線數用盡，搜尋所有建立資源的位置，確認都有 using。', quiz: ['為什麼 Dispose 應該允許重複呼叫？', ['垃圾回收會呼叫十次', '呼叫者與框架可能都會釋放，不應因此失敗', '每次要釋放一部分', '編譯器規定'], 1, '把 Dispose 寫成可重複執行，清理流程就更可靠。'] }
  },
  'classes-records': {
    why: 'class 把資料與規則放在一起。欄位保持 private，以屬性公開讀取，並透過方法修改，這樣物件在任何時候都符合規則。建構子負責檢查必要資料，不讓不完整的物件出現。\n\n屬性可以限制修改時機：get 只能讀取；init 只能在建立時設定；private set 只能由類別自己修改。required 要求建立時一定要提供。\n\nrecord 適合用來保存資料：內容相同就相等，並可用 with 產生只改變部分欄位的複本。class 則以「是不是同一個物件」判斷相等，適合有身分與生命週期的東西，例如帳號。record 內若含有 List，比較的仍是參考，而且內容依然可變。小型且不可變的數值可使用 readonly record struct，避免另外配置物件。',
    code: c`var account = new Account("小明");
account.Deposit(500);
Console.WriteLine($"{account.Owner} {account.Balance}");
foreach (decimal amount in new[] { -1m, 900m })
{
    try
    {
        account.Withdraw(amount);
    }
    catch (Exception error) when (error is ArgumentException or InvalidOperationException)
    {
        Console.WriteLine($"{error.GetType().Name}，餘額仍為 {account.Balance}");
    }
}
Console.WriteLine($"已建立 {Account.Created} 個帳戶");

var course = new Course("C#", 45);
var longer = course with { Minutes = 60 };
Console.WriteLine(longer);
Console.WriteLine($"{course == new Course("C#", 45)} {course == longer}");
Console.WriteLine(new Account("甲") == new Account("甲"));
var (title, minutes) = longer;
Console.WriteLine($"{title}-{minutes}");

var user = new User { Name = "Amy" };
// user.Name = "Bob";            // 編譯錯誤：init 只能在建立時設定
Console.WriteLine($"{user.Name} {user.Role}");

var a = new Tags(["web"]);
var b = new Tags(["web"]);
Console.WriteLine($"清單內容相同但 record 相等：{a == b}");
Console.WriteLine(new Money(100, "TWD") + new Money(50, "TWD"));

class Account
{
    public static int Created { get; private set; }
    public string Owner { get; }
    public decimal Balance { get; private set; }

    public Account(string owner)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(owner);
        Owner = owner;
        Created++;
    }

    public void Deposit(decimal amount)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(amount);
        Balance += amount;
    }

    public void Withdraw(decimal amount)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(amount);
        if (amount > Balance) throw new InvalidOperationException("餘額不足");
        Balance -= amount;
    }
}

record Course(string Title, int Minutes);
record Tags(List<string> Items);

class User
{
    public required string Name { get; init; }
    public string Role { get; init; } = "student";
}

readonly record struct Money(decimal Amount, string Currency)
{
    public static Money operator +(Money left, Money right) => left.Currency == right.Currency
        ? left with { Amount = left.Amount + right.Amount }
        : throw new InvalidOperationException("幣別不同");
}`,
    out: '小明 500\nArgumentOutOfRangeException，餘額仍為 500\nInvalidOperationException，餘額仍為 500\n已建立 1 個帳戶\nCourse { Title = C#, Minutes = 60 }\nTrue False\nFalse\nC#-60\nAmy student\n清單內容相同但 record 相等：False\nMoney { Amount = 150, Currency = TWD }',
    walk: ['外部無法直接修改 Balance，一定要經過檢查。', '檢查放在修改之前，失敗時物件狀態不變。', 'with 不會修改 course，而是建立新的 record。', 'static 屬於類別本身，所有帳戶共用同一個 Created。'],
    traps: [['所有屬性都寫成 { get; set; }，任何地方都能改成不合理的內容', '先使用 get 或 init，確實需要時才以方法提供修改。'], ['以 record 當作字典的鍵，之後又修改其屬性', '雜湊值改變後就找不到。鍵必須不可變。']],
    task: ['建立 record Course(string Title, int Minutes)，在內部加入方法 public Course Extend(int extra)，以 with 回傳分鐘數增加 extra 的新 Course。', c`record Course(string Title, int Minutes)
{
    public Course Extend(int extra)
    {
        return this with { Minutes = Minutes + extra };
    }
}`, ['record Course(string Title, int Minutes)', 'public Course Extend(int extra)', 'this with { Minutes = Minutes + extra }'], 'with 前面可以是 this。'],
    quiz: ['兩個不同的 class 物件，屬性內容完全相同，預設以 == 比較會得到什麼？', ['false', 'true', '編譯錯誤', '拋出例外'], 0, 'class 預設比較是否為同一個物件；record 才比較內容。'],
    test: { cases: ['存款與提款正確改變餘額。', '剛好提領全部餘額可以成功。', '不合理的金額被拒絕，且餘額不變。'], code: c`using Xunit;

public class Account
{
    public decimal Balance { get; private set; }

    public void Deposit(decimal amount)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(amount);
        Balance += amount;
    }

    public void Withdraw(decimal amount)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(amount);
        if (amount > Balance) throw new InvalidOperationException("餘額不足");
        Balance -= amount;
    }
}

public class AccountTests
{
    private readonly Account account = new();

    public AccountTests() => account.Deposit(100);   // 每個測試都會建立新的物件

    [Fact]
    public void ChangesBalance()
    {
        account.Deposit(50);
        account.Withdraw(30);
        Assert.Equal(120, account.Balance);
    }

    [Fact]
    public void AllowsWithdrawingEverything()
    {
        account.Withdraw(100);
        Assert.Equal(0, account.Balance);
    }

    [Fact]
    public void KeepsBalanceAfterFailure()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => account.Withdraw(-5));
        Assert.Throws<InvalidOperationException>(() => account.Withdraw(100.01m));
        Assert.Equal(100, account.Balance);
    }
}`, debug: '物件出現不合理的狀態時，列出所有能修改該屬性的位置；若太多，代表封裝不足。\n\n兩個 record 看起來相同卻不相等，檢查是否含有陣列、List 或其他 class。', quiz: ['為什麼失敗後還要檢查餘額？', ['增加測試數量', '讓測試變慢', '確認沒有先修改才拋出例外', '避免使用 decimal'], 2, '失敗的操作不應留下部分修改。'] }
  },
  'interfaces-composition': {
    why: '介面只描述能做什麼，不規定如何做。程式依賴 INotifier 而不是 EmailNotifier，就能替換成簡訊，測試時也能換成假物件。\n\n繼承表示「是一種」：Circle 是 Shape。abstract 類別可以提供共用程式，並要求子類別完成部分方法；virtual 允許子類別以 override 改寫。繼承會讓父子類別緊密相連，層數越多越難修改。若只是想使用某個功能，優先使用組合：把需要的物件從建構子傳入。\n\n介面保持小而專一，例如分成讀取與寫入，使用者只依賴需要的部分。不要為了只有一種實作、也沒有替換需求的類別建立介面。沒有打算被繼承的類別加上 sealed，意圖更清楚。',
    code: c`Shape[] shapes = [new Circle(2), new Rectangle(3, 4)];
foreach (Shape shape in shapes)
{
    Console.WriteLine($"{shape.Name} {shape.Area:F2}");
}

var sent = new List<string>();
INotifier notifier = new CompositeNotifier([
    new ListNotifier("Email", sent),
    new PrefixNotifier("【重要】", new ListNotifier("SMS", sent))
]);
new Enrollment(notifier).Register("小明", "C#");
Console.WriteLine(string.Join("\n", sent));

var repository = new MemoryCourses();
repository.Add("C#");
Print(repository);
Console.WriteLine(repository is ICourseWriter);

Animal animal = new Dog();
Console.WriteLine($"{animal.Speak()} {animal.Describe()}");

static void Print(ICourseReader reader) => Console.WriteLine(string.Join("、", reader.All())); // 只需要讀取

abstract class Shape(string name)
{
    public string Name { get; } = name;
    public abstract double Area { get; }
}
sealed class Circle(double radius) : Shape("圓形")
{
    public override double Area => Math.PI * radius * radius;
}
sealed class Rectangle(double width, double height) : Shape("長方形")
{
    public override double Area => width * height;
}

interface INotifier { void Send(string message); }
sealed class ListNotifier(string channel, List<string> output) : INotifier
{
    public void Send(string message) => output.Add($"{channel}：{message}");
}
sealed class PrefixNotifier(string prefix, INotifier inner) : INotifier
{
    public void Send(string message) => inner.Send(prefix + message);
}
sealed class CompositeNotifier(IReadOnlyList<INotifier> notifiers) : INotifier
{
    public void Send(string message)
    {
        foreach (var notifier in notifiers) notifier.Send(message);
    }
}
sealed class Enrollment(INotifier notifier)
{
    public void Register(string student, string course) => notifier.Send($"{student} 已報名 {course}");
}

interface ICourseReader { IReadOnlyList<string> All(); }
interface ICourseWriter { void Add(string title); }
sealed class MemoryCourses : ICourseReader, ICourseWriter
{
    private readonly List<string> titles = [];
    public IReadOnlyList<string> All() => titles;
    public void Add(string title) => titles.Add(title);
}

class Animal
{
    public virtual string Speak() => "……";
    public string Describe() => $"叫聲是「{Speak()}」";
}
sealed class Dog : Animal
{
    public override string Speak() => "汪";
}`,
    out: '圓形 12.57\n長方形 12.00\nEmail：小明 已報名 C#\nSMS：【重要】小明 已報名 C#\nC#\nTrue\n汪 叫聲是「汪」',
    walk: ['Enrollment 不知道通知會送到哪裡，新增管道時不必修改它。', 'PrefixNotifier 包住另一個通知物件並加上功能，這就是組合。', 'Print 只要求讀取介面，因此無法意外修改資料。', '父類別的 Describe 呼叫 Speak 時，執行的是子類別的版本。'],
    traps: [['為了共用一個方法而繼承，結果取得許多不該有的功能', '把共用功能放進獨立類別，再從建構子傳入。'], ['子類別忘記寫 override，以父類別變數呼叫時仍執行舊方法', '留意編譯警告 CS0108、CS0114，並加上 override。']],
    task: ['建立介面 IClock，含有 DateTimeOffset Now { get; }；再建立 sealed class FixedClock(DateTimeOffset now) 實作它，回傳固定時間。', c`interface IClock
{
    DateTimeOffset Now { get; }
}

sealed class FixedClock(DateTimeOffset now) : IClock
{
    public DateTimeOffset Now => now;
}`, ['interface IClock', 'DateTimeOffset Now { get; }', 'class FixedClock(DateTimeOffset now) : IClock', 'public DateTimeOffset Now => now'], '實作介面的成員必須是 public。'],
    quiz: ['類別需要寄信功能，較好的設計是什麼？', ['繼承 EmailSender', '從建構子接收 INotifier', '複製寄信程式', '把寄信寫成 static 並直接呼叫'], 1, '組合讓寄信方式可以替換，也容易測試。'],
    test: { cases: ['報名後送出一則正確通知。', '沒有任何通知管道時仍能完成。', '其中一個管道失敗時，其他管道仍要送出，最後回報錯誤。'], code: c`using Xunit;

public interface INotifier { void Send(string message); }

public sealed class Broadcast(params INotifier[] notifiers) : INotifier
{
    public void Send(string message)
    {
        var errors = new List<Exception>();
        foreach (var notifier in notifiers)
        {
            try { notifier.Send(message); }
            catch (Exception error) { errors.Add(error); }
        }
        if (errors.Count > 0) throw new AggregateException("部分通知失敗", errors);
    }
}

public class BroadcastTests
{
    private sealed class FakeNotifier : INotifier
    {
        public List<string> Messages { get; } = [];
        public void Send(string message) => Messages.Add(message);
    }

    private sealed class BrokenNotifier : INotifier
    {
        public void Send(string message) => throw new IOException("離線");
    }

    private readonly FakeNotifier fake = new();

    [Fact]
    public void SendsMessage()
    {
        new Broadcast(fake).Send("已報名");
        Assert.Equal(["已報名"], fake.Messages);
    }

    [Fact]
    public void AcceptsNoNotifier()
    {
        Assert.Null(Record.Exception(() => new Broadcast().Send("x")));
    }

    [Fact]
    public void ContinuesAfterFailure()
    {
        var error = Assert.Throws<AggregateException>(() => new Broadcast(new BrokenNotifier(), fake).Send("x"));
        Assert.IsType<IOException>(Assert.Single(error.InnerExceptions));
        Assert.Single(fake.Messages);
    }
}`, debug: '呼叫到非預期的實作時，印出物件的 GetType().Name，確認實際傳入哪個類別。\n\n覆寫沒有生效，檢查父類別是否為 virtual 或 abstract，以及子類別是否寫成 override。', quiz: ['測試時為什麼傳入 FakeNotifier？', ['提高程式執行權限', '取代所有測試', '不真的寄信，也能檢查送出的內容', '避免建立介面'], 2, '依賴介面後，就能以可觀察的替代品測試。'] }
  },
  generics: {
    why: '泛型讓同一段程式適用多種型別，並在編譯時檢查。List<int> 只能放整數，取出時不需要轉型，也不會有 boxing 成本。\n\nwhere 約束說明型別參數必須具備什麼能力，才能在方法內使用：where T : IComparable<T> 可以比較；class、struct、notnull 限制種類；new() 可以建立物件；INumber<T> 可以計算。只加上真正需要的約束。\n\n變異說明容器之間能否轉換。IEnumerable<out T> 只取出資料，因此 IEnumerable<string> 可以當成 IEnumerable<object>，稱為共變；IComparer<in T> 只接收資料，方向相反，稱為逆變。List<T> 既能讀又能寫，所以不能轉換。\n\n只有一種型別使用時，不必急著改成泛型。',
    code: c`using System.Numerics;

Console.WriteLine($"{Largest([3, 9, 4])} {Largest(["go", "rust", "c#"])}");
Console.WriteLine($"{Sum([1, 2, 3])} {Sum([0.5m, 1.25m])}");

var courses = new Repository<int, Course>(course => course.Id);
courses.Add(new Course(1, "C#"));
courses.Add(new Course(2, "LINQ"));
Console.WriteLine($"{courses.Find(2)?.Title} {courses.Find(9)?.Title ?? "找不到"}");

IEnumerable<string> words = ["甲", "乙"];
IEnumerable<object> objects = words;                                  // 共變
IComparer<object> byText = Comparer<object>.Create((a, b) => string.CompareOrdinal(a.ToString(), b.ToString()));
IComparer<string> forStrings = byText;                                // 逆變
Console.WriteLine($"{objects.Count()} {forStrings.Compare("a", "b") < 0}");
// List<object> list = new List<string>();                            // 編譯錯誤：可寫入，不能轉換

Result<int> good = Result<int>.Ok(42);
Result<int> failed = Result<int>.Fail("逾時");
Console.WriteLine($"{good.Match(value => $"成功 {value}", error => error)}，{failed.Match(value => "", error => $"失敗 {error}")}");
Console.WriteLine($"{Create<List<int>>().Count} {typeof(List<int>) == typeof(List<string>)}");

static T Largest<T>(IReadOnlyList<T> items) where T : IComparable<T>
{
    if (items.Count == 0) throw new ArgumentException("清單不可為空", nameof(items));
    T largest = items[0];
    foreach (T item in items)
    {
        if (item.CompareTo(largest) > 0) largest = item;
    }
    return largest;
}
static T Sum<T>(IEnumerable<T> items) where T : INumber<T>
{
    T total = T.Zero;
    foreach (T item in items) total += item;
    return total;
}
static T Create<T>() where T : new() => new T();

record Course(int Id, string Title);

sealed class Repository<TKey, TItem>(Func<TItem, TKey> keyOf) where TKey : notnull where TItem : class
{
    private readonly Dictionary<TKey, TItem> items = [];
    public void Add(TItem item) => items.Add(keyOf(item), item);
    public TItem? Find(TKey key) => items.GetValueOrDefault(key);
}

sealed class Result<T>
{
    private readonly T? value;
    private readonly string? error;
    private Result(T? value, string? error) => (this.value, this.error) = (value, error);
    public static Result<T> Ok(T value) => new(value, null);
    public static Result<T> Fail(string error) => new(default, error);
    public TOut Match<TOut>(Func<T, TOut> ok, Func<string, TOut> fail) => error is null ? ok(value!) : fail(error);
}`,
    out: '9 rust\n6 1.75\nLINQ 找不到\n2 True\n成功 42，失敗 逾時\n0 False',
    walk: ['Largest 由引數推斷 T，不必寫成 Largest<int>。', 'INumber<T> 讓同一個 Sum 適用整數與 decimal。', 'Result<T> 必須以 Match 同時處理成功與失敗，不會忘記檢查。', 'C# 執行時仍保留型別參數，List<int> 與 List<string> 是不同型別。'],
    traps: [['以 object 接收任何內容，再到處轉型', '改用泛型，錯誤就會在編譯時出現。'], ['以 == 比較兩個 T，編譯失敗或只比較參考', '使用 EqualityComparer<T>.Default.Equals(a, b)。']],
    task: ['寫 static T? FirstOrNull<T>(IEnumerable<T> items, Func<T, bool> match) where T : class：回傳第一個符合的項目，沒有則回傳 null。', c`static T? FirstOrNull<T>(IEnumerable<T> items, Func<T, bool> match) where T : class
{
    foreach (T item in items)
    {
        if (match(item))
        {
            return item;
        }
    }
    return null;
}`, ['static T? FirstOrNull<T>(', 'where T : class', 'foreach (T item in items)', 'if (match(item))', 'return null'], '找到後立即 return，不必看完全部。'],
    quiz: ['為什麼 List<string> 不能指派給 List<object>？', ['string 不是 object', 'List 沒有介面', '否則就能放入不是文字的內容', '記憶體不足'], 2, '可寫入的容器若能轉換，就會破壞原本的型別保證。'],
    test: { cases: ['依鍵移除重複並保留順序。', '空集合與不同型別的鍵都能使用。', 'null 集合必須在呼叫當下就拋出例外。'], code: c`using Xunit;

public static class Unique
{
    public static List<T> By<T, TKey>(IEnumerable<T> items, Func<T, TKey> key, IEqualityComparer<TKey>? comparer = null)
    {
        ArgumentNullException.ThrowIfNull(items);
        var seen = new HashSet<TKey>(comparer);
        var result = new List<T>();
        foreach (T item in items)
        {
            if (seen.Add(key(item))) result.Add(item);
        }
        return result;
    }
}

public class UniqueTests
{
    [Fact]
    public void KeepsFirstItem()
    {
        var items = new[] { (Id: 1, Name: "a"), (Id: 2, Name: "b"), (Id: 1, Name: "c") };
        Assert.Equal(["a", "b"], Unique.By(items, item => item.Id).Select(item => item.Name));
    }

    [Fact]
    public void SupportsOtherKeys()
    {
        Assert.Empty(Unique.By(Array.Empty<int>(), number => number));
        Assert.Equal(["Go"], Unique.By(["Go", "GO", "go"], text => text, StringComparer.OrdinalIgnoreCase));
    }

    [Fact]
    public void RejectsNull()
    {
        Assert.Throws<ArgumentNullException>(() => Unique.By<int, int>(null!, number => number));
    }
}`, debug: '編譯器無法推斷型別時，先明確寫出一次型別參數，再看是哪個引數不相符。\n\n出現 CS0311 表示型別不符合 where 約束，檢查它是否真的實作該介面。', quiz: ['為什麼允許傳入 IEqualityComparer？', ['讓呼叫者決定如何判斷相同', 'HashSet 必須排序', '避免使用泛型', '讓程式支援非同步'], 0, '不同情境的「相同」規則不同，例如是否區分大小寫。'] }
  }
};
