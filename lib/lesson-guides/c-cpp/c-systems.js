const c = String.raw;

export default {
  'headers-linkage': {
    why: '每個 .c 檔連同它 #include 的內容，稱為一個翻譯單元，會各自獨立編譯。標頭放「宣告」讓各檔知道函式長什麼樣，.c 檔放唯一一份「定義」。違反這個分工，就會出現重複定義或找不到符號。\n\ninclude guard 避免同一翻譯單元重複載入標頭，但它不能防止兩個 .c 檔各有一份定義。不打算公開的函式要加 static（內部連結），既避免撞名，也讓編譯器能在沒人使用時提醒你。若標頭只宣告 struct 名稱而不公開欄位，呼叫端就無法依賴內部細節，稱為不透明型別。',
    code: c`/* counter.h */
#ifndef COUNTER_H
#define COUNTER_H
typedef struct Counter Counter;
Counter *counter_create(void);
int counter_next(Counter *self);
void counter_destroy(Counter *self);
#endif

/* counter.c */
#include <stdlib.h>
struct Counter { int value; };
static int step(int value) { return value + 1; }
Counter *counter_create(void) { return calloc(1, sizeof(Counter)); }
int counter_next(Counter *self) { return self->value = step(self->value); }
void counter_destroy(Counter *self) { free(self); }

/* main.c */
#include <stdio.h>
int main(void) {
    Counter *counter = counter_create();
    if (!counter) return 1;
    counter_next(counter);
    printf("%d\n", counter_next(counter));
    counter_destroy(counter);
    return 0;
}`,
    out: '2',
    walk: ['三段分屬三個檔案；實際拆檔時，counter.c 與 main.c 都要加上 #include "counter.h"。', 'main.c 只看得到 Counter 這個名字，不能存取 value，日後改內部欄位也不必修改呼叫端。', 'step 加了 static，其他檔案即使也有 step，連結時也不會衝突。', '建置方式：gcc -c counter.c、gcc -c main.c，再把兩個 .o 連結起來。'],
    traps: [['在標頭寫 int total = 0;', '每個引入它的 .c 都會產生一份定義，連結時出現 multiple definition。標頭寫 extern int total;，只在一個 .c 定義。'], ['標頭沒有引入自己需要的型別', '能否編譯就取決於引入順序。讓 counter.c 第一行就引入 counter.h，便能立即發現遺漏。']],
    task: ['寫 stack.h 的內容：include guard、不透明型別 Stack，以及 stack_push(Stack *self, int value) 的宣告（回傳 bool）。', c`#ifndef STACK_H
#define STACK_H
#include <stdbool.h>
typedef struct Stack Stack;
bool stack_push(Stack *self, int value);
#endif`, ['#ifndef', '#define', 'typedef struct Stack Stack', 'bool stack_push('], '使用了 bool，標頭就必須自己引入 <stdbool.h>。'],
    quiz: ['include guard 可以防止什麼？', ['兩個 .c 檔定義同名函式', '同一翻譯單元重複載入同一個標頭', '函式沒有實作', '記憶體洩漏'], 1, 'guard 只在單一翻譯單元內有效，跨 .c 檔的重複定義要靠「標頭只放宣告」解決。'],
    test: { cases: ['透過公開函式建立、使用、銷毀物件，行為應正確。', '連續引入標頭兩次應能編譯，證明 include guard 有效。', '呼叫端嘗試存取 counter->value 應編譯失敗，證明封裝有效。'], code: c`#include <assert.h>
#include <stdio.h>
#include <stdlib.h>

#ifndef COUNTER_H
#define COUNTER_H
typedef struct Counter Counter;
Counter *counter_create(void);
int counter_next(Counter *self);
#endif
#ifndef COUNTER_H
#error "include guard failed"
#endif

struct Counter { int value; };
Counter *counter_create(void) { return calloc(1, sizeof(Counter)); }
int counter_next(Counter *self) { return ++self->value; }

int main(void) {
    Counter *a = counter_create(), *b = counter_create();
    assert(a && b);
    assert(counter_next(a) == 1 && counter_next(a) == 2);
    assert(counter_next(b) == 1);
    free(a);
    free(b);
    puts("linkage ok");
    return 0;
}`, debug: '連結錯誤先分兩類：undefined reference 代表少一份定義，multiple definition 代表多一份。用 nm counter.o main.o 查看：T 是定義、U 是需要、小寫 t 是 static。對照後就知道該補哪個檔案，或哪個定義該移出標頭。', quiz: ['nm 顯示某函式為小寫 t，代表什麼？', ['找不到定義', '該函式從未被編譯', '它是 static，只在該物件檔內可見', '它是巨集'], 2, '大寫 T 為外部可見的函式，小寫 t 表示內部連結。'] }
  },
  'file-io': {
    why: 'FILE* 帶有緩衝區，fwrite 成功只代表資料進了緩衝區，還不一定到磁碟；fflush 把它交給作業系統，fclose 也會這麼做，因此兩者的回傳值都要檢查。讀取時，fread 回傳實際讀到的「項目數」，少於要求可能是檔案結束，也可能是錯誤，要用 feof 與 ferror 分辨。\n\n存成二進位檔時，不要直接寫出整個 struct，因為補空與位元組順序（endian）會隨平台改變。應先定義格式：識別碼、版本、每個欄位幾個位元組、哪個位元組在前，再逐位元組編碼。',
    code: c`#include <stdint.h>
#include <stdio.h>

static void put_u32(uint8_t out[4], uint32_t v) {
    for (int i = 0; i < 4; ++i) out[i] = (uint8_t)(v >> (8 * i));
}
static uint32_t get_u32(const uint8_t in[4]) {
    uint32_t v = 0;
    for (int i = 0; i < 4; ++i) v |= (uint32_t)in[i] << (8 * i);
    return v;
}

int main(void) {
    FILE *file = tmpfile();
    if (!file) return 1;
    uint8_t raw[4];
    put_u32(raw, 1025);
    if (fwrite(raw, 1, sizeof raw, file) != sizeof raw || fflush(file) != 0) return 1;

    rewind(file);
    uint8_t back[4];
    size_t got = fread(back, 1, sizeof back, file);
    printf("%zu bytes, value=%u\n", got, get_u32(back));
    printf("%d %d\n", back[0], back[1]);
    size_t next = fread(back, 1, 1, file);
    printf("next=%zu eof=%d\n", next, feof(file) != 0);
    fclose(file);
    return 0;
}`,
    out: '4 bytes, value=1025\n1 4\nnext=0 eof=1',
    walk: ['put_u32 固定以低位元組在前（little-endian）寫出，在任何 CPU 上結果都一樣。', '1025 = 4 × 256 + 1，所以前兩個位元組是 1 與 4。', '把 fread 的 size 設為 1、count 設為長度，回傳值就是位元組數，最容易判斷短讀。', '讀到結尾後再讀一次才會設定 eof，因此不能在讀取前用 feof 預測。'],
    traps: [['while (!feof(file)) { fgets(...); }', '最後一筆會被處理兩次。改用 while (fgets(line, sizeof line, file)) 讓讀取結果控制迴圈。'], ['Windows 上用 "w" 寫二進位資料', '換行會被轉換而破壞內容。二進位檔一律使用 "wb"、"rb"。']],
    task: ['寫 count_lines(FILE *file)，回傳 \'\\n\' 的數量；讀取錯誤時回傳 -1。', c`long count_lines(FILE *file) {
    long lines = 0;
    int ch;
    while ((ch = fgetc(file)) != EOF) {
        if (ch == '\n') ++lines;
    }
    return ferror(file) ? -1 : lines;
}`, ['int ch', '!= EOF', 'ferror(file)'], 'ch 必須是 int，才能分辨 EOF 與字元 0xFF。'],
    quiz: ['為什麼 fgetc 的結果要存進 int，而不是 char？', ['int 比較快', 'EOF 必須能與所有合法位元組區分', 'char 不能存英文字母', 'C 不允許 char 變數'], 1, 'EOF 是負值；若存進 char，可能和合法的 0xFF 混淆，或永遠不等於 EOF。'],
    test: { cases: ['寫入後讀回，數值應完全相同。', '以 0、UINT32_MAX 測試最小與最大值，確認每個位元組都有處理。', '檔案只有 3 個位元組時應回報失敗，不可用未初始化的第 4 個位元組組出數值。'], code: c`#include <assert.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

bool write_u32(FILE *f, uint32_t v) {
    uint8_t b[4] = {(uint8_t)v, (uint8_t)(v >> 8), (uint8_t)(v >> 16), (uint8_t)(v >> 24)};
    return fwrite(b, 1, 4, f) == 4;
}
bool read_u32(FILE *f, uint32_t *v) {
    uint8_t b[4];
    if (fread(b, 1, 4, f) != 4) return false;
    *v = b[0] | (uint32_t)b[1] << 8 | (uint32_t)b[2] << 16 | (uint32_t)b[3] << 24;
    return true;
}

int main(void) {
    FILE *f = tmpfile();
    uint32_t v = 7;
    assert(f && write_u32(f, 0) && write_u32(f, UINT32_MAX));
    assert(fwrite("abc", 1, 3, f) == 3);
    rewind(f);
    assert(read_u32(f, &v) && v == 0);
    assert(read_u32(f, &v) && v == UINT32_MAX);
    assert(!read_u32(f, &v) && v == UINT32_MAX);
    fclose(f);
    puts("file ok");
    return 0;
}`, debug: '先別看程式，直接用 xxd file.bin 檢查檔案的位元組。檔案內容不對，問題在寫入端；內容正確而讀出錯誤，問題在解碼。若檔案是空的，多半是忘了 fflush／fclose，或寫入與讀取的路徑不同。', quiz: ['fread 回傳值小於要求數量時，下一步應該做什麼？', ['直接使用緩衝區', '一定是檔案結束', '用 ferror 與 feof 分辨錯誤和結束', '重新編譯'], 2, '短讀有兩種原因，處理方式不同，必須先分辨。'] }
  },
  'bits-layout': {
    why: '一個整數可看成一排開關，用位元存放多個旗標既省空間，也是硬體暫存器與通訊協定的標準做法。記住四個動作：用 | 開啟、用 & ~ 關閉、用 ^ 切換、用 & 檢查。\n\n位移時要使用無號型別：把 1 左移到符號位，或位移量大於等於型別寬度，都是未定義行為。因此旗標寫成 1u << n。C 的位元欄位（bit-field）雖然方便，但位元順序由編譯器決定，不適合用來描述檔案或網路格式，那些情況應自己用遮罩與位移處理。',
    code: c`#include <stdint.h>
#include <stdio.h>

enum { READ = 1u << 0, WRITE = 1u << 1, RUN = 1u << 2 };

int main(void) {
    uint8_t mode = READ | WRITE;
    printf("%d\n", mode);
    mode &= (uint8_t)~WRITE;
    mode |= RUN;
    printf("%d %s\n", mode, (mode & WRITE) ? "writable" : "read-only");

    uint16_t rgb565 = (uint16_t)(31u << 11 | 20u << 5 | 3u);
    printf("%u %u %u\n", rgb565 >> 11, (rgb565 >> 5) & 0x3Fu, rgb565 & 0x1Fu);
    return 0;
}`,
    out: '3\n5 read-only\n31 20 3',
    walk: ['READ | WRITE 是二進位 001 | 010 = 011，也就是 3。', '~WRITE 把該位元變 0、其餘為 1，再 & 就只關閉 WRITE。', 'RGB565 把三個顏色塞進 16 位元：先位移到定位再合併；取出時先右移，再用遮罩去掉其他欄位。'],
    traps: [['if (flags & READY == READY)', '== 的優先順序高於 &，實際比較的是 READY == READY。請寫 (flags & READY) == READY。'], ['1 << 31', '在 32 位元 int 上移到符號位，屬於未定義行為。使用 1u << 31 或 UINT32_C(1) << 31。']],
    task: ['寫 popcount(uint32_t value)，回傳值為 1 的位元個數。', c`int popcount(uint32_t value) {
    int count = 0;
    while (value) {
        value &= value - 1;
        ++count;
    }
    return count;
}`, ['value - 1', 'return count'], 'value & (value - 1) 會清掉最右邊的 1；重複到 0 為止。'],
    quiz: ['要關閉 flags 中的 ERROR 位元，應該怎麼寫？', ['flags &= ~ERROR', 'flags |= ~ERROR', 'flags ^= ~ERROR', 'flags = ERROR'], 0, '~ERROR 只有該位元為 0，做 & 後就只清除它。'],
    test: { cases: ['設定某個位元後應能查到，其他位元不受影響。', '測試第 0 與第 31 個位元，確認最低與最高位都正確。', '位元編號為 32 時應拒絕，不可執行未定義的位移。'], code: c`#include <assert.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

bool set_bit(uint32_t *value, unsigned index) {
    if (index >= 32) return false;
    *value |= UINT32_C(1) << index;
    return true;
}

int main(void) {
    uint32_t v = 0;
    assert(set_bit(&v, 0) && v == 1u);
    assert(set_bit(&v, 31) && v == 0x80000001u);
    assert(!set_bit(&v, 32) && v == 0x80000001u);
    puts("bits ok");
    return 0;
}`, debug: '用十六進位 %08X 印出數值，每一位對應 4 個位元，比十進位容易看出是哪個位元錯。再把運算拆成遮罩、位移、合併三個變數分別檢查，並以 -fsanitize=undefined 找出不合法的位移。', quiz: ['為什麼一定要測試第 31 個位元？', ['它最常用', '它執行最慢', '有號與無號處理錯誤只會在最高位顯現', '第 31 位不能使用'], 2, '最高位也是有號整數的符號位，用錯型別時只有這裡會出錯。'] }
  },
  'data-structures-c': {
    why: '動態陣列元素連續，走訪與索引都快，但在中間插入要搬移資料；鏈結串列插入快，卻要逐一走訪，而且節點分散、對快取不友善。雜湊表用雜湊函式把鍵對應到桶子，平均一次就能找到，代價是要處理碰撞與擴充。\n\n在 C 裡，資料結構還要寫清楚三件契約：誰擁有元素、操作失敗後結構是否仍可用、哪些操作會讓先前取得的指標失效。這些 C++ 容器已經替你規定好，C 則必須自己定義並測試。',
    code: c`#include <stdio.h>
#include <stdlib.h>

typedef struct Node { int value; struct Node *next; } Node;

static int push_front(Node **head, int value) {
    Node *node = malloc(sizeof *node);
    if (!node) return 0;
    *node = (Node){.value = value, .next = *head};
    *head = node;
    return 1;
}
static void remove_value(Node **link, int value) {
    while (*link) {
        Node *node = *link;
        if (node->value == value) { *link = node->next; free(node); }
        else link = &node->next;
    }
}

int main(void) {
    Node *head = NULL;
    for (int i = 1; i <= 4; ++i) if (!push_front(&head, i)) return 1;
    remove_value(&head, 4);
    remove_value(&head, 2);
    for (Node *n = head; n; n = n->next) printf("%d ", n->value);
    puts("");
    while (head) { Node *next = head->next; free(head); head = next; }
    return 0;
}`,
    out: '3 1 ',
    walk: ['push_front 收到 Node **，才能改變呼叫端的 head 指向新節點。', 'remove_value 的 link 指向「指向目前節點的那個指標」，因此刪除第一個節點不需要特別處理。', '釋放整串時，要先存下 next 再 free，否則就會讀取已釋放的記憶體。'],
    traps: [['for (n = head; n; n = n->next) free(n);', 'free 之後才讀 n->next，是 use-after-free。先把下一個節點存起來。'], ['存下 &vec.data[0] 後繼續加入元素', '擴充可能搬移資料，指標隨即失效。改存索引，需要時再取位址。']],
    task: ['使用上面的 Node，寫 length(const Node *head)，回傳節點數。', c`typedef struct Node { int value; struct Node *next; } Node;
size_t length(const Node *head) {
    size_t count = 0;
    for (const Node *n = head; n; n = n->next) ++count;
    return count;
}`, ['const Node *', 'n->next', 'return count'], '空串列的 head 是 NULL，迴圈不會執行，自然得到 0。'],
    quiz: ['需要頻繁依索引讀取、很少在中間插入，應選哪一種？', ['鏈結串列', '動態陣列', '堆疊框架', '環狀串列'], 1, '動態陣列可直接計算位址，而且資料連續、快取效率高。'],
    test: { cases: ['加入 1、2、3 後，依後進先出取出 3、2、1。', '取出最後一個元素後結構應為空，並能再次加入。', '從空的堆疊取出時應回傳 false，且不改動輸出。'], code: c`#include <assert.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>

typedef struct Node { int value; struct Node *next; } Node;
bool push(Node **head, int value) {
    Node *n = malloc(sizeof *n);
    if (!n) return false;
    *n = (Node){value, *head};
    *head = n;
    return true;
}
bool pop(Node **head, int *out) {
    Node *n = *head;
    if (!n) return false;
    *out = n->value;
    *head = n->next;
    free(n);
    return true;
}

int main(void) {
    Node *s = NULL;
    int v = 0;
    assert(push(&s, 1) && push(&s, 2));
    assert(pop(&s, &v) && v == 2);
    assert(pop(&s, &v) && v == 1 && s == NULL);
    assert(!pop(&s, &v) && v == 1);
    assert(push(&s, 9) && pop(&s, &v) && v == 9);
    puts("list ok");
    return 0;
}`, debug: '在紙上畫出節點與箭頭，每執行一行就更新一次。程式中則寫一個檢查函式，驗證節點數與 size 相符、最後一個 next 為 NULL，並在每次操作後呼叫；第一個檢查失敗的操作就是出錯的地方。', quiz: ['為什麼要測試「刪到空，再重新加入」？', ['節省記憶體', '確認排序正確', '刪除最後一個元素時常忘了更新頭指標', '避免使用 malloc'], 2, '頭指標若沒有回到 NULL，下一次加入就會接上已釋放的節點。'] }
  },
  callbacks: {
    why: '函式指標存放函式的位址，讓你把「要做什麼」當成參數傳入。qsort 就是例子：它知道如何排序，但不知道你的資料怎麼比大小，所以由你提供比較函式。\n\n自己設計 callback 時，通常再多一個 void *context 參數，讓呼叫端把額外資料帶進去，避免使用全域變數。要特別注意 context 的壽命：若 callback 是稍後才執行（事件、執行緒），傳入區域變數的位址就會變成懸空指標。typedef 能讓函式指標型別好讀很多。',
    code: c`#include <stdio.h>
#include <stdlib.h>

typedef void (*Visitor)(int value, void *context);

static void each(const int *v, size_t n, Visitor visit, void *context) {
    for (size_t i = 0; i < n; ++i) visit(v[i], context);
}
static void add_to(int value, void *context) { *(int *)context += value; }

static int compare_ints(const void *left, const void *right) {
    int a = *(const int *)left, b = *(const int *)right;
    return (a > b) - (a < b);
}

int main(void) {
    int data[] = {30, 10, 20};
    int total = 0;
    each(data, 3, add_to, &total);
    qsort(data, 3, sizeof data[0], compare_ints);
    printf("%d | %d %d %d\n", total, data[0], data[1], data[2]);
    return 0;
}`,
    out: '60 | 10 20 30',
    walk: ['Visitor 是「接收 int 與 void *，沒有回傳值」的函式指標型別。', 'add_to 把 context 轉回 int *，加總結果直接存進 main 的 total，不需要全域變數。', '(a > b) - (a < b) 會得到 1、0 或 -1，不會有相減溢位的問題。'],
    traps: [['比較函式寫 return a - b;', 'a 很大而 b 為負時會溢位，排序結果錯誤。使用 (a > b) - (a < b)。'], ['把函式指標強制轉成參數不同的型別再呼叫', '即使看似能動，仍是未定義行為。callback 的簽名必須完全相符，再於函式內轉型參數。']],
    task: ['寫 qsort 用的 compare_desc，讓 int 由大到小排序，不可有溢位風險。', c`int compare_desc(const void *left, const void *right) {
    int a = *(const int *)left;
    int b = *(const int *)right;
    return (a < b) - (a > b);
}`, ['const void *', '*(const int *)', '(a < b) - (a > b)'], '遞減就是把遞增比較的結果反過來。'],
    quiz: ['callback 介面加上 void *context 的主要用途是什麼？', ['讓函式執行更快', '讓呼叫端傳入額外狀態，不必用全域變數', '自動釋放記憶體', '取代回傳值'], 1, 'context 由呼叫端決定內容，callback 再轉回正確型別使用。'],
    test: { cases: ['排序 {3, 1, 2} 應得到 {1, 2, 3}。', '重複值與只有一個元素時都應正常。', '同時放入 INT_MIN 與 INT_MAX，用來抓出「相減比較」造成的溢位。'], code: c`#include <assert.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>

int compare_ints(const void *l, const void *r) {
    int a = *(const int *)l, b = *(const int *)r;
    return (a > b) - (a < b);
}

int main(void) {
    int v[] = {5, INT_MAX, 5, INT_MIN, 0};
    qsort(v, 5, sizeof v[0], compare_ints);
    assert(v[0] == INT_MIN && v[4] == INT_MAX);
    assert(v[1] == 0 && v[2] == 5 && v[3] == 5);
    int same = 5;
    assert(compare_ints(&same, &same) == 0);
    puts("callbacks ok");
    return 0;
}`, debug: '先不透過 qsort，直接用兩個值呼叫比較函式，確認正負號正確，而且 compare(a,b) 與 compare(b,a) 相反。若單獨呼叫正確但排序仍錯，檢查傳給 qsort 的元素大小與個數。', quiz: ['為什麼測試資料要包含 INT_MIN 與 INT_MAX？', ['讓排序變慢', 'qsort 規定要有', '避免重複值', '相減比較會在這時溢位並得到錯誤順序'], 3, '一般小數字測不出溢位，極端值才能暴露這個缺陷。'] }
  },
  'processes-signals': {
    why: 'fork 會複製目前的程序，父子程序從同一行繼續執行，只差回傳值：子程序得到 0，父程序得到子程序的 PID。接著子程序常用 exec 換成另一支程式。父程序必須用 waitpid 取回結束狀態，否則子程序會變成殭屍程序。\n\npipe 建立一條單向通道，寫入端全部關閉後，讀取端才會收到結束訊號，所以父子雙方都要關掉自己不用的那一端。signal 可能在任何一行打斷程式，handler 內只能做極少數安全的事，通常只設定一個 volatile sig_atomic_t 旗標，再由主迴圈處理。以下內容適用於 Linux、macOS 等 POSIX 系統。',
    code: c`#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int fd[2];
    if (pipe(fd) != 0) return 1;
    pid_t child = fork();
    if (child < 0) return 1;
    if (child == 0) {
        close(fd[0]);
        const char *message = "hello from child";
        ssize_t n = write(fd[1], message, strlen(message));
        close(fd[1]);
        _exit(n < 0 ? 1 : 7);
    }
    close(fd[1]);
    char buffer[64];
    ssize_t n = read(fd[0], buffer, sizeof buffer - 1);
    close(fd[0]);
    int status = 0;
    if (n < 0 || waitpid(child, &status, 0) < 0) return 1;
    buffer[n] = '\0';
    printf("%s, exit=%d\n", buffer, WIFEXITED(status) ? WEXITSTATUS(status) : -1);
    return 0;
}`,
    out: 'hello from child, exit=7',
    walk: ['fork 之後有兩個程序同時執行，靠 child == 0 分辨誰是誰。', '父程序關閉 fd[1] 很關鍵；若留著，持續讀取時就永遠等不到結束。', '子程序用 _exit，避免把從父程序複製來的 stdio 緩衝區再輸出一次。', 'status 是編碼過的值，要先用 WIFEXITED 確認正常結束，才能取 WEXITSTATUS。'],
    traps: [['在 signal handler 裡呼叫 printf 或 malloc', '若剛好打斷主程式的 printf，可能死結或破壞資料。handler 只設旗標，主迴圈再處理。'], ['exec 之後沒有處理失敗', 'exec 成功就不會返回；只要執行到下一行就是失敗，應立刻印出錯誤並 _exit(127)。']],
    task: ['寫 install_stop(void)：用 sigaction 讓 SIGINT 呼叫 on_stop，on_stop 只把全域旗標 stop 設為 1。成功回傳 0。', c`static volatile sig_atomic_t stop = 0;
static void on_stop(int number) { (void)number; stop = 1; }
int install_stop(void) {
    struct sigaction action = {0};
    action.sa_handler = on_stop;
    sigemptyset(&action.sa_mask);
    return sigaction(SIGINT, &action, NULL);
}`, ['volatile sig_atomic_t', 'sigemptyset(', 'sigaction(SIGINT'], 'handler 的旗標型別必須是 volatile sig_atomic_t。'],
    quiz: ['fork 在子程序中回傳什麼？', ['父程序的 PID', '自己的 PID', '0', '-1'], 2, '子程序得到 0；父程序得到子程序的 PID；-1 代表建立失敗。'],
    test: { cases: ['子程序以 7 結束，父程序應讀到 7。', '子程序以 0 結束，也應回報「正常結束且為 0」，不可和失敗混淆。', '子程序被 SIGKILL 終止時，應判斷為訊號終止，而不是讀取無意義的結束碼。'], code: c`#define _POSIX_C_SOURCE 200809L
#include <assert.h>
#include <signal.h>
#include <stdio.h>
#include <sys/wait.h>
#include <unistd.h>

int run(int code, int signal_number) {
    pid_t child = fork();
    if (child == 0) {
        if (signal_number) raise(signal_number);
        _exit(code);
    }
    int status = 0;
    if (child < 0 || waitpid(child, &status, 0) < 0) return -1;
    return WIFSIGNALED(status) ? 128 + WTERMSIG(status) : WEXITSTATUS(status);
}

int main(void) {
    assert(run(7, 0) == 7);
    assert(run(0, 0) == 0);
    assert(run(0, SIGKILL) == 128 + SIGKILL);
    puts("process ok");
    return 0;
}`, debug: '卡住不動時，用 ps 查看父子程序狀態：Z 代表沒有 waitpid，S 多半在等 pipe。再用 strace -f ./app 看最後停在哪個系統呼叫；停在 read 通常是某個程序忘了關閉寫入端。', quiz: ['父程序讀 pipe 一直不結束，最可能的原因是什麼？', ['子程序結束太快', '父程序自己還開著 pipe 的寫入端', '緩衝區太大', '沒有使用 exec'], 1, '只要還有任何程序持有寫入端，讀取端就不會收到檔案結束。'] }
  },
  sockets: {
    why: 'TCP 保證資料依序到達，但它是連續的位元組流，沒有「一則訊息」的界線。你送出兩次，對方可能一次全收到，也可能分成好幾次。因此應用程式必須自己定義切分方式，最常見的是先送固定 4 位元組的長度，再送內容。\n\nsend 與 recv 都可能只處理一部分，要用迴圈補齊。recv 回傳 0 表示對方正常關閉，-1 則要看 errno，EINTR 可以重試。多位元組的數字要轉成網路位元組順序（htonl／ntohl）。收到的長度來自外部，配置記憶體前一定要檢查上限。',
    code: c`#define _POSIX_C_SOURCE 200809L
#include <arpa/inet.h>
#include <errno.h>
#include <stdint.h>
#include <stdio.h>
#include <sys/socket.h>
#include <unistd.h>

static int send_all(int fd, const void *data, size_t n) {
    const char *p = data;
    while (n > 0) {
        ssize_t k = send(fd, p, n, 0);
        if (k < 0 && errno == EINTR) continue;
        if (k <= 0) return -1;
        p += k;
        n -= (size_t)k;
    }
    return 0;
}
static int recv_all(int fd, void *data, size_t n) {
    char *p = data;
    while (n > 0) {
        ssize_t k = recv(fd, p, n, 0);
        if (k < 0 && errno == EINTR) continue;
        if (k <= 0) return -1;
        p += k;
        n -= (size_t)k;
    }
    return 0;
}

int main(void) {
    int fd[2];
    if (socketpair(AF_UNIX, SOCK_STREAM, 0, fd) != 0) return 1;
    uint32_t wire = htonl(5);
    if (send_all(fd[0], &wire, 4) || send_all(fd[0], "hello", 5)) return 1;

    uint32_t size = 0;
    char body[64] = {0};
    if (recv_all(fd[1], &size, 4)) return 1;
    size = ntohl(size);
    if (size >= sizeof body || recv_all(fd[1], body, size)) return 1;
    printf("%u %s\n", size, body);
    close(fd[0]);
    close(fd[1]);
    return 0;
}`,
    out: '5 hello',
    walk: ['socketpair 在同一程式內建立一對相連的 socket，不需要網路就能練習收發。', 'send_all 記錄剩餘長度並移動指標，直到全部送完；recv_all 同理。', '先收 4 位元組取得長度，確認沒有超過緩衝區，才接收內容。順序顛倒就是溢位漏洞。'],
    traps: [['假設一次 recv 就收到完整訊息', '在本機常常成立，上線後卻隨機失敗。永遠依長度或分隔符號組合訊息。'], ['直接相信對方送來的長度並 malloc', '攻擊者可送出 4 GB 讓服務耗盡記憶體。先和協定上限比較，超過就關閉連線。']],
    task: ['寫 valid_length(uint32_t wire, uint32_t limit, uint32_t *out)：把網路順序轉成主機順序，長度為 0 或超過 limit 時回傳 false。', c`bool valid_length(uint32_t wire, uint32_t limit, uint32_t *out) {
    uint32_t length = ntohl(wire);
    if (length == 0 || length > limit) return false;
    *out = length;
    return true;
}`, ['ntohl(wire)', '> limit', 'return true'], '一定要先轉換位元組順序，再做範圍檢查。'],
    quiz: ['在 TCP 上，recv 回傳 0 代表什麼？', ['暫時沒有資料', '發生錯誤', '收到長度為 0 的訊息', '對方已正常關閉連線'], 3, '沒有資料時阻塞的 recv 會等待；回傳 0 專指對方關閉傳送端。'],
    test: { cases: ['把訊息拆成一次一個位元組送出，接收端仍應組出完整內容。', '長度剛好等於上限時應接受。', '訊息送到一半就關閉連線，接收端應回報失敗，不可把半則訊息當成功。'], code: c`#define _POSIX_C_SOURCE 200809L
#include <assert.h>
#include <stdio.h>
#include <string.h>
#include <sys/socket.h>
#include <unistd.h>

int recv_all(int fd, char *p, size_t n) {
    while (n > 0) {
        ssize_t k = recv(fd, p, n, 0);
        if (k <= 0) return -1;
        p += k;
        n -= (size_t)k;
    }
    return 0;
}

int main(void) {
    int fd[2];
    char out[6] = {0};
    assert(socketpair(AF_UNIX, SOCK_STREAM, 0, fd) == 0);
    for (int i = 0; i < 5; ++i) assert(send(fd[0], &"hello"[i], 1, 0) == 1);
    assert(recv_all(fd[1], out, 5) == 0 && strcmp(out, "hello") == 0);
    assert(send(fd[0], "hal", 3, 0) == 3);
    close(fd[0]);
    assert(recv_all(fd[1], out, 5) == -1);
    close(fd[1]);
    puts("socket ok");
    return 0;
}`, debug: '先確認連線：ss -tlnp 看伺服器有沒有在監聽，nc 主機 埠號 測試能否連上。再用 tcpdump 或 Wireshark 比對實際傳輸的位元組。位元組正確而程式讀錯，問題在切分；位元組就錯，檢查長度與位元組順序。', quiz: ['為什麼測試要一次只送一個位元組？', ['節省流量', '強迫 recv 分段收到資料，驗證補齊迴圈', '測試加密', '讓連線更穩定'], 1, '本機測試常一次收齊，會掩蓋「沒有處理短讀」的錯誤。'] }
  },
  'c-concurrency': {
    why: '兩個執行緒同時存取同一變數，且至少一個在寫入，又沒有同步，就是資料競爭（data race），屬於未定義行為。count++ 看似一步，其實是讀取、加一、寫回三步，交錯執行時就會少算。\n\nmutex 保證同一時間只有一個執行緒進入臨界區，適合保護多個必須一起改變的變數；atomic 適合單一計數器或旗標。使用多把鎖時，所有執行緒必須以相同順序上鎖，否則會互相等待而死結。<threads.h> 是 C11 的選用功能，macOS 沒有提供，跨平台專案常改用 pthread，觀念相同。',
    code: c`#include <stdatomic.h>
#include <stdio.h>
#include <threads.h>

typedef struct { mtx_t lock; long total; atomic_long finished; } Shared;

static int worker(void *arg) {
    Shared *shared = arg;
    for (int i = 0; i < 100000; ++i) {
        mtx_lock(&shared->lock);
        ++shared->total;
        mtx_unlock(&shared->lock);
    }
    atomic_fetch_add(&shared->finished, 1);
    return 0;
}

int main(void) {
    Shared shared = {.total = 0};
    thrd_t threads[4];
    if (mtx_init(&shared.lock, mtx_plain) != thrd_success) return 1;
    for (int i = 0; i < 4; ++i)
        if (thrd_create(&threads[i], worker, &shared) != thrd_success) return 1;
    for (int i = 0; i < 4; ++i) thrd_join(threads[i], NULL);
    printf("%ld %ld\n", shared.total, atomic_load(&shared.finished));
    mtx_destroy(&shared.lock);
    return 0;
}`,
    out: '400000 4',
    walk: ['共享資料與保護它的鎖放在同一個 struct，讀者能清楚看出誰保護誰。', '拿掉 mtx_lock 後，結果常小於 400000，而且每次不同，這就是資料競爭。', 'finished 只是單一計數器，用 atomic 即可，不需要鎖。', 'main 必須 join 所有執行緒後才能讀取結果與銷毀鎖，因為 shared 是 main 的區域變數。'],
    traps: [['用 volatile 解決執行緒同步', 'volatile 不保證不可分割，也不保證跨執行緒的順序。請用 atomic 或 mutex。'], ['在提早 return 的路徑忘了解鎖', '其他執行緒會永遠等待。讓臨界區盡量短，並只保留一個離開點。']],
    task: ['定義 atomic_int 全域變數 hits，寫 record_hit(void) 讓它安全加 1，並回傳加完後的值。', c`#include <stdatomic.h>
static atomic_int hits;
int record_hit(void) {
    return atomic_fetch_add(&hits, 1) + 1;
}`, ['atomic_int', 'atomic_fetch_add(', '+ 1'], 'atomic_fetch_add 回傳的是「加之前」的值。'],
    quiz: ['兩個執行緒各執行一次未同步的 count++（初值 0），下列何者正確？', ['結果一定是 2', '結果一定是 1', '這是資料競爭，行為未定義', '編譯器會自動加鎖'], 2, '沒有同步的同時寫入是未定義行為，實務上常見到少算。'],
    test: { cases: ['4 個執行緒各加 50000 次，總和應剛好是 200000。', '只有 1 個執行緒時結果也應正確，確認邏輯本身沒有問題。', '用 -fsanitize=thread 執行，不可出現 data race 報告；移除鎖後則應該出現。'], code: c`#include <assert.h>
#include <stdio.h>
#include <threads.h>

static mtx_t lock;
static long total;
static int add(void *arg) {
    for (int i = 0; i < *(int *)arg; ++i) {
        mtx_lock(&lock);
        ++total;
        mtx_unlock(&lock);
    }
    return 0;
}
static long run(int threads, int each) {
    thrd_t t[8];
    total = 0;
    for (int i = 0; i < threads; ++i) assert(thrd_create(&t[i], add, &each) == thrd_success);
    for (int i = 0; i < threads; ++i) thrd_join(t[i], NULL);
    return total;
}

int main(void) {
    assert(mtx_init(&lock, mtx_plain) == thrd_success);
    assert(run(1, 1000) == 1000);
    assert(run(4, 50000) == 200000);
    mtx_destroy(&lock);
    puts("threads ok");
    return 0;
}`, debug: '不要靠加 printf 找競爭，它會改變時序讓錯誤消失。用 -fsanitize=thread -g 編譯執行，報告會列出兩個執行緒衝突的行號。若程式卡住，用 gdb -p PID 後輸入 thread apply all bt，看各執行緒在等哪一把鎖。', quiz: ['並行測試跑一次通過，能證明沒有資料競爭嗎？', ['不能，交錯順序每次不同，應搭配 ThreadSanitizer', '能，測試通過就代表正確', '能，只要用了兩個執行緒', '不能，因為 C 不支援測試'], 0, '競爭可能千次才出現一次；ThreadSanitizer 檢查的是同步關係，比結果更可靠。'] }
  }
};
