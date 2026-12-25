const c = String.raw;

export default {
  'c-cli': {
    lang: 'c',
    why: '這個專案要做學習紀錄工具，支援 add（新增分鐘與主題）、list、summary。重點不是功能多，而是分層：第一層解析參數，第二層處理資料規則，第三層負責檔案。main 只負責把三層接起來，這樣資料規則不用執行整個程式就能測試。\n\n命令列工具有共同慣例：正常結果寫到 stdout，錯誤訊息寫到 stderr，結束碼 0 表示成功、2 常表示用法錯誤。遵守這些慣例，工具才能和其他指令以管線組合。建議依序完成：先寫純資料函式與測試，再加上指令分派，最後才接檔案儲存。',
    code: c`#include <errno.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { MAX_ITEMS = 100, EXIT_USAGE = 2 };
typedef struct { int minutes; char topic[32]; } Entry;
typedef struct { Entry items[MAX_ITEMS]; size_t count; } Tracker;

static bool parse_minutes(const char *text, int *out) {
    char *end = NULL;
    errno = 0;
    long value = strtol(text, &end, 10);
    if (errno != 0 || end == text || *end != '\0' || value < 1 || value > 1440) return false;
    *out = (int)value;
    return true;
}
static bool tracker_add(Tracker *t, int minutes, const char *topic) {
    if (t->count == MAX_ITEMS || strlen(topic) >= sizeof t->items[0].topic) return false;
    Entry *e = &t->items[t->count++];
    e->minutes = minutes;
    strcpy(e->topic, topic);
    return true;
}
static int dispatch(Tracker *t, int argc, const char *const argv[]) {
    int minutes;
    if (argc == 4 && strcmp(argv[1], "add") == 0) {
        if (!parse_minutes(argv[2], &minutes)) { fprintf(stderr, "invalid minutes: %s\n", argv[2]); return EXIT_USAGE; }
        return tracker_add(t, minutes, argv[3]) ? EXIT_SUCCESS : EXIT_FAILURE;
    }
    if (argc == 2 && strcmp(argv[1], "summary") == 0) {
        int total = 0;
        for (size_t i = 0; i < t->count; ++i) total += t->items[i].minutes;
        printf("%zu entries, %d minutes\n", t->count, total);
        return EXIT_SUCCESS;
    }
    fprintf(stderr, "usage: tracker add MINUTES TOPIC | summary\n");
    return EXIT_USAGE;
}

int main(void) {
    Tracker tracker = {0};
    dispatch(&tracker, 4, (const char *const[]){"tracker", "add", "45", "pointers"});
    dispatch(&tracker, 4, (const char *const[]){"tracker", "add", "30", "structs"});
    int bad = dispatch(&tracker, 4, (const char *const[]){"tracker", "add", "30x", "oops"});
    dispatch(&tracker, 2, (const char *const[]){"tracker", "summary"});
    printf("exit=%d\n", bad);
    return 0;
}`,
    out: '2 entries, 75 minutes\nexit=2',
    walk: ['parse_minutes 用 strtol 並檢查 *end，才能拒絕 30x；atoi 會默默當成 30。', 'tracker_add 只管資料規則，完全不印訊息，因此容易測試。', 'dispatch 接收 argc 與 argv，示範用的 main 傳入固定參數；正式版直接改傳真正的 argc、argv。', '下一步：每次 add 以附加模式寫入一行到檔案，啟動時逐行讀回並重用 parse_minutes 驗證。'],
    traps: [['錯誤訊息用 printf 輸出', '會混入管線的資料。錯誤一律寫到 stderr。'], ['先修改資料再檢查參數', '失敗時會留下半筆紀錄。全部驗證通過後才寫入。']],
    task: ['加入 list 功能：寫 void tracker_list(const Tracker *t)，每筆印出「編號. 分鐘 主題」，編號從 1 開始。', c`void tracker_list(const Tracker *t) {
    for (size_t i = 0; i < t->count; ++i) {
        printf("%zu. %d %s\n", i + 1, t->items[i].minutes, t->items[i].topic);
    }
}`, ['const Tracker *', 'i < t->count', 'i + 1'], '索引從 0 開始，顯示時加 1；size_t 要用 %zu。'],
    taskPre: 'typedef struct { int minutes; char topic[32]; } Entry; typedef struct { Entry items[100]; size_t count; } Tracker;',
    quiz: ['使用者輸入 tracker add 30x math，最合適的反應是什麼？', ['當成 30 分鐘並繼續', '忽略並回傳 0', '在 stderr 說明錯誤並回傳非 0', '讓程式當機'], 2, '訊息寫到 stderr 並回傳非 0，使用者與腳本才都能得知失敗。'],
    test: { cases: ['合法的分鐘數應被接受並得到正確數值。', '1 與 1440 是允許範圍的兩端，0 與 1441 則應拒絕。', '空字串、"30x"、超大數字都應拒絕，而且不可改變輸出變數。'], code: c`#include <assert.h>
#include <errno.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>

bool parse_minutes(const char *text, int *out) {
    char *end = NULL;
    errno = 0;
    long value = strtol(text, &end, 10);
    if (errno != 0 || end == text || *end != '\0' || value < 1 || value > 1440) return false;
    *out = (int)value;
    return true;
}

int main(void) {
    int value = -7;
    assert(parse_minutes("45", &value) && value == 45);
    assert(parse_minutes("1", &value) && parse_minutes("1440", &value));
    value = -7;
    assert(!parse_minutes("0", &value) && !parse_minutes("1441", &value));
    assert(!parse_minutes("", &value) && !parse_minutes("30x", &value));
    assert(!parse_minutes("99999999999999999999", &value));
    assert(value == -7);
    puts("cli ok");
    return 0;
}`, debug: '指令沒反應時，先印出 argc 與每個 argv[i]，常見原因是主題含空白卻沒有加引號，參數數量因此不同。用 echo $? 查看結束碼，用 ./tracker summary 2>/dev/null 確認錯誤訊息沒有混進 stdout。', quiz: ['為什麼要檢查失敗時 value 仍是 -7？', ['-7 是合法分鐘數', '讓測試更長', '確認失敗時不會留下只處理一半的結果', 'C 語言規定'], 2, '呼叫端可依賴「失敗就不改變輸出」這項約定，避免誤用殘留數值。'] }
  },
  'cpp-library': {
    why: '這個專案要做一個別人能安心使用的小型函式庫。評估標準和寫應用程式不同：公開介面一旦發布就很難更改，所以要小、清楚，而且每一個承諾都有測試。本課以固定容量的環狀緩衝區為例，常用於保留最近 N 筆紀錄。\n\n設計時先寫使用範例，再決定介面。接著寫明前提與保證：容量必須大於 0、滿了會覆蓋最舊的一筆、拋出例外時物件不變。版本採語意化版本：修正錯誤增加 PATCH，新增功能增加 MINOR，不相容的改動增加 MAJOR。',
    code: c`#include <cstddef>
#include <iostream>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

namespace academy {
/// 保留最近 N 筆資料；滿了之後，push 會覆蓋最舊的一筆。
template <typename T>
class RingBuffer {
    std::vector<T> data_;
    std::size_t capacity_;
    std::size_t start_ = 0;
public:
    explicit RingBuffer(std::size_t capacity) : capacity_(capacity) {
        if (capacity == 0) throw std::invalid_argument("capacity must be positive");
        data_.reserve(capacity);
    }
    void push(T value) {
        if (data_.size() < capacity_) { data_.push_back(std::move(value)); return; }
        data_[start_] = std::move(value);
        start_ = (start_ + 1) % capacity_;
    }
    /// index 0 是最舊的一筆；超出範圍拋出 std::out_of_range。
    [[nodiscard]] const T& at(std::size_t index) const {
        if (index >= data_.size()) throw std::out_of_range("RingBuffer::at");
        return data_[(start_ + index) % data_.size()];
    }
    [[nodiscard]] std::size_t size() const noexcept { return data_.size(); }
    [[nodiscard]] std::size_t capacity() const noexcept { return capacity_; }
};
}

int main() {
    academy::RingBuffer<std::string> recent(3);
    for (const char* page : {"home", "math", "english", "music"}) recent.push(page);
    for (std::size_t i = 0; i < recent.size(); ++i) std::cout << recent.at(i) << ' ';
    std::cout << '\n';
    try { academy::RingBuffer<int> bad(0); }
    catch (const std::invalid_argument& e) { std::cout << e.what() << '\n'; }
}`,
    out: 'math english music \ncapacity must be positive',
    walk: ['容量 3 放入 4 筆，最舊的 home 被覆蓋。', 'start_ 指向最舊的一筆，at 依它換算實際位置。', '不提供內部 vector 的存取，日後可自由更換實作而不影響使用者。', '成員都會自行管理資源，因此不必寫任何特殊成員函式。', '交付時把類別放進 include/academy/ring_buffer.hpp，並附上 CMake target、使用範例與 CHANGELOG。'],
    traps: [['一開始就公開大量「可能有用」的函式', '每一個都要永久維護。先提供最少功能，有實際需求再增加。'], ['在修正版中改變「滿了就覆蓋」為「滿了就拋例外」', '這是不相容的行為改變，即使函式名稱沒變，也必須提高 MAJOR。']],
    task: ['為 RingBuffer 寫自由函式樣板 to_vector(const academy::RingBuffer<T>& buffer)，依舊到新回傳 std::vector<T>。', c`template <typename T>
std::vector<T> to_vector(const academy::RingBuffer<T>& buffer) {
    std::vector<T> result;
    result.reserve(buffer.size());
    for (std::size_t i = 0; i < buffer.size(); ++i) result.push_back(buffer.at(i));
    return result;
}`, ['std::vector<T> to_vector(', '.reserve(', 'buffer.at(i)'], '只使用公開介面就能完成，不需要成為成員函式。'],
    taskPre: 'namespace academy { template<typename T> struct RingBuffer { std::size_t size() const; const T& at(std::size_t) const; }; }',
    quiz: ['新增一個不影響舊程式碼的函式，版本 1.4.2 應改為多少？', ['1.4.3', '2.0.0', '不必更改', '1.5.0'], 3, '相容的新功能增加 MINOR，並把 PATCH 歸零。'],
    test: { cases: ['未滿時依加入順序取出，內容完全相同。', '容量為 1，以及覆蓋超過一整圈，是最容易算錯位置的情況。', '容量 0 與超出範圍的索引，應分別拋出文件所寫的例外。'], code: c`#include <cassert>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <utility>
#include <vector>

template <typename T>
class RingBuffer {
    std::vector<T> data_;
    std::size_t capacity_, start_ = 0;
public:
    explicit RingBuffer(std::size_t n) : capacity_(n) { if (!n) throw std::invalid_argument("capacity"); }
    void push(T v) {
        if (data_.size() < capacity_) { data_.push_back(std::move(v)); return; }
        data_[start_] = std::move(v);
        start_ = (start_ + 1) % capacity_;
    }
    const T& at(std::size_t i) const {
        if (i >= data_.size()) throw std::out_of_range("at");
        return data_[(start_ + i) % data_.size()];
    }
    std::size_t size() const { return data_.size(); }
};
template <typename E, typename F>
bool throws(F f) { try { f(); } catch (const E&) { return true; } return false; }

int main() {
    RingBuffer<int> b(3);
    for (int i = 1; i <= 8; ++i) b.push(i);
    assert(b.size() == 3 && b.at(0) == 6 && b.at(2) == 8);
    RingBuffer<int> one(1);
    one.push(1);
    one.push(2);
    assert(one.at(0) == 2);
    RingBuffer<std::unique_ptr<int>> moveonly(1);
    moveonly.push(std::make_unique<int>(5));
    assert(*moveonly.at(0) == 5);
    assert(throws<std::invalid_argument>([] { RingBuffer<int> bad(0); }));
    assert(throws<std::out_of_range>([&] { (void)b.at(3); }));
    std::cout << "library ok\n";
}`, debug: '使用者回報「連結不到」時，檢查樣板定義是否放在標頭、CMake 的 include 目錄是否為 PUBLIC。行為有誤時，請對方提供版本與最小重現程式，先把它寫成失敗的測試，再修正。發布前另外建立一個空專案，只依照 README 操作一次。', quiz: ['為什麼要用 unique_ptr 測試這個容器？', ['確認不支援 int', '確認它比較快', '確認 push 真的使用移動，沒有偷偷要求可複製', '避免使用 vector'], 2, 'unique_ptr 不能複製，只要實作有任何一處複製，程式就無法編譯。'] }
  },
  'c-project': {
    lang: 'c',
    why: '這個專案要做迷你的鍵值資料庫，核心是只附加紀錄檔（append-only log）：每次 put 都把新紀錄寫到檔案最後，從不修改舊內容。啟動時從頭讀一遍，在記憶體重建「鍵對應到最新值」的索引。\n\n這樣設計是為了應付當機。寫到一半斷電時，只有最後一筆可能不完整。每筆紀錄都附上長度與檢查碼，讀取時一旦不符就停下，捨棄尾端即可，前面的資料仍然完整。要保證真的寫入磁碟，需先 fflush 再呼叫 fsync；fflush 只把資料交給作業系統。紀錄檔過大時，再把最新值寫成新檔，以 rename 取代舊檔。',
    code: c`#define _DEFAULT_SOURCE
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>

typedef struct { char key[16]; int32_t value; uint32_t checksum; } Record;

static uint32_t hash_bytes(const void *data, size_t size) {
    const unsigned char *p = data;
    uint32_t h = 2166136261u;
    for (size_t i = 0; i < size; ++i) h = (h ^ p[i]) * 16777619u;
    return h;
}
static bool db_put(FILE *log, const char *key, int32_t value) {
    Record r = {0};
    if (strlen(key) >= sizeof r.key) return false;
    strcpy(r.key, key);
    r.value = value;
    r.checksum = hash_bytes(&r, offsetof(Record, checksum));
    if (fseek(log, 0, SEEK_END) != 0) return false;
    return fwrite(&r, sizeof r, 1, log) == 1 && fflush(log) == 0 && fsync(fileno(log)) == 0;
}
static bool db_get(FILE *log, const char *key, int32_t *value) {
    Record r;
    bool found = false;
    rewind(log);
    while (fread(&r, sizeof r, 1, log) == 1) {
        if (r.checksum != hash_bytes(&r, offsetof(Record, checksum))) break;
        if (strncmp(r.key, key, sizeof r.key) == 0) { *value = r.value; found = true; }
    }
    return found;
}

int main(void) {
    FILE *log = tmpfile();
    if (!log) return 1;
    int32_t value = 0;
    db_put(log, "math", 80);
    db_put(log, "music", 95);
    db_put(log, "math", 88);
    printf("math=%d\n", db_get(log, "math", &value) ? value : -1);
    fseek(log, 0, SEEK_END);
    fwrite("broken", 1, 6, log);
    printf("music=%d\n", db_get(log, "music", &value) ? value : -1);
    printf("found=%d\n", db_get(log, "art", &value));
    fclose(log);
    return 0;
}`,
    out: 'math=88\nmusic=95\nfound=0',
    walk: ['math 寫入兩次，讀取時以最後一筆為準，舊值仍留在檔案中。', '檢查碼涵蓋 checksum 之前的所有欄位；Record 以 {0} 初始化，鍵後面的空間才會固定為 0。', '寫入 broken 模擬只寫一半的紀錄；fread 讀不到完整一筆就停止，前面不受影響。', '這個版本每次 get 都掃描全檔；下一步是啟動時掃描一次，把鍵與檔案位移存進雜湊表。'],
    traps: [['以為 fwrite 成功就等於已寫入磁碟', '資料可能還在緩衝區。重要寫入要檢查 fflush 與 fsync 的結果。'], ['直接覆寫整個資料檔', '中途當機會兩份皆失。先寫暫存檔並 fsync，再用 rename 原子取代。']],
    task: ['寫 record_valid(const Record *r)：檢查碼正確，且 key 陣列內含有結尾的 \'\\0\' 才回傳 true。', c`bool record_valid(const Record *r) {
    if (memchr(r->key, '\0', sizeof r->key) == NULL) return false;
    return r->checksum == hash_bytes(r, offsetof(Record, checksum));
}`, ['memchr(r->key', 'offsetof(Record, checksum)', 'r->checksum =='], '檔案內容不可信，使用字串函式前要先確認有結尾。'],
    taskPre: '#include <stddef.h>\ntypedef struct { char key[16]; int32_t value; uint32_t checksum; } Record; uint32_t hash_bytes(const void *data, size_t size);',
    quiz: ['附加寫入到一半時斷電，重新啟動後應如何處理？', ['刪除整個資料庫', '忽略檢查碼照樣讀取', '保留前面正確的紀錄，捨棄尾端不完整的一筆', '把舊資料全部重寫'], 2, '舊紀錄從未被修改，因此只有尾端那一筆可能損壞。'],
    test: { cases: ['寫入後讀回應相同；同一鍵寫兩次應得到最新值。', '在檔案的每一個位元組位置截斷，讀回的紀錄數都應等於完整的筆數。', '改變任何一個位元組，該筆紀錄應被檢查碼拒絕。'], code: c`#include <assert.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

typedef struct { char key[16]; int32_t value; uint32_t checksum; } Record;
uint32_t hash_bytes(const void *data, size_t n) {
    const unsigned char *p = data;
    uint32_t h = 2166136261u;
    while (n--) h = (h ^ *p++) * 16777619u;
    return h;
}
Record make_record(const char *key, int32_t value) {
    Record r = {.value = value};
    strncpy(r.key, key, sizeof r.key - 1);
    r.checksum = hash_bytes(&r, offsetof(Record, checksum));
    return r;
}
size_t recover(const unsigned char *data, size_t size) {
    size_t count = 0;
    Record r;
    while (size - count * sizeof r >= sizeof r) {
        memcpy(&r, data + count * sizeof r, sizeof r);
        if (r.checksum != hash_bytes(&r, offsetof(Record, checksum))) break;
        ++count;
    }
    return count;
}

int main(void) {
    Record rows[3] = {make_record("a", 1), make_record("b", 2), make_record("a", 3)};
    unsigned char disk[sizeof rows];
    memcpy(disk, rows, sizeof rows);
    for (size_t cut = 0; cut <= sizeof disk; ++cut)
        assert(recover(disk, cut) == cut / sizeof(Record));
    disk[sizeof(Record) + 3] ^= 1u;
    assert(recover(disk, sizeof disk) == 1);
    puts("minidb ok");
    return 0;
}`, debug: '用 xxd data.log | head 直接查看檔案內容，對照每筆紀錄的大小。檢查碼時對時錯，多半是 struct 的填充位元組或鍵後方沒有清零。資料消失則在寫入後以 kill -9 結束程式再重啟，確認哪一步之後的資料才真正安全。', quiz: ['為什麼要在每一個位元組位置都截斷一次？', ['檔案系統規定', '當機可能發生在任何時刻，窮舉能涵蓋所有中斷點', '讓檔案變小', '測試執行速度'], 1, '只測一兩個位置容易漏掉剛好在紀錄邊界的錯誤，而檔案很小，窮舉成本不高。'] }
  },
  'server-project': {
    lang: 'c',
    why: '這個專案要做能同時服務許多連線的伺服器。每個連線開一個執行緒雖然簡單，但上千連線會耗盡記憶體；因此改用事件迴圈：所有 socket 設為非阻塞，由 poll 或 epoll 告知「哪些可以讀寫」，一個執行緒就能管理全部連線，耗時工作再交給固定數量的 worker。\n\n最重要的觀念是反壓（backpressure）。請求比處理快時，若佇列沒有上限，記憶體會一路成長直到當機。因此每個佇列與緩衝區都要有容量，滿了就明確拒絕（例如回應 busy），讓系統在高負載下變慢但不倒下。另外 TCP 是位元組流，一次 read 可能只收到半行，也可能收到三行，必須自行緩衝並切割。',
    code: c`#define _DEFAULT_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

typedef struct { char data[32]; size_t used; } Buffer;

/* 取出所有完整的行並回應；回傳 false 表示應關閉連線 */
static bool on_readable(int fd, Buffer *b) {
    ssize_t n = read(fd, b->data + b->used, sizeof b->data - b->used);
    if (n == 0) return false;
    if (n < 0) return errno == EAGAIN || errno == EINTR;
    b->used += (size_t)n;
    char *newline;
    while ((newline = memchr(b->data, '\n', b->used)) != NULL) {
        size_t length = (size_t)(newline - b->data) + 1;
        printf("request: %.*s\n", (int)length - 1, b->data);
        if (write(fd, "ok\n", 3) != 3) return false;
        memmove(b->data, b->data + length, b->used - length);
        b->used -= length;
    }
    return b->used < sizeof b->data;
}

int main(void) {
    int pair[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, pair) != 0) return 1;
    fcntl(pair[0], F_SETFL, fcntl(pair[0], F_GETFL) | O_NONBLOCK);
    const char *chunks[] = {"hel", "lo\nping\nby", "e\n"};
    Buffer buffer = {0};
    for (size_t i = 0; i < 3; ++i) {
        if (write(pair[1], chunks[i], strlen(chunks[i])) < 0) return 1;
        struct pollfd item = {.fd = pair[0], .events = POLLIN};
        if (poll(&item, 1, 1000) == 1 && (item.revents & POLLIN)) on_readable(pair[0], &buffer);
        printf("waiting bytes: %zu\n", buffer.used);
    }
    close(pair[0]);
    close(pair[1]);
    return 0;
}`,
    out: 'waiting bytes: 3\nrequest: hello\nrequest: ping\nwaiting bytes: 2\nrequest: bye\nwaiting bytes: 0',
    walk: ['socketpair 建立一對互通的 socket，不需要連接埠就能練習協定處理。', '第一次只收到 hel，沒有換行，因此留在緩衝區等待。', '第二次收到兩行又多兩個字；while 會處理所有完整的行，其餘用 memmove 移到前面。', '緩衝區滿了仍沒有換行就回傳 false 關閉連線，防止惡意客戶端無限傳送。', '正式版把 pollfd 擴充成陣列，第 0 個放監聽 socket，其餘是各連線與自己的 Buffer。'],
    traps: [['假設一次 write 會送完所有資料', '非阻塞 socket 可能只寫入部分，或回傳 EAGAIN。未送出的部分要存進輸出緩衝區，等待 POLLOUT。'], ['在事件迴圈中查詢資料庫或 sleep', '其他所有連線都會停住。耗時工作交給 worker，並限制佇列長度。']],
    task: ['寫 queue_try_push(Queue *q, int job)：容量為 QUEUE_CAPACITY，滿了回傳 false；使用 q->jobs、q->head、q->count。', c`bool queue_try_push(Queue *q, int job) {
    if (q->count == QUEUE_CAPACITY) return false;
    q->jobs[(q->head + q->count) % QUEUE_CAPACITY] = job;
    ++q->count;
    return true;
}`, ['q->count == QUEUE_CAPACITY', 'return false', '% QUEUE_CAPACITY'], '寫入位置是 (head + count) 對容量取餘數；多執行緒版本要在外層持有鎖。'],
    taskPre: 'enum { QUEUE_CAPACITY = 8 }; typedef struct { int jobs[QUEUE_CAPACITY]; size_t head, count; } Queue;',
    quiz: ['工作佇列滿了，伺服器最合適的反應是什麼？', ['把佇列無限加大', '讓事件迴圈停下等待', '立即回應忙碌，請客戶端稍後再試', '關閉整台伺服器'], 2, '明確拒絕能保護系統，也讓客戶端知道應延後重試。'],
    test: { cases: ['一次收到完整的一行，應解析出一個請求。', '把同一段資料切成每次 1 位元組送入，結果應與一次送入完全相同。', '沒有換行且超過緩衝區上限的資料，應回報錯誤並關閉連線。'], code: c`#include <assert.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

typedef struct { char data[16]; size_t used; int requests; } Conn;
bool feed(Conn *c, const char *bytes, size_t n) {
    for (size_t i = 0; i < n; ++i) {
        if (bytes[i] == '\n') { ++c->requests; c->used = 0; continue; }
        if (c->used == sizeof c->data) return false;
        c->data[c->used++] = bytes[i];
    }
    return true;
}

int main(void) {
    const char *input = "hello\nping\nby";
    Conn whole = {0}, pieces = {0};
    assert(feed(&whole, input, strlen(input)));
    for (size_t i = 0; i < strlen(input); ++i) assert(feed(&pieces, input + i, 1));
    assert(whole.requests == 2 && whole.used == 2);
    assert(pieces.requests == whole.requests && pieces.used == whole.used);
    Conn flood = {0};
    assert(feed(&flood, "0123456789abcdef", 16));
    assert(!feed(&flood, "x", 1));
    assert(feed(&(Conn){0}, "\n\n", 2));
    puts("server ok");
    return 0;
}`, debug: '用 nc 127.0.0.1 9000 手動輸入來測試，或用 printf "a\\nb\\n" | nc 一次送出多行。CPU 使用率 100% 通常是對沒有資料要送的連線仍監聽 POLLOUT，或沒有處理 POLLHUP。連線數持續增加則用 ls /proc/PID/fd | wc -l，確認每條錯誤路徑都有 close。', quiz: ['逐位元組送入的測試，主要用來發現哪一種錯誤？', ['誤以為一次 read 等於一個完整訊息', '連接埠被占用', '效能不足', 'DNS 設定錯誤'], 0, '真實網路會任意切割資料，程式必須和切割方式無關。'] }
  },
  'cpp-app': {
    why: '這個專案要做遊戲或桌面動畫的核心。主迴圈每一輪稱為一個 frame：讀取輸入、更新狀態、繪製畫面。60 FPS 代表每輪只有約 16.7 毫秒，所以檔案載入等耗時工作必須放到背景。\n\n如果更新量直接乘上每幀時間，不同電腦的物理結果就會不同。常用做法是固定時間步長：把經過時間累積起來，每滿一個步長就更新一次，繪圖則依螢幕速度進行。資料方面採用 ECS 概念：實體只是編號，位置與速度等元件各自存放在連續陣列，系統一次處理一整批，快取效率高，也不需要很深的繼承結構。',
    code: c`#include <algorithm>
#include <iostream>
#include <vector>

struct Position { double x, y; };
struct Velocity { double x, y; };

class World {
    std::vector<Position> positions_;
    std::vector<Velocity> velocities_;
public:
    std::size_t spawn(Position p, Velocity v) {
        positions_.push_back(p);
        velocities_.push_back(v);
        return positions_.size() - 1;
    }
    void update(double dt) {
        for (std::size_t i = 0; i < positions_.size(); ++i) {
            positions_[i].x += velocities_[i].x * dt;
            positions_[i].y += velocities_[i].y * dt;
        }
    }
    const Position& position(std::size_t id) const { return positions_.at(id); }
};

class FixedStep {
    double step_, max_lag_, lag_ = 0;
public:
    FixedStep(double step, double max_lag) : step_(step), max_lag_(max_lag) {}
    template <typename F>
    int advance(double elapsed, F&& update) {
        lag_ = std::min(lag_ + elapsed, max_lag_);
        int count = 0;
        for (; lag_ >= step_; lag_ -= step_, ++count) update(step_);
        return count;
    }
};

int main() {
    World world;
    auto player = world.spawn({0, 0}, {8, 4});
    FixedStep clock(0.125, 0.5);
    for (double frame : {0.0625, 0.0625, 0.25, 10.0})
        std::cout << clock.advance(frame, [&](double dt) { world.update(dt); }) << ' ';
    std::cout << '\n' << world.position(player).x << ',' << world.position(player).y << '\n';
}`,
    out: '0 1 2 4 \n7,3.5',
    walk: ['第一幀只累積 0.0625 秒，不足一個步長，所以不更新；第二幀湊滿才更新一次。', '最後一幀卡住 10 秒，max_lag 將補算限制在 0.5 秒（4 次），避免越補越慢的死亡螺旋。', '共更新 7 次、每次 0.125 秒，位移剛好是 8×0.875 = 7，與幀率無關。', '步長選 0.125 是因為能以二進位精確表示，示範時沒有捨入誤差；實際常用 1/60 秒。', '下一步：以 RAII 包裝 SDL 或 GLFW 視窗，並用佇列接收背景載入完成的資源。'],
    traps: [['在更新迴圈中載入圖片', '畫面會停頓。由背景執行緒讀檔與解碼，主執行緒只負責最後上傳。'], ['系統走訪途中直接刪除實體', '索引會錯位。先收集到待刪清單，整輪結束後再一起處理。']],
    task: ['寫 lerp(double previous, double current, double alpha)：在兩次更新之間插值，讓畫面平滑；alpha 要限制在 0～1。', c`double lerp(double previous, double current, double alpha) {
    alpha = std::clamp(alpha, 0.0, 1.0);
    return previous + (current - previous) * alpha;
}`, ['std::clamp(alpha, 0.0, 1.0)', '(current - previous) * alpha'], 'alpha 是剩餘累積時間除以步長，代表距離下一次更新的比例。'],
    quiz: ['為什麼要限制累積時間的上限？', ['讓遊戲跑得更快', '避免卡頓後需要補算太多次，導致越來越慢', '降低螢幕解析度', '讓座標不會是負數'], 1, '補算本身也花時間；沒有上限時，一次卡頓就可能永遠追不上。'],
    test: { cases: ['相同總時間、不同幀率，最後位置應完全相同。', '經過時間為 0，或小於一個步長時，不應更新。', '極長的一幀應被上限截住，更新次數不可超過設定值。'], code: c`#include <algorithm>
#include <cassert>
#include <iostream>

struct FixedStep {
    double step, max_lag, lag = 0;
    template <typename F>
    int advance(double elapsed, F&& f) {
        lag = std::min(lag + elapsed, max_lag);
        int n = 0;
        for (; lag >= step; lag -= step, ++n) f(step);
        return n;
    }
};
double simulate(int frames, double frame_time) {
    FixedStep clock{0.125, 1.0};
    double x = 0;
    for (int i = 0; i < frames; ++i) clock.advance(frame_time, [&](double dt) { x += 8 * dt; });
    return x;
}

int main() {
    assert(simulate(64, 0.0625) == simulate(16, 0.25));
    assert(simulate(16, 0.25) == 32);
    FixedStep clock{0.125, 1.0};
    auto nothing = [](double) {};
    assert(clock.advance(0, nothing) == 0);
    assert(clock.advance(0.0625, nothing) == 0);
    assert(clock.advance(100, nothing) == 8);
    std::cout << "game core ok\n";
}`, debug: '畫面不順時，先記錄每幀耗時並看最差的 1%，不要只看平均 FPS。把更新、繪製、載入分開計時，就能知道是誰超出預算。物件抖動多半是缺少插值；不同電腦結果不同，則檢查是否有系統直接使用了每幀時間而不是固定步長。', quiz: ['64 幀×0.0625 秒與 16 幀×0.25 秒結果相同，證明了什麼？', ['兩者耗用的 CPU 相同', '螢幕更新率相同', '模擬結果與幀率無關', '畫面沒有延遲'], 2, '總時間相同就得到相同狀態，不同效能的電腦才會有一致的遊戲行為。'] }
  },
  capstone: {
    why: '總整專案把前面的能力組合成可交付的產品：以現代 C++ 撰寫核心，對外提供穩定的 C ABI，再附上命令列工具。建議題目是「文字統計引擎」：範圍小，卻會碰到輸入驗證、效能、跨語言介面與打包。\n\n請分成五個里程碑，每個都要能執行並通過測試。一、核心函式與單元測試；二、C 介面與例外轉換；三、CLI 與結束碼；四、sanitizer、fuzz 與效能基準；五、三平台 CI、版本與安裝說明。不要等到最後才加測試。完成的定義也要先寫下來，例如「任何輸入都不會當機」「10 MB 檔案在 1 秒內完成」，才能客觀判斷是否完成。',
    code: c`#include <cctype>
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <string>
#include <string_view>

// 1. 核心：純函式，不碰檔案與輸出
namespace academy {
struct Stats { std::uint64_t lines = 0, words = 0, bytes = 0; };

Stats analyze(std::string_view text) {
    Stats s;
    s.bytes = text.size();
    bool in_word = false;
    for (unsigned char ch : text) {
        if (ch == '\n') ++s.lines;
        bool space = std::isspace(ch) != 0;
        if (!space && !in_word) ++s.words;
        in_word = !space;
    }
    return s;
}
}

// 2. C ABI：固定配置的結構、錯誤碼、不外漏例外
extern "C" {
typedef struct { std::uint64_t lines, words, bytes; } academy_stats_v1;
std::int32_t academy_analyze_v1(const char* data, std::size_t size, academy_stats_v1* out) noexcept {
    if ((!data && size > 0) || !out) return 1;
    try {
        auto s = academy::analyze(size ? std::string_view(data, size) : std::string_view());
        *out = {s.lines, s.words, s.bytes};
        return 0;
    } catch (...) { return 2; }
}
}

// 3. CLI：只負責輸入、輸出與結束碼
int main() {
    std::string text = "Hello modern C++\nship it\n";
    academy_stats_v1 stats{};
    if (academy_analyze_v1(text.data(), text.size(), &stats) != 0) return 1;
    std::cout << stats.lines << ' ' << stats.words << ' ' << stats.bytes << '\n';
    std::cout << "invalid: " << academy_analyze_v1(nullptr, 5, &stats) << '\n';
}`,
    out: '2 5 25\ninvalid: 1',
    walk: ['三層的依賴只有一個方向：CLI 使用 C 介面，C 介面使用核心，核心不知道外面是誰。', 'analyze 用 unsigned char 走訪，因為把負值傳給 isspace 是未定義行為，中文 UTF-8 就會碰到。', '函式與結構名稱帶有 _v1，日後需要改欄位時新增 _v2，舊程式仍可使用。', 'main 為了示範使用固定文字；正式版改以二進位模式分塊讀檔，並把 in_word 狀態跨區塊保留。', '驗收時附上：README、CHANGELOG、CMake 安裝規則、測試報告與效能基準。'],
    traps: [['先花數週設計完整架構，才寫第一支可執行程式', '先讓最小功能從頭走到尾，再逐步加深；架構在有實際程式碼後才看得準。'], ['分塊讀檔時，每塊各自計算後直接相加', '剛好被切開的字會多算一次。必須把「是否在字中」的狀態帶到下一塊。']],
    task: ['寫可分塊處理的 class Counter：feed(std::string_view chunk) 可多次呼叫，words() const 回傳總字數，被切開的字不可重複計算。', c`class Counter {
    std::uint64_t words_ = 0;
    bool in_word_ = false;
public:
    void feed(std::string_view chunk) {
        for (unsigned char ch : chunk) {
            bool space = std::isspace(ch) != 0;
            if (!space && !in_word_) ++words_;
            in_word_ = !space;
        }
    }
    std::uint64_t words() const { return words_; }
};`, ['bool in_word_', 'feed(std::string_view', '!space && !in_word_', 'words() const'], '把 in_word 從區域變數改成成員，就能跨區塊保留。'],
    quiz: ['為什麼核心函式不應直接讀檔並印出結果？', ['C++ 不允許', '印出會改變字數', '會讓檔案變大', '分離後才容易測試，也能被 CLI、C 介面與其他程式重複使用'], 3, '純函式只依賴輸入，可用記憶體中的字串直接測試，不需準備檔案。'],
    test: { cases: ['與 wc 指令比對一般文字的行數、字數與位元組數。', '空輸入、只有空白、結尾沒有換行、中文 UTF-8，都不可當機或多算。', '任意切割位置分塊輸入，結果都應與一次輸入相同；空指標則應回傳錯誤碼。'], code: c`#include <cassert>
#include <cctype>
#include <cstdint>
#include <iostream>
#include <string_view>

class Counter {
    std::uint64_t words_ = 0;
    bool in_word_ = false;
public:
    void feed(std::string_view chunk) {
        for (unsigned char ch : chunk) {
            bool space = std::isspace(ch) != 0;
            if (!space && !in_word_) ++words_;
            in_word_ = !space;
        }
    }
    std::uint64_t words() const { return words_; }
};
std::uint64_t count(std::string_view text) { Counter c; c.feed(text); return c.words(); }

int main() {
    assert(count("Hello modern C++\nship it\n") == 5);
    assert(count("") == 0 && count(" \n\t ") == 0 && count("end") == 1);
    assert(count("你好 世界") == 2);
    std::string_view text = "split these words anywhere";
    for (std::size_t cut = 0; cut <= text.size(); ++cut) {
        Counter c;
        c.feed(text.substr(0, cut));
        c.feed(text.substr(cut));
        assert(c.words() == 4);
    }
    std::cout << "capstone ok\n";
}`, debug: '先判斷問題在哪一層：直接以字串呼叫核心，正確的話再測 C 介面，最後才看 CLI。結果與 wc 不同時，用 xxd 檢查是否有 \\r\\n 或 BOM。每修正一個錯誤就加一個測試，並在 CHANGELOG 記下影響與版本。', quiz: ['總整專案怎樣才算完成？', ['程式碼超過一千行', '在自己的電腦能執行', '使用了所有學過的語法', '事先寫下的驗收條件全部通過，且可在乾淨環境重現'], 3, '可驗證的條件與可重現的環境，才能讓別人確認並信任成果。'] }
  }
};
