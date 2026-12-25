const c = String.raw;

export default {
  'filesystem-chrono': {
    why: 'std::filesystem::path 會處理不同作業系統的分隔符號，用 / 運算子串接，不必自己拼字串。每個檔案操作都有兩種版本：一種失敗時拋出例外，另一種多收一個 std::error_code 參數，適合「檔案不存在也算正常」的情況。\n\nchrono 用型別區分時間單位，秒和毫秒相加會自動換算，不會混淆。量測經過時間一定要用 steady_clock，它保證不倒退；system_clock 代表真實日期，可能因校時而往回跳。處理使用者提供的路徑時，還要確認正規化後仍在允許的目錄內，否則 ../ 就能讀到其他檔案。',
    code: c`#include <chrono>
#include <filesystem>
#include <fstream>
#include <iostream>

namespace fs = std::filesystem;
using namespace std::chrono_literals;

int main() {
    fs::path root = fs::temp_directory_path() / "fs-demo-lesson";
    fs::create_directories(root / "notes");
    std::ofstream(root / "notes" / "a.txt") << "hello";

    for (const auto& entry : fs::recursive_directory_iterator(root))
        if (entry.is_regular_file())
            std::cout << fs::relative(entry.path(), root).generic_string() << ' ' << entry.file_size() << '\n';

    std::error_code error;
    auto size = fs::file_size(root / "missing.txt", error);
    std::cout << (error ? "missing" : std::to_string(size)) << '\n';
    fs::remove_all(root);

    auto total = 1min + 30s + 500ms;
    std::cout << total.count() << "ms " << std::chrono::duration_cast<std::chrono::seconds>(total).count() << "s\n";
}`,
    out: 'notes/a.txt 5\nmissing\n90500ms 90s',
    walk: ['generic_string 一律用 / 輸出，讓不同平台的結果一致。', '傳入 error_code 的版本不拋例外，要自己檢查 error。', '不同單位相加後，型別自動變成最細的毫秒。', '毫秒轉成秒會損失精度，所以必須明確寫 duration_cast，結果無條件捨去。'],
    traps: [['先 exists 再開檔，就以為安全', '兩個動作之間檔案可能被刪除或替換。直接開啟並處理失敗才正確。'], ['用 system_clock 計算執行時間', '系統校時會讓結果變成負值。量測一律使用 steady_clock。']],
    task: ['寫 is_inside(const fs::path& root, const fs::path& user)，判斷 root / user 正規化後是否仍在 root 內。', c`namespace fs = std::filesystem;
bool is_inside(const fs::path& root, const fs::path& user) {
    fs::path base = fs::weakly_canonical(root);
    fs::path full = fs::weakly_canonical(root / user);
    fs::path rel = full.lexically_relative(base);
    return !rel.empty() && *rel.begin() != "..";
}`, ['weakly_canonical(', 'lexically_relative(', '".."'], '先正規化再求相對路徑；第一段是 .. 就代表跑到外面。'],
    quiz: ['量測一段程式的執行時間，應使用哪個時鐘？', ['steady_clock', 'system_clock', '目前日期字串', '檔案修改時間'], 0, 'steady_clock 只會前進，不受系統校時影響。'],
    test: { cases: ['一般檔名與子目錄應判斷為在根目錄內。', '"a/../b.txt" 雖有 ..，結果仍在內，應允許。', '"../secret" 與絕對路徑 "/etc/passwd" 都應拒絕。'], code: c`#include <cassert>
#include <chrono>
#include <filesystem>
#include <iostream>

namespace fs = std::filesystem;
bool is_inside(const fs::path& root, const fs::path& user) {
    fs::path base = fs::weakly_canonical(root);
    fs::path rel = fs::weakly_canonical(root / user).lexically_relative(base);
    return !rel.empty() && *rel.begin() != "..";
}

int main() {
    fs::path root = fs::temp_directory_path() / "safe-root";
    assert(is_inside(root, "a.txt") && is_inside(root, "x/y.txt"));
    assert(is_inside(root, "a/../b.txt"));
    assert(!is_inside(root, "../secret"));
    assert(!is_inside(root, "/etc/passwd"));
    using namespace std::chrono_literals;
    assert(std::chrono::duration_cast<std::chrono::seconds>(1999ms) == 1s);
    std::cout << "filesystem ok\n";
}`, debug: '找不到檔案時，先印出 fs::current_path() 與 fs::absolute(路徑)；多數情況是程式的工作目錄和你想的不同。例外的 e.what() 會包含操作名稱、路徑與系統原因，應完整記錄，不要只顯示「失敗」。', quiz: ['root / "/etc/passwd" 的結果是什麼？', ['root 底下的 etc/passwd', '編譯錯誤', '空路徑', '/etc/passwd，絕對路徑會取代左側'], 3, '右側為絕對路徑時會直接取代，這也是必須檢查使用者路徑的原因。'] }
  },
  coroutines: {
    why: '函式內只要出現 co_await、co_yield 或 co_return，就是協程。它能在中途暫停並保留區域變數，之後從同一位置繼續，因此可以用循序的寫法表達產生器或非同步流程。\n\n編譯器會把區域變數與執行位置存進一塊協程框架（coroutine frame）。你需要提供 promise_type，說明一開始要不要暫停、產生值時怎麼處理、例外怎麼保存。框架由誰銷毀非常重要，通常用 RAII 物件持有 coroutine_handle。C++23 有現成的 std::generator，但需要較新的標準函式庫（GCC 14 起），本課手寫最小版本，讓你看懂它的運作。',
    code: c`#include <coroutine>
#include <exception>
#include <iostream>
#include <utility>

class Generator {
public:
    struct promise_type {
        int current = 0;
        Generator get_return_object() { return Generator(Handle::from_promise(*this)); }
        std::suspend_always initial_suspend() noexcept { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        std::suspend_always yield_value(int value) { current = value; return {}; }
        void return_void() {}
        void unhandled_exception() { std::terminate(); }
    };
    using Handle = std::coroutine_handle<promise_type>;
    explicit Generator(Handle h) : handle_(h) {}
    Generator(Generator&& o) noexcept : handle_(std::exchange(o.handle_, {})) {}
    Generator(const Generator&) = delete;
    ~Generator() { if (handle_) handle_.destroy(); }
    bool next() { handle_.resume(); return !handle_.done(); }
    int value() const { return handle_.promise().current; }
private:
    Handle handle_;
};

Generator countdown(int from) {
    std::cout << "start\n";
    for (int i = from; i > 0; --i) co_yield i;
}

int main() {
    auto numbers = countdown(3);
    std::cout << "created\n";
    while (numbers.next()) std::cout << numbers.value() << ' ';
    std::cout << '\n';
}`,
    out: 'created\nstart\n3 2 1 ',
    walk: ['created 比 start 先印出：initial_suspend 讓協程建立後立即暫停，第一次 next 才開始執行。', 'co_yield i 會呼叫 yield_value，把值存進 promise 後暫停。', 'final_suspend 也暫停，框架才能保留到 done() 檢查完，再由解構子銷毀。', '例子為了簡短，在例外時直接結束；正式版本應以 std::current_exception 保存並重新拋出。'],
    traps: [['協程參數使用 const std::string& 並傳入暫時物件', '框架只保存 reference，暫停後原物件已消失。會跨越暫停點的參數應以值傳入。'], ['在 done() 為 true 之後又呼叫 resume()', '屬於未定義行為。先檢查 done，或像本例由 next 控制流程。']],
    task: ['使用課文的 Generator，寫協程 evens(int count)，依序產生 count 個偶數：0、2、4……', c`Generator evens(int count) {
    for (int i = 0; i < count; ++i) co_yield i * 2;
}`, ['Generator evens(int', 'co_yield', '* 2'], '在一般 for 迴圈中 co_yield 即可，區域變數 i 會自動保留。'],
    taskPre: 'struct Generator { struct promise_type { Generator get_return_object(){return {};} std::suspend_always initial_suspend() noexcept {return {};} std::suspend_always final_suspend() noexcept {return {};} std::suspend_always yield_value(int){return {};} void return_void(){} void unhandled_exception(){} }; };',
    quiz: ['協程暫停時，它的區域變數保存在哪裡？', ['CPU 暫存器', '協程框架', '全域變數', '呼叫端的堆疊'], 1, '編譯器建立協程框架保存狀態，恢復時才能從原處繼續。'],
    test: { cases: ['countdown(3) 應依序產生 3、2、1。', 'countdown(0) 不產生任何值，第一次 next 就回傳 false。', '只取一個值就提早結束，框架仍應銷毀，協程內的區域物件也要解構。'], code: c`#include <cassert>
#include <coroutine>
#include <exception>
#include <iostream>
#include <utility>

struct Gen {
    struct promise_type {
        int v = 0;
        Gen get_return_object() { return Gen{std::coroutine_handle<promise_type>::from_promise(*this)}; }
        std::suspend_always initial_suspend() noexcept { return {}; }
        std::suspend_always final_suspend() noexcept { return {}; }
        std::suspend_always yield_value(int x) { v = x; return {}; }
        void return_void() {}
        void unhandled_exception() { std::terminate(); }
    };
    std::coroutine_handle<promise_type> h;
    explicit Gen(std::coroutine_handle<promise_type> x) : h(x) {}
    Gen(Gen&& o) noexcept : h(std::exchange(o.h, {})) {}
    ~Gen() { if (h) h.destroy(); }
    bool next() { h.resume(); return !h.done(); }
};
int live = 0;
struct Local { Local() { ++live; } ~Local() { --live; } };
Gen countdown(int n) { Local local; for (; n > 0; --n) co_yield n; }

int main() {
    auto g = countdown(2);
    assert(g.next() && g.h.promise().v == 2);
    assert(g.next() && g.h.promise().v == 1);
    assert(!g.next());
    auto none = countdown(0);
    assert(!none.next());
    { auto early = countdown(5); assert(early.next() && live == 1); }
    assert(live == 0);
    std::cout << "coroutine ok\n";
}`, debug: '協程當機多半是生命週期問題：先檢查參數是否為 reference 或 string_view，再檢查框架是否被銷毀後又 resume。在 initial_suspend、yield_value、final_suspend 各印一行，就能看清楚實際的執行順序；AddressSanitizer 也能指出使用已銷毀框架的位置。', quiz: ['為什麼要測試「只取一個值就離開」？', ['確認編譯速度', '協程沒跑完時，框架與區域物件仍必須釋放', '確認值會排序', '避免使用迴圈'], 1, '提早離開時不會經過正常結尾，最容易漏掉清理。'] }
  },
  'cpp-concurrency': {
    why: 'std::jthread 解構時會先要求停止再自動 join，比 std::thread 安全；後者若忘了 join，程式會直接 terminate。停止是「合作式」的：jthread 只送出要求，工作函式必須定期檢查 stop_token。\n\n執行緒要等待某個條件時，不要用迴圈空轉，改用 condition_variable。等待一定要附上條件（predicate），因為可能發生虛假喚醒，通知也可能在等待之前就已送出。修改條件時必須持有同一把鎖。若只是要取得一次性的計算結果，std::async 與 future 更簡單，例外也會自動傳回呼叫端。',
    code: c`#include <condition_variable>
#include <future>
#include <iostream>
#include <mutex>
#include <optional>
#include <queue>
#include <thread>

class Queue {
    std::mutex mutex_;
    std::condition_variable_any ready_;
    std::queue<int> items_;
public:
    void push(int value) {
        { std::lock_guard lock(mutex_); items_.push(value); }
        ready_.notify_one();
    }
    std::optional<int> pop(std::stop_token stop) {
        std::unique_lock lock(mutex_);
        if (!ready_.wait(lock, stop, [this] { return !items_.empty(); })) return std::nullopt;
        int value = items_.front();
        items_.pop();
        return value;
    }
};

int main() {
    Queue queue;
    int sum = 0;
    {
        std::jthread worker([&](std::stop_token stop) {
            while (auto item = queue.pop(stop)) sum += *item;
        });
        for (int i = 1; i <= 100; ++i) queue.push(i);
    }
    std::cout << sum << '\n';
    auto answer = std::async(std::launch::async, [] { return 6 * 7; });
    std::cout << answer.get() << '\n';
}`,
    out: '5050\n42',
    walk: ['condition_variable_any 的 wait 可接受 stop_token，要求停止時會自動醒來。', '條件成立時 wait 回傳 true，因此停止前仍會先把佇列中的資料處理完。', '離開內層區塊時 jthread 會 request_stop 並 join，之後讀取 sum 才安全。', 'notify_one 放在解鎖之後，被喚醒的執行緒不必再等鎖。'],
    traps: [['ready_.wait(lock) 不加條件', '可能錯過先前的通知而永遠等待，或被虛假喚醒後讀取空佇列。一定要傳入 predicate。'], ['同時需要兩把鎖時，各函式上鎖順序不同', '會死結。改用 std::scoped_lock lock(a, b); 一次取得，由函式庫避免死結。']],
    task: ['寫 class Counter，內含 std::mutex，提供執行緒安全的 add(int n) 與 get() const。', c`class Counter {
    mutable std::mutex mutex_;
    int value_ = 0;
public:
    void add(int n) { std::lock_guard lock(mutex_); value_ += n; }
    int get() const { std::lock_guard lock(mutex_); return value_; }
};`, ['mutable std::mutex', 'std::lock_guard', 'get() const'], 'get 是 const 卻要上鎖，因此 mutex 必須宣告為 mutable。'],
    quiz: ['condition_variable 的 wait 為什麼要傳入條件函式？', ['處理虛假喚醒與提早送出的通知', '讓等待更久', '避免使用 mutex', '指定要喚醒幾個執行緒'], 0, '醒來不代表條件成立，predicate 會自動重新檢查並決定是否繼續等待。'],
    test: { cases: ['4 個執行緒同時累加，總和應完全正確。', '要求停止時，正在等待空佇列的執行緒應能結束，不會卡住。', 'async 內拋出的例外，應在呼叫 get() 時於主執行緒重新拋出。'], code: c`#include <atomic>
#include <cassert>
#include <condition_variable>
#include <future>
#include <iostream>
#include <mutex>
#include <stdexcept>
#include <thread>
#include <vector>

int main() {
    std::atomic<int> total = 0;
    {
        std::vector<std::jthread> workers;
        for (int i = 0; i < 4; ++i)
            workers.emplace_back([&] { for (int j = 0; j < 1000; ++j) ++total; });
    }
    assert(total == 4000);

    std::mutex m;
    std::condition_variable_any cv;
    bool satisfied = true;
    {
        std::jthread waiter([&](std::stop_token stop) {
            std::unique_lock lock(m);
            satisfied = cv.wait(lock, stop, [] { return false; });
        });
    }
    assert(!satisfied);

    auto task = std::async(std::launch::async, []() -> int { throw std::runtime_error("x"); });
    bool caught = false;
    try { (void)task.get(); } catch (const std::runtime_error&) { caught = true; }
    assert(caught);
    std::cout << "concurrency ok\n";
}`, debug: '結果不穩定時，用 -fsanitize=thread 重建並執行，它會列出衝突的兩個位置。程式卡住則用 gdb 附加後輸入 thread apply all bt：兩個執行緒互相停在 lock 是死結；停在 wait 則檢查是否忘了 notify，或條件修改時沒有持鎖。', quiz: ['jthread 解構時會做什麼？', ['直接強制終止執行緒', '讓執行緒在背景繼續', '要求停止，然後等待執行緒結束', '什麼都不做'], 2, '它先 request_stop 再 join，因此工作函式必須會檢查 stop_token 或自行結束。'] }
  },
  'memory-model': {
    why: '為了效能，編譯器與 CPU 會重新排列記憶體操作。單一執行緒看不出差別，但另一個執行緒可能看到「旗標已設定、資料卻還沒寫入」。記憶體模型就是規定哪些順序有保證。\n\n最實用的是 release／acquire 配對：寫入端先準備資料，再以 release 設定旗標；讀取端以 acquire 看到旗標後，保證也看得到先前寫入的資料，這個關係稱為 happens-before。relaxed 只保證該變數本身不可分割，適合單純計數。預設的 seq_cst 最嚴格也最容易推理；除非量測證明是瓶頸，否則用預設值就好。',
    code: c`#include <atomic>
#include <iostream>
#include <string>
#include <thread>
#include <vector>

int main() {
    std::string payload;
    std::atomic<bool> ready = false;

    std::jthread reader([&] {
        while (!ready.load(std::memory_order_acquire)) std::this_thread::yield();
        std::cout << payload << '\n';
    });
    payload = "published";
    ready.store(true, std::memory_order_release);
    reader.join();

    std::atomic<long> hits = 0;
    {
        std::vector<std::jthread> workers;
        for (int i = 0; i < 4; ++i)
            workers.emplace_back([&] {
                for (int j = 0; j < 10000; ++j) hits.fetch_add(1, std::memory_order_relaxed);
            });
    }
    std::cout << hits << '\n';
}`,
    out: 'published\n40000',
    walk: ['payload 是一般字串，不是 atomic；安全性完全來自 ready 的 release／acquire 配對。', '把 ready 改成一般 bool 就是資料競爭，編譯器甚至可能把迴圈最佳化成永遠不結束。', 'hits 只需要總數正確，不用它來發布其他資料，因此 relaxed 足夠。', '最後讀取 hits 前所有執行緒都已 join，join 本身也建立了 happens-before。'],
    traps: [['因為在自己的電腦測試正常，就使用 relaxed 發布資料', 'x86 的順序較嚴格，換到 ARM（手機、Apple 晶片）就可能出錯。依規則推理，不依測試結果。'], ['if (count > 0) --count; 以為 atomic 就安全', '檢查與修改是兩個動作，中間可被插入。要用 compare_exchange 迴圈，或改用 mutex。']],
    task: ['寫 try_take(std::atomic<int>& stock)，庫存大於 0 時減 1 並回傳 true，否則回傳 false；使用 compare_exchange_weak。', c`bool try_take(std::atomic<int>& stock) {
    int current = stock.load();
    while (current > 0) {
        if (stock.compare_exchange_weak(current, current - 1)) return true;
    }
    return false;
}`, ['stock.load()', 'while (current > 0)', 'compare_exchange_weak(current, current - 1)'], '失敗時 current 會自動更新成最新值，迴圈再判斷一次即可。'],
    quiz: ['relaxed 順序保證什麼？', ['先前寫入的所有資料都看得到', '只有該 atomic 變數自身的操作不可分割', '程式依原始碼順序執行', '什麼都不保證'], 1, '它不建立執行緒間的先後關係，因此不能用來發布其他資料。'],
    test: { cases: ['庫存 100，由 4 個執行緒搶購，成功次數應剛好 100。', '庫存為 0 時應立刻回傳 false，不會陷入迴圈。', '競爭結束後庫存應為 0，絕不可變成負數。'], code: c`#include <atomic>
#include <cassert>
#include <iostream>
#include <thread>
#include <vector>

bool try_take(std::atomic<int>& stock) {
    int current = stock.load();
    while (current > 0)
        if (stock.compare_exchange_weak(current, current - 1)) return true;
    return false;
}

int main() {
    std::atomic<int> stock = 100, sold = 0;
    {
        std::vector<std::jthread> buyers;
        for (int i = 0; i < 4; ++i)
            buyers.emplace_back([&] { for (int j = 0; j < 100; ++j) if (try_take(stock)) ++sold; });
    }
    assert(sold == 100);
    assert(stock == 0);
    assert(!try_take(stock));
    std::cout << "atomic ok\n";
}`, debug: '先把所有順序改回預設的 seq_cst。若問題消失，代表某處順序過鬆；若仍存在，則是演算法本身有誤。接著用 ThreadSanitizer 檢查，並畫出兩個執行緒的操作，逐一標出 release 與 acquire 配對；沒有配對連線的資料存取就是漏洞。', quiz: ['compare_exchange_weak 失敗後，current 會變成什麼？', ['保持不變', '變成 0', 'atomic 目前的實際值', '未定義'], 2, '它會把最新值寫回 expected 參數，方便迴圈直接重試。'] }
  },
  'allocators-pmr': {
    why: '每次 new 都要在堆積中尋找空間，配置零碎的小物件既花時間，也讓資料分散而降低快取效率。若一批物件會同時建立、同時丟棄，可以先準備一大塊緩衝區，配置時只要移動指標，最後整塊釋放。\n\nstd::pmr 把這種策略包裝成 memory_resource，容器型別維持 std::pmr::vector 不變，只在執行時傳入不同的資源。monotonic_buffer_resource 只增不還，速度最快，適合單次請求或單一畫格；unsynchronized_pool_resource 會重複利用，適合反覆增刪。最重要的規則是：資源必須活得比使用它的容器久。',
    code: c`#include <array>
#include <cstddef>
#include <iostream>
#include <memory_resource>
#include <string>
#include <vector>

class Counting : public std::pmr::memory_resource {
    void* do_allocate(std::size_t n, std::size_t align) override {
        ++calls;
        return std::pmr::new_delete_resource()->allocate(n, align);
    }
    void do_deallocate(void* p, std::size_t n, std::size_t align) override {
        std::pmr::new_delete_resource()->deallocate(p, n, align);
    }
    bool do_is_equal(const memory_resource& o) const noexcept override { return this == &o; }
public:
    int calls = 0;
};

int main() {
    Counting heap;
    {
        std::pmr::vector<std::pmr::string> names(&heap);
        for (int i = 0; i < 50; ++i) names.emplace_back("a name long enough to allocate");
    }
    int direct = heap.calls;
    heap.calls = 0;
    {
        std::array<std::byte, 16384> buffer;
        std::pmr::monotonic_buffer_resource pool(buffer.data(), buffer.size(), &heap);
        std::pmr::vector<std::pmr::string> names(&pool);
        for (int i = 0; i < 50; ++i) names.emplace_back("a name long enough to allocate");
    }
    std::cout << (direct > 50) << ' ' << heap.calls << '\n';
}`,
    out: '1 0',
    walk: ['Counting 計算真正向堆積要求的次數；直接使用時超過 50 次。', '改用堆疊上的 16 KB 緩衝區後，全部配置都在裡面完成，堆積次數為 0。', '元素是 std::pmr::string，vector 會自動把同一個資源傳給它；換成 std::string 就仍會使用堆積。', '變數宣告順序是 buffer、pool、names，解構時相反，確保容器先消失。'],
    traps: [['長時間存在的 vector 使用 monotonic resource', '每次擴充的舊空間都不會歸還，記憶體持續成長。它只適合短暫、一次丟棄的工作。'], ['回傳使用區域 pool 的 pmr 容器', '資源已銷毀，容器內的指標懸空。複製到使用預設資源的容器，或由呼叫端提供資源。']],
    task: ['寫 sum_with(std::pmr::memory_resource* memory, int n)，用該資源建立 std::pmr::vector<int>，放入 1 到 n 後回傳總和。', c`int sum_with(std::pmr::memory_resource* memory, int n) {
    std::pmr::vector<int> values(memory);
    for (int i = 1; i <= n; ++i) values.push_back(i);
    return std::accumulate(values.begin(), values.end(), 0);
}`, ['std::pmr::memory_resource*', 'std::pmr::vector<int> values(memory)', 'push_back'], '把資源指標傳給 pmr::vector 的建構子即可。'],
    quiz: ['monotonic_buffer_resource 最適合哪種情況？', ['長期執行並反覆增刪的快取', '多執行緒共用的配置器', '需要永久保存的資料', '一次請求中大量配置，結束後全部丟棄'], 3, '它不會個別歸還記憶體，因此適合整批建立、整批釋放的工作。'],
    test: { cases: ['容量足夠時，所有配置都應在緩衝區內完成。', '緩衝區剛好用完後應轉向上游資源，程式仍能正常運作。', '上游設為 null_memory_resource 且空間不足時，應拋出 bad_alloc，確認沒有偷偷使用堆積。'], code: c`#include <array>
#include <cassert>
#include <cstddef>
#include <iostream>
#include <memory_resource>
#include <new>
#include <vector>

int main() {
    std::array<std::byte, 256> buffer;
    {
        std::pmr::monotonic_buffer_resource pool(buffer.data(), buffer.size(), std::pmr::null_memory_resource());
        std::pmr::vector<int> v(&pool);
        v.reserve(10);
        v.push_back(1);
        auto* address = reinterpret_cast<std::byte*>(v.data());
        assert(address >= buffer.data() && address < buffer.data() + buffer.size());
        bool failed = false;
        try { v.reserve(1000); } catch (const std::bad_alloc&) { failed = true; }
        assert(failed && v.size() == 1 && v[0] == 1);
    }
    std::pmr::monotonic_buffer_resource fallback(buffer.data(), buffer.size());
    std::pmr::vector<int> big(1000, 7, &fallback);
    assert(big.back() == 7);
    std::cout << "pmr ok\n";
}`, debug: '懷疑仍在使用堆積時，把上游換成 null_memory_resource，一旦超出就會拋出例外並指出位置。使用後資料錯亂，則檢查資源與容器的宣告順序。導入前後都要量測；如果配置本來就不是熱點，pmr 只會增加複雜度。', quiz: ['測試時把上游設為 null_memory_resource 有什麼用途？', ['加快配置', '清空緩衝區', '讓超出緩衝區的配置立刻失敗並被發現', '避免例外'], 2, '預設上游會悄悄改用堆積，換成 null 才能證明所有配置都在預期範圍內。'] }
  },
  'constexpr-meta': {
    why: 'constexpr 函式在參數已知時可於編譯期計算，參數未知時則和一般函式一樣在執行期執行，同一份程式碼兩用。把結果存進 constexpr 變數或用在 static_assert，就能強制在編譯期完成。consteval 更嚴格，只能在編譯期呼叫，適合驗證常數設定。\n\n好處不只是速度：編譯期計算不允許未定義行為，溢位或越界會直接變成編譯錯誤，等於免費的檢查。if constexpr 可依型別選擇分支，未選中的分支不會實例化，取代了許多難懂的樣板技巧。',
    code: c`#include <array>
#include <iostream>
#include <string>
#include <string_view>
#include <type_traits>

constexpr int factorial(int n) { return n <= 1 ? 1 : n * factorial(n - 1); }

consteval int checked_port(int port) {
    if (port < 1024 || port > 65535) throw "port out of range";
    return port;
}

constexpr auto squares = [] {
    std::array<int, 5> table{};
    for (int i = 0; i < 5; ++i) table[i] = i * i;
    return table;
}();

template <typename T>
std::string show(const T& value) {
    if constexpr (std::is_arithmetic_v<T>) return "number " + std::to_string(value);
    else return "text " + std::string(value);
}

static_assert(factorial(5) == 120);
static_assert(squares[4] == 16);

int main() {
    constexpr int port = checked_port(8080);
    int n = 4;
    std::cout << port << ' ' << factorial(n) << ' ' << squares[3] << '\n';
    std::cout << show(7) << ", " << show(std::string_view("hi")) << '\n';
}`,
    out: '8080 24 9\nnumber 7, text hi',
    walk: ['factorial(5) 在編譯期驗證，factorial(n) 則在執行期計算，使用同一個函式。', 'checked_port(80) 會造成編譯錯誤，因為常數計算中不允許 throw。', 'squares 由立即執行的 lambda 產生，執行檔內直接就是算好的表。', 'if constexpr 讓字串不會進入 std::to_string 分支，否則無法編譯。'],
    traps: [['以為 constexpr 函式一定在編譯期執行', 'int x = factorial(5); 沒有這項保證。需要保證時，用 constexpr 變數接收，或改用 consteval。'], ['用遞迴樣板寫複雜的編譯期計算', '難讀、編譯慢。現在的 constexpr 支援迴圈與區域變數，寫成一般函式即可。']],
    task: ['寫 constexpr 函式 count_char(std::string_view text, char target)，回傳字元出現次數，並用 static_assert 驗證。', c`constexpr int count_char(std::string_view text, char target) {
    int count = 0;
    for (char ch : text) if (ch == target) ++count;
    return count;
}
static_assert(count_char("banana", 'a') == 3);`, ['constexpr int count_char(', 'std::string_view', 'static_assert('], '像一般函式一樣寫迴圈，再加上 constexpr。'],
    quiz: ['如何保證 factorial(5) 在編譯期算出？', ['呼叫它兩次', 'int x = factorial(5);', 'constexpr int x = factorial(5);', '加上 inline'], 2, 'constexpr 變數的初始值必須是常數運算式，因此強制在編譯期計算。'],
    test: { cases: ['一般數值以 static_assert 驗證，編譯通過就代表正確。', '0、1 等遞迴終止條件也要驗證。', '相同函式以執行期輸入再測一次，確認兩種情境結果一致。'], code: c`#include <cassert>
#include <iostream>
#include <string_view>

constexpr bool is_palindrome(std::string_view s) {
    while (s.size() > 1) {
        if (s.front() != s.back()) return false;
        s.remove_prefix(1);
        s.remove_suffix(1);
    }
    return true;
}
static_assert(is_palindrome("level"));
static_assert(is_palindrome("") && is_palindrome("a"));
static_assert(!is_palindrome("ab"));

int main() {
    std::string_view runtime = "abba";
    assert(is_palindrome(runtime));
    assert(!is_palindrome(runtime.substr(1)));
    std::cout << "constexpr ok\n";
}`, debug: '編譯器說「is not a constant expression」時，往下看註記，它會指出是哪一步不允許，常見原因是呼叫非 constexpr 函式、有號溢位或越界。先在執行期用相同輸入除錯，邏輯正確後再移回 static_assert。', quiz: ['在編譯期計算中發生有號整數溢位，結果是什麼？', ['繞回負數', '編譯錯誤', '執行時當機', '自動變成 long'], 1, '常數運算式不允許未定義行為，編譯器必須回報錯誤。'] }
  },
  'modules-build': {
    why: '傳統標頭是把文字原封不動貼進每個 .cpp，大型專案會重複解析同樣內容上千次，巨集也會互相干擾。C++20 模組只編譯一次介面，匯入者直接讀取結果，沒有 export 的名稱則完全看不到。\n\n採用前要知道限制：模組必須先編譯介面、再編譯使用者，建置工具得能分析相依順序（CMake 3.28 起正式支援，並需要 Ninja 與夠新的編譯器），而且各編譯器的介面檔格式互不相容，不能拿來散布。無論用不用模組，都要遵守 ODR（單一定義規則）：同一實體在整個程式只能有一種定義，否則屬於未定義行為，而且通常沒有任何警告。',
    code: c`// math.cppm
export module academy.math;

int helper(int value) { return value * value; }
export int square(int value) { return helper(value); }

// main.cpp
#include <iostream>
import academy.math;

int main() {
    std::cout << square(7) << '\n';
    // helper(7);  // 編譯錯誤：沒有匯出
}

// CMakeLists.txt
cmake_minimum_required(VERSION 3.28)
project(modules_demo LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 23)
add_executable(demo main.cpp)
target_sources(demo PRIVATE FILE_SET CXX_MODULES FILES math.cppm)

// 建置
cmake -S . -B build -G Ninja
cmake --build build
./build/demo`,
    noRun: true,
    out: '49',
    walk: ['export module 宣告這是模組介面檔；檔名的副檔名只是慣例，常見 .cppm 或 .ixx。', 'helper 沒有 export，其他檔案無法使用，也不會與別人的同名函式衝突。', 'FILE_SET CXX_MODULES 讓 CMake 掃描相依關係，自動先編譯 math.cppm。', '既有標頭仍可 #include；建議先從自己的內部程式庫開始，逐步轉換。'],
    traps: [['兩個 .cpp 各自定義同名但內容不同的 struct 或 inline 函式', '違反 ODR，連結器會任選一份。只供單檔使用的型別請放進匿名命名空間。'], ['在模組中 export 含有巨集的介面', '模組不會匯出巨集。需要的常數請改用 constexpr 變數。']],
    task: ['寫模組 academy.text：匯出 int count_words(int spaces)，回傳 spaces + 1；另寫不匯出的輔助函式 add_one。', c`export module academy.text;
int add_one(int value) { return value + 1; }
export int count_words(int spaces) { return add_one(spaces); }`, ['export module academy.text;', 'export int count_words(', 'int add_one('], '只有要公開的函式前面加 export。'],
    taskNoRun: true,
    quiz: ['兩個 .cpp 檔定義了同名但欄位不同的 struct Config，且都用在 inline 函式中，會怎樣？', ['一定出現連結錯誤', '編譯器自動改名', '違反 ODR，屬未定義行為，可能毫無警告', '後編譯的會取代前者'], 2, 'ODR 違規不要求工具診斷，所以要靠命名空間與單一標頭來避免。'],
    test: { cases: ['匯入模組後呼叫匯出的函式，應得到正確結果。', '同名型別放在不同檔案的匿名命名空間，應互不影響。', '呼叫未匯出的 helper 應編譯失敗，證明封裝有效。'], code: c`// 不需要模組支援也能練習：以命名空間模擬「匯出」與「隱藏」
#include <cassert>
#include <iostream>

namespace academy::math {
namespace detail { constexpr int helper(int v) { return v * v; } }
constexpr int square(int v) { return detail::helper(v); }
}
namespace { struct Config { int level = 3; }; }

template <typename T>
concept HasSquare = requires(T v) { academy::math::square(v); };
struct NotNumber {};
static_assert(HasSquare<int>);
static_assert(!HasSquare<NotNumber>);
static_assert(academy::math::square(-4) == 16);

int main() {
    assert(academy::math::square(0) == 0);
    assert(Config{}.level == 3);
    std::cout << "modules ok\n";
}`, debug: '「module not found」通常是編譯順序問題：確認介面檔列在 FILE_SET CXX_MODULES，並使用 Ninja。更換編譯器或旗標後，刪除 build 目錄重新產生。懷疑 ODR 違規時，GCC 可用 -flto -Wodr 協助找出不一致的定義。', quiz: ['更換編譯器版本後，模組建置失敗，應先做什麼？', ['重灌作業系統', '把 .cppm 改名', '移除所有 export', '刪除 build 目錄並重新產生，因為介面檔格式不相容'], 3, '編譯出的模組介面檔綁定編譯器版本與選項，不能沿用。'] }
  },
  performance: {
    why: '最佳化的第一步永遠是量測，因為直覺常常猜錯。先定義目標（例如 95% 的請求在 50 毫秒內），以最佳化模式（-O2）建置，用固定輸入重複執行取得基準，再用 perf 之類的 profiler 找出最花時間的函式。\n\n改善通常依這個順序最有效：換更好的演算法、減少不必要的工作與配置、改善資料排列，最後才是微調語法。資料排列的影響常被低估，因為從主記憶體讀取比從快取讀取慢上百倍，連續存放的 vector 往往比節點分散的結構快很多。每次只改一件事，並重新量測。',
    code: c`#include <algorithm>
#include <chrono>
#include <iostream>
#include <vector>

long long pair_slow(const std::vector<int>& v, int target) {
    long long steps = 0;
    for (std::size_t i = 0; i < v.size(); ++i)
        for (std::size_t j = i + 1; j < v.size(); ++j) {
            ++steps;
            if (v[i] + v[j] == target) return steps;
        }
    return steps;
}
long long pair_fast(const std::vector<int>& sorted, int target) {
    long long steps = 0;
    std::size_t lo = 0, hi = sorted.size() - 1;
    while (lo < hi) {
        ++steps;
        int sum = sorted[lo] + sorted[hi];
        if (sum == target) break;
        if (sum < target) ++lo; else --hi;
    }
    return steps;
}

int main() {
    std::vector<int> v(2000);
    for (int i = 0; i < 2000; ++i) v[i] = i * 2;
    auto start = std::chrono::steady_clock::now();
    long long slow = pair_slow(v, 1), fast = pair_fast(v, 1);
    auto elapsed = std::chrono::steady_clock::now() - start;
    std::cout << slow << " vs " << fast << '\n';
    std::cout << (elapsed.count() > 0 ? "measured" : "too fast") << '\n';
}`,
    out: '1999000 vs 1999\nmeasured',
    walk: ['目標 1 是奇數，所有元素都是偶數，所以永遠找不到，剛好是最壞情況。', '雙重迴圈約需 n²/2 步，兩端夾擠只需 n 步；n 越大差距越大。', '計算步數不受電腦速度影響，很適合驗證演算法是否真的改善。', '實際時間會浮動，正式比較應重複多次取中位數，或使用 Google Benchmark。'],
    traps: [['在 -O0 除錯版量測效能', '結果與正式版沒有可比性。使用 -O2 -g，保留符號供 profiler 顯示函式名稱。'], ['量測結果沒有被使用的計算', '編譯器可能整段刪除，得到不合理的 0 奈秒。輸出結果，或使用 benchmark::DoNotOptimize。']],
    task: ['寫 median_of(std::vector<double> samples)，回傳中位數（元素個數為奇數），使用 std::nth_element。', c`double median_of(std::vector<double> samples) {
    auto middle = samples.begin() + samples.size() / 2;
    std::nth_element(samples.begin(), middle, samples.end());
    return *middle;
}`, ['samples.size() / 2', 'std::nth_element(', '*middle'], 'nth_element 只保證第 n 個位置正確，比完整排序快。'],
    quiz: ['程式太慢，第一件該做的事是什麼？', ['把所有 vector 換成陣列', '加上更多執行緒', '用 profiler 找出時間花在哪裡', '改寫成組合語言'], 2, '沒有量測就動手，很容易最佳化到只佔 1% 時間的程式碼。'],
    test: { cases: ['新舊兩種做法對相同輸入，應得到完全相同的答案。', '空陣列與單一元素時，快速版本不可越界。', '資料量加倍時，步數應約為兩倍而不是四倍，用來防止效能退步。'], code: c`#include <cassert>
#include <iostream>
#include <vector>

struct Result { bool found; long steps; };
Result has_pair(const std::vector<int>& v, int target) {
    long steps = 0;
    if (v.size() < 2) return {false, 0};
    for (std::size_t lo = 0, hi = v.size() - 1; lo < hi;) {
        ++steps;
        int sum = v[lo] + v[hi];
        if (sum == target) return {true, steps};
        if (sum < target) ++lo; else --hi;
    }
    return {false, steps};
}
std::vector<int> evens(int n) { std::vector<int> v; for (int i = 0; i < n; ++i) v.push_back(i * 2); return v; }

int main() {
    assert(has_pair(evens(10), 10).found);
    assert(!has_pair({}, 1).found && !has_pair({1}, 2).found);
    long small = has_pair(evens(1000), 1).steps;
    long large = has_pair(evens(2000), 1).steps;
    assert(large <= small * 2 + 2);
    std::cout << "performance ok\n";
}`, debug: 'Linux 上執行 perf record -g ./app，再用 perf report 看哪個函式佔比最高，並往上看是誰呼叫它。若 CPU 使用率很低卻仍然慢，問題在等待 I/O 或鎖，而不是計算。修改後以相同輸入重測；沒有明顯改善就還原。', quiz: ['為什麼自動化測試檢查「步數」而不是「毫秒」？', ['毫秒不能比較', '步數不受機器負載影響，結果穩定', '步數比較大', 'chrono 不能用在測試'], 1, 'CI 機器的速度會浮動，以時間設門檻容易誤判；操作次數則每次相同。'] }
  }
};
