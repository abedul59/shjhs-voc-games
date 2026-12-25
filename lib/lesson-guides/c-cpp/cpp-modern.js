const c = String.raw;

export default {
  'cpp-toolchain': {
    why: 'C++ 同樣經過前處理、編譯、連結，但語言每三年出一個新標準，因此必須明確指定 -std=c++23，否則會用編譯器的預設版本。支援程度也不一致：有些功能在 GCC、Clang、MSVC 的完成時間不同，可用 __cpp_lib_ 開頭的功能測試巨集在編譯時確認。例如 std::println 在 GCC 14 才提供，本課改用較普及的 std::format。\n\nC++ 的函式可以多載，所以編譯器會把參數型別編進符號名稱（name mangling）。連結錯誤中看到一長串怪名字時，用 c++filt 就能還原成可讀的函式簽名。',
    code: c`#include <format>
#include <iostream>
#include <string_view>
#include <version>

int main() {
    std::string_view standard = __cplusplus > 202002L ? "C++23 mode" : "older mode";
    std::cout << standard << '\n';
    std::cout << std::format("{:>6.2f}|{:<5}|{:03}\n", 3.14159, "ab", 7);
#ifdef __cpp_lib_expected
    std::cout << "expected available\n";
#else
    std::cout << "expected missing\n";
#endif
}`,
    out: 'C++23 mode\n  3.14|ab   |007\nexpected available',
    walk: ['__cplusplus 會隨 -std 改變，是確認標準是否生效的最快方法。', 'std::format 在編譯時檢查格式字串：把 {:.2f} 套在字串上會直接編譯失敗，比 printf 安全。', '<version> 只提供功能測試巨集，可在支援不同編譯器時選擇替代做法。'],
    traps: [['不同 .cpp 檔使用不同的 -std 或 _GLIBCXX_DEBUG', '同一型別在兩邊的記憶體配置可能不同，連結成功卻隨機當機。整個專案（含函式庫）要使用一致的設定。'], ['在標頭寫 using namespace std;', '所有引入者都被迫接受，容易與自己的 count、data 等名稱衝突。標頭一律寫 std:: 全名。']],
    task: ['寫 price_line(std::string_view name, double price)，回傳像 "tea: 25.50" 的字串，價格固定兩位小數。', c`std::string price_line(std::string_view name, double price) {
    return std::format("{}: {:.2f}", name, price);
}`, ['std::format(', ':.2f'], '冒號後的 .2f 表示固定兩位小數。'],
    quiz: ['程式碼相同，在同事電腦卻找不到 std::expected，應先檢查什麼？', ['螢幕解析度', '是否安裝 Boost', '對方是否使用 64 位元', '編譯器版本與 -std 設定'], 3, 'std::expected 屬於 C++23，需要夠新的標準函式庫，並啟用對應標準。'],
    test: { cases: ['格式化一般數值，結果應與預期字串完全相同。', '欄寬剛好等於內容長度，以及 0 與負數，都不應多出或缺少字元。', '執行期才取得的錯誤格式字串，應拋出 std::format_error，而不是輸出亂碼。'], code: c`#include <cassert>
#include <format>
#include <iostream>
#include <string>

int main() {
    assert(std::format("{:.2f}", 25.5) == "25.50");
    assert(std::format("{:3}", 123) == "123");
    assert(std::format("{:+d} {:+d}", 0, -4) == "+0 -4");
    bool failed = false;
    std::string bad = "{:d}", text = "abc";
    try {
        (void)std::vformat(bad, std::make_format_args(text));
    } catch (const std::format_error&) {
        failed = true;
    }
    assert(failed);
    std::cout << "toolchain ok\n";
}`, debug: '先用 g++ --version 與印出 __cplusplus 確認環境。C++ 的樣板錯誤訊息很長，從第一個 error 開始看，再找最後一個指向「自己檔案」的行號，通常就是真正的呼叫點。連結錯誤則把符號貼給 c++filt 還原。', quiz: ['面對很長的樣板錯誤訊息，應先看哪裡？', ['最後一行', '第一個 error，以及指向自己程式碼的行號', '標準函式庫的原始碼', '警告數量'], 1, '後面多是同一錯誤的展開過程；自己檔案的行號指出是哪個呼叫不符合要求。'] }
  },
  raii: {
    why: 'RAII 的意思是「把資源交給物件管理」：建構子取得資源，解構子釋放資源。C++ 保證區域物件離開作用域時一定執行解構子，不論是正常結束、提早 return，還是拋出例外。因此不需要像 C 那樣在每條路徑手動清理。\n\n解構順序與建構順序相反，後取得的先釋放，正好符合資源的相依關係。標準函式庫已提供大部分工具：檔案用 fstream、鎖用 lock_guard、記憶體用 vector 或 unique_ptr。只有遇到 C API 的資源時，才需要自己包一層。',
    code: c`#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>

class Guard {
    std::string name_;
public:
    explicit Guard(std::string name) : name_(std::move(name)) { std::cout << "+" << name_ << '\n'; }
    ~Guard() { std::cout << "-" << name_ << '\n'; }
    Guard(const Guard&) = delete;
    Guard& operator=(const Guard&) = delete;
};

void work(bool fail) {
    Guard file("file");
    Guard lock("lock");
    if (fail) throw std::runtime_error("disk full");
    std::cout << "work\n";
}

int main() {
    work(false);
    try { work(true); }
    catch (const std::exception& e) { std::cout << "caught " << e.what() << '\n'; }
}`,
    out: '+file\n+lock\nwork\n-lock\n-file\n+file\n+lock\n-lock\n-file\ncaught disk full',
    walk: ['即使第二次 work 拋出例外，lock 與 file 仍依相反順序釋放。', '注意 caught 印在釋放之後：堆疊會先展開（stack unwinding），才進入 catch。', '禁止複製是必要的，否則兩個物件會各釋放同一份資源一次。'],
    traps: [['寫成 std::lock_guard<std::mutex>{m};', '沒有變數名稱，是暫時物件，該行結束就解鎖。必須命名：std::lock_guard lock{m};。'], ['讓解構子拋出例外', '若正好在展開堆疊，程式會直接 terminate。解構子內要自行處理錯誤；需要回報的關閉動作，另外提供 close()。']],
    task: ['寫 FileCloser，讓 std::unique_ptr<std::FILE, FileCloser> 在離開作用域時呼叫 std::fclose。', c`struct FileCloser {
    void operator()(std::FILE* file) const noexcept { std::fclose(file); }
};
using File = std::unique_ptr<std::FILE, FileCloser>;`, ['operator()(std::FILE*', 'std::fclose(', 'std::unique_ptr<std::FILE, FileCloser>'], 'unique_ptr 只在指標不為空時才呼叫 deleter，因此不必檢查 nullptr。'],
    quiz: ['同一作用域依序建立 A、B、C 三個物件，離開時的解構順序是什麼？', ['A、B、C', '不固定', 'C、B、A', '同時解構'], 2, '區域物件依建構的相反順序解構，後建立的物件可安全依賴先建立的。'],
    test: { cases: ['正常離開作用域後，資源計數應回到 0。', '在兩個資源之間拋出例外，只有已建構的那個需要釋放，計數仍應為 0。', '型別若可複製就會重複釋放，因此用 static_assert 確認不可複製。'], code: c`#include <cassert>
#include <iostream>
#include <stdexcept>
#include <type_traits>

int live = 0;
struct Resource {
    explicit Resource(bool fail = false) {
        if (fail) throw std::runtime_error("open failed");
        ++live;
    }
    ~Resource() { --live; }
    Resource(const Resource&) = delete;
    Resource& operator=(const Resource&) = delete;
};
static_assert(!std::is_copy_constructible_v<Resource>);

int main() {
    { Resource a; assert(live == 1); }
    assert(live == 0);
    try {
        Resource a;
        Resource b(true);
        assert(false);
    } catch (const std::runtime_error&) {}
    assert(live == 0);
    std::cout << "raii ok\n";
}`, debug: '懷疑資源沒有釋放時，在建構子與解構子印出 this 位址，兩者應一一配對。若解構次數比建構多，通常是被複製了；若太早釋放，找找有沒有忘了命名的暫時物件。', quiz: ['建構子中途拋出例外時，該物件的解構子會執行嗎？', ['會', '不會，但已建構完成的成員會被解構', '不一定，看編譯器', '會執行兩次'], 1, '物件尚未建構完成，所以解構子不執行；這也是每個資源都應各自由成員物件管理的原因。'] }
  },
  'references-const': {
    why: 'reference 是既有物件的別名，宣告時就必須綁定，之後不能改綁。它不是「比較安全的指標」：若原物件消失，reference 一樣會懸空。\n\n參數怎麼選有簡單的規則：小型值（int、double、指標）直接傳值；只讀取的大型物件用 const T&；只讀取的字串用 std::string_view；要修改呼叫端物件才用 T&；函式要保存一份時，傳值再 std::move。const 是給讀者與編譯器的承諾，成員函式不改變物件狀態時也應標上 const，這樣 const 物件才能呼叫。',
    code: c`#include <iostream>
#include <string>
#include <string_view>
#include <utility>

class Course {
    std::string title_;
public:
    explicit Course(std::string title) : title_(std::move(title)) {}
    const std::string& title() const { return title_; }
    void rename(std::string_view title) { title_ = title; }
};

std::string_view trim(std::string_view s) {
    while (!s.empty() && s.front() == ' ') s.remove_prefix(1);
    while (!s.empty() && s.back() == ' ') s.remove_suffix(1);
    return s;
}

int main() {
    Course course("C++");
    const Course& view = course;
    course.rename("Modern C++");
    std::cout << view.title() << '\n';
    std::cout << '[' << trim("  hi  ") << "]\n";
}`,
    out: 'Modern C++\n[hi]',
    walk: ['view 是 course 的別名，所以看得到改名後的結果；const 只限制「不能透過 view 修改」。', 'title() 後面的 const 讓 const Course 也能呼叫它，並回傳 reference 避免複製。', 'string_view 只記錄位址與長度，trim 移動範圍就好，不必配置新字串。'],
    traps: [['回傳區域變數的 const T& 或 string_view', '函式結束後資料已消失。回傳新建立的內容時，直接回傳 std::string 即可。'], ['auto item = container.front(); 以為是別名', 'auto 會去掉 reference 而複製一份。需要別名時寫 auto& 或 const auto&。']],
    task: ['寫 longest(std::string_view a, std::string_view b)，回傳較長的一個；一樣長時回傳 a。', c`std::string_view longest(std::string_view a, std::string_view b) {
    return b.size() > a.size() ? b : a;
}`, ['std::string_view a', '.size()'], '一樣長時要回傳 a，所以條件用 b 嚴格大於 a。'],
    quiz: ['函式只讀取一個大型 std::vector，參數最適合怎麼寫？', ['std::vector<int> v', 'std::vector<int>* v', 'std::vector<int>& v', 'const std::vector<int>& v'], 3, 'const reference 不複製，也清楚承諾不會修改。'],
    test: { cases: ['經由 reference 修改，原物件應跟著改變。', 'trim 處理全空白與空字串，應回傳空的結果且不越界。', 'auto 取得的是複本，修改它不應影響容器內的元素。'], code: c`#include <cassert>
#include <iostream>
#include <string_view>
#include <vector>

std::string_view trim(std::string_view s) {
    while (!s.empty() && s.front() == ' ') s.remove_prefix(1);
    while (!s.empty() && s.back() == ' ') s.remove_suffix(1);
    return s;
}

int main() {
    std::vector<int> v{1, 2};
    auto copy = v.front();
    copy = 9;
    assert(copy == 9 && v.front() == 1);
    auto& alias = v.front();
    alias = 9;
    assert(v.front() == 9);
    assert(trim("   ").empty() && trim("").empty());
    assert(trim(" a b ") == "a b");
    std::cout << "references ok\n";
}`, debug: '懷疑是複本時，比較兩者的位址（&copy 與 &v.front()）。字串內容偶爾變成亂碼，多半是 string_view 或 reference 活得比原資料久；用 AddressSanitizer 會回報 stack-use-after-scope 或 heap-use-after-free。', quiz: ['std::string_view s = std::string("tmp"); 之後使用 s 有什麼問題？', ['沒有問題', '只是比較慢', 's 會自動複製內容', '暫時字串在該行結束就銷毀，s 懸空'], 3, 'string_view 不擁有資料，不能綁定即將銷毀的暫時字串。'] }
  },
  'classes-special': {
    why: '編譯器可替類別自動產生解構、複製、移動共五個特殊成員函式。若成員都是 vector、string、unique_ptr 這類會自己管理資源的型別，自動產生的版本就是對的，你一個都不必寫，稱為 Rule of Zero。\n\n只有直接管理原始資源時才需要自己寫，而且寫了其中一個通常就五個都要考慮，稱為 Rule of Five。另外，類別的重點是維持「不變量」：把欄位設為 private，讓建構子與成員函式確保狀態永遠合法，例如分數一定在 0 到 100 之間。',
    code: c`#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

class ScoreBook {
    std::string owner_;
    std::vector<int> scores_;
public:
    explicit ScoreBook(std::string owner) : owner_(std::move(owner)) {}
    void add(int score) {
        if (score < 0 || score > 100) throw std::out_of_range("score");
        scores_.push_back(score);
    }
    [[nodiscard]] std::size_t size() const { return scores_.size(); }
    [[nodiscard]] const std::string& owner() const { return owner_; }
};

int main() {
    ScoreBook amy("Amy");
    amy.add(90);
    ScoreBook copy = amy;
    copy.add(80);
    std::cout << amy.size() << ' ' << copy.size() << '\n';
    ScoreBook moved = std::move(copy);
    std::cout << moved.owner() << ' ' << moved.size() << '\n';
    try { amy.add(101); }
    catch (const std::out_of_range&) { std::cout << "rejected " << amy.size() << '\n'; }
}`,
    out: '1 2\nAmy 2\nrejected 1',
    walk: ['沒有寫任何特殊成員函式，複製與移動就已正確：vector 會複製內容，兩本互不影響。', 'explicit 防止字串被悄悄轉成 ScoreBook。', '先檢查再修改，所以 add 失敗時物件仍維持原狀。'],
    traps: [['類別內放 new 出來的裸指標，只寫了解構子', '預設複製只複製指標，兩個物件會重複釋放。改用 vector 或 unique_ptr，回到 Rule of Zero。'], ['成員初始化列表的順序與宣告順序不同', '實際依「宣告順序」初始化，可能讀到尚未初始化的成員。兩者保持一致，並開啟 -Wreorder。']],
    task: ['寫 class Percent：建構子接收 int，超出 0～100 時拋出 std::out_of_range；提供 value() const。', c`class Percent {
    int value_;
public:
    explicit Percent(int value) : value_(value) {
        if (value < 0 || value > 100) throw std::out_of_range("percent");
    }
    [[nodiscard]] int value() const { return value_; }
};`, ['explicit Percent(int', 'std::out_of_range', 'value() const'], '在建構子檢查，之後只要物件存在就一定合法。'],
    quiz: ['類別只有 std::string 與 std::vector 成員，應自己寫哪些特殊成員函式？', ['五個都要寫', '通常都不必寫', '只寫解構子', '只寫複製建構子'], 1, '成員各自會正確管理資源，自動產生的版本就足夠。'],
    test: { cases: ['複製後修改複本，原物件不應改變。', '移動後的新物件應擁有全部內容，舊物件仍可安全解構或重新指派。', '加入非法分數應拋出例外，而且原有資料完全不變。'], code: c`#include <cassert>
#include <iostream>
#include <stdexcept>
#include <utility>
#include <vector>

class Scores {
    std::vector<int> v_;
public:
    void add(int s) { if (s < 0 || s > 100) throw std::out_of_range("score"); v_.push_back(s); }
    std::size_t size() const { return v_.size(); }
};

int main() {
    Scores a;
    a.add(0);
    a.add(100);
    Scores b = a;
    b.add(50);
    assert(a.size() == 2 && b.size() == 3);
    Scores m = std::move(b);
    assert(m.size() == 3);
    b = a;
    assert(b.size() == 2);
    bool thrown = false;
    try { a.add(-1); } catch (const std::out_of_range&) { thrown = true; }
    assert(thrown && a.size() == 2);
    std::cout << "class ok\n";
}`, debug: '出現 double free 時，找出含有裸指標或 handle 的類別，查看是否被複製。可暫時把複製建構子標成 = delete，編譯器就會列出每一個發生複製的位置，很快就能找到意外的那一次。', quiz: ['想找出類別在哪裡被意外複製，最快的方法是什麼？', ['把所有變數改成全域', '逐行閱讀整個專案', '暫時將複製建構子設為 = delete，讓編譯器指出', '把物件改大'], 2, '所有需要複製的地方都會變成編譯錯誤，位置一目了然。'] }
  },
  'templates-concepts': {
    why: '樣板讓你寫一份程式碼，由編譯器依實際型別產生對應版本，所以沒有執行期成本。因為使用時才產生，樣板的定義通常要放在標頭檔。\n\n傳統樣板的缺點是需求藏在實作裡，型別不符時錯誤訊息很難懂。C++20 的 concept 把需求寫在介面上，例如 std::totally_ordered 表示可以比較大小。不符合時，編譯器會直接說缺少哪一項能力，也能依 concept 挑選不同的多載。原則是只要求真正用到的能力，限制過多反而降低可用性。',
    code: c`#include <concepts>
#include <iostream>
#include <string>

template <std::totally_ordered T>
const T& larger(const T& a, const T& b) { return a < b ? b : a; }

template <typename T>
concept Shape = requires(const T& s) {
    { s.area() } -> std::convertible_to<double>;
};

struct Square { double side; double area() const { return side * side; } };

void describe(const Shape auto& shape) { std::cout << "area " << shape.area() << '\n'; }
void describe(std::integral auto n) { std::cout << "integer " << n << '\n'; }

int main() {
    std::cout << larger(3, 7) << ' ' << larger(std::string("pear"), std::string("apple")) << '\n';
    describe(Square{3});
    describe(42);
    static_assert(!Shape<int>);
}`,
    out: '7 pear\narea 9\ninteger 42',
    walk: ['larger 會為 int 與 std::string 各產生一份程式碼。', 'Shape 要求型別有 area()，且結果能轉成 double；Square 不必繼承任何東西就符合。', '兩個 describe 靠不同的 concept 區分，編譯器自動選擇。', 'static_assert 可在編譯期測試 concept 是否如預期接受或拒絕型別。'],
    traps: [['larger(3, 4.5) 編譯失敗，就把限制拿掉', '兩個參數推導出不同的 T。請明確寫 larger<double>(3, 4.5)，或先統一型別。'], ['把樣板函式的實作放在 .cpp', '其他檔案使用時看不到定義，會出現 undefined reference。請把定義放在標頭。']],
    task: ['寫受 std::integral 限制的樣板 is_even(T value)，回傳是否為偶數，並標為 constexpr。', c`template <std::integral T>
constexpr bool is_even(T value) {
    return value % 2 == 0;
}`, ['std::integral T', 'constexpr bool', '% 2 == 0'], '把 concept 名稱放在 typename 的位置即可。'],
    quiz: ['使用 concept 的主要好處是什麼？', ['讓程式執行時更快', '讓樣板可以放在 .cpp', '在介面上說明型別需求，並得到清楚的編譯錯誤', '取代所有虛擬函式'], 2, 'concept 是編譯期的約束，改善的是可讀性、多載選擇與錯誤訊息。'],
    test: { cases: ['以 int 與 std::string 呼叫，都應得到正確結果。', '兩個值相等時應回傳第一個，可用位址確認。', '以 static_assert 確認不可比較的型別會被拒絕，不必等到執行。'], code: c`#include <cassert>
#include <concepts>
#include <iostream>
#include <string>

template <std::totally_ordered T>
const T& larger(const T& a, const T& b) { return a < b ? b : a; }

struct NoCompare {};
template <typename T>
concept CanLarger = requires(const T& x) { larger(x, x); };
static_assert(CanLarger<int> && CanLarger<std::string>);
static_assert(!CanLarger<NoCompare>);

int main() {
    assert(larger(3, 7) == 7);
    assert(larger(std::string("b"), std::string("a")) == "b");
    int x = 5, y = 5;
    assert(&larger(x, y) == &x);
    std::cout << "templates ok\n";
}`, debug: '錯誤訊息中找「constraints not satisfied」與「because」，它會指出缺少的運算。若看不懂推導出的型別，故意寫 static_assert(std::is_same_v<T, void>)，或宣告未定義的 template<class> struct Show; Show<T> x;，編譯器就會把 T 的實際型別印在錯誤裡。', quiz: ['要驗證「某型別不應被接受」，最適合用什麼？', ['在 main 裡呼叫看看', 'static_assert(!Concept<型別>)', 'try／catch', '寫註解提醒'], 1, '不被接受的呼叫本來就無法編譯，只能以編譯期的否定斷言測試。'] }
  },
  'stl-containers': {
    why: '不確定該用哪個容器時，先用 std::vector。它的資料連續，CPU 快取效率高，走訪幾乎總是最快。其他容器是為特定需求準備：依鍵查找用 unordered_map（平均常數時間、無順序）或 map（對數時間、依鍵排序）；兩端都要增減用 deque；需要唯一值用 set。\n\n另一個選擇依據是失效規則。vector 擴充時會搬移所有元素，舊的指標、reference、iterator 全部失效；unordered_map 重新雜湊時 iterator 失效，但指向元素的 reference 仍有效。能先估計數量，就用 reserve 一次配置好。',
    code: c`#include <iostream>
#include <map>
#include <string>
#include <unordered_map>
#include <vector>

int main() {
    std::vector<std::string> words{"tea", "milk", "tea", "egg", "tea"};
    std::unordered_map<std::string, int> count;
    count.reserve(words.size());
    for (const auto& word : words) ++count[word];

    std::map<std::string, int> sorted(count.begin(), count.end());
    for (const auto& [word, n] : sorted) std::cout << word << '=' << n << ' ';
    std::cout << '\n';

    if (auto it = count.find("milk"); it != count.end()) std::cout << it->second << '\n';
    std::cout << count.contains("juice") << ' ' << count.size() << '\n';
    std::erase_if(words, [](const std::string& w) { return w == "tea"; });
    std::cout << words.size() << '\n';
}`,
    out: 'egg=1 milk=1 tea=3 \n1\n0 3\n2',
    walk: ['++count[word]：鍵不存在時 [] 會自動建立並設為 0，很適合計數。', 'unordered_map 沒有固定順序，需要排序輸出時再轉成 map。', '只想查詢就用 find 或 contains，它們不會新增元素。', 'std::erase_if 一次完成刪除，避免手動處理失效的 iterator。'],
    traps: [['用 count["juice"] 判斷鍵是否存在', '會悄悄新增一筆值為 0 的資料。查詢請用 contains 或 find。'], ['在 range-for 中對同一個 vector push_back 或 erase', 'iterator 失效，行為未定義。先收集要改的項目，或使用 std::erase_if。']],
    task: ['寫 has_duplicate(const std::vector<int>& values)，用 std::unordered_set 判斷是否有重複值。', c`bool has_duplicate(const std::vector<int>& values) {
    std::unordered_set<int> seen;
    for (int value : values) {
        if (!seen.insert(value).second) return true;
    }
    return false;
}`, ['std::unordered_set<int>', '.insert(', '.second'], 'insert 回傳 pair，second 為 false 表示該值原本就存在。'],
    quiz: ['資料多數時間在走訪、只從尾端加入，應選哪個容器？', ['std::list', 'std::map', 'std::vector', 'std::set'], 2, '連續記憶體的走訪最有效率，尾端加入也是攤銷常數時間。'],
    test: { cases: ['重複三次的字，計數應為 3。', '空輸入應得到空的結果。', '查詢不存在的鍵之後，size 必須不變，用來抓出誤用 [] 的錯誤。'], code: c`#include <cassert>
#include <iostream>
#include <string>
#include <unordered_map>
#include <vector>

using Counts = std::unordered_map<std::string, int>;
Counts count_words(const std::vector<std::string>& words) {
    Counts result;
    for (const auto& w : words) ++result[w];
    return result;
}
int lookup(const Counts& counts, const std::string& key) {
    auto it = counts.find(key);
    return it == counts.end() ? 0 : it->second;
}

int main() {
    auto counts = count_words({"tea", "egg", "tea", "tea"});
    assert(lookup(counts, "tea") == 3);
    assert(lookup(counts, "juice") == 0);
    assert(counts.size() == 2);
    assert(count_words({}).empty());
    std::cout << "containers ok\n";
}`, debug: '偶發當機先懷疑 iterator 或 reference 失效。GCC 加上 -D_GLIBCXX_DEBUG 會在使用失效 iterator 時立即停下。若是效能問題，先記錄容器大小與 capacity 變化，看是否反覆擴充而缺少 reserve。', quiz: ['對 const std::unordered_map 為什麼不能使用 []？', ['[] 找不到鍵時會新增元素，需要修改容器', '[] 只能用整數', '因為它沒有排序', '這是編譯器的錯誤'], 0, 'const 容器不可修改，因此只能使用 at、find 或 contains。'] }
  },
  'iterators-ranges': {
    why: 'iterator 是「位置」的抽象，begin 指向第一個元素，end 指向最後一個的下一格，兩者構成左閉右開的範圍。range 把這一對包成一個物件，讓演算法可直接接受整個容器。\n\nview 是惰性的 range：filter、transform 只記錄「要怎麼做」，走訪時才逐一計算，因此不會產生中間容器，也能處理無限序列。代價是 view 通常不擁有資料，底層容器銷毀後就懸空；每次走訪也會重新計算一遍。需要保存結果時，用 std::ranges::to（C++23）或自行放進 vector。',
    code: c`#include <iostream>
#include <ranges>
#include <string>
#include <vector>

struct User { std::string name; int age; };

int main() {
    std::vector<User> users{{"Amy", 14}, {"Bob", 11}, {"Cat", 15}, {"Dan", 13}};
    auto teens = users
        | std::views::filter([](const User& u) { return u.age >= 13; })
        | std::views::transform(&User::name)
        | std::views::take(2);
    for (const auto& name : teens) std::cout << name << ' ';
    std::cout << '\n';

    for (int n : std::views::iota(1) | std::views::transform([](int x) { return x * x; }) | std::views::take(5))
        std::cout << n << ' ';
    std::cout << '\n';
}`,
    out: 'Amy Cat \n1 4 9 16 25 ',
    walk: ['管線由左到右閱讀：先篩選年齡，再取出名字，最後只留兩個。', '因為是惰性計算，取得兩筆後就停止，Dan 完全不會被檢查。', 'std::views::iota(1) 是無限序列，搭配 take 才能結束。', 'transform 可直接接受成員指標 &User::name，不必寫 lambda。'],
    traps: [['從函式回傳以區域 vector 建立的 view', 'vector 已銷毀，view 懸空。應回傳 vector 本身，或由呼叫端持有資料。'], ['在 filter 的條件函式中修改外部狀態', '走訪次數與時機不固定，結果難以預測。條件函式應只依輸入判斷。']],
    task: ['寫 sum_even_squares(const std::vector<int>& v)，用 filter 與 transform 取偶數平方並加總。', c`int sum_even_squares(const std::vector<int>& v) {
    int total = 0;
    for (int n : v | std::views::filter([](int x) { return x % 2 == 0; })
                   | std::views::transform([](int x) { return x * x; })) total += n;
    return total;
}`, ['std::views::filter', 'std::views::transform', '% 2 == 0'], '先篩選再平方，最後用一般迴圈加總即可。'],
    quiz: ['建立 filter view 的那一行會做什麼？', ['立刻檢查所有元素並複製', '排序元素', '只記錄來源與條件，走訪時才計算', '修改原本的容器'], 2, 'view 是惰性的，建立成本很低，計算延後到走訪時。'],
    test: { cases: ['混合奇偶數，應只留下偶數並保持原順序。', '空容器與完全沒有符合的元素，結果都應為空。', '計算條件函式的呼叫次數，確認 take 之後沒有多做工作，證明是惰性計算。'], code: c`#include <cassert>
#include <iostream>
#include <ranges>
#include <vector>

template <std::ranges::input_range R>
std::vector<int> collect(R&& range) {
    std::vector<int> out;
    for (int n : range) out.push_back(n);
    return out;
}

int main() {
    auto even = std::views::filter([](int n) { return n % 2 == 0; });
    std::vector<int> v{1, 2, 3, 4}, none{1, 3}, empty;
    assert((collect(v | even) == std::vector<int>{2, 4}));
    assert(collect(none | even).empty() && collect(empty | even).empty());
    int calls = 0;
    auto counted = v | std::views::transform([&](int n) { ++calls; return n; }) | std::views::take(1);
    assert(calls == 0);
    assert(collect(counted).size() == 1 && calls == 1);
    std::cout << "ranges ok\n";
}`, debug: '管線結果不對時，從最左邊開始，一次只接一段，並用迴圈印出內容，就能找出哪一段出錯。若內容是亂碼，檢查來源是否為暫時物件；若效能異常，確認昂貴的 transform 是否放在 filter 之前而重複計算。', quiz: ['為什麼 calls 在走訪之前是 0？', ['lambda 沒有被編譯', 'take(1) 把它移除', 'calls 是複本', 'view 尚未走訪，還沒有執行任何轉換'], 3, '建立管線只是描述步驟，直到 collect 走訪才呼叫 lambda。'] }
  },
  'algorithms-lambdas': {
    why: '看到 std::ranges::sort 或 count_if，讀者立刻知道目的；同樣的事寫成迴圈，就得逐行推敲。標準演算法也經過充分測試，能避免常見的邊界錯誤。C++20 的 ranges 版本可直接傳入容器，還能用投影（projection）指定依哪個欄位比較。\n\nlambda 是就地撰寫的函式物件。中括號決定如何取得外部變數：[x] 複製、[&x] 借用。原則是只捕捉需要的變數；若 lambda 會存起來稍後執行，就不要用 [&]，否則外部變數消失後就懸空。',
    code: c`#include <algorithm>
#include <iostream>
#include <numeric>
#include <string>
#include <vector>

struct Student { std::string name; int score; };

int main() {
    std::vector<Student> list{{"Amy", 80}, {"Bob", 95}, {"Cat", 80}, {"Dan", 50}};
    std::ranges::stable_sort(list, std::greater{}, &Student::score);
    for (const auto& s : list) std::cout << s.name << ' ';
    std::cout << '\n';

    int pass = 60;
    auto passed = std::ranges::count_if(list, [pass](const Student& s) { return s.score >= pass; });
    int total = std::accumulate(list.begin(), list.end(), 0,
        [](int sum, const Student& s) { return sum + s.score; });
    std::cout << passed << ' ' << total << '\n';

    auto it = std::ranges::find(list, "Cat", &Student::name);
    if (it != list.end()) std::cout << it->name << ' ' << it->score << '\n';
}`,
    out: 'Bob Amy Cat Dan \n3 305\nCat 80',
    walk: ['投影 &Student::score 表示「用分數比較」，std::greater 代表由大到小。', 'stable_sort 保留同分者的原順序，因此 Amy 仍在 Cat 之前；一般 sort 不保證。', 'accumulate 的第三個參數決定累加型別：初始值寫 0 就是 int，加總小數時要寫 0.0。', 'find 找不到時回傳 end()，使用前一定要檢查。'],
    traps: [['比較函式寫成 a.score <= b.score', '違反嚴格弱序（相等時必須為 false），sort 可能越界當機。只能用 < 或 >。'], ['std::accumulate(v.begin(), v.end(), 0) 加總 double', '每一步都轉成 int 而捨去小數。初始值請用 0.0。']],
    task: ['寫 all_passed(const std::vector<int>& scores, int pass)，用 std::ranges::all_of 判斷是否全部及格。', c`bool all_passed(const std::vector<int>& scores, int pass) {
    return std::ranges::all_of(scores, [pass](int score) { return score >= pass; });
}`, ['std::ranges::all_of(', '[pass]', '>= pass'], '用 [pass] 複製門檻；空的容器會得到 true。'],
    quiz: ['lambda 會存進成員變數、稍後才執行，應避免哪種寫法？', ['[value]', '[]', '[&]', '[value = std::move(value)]'], 2, '[&] 借用區域變數，等到執行時它們可能已經消失。'],
    test: { cases: ['排序後應由大到小，且元素個數不變。', '同分者應維持原本的先後順序，確認使用了 stable_sort。', '空容器的 all_of 為 true、count_if 為 0，確認程式能接受這個定義。'], code: c`#include <algorithm>
#include <cassert>
#include <iostream>
#include <utility>
#include <vector>

using Item = std::pair<char, int>;

int main() {
    std::vector<Item> v{{'a', 1}, {'b', 2}, {'c', 1}, {'d', 2}};
    std::ranges::stable_sort(v, std::greater{}, &Item::second);
    assert((v == std::vector<Item>{{'b', 2}, {'d', 2}, {'a', 1}, {'c', 1}}));
    std::vector<int> empty;
    auto positive = [](int n) { return n > 0; };
    assert(std::ranges::all_of(empty, positive));
    assert(std::ranges::count_if(empty, positive) == 0);
    assert(std::ranges::find(empty, 1) == empty.end());
    std::cout << "algorithms ok\n";
}`, debug: 'sort 當機或結果混亂時，先檢查比較函式：同一元素與自己比較必須為 false，且 a<b 與 b<a 不能同時成立。GCC 加上 -D_GLIBCXX_DEBUG 會主動檢查並回報 irreflexive 錯誤。', quiz: ['比較函式傳入兩個相同的值，必須回傳什麼？', ['true', '任意值', '拋出例外', 'false'], 3, '嚴格弱序要求元素不能小於自己，否則演算法的前提就不成立。'] }
  },
  'smart-pointers': {
    why: '智慧指標把「誰負責釋放」寫進型別。unique_ptr 代表唯一擁有者，成本和裸指標相同，應是預設選擇；移動它就是轉交擁有權。shared_ptr 用參考計數讓多方共同擁有，最後一個消失時才釋放，計數需要不可分割的運算，成本較高。\n\n兩個物件用 shared_ptr 互相指向，計數永遠不會歸零，就會洩漏。把其中一個方向改成 weak_ptr，它不增加計數，使用時以 lock() 取得暫時的擁有權。只是「借用」物件的函式，不需要智慧指標參數，直接用 reference 或裸指標即可。',
    code: c`#include <iostream>
#include <memory>
#include <string>
#include <utility>
#include <vector>

struct Node {
    std::string name;
    std::vector<std::shared_ptr<Node>> children;
    std::weak_ptr<Node> parent;
    explicit Node(std::string n) : name(std::move(n)) {}
    ~Node() { std::cout << "~" << name << '\n'; }
};

void print(const Node& node) { std::cout << node.name << '\n'; }

int main() {
    auto draft = std::make_unique<Node>("draft");
    auto owner = std::move(draft);
    std::cout << (draft == nullptr) << '\n';
    print(*owner);

    auto root = std::make_shared<Node>("root");
    auto leaf = std::make_shared<Node>("leaf");
    leaf->parent = root;
    root->children.push_back(leaf);
    std::cout << root.use_count() << ' ' << leaf.use_count() << '\n';
    if (auto parent = leaf->parent.lock()) std::cout << "parent " << parent->name << '\n';
}`,
    out: '1\ndraft\n1 2\nparent root\n~root\n~leaf\n~draft',
    walk: ['移動之後 draft 變成空指標，擁有權在 owner 手上。', 'print 只讀取物件，所以收 const Node&，不必知道它由誰擁有。', 'root 的計數是 1，因為 leaf 用 weak_ptr 指回去，不算擁有者。', '結尾三個解構子都有執行；若 parent 是 shared_ptr，root 與 leaf 就永遠不會釋放。'],
    traps: [['用同一個裸指標建立兩個 shared_ptr', '會產生兩份計數並釋放兩次。使用 make_shared，再複製 shared_ptr 本身。'], ['所有參數都用 shared_ptr 傳值', '每次呼叫都增減計數，也讓擁有權不清楚。只借用時改用 const T&。']],
    task: ['定義 struct Service（虛擬函式 int run()），寫 make_service() 回傳 std::unique_ptr<Service>，實作類別 run 回傳 1。', c`struct Service { virtual ~Service() = default; virtual int run() = 0; };
struct RealService : Service { int run() override { return 1; } };
std::unique_ptr<Service> make_service() {
    return std::make_unique<RealService>();
}`, ['virtual ~Service() = default', 'override', 'std::make_unique<RealService>()'], '以基底指標釋放衍生物件，基底必須有虛擬解構子。'],
    quiz: ['樹狀結構中，父節點擁有子節點，子節點要指回父節點，應使用什麼？', ['shared_ptr', 'unique_ptr', 'weak_ptr 或裸指標', '再 new 一個父節點'], 2, '指回去的方向不應擁有對方，否則形成循環而無法釋放。'],
    test: { cases: ['擁有者離開作用域後，存活物件數應回到 0。', 'weak_ptr 在物件釋放後，lock() 應得到空指標，而不是懸空位址。', '建立父子互相連結的結構，離開後計數仍應為 0，用來抓出循環參考。'], code: c`#include <cassert>
#include <iostream>
#include <memory>

int live = 0;
struct Node {
    std::shared_ptr<Node> child;
    std::weak_ptr<Node> parent;
    Node() { ++live; }
    ~Node() { --live; }
};

int main() {
    std::weak_ptr<Node> watch;
    {
        auto parent = std::make_shared<Node>();
        parent->child = std::make_shared<Node>();
        parent->child->parent = parent;
        watch = parent;
        assert(live == 2 && parent.use_count() == 1);
        assert(watch.lock() != nullptr);
    }
    assert(live == 0);
    assert(watch.lock() == nullptr);
    std::cout << "ownership ok\n";
}`, debug: '懷疑洩漏時，用 AddressSanitizer（Linux 會同時檢查洩漏）看是哪裡配置的。若來源是 make_shared，印出 use_count，並畫出誰指向誰；只要箭頭能繞一圈回到自己，就把其中一段改成 weak_ptr。', quiz: ['為什麼用「存活物件數」測試，比檢查 use_count 更可靠？', ['use_count 不能編譯', '它直接驗證解構子真的執行，涵蓋所有洩漏原因', '這樣執行比較快', 'use_count 永遠是 1'], 1, '最終關心的是物件有沒有釋放；計數只是其中一項線索。'] }
  },
  'errors-cpp': {
    why: 'C++ 有兩種主要的錯誤傳遞方式。例外適合「很少發生，而且當下無法處理」的失敗，例如記憶體不足或設定檔損壞；它會自動往上傳，途中的 RAII 物件都會正確清理。std::expected<T, E>（C++23）適合「預期之中」的失敗，例如使用者輸入格式錯誤，它把可能失敗寫進回傳型別，呼叫端很難忽略。\n\n無論用哪一種，都要說清楚失敗後物件的狀態。常見的強保證是「不是完全成功，就是完全沒變」。解構子、移動函式與 swap 則應標為 noexcept，標準容器會依賴這個承諾。',
    code: c`#include <charconv>
#include <expected>
#include <iostream>
#include <string>
#include <string_view>

enum class ParseError { empty, not_number, out_of_range };

std::expected<int, ParseError> parse_score(std::string_view text) {
    if (text.empty()) return std::unexpected(ParseError::empty);
    int value = 0;
    auto [end, error] = std::from_chars(text.data(), text.data() + text.size(), value);
    if (error != std::errc{} || end != text.data() + text.size())
        return std::unexpected(ParseError::not_number);
    if (value < 0 || value > 100) return std::unexpected(ParseError::out_of_range);
    return value;
}

int main() {
    for (std::string_view text : {"88", "", "9x", "101"}) {
        auto score = parse_score(text);
        if (score) std::cout << "ok " << *score << '\n';
        else std::cout << "error " << static_cast<int>(score.error()) << '\n';
    }
    std::cout << parse_score("abc").value_or(0) << '\n';
}`,
    out: 'ok 88\nerror 0\nerror 1\nerror 2\n0',
    walk: ['回傳型別就寫明「得到 int，或得到 ParseError」，不必查文件才知道會失敗。', 'from_chars 不受地區設定影響、不配置記憶體；end 沒有走到結尾代表有多餘字元。', '先檢查 if (score) 再使用 *score；未檢查就解參照空的 expected 是未定義行為。', 'value_or 適合有合理預設值的情況。'],
    traps: [['catch (std::exception e) 以值接住', '會切掉衍生類別的資訊。一律寫 catch (const std::exception& e)。'], ['catch (...) {} 吞掉所有錯誤', '問題會在更遠的地方爆發。至少記錄並重新 throw;，或只捕捉能處理的型別。']],
    task: ['寫 safe_divide(int a, int b)，回傳 std::expected<int, std::string>；b 為 0 時錯誤內容為 "divide by zero"。', c`std::expected<int, std::string> safe_divide(int a, int b) {
    if (b == 0) return std::unexpected("divide by zero");
    return a / b;
}`, ['std::expected<int, std::string>', 'std::unexpected(', 'b == 0'], '成功時直接 return 數值，失敗時用 std::unexpected 包裝。'],
    quiz: ['使用者在表單輸入了非數字，最適合怎麼回報？', ['直接結束程式', '回傳 expected 或 optional，讓呼叫端顯示提示', '拋出例外且不捕捉', '回傳 0 並忽略'], 1, '輸入錯誤是正常流程的一部分，應以一般回傳值處理。'],
    test: { cases: ['"88" 應成功並得到 88。', '"0" 與 "100" 在範圍邊界上，應成功。', '空字串、"9x"、"101" 應分別得到三種不同的錯誤，不可混為一談。'], code: c`#include <cassert>
#include <charconv>
#include <expected>
#include <iostream>
#include <string_view>

enum class E { empty, format, range };
std::expected<int, E> parse(std::string_view s) {
    if (s.empty()) return std::unexpected(E::empty);
    int v = 0;
    auto [p, ec] = std::from_chars(s.data(), s.data() + s.size(), v);
    if (ec != std::errc{} || p != s.data() + s.size()) return std::unexpected(E::format);
    if (v < 0 || v > 100) return std::unexpected(E::range);
    return v;
}

int main() {
    assert(parse("88") == 88);
    assert(parse("0") == 0 && parse("100") == 100);
    assert(parse("").error() == E::empty);
    assert(parse("9x").error() == E::format);
    assert(parse("101").error() == E::range && parse("-1").error() == E::range);
    std::cout << "errors ok\n";
}`, debug: '不知道例外從哪裡來時，在 gdb 輸入 catch throw 再 run，程式會停在拋出的那一刻，用 bt 就能看到完整呼叫路徑。若程式直接 terminate，檢查是否從 noexcept 函式或解構子拋出。', quiz: ['為什麼要分別測試三種錯誤，而不是只測「有失敗」？', ['讓測試變長', '避免使用例外', '呼叫端要依原因顯示不同訊息，分類錯誤也是缺陷', '編譯器規定'], 2, '錯誤種類是介面的一部分；只測失敗與否，無法發現分類錯誤。'] }
  },
  'move-semantics': {
    why: '複製 std::string 要配置新記憶體並複製內容；移動只是把內部指標交給新物件，成本很小。std::move 本身不會移動任何東西，它只是把物件標示為「可以被搬走」，真正搬移的是移動建構子或移動指派。\n\n被移動後的標準函式庫物件仍然有效，但內容未指定，只能重新指派、清空或銷毀。編譯器在 return 區域變數時會自動移動或直接省略複製，因此不需要寫 return std::move(x)，寫了反而妨礙最佳化。T&& 出現在樣板推導中是轉送參考，要搭配 std::forward 保留原本是左值還是右值。',
    code: c`#include <iostream>
#include <string>
#include <utility>
#include <vector>

struct Tracker {
    std::string name;
    explicit Tracker(std::string n) : name(std::move(n)) {}
    Tracker(const Tracker& o) : name(o.name) { std::cout << "copy " << name << '\n'; }
    Tracker(Tracker&& o) noexcept : name(std::move(o.name)) { std::cout << "move " << name << '\n'; }
};

template <typename T>
void store(std::vector<Tracker>& list, T&& item) { list.push_back(std::forward<T>(item)); }

int main() {
    std::vector<Tracker> list;
    list.reserve(3);
    Tracker a("a"), b("b");
    store(list, a);
    store(list, std::move(b));
    list.emplace_back("c");
    std::cout << list.size() << ' ' << a.name << '\n';
}`,
    out: 'copy a\nmove b\n3 a',
    walk: ['a 是左值，forward 保留這個性質，因此呼叫複製建構子，a 之後仍可使用。', 'std::move(b) 是右值，所以改用移動建構子；之後不應再讀取 b 的內容。', 'emplace_back 直接在容器內建構，既不複製也不移動。', '移動建構子標了 noexcept，vector 擴充時才會選擇移動而不是複製。'],
    traps: [['std::move(x) 之後繼續讀取 x', '內容未指定，可能是空的。移動應是該變數最後一次使用，否則先重新指派。'], ['對 const 物件使用 std::move', 'const 不能被修改，會悄悄退回複製。想移動的物件不要宣告為 const。']],
    task: ['寫 class Playlist，提供 add(std::string title)，以移動方式存入 std::vector<std::string>，並提供 size() const。', c`class Playlist {
    std::vector<std::string> titles_;
public:
    void add(std::string title) { titles_.push_back(std::move(title)); }
    std::size_t size() const { return titles_.size(); }
};`, ['add(std::string title)', 'std::move(title)', 'size() const'], '傳值再移動：呼叫端給右值時全程不需要複製。'],
    quiz: ['std::move(x) 這個運算式本身做了什麼？', ['立刻清空 x', '複製 x', '把 x 轉型為可被移動的右值', '釋放 x 的記憶體'], 2, '它只是轉型；實際搬移要由接收者的移動建構或指派完成。'],
    test: { cases: ['移動後，新物件應擁有全部內容。', '移動後的舊物件應能重新指派並正常使用。', 'vector 擴充時複製次數應為 0，用來確認移動建構子有標示 noexcept。'], code: c`#include <cassert>
#include <iostream>
#include <type_traits>
#include <utility>
#include <vector>

struct Big {
    static inline int copies = 0;
    std::vector<int> data{1, 2, 3};
    Big() = default;
    Big(const Big& o) : data(o.data) { ++copies; }
    Big(Big&&) noexcept = default;
    Big& operator=(const Big&) = default;
    Big& operator=(Big&&) noexcept = default;
};
static_assert(std::is_nothrow_move_constructible_v<Big>);

int main() {
    Big a;
    Big b = std::move(a);
    assert(b.data.size() == 3);
    a = Big{};
    assert(a.data.size() == 3);
    std::vector<Big> list;
    for (int i = 0; i < 20; ++i) list.push_back(Big{});
    assert(Big::copies == 0);
    std::cout << "move ok\n";
}`, debug: '想知道究竟是複製還是移動，暫時在兩個建構子各印一行，或計算次數。出現意料外的複製時，依序檢查：來源是不是 const、有沒有漏寫 std::move、移動建構子是否缺少 noexcept，或類別因自訂解構子而沒有自動產生移動函式。', quiz: ['vector 擴充時，為什麼會放棄移動而改用複製？', ['移動建構子可能拋出例外（未標 noexcept）', '元素太小', 'vector 只支援複製', '沒有呼叫 reserve'], 0, '中途移動失敗會讓兩邊資料都不完整，為維持強保證，vector 會改用較安全的複製。'] }
  },
  polymorphism: {
    why: '多型讓同一段程式碼處理不同型別。需要在執行時加入新的類別（例如外掛）時，用虛擬函式：呼叫端只認識基底介面。若型別集合固定，例如訊息只有三種，std::variant 更合適：值直接存放、不需要動態配置，而且漏處理某種型別時會編譯失敗。\n\n兩者的取捨剛好相反。繼承容易新增「型別」，但新增「操作」要改每個類別；variant 容易新增操作，新增型別則要更新所有 visit。使用繼承時，基底的解構子必須是 virtual，否則透過基底指標刪除會是未定義行為。',
    code: c`#include <iostream>
#include <memory>
#include <string>
#include <variant>
#include <vector>

struct Shape { virtual ~Shape() = default; virtual double area() const = 0; };
struct Square : Shape {
    double side;
    explicit Square(double s) : side(s) {}
    double area() const override { return side * side; }
};
struct Rect : Shape {
    double w, h;
    Rect(double a, double b) : w(a), h(b) {}
    double area() const override { return w * h; }
};

struct Login { std::string user; };
struct Logout {};
using Event = std::variant<Login, Logout>;
template <class... Ts> struct overloaded : Ts... { using Ts::operator()...; };

int main() {
    std::vector<std::unique_ptr<Shape>> shapes;
    shapes.push_back(std::make_unique<Square>(3));
    shapes.push_back(std::make_unique<Rect>(2, 5));
    for (const auto& s : shapes) std::cout << s->area() << ' ';
    std::cout << '\n';

    for (const Event& e : std::vector<Event>{Login{"Amy"}, Logout{}})
        std::visit(overloaded{
            [](const Login& l) { std::cout << "login " << l.user << '\n'; },
            [](const Logout&) { std::cout << "logout\n"; }
        }, e);
}`,
    out: '9 10 \nlogin Amy\nlogout',
    walk: ['vector 存放 unique_ptr<Shape>；若直接存 Shape，衍生部分會被切掉。', 'override 讓編譯器確認真的有覆寫；簽名打錯時會立刻報錯。', 'overloaded 把多個 lambda 合併成一個多載物件，這是使用 std::visit 的常見寫法。', '刪掉 Logout 的 lambda 就會編譯失敗，這正是 variant 的優點。'],
    traps: [['void draw(Shape s) 以值傳入衍生物件', '發生物件切割，只剩基底部分（抽象類別則無法編譯）。改用 const Shape&。'], ['覆寫時漏掉 const 或參數型別不同', '會變成另一個函式，基底版本仍被呼叫。所有覆寫都加上 override。']],
    task: ['定義 using Value = std::variant<int, std::string>，寫 to_text(const Value&)，用 std::visit 轉成字串。', c`using Value = std::variant<int, std::string>;
std::string to_text(const Value& value) {
    return std::visit([](const auto& v) -> std::string {
        if constexpr (std::is_same_v<std::decay_t<decltype(v)>, int>) return std::to_string(v);
        else return v;
    }, value);
}`, ['std::variant<int, std::string>', 'std::visit(', 'std::to_string('], '用 if constexpr 依型別選擇分支，兩邊回傳型別要一致。'],
    quiz: ['訊息種類固定三種，希望漏處理時編譯失敗，應選什麼？', ['虛擬函式', 'void*', '以字串記錄種類', 'std::variant 搭配 std::visit'], 3, 'visit 要求處理所有可能型別，缺一種就無法編譯。'],
    test: { cases: ['透過基底指標呼叫，應執行衍生類別的版本。', 'variant 改存另一種型別後，visit 應走到新的分支。', '以錯誤型別取值時 std::get 應拋出 bad_variant_access，get_if 則應回傳空指標。'], code: c`#include <cassert>
#include <iostream>
#include <memory>
#include <string>
#include <type_traits>
#include <variant>

struct Base { virtual ~Base() = default; virtual int id() const { return 0; } };
struct Child : Base { int id() const override { return 7; } };
static_assert(std::has_virtual_destructor_v<Base>);

int main() {
    std::unique_ptr<Base> p = std::make_unique<Child>();
    assert(p->id() == 7);
    std::variant<int, std::string> v = 3;
    assert(std::holds_alternative<int>(v));
    v = std::string("three");
    assert(v.index() == 1);
    assert(std::get_if<int>(&v) == nullptr);
    bool thrown = false;
    try { (void)std::get<int>(v); } catch (const std::bad_variant_access&) { thrown = true; }
    assert(thrown);
    std::cout << "polymorphism ok\n";
}`, debug: '呼叫到基底版本時，先確認三件事：基底函式有沒有 virtual、衍生函式有沒有 override、物件是不是以值傳遞而被切割。用 typeid(*p).name() 可印出實際型別，馬上就能分辨是「物件不對」還是「沒有覆寫」。', quiz: ['衍生類別的函式沒有被呼叫，哪個關鍵字最能提早發現問題？', ['static', 'inline', 'override', 'auto'], 2, '只要沒有真的覆寫到虛擬函式，override 就會造成編譯錯誤。'] }
  }
};
