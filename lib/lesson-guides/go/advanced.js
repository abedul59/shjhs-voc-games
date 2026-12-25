import { goCode as c } from '../code.js';

export default {
  'generics-reflection': {
    why: '泛型讓函式與型別可以接受型別參數，編譯時就檢查正確性，適合容器、集合操作這類「邏輯相同、型別不同」的程式。約束（constraint）說明型別需要的能力：any 沒有要求，comparable 可以用 ==，cmp.Ordered 可以比大小。\n\n反射（reflect）則在執行期檢查任意值的型別與欄位，JSON 與 ORM 就靠它運作，但較慢、錯誤到執行時才會出現。選擇順序是：一般函式、介面、泛型，最後才是反射。如果只是要呼叫某個方法，用介面就好，不必使用泛型。',
    code: c`package main

import (
    "cmp"
    "fmt"
    "reflect"
)

type Number interface {
    ~int | ~int64 | ~float64
}

func Sum[T Number](values ...T) T {
    var total T
    for _, v := range values {
        total += v
    }
    return total
}

func MaxBy[T any, K cmp.Ordered](items []T, key func(T) K) (best T, ok bool) {
    for i, item := range items {
        if i == 0 || key(item) > key(best) {
            best = item
        }
    }
    return best, len(items) > 0
}

type Minutes int

type Course struct {
    Title string ´label:"課名"´
    Hours int    ´label:"時數"´
}

func main() {
    fmt.Println(Sum(1, 2, 3), Sum(0.5, 0.25), Sum(Minutes(30), Minutes(15)))
    courses := []Course{{"Go", 40}, {"Rust", 60}}
    fmt.Println(MaxBy(courses, func(c Course) int { return c.Hours }))

    value := reflect.ValueOf(courses[0])
    for i := range value.NumField() {
        fmt.Println(value.Type().Field(i).Tag.Get("label"), value.Field(i))
    }
}`,
    out: '6 0.75 45\n{Rust 60} true\n課名 Go\n時數 40',
    walk: ['~int 表示「底層型別為 int 的都可以」，因此 Minutes 也能使用。', 'var total T 取得該型別的零值。', 'MaxBy 有兩個型別參數，都能由引數推導，不必手動填寫。', '反射讀取 struct 標籤，這正是 encoding/json 的運作方式。'],
    traps: [['約束寫成 int 而不是 ~int', '自訂型別 Minutes 無法使用。通用數值函式應加上 ~。'], ['對 reflect.Value 呼叫不符種類的方法', '例如對字串呼叫 NumField 會 panic。先檢查 Kind()。']],
    task: ['寫 Contains[T comparable](values []T, target T) bool，不使用 slices 套件。', c`func Contains[T comparable](values []T, target T) bool {
    for _, value := range values {
        if value == target {
            return true
        }
    }
    return false
}`, ['Contains[T comparable]', 'value == target', 'return false'], 'comparable 才能使用 ==。'],
    quiz: ['函式只需要呼叫參數的 String() 方法，最簡單的設計是什麼？', ['使用反射', '接收 fmt.Stringer 介面', '泛型加上十個約束', '用 any 再轉型'], 1, '只需要行為時，介面最直接。'],
    test: { cases: ['int、float64 與自訂數值型別都應正確加總。', '沒有任何引數時應得到零值；最大值相同時取第一個。', '空集合應回傳 ok 為 false，不可誤把零值當成結果。'], code: c`package main

import (
    "cmp"
    "testing"
)

func Sum[T ~int | ~float64](values ...T) (total T) {
    for _, v := range values {
        total += v
    }
    return total
}

func MaxBy[T any, K cmp.Ordered](items []T, key func(T) K) (best T, ok bool) {
    for i, item := range items {
        if i == 0 || key(item) > key(best) {
            best = item
        }
    }
    return best, len(items) > 0
}

type Minutes int

func TestGenerics(t *testing.T) {
    if got := Sum(Minutes(1), 2); got != Minutes(3) {
        t.Errorf("Sum = %v", got)
    }
    if got := Sum[float64](); got != 0 {
        t.Errorf("empty Sum = %v", got)
    }
    size := func(s string) int { return len(s) }
    if got, ok := MaxBy([]string{"a", "bb", "cc"}, size); got != "bb" || !ok {
        t.Errorf("MaxBy = %q, %v", got, ok)
    }
    if _, ok := MaxBy(nil, size); ok {
        t.Errorf("empty MaxBy reported a result")
    }
}`, debug: 'cannot infer T 表示引數不足以推導，明確寫出 Sum[int]()。does not satisfy 會列出缺少的能力，檢查是否漏了 ~。反射 panic 的訊息會寫出實際 Kind，先印 reflect.TypeOf(x) 就能對照。', quiz: ['全為負數時，從零值開始找最大值會怎樣？', ['正確', '編譯失敗', '錯誤地得到 0', 'panic'], 2, '所以要從第一個元素開始比較，並用 ok 表示空集合。'] }
  },
  'architecture-performance': {
    why: 'Go 專案適合從簡單開始：一個 module、幾個依功能命名的 package。依賴方向應由外往內：HTTP 與資料庫依賴業務邏輯，業務邏輯不依賴它們。組裝工作集中在 main：建立資料庫、注入服務、啟動伺服器，不使用全域變數，測試時才能替換。\n\n效能方面，先寫清楚的程式，再以 benchmark 與 pprof 找熱點。benchmark 用 b.Loop() 執行，搭配 -benchmem 看每次配置次數。比較前後結果要跑多次並用 benchstat，因為單次數字會浮動。',
    code: c`package main

import (
    "errors"
    "fmt"
    "strings"
    "testing"
)

// 業務層：定義自己需要的能力
type Store interface{ Save(title string) error }

type Service struct{ store Store }

func NewService(store Store) *Service { return &Service{store: store} }

func (s *Service) Create(title string) error {
    title = strings.TrimSpace(title)
    if title == "" {
        return errors.New("title is required")
    }
    return s.store.Save(title)
}

// 外層：實作該能力
type memoryStore struct{ titles []string }

func (m *memoryStore) Save(title string) error { m.titles = append(m.titles, title); return nil }

func joinPlus(parts []string) (s string) {
    for _, p := range parts {
        s += p
    }
    return s
}

func main() {
    store := &memoryStore{} // 組裝只發生在 main
    service := NewService(store)
    fmt.Println(service.Create(" Go "), service.Create(" "), store.titles)

    parts := strings.Split(strings.Repeat("abcd,", 200), ",")
    plus := testing.AllocsPerRun(10, func() { _ = joinPlus(parts) })
    join := testing.AllocsPerRun(10, func() { _ = strings.Join(parts, "") })
    fmt.Println(plus > 100, join)
}`,
    out: '<nil> title is required [Go]\ntrue 1',
    walk: ['Store 介面定義在業務層，因此 Service 完全不知道資料存在哪裡。', '要改用資料庫，只需另寫一個 Save 並修改 main。', '用 += 串接每次都配置新字串，上百次配置；strings.Join 只要 1 次。', '配置次數比時間穩定，適合放進自動測試防止退步。'],
    traps: [['一開始就建立 controllers、services、repositories、dto 四層目錄', '簡單功能要改四個地方。先依功能分 package，等複雜度出現再拆。'], ['看到 benchmark 快 3% 就採用複雜寫法', '可能只是誤差。用 benchstat 比較多次結果，並考慮維護成本。']],
    task: ['寫 BenchmarkJoin(b *testing.B)：以 strings.Join 串接變數 parts，使用 b.Loop() 並回報記憶體配置。', c`func BenchmarkJoin(b *testing.B) {
    b.ReportAllocs()
    for b.Loop() {
        strings.Join(parts, "")
    }
}`, ['func BenchmarkJoin(b *testing.B)', 'b.ReportAllocs()', 'for b.Loop()'], '執行：go test -bench=Join。'],
    taskNoRun: true,
    quiz: ['Store 介面應由哪一方定義？', ['資料庫套件', '使用它的業務層', 'main 函式', '測試檔案'], 1, '使用端定義最小需求，依賴方向才會由外往內。'],
    test: { cases: ['合法標題應去除空白後儲存。', '儲存層失敗時，錯誤應傳回呼叫端。', '空標題應被拒絕，而且不可呼叫儲存層。'], code: c`package main

import (
    "errors"
    "strings"
    "testing"
)

type saver func(string) error

func create(save saver, title string) error {
    title = strings.TrimSpace(title)
    if title == "" {
        return errors.New("title is required")
    }
    return save(title)
}

func TestCreate(t *testing.T) {
    var saved []string
    memory := func(title string) error { saved = append(saved, title); return nil }
    if err := create(memory, " Go "); err != nil || saved[0] != "Go" {
        t.Errorf("saved = %v, err = %v", saved, err)
    }
    if err := create(memory, "  "); err == nil || len(saved) != 1 {
        t.Errorf("blank title: saved = %v, err = %v", saved, err)
    }
    full := errors.New("disk full")
    if err := create(func(string) error { return full }, "Go"); !errors.Is(err, full) {
        t.Errorf("err = %v", err)
    }
}

func TestJoinAllocations(t *testing.T) {
    parts := strings.Split(strings.Repeat("abcd,", 100), ",")
    if got := testing.AllocsPerRun(10, func() { _ = strings.Join(parts, "") }); got > 1 {
        t.Errorf("Join allocates %v times", got)
    }
}`, debug: '循環引用時，畫出 package 之間的箭頭，通常是介面放錯了位置。效能問題執行 go test -bench=. -cpuprofile cpu.out，再用 go tool pprof -http=: cpu.out 看火焰圖，從最寬的部分著手。', quiz: ['測試為什麼檢查配置次數，而不是執行時間？', ['Go 不能量時間', '配置次數在不同機器上較穩定', '時間不重要', '這樣程式比較快'], 1, 'CI 機器負載會浮動，以時間作門檻容易誤判。'] }
  },
  'functional-options': {
    why: '建構子的參數越來越多時，NewServer(addr, 30, true, nil, 5) 這種呼叫很難讀懂，新增參數還會破壞所有呼叫端。Functional options 用可變參數接收一串「設定函式」，呼叫端只寫需要改變的部分，之後新增選項也不影響舊程式碼。\n\n每個選項是一個接收設定指標的函式，若可能不合法，就讓它回傳 error。建構子先填入合理預設值，再逐一套用，最後檢查整體是否一致。如果只有兩三個設定，直接使用設定 struct 更簡單，不必為了模式而用模式。',
    code: c`package main

import (
    "errors"
    "fmt"
    "time"
)

type Server struct {
    addr    string
    timeout time.Duration
    tls     bool
}

type Option func(*Server) error

func WithTimeout(d time.Duration) Option {
    return func(s *Server) error {
        if d <= 0 {
            return errors.New("timeout must be positive")
        }
        s.timeout = d
        return nil
    }
}

func WithTLS() Option {
    return func(s *Server) error { s.tls = true; return nil }
}

func NewServer(addr string, options ...Option) (*Server, error) {
    if addr == "" {
        return nil, errors.New("address is required")
    }
    server := &Server{addr: addr, timeout: 10 * time.Second}
    for _, apply := range options {
        if err := apply(server); err != nil {
            return nil, fmt.Errorf("configure server: %w", err)
        }
    }
    return server, nil
}

func main() {
    basic, _ := NewServer(":80")
    custom, _ := NewServer(":443", WithTLS(), WithTimeout(time.Minute))
    fmt.Println(basic.addr, basic.timeout, basic.tls)
    fmt.Println(custom.addr, custom.timeout, custom.tls)
    _, err := NewServer(":80", WithTimeout(0))
    fmt.Println(err)
}`,
    out: ':80 10s false\n:443 1m0s true\nconfigure server: timeout must be positive',
    walk: ['必要的 addr 是一般參數，選填的才做成選項。', 'WithTimeout 回傳閉包，記住 d 並在套用時檢查。', '選項依順序套用，重複設定時後者生效。', '任何一項失敗就回傳 nil，不會得到設定一半的伺服器。'],
    traps: [['把必要參數也做成選項', '忘了傳要到執行時才發現。必要項目放在一般參數。'], ['選項函式中途啟動 goroutine 或開連線', '後面的選項失敗就會洩漏。選項只設定數值，全部通過後才取得資源。']],
    task: ['為 Server（欄位 name string）寫 WithName(name string) Option，空字串回傳錯誤；Option 為 func(*Server) error。', c`func WithName(name string) Option {
    return func(s *Server) error {
        if name == "" {
            return errors.New("name is required")
        }
        s.name = name
        return nil
    }
}`, ['return func(s *Server) error', 'name == ""', 's.name = name'], '外層接收設定值，內層才修改 Server。'],
    taskPre: 'type Server struct { name string }\ntype Option func(*Server) error',
    quiz: ['這個模式最主要的好處是什麼？', ['執行較快', '新增選項不會破壞既有呼叫端', '不需要預設值', '避免寫測試'], 1, '可變參數讓舊的呼叫方式永遠有效。'],
    test: { cases: ['沒有選項時應使用預設值。', '同一選項給兩次，以後者為準。', '不合法的選項應使建立失敗，且不回傳物件。'], code: c`package main

import (
    "errors"
    "testing"
)

type Pool struct{ size int }

type Option func(*Pool) error

func WithSize(n int) Option {
    return func(p *Pool) error {
        if n < 1 {
            return errors.New("size must be positive")
        }
        p.size = n
        return nil
    }
}

func NewPool(options ...Option) (*Pool, error) {
    pool := &Pool{size: 4}
    for _, apply := range options {
        if err := apply(pool); err != nil {
            return nil, err
        }
    }
    return pool, nil
}

func TestNewPool(t *testing.T) {
    tests := []struct {
        name    string
        options []Option
        want    int
    }{{"default", nil, 4}, {"custom", []Option{WithSize(1)}, 1}, {"last wins", []Option{WithSize(2), WithSize(9)}, 9}}
    for _, tt := range tests {
        pool, err := NewPool(tt.options...)
        if err != nil || pool.size != tt.want {
            t.Errorf("%s: pool = %+v, err = %v", tt.name, pool, err)
        }
    }
    if pool, err := NewPool(WithSize(0)); err == nil || pool != nil {
        t.Errorf("invalid option: pool = %v, err = %v", pool, err)
    }
}`, debug: '設定沒有生效時，印出最終的設定值（%+v），再檢查是否有後面的選項覆蓋、選項是否接收了指標，以及呼叫端是否忽略了回傳的 err。', quiz: ['只有兩個穩定設定的函式，建議怎麼做？', ['建立十個選項', '使用一般參數或設定 struct', '使用全域變數', '使用反射'], 1, '簡單情況不需要額外的抽象。'] }
  },
  'generics-patterns': {
    why: '泛型最適合抽象「演算法與容器」，例如 Map、Filter、快取、佇列；業務規則則應保持具體型別，讀者才看得懂。泛型型別的方法不能再宣告新的型別參數，所以轉換型別的操作要寫成函式，例如 Map[T, U]，而不是方法。\n\n標準庫的 slices 與 maps 已提供大部分常用操作，先查再自己寫。Go 1.23 起可用迭代器 iter.Seq[T] 表示一連串的值，搭配 range 使用，能逐項處理而不必先建立整個 slice。設計時讓約束越少越好，錯誤則用多回傳值表達。',
    code: c`package main

import (
    "container/list"
    "fmt"
    "iter"
    "slices"
)

func Map[T, U any](source iter.Seq[T], convert func(T) U) iter.Seq[U] {
    return func(yield func(U) bool) {
        for value := range source {
            if !yield(convert(value)) {
                return
            }
        }
    }
}

type entry[K comparable, V any] struct {
    key   K
    value V
}

type LRU[K comparable, V any] struct {
    capacity int
    order    *list.List
    items    map[K]*list.Element
}

func NewLRU[K comparable, V any](capacity int) *LRU[K, V] {
    return &LRU[K, V]{max(1, capacity), list.New(), map[K]*list.Element{}}
}

func (l *LRU[K, V]) Get(key K) (value V, ok bool) {
    element, ok := l.items[key]
    if !ok {
        return value, false
    }
    l.order.MoveToFront(element)
    return element.Value.(entry[K, V]).value, true
}

func (l *LRU[K, V]) Put(key K, value V) {
    if element, ok := l.items[key]; ok {
        element.Value = entry[K, V]{key, value}
        l.order.MoveToFront(element)
        return
    }
    l.items[key] = l.order.PushFront(entry[K, V]{key, value})
    if l.order.Len() > l.capacity {
        oldest := l.order.Remove(l.order.Back()).(entry[K, V])
        delete(l.items, oldest.key)
    }
}

func main() {
    lengths := Map(slices.Values([]string{"go", "rust"}), func(s string) int { return len(s) })
    fmt.Println(slices.Collect(lengths))
    cache := NewLRU[string, int](2)
    cache.Put("a", 1)
    cache.Put("b", 2)
    cache.Get("a")
    cache.Put("c", 3)
    _, hasB := cache.Get("b")
    a, hasA := cache.Get("a")
    fmt.Println(hasB, a, hasA)
}`,
    out: '[2 4]\nfalse 1 true',
    walk: ['iter.Seq 是接收 yield 的函式；yield 回傳 false 表示使用者已經 break，必須停止。', 'LRU 用 map 快速查找、用雙向串列記錄使用順序。', '讀取 a 使它變成最近使用，因此放入 c 時淘汰的是 b。', 'var value V 形式的具名回傳，讓找不到時自然得到零值。'],
    traps: [['忽略 yield 的回傳值繼續迴圈', '使用者 break 後會 panic。每次都要檢查並返回。'], ['寫 Repository[T any] 套用到所有資料表', '每張表需求不同，最後充滿例外。只把真正相同的演算法泛型化。']],
    task: ['寫 First[T any](items []T) (T, bool)，空集合回傳零值與 false。', c`func First[T any](items []T) (T, bool) {
    if len(items) == 0 {
        var zero T
        return zero, false
    }
    return items[0], true
}`, ['First[T any]', 'var zero T', 'return items[0], true'], '用 var zero T 取得任何型別的零值。'],
    quiz: ['泛型型別的方法可以再宣告自己的型別參數嗎？', ['可以', '不行，需改寫成函式', '只有指標接收者可以', '只能宣告一個'], 1, '因此 Map 這類改變型別的操作通常是函式。'],
    test: { cases: ['存取後的項目應保留，最久未使用者被淘汰。', '容量為 1，以及更新既有鍵時，數量不可超過容量。', '找不到的鍵要回傳 false；提早 break 不可再產生值。'], code: c`package main

import (
    "iter"
    "slices"
    "testing"
)

type LRU[K comparable, V any] struct {
    capacity int
    keys     []K
    values   map[K]V
}

func (l *LRU[K, V]) touch(key K) {
    l.keys = append(slices.DeleteFunc(l.keys, func(k K) bool { return k == key }), key)
}

func (l *LRU[K, V]) Get(key K) (V, bool) {
    value, ok := l.values[key]
    if ok {
        l.touch(key)
    }
    return value, ok
}

func (l *LRU[K, V]) Put(key K, value V) {
    l.values[key] = value
    l.touch(key)
    if len(l.keys) > l.capacity {
        delete(l.values, l.keys[0])
        l.keys = l.keys[1:]
    }
}

func count(calls *int) iter.Seq[int] {
    return func(yield func(int) bool) {
        for i := 0; ; i++ {
            *calls++
            if !yield(i) {
                return
            }
        }
    }
}

func TestLRU(t *testing.T) {
    cache := &LRU[string, int]{capacity: 2, values: map[string]int{}}
    cache.Put("a", 1)
    cache.Put("b", 2)
    cache.Get("a")
    cache.Put("c", 3)
    if _, ok := cache.Get("b"); ok {
        t.Errorf("b should be evicted")
    }
    cache.Put("a", 9)
    if v, ok := cache.Get("a"); v != 9 || !ok || len(cache.values) != 2 {
        t.Errorf("a = %d, %v, size %d", v, ok, len(cache.values))
    }
}

func TestStop(t *testing.T) {
    calls := 0
    for i := range count(&calls) {
        if i == 2 {
            break
        }
    }
    if calls != 3 {
        t.Errorf("iterator ran %d times, want 3", calls)
    }
}`, debug: '型別推導失敗時，先為引數指定明確型別。LRU 行為錯誤則在每次操作後印出鍵的順序，對照手算結果。iterator continued after break 表示某層沒有檢查 yield 的回傳值。', quiz: ['為什麼要測試更新既有鍵？', ['語法不同', '錯誤的實作會重複加入而淘汰不該淘汰的項目', '鍵不能更新', '確認排序'], 1, '更新不應增加數量，這是快取常見的邊界錯誤。'] }
  },
  'reflection-codegen': {
    why: '反射在執行期檢視型別，彈性高但有三個代價：速度較慢、錯誤到執行時才出現、程式較難追蹤。reflect.Value 要能修改，必須從指標開始並呼叫 Elem()，而且只能設定公開欄位。\n\n程式碼產生（code generation）則在開發時依型別產生一般的 Go 程式碼，執行時沒有額外成本，也能由編譯器檢查，例如 stringer、sqlc、protoc。若轉換規則固定且效能重要，選擇產生程式碼；若型別要到執行時才知道，才使用反射。產生的檔案應標註 DO NOT EDIT 並提交，CI 再確認內容是最新的。',
    code: c`package main

import (
    "fmt"
    "reflect"
    "strconv"
)

type Config struct {
    Port  int    ´env:"PORT"´
    Host  string ´env:"HOST"´
    Debug bool   ´env:"DEBUG"´
}

func load(target any, lookup func(string) (string, bool)) error {
    pointer := reflect.ValueOf(target)
    if pointer.Kind() != reflect.Pointer || pointer.Elem().Kind() != reflect.Struct {
        return fmt.Errorf("want pointer to struct, got %T", target)
    }
    value := pointer.Elem()
    for i := range value.NumField() {
        field := value.Type().Field(i)
        text, ok := lookup(field.Tag.Get("env"))
        if !ok {
            continue
        }
        switch field.Type.Kind() {
        case reflect.String:
            value.Field(i).SetString(text)
        case reflect.Int:
            n, err := strconv.Atoi(text)
            if err != nil {
                return fmt.Errorf("%s: %w", field.Name, err)
            }
            value.Field(i).SetInt(int64(n))
        case reflect.Bool:
            b, err := strconv.ParseBool(text)
            if err != nil {
                return fmt.Errorf("%s: %w", field.Name, err)
            }
            value.Field(i).SetBool(b)
        default:
            return fmt.Errorf("%s: unsupported type %s", field.Name, field.Type)
        }
    }
    return nil
}

func main() {
    env := map[string]string{"PORT": "8080", "DEBUG": "true"}
    lookup := func(key string) (string, bool) { v, ok := env[key]; return v, ok }
    config := Config{Host: "localhost"}
    fmt.Println(load(&config, lookup), config)
    fmt.Println(load(config, lookup))
    env["PORT"] = "abc"
    fmt.Println(load(&config, lookup))
}`,
    out: '<nil> {8080 localhost true}\nwant pointer to struct, got main.Config\nPort: strconv.Atoi: parsing "abc": invalid syntax',
    walk: ['必須傳入指標，Elem() 後的欄位才能修改。', '標籤決定對應的環境變數名稱，沒提供就保留原本的預設值。', '遇到不支援的型別要明確報錯，不可默默略過。', '把 os.LookupEnv 傳進去就能用於正式程式，測試則用 map。'],
    traps: [['對未公開欄位呼叫 Set', '會 panic。先檢查 CanSet()，或略過未公開欄位。'], ['手動修改產生的檔案', '下次 go generate 就被覆蓋。應修改來源或樣板。']],
    task: ['寫 fieldNames(value any) []string，回傳 struct 的欄位名稱；不是 struct 時回傳 nil。', c`func fieldNames(value any) []string {
    t := reflect.TypeOf(value)
    if t == nil || t.Kind() != reflect.Struct {
        return nil
    }
    names := make([]string, 0, t.NumField())
    for i := range t.NumField() {
        names = append(names, t.Field(i).Name)
    }
    return names
}`, ['reflect.TypeOf(value)', 't.Kind() != reflect.Struct', 't.Field(i).Name'], 'TypeOf(nil) 會得到 nil，要先檢查。'],
    quiz: ['要透過反射修改 struct 欄位，應傳入什麼？', ['struct 的值', 'struct 的指標', '欄位名稱', 'JSON'], 1, '傳值只有複本且不可定址，無法設定。'],
    test: { cases: ['支援的型別應正確轉換並填入。', '沒有提供的值應保留預設值。', '格式錯誤或傳入非指標時，應回傳錯誤而不是 panic。'], code: c`package main

import (
    "fmt"
    "reflect"
    "strconv"
    "testing"
)

func setInts(target any, values map[string]string) error {
    p := reflect.ValueOf(target)
    if p.Kind() != reflect.Pointer || p.Elem().Kind() != reflect.Struct {
        return fmt.Errorf("want pointer to struct, got %T", target)
    }
    for i := range p.Elem().NumField() {
        field := p.Elem().Field(i)
        text, ok := values[p.Elem().Type().Field(i).Tag.Get("env")]
        if !ok || !field.CanSet() {
            continue
        }
        n, err := strconv.ParseInt(text, 10, field.Type().Bits())
        if err != nil {
            return err
        }
        field.SetInt(n)
    }
    return nil
}

type limits struct {
    Max    int8 ´env:"MAX"´
    Min    int  ´env:"MIN"´
    hidden int  ´env:"HIDDEN"´
}

func TestSetInts(t *testing.T) {
    l := limits{Min: 3}
    if err := setInts(&l, map[string]string{"MAX": "7", "HIDDEN": "1"}); err != nil || l != (limits{7, 3, 0}) {
        t.Errorf("limits = %+v, err = %v", l, err)
    }
    if l.hidden != 0 {
        t.Errorf("unexported field was changed")
    }
    for _, bad := range []string{"abc", "", "300"} {
        if err := setInts(&l, map[string]string{"MAX": bad}); err == nil {
            t.Errorf("value %q was accepted", bad)
        }
    }
    if err := setInts(l, nil); err == nil {
        t.Errorf("non-pointer was accepted")
    }
}`, debug: 'using unaddressable value 表示傳入的是值而非指標；using value obtained using unexported field 表示欄位小寫。先印出 Kind、Type 與 CanSet 再決定處理方式。產生的程式碼過期時，CI 可執行 go generate ./... 後以 git diff --exit-code 檢查。', quiz: ['測試為什麼給 int8 欄位 "300"？', ['300 是合法值', '驗證超出型別範圍時會報錯，而不是被截斷', 'int8 比較快', '測試標籤'], 1, 'int8 最大為 127，直接轉型會得到錯誤數字。'] }
  },
  'memory-escape-gc': {
    why: 'Go 的變數可能放在堆疊（函式返回就釋放，幾乎沒有成本）或堆積（由垃圾回收管理）。編譯器以逃逸分析決定：若變數在函式返回後仍可能被使用，例如回傳它的指標，就會逃逸到堆積。用 go build -gcflags=-m 可看到判斷結果。\n\n減少 GC 壓力的首要方法是減少配置：預先配置容量、重用緩衝區、避免不必要的指標與字串轉換。sync.Pool 可重用暫時物件，但內容隨時可能被清空，不能當快取。GOMEMLIMIT 可設定記憶體軟上限，在容器中能避免被系統終止。',
    code: c`package main

import (
    "bytes"
    "fmt"
    "sync"
    "testing"
)

type Point struct{ X, Y int }

func byValue(p Point) Point { p.X++; return p }

//go:noinline
func byPointer(x int) *Point { return &Point{X: x} }

func grow(n int) []int {
    var out []int
    for i := range n {
        out = append(out, i)
    }
    return out
}

func preallocate(n int) []int {
    out := make([]int, 0, n)
    for i := range n {
        out = append(out, i)
    }
    return out
}

var buffers = sync.Pool{New: func() any { return new(bytes.Buffer) }}

func format(id int) string {
    b := buffers.Get().(*bytes.Buffer)
    defer buffers.Put(b)
    b.Reset()
    fmt.Fprintf(b, "item-%d", id)
    return b.String()
}

func allocs(f func()) float64 { return testing.AllocsPerRun(100, f) }

func main() {
    var sink *Point
    fmt.Println("value", allocs(func() { _ = byValue(Point{}) }))
    fmt.Println("pointer", allocs(func() { sink = byPointer(1) }), sink.X)
    fmt.Println("grow", allocs(func() { _ = grow(1000) }) > 5)
    fmt.Println("preallocate", allocs(func() { _ = preallocate(1000) }) <= 1)
    fmt.Println(format(7), format(8))
}`,
    out: 'value 0\npointer 1 1\ngrow true\npreallocate true\nitem-7 item-8',
    walk: ['小型 struct 傳值不需配置；為了「避免複製」改用指標反而多了一次配置。', 'grow 會擴充多次，每次都配置更大的陣列並複製。', '從 Pool 取出的緩衝區可能有殘留內容，一定要先 Reset。', 'b.String() 會複製內容，因此歸還緩衝區後字串仍然安全。'],
    traps: [['把放回 Pool 的 b.Bytes() 回傳出去', '別人重用後內容會被改掉。必須先複製。'], ['為了效能把所有參數改成指標', '可能導致逃逸，也讓 nil 與共享修改的風險增加。以 benchmark 決定。']],
    task: ['寫 build(n int) []int，回傳 0 到 n-1，並只配置一次。', c`func build(n int) []int {
    result := make([]int, 0, n)
    for i := range n {
        result = append(result, i)
    }
    return result
}`, ['make([]int, 0, n)', 'append(result, i)'], '長度給 0、容量給 n，再用 append 填入。'],
    quiz: ['sync.Pool 適合哪種用途？', ['永久快取使用者資料', '重用暫時的緩衝區', '限制連線數', '保存設定'], 1, 'GC 可能隨時清空 Pool，只適合可重新建立的暫時物件。'],
    test: { cases: ['預先配置與逐步成長的結果內容應相同。', 'n 為 0 時應得到空 slice，沒有配置問題。', '並行重用緩衝區時，不可混入其他工作的內容。'], code: c`package main

import (
    "bytes"
    "fmt"
    "sync"
    "testing"
)

var pool = sync.Pool{New: func() any { return new(bytes.Buffer) }}

func format(id int) string {
    b := pool.Get().(*bytes.Buffer)
    defer pool.Put(b)
    b.Reset()
    fmt.Fprintf(b, "item-%d", id)
    return b.String()
}

func build(n int) []int {
    out := make([]int, 0, n)
    for i := range n {
        out = append(out, i)
    }
    return out
}

func TestBuild(t *testing.T) {
    if got := build(3); len(got) != 3 || got[2] != 2 || cap(got) != 3 {
        t.Errorf("build(3) = %v, cap %d", got, cap(got))
    }
    if got := build(0); len(got) != 0 {
        t.Errorf("build(0) = %v", got)
    }
}

func TestFormatConcurrently(t *testing.T) {
    var wg sync.WaitGroup
    for id := range 200 {
        wg.Add(1)
        go func() {
            defer wg.Done()
            if got, want := format(id), fmt.Sprintf("item-%d", id); got != want {
                t.Errorf("got %q, want %q", got, want)
            }
        }()
    }
    wg.Wait()
}`, debug: '記憶體持續成長時，擷取兩次 heap profile 並比較：go tool pprof -base old.out new.out。以 inuse_space 找目前佔用、alloc_space 找配置最多的地方。也要檢查 goroutine 數量，洩漏的 goroutine 會一直抓住它引用的資料。', quiz: ['heap profile 的 alloc_space 與 inuse_space 差在哪裡？', ['沒有差別', '前者是累計配置量，後者是目前仍佔用的量', '前者只算堆疊', '後者只算字串'], 1, '找洩漏看 inuse，降低 GC 壓力看 alloc。'] }
  },
  'metrics-pprof': {
    why: '線上效能問題要靠量測。RED 指標適合每個服務：Rate（每秒請求）、Errors（失敗比例）、Duration（延遲分布）。延遲不能只看平均，因為少數極慢的請求會被掩蓋，要看 p95、p99 百分位數。\n\n發現異常後，用 net/http/pprof 取得現場資料：CPU profile 顯示時間花在哪裡，heap 顯示記憶體，goroutine 顯示是否洩漏，mutex 與 block 顯示等待。這些端點會洩漏內部資訊並消耗資源，只能開在內部連接埠，不可對外公開。Prometheus 用 histogram 記錄延遲，才能跨多台主機合併計算。',
    code: c`package main

import (
    "expvar"
    "fmt"
    "net/http"
    "net/http/httptest"
    "net/http/pprof"
    "slices"
    "strings"
    "time"
)

func percentile(samples []time.Duration, p float64) time.Duration {
    if len(samples) == 0 {
        return 0
    }
    sorted := slices.Sorted(slices.Values(samples))
    index := int(float64(len(sorted))*p+0.9999) - 1
    return sorted[min(max(index, 0), len(sorted)-1)]
}

func main() {
    samples := []time.Duration{}
    for range 98 {
        samples = append(samples, 10*time.Millisecond)
    }
    samples = append(samples, 2*time.Second, 3*time.Second)
    var total time.Duration
    for _, s := range samples {
        total += s
    }
    fmt.Println("avg", total/100, "p50", percentile(samples, 0.5), "p99", percentile(samples, 0.99))

    requests := expvar.NewInt("requests_total")
    requests.Add(100)
    admin := http.NewServeMux() // 只綁定在 127.0.0.1:6060
    admin.Handle("/metrics", expvar.Handler())
    admin.HandleFunc("/debug/pprof/", pprof.Index)
    for _, path := range []string{"/metrics", "/debug/pprof/"} {
        w := httptest.NewRecorder()
        admin.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
        body := w.Body.String()
        fmt.Println(w.Code, strings.Contains(body, "requests_total") || strings.Contains(body, "goroutine"))
    }
}`,
    out: 'avg 59.8ms p50 10ms p99 2s\n200 true\n200 true',
    walk: ['平均約 60 毫秒看似正常，但 p99 顯示每百人就有人等 2 秒。', 'percentile 先排序再取位置，並限制索引範圍。', 'admin 使用獨立的 mux，不會意外掛到公開服務上。', '取得 CPU 資料：go tool pprof http://127.0.0.1:6060/debug/pprof/profile?seconds=15。'],
    traps: [['在公開伺服器匿名匯入 net/http/pprof 並使用 DefaultServeMux', '任何人都能下載內部資料並拖慢服務。使用獨立的內部連接埠。'], ['把各主機的 p99 拿來平均', '數學上沒有意義。合併 histogram 的分桶後再計算。']],
    task: ['寫 timed(record func(time.Duration), work func())：執行 work 並回報耗時，即使 work panic 也要記錄。', c`func timed(record func(time.Duration), work func()) {
    started := time.Now()
    defer func() { record(time.Since(started)) }()
    work()
}`, ['time.Now()', 'defer func()', 'time.Since(started)'], 'time.Since 要寫在 defer 的函式內，否則會在一開始就計算。'],
    quiz: ['平均延遲正常但使用者抱怨很慢，應看什麼？', ['磁碟大小', 'p95 或 p99 延遲', '程式碼行數', '平均 CPU'], 1, '高百分位才會反映少數慢請求。'],
    test: { cases: ['1 到 100 的 p50 應為 50、p99 為 99。', '空資料回傳 0；只有一筆時任何百分位都是它。', '未排序的輸入也要正確，且不可改變呼叫端的資料。'], code: c`package main

import (
    "math"
    "slices"
    "testing"
)

func percentile(samples []int, p float64) int {
    if len(samples) == 0 {
        return 0
    }
    sorted := slices.Sorted(slices.Values(samples))
    index := int(math.Ceil(float64(len(sorted))*p)) - 1
    return sorted[min(max(index, 0), len(sorted)-1)]
}

func TestPercentile(t *testing.T) {
    samples := []int{}
    for i := 100; i > 0; i-- {
        samples = append(samples, i)
    }
    for p, want := range map[float64]int{0: 1, 0.5: 50, 0.99: 99, 1: 100} {
        if got := percentile(samples, p); got != want {
            t.Errorf("p%v = %d, want %d", p*100, got, want)
        }
    }
    if samples[0] != 100 {
        t.Errorf("input was sorted in place")
    }
    if percentile(nil, 0.5) != 0 || percentile([]int{7}, 0.01) != 7 {
        t.Errorf("small inputs are wrong")
    }
}`, debug: 'CPU 高看 profile；CPU 低卻很慢，看 goroutine、mutex 與 block，通常在等待鎖或外部服務。在火焰圖中先找最寬的自己的函式，不要從 runtime 開始。修改後在相同負載下重新擷取，才能確認改善。', quiz: ['CPU 使用率很低但請求很慢，最可能是什麼？', ['演算法太複雜', '在等待鎖或外部服務', '編譯器太舊', '日誌太短'], 1, '等待不消耗 CPU，應查看 block、mutex 或 goroutine profile。'] }
  }
};
