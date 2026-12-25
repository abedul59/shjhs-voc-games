const c = String.raw;

export default {
  'interop-abi': {
    why: 'ABI 是二進位層級的約定：參數怎麼傳、型別多大、符號叫什麼名字。C 的 ABI 在各平台都很穩定，因此 Python、C#、Rust 幾乎都以 C 介面呼叫外部函式庫。C++ 的 ABI 則會隨編譯器與標準函式庫改變，不適合直接對外公開。\n\n常見做法是用 C++ 實作，對外包一層 extern "C" 函式。這層介面要遵守幾條規則：只使用固定寬度整數與指標，不傳 std::string；物件以不透明指標（handle）表示；由函式庫配置的，就由函式庫提供釋放函式；例外絕不能離開邊界，要轉成錯誤碼。',
    code: c`#include <cstdint>
#include <iostream>
#include <new>
#include <stdexcept>
#include <vector>

extern "C" {
typedef struct academy_stats academy_stats;
enum { ACADEMY_OK = 0, ACADEMY_INVALID = 1, ACADEMY_INTERNAL = 2 };
}
struct academy_stats { std::vector<std::int32_t> values; };

template <typename F>
int32_t guard(F&& body) noexcept {
    try { body(); return ACADEMY_OK; }
    catch (const std::invalid_argument&) { return ACADEMY_INVALID; }
    catch (...) { return ACADEMY_INTERNAL; }
}

extern "C" academy_stats* academy_stats_create(void) { return new (std::nothrow) academy_stats; }
extern "C" void academy_stats_destroy(academy_stats* self) { delete self; }
extern "C" int32_t academy_stats_add(academy_stats* self, int32_t value) {
    return guard([&] {
        if (!self || value < 0) throw std::invalid_argument("value");
        self->values.push_back(value);
    });
}
extern "C" uint64_t academy_stats_count(const academy_stats* self) { return self ? self->values.size() : 0; }

int main() {
    academy_stats* s = academy_stats_create();
    std::cout << academy_stats_add(s, 5) << ' ' << academy_stats_add(s, -1) << ' ' << academy_stats_count(s) << '\n';
    academy_stats_destroy(s);
}`,
    out: '0 1 1',
    walk: ['extern "C" 關閉名稱修飾，其他語言才能用 academy_stats_add 這個名字找到函式。', 'academy_stats 對外只有名稱，內部使用 vector 也不影響 ABI。', 'guard 集中把例外轉成錯誤碼，並標為 noexcept，確保不會外漏。', '每個函式都加上 academy_ 前綴，因為 C 沒有命名空間。'],
    traps: [['讓呼叫端直接 free() 函式庫以 new 建立的物件', '配置器不同會破壞堆積，Windows 上特別常見。一律提供對應的 destroy 函式。'], ['在公開的 struct 中間插入新欄位', '舊程式依原本位移讀取，會取得錯誤資料。改用不透明指標，或只在尾端新增並附上版本或大小欄位。']],
    task: ['寫 extern "C" 函式 academy_add(int32_t a, int32_t b, int32_t* out)：out 為空回傳 1，溢位回傳 2，成功回傳 0。', c`extern "C" int32_t academy_add(int32_t a, int32_t b, int32_t* out) {
    if (!out) return 1;
    int64_t sum = static_cast<int64_t>(a) + b;
    if (sum > INT32_MAX || sum < INT32_MIN) return 2;
    *out = static_cast<int32_t>(sum);
    return 0;
}`, ['extern "C"', 'if (!out) return 1', 'static_cast<int64_t>(a)'], '先轉成 64 位元再相加，就能安全檢查範圍。'],
    quiz: ['為什麼 C++ 例外不能穿越 C 介面？', ['C 或其他語言沒有對應的堆疊展開機制，屬未定義行為', '例外太慢', 'C 函式不能回傳值', '編譯器會自動處理，其實可以'], 0, '呼叫端可能以別的編譯器或語言建置，無法辨識與處理 C++ 例外。'],
    test: { cases: ['建立、加入、查詢、銷毀的完整流程應成功。', '傳入空的 handle 應回傳錯誤碼，不可當機。', '內部拋出例外時，外部應只看到錯誤碼，物件狀態維持不變。'], code: c`#include <cassert>
#include <cstdint>
#include <iostream>
#include <stdexcept>
#include <type_traits>
#include <vector>

struct store { std::vector<int32_t> values; };
extern "C" store* store_create(void) noexcept { try { return new store; } catch (...) { return nullptr; } }
extern "C" void store_destroy(store* s) noexcept { delete s; }
extern "C" int32_t store_add(store* s, int32_t v) noexcept {
    try {
        if (!s) return 1;
        if (v < 0) throw std::invalid_argument("negative");
        s->values.push_back(v);
        return 0;
    } catch (...) { return 2; }
}
struct wire_header { uint32_t version; uint32_t length; };
static_assert(std::is_standard_layout_v<wire_header> && sizeof(wire_header) == 8);

int main() {
    store* s = store_create();
    assert(s && store_add(s, 1) == 0);
    assert(store_add(nullptr, 1) == 1);
    assert(store_add(s, -1) == 2 && s->values.size() == 1);
    store_destroy(s);
    store_destroy(nullptr);
    std::cout << "abi ok\n";
}`, debug: '其他語言回報找不到函式時，用 nm -D libacademy.so（macOS 用 nm -gU）查看匯出的名稱；若出現 _Z 開頭，就是漏了 extern "C"。若能呼叫但數值錯亂，比對兩邊每個參數的寬度與正負號，再檢查呼叫慣例。', quiz: ['為什麼要在測試中寫 static_assert(sizeof(wire_header) == 8)？', ['提高速度', '避免使用 vector', '介面配置一旦改變就讓編譯失敗，提醒相容性風險', 'C 語言規定'], 2, 'ABI 被意外改變時沒有執行期警告，編譯期檢查是最便宜的防線。'] }
  },
  'cmake-deps': {
    lang: 'cpp',
    why: 'CMake 不直接編譯，而是依 CMakeLists.txt 產生 Ninja、Make 或 Visual Studio 的建置檔。現代寫法以 target 為中心：每個函式庫或執行檔都是一個 target，把自己需要的標準、標頭路徑、相依項目寫在身上。\n\n關鍵是三個範圍關鍵字。PRIVATE 只有自己用；INTERFACE 只有使用者需要；PUBLIC 兩者都需要。標示正確，使用你函式庫的人只要 target_link_libraries，其他設定就會自動傳遞。相依套件則要鎖定版本，用 FetchContent 指定 tag 或 commit，或使用 vcpkg、Conan 的鎖定檔，確保每台電腦建出相同結果。',
    code: c`# CMakeLists.txt
cmake_minimum_required(VERSION 3.24)
project(academy VERSION 1.0.0 LANGUAGES CXX)

add_library(academy src/academy.cpp)
add_library(academy::academy ALIAS academy)
target_include_directories(academy PUBLIC include)
target_compile_features(academy PUBLIC cxx_std_20)
target_compile_options(academy PRIVATE
    $<$<CXX_COMPILER_ID:GNU,Clang,AppleClang>:-Wall -Wextra>
    $<$<CXX_COMPILER_ID:MSVC>:/W4>)

add_executable(app src/main.cpp)
target_link_libraries(app PRIVATE academy::academy)

include(CTest)
if(BUILD_TESTING)
    add_executable(academy_tests tests/academy_test.cpp)
    target_link_libraries(academy_tests PRIVATE academy::academy)
    add_test(NAME academy_tests COMMAND academy_tests)
endif()

# 終端機
# cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
# cmake --build build --parallel
# ctest --test-dir build --output-on-failure`,
    noRun: true,
    out: '100% tests passed, 0 tests failed out of 1',
    walk: ['include 目錄標為 PUBLIC，app 連結後就能直接 #include "academy.h"。', '警告選項標為 PRIVATE，不會強迫使用者的程式碼也通過你的標準。', 'ALIAS 名稱含有 ::，打錯字時 CMake 會直接報錯，而不是當成系統函式庫去找。', '-S 指原始碼、-B 指輸出目錄；建置產物集中在 build，刪掉即可重來。'],
    traps: [['使用 include_directories 或修改 CMAKE_CXX_FLAGS', '會影響整個專案，也不會傳給使用者。改用 target_ 開頭的指令。'], ['用 file(GLOB) 收集原始檔', '新增檔案後 CMake 不一定會重新掃描，造成漏編譯。明確列出檔案較可靠。']],
    task: ['建立函式庫 mathlib（src/math.cpp），公開 include 目錄，要求 C++20，並讓 calc（src/calc.cpp）連結它。', c`add_library(mathlib src/math.cpp)
target_include_directories(mathlib PUBLIC include)
target_compile_features(mathlib PUBLIC cxx_std_20)
add_executable(calc src/calc.cpp)
target_link_libraries(calc PRIVATE mathlib)`, ['add_library(mathlib', 'target_include_directories(mathlib PUBLIC include)', 'cxx_std_20', 'target_link_libraries(calc PRIVATE mathlib)'], '使用者也要引入標頭，所以 include 目錄是 PUBLIC。'],
    taskNoRun: true,
    quiz: ['函式庫只在 .cpp 內使用 zlib，公開標頭完全沒有出現，應如何連結？', ['target_link_libraries(lib PUBLIC ZLIB::ZLIB)', 'link_libraries(z)', 'target_link_libraries(lib PRIVATE ZLIB::ZLIB)', 'target_link_libraries(lib INTERFACE ZLIB::ZLIB)'], 2, '只有實作需要，屬於 PRIVATE，使用者就不必知道 zlib 的標頭路徑。'],
    test: { cases: ['在全新目錄執行 configure、build、ctest，三步都應成功。', '另寫一個只連結 academy::academy 的小程式，不加任何額外路徑也應能編譯。', '故意讓測試回傳非 0，ctest 應回報失敗並讓指令結束碼不為 0。'], code: c`// tests/academy_test.cpp：不依賴測試框架，回傳值就是測試結果
#include <iostream>
#include <string>

std::string version() { return "1.0.0"; }

int failures = 0;
void check(bool ok, const std::string& name) {
    std::cout << (ok ? "PASS " : "FAIL ") << name << '\n';
    if (!ok) ++failures;
}

int main() {
    check(version() == "1.0.0", "version matches project()");
    check(!version().empty(), "version is not empty");
    check(__cplusplus >= 202002L, "C++20 is enabled by target_compile_features");
    return failures == 0 ? 0 : 1;
}`, debug: '先執行 cmake --build build --verbose 看實際的編譯指令，確認路徑與標準是否真的帶上。若設定改了卻沒有效果，多半是 CMakeCache.txt 保存了舊值；用 cmake --fresh -S . -B build 重新設定。找不到套件時，加上 --debug-find 可列出搜尋過的路徑。', quiz: ['ctest 根據什麼判斷測試是否通過？', ['輸出中有沒有 PASS', '測試執行時間', '測試程式的結束碼', '檔案名稱'], 2, '預設以結束碼 0 為成功，所以測試程式失敗時必須回傳非 0。'],
      required: ['check(version() =='] }
  },
  testing: {
    why: '單元測試驗證一小段純邏輯，快速又容易定位；整合測試驗證真正的檔案、網路或資料庫是否接得起來。好的測試有三段：準備資料、執行動作、檢查結果，而且一個測試只驗證一種行為，名稱直接說明預期。\n\n性質測試（property testing）換一個角度：不列舉個別答案，而是描述永遠成立的規則，再用大量隨機輸入嘗試推翻它。例如「排序後元素不增不減」「編碼再解碼會得到原值」。它很擅長找出你沒想到的邊界。隨機測試必須記錄種子，失敗時才能重現。',
    code: c`#include <algorithm>
#include <iostream>
#include <random>
#include <string>
#include <vector>

std::string encode(const std::string& text) {
    std::string out;
    for (std::size_t i = 0; i < text.size();) {
        std::size_t j = i;
        while (j < text.size() && text[j] == text[i]) ++j;
        out += std::to_string(j - i) + text[i];
        i = j;
    }
    return out;
}
std::string decode(const std::string& code) {
    std::string out;
    std::size_t count = 0;
    for (char ch : code) {
        if (ch >= '0' && ch <= '9') count = count * 10 + static_cast<std::size_t>(ch - '0');
        else { out.append(count, ch); count = 0; }
    }
    return out;
}

int main() {
    std::cout << encode("aaab") << '\n';
    std::mt19937 random(12345);
    int passed = 0;
    for (int round = 0; round < 500; ++round) {
        std::string text(random() % 30, 'a');
        for (char& ch : text) ch = static_cast<char>('a' + random() % 3);
        if (decode(encode(text)) == text) ++passed;
    }
    std::cout << passed << "/500\n";
}`,
    out: '3a1b\n500/500',
    walk: ['第一行是範例測試：明確的輸入與答案，兼具說明文件的作用。', '迴圈是性質測試：任何文字編碼再解碼都應還原。', '種子固定為 12345，每次產生的資料相同，失敗時可以重現。', '只用三種字母是刻意的，這樣才容易產生連續重複的字元。'],
    traps: [['測試內容照抄實作的公式', '兩邊會一起錯。使用手算的答案，或驗證性質。'], ['測試之間共用全域狀態', '單獨執行會過、一起執行就失敗。每個測試自行建立資料。']],
    task: ['寫 is_sorted_copy(const std::vector<int>& in, const std::vector<int>& out)，檢查 out 已排序，且與 in 有完全相同的元素。', c`bool is_sorted_copy(const std::vector<int>& in, const std::vector<int>& out) {
    return std::ranges::is_sorted(out) && std::ranges::is_permutation(in, out);
}`, ['std::ranges::is_sorted(out)', 'std::ranges::is_permutation('], '兩個條件缺一不可：回傳空陣列的錯誤實作也是「已排序」。'],
    quiz: ['下列哪一項是性質測試？', ['sort({3,1}) 應得到 {1,3}', '任何輸入排序後，元素個數不變', '點擊按鈕後畫面正常', '程式能編譯'], 1, '它描述對所有輸入都成立的規則，適合搭配隨機資料。'],
    test: { cases: ['已知答案的範例："aaab" 應編碼為 "3a1b"。', '空字串與連續 12 個相同字元，後者可抓出「只支援個位數」的錯誤。', '故意改壞程式（例如把 10 改成 1），測試應該失敗；若仍通過，表示測試沒有鑑別力。'], code: c`#include <cassert>
#include <iostream>
#include <string>

std::string encode(const std::string& t) {
    std::string out;
    for (std::size_t i = 0, j; i < t.size(); i = j) {
        for (j = i; j < t.size() && t[j] == t[i];) ++j;
        out += std::to_string(j - i) + t[i];
    }
    return out;
}
std::string decode(const std::string& code) {
    std::string out;
    std::size_t n = 0;
    for (char ch : code) {
        if (ch >= '0' && ch <= '9') n = n * 10 + static_cast<std::size_t>(ch - '0');
        else { out.append(n, ch); n = 0; }
    }
    return out;
}

int main() {
    assert(encode("aaab") == "3a1b");
    assert(encode("").empty() && decode("").empty());
    std::string twelve(12, 'z');
    assert(encode(twelve) == "12z");
    assert(decode("12z") == twelve);
    std::cout << "testing ok\n";
}`, debug: '測試失敗時，先把失敗的輸入縮到最小：逐一刪去資料，只要仍失敗就保留較短的版本。最小案例通常一看就懂。修好後把它加入固定測試，避免同樣的錯誤再次出現。時好時壞的測試，優先檢查時間、執行順序與共用狀態。', quiz: ['如何確認測試真的有保護作用？', ['看測試數量', '故意改壞程式，確認測試會失敗', '確認涵蓋率是 100%', '把測試執行兩次'], 1, '改壞程式仍通過，代表沒有檢查到該行為；涵蓋率只說明執行過，不代表驗證過。'] }
  },
  'sanitizers-analysis': {
    why: 'C 與 C++ 的許多錯誤不會立刻當機，而是悄悄破壞資料。Sanitizer 在編譯時插入檢查，執行到有問題的那一刻就停下並指出行號。ASan 找越界、釋放後使用與洩漏；UBSan 找有號溢位、錯誤位移等未定義行為；TSan 找資料競爭。ASan 和 TSan 不能同時啟用，要分開建置。\n\n它們只能檢查「實際執行到」的程式碼，因此必須搭配測試。靜態分析（clang-tidy、-fanalyzer）則不用執行就能檢查所有路徑，但可能誤報。兩者互補，建議都放進 CI。',
    code: c`#include <iostream>
#include <numeric>
#include <span>
#include <vector>

// 錯誤版本：i <= n 會多讀一格。以 ASan 執行會回報
// heap-buffer-overflow，並指出下面註解中的那一行。
// int sum_bad(const int* v, std::size_t n) {
//     int total = 0;
//     for (std::size_t i = 0; i <= n; ++i) total += v[i];
//     return total;
// }

int sum(std::span<const int> values) {
    return std::accumulate(values.begin(), values.end(), 0);
}

int main() {
    std::vector<int> v{1, 2, 3};
    std::cout << sum(v) << ' ' << sum(std::span(v).first(2)) << '\n';
#if defined(__SANITIZE_ADDRESS__)
    std::cout << "asan on\n";
#else
    std::cout << "asan off\n";
#endif
}

// 記憶體與未定義行為：
// g++ -std=c++23 -g -O1 -fsanitize=address,undefined main.cpp -o app && ./app
// 資料競爭（另外建置）：
// g++ -std=c++23 -g -O1 -fsanitize=thread main.cpp -o app-tsan && ./app-tsan
// 靜態分析：
// clang-tidy main.cpp --checks='bugprone-*,performance-*' -- -std=c++23`,
    out: '6 3\nasan on',
    walk: ['span 同時帶有位址與長度，搭配演算法就不需要自己寫索引條件。', '-g 讓報告顯示檔名與行號，-O1 兼顧速度與可讀的堆疊。', '__SANITIZE_ADDRESS__ 是 GCC 的巨集，可確認選項是否生效；Clang 使用 __has_feature。', '把錯誤版本的註解打開並呼叫一次，親眼看過報告格式，之後遇到就不陌生。'],
    traps: [['看到 sanitizer 報告就加上忽略清單', '這些幾乎都是真正的錯誤。只對確認無法修改的第三方程式庫設定例外，並註明原因。'], ['把 sanitizer 版本部署到正式環境', '執行較慢、耗用更多記憶體，也不是為安全防護設計。它只用於開發與 CI。']],
    task: ['寫 last_or(std::span<const int> values, int fallback)，空的時候回傳 fallback，否則回傳最後一個元素。', c`int last_or(std::span<const int> values, int fallback) {
    return values.empty() ? fallback : values.back();
}`, ['std::span<const int>', '.empty()', '.back()'], '對空的 span 呼叫 back() 是未定義行為，必須先檢查。'],
    quiz: ['想找出兩個執行緒的資料競爭，應使用哪一個？', ['ASan', 'UBSan', 'clang-format', 'TSan'], 3, 'ThreadSanitizer 追蹤同步關係；它不能和 ASan 同時啟用。'],
    test: { cases: ['正常長度的輸入，在 ASan＋UBSan 下應沒有任何報告。', '長度 0 與 1 的輸入，專門檢查索引邊界。', '總和超過 int 上限時，應使用 long long 避免 UBSan 回報溢位。'], code: c`#include <cassert>
#include <iostream>
#include <limits>
#include <span>
#include <vector>

long long safe_sum(std::span<const int> values) {
    long long total = 0;
    for (int v : values) total += v;
    return total;
}

int main() {
    assert(safe_sum({}) == 0);
    std::vector<int> one{5};
    assert(safe_sum(one) == 5);
    int big = std::numeric_limits<int>::max();
    std::vector<int> huge{big, big};
    assert(safe_sum(huge) == 2LL * big);
    std::cout << "sanitizer ok\n";
}`, debug: 'ASan 報告由上往下讀：第一行是錯誤種類，接著是發生位置的堆疊，再來是「這塊記憶體在哪裡配置／釋放」。從堆疊中找到第一個屬於自己檔案的行號開始看。UBSan 預設只印出訊息不停止，加上 -fno-sanitize-recover=undefined 才會讓測試失敗。', quiz: ['ASan 測試全部通過，代表程式沒有記憶體錯誤嗎？', ['是', '不是，它只檢查有執行到的路徑', '是，只要加上 -O2', '不是，因為它只能檢查 C'], 1, '沒被測試執行的分支不會被檢查，因此還需要良好的測試與 fuzzing。'] }
  },
  security: {
    why: '安全的起點是分清楚信任邊界：檔案、網路、環境變數與使用者輸入都不可信，尤其是其中的「長度」與「索引」。典型漏洞是先相信長度再複製資料，造成緩衝區溢位；或長度相加時溢位，讓檢查被繞過。\n\n檢查範圍要寫成減法：length > capacity - offset（先確認 offset <= capacity），不要寫 offset + length > capacity。解析外部格式的程式碼應搭配 fuzzing，由工具自動產生怪異輸入。另外也要啟用編譯器防護，例如 -D_FORTIFY_SOURCE=2、-fstack-protector-strong 與 PIE；它們能降低傷害，但不能取代正確的檢查。',
    code: c`#include <cstddef>
#include <cstdint>
#include <iostream>
#include <optional>
#include <span>
#include <string>
#include <vector>

class Reader {
    std::span<const std::uint8_t> data_;
    std::size_t offset_ = 0;
public:
    explicit Reader(std::span<const std::uint8_t> data) : data_(data) {}
    std::optional<std::span<const std::uint8_t>> take(std::size_t n) {
        if (n > data_.size() - offset_) return std::nullopt;
        auto part = data_.subspan(offset_, n);
        offset_ += n;
        return part;
    }
};

std::optional<std::string> parse_message(std::span<const std::uint8_t> packet) {
    constexpr std::size_t max_length = 64;
    Reader reader(packet);
    auto header = reader.take(1);
    if (!header) return std::nullopt;
    std::size_t length = (*header)[0];
    if (length > max_length) return std::nullopt;
    auto body = reader.take(length);
    if (!body) return std::nullopt;
    return std::string(body->begin(), body->end());
}

int main() {
    std::vector<std::uint8_t> good{2, 'h', 'i'}, lying{50, 'h', 'i'};
    std::cout << parse_message(good).value_or("rejected") << '\n';
    std::cout << parse_message(lying).value_or("rejected") << '\n';
}`,
    out: 'hi\nrejected',
    walk: ['Reader 是唯一能移動 offset 的地方，因此 offset_ 永遠不會超過 size，減法不會繞回。', '第二個封包宣稱有 50 位元組，實際只有 2，在 take 就被拒絕。', 'max_length 是協定上限，與「資料是否足夠」是兩個不同的檢查。', '失敗以 optional 表示，呼叫端無法誤用不完整的內容。'],
    traps: [['printf(user_input)', '輸入中的 %n、%s 會被當成格式指令，可能讀寫記憶體。一定要寫 printf("%s", user_input)。'], ['用 system("convert " + filename) 執行外部程式', '檔名可夾帶 ; rm 之類的指令。改用 execve／posix_spawn 直接傳遞參數陣列。']],
    task: ['寫 in_bounds(size_t offset, size_t length, size_t capacity)，安全判斷 [offset, offset+length) 是否在容量內，不可溢位。', c`bool in_bounds(std::size_t offset, std::size_t length, std::size_t capacity) {
    return offset <= capacity && length <= capacity - offset;
}`, ['offset <= capacity', 'length <= capacity - offset'], '先確認 offset 不超過容量，減法才不會繞回。'],
    quiz: ['if (offset + length > capacity) 有什麼安全問題？', ['比較太慢', '不能用在 size_t', '相加可能溢位成很小的數字而通過檢查', '沒有問題'], 2, '攻擊者可給極大的 length 讓總和繞回，因此要改寫成減法。'],
    test: { cases: ['內容完整的封包應成功解析。', '長度為 0，以及剛好等於上限的封包都應接受。', '空封包、長度不實、極大的 length（SIZE_MAX）都應拒絕，且不可越界讀取。'], code: c`#include <cassert>
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <random>
#include <vector>

bool in_bounds(std::size_t offset, std::size_t length, std::size_t capacity) {
    return offset <= capacity && length <= capacity - offset;
}
int checksum(const std::vector<std::uint8_t>& p) {
    if (p.empty() || !in_bounds(1, p[0], p.size())) return -1;
    int sum = 0;
    for (std::size_t i = 0; i < p[0]; ++i) sum += p[1 + i];
    return sum;
}

int main() {
    assert(in_bounds(0, 10, 10) && in_bounds(10, 0, 10));
    assert(!in_bounds(1, SIZE_MAX, 10) && !in_bounds(11, 0, 10));
    assert(checksum({2, 3, 4}) == 7);
    assert(checksum({}) == -1 && checksum({9, 1}) == -1);
    std::mt19937 random(7);
    for (int i = 0; i < 2000; ++i) {
        std::vector<std::uint8_t> p(random() % 8);
        for (auto& b : p) b = static_cast<std::uint8_t>(random() % 12);
        (void)checksum(p);
    }
    std::cout << "security ok\n";
}`, debug: '拿到造成當機的輸入後，先把檔案保存下來，用 AddressSanitizer 版本重現，確認是哪一次讀寫越界。接著往回追：該長度從哪裡來、經過哪些檢查、為什麼沒被擋下。修正要放在最早接觸外部資料的位置，並把該輸入加入回歸測試。', quiz: ['最後那段隨機輸入沒有檢查答案，它的作用是什麼？', ['搭配 ASan 驗證任何輸入都不會越界或當機', '產生效能報告', '湊測試行數', '測試亂數品質'], 0, '這是簡化版的 fuzzing：性質是「不論輸入為何都不發生記憶體錯誤」，由 sanitizer 負責判定。'] }
  },
  embedded: {
    lang: 'c',
    why: '嵌入式裝置可能只有數十 KB 記憶體，而且常要求在期限內反應。即時系統看的是「最壞情況要多久」，不是平均速度，因此主迴圈避免使用 malloc：它的時間不固定，長期執行還會產生碎片，讓配置在某天突然失敗。\n\n中斷服務常式（ISR）會打斷主程式，應該只做最少的事，例如讀取暫存器、把資料放進佇列，其餘交給主迴圈。兩者共用資料時，單一產生者與單一消費者的環狀緩衝區是經典做法。硬體暫存器要加 volatile，避免編譯器省略讀寫；但 volatile 不等於不可分割，跨核心或跨執行緒仍要用 atomic。',
    code: c`#include <stdatomic.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

#define CAPACITY 4u
_Static_assert((CAPACITY & (CAPACITY - 1u)) == 0, "capacity must be a power of two");

typedef struct {
    uint8_t data[CAPACITY];
    atomic_uint head;
    atomic_uint tail;
} Ring;

static bool ring_push(Ring *r, uint8_t value) {
    unsigned head = atomic_load_explicit(&r->head, memory_order_relaxed);
    if (head - atomic_load_explicit(&r->tail, memory_order_acquire) == CAPACITY) return false;
    r->data[head & (CAPACITY - 1u)] = value;
    atomic_store_explicit(&r->head, head + 1u, memory_order_release);
    return true;
}
static bool ring_pop(Ring *r, uint8_t *value) {
    unsigned tail = atomic_load_explicit(&r->tail, memory_order_relaxed);
    if (tail == atomic_load_explicit(&r->head, memory_order_acquire)) return false;
    *value = r->data[tail & (CAPACITY - 1u)];
    atomic_store_explicit(&r->tail, tail + 1u, memory_order_release);
    return true;
}

static Ring rx;
static unsigned dropped;
static void uart_isr(uint8_t byte) { if (!ring_push(&rx, byte)) ++dropped; }

int main(void) {
    for (uint8_t b = 'A'; b <= 'F'; ++b) uart_isr(b);
    uint8_t byte;
    while (ring_pop(&rx, &byte)) printf("%c", byte);
    printf(" dropped=%u\n", dropped);
    return 0;
}`,
    out: 'ABCD dropped=2',
    walk: ['緩衝區是固定大小的靜態記憶體，用量在編譯時就確定。', '容量為 2 的次方時，用 & 取代 % 計算位置；_Static_assert 防止有人改成其他數字。', 'head 與 tail 只增不減，相減就是目前數量；無號數繞回時相減仍正確。', 'uart_isr 模擬中斷：滿了就累計遺失數並立刻返回，絕不在中斷裡等待。'],
    traps: [['在 ISR 中呼叫 printf 或 malloc', '時間過長且多半不可重入，會漏掉後續中斷。ISR 只存資料、設旗標。'], ['等待旗標的迴圈使用一般變數', '編譯器可能只讀一次而變成無窮迴圈。硬體暫存器用 volatile，與 ISR 共用的旗標用 volatile sig_atomic_t 或 atomic。']],
    task: ['寫 has_elapsed(uint32_t now, uint32_t start, uint32_t interval)，正確處理毫秒計數器繞回 0 的情況。', c`bool has_elapsed(uint32_t now, uint32_t start, uint32_t interval) {
    return (uint32_t)(now - start) >= interval;
}`, ['now - start', '>= interval'], '無號相減在繞回時仍會得到正確的經過時間，不要寫 now >= start + interval。'],
    quiz: ['主迴圈與 ISR 傳遞多筆資料，最合適的方式是什麼？', ['在 ISR 內完成所有處理', '固定大小的環狀緩衝區', '每筆資料 malloc 一次', '用 printf 傳遞'], 1, '環狀緩衝區時間固定、不需配置記憶體，單一產生者與消費者也不必上鎖。'],
    test: { cases: ['依序放入再取出，順序應相同（先進先出）。', '剛好放滿容量應成功，再多一筆應失敗且不覆蓋舊資料。', '計數器接近 UINT32_MAX 時跨越繞回點，經過時間仍應正確。'], code: c`#include <assert.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

typedef struct { uint8_t data[4]; uint32_t head, tail; } Ring;
bool push(Ring *r, uint8_t v) {
    if (r->head - r->tail == 4u) return false;
    r->data[r->head++ & 3u] = v;
    return true;
}
bool pop(Ring *r, uint8_t *v) {
    if (r->head == r->tail) return false;
    *v = r->data[r->tail++ & 3u];
    return true;
}
bool has_elapsed(uint32_t now, uint32_t start, uint32_t ms) { return now - start >= ms; }

int main(void) {
    Ring r = {.head = UINT32_MAX - 1u, .tail = UINT32_MAX - 1u};
    uint8_t v = 0;
    for (uint8_t i = 1; i <= 4; ++i) assert(push(&r, i));
    assert(!push(&r, 5));
    for (uint8_t i = 1; i <= 4; ++i) assert(pop(&r, &v) && v == i);
    assert(!pop(&r, &v));
    assert(has_elapsed(5u, UINT32_MAX - 4u, 10u));
    assert(!has_elapsed(4u, UINT32_MAX - 4u, 10u));
    puts("embedded ok");
    return 0;
}`, debug: '時序問題不要用 printf 追，它本身就會改變時序。改成在關鍵位置切換一支 GPIO，用示波器或邏輯分析儀量測 ISR 執行時間與間隔。偶發當機則檢查堆疊是否溢位：啟動時把堆疊填滿固定樣式，執行一段時間後看還剩多少未被改寫。', quiz: ['為什麼測試要讓 head 從 UINT32_MAX - 1 開始？', ['讓測試比較快', 'C 規定的初始值', '避免使用陣列', '不必等待數十天，就能驗證計數器繞回時的行為'], 3, '繞回在實機上可能要很久才發生，直接設定初始值才能立即測到。'] }
  },
  'ci-delivery': {
    why: 'CI 讓每次提交都在乾淨的環境重新建置並測試，能及早發現「只有我的電腦可以」的問題。C 與 C++ 特別需要在多個平台驗證，因為型別寬度、編譯器警告與標準函式庫都有差異。\n\n有效的流程由快到慢排列：格式檢查、建置、單元測試、sanitizer，最後才是耗時的整合測試，前面失敗就不必等後面。建置設定寫在 CMakePresets.json，本機與 CI 執行同一組指令，才容易重現失敗。交付時，發布的檔案應由 CI 產生，附上版本與雜湊值，並固定所用的 action 與工具版本。',
    code: c`# .github/workflows/ci.yml
name: ci
on: [push, pull_request]
permissions:
  contents: read
jobs:
  build:
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-24.04, macos-14, windows-2022]
    runs-on: ${'$'}{{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - run: cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
      - run: cmake --build build --config Release --parallel
      - run: ctest --test-dir build -C Release --output-on-failure

  sanitizers:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - run: >
          cmake -S . -B build -DCMAKE_BUILD_TYPE=Debug
          -DCMAKE_CXX_FLAGS="-fsanitize=address,undefined -fno-sanitize-recover=all"
      - run: cmake --build build --parallel
      - run: ctest --test-dir build --output-on-failure`,
    noRun: true,
    out: 'build (ubuntu-24.04) ✓\nbuild (macos-14) ✓\nbuild (windows-2022) ✓\nsanitizers ✓',
    walk: ['matrix 讓同一組步驟在三個系統各執行一次；fail-fast: false 可看到所有平台的結果。', '作業系統寫出版本而不用 latest，避免某天環境更新後突然失敗。', 'permissions 只給讀取權限，工作流程被濫用時傷害較小。', '--config 與 -C 是給 Visual Studio 這類多組態產生器使用，其他平台會忽略。'],
    traps: [['測試時好時壞，就設定自動重跑直到通過', '會掩蓋真正的競爭問題。先隔離並找出原因，重跑只能是暫時措施。'], ['從自己電腦上傳執行檔當正式版', '無法確認對應哪份原始碼。由 CI 依版本標籤建置，並產生 SHA-256 供核對。']],
    task: ['寫一個 workflow 的 job「test」：在 ubuntu-24.04 取出程式碼、以 cmake 設定與建置，再執行 ctest 並顯示失敗輸出。', c`jobs:
  test:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - run: cmake -S . -B build
      - run: cmake --build build
      - run: ctest --test-dir build --output-on-failure`, ['runs-on: ubuntu-24.04', 'actions/checkout@v4', 'cmake --build build', '--output-on-failure'], '依序是 checkout、configure、build、test。'],
    taskNoRun: true,
    quiz: ['為什麼本機與 CI 應使用相同的 preset 或指令？', ['讓檔案變小', '避免使用 Git', 'CI 失敗時能在本機直接重現', 'GitHub 規定'], 2, '設定不同時，很難判斷失敗來自程式還是環境。'],
    test: { cases: ['正常提交後，三個平台與 sanitizer 工作都應通過。', '只改文件的提交也應能成功完成，確認流程不依賴特定檔案變更。', '故意提交一個失敗的測試，CI 應顯示紅燈，且無法合併。'], code: c`// 版本標籤檢查：發布前確認標籤與專案版本一致
#include <cassert>
#include <charconv>
#include <iostream>
#include <string_view>

bool valid_tag(std::string_view tag, std::string_view version) {
    if (!tag.starts_with('v') || tag.substr(1) != version) return false;
    const char* p = version.data();
    const char* end = p + version.size();
    for (int part = 0; part < 3; ++part) {
        int n = 0;
        auto [next, error] = std::from_chars(p, end, n);
        if (error != std::errc{} || n < 0) return false;
        p = next;
        if (part < 2 && (p == end || *p++ != '.')) return false;
    }
    return p == end;
}

int main() {
    assert(valid_tag("v1.2.3", "1.2.3"));
    assert(valid_tag("v0.0.0", "0.0.0"));
    assert(!valid_tag("1.2.3", "1.2.3"));
    assert(!valid_tag("v1.2.4", "1.2.3"));
    assert(!valid_tag("v1.2", "1.2") && !valid_tag("v1.2.x", "1.2.x"));
    std::cout << "release check ok\n";
}`, debug: 'CI 失敗而本機正常時，先比較編譯器版本與建置類型（Debug／Release）。Windows 獨有的錯誤常來自 long 只有 4 位元組、路徑分隔或 windows.h 的 min／max 巨集。把 CI 用的指令原封不動在容器中執行，通常就能重現。', quiz: ['只有 Windows 建置失敗，下列哪個原因最常見？', ['CPU 較慢', '假設 long 是 8 位元組', 'Windows 不支援 C++', '檔名太短'], 1, '64 位元 Windows 的 long 是 4 位元組；需要固定寬度請使用 std::int64_t。'] }
  }
};
