import { code as c } from '../code.js';

// 範例以 Mojo 1.3 驗證。
export default {
  'mojo-intro': {
    lang: 'mojo',
    why: 'Mojo 是編譯式語言，語法接近 Python，但有靜態型別、擁有權與直接操作 SIMD 及 GPU 的能力。它適合「計算核心」：先以 Python 完成整個系統，量測後把最慢的迴圈改寫成 Mojo。若工作主要是等待網路或資料庫，改用 Mojo 並不會更快。\n\n安裝方式為 pip install mojo，以 mojo run 檔名 執行，mojo build 產生執行檔。Mojo 仍在快速演進，網路上的舊教學常無法編譯：本課程以 1.3 版為準，定義函式一律用 def（fn 已移除），宣告變數一定要寫 var（let 已移除）。遇到差異時，先用 mojo --version 確認版本，再查該版本的文件。',
    code: c`def mean(values: List[Float64]) -> Float64:
    var total: Float64 = 0
    for value in values:
        total += value
    return total / Float64(len(values))


def main():
    comptime VERSION = "1.3"
    var scores: List[Float64] = [80, 90, 100]
    print("Mojo", VERSION)
    print("mean:", mean(scores))
    print(t"count={len(scores)} first={scores[0]}")
    var counts: Dict[String, Int] = {"tea": 2}
    counts["egg"] = 1
    for item in counts.items():
        print(item.key, item.value)`,
    out: 'Mojo 1.3\nmean: 90.0\ncount=3 first=80.0\ntea 2\negg 1',
    walk: ['程式從 main 開始執行，不像 Python 由上而下執行整個檔案。', 'comptime 在編譯時計算，執行期沒有成本。', 't"..." 可在文字中插入變數，功能類似 Python 的 f-string。', '型別不符會在編譯時報錯，而不是執行到那一行才發現。'],
    traps: [['照抄舊文章使用 fn 或 let', '1.x 已移除，編譯器會提示改用 def 與 var。'], ['把整個 Python 專案都改寫成 Mojo', '大部分程式並不是瓶頸。先用 profiler 找出熱點再改寫。']],
    task: ['寫 total(values: List[Int]) -> Int，回傳所有數字總和。', c`def total(values: List[Int]) -> Int:
    var result = 0
    for value in values:
        result += value
    return result`, ['var result = 0', 'for value in values:', 'return result'], '用 var 宣告累計變數，再以 for 逐一相加。'],
    quiz: ['哪一種情況最適合改用 Mojo？', ['等待資料庫回應', '已確認佔用大部分時間的數值迴圈', '讀取設定檔', '顯示網頁'], 1, 'Mojo 加速的是計算；等待 I/O 的時間不會因此縮短。'],
    test: { cases: ['一般分數應得到正確平均。', '只有一個數字，以及包含負數。', '空清單應明確回報錯誤，而不是得到 nan。'], code: c`from std.testing import assert_equal, assert_raises, TestSuite


def mean(values: List[Float64]) raises -> Float64:
    if len(values) == 0:
        raise Error("values must not be empty")
    var total: Float64 = 0
    for value in values:
        total += value
    return total / Float64(len(values))


def test_calculates_mean() raises:
    assert_equal(mean([80, 90, 100]), 90)
    assert_equal(mean([7]), 7)
    assert_equal(mean([-1, 1]), 0)


def test_rejects_empty_list() raises:
    with assert_raises(contains="must not be empty"):
        _ = mean(List[Float64]())


def main() raises:
    TestSuite.discover_tests[__functions_in_module()]().run()`, debug: '先看第一個 error：後面的錯誤常由它引起。訊息下方的箭頭指出位置，並常附上建議寫法。若教學範例無法編譯，先確認版本，再以 mojo doc 或官方文件查詢目前的名稱。', quiz: ['在 Mojo 1.3 中，_ = mean(...) 的底線有什麼作用？', ['宣告全域變數', '明確表示捨棄回傳值', '讓函式非同步', '忽略錯誤'], 1, '有回傳值卻未使用時，明確捨棄可避免警告。'] }
  },
  'mojo-def-fn': {
    lang: 'mojo',
    why: '早期 Mojo 有兩種函式：寬鬆的 def 與嚴格的 fn，變數也分 var 與 let。現在的版本已統一：函式只用 def，而且一律採嚴格檢查，參數與回傳值必須標示型別；變數只用 var。會拋出錯誤的函式要標示 raises，呼叫端也必須處理或同樣標示。\n\n參數的傳遞方式決定函式能做什麼：什麼都不寫是唯讀借用，不會複製；mut 可修改呼叫端的變數；var 取得擁有權，成為函式自己的值；回傳新建立的物件則直接用 return。方括號內是編譯期參數，例如 repeat[3](...)，編譯器會為它產生專用版本。',
    code: c`def describe(name: String, score: Int = 60) -> String:
    return name + ": " + String(score)


def add_bonus(mut scores: List[Int], bonus: Int):
    for i in range(len(scores)):
        scores[i] += bonus


def shout(var text: String) -> String:
    text += "!"
    return text^


def parse_score(text: String) raises -> Int:
    var score = Int(text)
    if score < 0 or score > 100:
        raise Error("score out of range: " + text)
    return score


def repeat[count: Int](text: String):
    comptime for i in range(count):
        print(i, text, end="; ")
    print()


def main():
    print(describe("Amy"), describe("Bo", score=88))
    var scores: List[Int] = [70, 80]
    add_bonus(scores, 5)
    print(scores)
    var word = String("go")
    print(shout(word.copy()), word)
    for text in [String("95"), String("120"), String("abc")]:
        try:
            print("ok", parse_score(text))
        except error:
            print("error:", error)
    repeat[2]("hi")`,
    out: 'Amy: 60 Bo: 88\n[75, 85]\ngo! go\nok 95\nerror: score out of range: 120\nerror: String is not convertible to integer with base 10: \'abc\'\n0 hi; 1 hi;',
    walk: ['score 有預設值，也能以名稱指定。', 'mut 讓 add_bonus 直接修改原本的清單。', 'word.copy() 明確複製；text^ 把擁有權移交給呼叫端。', 'comptime for 在編譯時就展開迴圈，count 必須是編譯期常數。'],
    traps: [['未標示 raises 卻呼叫可能失敗的函式', '編譯錯誤。用 try 處理，或在函式加上 raises。'], ['b = 3 沒有寫 var', '編譯錯誤。新變數一定要用 var 宣告，拼錯名稱也因此會被發現。']],
    task: ['寫 clamp(mut value: Int, low: Int, high: Int)：直接把 value 限制在範圍內，不回傳值。', c`def clamp(mut value: Int, low: Int, high: Int):
    if value < low:
        value = low
    elif value > high:
        value = high`, ['mut value: Int', 'value = low', 'value = high'], 'mut 參數指定新值後，呼叫端的變數會一起改變。'],
    quiz: ['參數前寫 mut 代表什麼？', ['複製一份', '取得擁有權', '可修改呼叫端的變數', '編譯期常數'], 2, '不寫則是唯讀借用；var 才是取得擁有權。'],
    test: { cases: ['修改後呼叫端應看到新的值。', '0 與 100 是可接受的兩端。', '超出範圍與非數字都要拋出錯誤，原本資料不可改變。'], code: c`from std.testing import assert_equal, assert_raises, TestSuite


def add_bonus(mut scores: List[Int], bonus: Int) raises:
    for score in scores:
        if score + bonus > 100:
            raise Error("bonus is too large")
    for i in range(len(scores)):
        scores[i] += bonus


def parse_score(text: String) raises -> Int:
    var score = Int(text)
    if score < 0 or score > 100:
        raise Error("score out of range")
    return score


def test_changes_caller_value() raises:
    var scores: List[Int] = [70, 95]
    add_bonus(scores, 5)
    assert_equal(scores[0], 75)
    assert_equal(scores[1], 100)
    assert_equal(parse_score("0") + parse_score("100"), 100)


def test_failure_keeps_data() raises:
    var scores: List[Int] = [70, 96]
    with assert_raises(contains="too large"):
        add_bonus(scores, 5)
    assert_equal(scores[0], 70)
    with assert_raises(contains="out of range"):
        _ = parse_score("101")
    with assert_raises():
        _ = parse_score("abc")


def main() raises:
    TestSuite.discover_tests[__functions_in_module()]().run()`, debug: '「cannot be converted」類錯誤先核對參數型別與傳遞方式。若寫 [1, 2, 3] 卻傳不進 List 參數，是因為未標示型別時會推導為固定大小的 Array；宣告成 var x: List[Int] = [...] 即可。', quiz: ['為什麼 add_bonus 先檢查全部分數，再開始修改？', ['比較快', '避免修改到一半才失敗，留下不一致的資料', '語法規定', '節省記憶體'], 1, '先驗證再修改，失敗時資料保持原樣。'] }
  },
  'mojo-struct': {
    lang: 'mojo',
    why: 'Mojo 的 struct 在編譯時就固定欄位，不能像 Python 物件那樣隨時增加屬性，因此存取欄位與呼叫方法都沒有額外成本。@fieldwise_init 可自動產生依欄位順序的建構函式；需要檢查資料時，就自己寫 __init__，並以 out self 表示要初始化的物件。\n\ntrait 描述一組能力，例如 Copyable 可複製、Writable 可列印、Equatable 可比較。泛型函式以方括號標示限制，如 [T: Shape]，編譯器會為每種型別產生專屬程式，不需執行期查找。struct 也能接受數值參數，例如 Vector[3] 與 Vector[4] 是不同型別，尺寸不符在編譯時就會被發現。',
    code: c`trait Shape:
    def area(self) -> Float64:
        ...

    def label(self) -> String:
        return "shape"


@fieldwise_init
struct Rect(Copyable, Shape):
    var width: Float64
    var height: Float64

    def area(self) -> Float64:
        return self.width * self.height

    def label(self) -> String:
        return "rect"


@fieldwise_init
struct Circle(Copyable, Shape):
    var radius: Float64

    def area(self) -> Float64:
        return 3.0 * self.radius * self.radius


def show[T: Shape](shape: T):
    print(shape.label(), shape.area())


struct Vector[size: Int](Copyable, Equatable, Writable):
    var data: Array[Int, Self.size]

    def __init__(out self, value: Int):
        self.data = Array[Int, Self.size](fill=value)

    def __add__(self, other: Self) -> Self:
        var result = Self(0)
        for i in range(Self.size):
            result.data[i] = self.data[i] + other.data[i]
        return result^

    def write_to(self, mut writer: Some[Writer]):
        writer.write("Vector", Self.size, "(", self.data[0], ", ...)")


def main():
    show(Rect(2, 3))
    show(Circle(2))
    var a = Vector[3](2)
    print(a + a, a == Vector[3](2))`,
    out: 'rect 6.0\nshape 12.0\nVector3(4, ...) True',
    walk: ['label 在 trait 中有預設內容，Circle 沒有覆寫就沿用。', 'show 對 Rect 與 Circle 各編譯一份，沒有間接呼叫。', 'Self.size 取得這個型別的編譯期參數。', '實作 write_to 之後，print 就能顯示自訂格式。', 'Vector[3] + Vector[4] 無法編譯，尺寸錯誤提早被發現。'],
    traps: [['像 Python 一樣在外部新增屬性 rect.color = "red"', '編譯錯誤。欄位必須事先宣告在 struct 中。'], ['以為 struct 會自動支援複製與列印', '需在名稱後宣告 Copyable、Writable 等 trait。']],
    task: ['以 @fieldwise_init 定義 struct Point(Copyable)，欄位 x、y 皆為 Int，並寫方法 distance(self) -> Int 回傳 abs(x) + abs(y)。', c`@fieldwise_init
struct Point(Copyable):
    var x: Int
    var y: Int

    def distance(self) -> Int:
        return abs(self.x) + abs(self.y)`, ['@fieldwise_init', 'struct Point(Copyable):', 'var x: Int', 'abs(self.x) + abs(self.y)'], '裝飾器會自動建立 Point(x, y) 建構函式。'],
    quiz: ['def show[T: Shape](shape: T) 如何處理不同型別？', ['執行時查表', '編譯器為每種實際型別產生專用版本', '全部轉成文字', '只接受第一種型別'], 1, '這稱為靜態分派，沒有執行期的查找成本。'],
    test: { cases: ['相加與比較應得到正確結果。', '大小為 1 的向量與負數。', '不合法的尺寸應在建立時被拒絕。'], code: c`from std.testing import assert_equal, assert_raises, assert_true, TestSuite


struct Rect(Copyable, Equatable):
    var width: Int
    var height: Int

    def __init__(out self, width: Int, height: Int) raises:
        if width <= 0 or height <= 0:
            raise Error("size must be positive")
        self.width = width
        self.height = height

    def area(self) -> Int:
        return self.width * self.height


def largest[T: Comparable & Copyable & Deinitable](items: List[T]) -> T:
    var best = items[0].copy()
    for item in items:
        if item > best:
            best = item.copy()
    return best^


def test_values() raises:
    assert_equal(Rect(2, 3).area(), 6)
    assert_true(Rect(2, 3) == Rect(2, 3))
    assert_true(Rect(2, 3) != Rect(3, 2))


def test_generic_function() raises:
    assert_equal(largest([3, 9, 4]), 9)
    assert_equal(largest([-5]), -5)
    assert_equal(largest([String("go"), String("mojo")]), "mojo")


def test_rejects_invalid_size() raises:
    with assert_raises(contains="positive"):
        _ = Rect(0, 3)


def main() raises:
    TestSuite.discover_tests[__functions_in_module()]().run()`, debug: '「does not conform to trait」會列出缺少的方法，比對名稱與參數是否完全一致。泛型函式內無法使用某個運算時，在 T 的限制加上對應 trait，例如 Comparable；需要複製則加 Copyable。', quiz: ['largest 的 T 為什麼需要 Comparable？', ['才能列印', '函式內使用了 > 比較', '才能放進清單', '加快編譯'], 1, '編譯器只允許使用限制中已保證存在的能力。'] }
  },
  'mojo-ownership': {
    lang: 'mojo',
    why: 'Mojo 沒有垃圾回收，每個值都有唯一擁有者。它的特色是「最後一次使用後立刻釋放」，不是等到函式結束，因此記憶體能提早歸還。值要交給別人時用 ^ 移交擁有權，之後就不能再使用；需要兩份時明確呼叫 copy()。\n\n函式參數預設是唯讀借用，不會複製，也不影響擁有權。ref 可建立指向現有值的參照；函式要回傳參照時，以 ref[a, b] 說明它來自哪個參數，編譯器便能確保來源仍然存在。這套規則在編譯時檢查，執行時沒有額外負擔，並能避免重複釋放與懸空指標。',
    code: c`struct Resource(Movable):
    var name: String

    def __init__(out self, name: String):
        self.name = name
        print("open", name)

    def __deinit__(deinit self):
        print("close", self.name)


def inspect(resource: Resource):
    print("inspect", resource.name)


def consume(var resource: Resource):
    print("consume", resource.name)


def longest(ref a: String, ref b: String) -> ref[a, b] String:
    if a.byte_length() >= b.byte_length():
        return a
    return b


def main():
    var first = Resource("first")
    inspect(first)
    print("first is no longer used")

    var second = Resource("second")
    consume(second^)
    print("second was transferred")

    var short = String("go")
    var long = String("mojo")
    ref result = longest(short, long)
    result += "!"
    print(short, long)`,
    out: 'open first\ninspect first\nclose first\nfirst is no longer used\nopen second\nconsume second\nclose second\nsecond was transferred\ngo mojo!',
    walk: ['first 在最後一次使用後就關閉，早於下一行的 print。', 'second^ 移交擁有權，由 consume 在結束前釋放。', 'longest 回傳參照，因此修改 result 就是修改 long 本身。', '__deinit__ 會在釋放時自動執行，適合關閉檔案或釋放記憶體。'],
    traps: [['以 ^ 移交之後繼續使用原變數', '編譯錯誤。需要保留時先 copy()，或改為借用。'], ['以為物件會活到函式結束，依賴它的副作用', 'Mojo 在最後一次使用後就釋放。鎖或計時器應使用 with 明確界定範圍。']],
    task: ['寫 join(var first: String, second: String) -> String：把 second 接在 first 後面，並以移交方式回傳，不可複製。', c`def join(var first: String, second: String) -> String:
    first += second
    return first^`, ['var first: String', 'first += second', 'return first^'], 'first 已屬於函式，可以直接修改再移交。'],
    quiz: ['Mojo 何時釋放不再需要的值？', ['程式結束時', '最後一次使用之後立即釋放', '垃圾回收器執行時', '必須手動釋放'], 1, '這種提早釋放可降低記憶體用量。'],
    test: { cases: ['移交後內容應完整保留。', '複製之後，兩份資料互不影響。', '以計數器確認每個資源恰好釋放一次，發生錯誤時也一樣。'], code: c`from std.memory import ArcPointer
from std.testing import assert_equal, assert_raises, TestSuite


struct Tracked(Movable):
    var closed: ArcPointer[Int]

    def __init__(out self, closed: ArcPointer[Int]):
        self.closed = closed.copy()

    def __deinit__(deinit self):
        self.closed[] += 1


def use_resource(var item: Tracked, fail: Bool) raises -> Int:
    if fail:
        raise Error("failed")
    return item.closed[]


def test_closes_exactly_once() raises:
    var closed = ArcPointer(0)
    assert_equal(use_resource(Tracked(closed), False), 0)
    assert_equal(closed[], 1)
    with assert_raises(contains="failed"):
        _ = use_resource(Tracked(closed), True)
    assert_equal(closed[], 2)


def test_copy_is_independent() raises:
    var first: List[Int] = [1, 2]
    var second = first.copy()
    second.append(3)
    assert_equal(len(first), 2)
    var moved = second^
    assert_equal(len(moved), 3)


def main() raises:
    TestSuite.discover_tests[__functions_in_module()]().run()`, debug: '「use of uninitialized value」通常代表變數已被移交。往上尋找 ^，判斷該處是否真的需要擁有權，不需要就移除 ^ 改為借用。釋放時機不如預期時，在 __deinit__ 印出名稱觀察順序。', quiz: ['var second = first.copy() 之後修改 second，first 會如何？', ['一起改變', '不受影響', '變成無效', '自動釋放'], 1, 'copy 建立獨立的一份資料。'] }
  },
  'mojo-memory': {
    lang: 'mojo',
    why: '大多數程式使用 List、Array 等容器即可，它們會自動管理記憶體。只有自製資料結構或串接硬體時，才需要自行配置。alloc 依 Layout 描述的型別與數量取得記憶體，回傳擁有者 Allocation；用完必須以 dealloc 歸還，否則無法通過編譯，這可防止忘記釋放。\n\n新配置的記憶體尚未初始化，要先以 unsafe_write 寫入才能讀取。所有名稱含 unsafe 的操作都不檢查邊界，責任在你。建議做法是 RAII：把配置包進 struct，在 __init__ 取得、__deinit__ 釋放，並在公開方法檢查索引，讓使用者完全接觸不到指標。只需要共享擁有權時，用 ArcPointer。',
    code: c`from std.memory import Allocation, ArcPointer, Layout, alloc, dealloc


struct Buffer(Movable, Sized):
    var storage: Allocation[Int]

    def __init__(out self, size: Int):
        self.storage = alloc(Layout[Int](length=size))
        for i in range(size):
            self.storage.unsafe_ptr().unsafe_offset(i).unsafe_write(0)

    def __deinit__(deinit self):
        print("free", len(self.storage))
        dealloc(self.storage^)

    def __len__(self) -> Int:
        return len(self.storage)

    def set(mut self, index: Int, value: Int) raises:
        if index < 0 or index >= len(self):
            raise Error("index out of range: " + String(index))
        self.storage.unsafe_ptr()[unsafe_offset=index] = value

    def get(self, index: Int) raises -> Int:
        if index < 0 or index >= len(self):
            raise Error("index out of range: " + String(index))
        return self.storage.unsafe_ptr()[unsafe_offset=index]


def main() raises:
    var buffer = Buffer(3)
    buffer.set(1, 42)
    print(buffer.get(0), buffer.get(1), len(buffer))
    try:
        buffer.set(3, 1)
    except error:
        print(error)

    var shared = ArcPointer(String("shared"))
    var other = shared.copy()
    other[] += " data"
    print(shared[], shared.count())
    print(other[])`,
    out: '0 42 3\nfree 3\nindex out of range: 3\nshared data 2\nshared data',
    walk: ['Layout 說明要放幾個 Int，對齊方式由型別決定。', '每個位置先用 unsafe_write 初始化，之後才能以索引讀寫。', 'buffer 在最後一次使用後就釋放，所以 free 甚至早於 except 印出的錯誤訊息。', 'ArcPointer 的 copy 只增加計數，兩邊看到同一份內容。'],
    traps: [['讀取尚未寫入的配置空間', '內容是任意值。配置後立即初始化每個元素。'], ['把 unsafe_ptr() 存起來，之後又對 List 執行 append', 'List 可能搬移資料，指標失效。需要時再重新取得。']],
    task: ['寫 sum_buffer(count: Int) -> Int：以 alloc 配置 count 個 Int，依序寫入 0 到 count-1，加總後以 dealloc 歸還。', c`def sum_buffer(count: Int) -> Int:
    var storage = alloc(Layout[Int](length=count))
    var pointer = storage.unsafe_ptr()
    var total = 0
    for i in range(count):
        pointer.unsafe_offset(i).unsafe_write(i)
        total += pointer[unsafe_offset=i]
    dealloc(storage^)
    return total`, ['alloc(Layout[Int](length=count))', 'unsafe_write(i)', 'dealloc(storage^)'], '用 storage^ 把擁有權移交給 dealloc。'],
    taskPre: 'from std.memory import Allocation, Layout, alloc, dealloc',
    quiz: ['為什麼要把配置包進有 __deinit__ 的 struct？', ['執行較快', '離開使用範圍時必定自動釋放', '可以不檢查索引', '能放更多資料'], 1, '這種做法稱為 RAII，錯誤路徑也不會遺漏釋放。'],
    test: { cases: ['寫入後應讀回相同內容，其他位置維持 0。', '第一個與最後一個索引，以及大小為 0。', '負索引與等於長度的索引都應拋出錯誤。'], code: c`from std.memory import Allocation, Layout, alloc, dealloc
from std.testing import assert_equal, assert_raises, TestSuite


struct Buffer(Movable):
    var storage: Allocation[Int]

    def __init__(out self, size: Int):
        self.storage = alloc(Layout[Int](length=size))
        for i in range(size):
            self.storage.unsafe_ptr().unsafe_offset(i).unsafe_write(0)

    def __deinit__(deinit self):
        dealloc(self.storage^)

    def check(self, index: Int) raises:
        if index < 0 or index >= len(self.storage):
            raise Error("index out of range")

    def set(mut self, index: Int, value: Int) raises:
        self.check(index)
        self.storage.unsafe_ptr()[unsafe_offset=index] = value

    def get(self, index: Int) raises -> Int:
        self.check(index)
        return self.storage.unsafe_ptr()[unsafe_offset=index]


def test_reads_what_was_written() raises:
    var buffer = Buffer(3)
    buffer.set(0, 7)
    buffer.set(2, 9)
    assert_equal(buffer.get(0), 7)
    assert_equal(buffer.get(1), 0)
    assert_equal(buffer.get(2), 9)


def test_checks_bounds() raises:
    for index in [-1, 3, 1000]:
        with assert_raises(contains="out of range"):
            _ = Buffer(3).get(index)
    with assert_raises(contains="out of range"):
        _ = Buffer(0).get(0)


def main() raises:
    TestSuite.discover_tests[__functions_in_module()]().run()`, debug: '結果偶爾錯亂或程式崩潰時，先懷疑越界與未初始化。以 mojo run --sanitize address 檔名 執行，可指出越界或釋放後使用的位置。逐一檢查名稱含 unsafe 的行，說明每行為什麼安全。', quiz: ['名稱含 unsafe 的方法有什麼共同特點？', ['執行很慢', '不檢查安全條件，需由呼叫者保證', '只能在 GPU 使用', '會自動釋放'], 1, '名稱本身就是提醒：使用前要確認範圍與初始化。'] }
  },
  'mojo-simd': {
    lang: 'mojo',
    why: 'SIMD 讓 CPU 用一個指令同時處理多個數值，例如 256 位元暫存器一次可算 8 個 Float32。Mojo 將它做成型別 SIMD[DType.float32, 8]，可以像一般數字一樣加減乘除；連 Float32 本身就是寬度 1 的 SIMD。simd_width_of 會在編譯時取得目標機器的合適寬度。\n\nvectorize 協助把迴圈切成多組，尾端不足一組的部分自動以寬度 1 處理。parallelize（位於 max 套件）則把工作分給多個 CPU 核心。先向量化再平行化；資料量小時，啟動多執行緒的成本可能超過節省的時間。浮點加法的順序改變，結果也可能有極小差異。',
    code: c`from std.algorithm import vectorize
from std.sys import simd_width_of

from max.algorithm import parallelize


def dot(a: List[Float32], b: List[Float32]) -> Float32:
    comptime width = simd_width_of[DType.float32]()
    var pa = a.unsafe_ptr()
    var pb = b.unsafe_ptr()
    var total = SIMD[DType.float32, width](0)
    var i = 0
    while i + width <= len(a):
        total += pa.unsafe_load[width=width](i) * pb.unsafe_load[width=width](i)
        i += width
    var result = total.reduce_add()
    while i < len(a):
        result += a[i] * b[i]
        i += 1
    return result


def main():
    var v = SIMD[DType.float32, 4](1, 2, 3, 4)
    print(v * 2 + 1, v.reduce_add())
    print(v.gt(2), v.gt(2).select(v, 0))

    var ones = List[Float32](length=11, fill=1)
    var twos = List[Float32](length=11, fill=2)
    print(dot(ones, twos))

    var output = List[Float32](length=6, fill=0)
    var source = twos.unsafe_ptr()
    var target = output.unsafe_ptr()

    def triple[width: Int](i: Int) {imm source, imm target}:
        target.unsafe_store(i, source.unsafe_load[width=width](i) * 3)

    vectorize[4](len(output), triple)
    print(output)

    var sums = List[Int](length=4, fill=0)
    var results = sums.unsafe_ptr()

    def work(part: Int) {imm results}:
        for n in range(part * 100, (part + 1) * 100):
            results[unsafe_offset=part] += n

    parallelize(work, 4)
    print(sums)`,
    out: '[3.0, 5.0, 7.0, 9.0] 10.0\n[False, False, True, True] [0.0, 0.0, 3.0, 4.0]\n22.0\n[6.0, 6.0, 6.0, 6.0, 6.0, 6.0]\n[4950, 14950, 24950, 34950]',
    walk: ['gt 逐一比較得到遮罩，select 依遮罩選值，取代逐元素的 if。', 'dot 以整組處理大部分資料，最後的迴圈負責剩餘元素。', '{imm source, imm target} 明確列出閉包使用的外部變數。', 'parallelize 的每份工作只寫入自己的位置，因此不需要鎖。'],
    traps: [['忽略不足一組的尾端資料', '長度不是寬度倍數時結果錯誤，或越界讀取。一定要處理剩餘部分。'], ['多個執行緒同時累加同一個變數', '結果會隨機錯誤。各自累加，最後再合併。']],
    task: ['寫 count_above(values: SIMD[DType.float32, 8], limit: Float32) -> Int：回傳大於 limit 的元素個數，不使用迴圈。', c`def count_above(values: SIMD[DType.float32, 8], limit: Float32) -> Int:
    var ones = values.gt(limit).select(SIMD[DType.float32, 8](1), 0)
    return Int(ones.reduce_add())`, ['values.gt(limit)', '.select(', 'reduce_add()'], '先得到遮罩，把 True 變成 1，再加總。'],
    quiz: ['11 個 Float32 以寬度 4 處理，還剩幾個需要另外處理？', ['0', '1', '3', '4'], 2, '兩組共 8 個，剩下 3 個由尾端迴圈處理。'],
    test: { cases: ['向量化結果應與單純迴圈完全相同。', '長度 0、1、寬度減一、剛好與多一個都要正確。', '長度不同的輸入應拋出錯誤，避免越界讀取。'], code: c`from std.testing import assert_equal, assert_raises, TestSuite


def simple_dot(a: List[Float32], b: List[Float32]) -> Float32:
    var result: Float32 = 0
    for i in range(len(a)):
        result += a[i] * b[i]
    return result


def dot(a: List[Float32], b: List[Float32]) raises -> Float32:
    if len(a) != len(b):
        raise Error("length mismatch")
    comptime width = 4
    var total = SIMD[DType.float32, width](0)
    var i = 0
    while i + width <= len(a):
        var x = a.unsafe_ptr().unsafe_load[width=width](i)
        total += x * b.unsafe_ptr().unsafe_load[width=width](i)
        i += width
    var result = total.reduce_add()
    while i < len(a):
        result += a[i] * b[i]
        i += 1
    return result


def test_matches_simple_loop() raises:
    for size in range(18):
        var a = List[Float32]()
        var b = List[Float32]()
        for i in range(size):
            a.append(Float32(i))
            b.append(Float32(i % 3))
        assert_equal(dot(a, b), simple_dot(a, b))


def test_rejects_different_lengths() raises:
    var a = List[Float32](length=5, fill=1)
    var b = List[Float32](length=4, fill=1)
    with assert_raises(contains="mismatch"):
        _ = dot(a, b)


def main() raises:
    TestSuite.discover_tests[__functions_in_module()]().run()`, debug: '只有某些長度出錯，問題幾乎都在尾端。從長度 0 逐一測到兩倍寬度加一，就能定位。若向量化沒有變快，檢查是否以 mojo build 最佳化建置、資料量是否太小，以及是否受記憶體頻寬限制。', quiz: ['測試為什麼從長度 0 一路測到 17？', ['17 是上限', '涵蓋不足一組、剛好整組與有剩餘的所有情況', '測試速度', '型別要求'], 1, '向量化最容易在組與組的邊界出錯。'] }
  },
  'mojo-gpu': {
    lang: 'mojo',
    why: 'GPU 有上千個執行緒，適合對大量資料做相同計算。Mojo 用同一種語言撰寫 GPU 程式：在 GPU 上執行的函式稱為 kernel，以 DeviceContext 配置裝置記憶體、排入工作並等待完成。執行緒分成多個 block，grid_dim 是 block 數，block_dim 是每個 block 的執行緒數，總數要能涵蓋全部資料。\n\n每個執行緒以 global_idx 得知自己負責哪個元素，並且要檢查是否超出範圍，因為總數常會多於資料。CPU 與 GPU 之間搬移資料很慢，應一次搬完、在裝置上連續計算。以 has_accelerator() 在編譯時判斷，沒有 GPU 的機器就使用 CPU 版本。',
    code: c`from std.sys import has_accelerator

from max.gpu import global_idx
from max.gpu.host import DeviceContext


def scale_kernel(data: Pointer[Float32, MutUntrackedOrigin], count: Int32, factor: Float32):
    var i = Int(global_idx.x)
    if i < Int(count):
        data[unsafe_offset=i] *= factor


def blocks_needed(count: Int, block_size: Int) -> Int:
    return (count + block_size - 1) // block_size


def scale(mut values: List[Float32], factor: Float32) raises:
    comptime if has_accelerator():
        comptime BLOCK = 256
        var ctx = DeviceContext()
        var buffer = ctx.enqueue_create_buffer[DType.float32](len(values))
        with buffer.map_to_host() as host:
            for i in range(len(values)):
                host[i] = values[i]
        ctx.enqueue_function[scale_kernel](
            buffer, Int32(len(values)), factor,
            grid_dim=blocks_needed(len(values), BLOCK), block_dim=BLOCK,
        )
        ctx.synchronize()
        with buffer.map_to_host() as host:
            for i in range(len(values)):
                values[i] = host[i]
    else:
        for i in range(len(values)):
            values[i] *= factor


def main() raises:
    var values: List[Float32] = [1, 2, 3]
    scale(values, 2)
    print(values)
    print(blocks_needed(1000, 256), blocks_needed(1024, 256))`,
    out: '[2.0, 4.0, 6.0]\n4 4',
    walk: ['comptime if 只編譯其中一個分支，因此沒有 GPU 的電腦也能建置。', 'map_to_host 把裝置記憶體暫時對應到 CPU，離開 with 時同步回去。', 'enqueue_function 只是排入工作，synchronize 才等待完成。', '1000 筆需要 4 個 block、共 1024 個執行緒，多出的 24 個由 i < count 擋下。', '傳入 kernel 的整數必須是 Int32 這類固定寬度型別；Int 的寬度依平台而定，針對 GPU 建置時會被拒絕。', '沒有 GPU 也能檢查 GPU 分支：mojo build --target-accelerator sm_80 檔名。'],
    traps: [['kernel 沒有檢查 i < count', '多餘的執行緒會寫到緩衝區外，造成資料損壞。'], ['每個小步驟都在 CPU 與 GPU 之間來回搬移', '搬移時間超過計算。資料留在裝置上，最後再取回結果。']],
    task: ['寫 blocks_needed(count: Int, block_size: Int) -> Int：回傳涵蓋 count 個元素所需的 block 數（無條件進位）。', c`def blocks_needed(count: Int, block_size: Int) -> Int:
    return (count + block_size - 1) // block_size`, ['count + block_size - 1', '// block_size'], '先加上 block_size - 1 再做整數除法，就是無條件進位。'],
    quiz: ['為什麼 kernel 內要檢查 i < count？', ['加快速度', '執行緒總數通常多於資料數', '避免編譯警告', '等待同步'], 1, '總數是 block 大小的倍數，常會超過實際資料量。'],
    test: { cases: ['縮放結果應與手算相同。', '資料數為 0、剛好整除與多 1 筆時的 block 數。', '模擬多餘的執行緒，確認不會改到範圍外的資料。'], code: c`from std.testing import assert_equal, TestSuite


def blocks_needed(count: Int, block_size: Int) -> Int:
    return (count + block_size - 1) // block_size


def kernel_step(mut data: List[Float32], i: Int, count: Int, factor: Float32):
    if i < count:
        data[i] *= factor


def simulate(mut data: List[Float32], count: Int, block_size: Int):
    for i in range(blocks_needed(count, block_size) * block_size):
        kernel_step(data, i, count, 2)


def test_block_count() raises:
    assert_equal(blocks_needed(0, 256), 0)
    assert_equal(blocks_needed(1, 256), 1)
    assert_equal(blocks_needed(256, 256), 1)
    assert_equal(blocks_needed(257, 256), 2)


def test_extra_threads_do_not_write() raises:
    var data: List[Float32] = [1, 2, 3, 100, 100, 100, 100, 100]
    simulate(data, 3, 4)
    assert_equal(data[0], 2)
    assert_equal(data[2], 6)
    assert_equal(data[3], 100)


def main() raises:
    TestSuite.discover_tests[__functions_in_module()]().run()`, debug: '先以 CPU 版本取得正確答案，再與 GPU 結果逐元素比較，記錄第一個不同的位置。全部為 0 通常是忘了 synchronize 或取回資料；只有尾端錯誤則檢查 block 數與範圍判斷。', quiz: ['enqueue_function 返回時，GPU 計算一定完成了嗎？', ['是', '否，需要 synchronize 等待', '只有小資料是', '只有一個 block 時是'], 1, '它只把工作排入佇列，CPU 會立刻繼續執行。'] }
  },
  'mojo-python-interop': {
    lang: 'mojo',
    why: 'Mojo 可以雙向使用 Python。在 Mojo 中用 Python.import_module 載入 NumPy 等套件，得到的 PythonObject 保持動態型別，操作速度與 Python 相同，轉成 Mojo 型別才能獲得加速。反方向則把 Mojo 函式編譯成擴充模組，讓 Python 直接 import。\n\n漸進式加速的流程是：以 profiler 找出熱點、保留 Python 版本作為標準答案、以 Mojo 重寫、比對結果、再量測整體時間。跨越邊界有固定成本，因此每次呼叫應處理一大批資料，而不是單一數字。Python 端也應保留退路：擴充模組載入失敗時，仍能使用原本的版本。',
    code: c`from std.python import Python, PythonObject


def sum_squares(values: List[Int]) -> Int:
    var total = 0
    for value in values:
        total += value * value
    return total


def from_python(items: PythonObject) raises -> List[Int]:
    var result = List[Int]()
    for item in items:
        result.append(Int(py=item))
    return result^


def main() raises:
    var math = Python.import_module("math")
    print(math.sqrt(16), math.gcd(12, 18))

    var numbers = Python.evaluate("[1, 2, 3]")
    numbers.append(4)
    print(numbers, len(numbers))
    print(sum_squares(from_python(numbers)))

    try:
        _ = from_python(Python.evaluate("[1, 'x']"))
    except error:
        print("error:", error)


# 讓 Python 呼叫 Mojo：存成 fastmath.mojo
#
#   from std.os import abort
#   from std.python import PythonObject
#   from std.python.bindings import PythonModuleBuilder
#
#   def square(value: PythonObject) raises -> PythonObject:
#       var number = Int(py=value)
#       return number * number
#
#   @export
#   def PyInit_fastmath() abi("C") -> PythonObject:
#       try:
#           var module = PythonModuleBuilder("fastmath")
#           module.def_function[square]("square")
#           return module.finalize()
#       except error:
#           abort(String(error))
#
# Python 端（同一目錄）：
#
#   import mojo.importer
#   import fastmath
#   print(fastmath.square(7))  # 49`,
    out: '4.0 6\n[1, 2, 3, 4] 4\n30\nerror: invalid literal for int() with base 10: \'x\'',
    walk: ['PythonObject 可以直接呼叫 Python 的方法，例如 append。', 'Int(py=item) 明確轉成 Mojo 整數；型別不符會拋出 Python 的錯誤。', '轉成 List[Int] 之後的計算才是原生速度。', '反方向時，import mojo.importer 會在首次 import 時自動編譯 fastmath.mojo。'],
    traps: [['直接用 PythonObject 做大量迴圈運算', '每次都經過 Python 直譯器，並不會變快。先轉成 Mojo 型別。'], ['對每個元素呼叫一次 Mojo 函式', '跨界成本累積。改為一次傳入整批資料。']],
    task: ['寫 python_sqrt(value: Float64) raises -> Float64：以 Python 的 math 模組計算平方根，並轉回 Float64。', c`def python_sqrt(value: Float64) raises -> Float64:
    var math = Python.import_module("math")
    return Float64(py=math.sqrt(value))`, ['Python.import_module("math")', 'Float64(py=', 'math.sqrt(value)'], '回傳值是 PythonObject，要以 py= 轉換。'],
    taskPre: 'from std.python import Python, PythonObject',
    quiz: ['在 Mojo 中直接操作 PythonObject，速度大致如何？', ['與原生 Mojo 相同', '接近 Python，因為仍由直譯器處理', '一定比 Python 慢 100 倍', '在 GPU 執行'], 1, '必須先轉成 Mojo 型別，計算才能獲得加速。'],
    test: { cases: ['Mojo 結果應與 Python 版本完全相同。', '空清單、負數與單一元素。', '清單含有文字時應拋出錯誤，不可默默略過。'], code: c`from std.python import Python, PythonObject
from std.testing import assert_equal, assert_raises, TestSuite


def sum_squares(items: PythonObject) raises -> Int:
    var total = 0
    for item in items:
        var value = Int(py=item)
        total += value * value
    return total


def test_matches_python() raises:
    var reference = Python.evaluate("lambda xs: sum(x * x for x in xs)")
    for source in ["[1, 2, 3]", "[]", "[-4]", "list(range(100))"]:
        var items = Python.evaluate(source)
        assert_equal(sum_squares(items), Int(py=reference(items)))


def test_reports_wrong_type() raises:
    with assert_raises(contains="invalid literal"):
        _ = sum_squares(Python.evaluate("[1, 'x']"))


def main() raises:
    TestSuite.discover_tests[__functions_in_module()]().run()`, debug: 'No module named 表示 Mojo 使用的 Python 與安裝套件的環境不同，請在同一個虛擬環境執行。擴充模組載入失敗時，確認 PyInit_ 後面的名稱與檔名相同，並重新編譯。', quiz: ['為什麼要保留原本的 Python 版本？', ['Mojo 不能單獨執行', '作為標準答案比對，也能在載入失敗時使用', '節省空間', '語法規定'], 1, '加速的前提是結果相同，保留對照最可靠。'] }
  },
  'mojo-kernel-project': {
    lang: 'mojo',
    why: '這個專案為資料處理系統製作高效能核心：計算大量資料的平均與標準差。流程比程式更重要：先寫出簡單而正確的版本，準備測試，再逐步加入 SIMD 與多核心，每一步都確認結果一致，並記錄加速倍數。\n\n設計要點有三：第一，把資料切成區塊，每個執行緒計算自己的部分和，最後合併，避免共用變數；第二，區塊大小要合適，太小會浪費在排程；第三，對外介面要檢查輸入。若單一核心已受限於記憶體頻寬，增加執行緒也不會更快，這時應改善資料排列，或一次走訪就完成多種統計。',
    code: c`from std.algorithm import vectorize
from std.math import sqrt
from std.sys import simd_width_of
from std.time import perf_counter_ns

from max.algorithm import parallelize

comptime CHUNK = 65536


@fieldwise_init
struct Stats(Copyable, Writable):
    var mean: Float64
    var deviation: Float64


def simple_stats(values: List[Float64]) -> Stats:
    var total: Float64 = 0
    for value in values:
        total += value
    var mean = total / Float64(len(values))
    var squares: Float64 = 0
    for value in values:
        squares += (value - mean) ** 2
    return Stats(mean, sqrt(squares / Float64(len(values))))


def chunked_sum(values: List[Float64], center: Float64, squared: Bool) -> Float64:
    comptime width = simd_width_of[DType.float64]()
    var chunks = (len(values) + CHUNK - 1) // CHUNK
    var partial = List[Float64](length=chunks, fill=0)
    var source = values.unsafe_ptr()
    var results = partial.unsafe_ptr()
    var count = len(values)

    def work(chunk: Int) {imm source, imm results, imm count, imm center, imm squared}:
        var i = chunk * CHUNK
        var end = min(i + CHUNK, count)
        var total = SIMD[DType.float64, width](0)
        while i + width <= end:
            var delta = source.unsafe_load[width=width](i) - center
            total += delta * delta if squared else delta
            i += width
        var result = total.reduce_add()
        while i < end:
            var delta = source[unsafe_offset=i] - center
            result += delta * delta if squared else delta
            i += 1
        results[unsafe_offset=chunk] = result

    parallelize(work, chunks)
    var total: Float64 = 0
    for value in partial:
        total += value
    return total


def fast_stats(values: List[Float64]) raises -> Stats:
    if len(values) == 0:
        raise Error("values must not be empty")
    var count = Float64(len(values))
    var mean = chunked_sum(values, 0, False) / count
    return Stats(mean, sqrt(chunked_sum(values, mean, True) / count))


def main() raises:
    var small: List[Float64] = [2, 4, 4, 4, 5, 5, 7, 9]
    var stats = fast_stats(small)
    print(stats.mean, stats.deviation)

    var values = List[Float64]()
    for i in range(2_000_000):
        values.append(Float64(i % 1000))
    var started = perf_counter_ns()
    var expected = simple_stats(values)
    var middle = perf_counter_ns()
    var actual = fast_stats(values)
    var finished = perf_counter_ns()
    print("same mean:", abs(expected.mean - actual.mean) < 1e-6)
    print("same deviation:", abs(expected.deviation - actual.deviation) < 1e-6)
    print("faster:", finished - middle < middle - started)`,
    out: '5.0 2.0\nsame mean: True\nsame deviation: True\nfaster: True',
    walk: ['simple_stats 是標準答案，也是衡量加速的基準。', '每個區塊寫入自己的 partial 位置，不需要鎖。', 'min(i + CHUNK, count) 處理最後一個不完整的區塊。', '浮點加總順序不同，因此以誤差範圍比較。', '下一步：依上一課的方法輸出成 Python 模組，直接接收 NumPy 陣列。'],
    traps: [['一開始就寫 SIMD 加平行化', '出錯時無從比對。先有簡單版本與測試。'], ['只用很小的資料量測', '平行化的啟動成本會掩蓋效果。使用接近正式的資料量。']],
    task: ['寫 chunk_range(chunk: Int, size: Int, count: Int) -> Tuple[Int, Int]：回傳該區塊的起點與終點（不含），不可超過 count。', c`def chunk_range(chunk: Int, size: Int, count: Int) -> Tuple[Int, Int]:
    var start = min(chunk * size, count)
    var end = min(start + size, count)
    return (start, end)`, ['min(chunk * size, count)', 'min(start + size, count)', 'return (start, end)'], '兩端都用 min 限制，最後一塊就不會越界。'],
    quiz: ['快速版與簡單版的平均相差 0.0000000001，最可能的原因是什麼？', ['一定有錯誤', '浮點加總順序不同造成的捨入差異', '執行緒太少', '記憶體不足'], 1, '應以合理的誤差範圍比較，而不是要求位元完全相同。'],
    test: { cases: ['已知資料的平均應為 5、標準差為 2。', '資料數為 1、區塊大小減一、剛好與加一。', '空資料應拋出錯誤；所有區塊合起來不可遺漏或重疊。'], code: c`from std.testing import assert_almost_equal, assert_equal, assert_raises, TestSuite


def chunk_range(chunk: Int, size: Int, count: Int) -> Tuple[Int, Int]:
    var start = min(chunk * size, count)
    return (start, min(start + size, count))


def mean(values: List[Float64], size: Int) raises -> Float64:
    if len(values) == 0:
        raise Error("values must not be empty")
    var total: Float64 = 0
    for chunk in range((len(values) + size - 1) // size):
        var bounds = chunk_range(chunk, size, len(values))
        for i in range(bounds[0], bounds[1]):
            total += values[i]
    return total / Float64(len(values))


def test_every_chunk_size_agrees() raises:
    var values: List[Float64] = [2, 4, 4, 4, 5, 5, 7, 9]
    for size in [1, 3, 7, 8, 9, 100]:
        assert_almost_equal(mean(values, size), 5)


def test_chunks_cover_everything_once() raises:
    for count in range(1, 12):
        var next = 0
        for chunk in range((count + 3) // 4):
            var bounds = chunk_range(chunk, 4, count)
            assert_equal(bounds[0], next)
            next = bounds[1]
        assert_equal(next, count)


def test_rejects_empty_input() raises:
    with assert_raises(contains="empty"):
        _ = mean(List[Float64](), 4)


def main() raises:
    TestSuite.discover_tests[__functions_in_module()]().run()`, debug: '結果錯誤時把執行緒數改為 1、SIMD 寬度改為 1，逐一加回，就知道是哪一層造成。沒有變快時，分別量測 1、2、4 個執行緒：若倍數很快停止增加，瓶頸通常在記憶體。', quiz: ['測試 chunk_range 時，為什麼要確認每塊起點等於前一塊終點？', ['方便列印', '證明沒有遺漏，也沒有重複計算', '減少區塊數', '確保平行執行'], 1, '分割錯誤只會讓結果略有偏差，很難單從總和看出。'] }
  }
};
