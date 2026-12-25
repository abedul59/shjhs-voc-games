import { goCode as c } from '../code.js';

export default {
  goroutines: {
    why: 'goroutine 是由 Go 執行環境管理的輕量執行單位，初始堆疊只有幾 KB，同時開上萬個也沒問題。在函式呼叫前加 go 就會並行執行，但 main 結束時，其他 goroutine 會立刻被中止，所以必須有明確的等待方式，最基本的是 sync.WaitGroup。\n\n啟動前要先回答兩個問題：它何時結束？誰負責等它？答不出來就容易洩漏。另外，多個 goroutine 不可在沒有同步的情況下讀寫同一個變數；各自寫入 slice 的不同索引則是安全的，因為是不同的記憶體位置。',
    code: c`package main

import (
    "fmt"
    "sync"
)

func square(n int) int { return n * n }

func main() {
    inputs := []int{1, 2, 3, 4}
    results := make([]int, len(inputs))
    var wg sync.WaitGroup
    for i, n := range inputs {
        wg.Add(1)
        go func() {
            defer wg.Done()
            results[i] = square(n)
        }()
    }
    wg.Wait()
    fmt.Println(results)
}`,
    out: '[1 4 9 16]',
    walk: ['Add 在啟動之前呼叫；若放進 goroutine 內，Wait 可能在它執行前就先通過。', 'defer wg.Done() 保證任何離開路徑都會計數。', '每個 goroutine 寫入自己的索引，因此不需要鎖，結果順序也固定。', 'Go 1.22 起迴圈變數每輪都是新的，可直接在閉包中使用；1.25 起也可用 wg.Go 簡化。'],
    traps: [['用 time.Sleep 等待 goroutine 完成', '機器忙碌時就不夠久，結果時對時錯。使用 WaitGroup 或 channel。'], ['多個 goroutine 對同一個 slice append', '會遺失資料並造成資料競爭。預先配置並寫入各自索引，或以 channel 收集。']],
    task: ['寫 parallel(tasks []func())，並行執行全部工作並等待完成。', c`func parallel(tasks []func()) {
    var wg sync.WaitGroup
    for _, task := range tasks {
        wg.Add(1)
        go func() {
            defer wg.Done()
            task()
        }()
    }
    wg.Wait()
}`, ['wg.Add(1)', 'defer wg.Done()', 'wg.Wait()'], 'Add 要寫在 go 之前。'],
    quiz: ['main 函式結束時，還在執行的 goroutine 會怎樣？', ['繼續在背景執行', '自動被等待', '立刻隨程式中止', '轉成系統執行緒'], 2, 'main 返回就結束整個程式，不會等待其他 goroutine。'],
    test: { cases: ['所有工作都應恰好執行一次。', '空清單應立即返回，不會卡住。', '以 -race 執行，未同步的共用寫入應被偵測出來。'], code: c`package main

import (
    "sync"
    "sync/atomic"
    "testing"
)

func parallel(tasks []func()) {
    var wg sync.WaitGroup
    for _, task := range tasks {
        wg.Add(1)
        go func() {
            defer wg.Done()
            task()
        }()
    }
    wg.Wait()
}

func TestParallel(t *testing.T) {
    var count atomic.Int32
    tasks := make([]func(), 100)
    for i := range tasks {
        tasks[i] = func() { count.Add(1) }
    }
    parallel(tasks)
    if got := count.Load(); got != 100 {
        t.Errorf("ran %d tasks, want 100", got)
    }
    parallel(nil)
    if got := count.Load(); got != 100 {
        t.Errorf("empty list changed count to %d", got)
    }
}`, debug: '出現 all goroutines are asleep - deadlock! 時，訊息下方會列出每個 goroutine 停在哪一行。WaitGroup 卡住通常是 Add 次數多於 Done；negative counter 則相反。結果不穩定請用 go test -race -count=20。', quiz: ['go test -race 能找出什麼？', ['語法錯誤', '執行過程中實際發生的資料競爭', '所有可能的死結', '效能瓶頸'], 1, '它只檢查有執行到的路徑，因此要搭配足夠的並行測試。'] }
  },
  channels: {
    why: 'channel 用來在 goroutine 之間傳遞資料並同步。無緩衝 channel 的傳送者會等到有人接收，等於一次握手；有緩衝的則在滿了之後才等待。單向型別（<-chan T、chan<- T）能在函式簽名說明誰負責收、誰負責送。\n\n關閉 channel 表示「不會再有新資料」，由傳送方負責，接收方用 range 讀到關閉為止。重複關閉或傳送到已關閉的 channel 都會 panic。select 同時等待多個 channel，搭配 default 則變成不等待的嘗試；nil channel 永遠不會就緒，可用來停用某個分支。',
    code: c`package main

import (
    "fmt"
    "time"
)

func numbers(limit int) <-chan int {
    out := make(chan int)
    go func() {
        defer close(out)
        for i := 1; i <= limit; i++ {
            out <- i
        }
    }()
    return out
}

func main() {
    sum := 0
    for n := range numbers(4) {
        sum += n
    }
    fmt.Println("sum", sum)

    closed := make(chan int, 1)
    closed <- 5
    close(closed)
    first, ok1 := <-closed
    second, ok2 := <-closed
    fmt.Println(first, ok1, second, ok2)

    slow := make(chan string)
    select {
    case message := <-slow:
        fmt.Println(message)
    case <-time.After(20 * time.Millisecond):
        fmt.Println("timeout")
    }
}`,
    out: 'sum 10\n5 true 0 false\ntimeout',
    walk: ['numbers 建立、傳送並關閉 channel，所有權清楚地留在同一個函式。', '關閉後仍可讀出剩餘資料，讀完才得到零值與 false。', 'time.After 會在時間到時送出訊號，讓 select 不會永遠等待。'],
    traps: [['由接收方關閉 channel', '傳送方再送就 panic。接收方要提早結束時，用 context 通知傳送方停止。'], ['提早 break 離開 range，卻沒通知產生者', '產生者永遠卡在傳送，造成洩漏。傳送處要同時 select ctx.Done()。']],
    task: ['寫 trySend(ch chan<- int, value int) bool，立即可送出就回傳 true，否則不等待並回傳 false。', c`func trySend(ch chan<- int, value int) bool {
    select {
    case ch <- value:
        return true
    default:
        return false
    }
}`, ['select {', 'case ch <- value:', 'default:'], 'select 加上 default 就不會等待。'],
    quiz: ['應由誰關閉 channel？', ['接收方', '任何一方都可以', '負責傳送的一方', '垃圾回收器'], 2, '只有傳送方知道不會再有資料，也能避免傳到已關閉的 channel。'],
    test: { cases: ['產生器應依序送出全部資料後關閉。', '緩衝剛好滿時，trySend 應立即回傳 false。', '數量為 0 時應直接關閉，range 不可卡住。'], code: c`package main

import (
    "slices"
    "testing"
)

func numbers(limit int) <-chan int {
    out := make(chan int)
    go func() {
        defer close(out)
        for i := range limit {
            out <- i + 1
        }
    }()
    return out
}

func trySend(ch chan<- int, value int) bool {
    select {
    case ch <- value:
        return true
    default:
        return false
    }
}

func TestChannels(t *testing.T) {
    got := []int{}
    for n := range numbers(3) {
        got = append(got, n)
    }
    if !slices.Equal(got, []int{1, 2, 3}) {
        t.Errorf("got %v", got)
    }
    if _, ok := <-numbers(0); ok {
        t.Errorf("empty generator sent a value")
    }
    ch := make(chan int, 1)
    if !trySend(ch, 1) || trySend(ch, 2) {
        t.Errorf("trySend ignored the capacity")
    }
}`, debug: '卡住時按 Ctrl+\\（SIGQUIT）會印出所有 goroutine 的堆疊，chan send 或 chan receive 就是等待位置。再檢查：另一端是否存在、是否忘了 close、是否有人提早離開。', quiz: ['從已關閉且讀完的 channel 接收，會得到什麼？', ['panic', '零值與 false', '永遠等待', '編譯錯誤'], 1, '接收永遠安全；傳送到已關閉的 channel 才會 panic。'] }
  },
  context: {
    why: 'context.Context 把取消訊號、期限與請求範圍的值沿著呼叫鏈傳下去。使用者關閉網頁或逾時後，資料庫查詢與外部呼叫就能一起停止，不再浪費資源。慣例是當作第一個參數並命名為 ctx，不要存進 struct。\n\nWithTimeout 與 WithCancel 會回傳 cancel 函式，務必 defer cancel()，否則計時器與子 context 會留到期限才釋放。取消是合作式的：函式要自己檢查 ctx.Done()，或把 ctx 傳給支援的 API。WithValue 只放追蹤編號這類跨層資料，不要用來傳一般參數。',
    code: c`package main

import (
    "context"
    "errors"
    "fmt"
    "time"
)

func work(ctx context.Context, need time.Duration) error {
    timer := time.NewTimer(need)
    defer timer.Stop()
    select {
    case <-timer.C:
        return nil
    case <-ctx.Done():
        return fmt.Errorf("work stopped: %w", ctx.Err())
    }
}

func main() {
    ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
    defer cancel()
    fmt.Println(work(ctx, time.Millisecond))

    err := work(ctx, time.Minute)
    fmt.Println(err)
    fmt.Println(errors.Is(err, context.DeadlineExceeded))

    manual, stop := context.WithCancel(context.Background())
    stop()
    fmt.Println(work(manual, time.Minute))
}`,
    out: '<nil>\nwork stopped: context deadline exceeded\ntrue\nwork stopped: context canceled',
    walk: ['work 同時等待「完成」與「取消」，先發生者決定結果。', '用 %w 包裝 ctx.Err()，呼叫端才能分辨逾時或主動取消。', '期限屬於 context，兩次呼叫共用同一段 50 毫秒。', 'defer cancel() 即使提早完成也要呼叫，重複呼叫是安全的。'],
    traps: [['收到 ctx 卻在內部改用 context.Background()', '取消鏈在此中斷，上層逾時後工作仍繼續。一路傳遞同一個 ctx。'], ['長時間的純計算迴圈不檢查 ctx', '取消後仍會跑完。每隔一定次數檢查 ctx.Err()。']],
    task: ['寫 sumUntil(ctx context.Context, values []int) (int, error)，每個元素前檢查 ctx.Err()，取消時回傳 0 與該錯誤。', c`func sumUntil(ctx context.Context, values []int) (int, error) {
    sum := 0
    for _, v := range values {
        if err := ctx.Err(); err != nil {
            return 0, err
        }
        sum += v
    }
    return sum, nil
}`, ['ctx.Err()', 'return 0, err', 'return sum, nil'], 'ctx.Err() 在取消前為 nil，不會等待。'],
    quiz: ['為什麼 WithTimeout 之後一定要呼叫 cancel？', ['否則不會逾時', '提早完成時可立即釋放計時器等資源', '編譯器規定要印出結果', '讓程式變快'], 1, '沒呼叫的話，相關資源會保留到期限到達為止。'],
    test: { cases: ['沒有取消時應完整計算。', '空資料即使 context 已取消，也依約定回傳 0 與 nil。', '已取消與已逾時的 context，應得到各自對應的錯誤。'], code: c`package main

import (
    "context"
    "errors"
    "testing"
    "time"
)

func sumUntil(ctx context.Context, values []int) (int, error) {
    sum := 0
    for _, v := range values {
        if err := ctx.Err(); err != nil {
            return 0, err
        }
        sum += v
    }
    return sum, nil
}

func TestSumUntil(t *testing.T) {
    if got, err := sumUntil(t.Context(), []int{1, 2, 3}); got != 6 || err != nil {
        t.Errorf("got %d, %v", got, err)
    }
    canceled, cancel := context.WithCancel(t.Context())
    cancel()
    if _, err := sumUntil(canceled, nil); err != nil {
        t.Errorf("empty input: %v", err)
    }
    if _, err := sumUntil(canceled, []int{1}); !errors.Is(err, context.Canceled) {
        t.Errorf("err = %v, want canceled", err)
    }
    expired, stop := context.WithDeadline(t.Context(), time.Now().Add(-time.Second))
    defer stop()
    if _, err := sumUntil(expired, []int{1}); !errors.Is(err, context.DeadlineExceeded) {
        t.Errorf("err = %v, want deadline exceeded", err)
    }
}`, debug: '請求比期限更久才停時，沿著呼叫鏈找是哪一層沒有傳 ctx，或呼叫了不支援 context 的 API。意外出現 canceled 則用 context.WithCancelCause 記錄原因，再以 context.Cause(ctx) 查看是誰取消的。', quiz: ['測試逾時時，為什麼使用已經過去的期限？', ['避免真的等待，結果也穩定', 'WithTimeout 不能用於測試', '只有過去時間才會取消', '讓測試一定失敗'], 0, '不依賴實際經過時間，測試就又快又不受機器負載影響。'] }
  },
  'sync-primitives': {
    why: '多個 goroutine 共用狀態時，Mutex 保證同一時間只有一個能進入臨界區。判斷方法很簡單：保護一小塊狀態用 Mutex；傳遞資料所有權或協調流程用 channel。讀取遠多於寫入，且臨界區較長時，才考慮 RWMutex。\n\n單一計數器可用 sync/atomic，但它只保證單次操作，無法維持多個欄位之間的關係。sync.Once 則確保初始化只做一次。鎖的範圍要小：不要持有鎖去呼叫網路或外部函式，否則容易拖慢全體甚至死結。',
    code: c`package main

import (
    "fmt"
    "sync"
    "sync/atomic"
)

type Inventory struct {
    mu    sync.Mutex
    stock map[string]int
}

func (i *Inventory) Take(name string) bool {
    i.mu.Lock()
    defer i.mu.Unlock()
    if i.stock[name] == 0 {
        return false
    }
    i.stock[name]--
    return true
}

func main() {
    inventory := &Inventory{stock: map[string]int{"pen": 100}}
    var sold, rejected atomic.Int64
    load := sync.OnceValue(func() string { fmt.Println("load once"); return "ready" })
    var wg sync.WaitGroup
    for range 150 {
        wg.Add(1)
        go func() {
            defer wg.Done()
            _ = load()
            if inventory.Take("pen") {
                sold.Add(1)
            } else {
                rejected.Add(1)
            }
        }()
    }
    wg.Wait()
    fmt.Println(sold.Load(), rejected.Load(), inventory.stock["pen"])
}`,
    out: 'load once\n100 50 0',
    walk: ['檢查與扣除放在同一個臨界區，才不會兩人同時看到剩 1 個而都買到。', 'defer Unlock 讓提早 return 也會解鎖。', 'OnceValue 讓 150 個 goroutine 只載入一次並共用結果。', 'wg.Wait 之後已沒有並行存取，直接讀取 stock 是安全的。'],
    traps: [['先呼叫 Has() 再呼叫 Remove()，兩者各自上鎖', '兩次之間可能被其他人改變。提供一個合併的原子操作。'], ['在持有鎖時呼叫同物件另一個會上鎖的方法', 'Go 的 Mutex 不可重入，會死結。內部改用不上鎖的私有函式。']],
    task: ['寫並行安全的 SafeCounter：內含 mu 與 counts map[string]int，提供 Inc(key string) 與 Get(key string) int；零值也要能用。', c`type SafeCounter struct {
    mu     sync.Mutex
    counts map[string]int
}

func (s *SafeCounter) Inc(key string) {
    s.mu.Lock()
    defer s.mu.Unlock()
    if s.counts == nil {
        s.counts = make(map[string]int)
    }
    s.counts[key]++
}

func (s *SafeCounter) Get(key string) int {
    s.mu.Lock()
    defer s.mu.Unlock()
    return s.counts[key]
}`, ['s.mu.Lock()', 'defer s.mu.Unlock()', 's.counts == nil', 's.counts[key]++'], '讀取也要上鎖；map 為 nil 時先建立。'],
    quiz: ['讀取 map 時可以不上鎖嗎（同時有人寫入）？', ['可以，讀取不改變資料', '只有整數可以', '不行，讀寫同時發生就是資料競爭', '只要很快就可以'], 2, '並行讀寫 map 會直接讓程式中止。'],
    test: { cases: ['100 個 goroutine 同時累加，總數應為 100。', '零值的 SafeCounter 應能直接讀取與寫入。', '庫存不足時，成功次數絕不可超過庫存。'], code: c`package main

import (
    "sync"
    "testing"
)

type Stock struct {
    mu   sync.Mutex
    left int
}

func (s *Stock) Take() bool {
    s.mu.Lock()
    defer s.mu.Unlock()
    if s.left == 0 {
        return false
    }
    s.left--
    return true
}

func TestStock(t *testing.T) {
    var zero Stock
    if zero.Take() {
        t.Errorf("empty stock sold an item")
    }
    stock := &Stock{left: 10}
    results := make([]bool, 100)
    var wg sync.WaitGroup
    for i := range results {
        wg.Add(1)
        go func() {
            defer wg.Done()
            results[i] = stock.Take()
        }()
    }
    wg.Wait()
    sold := 0
    for _, ok := range results {
        if ok {
            sold++
        }
    }
    if sold != 10 || stock.left != 0 {
        t.Errorf("sold %d, left %d", sold, stock.left)
    }
}`, debug: '死結時看堆疊中停在 sync.Mutex.Lock 的 goroutine，再找目前誰持有該鎖。常見原因是提早 return 忘了 Unlock、兩把鎖順序相反，或重入。競爭問題用 -race 會直接列出兩個衝突位置。', quiz: ['兩個欄位必須同時更新才一致，應使用什麼？', ['兩個 atomic', '一把 Mutex 保護兩個欄位', '什麼都不用', 'time.Sleep'], 1, 'atomic 只保證單一變數，中間狀態仍會被看見。'] }
  },
  'scheduler-gomaxprocs': {
    why: 'Go 排程器把大量 goroutine（G）分配到少量作業系統執行緒（M）上，中間透過邏輯處理器（P）。P 的數量由 GOMAXPROCS 決定，也就是同一時刻最多能有幾個 goroutine 真正同時執行 Go 程式碼，預設為可用的 CPU 數；Go 1.25 起也會參考容器的 CPU 限制。\n\n等待網路或 channel 的 goroutine 不佔用 P，因此 I/O 型工作可以開很多；計算型工作開得比 P 多並不會更快，只增加切換成本。1.14 起排程器能搶佔長迴圈，但執行順序從來沒有保證，不可依賴。',
    code: c`package main

import (
    "fmt"
    "runtime"
    "sync"
)

func countPrimes(from, to int) int {
    count := 0
    for n := max(from, 2); n < to; n++ {
        prime := true
        for d := 2; d*d <= n; d++ {
            if n%d == 0 {
                prime = false
                break
            }
        }
        if prime {
            count++
        }
    }
    return count
}

func main() {
    const limit = 100_000
    workers := runtime.GOMAXPROCS(0)
    chunk := (limit + workers - 1) / workers
    counts := make([]int, workers)
    var wg sync.WaitGroup
    for w := range workers {
        wg.Add(1)
        go func() {
            defer wg.Done()
            counts[w] = countPrimes(w*chunk, min((w+1)*chunk, limit))
        }()
    }
    wg.Wait()
    total := 0
    for _, n := range counts {
        total += n
    }
    fmt.Println(total, workers >= 1)
}`,
    out: '9592 true',
    walk: ['GOMAXPROCS(0) 只查詢不修改；計算型工作以此作為 worker 數量。', 'chunk 用無條件進位，最後一段以 min 限制在範圍內，不會漏算。', '每個 worker 累加到區域變數，最後才寫入自己的位置，避免頻繁共用記憶體。', '這種平均切法讓後段較重；工作量不均時，改用較小的區塊與 channel 分派。'],
    traps: [['看到程式慢就把 GOMAXPROCS 調大', '超過實際 CPU 只會增加切換。先用 profiler 判斷是計算、等待還是鎖競爭。'], ['依賴 runtime.Gosched() 控制先後', '它只是建議讓出，不保證順序。需要順序就用 channel 或 WaitGroup。']],
    task: ['寫 workerCount(jobs int) int：取 GOMAXPROCS 與 jobs 的較小值，且至少為 1。', c`func workerCount(jobs int) int {
    return max(1, min(jobs, runtime.GOMAXPROCS(0)))
}`, ['runtime.GOMAXPROCS(0)', 'min(jobs', 'max(1'], '工作只有 2 件時不必開 8 個 worker。'],
    quiz: ['1000 個 goroutine 都在等待網路回應，會佔用多少個 P？', ['1000 個', '幾乎不佔用', '固定一半', '等於執行緒數'], 1, '等待中的 goroutine 會被移出 P，讓其他工作執行。'],
    test: { cases: ['切成任意份數，總結果都應與單一 worker 相同。', '工作數為 0 或比 worker 少時不可出錯。', '重複執行多次，結果不應受排程順序影響。'], code: c`package main

import (
    "sync"
    "testing"
)

func parallelSum(limit, workers int) int {
    chunk := (limit + workers - 1) / workers
    parts := make([]int, workers)
    var wg sync.WaitGroup
    for w := range workers {
        wg.Add(1)
        go func() {
            defer wg.Done()
            for n := w * chunk; n < min((w+1)*chunk, limit); n++ {
                parts[w] += n
            }
        }()
    }
    wg.Wait()
    total := 0
    for _, p := range parts {
        total += p
    }
    return total
}

func TestParallelSum(t *testing.T) {
    for _, limit := range []int{0, 1, 7, 1000} {
        want := limit * (limit - 1) / 2
        for workers := 1; workers <= 12; workers++ {
            if got := parallelSum(limit, workers); got != want {
                t.Errorf("limit %d workers %d: got %d, want %d", limit, workers, got, want)
            }
        }
    }
}`, debug: '用 GODEBUG=schedtrace=1000 可每秒印出排程狀態；更詳細的時間軸用 go test -trace trace.out 再執行 go tool trace trace.out，能看出 goroutine 是在執行、等待鎖還是等待排程。', quiz: ['為什麼要測試 worker 比工作還多的情況？', ['一定更快', '分段計算容易在此越界或重複', 'Go 不允許', '避免使用 CPU'], 1, '區段起點可能超過上限，是分割工作最常見的錯誤位置。'] }
  },
  'pipeline-fanin': {
    why: 'pipeline 把工作拆成多個階段，每個階段從輸入 channel 讀取、處理後送到輸出 channel。fan-out 是讓多個 worker 同時讀取同一個 channel，分擔較慢的階段；fan-in 則把多個來源合併成一個輸出。\n\n設計時有兩條規則。第一，每個階段關閉自己的輸出；多個 worker 共用輸出時，要等全部結束後才由一處關閉。第二，每次傳送都要能被取消，否則下游提早離開時，上游會永遠卡住。結果順序預設不固定，需要順序時附上索引再排列。',
    code: c`package main

import (
    "context"
    "fmt"
    "sync"
)

func generate(ctx context.Context, values ...int) <-chan int {
    out := make(chan int)
    go func() {
        defer close(out)
        for _, v := range values {
            select {
            case out <- v:
            case <-ctx.Done():
                return
            }
        }
    }()
    return out
}

func square(ctx context.Context, in <-chan int, workers int) <-chan int {
    out := make(chan int)
    var wg sync.WaitGroup
    for range workers {
        wg.Add(1)
        go func() {
            defer wg.Done()
            for v := range in {
                select {
                case out <- v * v:
                case <-ctx.Done():
                    return
                }
            }
        }()
    }
    go func() { wg.Wait(); close(out) }()
    return out
}

func main() {
    ctx, cancel := context.WithCancel(context.Background())
    defer cancel()
    sum := 0
    for v := range square(ctx, generate(ctx, 1, 2, 3, 4, 5), 3) {
        sum += v
    }
    fmt.Println(sum)
}`,
    out: '55',
    walk: ['generate 是來源階段，送完或被取消都會關閉輸出。', '三個 worker 讀同一個 in，每筆只會被其中一個取得。', '另一個 goroutine 等全部 worker 結束後才關閉 out，避免有人傳送到已關閉的 channel。', '每個傳送都搭配 ctx.Done()，main 提早離開並 cancel 時不會洩漏。'],
    traps: [['每個 worker 結束時都 close(out)', '第二次關閉就 panic。只由等待全部結束的 goroutine 關閉。'], ['在同一個 goroutine 中先送完所有工作，再開始讀結果', '無緩衝時雙方互等而死結。傳送與接收要在不同 goroutine。']],
    task: ['寫 merge(inputs ...<-chan int) <-chan int，合併多個 channel，全部讀完後關閉輸出（可不處理取消）。', c`func merge(inputs ...<-chan int) <-chan int {
    out := make(chan int)
    var wg sync.WaitGroup
    for _, in := range inputs {
        wg.Add(1)
        go func() {
            defer wg.Done()
            for v := range in {
                out <- v
            }
        }()
    }
    go func() { wg.Wait(); close(out) }()
    return out
}`, ['for v := range in', 'defer wg.Done()', 'wg.Wait(); close(out)'], '每個輸入一個 goroutine，另外一個負責等待並關閉。'],
    quiz: ['多個 worker 共用輸出 channel 時，應如何關閉？', ['每個 worker 都關閉', '由接收方關閉', '等所有 worker 結束後，由單一處關閉', '不需要關閉也能結束 range'], 2, '這樣才能確定不會再有傳送。'],
    test: { cases: ['合併多個來源後，所有元素都應出現一次。', '沒有來源或來源為空時，輸出應立即關閉。', '只讀一個值就取消，所有階段的 goroutine 都應結束。'], code: c`package main

import (
    "context"
    "sync"
    "testing"
)

func stage(ctx context.Context, wg *sync.WaitGroup, count int) <-chan int {
    out := make(chan int)
    wg.Add(1)
    go func() {
        defer wg.Done()
        defer close(out)
        for i := range count {
            select {
            case out <- i:
            case <-ctx.Done():
                return
            }
        }
    }()
    return out
}

func TestPipeline(t *testing.T) {
    var wg sync.WaitGroup
    seen := map[int]int{}
    for v := range stage(t.Context(), &wg, 50) {
        seen[v]++
    }
    if len(seen) != 50 {
        t.Errorf("received %d values", len(seen))
    }
    if _, ok := <-stage(t.Context(), &wg, 0); ok {
        t.Errorf("empty stage sent a value")
    }
    ctx, cancel := context.WithCancel(t.Context())
    if v := <-stage(ctx, &wg, 1000); v != 0 {
        t.Errorf("first value = %d", v)
    }
    cancel()
    wg.Wait()
}`, debug: '測試卡在最後的 wg.Wait() 就代表有 goroutine 洩漏；用 go test -timeout 5s，逾時會印出全部堆疊，chan send 的位置就是缺少取消處理的地方。', quiz: ['測試最後呼叫 wg.Wait() 是為了驗證什麼？', ['資料已排序', '取消後 goroutine 真的有結束', '執行夠快', 'channel 有緩衝'], 1, '若有階段沒有回應取消，測試會逾時失敗。'] }
  },
  'errgroup-cancellation': {
    why: '並行呼叫三個服務時，常見需求是：全部成功才繼續，任一失敗就取消其餘並回報第一個錯誤。自己用 WaitGroup、Mutex 與 cancel 組合容易出錯，golang.org/x/sync/errgroup 已包裝好這個模式。\n\nerrgroup.WithContext 回傳的 ctx 會在第一個錯誤或 Wait 返回時取消，因此工作要使用這個 ctx，不能用外層的。SetLimit 可限制同時執行的數量。Wait 只回傳第一個錯誤；需要全部錯誤時，改為各自收集再用 errors.Join 合併。這種「開始的工作一定在同一處結束」的原則稱為結構化並行。',
    code: c`package main

import (
    "context"
    "errors"
    "fmt"
    "time"

    "golang.org/x/sync/errgroup"
)

func fetch(ctx context.Context, name string) (string, error) {
    if name == "bad" {
        return "", errors.New("bad source")
    }
    select {
    case <-time.After(time.Millisecond):
        return name + "-data", nil
    case <-ctx.Done():
        return "", ctx.Err()
    }
}

func loadAll(ctx context.Context, names []string) ([]string, error) {
    group, ctx := errgroup.WithContext(ctx)
    group.SetLimit(2)
    results := make([]string, len(names))
    for i, name := range names {
        group.Go(func() error {
            data, err := fetch(ctx, name)
            if err != nil {
                return fmt.Errorf("fetch %s: %w", name, err)
            }
            results[i] = data
            return nil
        })
    }
    if err := group.Wait(); err != nil {
        return nil, err
    }
    return results, nil
}

func main() {
    fmt.Println(loadAll(context.Background(), []string{"a", "b", "c"}))
    fmt.Println(loadAll(context.Background(), []string{"bad"}))
}`,
    out: '[a-data b-data c-data] <nil>\n[] fetch bad: bad source',
    walk: ['先執行 go get golang.org/x/sync 加入依賴。', '內層的 ctx 遮蔽外層，確保 fetch 使用可被群組取消的版本。', '結果依索引寫入，因此順序與輸入相同，也不需要鎖。', '失敗時回傳 nil，不提供只完成一半的結果。'],
    traps: [['Wait 之後繼續使用群組的 ctx', '它已經被取消。後續步驟應使用原本的外層 ctx。'], ['工作函式忽略 ctx', '其中一個失敗後，Wait 仍要等其他工作慢慢跑完。所有阻塞動作都要接受 ctx。']],
    task: ['寫 runAll(ctx context.Context, tasks ...func(context.Context) error) error，用 errgroup 並行執行並回傳第一個錯誤。', c`func runAll(ctx context.Context, tasks ...func(context.Context) error) error {
    group, ctx := errgroup.WithContext(ctx)
    for _, task := range tasks {
        group.Go(func() error { return task(ctx) })
    }
    return group.Wait()
}`, ['errgroup.WithContext(ctx)', 'group.Go(func() error', 'return group.Wait()'], '把群組的 ctx 傳給每個工作。'],
    quiz: ['errgroup 其中一個工作失敗後會發生什麼？', ['其他 goroutine 被強制終止', '群組的 ctx 被取消，由其他工作自行停止', '程式 panic', '自動重試'], 1, 'Go 無法強制終止 goroutine，只能以 ctx 通知。'],
    test: { cases: ['全部成功時結果順序應與輸入一致。', '空清單應成功並立即返回。', '一個失敗時，正在等待的其他工作應收到取消，並回傳最初的錯誤。'], code: c`package main

import (
    "context"
    "errors"
    "testing"

    "golang.org/x/sync/errgroup"
)

func runAll(ctx context.Context, tasks ...func(context.Context) error) error {
    group, ctx := errgroup.WithContext(ctx)
    for _, task := range tasks {
        group.Go(func() error { return task(ctx) })
    }
    return group.Wait()
}

func TestRunAll(t *testing.T) {
    ok := func(context.Context) error { return nil }
    if err := runAll(t.Context(), ok, ok); err != nil {
        t.Errorf("all succeeded but err = %v", err)
    }
    if err := runAll(t.Context()); err != nil {
        t.Errorf("no tasks: %v", err)
    }
    boom := errors.New("boom")
    canceled := false
    wait := func(ctx context.Context) error {
        <-ctx.Done()
        canceled = true
        return ctx.Err()
    }
    fail := func(context.Context) error { return boom }
    if err := runAll(t.Context(), wait, fail); !errors.Is(err, boom) || !canceled {
        t.Errorf("err = %v, canceled = %v", err, canceled)
    }
}`, debug: '只看到 context canceled 而不知原因時，通常是記錄了被連帶取消的工作，而不是 Wait 的回傳值；第一個錯誤才是根因。失敗後很久才返回，就逐一確認每個工作是否真的使用群組的 ctx。', quiz: ['為什麼測試中的 wait 不會永遠卡住？', ['errgroup 有預設逾時', 'fail 回傳錯誤後群組 ctx 被取消', 'Go 會強制結束它', 'wait 會自動回傳'], 1, '它等待的正是群組 ctx 的取消訊號。'] }
  },
  'rate-backpressure': {
    why: '服務的處理能力有限，流量超過時若照單全收，佇列會越積越長，每個請求都變慢，最後記憶體耗盡全部失敗。背壓就是把「我滿了」的訊息往上游傳，讓系統穩定退化。\n\n三種常用手段：有界佇列限制等待數量，滿了立即拒絕；信號量（容量為 N 的 channel）限制同時執行數；限流器（如權杖桶）限制單位時間的次數，允許短暫突發。HTTP 服務拒絕時回傳 429 或 503，並附上 Retry-After。客戶端重試則要用指數退避加上隨機抖動，避免大家同時再來。',
    code: c`package main

import (
    "fmt"
    "sync"
    "time"
)

type TokenBucket struct {
    mu       sync.Mutex
    tokens   float64
    capacity float64
    perSec   float64
    last     time.Time
}

func NewTokenBucket(capacity, perSec float64, now time.Time) *TokenBucket {
    return &TokenBucket{tokens: capacity, capacity: capacity, perSec: perSec, last: now}
}

func (b *TokenBucket) Allow(now time.Time) bool {
    b.mu.Lock()
    defer b.mu.Unlock()
    b.tokens = min(b.capacity, b.tokens+now.Sub(b.last).Seconds()*b.perSec)
    b.last = now
    if b.tokens < 1 {
        return false
    }
    b.tokens--
    return true
}

func main() {
    now := time.Unix(0, 0)
    bucket := NewTokenBucket(2, 1, now)
    fmt.Println(bucket.Allow(now), bucket.Allow(now), bucket.Allow(now))
    now = now.Add(time.Second)
    fmt.Println(bucket.Allow(now), bucket.Allow(now))

    queue := make(chan int, 2)
    accepted, busy := 0, 0
    for job := range 5 {
        select {
        case queue <- job:
            accepted++
        default:
            busy++
        }
    }
    fmt.Println("accepted", accepted, "busy", busy)
}`,
    out: 'true true false\ntrue false\naccepted 2 busy 3',
    walk: ['容量 2 允許瞬間兩次突發，之後每秒補充一個權杖。', '時間由參數傳入，示範與測試都不必真的等待。', '佇列滿了走 default，正式服務在此回傳 429。', '實務上可直接使用 golang.org/x/time/rate，並依使用者或 API 金鑰分別限流。'],
    traps: [['把佇列容量設成幾百萬來「避免」拒絕', '只是延後失敗，且等待時間長到使用者早已離開。容量應等於可接受的等待時間乘以處理速度。'], ['失敗後立刻無限重試', '讓已經過載的服務更糟。限制次數並加上指數退避與抖動。']],
    task: ['寫 backoff(attempt int, base, limit time.Duration) time.Duration：回傳 base 乘以 2 的 attempt 次方，最多為 limit，且不可溢位。', c`func backoff(attempt int, base, limit time.Duration) time.Duration {
    delay := base
    for range attempt {
        if delay >= limit/2 {
            return limit
        }
        delay *= 2
    }
    return min(delay, limit)
}`, ['delay >= limit/2', 'delay *= 2', 'min(delay, limit)'], '每次加倍前先檢查，就不會溢位。'],
    quiz: ['服務過載時，最能保持穩定的做法是什麼？', ['無上限地排隊', '限制佇列並快速拒絕多餘請求', '關閉日誌', '讓每個請求等更久'], 1, '快速拒絕讓已接受的請求仍能在合理時間完成。'],
    test: { cases: ['容量內的請求應通過，超過則拒絕。', '長時間閒置後，權杖最多補到容量，不可累積成大量突發。', '極大的重試次數應得到上限值，不可溢位成負數。'], code: c`package main

import (
    "testing"
    "time"
)

func backoff(attempt int, base, limit time.Duration) time.Duration {
    delay := base
    for range attempt {
        if delay >= limit/2 {
            return limit
        }
        delay *= 2
    }
    return min(delay, limit)
}

func refill(tokens, capacity, perSec float64, idle time.Duration) float64 {
    return min(capacity, tokens+idle.Seconds()*perSec)
}

func TestLimits(t *testing.T) {
    tests := []struct {
        attempt int
        want    time.Duration
    }{{0, time.Second}, {1, 2 * time.Second}, {3, 8 * time.Second}, {4, 10 * time.Second}, {1_000_000, 10 * time.Second}}
    for _, tt := range tests {
        if got := backoff(tt.attempt, time.Second, 10*time.Second); got != tt.want {
            t.Errorf("backoff(%d) = %v, want %v", tt.attempt, got, tt.want)
        }
    }
    if got := refill(0, 5, 1, 2*time.Second); got != 2 {
        t.Errorf("refill = %v, want 2", got)
    }
    if got := refill(0, 5, 1, time.Hour); got != 5 {
        t.Errorf("idle refill = %v, want capacity 5", got)
    }
}`, debug: '先畫出三個數字隨時間的變化：到達速率、處理速率、佇列長度。佇列持續上升代表處理能力不足，加大容量沒有用。拒絕率異常時，檢查限流器是否被所有使用者共用，或多台伺服器各自計算。', quiz: ['重試延遲加上隨機抖動的目的是什麼？', ['讓程式難以預測', '避免大量客戶端同時重試', '縮短總時間', '取代次數上限'], 1, '分散重試時間可避免另一波同步的流量高峰。'] }
  }
};
