const c = String.raw;

export default {
  toolchain: {
    why: '按下編譯後其實經過四步：前處理器展開 #include 與巨集，編譯器把 C 轉成組合語言，組譯器產生物件檔（.o），最後連結器（linker）把物件檔和函式庫接成執行檔。\n\n分清楚步驟，才看得懂錯誤訊息。「implicit declaration」是編譯階段找不到宣告，通常是漏了 #include；「undefined reference」是連結階段找不到實作，通常是漏了某個 .c 檔或 -l 函式庫。警告則是編譯器認為合法但可疑的寫法，初學時用 -Werror 把警告當錯誤，能省下大量除錯時間。',
    code: c`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    int written = printf("C%ld ready\n", __STDC_VERSION__ / 100 % 100);
    return written > 0 ? EXIT_SUCCESS : EXIT_FAILURE;
}`,
    out: 'C17 ready',
    walk: ['#include <stdio.h> 提供 printf 的宣告；真正的實作在 C 標準函式庫，由連結器接上。', '__STDC_VERSION__ 是編譯器定義的標準版本，C17 為 201710L，可用來確認 -std=c17 是否生效。', 'main 的回傳值就是程式結束碼。在終端機用 echo $? 可看到 0，代表成功，其他值代表失敗。'],
    traps: [['只寫 gcc main.c，不加警告選項', '未初始化變數、格式字串錯誤都可能悄悄通過。至少加上 -std=c17 -Wall -Wextra -Werror -g。'], ['看到 undefined reference 就去改 #include', '標頭只有宣告。應檢查是否把所有 .c 檔都交給編譯器，或漏了 -lm 這類函式庫。']],
    task: ['寫 print_status(int ok)：ok 不為 0 時印出 PASS 並回傳 EXIT_SUCCESS，否則印出 FAIL 並回傳 EXIT_FAILURE。', c`int print_status(int ok) {
    puts(ok ? "PASS" : "FAIL");
    return ok ? EXIT_SUCCESS : EXIT_FAILURE;
}`, ['puts(', 'EXIT_SUCCESS', 'EXIT_FAILURE'], 'puts 會自動換行；條件運算子可依 ok 選擇字串。'],
    quiz: ['出現「undefined reference to add」，最可能的原因是什麼？', ['原始碼少了分號', '連結時沒有提供 add 的實作', '電腦沒有安裝 stdio.h', 'main 沒有回傳 0'], 1, '編譯器已接受 add 的宣告，但連結器在所有物件檔與函式庫中都找不到它的實作。'],
    test: { cases: ['以完整選項編譯正確程式，應該沒有任何警告，結束碼為 0。', '把整數運算結果交給 %d，確認型別相符時 -Wformat 不會警告。', '故意把 %d 改成 %s，應在編譯階段就被 -Wall 擋下，而不是執行時當機。'], code: c`#include <assert.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    char text[16];
    int n = snprintf(text, sizeof text, "%d", 6 * 7);
    assert(n == 2);
    assert(strcmp(text, "42") == 0);
    assert(__STDC_VERSION__ >= 201710L);
    puts("toolchain ok");
    return 0;
}`, debug: '先只看第一個錯誤，後面的常是連鎖反應。用 gcc -E 看巨集展開，用 gcc -c 單獨確認編譯，用 nm main.o 查看符號（U 代表尚未找到實作），就能判斷卡在哪一步。', quiz: ['想確認問題出在編譯還是連結，最直接的做法是什麼？', ['重新開機', '把所有警告關掉', '把程式改名', '用 gcc -c 只編譯不連結'], 3, '若 -c 成功而完整建置失敗，問題就在連結階段。'] }
  },
  types: {
    why: 'C 的 int、long 寬度會隨平台改變：long 在 64 位元 Linux 是 8 位元組，在 64 位元 Windows 卻是 4 位元組。需要固定大小時（檔案格式、網路、硬體），應使用 <stdint.h> 的 int32_t、uint64_t。\n\n運算前編譯器會自動轉型，這是很多錯誤的來源。無號整數溢位會繞回 0，是有定義的；有號整數溢位則是未定義行為，編譯器可假設它不會發生，甚至刪掉你事後寫的檢查。因此要在運算「之前」檢查範圍。',
    code: c`#include <inttypes.h>
#include <stdint.h>
#include <stdio.h>

int main(void) {
    int total = 7, count = 2;
    uint8_t small = 255;
    small = (uint8_t)(small + 1);

    printf("%d\n", total / count);
    printf("%.1f\n", (double)total / count);
    printf("%" PRIu8 "\n", small);
    printf("%zu\n", sizeof(int32_t));
    return 0;
}`,
    out: '3\n3.5\n0\n4',
    walk: ['兩個 int 相除會捨去小數，所以 7 / 2 是 3。', '先把其中一個運算元轉成 double，才會做浮點除法；寫成 (double)(total / count) 就太晚了，結果是 3.0。', 'uint8_t 只能存 0～255，255 + 1 轉回去後變成 0。', 'sizeof 的結果是 size_t，要用 %zu 印出。'],
    traps: [['if (a + b > INT_MAX) 檢查溢位', '加法已經溢位，屬於未定義行為。應在 a、b 為正時先檢查 a > INT_MAX - b。'], ['拿 int 和 size_t 直接比較', '負數會轉成極大的無號數，-1 < sizeof x 竟然為假。先確認數值不為負，再轉型比較。']],
    task: ['寫 average(int sum, int count)，回傳 double 平均值；count 小於等於 0 時回傳 0.0。', c`double average(int sum, int count) {
    if (count <= 0) return 0.0;
    return (double)sum / count;
}`, ['count <= 0', '(double)sum'], '先排除除以零，再於除法之前轉型。'],
    quiz: ['int a = 5, b = 2; double r = a / b; 執行後 r 是多少？', ['2.0', '2.5', '3.0', '編譯錯誤'], 0, '右側先以 int 相除得到 2，之後才轉成 double 的 2.0。'],
    test: { cases: ['一般加法 20 + 22，應成功並得到 42。', 'INT_MAX + 0 與 INT_MIN + 0 剛好在邊界上，應該成功。', 'INT_MAX + 1 與 INT_MIN - 1 應回報失敗，而且不可真的執行溢位運算。'], code: c`#include <assert.h>
#include <limits.h>
#include <stdbool.h>
#include <stdio.h>

bool add_checked(int a, int b, int *out) {
    if ((b > 0 && a > INT_MAX - b) || (b < 0 && a < INT_MIN - b)) return false;
    *out = a + b;
    return true;
}

int main(void) {
    int r = 0;
    assert(add_checked(20, 22, &r) && r == 42);
    assert(add_checked(INT_MAX, 0, &r) && r == INT_MAX);
    assert(!add_checked(INT_MAX, 1, &r));
    assert(!add_checked(INT_MIN, -1, &r));
    puts("types ok");
    return 0;
}`, debug: '數值怪異時，先印出每個中間值與 sizeof，再加上 -Wconversion -Wsign-compare 找出隱含轉型，最後用 -fsanitize=undefined 執行；它會直接指出哪一行發生有號溢位。', quiz: ['為什麼不能先做有號加法，再檢查結果是否變負？', ['負數不能比較', '結果一定是 0', '溢位是未定義行為，編譯器可能移除該檢查', '這樣執行太慢'], 2, '編譯器能假設有號溢位不會發生，因此可把事後的檢查最佳化掉。'] }
  },
  'control-flow': {
    why: 'if 處理條件，switch 處理一個整數值的多種情況，for 適合次數明確的迴圈，while 適合「條件成立就繼續」。選對結構，讀者一眼就能看出意圖。\n\n寫迴圈時要能回答三個問題：起點在哪、每一圈有什麼進展、何時停止。另一個有用的觀念是「迴圈不變量」，也就是每圈開始時都成立的事實，例如「sum 是前 i 個元素的總和」。能說出不變量，差一錯誤（多跑或少跑一圈）就容易被發現。',
    code: c`#include <stdio.h>

int main(void) {
    int scores[] = {90, 55, 78, 42};
    size_t length = sizeof scores / sizeof scores[0];
    int passed = 0;

    for (size_t i = 0; i < length; ++i) {
        if (scores[i] < 60) continue;
        ++passed;
        switch (scores[i] / 10) {
        case 10:
        case 9: printf("%d A\n", scores[i]); break;
        case 8: printf("%d B\n", scores[i]); break;
        default: printf("%d C\n", scores[i]); break;
        }
    }
    printf("passed=%d\n", passed);
    return 0;
}`,
    out: '90 A\n78 C\npassed=2',
    walk: ['長度由 sizeof 算出，之後增減陣列元素也不必改迴圈條件。', 'continue 直接進入下一圈，不及格的分數不會往下執行，也避免多一層縮排。', 'case 10 沒有 break，刻意和 case 9 共用同一段程式，這種連續標籤是安全的用法。'],
    traps: [['for (size_t i = length - 1; i >= 0; --i) 倒著走', 'size_t 永遠大於等於 0，迴圈不會停止並會越界。改用 for (size_t i = length; i-- > 0; )。'], ['switch 的 case 忘了 break', '會繼續執行下一個 case。若是刻意的，請加註解；並開啟 -Wimplicit-fallthrough。']],
    task: ['寫 count_even(const int *v, size_t n)，回傳陣列中偶數的個數。', c`size_t count_even(const int *v, size_t n) {
    size_t count = 0;
    for (size_t i = 0; i < n; ++i) {
        if (v[i] % 2 == 0) ++count;
    }
    return count;
}`, ['i < n', '% 2 == 0', 'return count'], '迴圈條件用 i < n；n 為 0 時自然不會進入迴圈。'],
    quiz: ['陣列有 n 個元素，走訪全部元素的正確條件是什麼？', ['i <= n', 'i < n - 1', 'i < n', 'i != n + 1'], 2, '有效索引是 0 到 n - 1，因此條件是 i < n。'],
    test: { cases: ['在 {2, 4, 6} 中搜尋 6，應回傳索引 2，證明最後一個元素有檢查到。', '空陣列（n = 0）應回傳 -1，且完全不讀取陣列。', '搜尋不存在的 5，應回傳 -1，而且迴圈會正常結束。'], code: c`#include <assert.h>
#include <stdio.h>

int find(const int *v, size_t n, int target) {
    for (size_t i = 0; i < n; ++i) {
        if (v[i] == target) return (int)i;
    }
    return -1;
}

int main(void) {
    int v[] = {2, 4, 6};
    assert(find(v, 3, 6) == 2);
    assert(find(v, 0, 2) == -1);
    assert(find(v, 3, 5) == -1);
    puts("control-flow ok");
    return 0;
}`, debug: '程式像是停住時，先按 Ctrl+C 或用 gdb 中斷，看停在哪個迴圈，再印出控制變數每圈的值。若它沒有朝結束條件前進，問題通常是忘了更新，或無號數減到 0 以下繞回極大值。', quiz: ['哪組測試最能抓出差一錯誤？', ['只測中間的元素', '測第一個、最後一個元素與空陣列', '只測很大的陣列', '重複執行同一個案例'], 1, '差一錯誤發生在範圍的兩端，因此首尾與長度為 0 最有鑑別力。'] }
  },
  functions: {
    why: '函式把一段邏輯取名並隔離，呼叫端只需要知道「給什麼、得到什麼」。C 的參數一律傳值：函式拿到的是複本，修改它不會影響呼叫端。想讓函式改動外部變數，要傳它的位址。\n\n宣告（prototype）是編譯器檢查呼叫的依據，習慣上放在標頭；只在本檔使用的函式加 static，避免和其他檔案的同名函式衝突。好的函式只做一件事，並把失敗明確告訴呼叫端，而不是只印出訊息。',
    code: c`#include <stdbool.h>
#include <stdio.h>

static void try_change(int value) { value = 99; printf("inside %d\n", value); }
static void change(int *value) { *value = 99; }

static bool divide(int a, int b, int *quotient) {
    if (b == 0) return false;
    *quotient = a / b;
    return true;
}

int main(void) {
    int n = 1;
    try_change(n);
    printf("%d\n", n);
    change(&n);
    printf("%d\n", n);

    int q = 0;
    if (divide(10, 3, &q)) printf("q=%d\n", q);
    if (!divide(1, 0, &q)) puts("cannot divide");
    return 0;
}`,
    out: 'inside 99\n1\n99\nq=3\ncannot divide',
    walk: ['try_change 改的是複本，所以 n 仍是 1。', 'change 收到 n 的位址，透過 *value 才真正改到 n。', 'divide 用回傳值表示成功與否，結果放在輸出參數；這是 C 很常見的錯誤回報方式。'],
    traps: [['回傳區域變數的位址', '函式結束後該變數就不存在，指標變成懸空。應由呼叫端提供空間，或使用 malloc 並註明誰負責 free。'], ['C17 中把無參數函式寫成 int f()', '這代表「不檢查參數」，呼叫 f(1, 2) 也可能通過。應寫 int f(void)。']],
    task: ['寫 clamp(int value, int low, int high)，把 value 限制在 low 到 high 之間。', c`int clamp(int value, int low, int high) {
    if (value < low) return low;
    if (value > high) return high;
    return value;
}`, ['value < low', 'value > high', 'return value'], '先處理兩個超出範圍的情況並提早回傳。'],
    quiz: ['想讓函式修改呼叫端的 int 變數，參數應如何設計？', ['int value', 'const int value', 'static int value', 'int *value，呼叫時傳入 &變數'], 3, 'C 只有傳值；把位址傳進去，才能經由指標修改原本的變數。'],
    test: { cases: ['swap 兩個不同的變數，值應該互換。', 'swap 的兩個參數指向同一個變數，值應保持不變。', '輸入無效時（除數為 0），函式應回傳 false，且不可改動輸出參數。'], code: c`#include <assert.h>
#include <stdbool.h>
#include <stdio.h>

void swap(int *a, int *b) { int t = *a; *a = *b; *b = t; }
bool divide(int a, int b, int *out) {
    if (b == 0) return false;
    *out = a / b;
    return true;
}

int main(void) {
    int x = 1, y = 2, out = 7;
    swap(&x, &y);
    assert(x == 2 && y == 1);
    swap(&x, &x);
    assert(x == 2);
    assert(!divide(1, 0, &out) && out == 7);
    puts("functions ok");
    return 0;
}`, debug: '結果不對時，先在函式入口印出參數，確認呼叫端傳進來的值；再在每個 return 前印出結果。入口就錯，問題在呼叫端；入口正確而出口錯，才需要看函式內部。', quiz: ['函式回報失敗時，為什麼要測試輸出參數沒有改變？', ['讓編譯更快', '呼叫端可能沿用原值，半途改動會造成難查的錯誤', 'C 語言規定一定要測', '避免記憶體洩漏'], 1, '「失敗時不改變輸出」是清楚的契約，呼叫端才能放心保留原本的值。'] }
  },
  'arrays-strings': {
    why: '陣列是一段連續記憶體，C 不會記錄它的長度，也不檢查索引。陣列傳進函式後會退化成指向第一個元素的指標，所以長度必須另外傳入。\n\n字串是以 \'\\0\' 結尾的 char 陣列："cat" 需要 4 個位元組。strlen 會一路讀到 \'\\0\' 才停，少了結尾就會讀出界。因此處理字串時永遠要知道兩個數字：目前內容多長、緩衝區容量多大。緩衝區溢位至今仍是 C 程式最常見的安全漏洞來源之一。',
    code: c`#include <stdio.h>
#include <string.h>

static void show(const char *input) {
    char name[8];
    int needed = snprintf(name, sizeof name, "%s", input);
    printf("[%s] needed=%d capacity=%zu\n", name, needed, sizeof name);
    if ((size_t)needed >= sizeof name) puts("truncated");
}

int main(void) {
    show("Amy");
    show("Alexander");
    printf("%zu %zu\n", strlen("cat"), sizeof "cat");
    return 0;
}`,
    out: '[Amy] needed=3 capacity=8\n[Alexand] needed=9 capacity=8\ntruncated\n3 4',
    walk: ['snprintf 最多寫入 sizeof name 個位元組，並保證以 \'\\0\' 結尾，所以只留下 7 個字元。', '它的回傳值是「完整結果需要的長度」。大於等於容量就代表被截斷，這是一定要檢查的地方。', 'strlen 不含結尾的 \'\\0\'，sizeof 字串常值則包含，所以差 1。'],
    traps: [['在函式內用 sizeof 參數計算陣列長度', '參數其實是指標，得到的是指標大小（通常為 8）。要由呼叫端把長度一起傳入。'], ['用 strcpy 或 gets 處理外部輸入', '兩者都不知道容量，會直接溢位。改用 snprintf 或 fgets，並檢查截斷。']],
    task: ['寫 copy_text(char *dst, size_t cap, const char *src)，成功回傳 true；放不下或 cap 為 0 時回傳 false。', c`bool copy_text(char *dst, size_t cap, const char *src) {
    if (cap == 0) return false;
    int n = snprintf(dst, cap, "%s", src);
    return n >= 0 && (size_t)n < cap;
}`, ['snprintf(dst, cap', '< cap'], 'snprintf 的回傳值小於容量，才表示完整寫入。'],
    quiz: ['要存放字串 "hello"，char 陣列至少需要多大？', ['4', '5', '6', '8'], 2, '5 個字元加上結尾的 \'\\0\'，共 6 個位元組。'],
    test: { cases: ['容量足夠：把 "cat" 複製到大小 4 的陣列，剛好放下並回傳 true。', '容量少 1：同樣的字串放進大小 3，應回傳 false，且結果仍以 \'\\0\' 結尾。', '空字串應成功，結果的第一個字元就是 \'\\0\'。'], code: c`#include <assert.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

bool copy_text(char *dst, size_t cap, const char *src) {
    size_t n = strlen(src);
    if (cap == 0) return false;
    size_t take = n < cap ? n : cap - 1;
    memcpy(dst, src, take);
    dst[take] = '\0';
    return n < cap;
}

int main(void) {
    char a[4], b[3];
    assert(copy_text(a, sizeof a, "cat") && strcmp(a, "cat") == 0);
    assert(!copy_text(b, sizeof b, "cat") && strcmp(b, "ca") == 0);
    assert(copy_text(a, sizeof a, "") && a[0] == '\0');
    puts("strings ok");
    return 0;
}`, debug: '印出亂碼多半是缺少 \'\\0\'，或緩衝區已失效。用 -fsanitize=address -g 重新編譯執行，它會指出越界的行號與超出幾個位元組；再回頭確認那一行的容量是怎麼算的。', quiz: ['測試容量剛好與少 1 的目的是什麼？', ['提高執行速度', '確認結尾的 \'\\0\' 有計入容量', '確認英文大小寫', '避免使用陣列'], 1, '忘記替 \'\\0\' 留位置，正好會在容量少 1 時出錯。'] }
  },
  pointers: {
    why: '指標是存放位址的變數。&x 取得 x 的位址，*p 取得或修改該位址上的值。它讓函式能修改外部資料、避免複製大型結構，也能表示「沒有東西」（NULL）。\n\n解參照前要滿足兩件事：指標確實指向某個物件，而且那個物件還活著。NULL 檢查只能排除空指標，無法偵測已釋放或已離開作用域的懸空指標。const 的位置也有意義：const int *p 表示不能透過 p 修改內容，int *const p 則表示 p 本身不能改指向別處。',
    code: c`#include <stdio.h>

static int sum(const int *begin, const int *end) {
    int total = 0;
    for (const int *p = begin; p != end; ++p) total += *p;
    return total;
}

int main(void) {
    int value = 10;
    int *p = &value;
    *p += 5;
    printf("%d\n", value);

    int data[] = {1, 2, 3, 4};
    printf("%d\n", sum(data, data + 4));
    printf("%d %d\n", data[2], *(data + 2));
    printf("%td\n", &data[3] - &data[0]);
    return 0;
}`,
    out: '15\n10\n3 3\n3',
    walk: ['*p += 5 修改的就是 value，因為 p 存的是 value 的位址。', 'sum 用一對指標表示範圍，end 指向最後元素的下一格，只能比較、不能解參照。', 'data[2] 其實就是 *(data + 2)。指標加 1 會前進一個元素，而不是一個位元組。', '同一陣列內的指標相減，得到相差的元素個數。'],
    traps: [['int *p; *p = 5;', 'p 沒有初始化，位址是任意值。宣告時就指向有效物件，或先設為 NULL。'], ['對指向不同陣列的指標做相減或大小比較', '結果未定義。只有同一個陣列內（含尾端後一格）才能這樣運算。']],
    task: ['寫 max_ptr(const int *v, size_t n)，回傳指向最大值的指標；n 為 0 時回傳 NULL。', c`const int *max_ptr(const int *v, size_t n) {
    if (n == 0) return NULL;
    const int *best = v;
    for (size_t i = 1; i < n; ++i) {
        if (v[i] > *best) best = &v[i];
    }
    return best;
}`, ['return NULL', '*best', '&v[i]'], '先讓 best 指向第一個元素，再逐一比較 *best。'],
    quiz: ['const int *p 代表什麼？', ['不能透過 p 修改它指向的 int', 'p 不能改指向別的變數', 'p 一定不是 NULL', '指向的變數永遠不會改變'], 0, 'const 修飾的是被指向的內容；p 本身仍可改指向，變數也可能由別的途徑被修改。'],
    test: { cases: ['在一般陣列中找最大值，回傳的位址應等於該元素的位址。', '只有一個元素時，應回傳第一個元素的位址。', '長度為 0 時應回傳 NULL，而且不可讀取 v[0]。'], code: c`#include <assert.h>
#include <stdio.h>

const int *max_ptr(const int *v, size_t n) {
    if (n == 0) return NULL;
    const int *best = v;
    for (size_t i = 1; i < n; ++i) if (v[i] > *best) best = v + i;
    return best;
}

int main(void) {
    int v[] = {3, 9, 4};
    assert(max_ptr(v, 3) == &v[1]);
    assert(max_ptr(v, 1) == v);
    assert(max_ptr(v, 0) == NULL);
    puts("pointers ok");
    return 0;
}`, debug: '遇到 Segmentation fault，用 -g 編譯後在 gdb 中執行 run，再用 bt 找出當機位置，最後 print 該指標。值是 0x0 就是空指標；看似正常但仍當機，則懷疑懸空指標，改用 AddressSanitizer 追查它何時失效。', quiz: ['NULL 檢查無法抓到哪一種錯誤？', ['傳入空指標', '函式回傳 NULL', 'malloc 失敗', '指標指向已經 free 的記憶體'], 3, 'free 不會把指標改成 NULL，所以懸空指標會通過 NULL 檢查。'] }
  },
  'struct-enum': {
    why: 'struct 把描述同一件事的欄位綁在一起，例如學生的座號、姓名與分數，傳遞與維護都比散落的變數清楚。enum 則替有限的狀態命名，比用 0、1、2 更易讀，編譯器也能提醒 switch 漏了哪個狀態。\n\n編譯器會在欄位之間補上空白（padding）讓存取對齊，因此 sizeof 可能大於欄位總和。這也表示不該用 memcmp 比較兩個 struct，或把 struct 直接寫進檔案或網路，因為補空的內容與大小都不保證一致。',
    code: c`#include <stdio.h>

typedef enum { STATUS_ACTIVE, STATUS_LEFT } Status;

typedef struct {
    int seat;
    const char *name;
    Status status;
} Student;

static const char *status_text(Status status) {
    switch (status) {
    case STATUS_ACTIVE: return "active";
    case STATUS_LEFT: return "left";
    }
    return "unknown";
}

static void leave(Student *s) { s->status = STATUS_LEFT; }

int main(void) {
    Student amy = {.seat = 5, .name = "Amy"};
    Student copy = amy;
    leave(&amy);
    printf("%d %s %s\n", amy.seat, amy.name, status_text(amy.status));
    printf("%s\n", status_text(copy.status));
    return 0;
}`,
    out: '5 Amy left\nactive',
    walk: ['指定欄位初始化讓順序不重要；沒寫到的欄位自動為 0，這裡 status 就是 STATUS_ACTIVE。', 'struct 可以整個指派，copy 是獨立複本，之後修改 amy 不影響它。', '用指標存取欄位寫 s->status，等同 (*s).status。', 'switch 不寫 default，新增 enum 值時 -Wall 才會提醒你漏處理。'],
    traps: [['以為複製 struct 會連指標指向的內容一起複製', '只會複製位址，兩份共用同一塊資料（淺複製）。需要獨立內容時，要自己配置並複製。'], ['用 memcmp 比較兩個 struct', '補空位元組可能不同，內容相同也會判定不等。請逐欄位比較。']],
    task: ['定義 Point（int x、y），並寫 move_by(Point p, int dx, int dy)，回傳移動後的新 Point，不修改原本的點。', c`typedef struct { int x; int y; } Point;
Point move_by(Point p, int dx, int dy) {
    return (Point){.x = p.x + dx, .y = p.y + dy};
}`, ['int x', '.x = p.x + dx', '.y = p.y + dy'], '參數 p 是複本；可用複合常值 (Point){...} 直接回傳。'],
    quiz: ['Student s = {.seat = 3}; 之後，沒有指定的 name 欄位是什麼？', ['任意的垃圾值', 'NULL', '空字串 ""', '編譯錯誤'], 1, '只要使用初始化列表，未指定的欄位會以零值初始化，指標即為 NULL。'],
    test: { cases: ['兩個欄位值都相同的 Point，應判定相等。', '只有 y 不同時應判定不等，確認每個欄位都有比較。', '收到範圍外的 enum 值時，應回傳 "unknown"，而不是沒有回傳值。'], code: c`#include <assert.h>
#include <stdbool.h>
#include <stdio.h>
#include <string.h>

typedef struct { int x, y; } Point;
typedef enum { IDLE, RUNNING } State;

bool same(Point a, Point b) { return a.x == b.x && a.y == b.y; }
const char *name_of(State s) {
    switch (s) { case IDLE: return "idle"; case RUNNING: return "running"; }
    return "unknown";
}

int main(void) {
    assert(same((Point){1, 2}, (Point){1, 2}));
    assert(!same((Point){1, 2}, (Point){1, 3}));
    assert(strcmp(name_of((State)9), "unknown") == 0);
    puts("struct ok");
    return 0;
}`, debug: '欄位值不對時，在 gdb 用 print *s 一次看到所有欄位。若是「沒改到」，檢查函式收到的是複本還是指標；若是「莫名被改」，檢查是否有兩個 struct 共用同一個內部指標。', quiz: ['為什麼應逐欄位比較 struct？', ['memcmp 只能比字串', '這樣比較快', '補空位元組的內容不保證相同', 'C 不允許比較整數欄位'], 2, 'padding 沒有固定內容，memcmp 會把它一起比較而誤判。'] }
  },
  'dynamic-memory': {
    why: '區域變數在函式結束時自動消失，大小也多半在編譯時決定。資料量要到執行時才知道，或必須活得比函式久時，就用 malloc 向堆積（heap）要記憶體，用完後自己 free。\n\n每一塊配置都要有明確的擁有者，也就是負責釋放它的人。常見的四種錯誤都來自擁有權不清楚：忘記釋放（洩漏）、釋放兩次、釋放後繼續使用、讀寫超出配置範圍。配置前也要檢查「個數 × 大小」是否溢位；calloc 會替你檢查，並把內容清為 0。',
    code: c`#include <stdio.h>
#include <stdlib.h>

int main(void) {
    size_t count = 3, capacity = 3;
    int *items = calloc(capacity, sizeof *items);
    if (!items) return EXIT_FAILURE;
    for (size_t i = 0; i < count; ++i) items[i] = (int)(i + 1) * 10;

    int *grown = realloc(items, 2 * capacity * sizeof *items);
    if (!grown) {
        free(items);
        return EXIT_FAILURE;
    }
    items = grown;
    items[count++] = 40;

    for (size_t i = 0; i < count; ++i) printf("%d ", items[i]);
    puts("");
    free(items);
    return EXIT_SUCCESS;
}`,
    out: '10 20 30 40 ',
    walk: ['sizeof *items 跟著變數型別走，日後把 int 改成 long 也不會算錯。', 'realloc 的結果先放進 grown。若直接寫回 items，失敗時會得到 NULL，原本的記憶體就再也找不到。', 'realloc 可能搬移資料，成功後舊指標（包括先前存下的 &items[0]）全部失效。', '每條離開的路徑都有對應的 free。'],
    traps: [['items = realloc(items, size)', '失敗時遺失原指標而洩漏。一定要用暫存變數接住結果。'], ['free(p) 之後繼續讀 p[0]', '這是 use-after-free，可能看似正常卻偶爾當機。釋放後設為 NULL，並檢查是否有其他指標指向同一塊。']],
    task: ['寫 clone_ints(const int *src, size_t n)，回傳呼叫端負責釋放的複本；n 為 0、配置失敗或大小溢位時回傳 NULL。', c`int *clone_ints(const int *src, size_t n) {
    if (n == 0 || n > SIZE_MAX / sizeof *src) return NULL;
    int *copy = malloc(n * sizeof *copy);
    if (!copy) return NULL;
    memcpy(copy, src, n * sizeof *copy);
    return copy;
}`, ['SIZE_MAX / sizeof', 'malloc(', 'if (!copy)', 'memcpy('], '先檢查乘法溢位，再配置、檢查 NULL，最後 memcpy。'],
    quiz: ['為什麼 realloc 的結果要先存進另一個指標？', ['realloc 只能呼叫一次', '這樣會自動清成 0', '編譯器規定的', '失敗時回傳 NULL，直接覆寫會遺失原本的記憶體'], 3, 'realloc 失敗時，舊的那塊記憶體仍然有效，必須保留指標才能使用或釋放。'],
    test: { cases: ['加入 100 個元素、經過多次擴充後，每個元素都應正確。', '第一次加入時容量為 0，擴充應能從 0 開始。', '銷毀後指標為 NULL、長度為 0，重複銷毀也不會當機。'], code: c`#include <assert.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>

typedef struct { int *data; size_t size, cap; } Vec;

bool push(Vec *v, int x) {
    if (v->size == v->cap) {
        size_t cap = v->cap ? v->cap * 2 : 4;
        int *p = realloc(v->data, cap * sizeof *p);
        if (!p) return false;
        v->data = p;
        v->cap = cap;
    }
    v->data[v->size++] = x;
    return true;
}
void destroy(Vec *v) { free(v->data); *v = (Vec){0}; }

int main(void) {
    Vec v = {0};
    for (int i = 0; i < 100; ++i) assert(push(&v, i));
    assert(v.size == 100 && v.data[0] == 0 && v.data[99] == 99);
    destroy(&v);
    destroy(&v);
    assert(v.data == NULL && v.size == 0);
    puts("memory ok");
    return 0;
}`, debug: '用 -fsanitize=address -g 執行。報告有三段重點：錯誤發生在哪一行、這塊記憶體在哪裡配置、又在哪裡釋放。三個位置連起來就能看出是誰提早釋放，或誰忘了釋放。Linux 也可用 valgrind --leak-check=full 查洩漏。', quiz: ['為什麼測試要讓陣列擴充很多次？', ['讓程式跑久一點', 'realloc 搬移資料與容量計算的錯誤，只有擴充時才會出現', '避免使用 free', '確認 int 的大小'], 1, '元素少於初始容量時，擴充程式碼完全不會執行，錯誤也就測不出來。'] }
  },
  'errors-cleanup': {
    why: 'C 沒有例外機制，函式靠回傳值告訴你失敗，標準函式庫另外把原因放在 errno。errno 只有在函式回報失敗之後才有意義，而且下一個函式呼叫可能會改掉它，所以要立刻保存。\n\n一個函式取得多項資源時，中途任何一步都可能失敗。若每個失敗點都各自寫一次釋放，很容易漏掉。常見做法是把資源先設為 NULL，失敗時 goto 到同一段 cleanup，依取得的相反順序釋放；free(NULL) 是安全的，因此不必記住走到哪一步。',
    code: c`#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int read_first(const char *path, char *out, size_t cap) {
    int result = 0;
    char *buffer = NULL;
    FILE *file = fopen(path, "r");
    if (!file) { result = errno; goto cleanup; }

    buffer = malloc(256);
    if (!buffer) { result = ENOMEM; goto cleanup; }
    if (!fgets(buffer, 256, file)) { result = EIO; goto cleanup; }
    snprintf(out, cap, "%s", buffer);

cleanup:
    free(buffer);
    if (file) fclose(file);
    return result;
}

int main(void) {
    char line[256];
    int error = read_first("no-such-file.txt", line, sizeof line);
    if (error) printf("error: %s\n", strerror(error));
    return 0;
}`,
    out: 'error: No such file or directory',
    walk: ['buffer 與 file 一開始就有確定的值，cleanup 才能安全地判斷要不要釋放。', 'result = errno 緊接在失敗的 fopen 後面，不讓其他呼叫有機會覆寫。', '成功與失敗都經過 cleanup，所以只有一個地方負責釋放。', 'strerror 把錯誤碼轉成文字，由最外層決定如何顯示。'],
    traps: [['fclose 後才讀取 errno', '原本的錯誤可能已被改掉。失敗當下就存進區域變數。'], ['寫檔後不檢查 fclose', '資料可能還在緩衝區，磁碟已滿時要到 fclose 才失敗。寫入的檔案必須檢查它的回傳值。']],
    task: ['寫 parse_int(const char *text, int *out)，用 strtol 解析整數；空字串、含多餘字元或超出 int 範圍時回傳 false。', c`bool parse_int(const char *text, int *out) {
    char *end = NULL;
    errno = 0;
    long value = strtol(text, &end, 10);
    if (end == text || *end != '\0') return false;
    if (errno == ERANGE || value < INT_MIN || value > INT_MAX) return false;
    *out = (int)value;
    return true;
}`, ['errno = 0', 'strtol(', 'end == text', 'ERANGE'], '呼叫前先把 errno 設為 0；end 指出解析停在哪裡。'],
    quiz: ['什麼時候讀取 errno 才有意義？', ['任何時候', '程式結束前', '函式回報失敗之後，且中間沒有其他呼叫', '只有在 main 裡'], 2, '成功的呼叫不保證把 errno 清為 0，其他函式也可能改寫它。'],
    test: { cases: ['"42" 與 "-7" 應成功並得到正確數值。', '"2147483647" 應成功，再大 1 就應失敗。', '""、"12abc"、"abc" 都應失敗，而且不可改動輸出。'], code: c`#include <assert.h>
#include <errno.h>
#include <limits.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>

bool parse_int(const char *text, int *out) {
    char *end = NULL;
    errno = 0;
    long v = strtol(text, &end, 10);
    if (end == text || *end || errno == ERANGE || v < INT_MIN || v > INT_MAX) return false;
    *out = (int)v;
    return true;
}

int main(void) {
    int n = 5;
    assert(parse_int("-7", &n) && n == -7);
    assert(parse_int("2147483647", &n) && n == INT_MAX);
    assert(!parse_int("2147483648", &n) && n == INT_MAX);
    assert(!parse_int("", &n) && !parse_int("12abc", &n));
    puts("errors ok");
    return 0;
}`, debug: '先確認是哪個呼叫第一個失敗：在每個檢查點印出函式名稱、輸入與 strerror(errno)。再逐一讓每一步失敗（不存在的檔案、沒有權限的目錄），並用 AddressSanitizer 確認每條失敗路徑都沒有洩漏。', quiz: ['為什麼不建議用 atoi 解析使用者輸入？', ['它無法區分「輸入 0」與「解析失敗」', '它不支援負數', '它只能用在 C++', '它一定比較慢'], 0, 'atoi("abc") 也會回傳 0，而且超出範圍時行為未定義；strtol 才能分辨這些情況。'] }
  }
};
