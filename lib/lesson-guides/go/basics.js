import { goCode as c } from '../code.js';

export default {
  'hello-go': {
    why: 'Go 程式由 package 組成。名稱為 main 的 package 加上 main 函式，就是可執行程式；其他名稱則是供人引用的函式庫。go run 會編譯到暫存位置並立即執行，適合練習；go build 產生單一執行檔，複製到同系統的電腦就能用，不需另外安裝執行環境。\n\nGo 刻意減少選擇：gofmt 統一格式，未使用的變數與 import 直接是編譯錯誤。這些規定起初會覺得嚴格，但能讓所有人的程式碼看起來一致。每個專案以 go mod init 建立 go.mod，記錄模組名稱與依賴版本。',
    code: c`package main

import (
    "fmt"
    "strings"
)

func greeting(name string) string {
    name = strings.TrimSpace(name)
    if name == "" {
        name = "world"
    }
    return "Hello, " + name + "!"
}

func main() {
    fmt.Println(greeting("Go"))
    fmt.Println(greeting("  "))
    fmt.Printf("%q has %d bytes\n", "Go", len("Go"))
}`,
    out: 'Hello, Go!\nHello, world!\n"Go" has 2 bytes',
    walk: ['import 用括號列出多個 package；沒用到的必須刪除，否則無法編譯。', 'greeting 回傳字串而不直接印出，因此可以單獨測試。', '%q 會加上引號，空白或看不見的字元一目了然，很適合除錯。'],
    traps: [['左大括號放到下一行', 'Go 會在行尾自動補分號，func main() 換行後的 { 就成了語法錯誤。大括號必須在同一行。'], ['目錄內有多個檔案，卻只執行 go run main.go', '其他檔案不會被編譯，出現 undefined。請改用 go run .。']],
    task: ['寫 banner(title string) string，回傳 "== 標題 =="，標題前後空白要先去除。', c`func banner(title string) string {
    return "== " + strings.TrimSpace(title) + " =="
}`, ['strings.TrimSpace(title)', 'return "== "'], 'strings.TrimSpace 會移除前後的空白與換行。'],
    quiz: ['要產生可交給別人執行的檔案，應使用哪個指令？', ['go fmt', 'go build', 'go mod init', 'go vet'], 1, 'go build 會輸出執行檔；go run 只在暫存位置編譯後執行。'],
    test: { cases: ['一般名稱應得到完整問候語。', '名稱前後有空白時應先去除。', '空字串與全空白應改用預設值，不可印出 "Hello, !"。'], code: c`package main

import (
    "strings"
    "testing"
)

func greeting(name string) string {
    name = strings.TrimSpace(name)
    if name == "" {
        name = "world"
    }
    return "Hello, " + name + "!"
}

func TestGreeting(t *testing.T) {
    tests := []struct{ name, input, want string }{
        {"normal", "Go", "Hello, Go!"},
        {"trim", " Amy ", "Hello, Amy!"},
        {"empty", "", "Hello, world!"},
        {"spaces", "   ", "Hello, world!"},
    }
    for _, tt := range tests {
        t.Run(tt.name, func(t *testing.T) {
            if got := greeting(tt.input); got != tt.want {
                t.Errorf("greeting(%q) = %q, want %q", tt.input, got, tt.want)
            }
        })
    }
}`, debug: '測試檔名必須以 _test.go 結尾，函式以 Test 開頭，否則 go test 會顯示 no test files。以 go test -v 查看每個子測試，再用 go test -run TestGreeting/empty 只跑失敗的那一個。', quiz: ['go test 顯示 no test files，最可能的原因是什麼？', ['沒有安裝測試框架', '沒有 main 函式', '檔名不是 _test.go 結尾', 'Go 版本太新'], 2, 'Go 靠檔名規則找測試，測試功能本身已內建。'] }
  },
  'variables-types': {
    why: 'Go 是靜態型別語言，但 := 能由右側推斷型別，所以寫起來仍然簡潔。:= 只能用在函式內；需要指定型別、延後指派或宣告在套件層級時用 var。未給初始值的變數會是零值：數字 0、字串 ""、布林 false、指標與 slice 為 nil，因此不會有「未初始化」的隨機內容。\n\n不同型別不會自動轉換，int 與 float64 相乘必須明確寫 float64(x)。這能避免悄悄失去精度。常數則較有彈性：未指定型別的常數會依使用位置決定型別。',
    code: c`package main

import "fmt"

const passScore = 60

type Celsius float64

func main() {
    var count int
    name, score := "Amy", 88
    average := float64(score+75) / 2
    fmt.Println(count, name, score >= passScore)
    fmt.Printf("%.1f %T\n", average, average)

    var temp Celsius = 36.5
    fmt.Printf("%.1f %T\n", temp, temp)

    var small uint8 = 250
    small += 10
    fmt.Println(small, int(3.9*10)/10)
}`,
    out: '0 Amy true\n81.5 float64\n36.5 main.Celsius\n4 3',
    walk: ['count 沒有初始值，因此是 0。', '兩個 int 相除會捨去小數，所以先轉成 float64 再除。', 'Celsius 是新型別，不能直接和 float64 相加，可避免單位混用。', 'uint8 最大 255，250+10 繞回成 4；Go 不會警告執行期溢位。'],
    traps: [['在 if 內寫 err := work()，以為會更新外層的 err', '這會建立新變數並遮蔽外層。要更新外層請用 =。'], ['用 float64 儲存金額', '0.1 無法精確表示，累加會有誤差。改用整數的「分」。']],
    task: ['寫 percent(part, total int) float64，回傳百分比；total 為 0 時回傳 0。', c`func percent(part, total int) float64 {
    if total == 0 {
        return 0
    }
    return float64(part) / float64(total) * 100
}`, ['total == 0', 'float64(part) / float64(total)'], '先處理 0，再把兩邊都轉成 float64。'],
    quiz: ['fmt.Println(7 / 2) 會印出什麼？', ['3.5', '4', '編譯錯誤', '3'], 3, '兩個整數相除得到整數，小數直接捨去。'],
    test: { cases: ['1/4 應得到 25。', '部分等於全部應為 100，部分為 0 應為 0。', 'total 為 0 不可得到 NaN 或 Inf。'], code: c`package main

import (
    "math"
    "testing"
)

func percent(part, total int) float64 {
    if total == 0 {
        return 0
    }
    return float64(part) / float64(total) * 100
}

func TestPercent(t *testing.T) {
    tests := []struct {
        part, total int
        want        float64
    }{{1, 4, 25}, {3, 3, 100}, {0, 5, 0}, {5, 0, 0}, {1, 3, 33.3333}}
    for _, tt := range tests {
        got := percent(tt.part, tt.total)
        if math.Abs(got-tt.want) > 0.001 {
            t.Errorf("percent(%d, %d) = %v, want %v", tt.part, tt.total, got, tt.want)
        }
    }
}`, debug: '數值不對時用 %T 印出型別、%v 印出值，先確認有沒有在轉換前就做了整數除法。變數「沒有更新」則檢查內層是否誤用 :=；編輯器的 shadow 檢查能標出遮蔽。', quiz: ['為什麼浮點結果用差距比較，而不是 ==？', ['== 不能用於 float64', '浮點數有捨入誤差', '這樣比較快', '避免溢位'], 1, '1/3 之類的值無法精確表示，應容許微小誤差。'] }
  },
  'functions-flow': {
    why: 'Go 函式可以回傳多個值，最常見的是「結果、錯誤」。流程控制只有 if、for、switch 三種：for 同時扮演 while 與無限迴圈的角色，switch 預設不會往下執行，因此不需要寫 break。\n\n慣用寫法是先處理錯誤並提早 return，讓主要流程保持在最左邊，稱為 guard clause。defer 會在函式結束時執行，適合關閉檔案或解鎖；多個 defer 依後進先出的順序執行，而且參數在 defer 那一行就已求值。',
    code: c`package main

import (
    "errors"
    "fmt"
)

func grade(score int) (string, error) {
    if score < 0 || score > 100 {
        return "", errors.New("score out of range")
    }
    switch {
    case score >= 90:
        return "A", nil
    case score >= 60:
        return "B", nil
    default:
        return "C", nil
    }
}

func main() {
    for _, score := range []int{95, 60, 12, 120} {
        level, err := grade(score)
        if err != nil {
            fmt.Println("error:", err)
            continue
        }
        fmt.Print(level, " ")
    }
    for i := range 3 {
        defer fmt.Println("defer", i)
    }
    fmt.Println("done")
}`,
    out: 'A B C error: score out of range\ndone\ndefer 2\ndefer 1\ndefer 0',
    walk: ['switch 省略條件時，逐一測試各 case 的布林值，比一長串 else if 清楚。', '錯誤以 continue 提早跳過，正常流程不必再縮排一層。', 'range 3 是 Go 1.22 起的寫法，i 依序為 0、1、2。', 'defer 後進先出，所以最後登記的 2 最先執行。'],
    traps: [['在大量迴圈中 defer file.Close()', 'defer 到函式結束才執行，檔案會一直開著。把迴圈內容抽成函式。'], ['if 條件加上括號，或省略大括號', '括號多餘，gofmt 會移除；大括號則不可省略，只有一行也一樣。']],
    task: ['寫 minMax(values []int) (low, high int, ok bool)，空 slice 的 ok 為 false。', c`func minMax(values []int) (low, high int, ok bool) {
    if len(values) == 0 {
        return 0, 0, false
    }
    low, high = values[0], values[0]
    for _, v := range values[1:] {
        low, high = min(low, v), max(high, v)
    }
    return low, high, true
}`, ['len(values) == 0', 'return low, high, true'], '從第一個元素開始比較，不要從 0 開始，否則全為負數時會錯。'],
    quiz: ['Go 的 switch 在某個 case 執行完後會怎樣？', ['繼續執行下一個 case', '自動離開 switch', '一定要寫 break', '回到開頭'], 1, '預設不往下執行；真的需要時才寫 fallthrough。'],
    test: { cases: ['一般成績應得到正確等第。', '0、59、60、89、90、100 是各區間的分界。', '-1 與 101 應回傳錯誤，且等第為空字串。'], code: c`package main

import (
    "errors"
    "testing"
)

func grade(score int) (string, error) {
    switch {
    case score < 0 || score > 100:
        return "", errors.New("score out of range")
    case score >= 90:
        return "A", nil
    case score >= 60:
        return "B", nil
    }
    return "C", nil
}

func TestGrade(t *testing.T) {
    tests := []struct {
        score   int
        want    string
        wantErr bool
    }{
        {0, "C", false}, {59, "C", false}, {60, "B", false}, {89, "B", false},
        {90, "A", false}, {100, "A", false}, {-1, "", true}, {101, "", true},
    }
    for _, tt := range tests {
        got, err := grade(tt.score)
        if got != tt.want || (err != nil) != tt.wantErr {
            t.Errorf("grade(%d) = %q, %v", tt.score, got, err)
        }
    }
}`, debug: '分支結果不對時，先寫出最小的失敗輸入，再檢查 case 順序：範圍較寬的條件放前面會先攔截。迴圈不停止時，在迴圈內印出條件用到的變數，確認每一輪都有往終點前進。', quiz: ['若把 score >= 60 放在 score >= 90 前面，95 分會得到什麼？', ['A', '編譯錯誤', 'B', 'C'], 2, 'switch 由上往下，第一個成立的 case 就會執行。'] }
  },
  collections: {
    why: '陣列的長度是型別的一部分，平常很少直接使用；slice 才是主角，它包含指向底層陣列的指標、長度與容量。append 可能沿用原陣列，也可能配置新的，因此一定要接住回傳值：s = append(s, x)。\n\nmap 以鍵查值，平均為常數時間，但走訪順序故意隨機，需要固定順序時得自行排序鍵。讀取不存在的鍵會得到零值，要用第二個回傳值判斷是否真的存在。nil slice 可以直接 append，nil map 則只能讀取，寫入會 panic。',
    code: c`package main

import (
    "fmt"
    "maps"
    "slices"
)

func main() {
    scores := []int{70, 90}
    scores = append(scores, 85)
    fmt.Println(scores, len(scores), scores[1:])

    count := map[string]int{}
    for _, word := range []string{"tea", "egg", "tea"} {
        count[word]++
    }
    for _, key := range slices.Sorted(maps.Keys(count)) {
        fmt.Print(key, "=", count[key], " ")
    }
    fmt.Println()

    if _, ok := count["milk"]; !ok {
        fmt.Println("no milk", count["milk"])
    }
    delete(count, "tea")
    fmt.Println(len(count))
}`,
    out: '[70 90 85] 3 [90 85]\negg=1 tea=2 \nno milk 0\n1',
    walk: ['count[word]++ 不必先檢查，因為不存在的鍵會從 0 開始。', '先取出鍵並排序，輸出才會每次相同。', 'ok 能區分「值是 0」和「沒有這個鍵」。', 'delete 不存在的鍵也安全，不會出錯。'],
    traps: [['var m map[string]int 後直接 m["a"] = 1', '寫入 nil map 會 panic。先用 make 或 map[string]int{} 建立。'], ['for _, item := range items { item.Done = true }', 'item 是複本，原 slice 不變。改用 items[i].Done = true。']],
    task: ['寫 groupByLength(words []string) map[int][]string，依位元組長度分組。', c`func groupByLength(words []string) map[int][]string {
    groups := make(map[int][]string)
    for _, word := range words {
        groups[len(word)] = append(groups[len(word)], word)
    }
    return groups
}`, ['make(map[int][]string)', '= append(groups[len(word)], word)'], '不存在的鍵會得到 nil slice，可直接 append。'],
    quiz: ['連續走訪同一個 map 兩次，順序會怎樣？', ['依加入順序', '依鍵排序', '不保證，可能不同', '一定相同'], 2, 'Go 刻意隨機化順序，避免程式依賴它。'],
    test: { cases: ['多個同長度的字應放在同一組並維持順序。', 'nil 輸入應得到空的 map，而且仍可安全寫入。', '查詢不存在的長度應得到空 slice，不會 panic。'], code: c`package main

import (
    "slices"
    "testing"
)

func groupByLength(words []string) map[int][]string {
    groups := make(map[int][]string)
    for _, word := range words {
        groups[len(word)] = append(groups[len(word)], word)
    }
    return groups
}

func TestGroupByLength(t *testing.T) {
    got := groupByLength([]string{"go", "tea", "c", "egg"})
    if len(got) != 3 || !slices.Equal(got[3], []string{"tea", "egg"}) {
        t.Errorf("unexpected groups: %v", got)
    }
    if len(got[99]) != 0 {
        t.Errorf("missing key returned %v", got[99])
    }
    empty := groupByLength(nil)
    empty[1] = []string{"x"}
    if len(empty) != 1 {
        t.Errorf("empty map is not writable: %v", empty)
    }
}`, debug: '測試時好時壞多半是依賴了 map 順序，請先排序再比較，或用 maps.Equal。index out of range 的訊息會附上索引與長度，直接看是哪個 slice 為空。', quiz: ['測試偶爾失敗，輸出內容相同但順序不同，原因是什麼？', ['直接走訪 map 而沒有排序', 'slice 太長', 'Go 版本不同', '記憶體不足'], 0, 'map 順序不固定，比較前必須先整理成固定順序。'] }
  },
  'foundation-project': {
    why: '這個專案整合前面所學，做一個讀取「主題 分鐘」的學習紀錄器。重點是拆成三步：讀取並解析、計算、格式化輸出。解析函式接收 io.Reader 而不是直接讀鍵盤，測試時就能用 strings.NewReader 提供假資料。\n\n遇到壞資料要說明是第幾行、為什麼錯，使用者才能修正。建議先完成一行的解析與測試，再處理多行，最後才接到 os.Stdin。每一步都能執行，比一次寫完整個程式容易除錯。',
    code: c`package main

import (
    "bufio"
    "fmt"
    "io"
    "maps"
    "slices"
    "strconv"
    "strings"
)

func parse(r io.Reader) (map[string]int, error) {
    totals := map[string]int{}
    scanner := bufio.NewScanner(r)
    for line := 1; scanner.Scan(); line++ {
        text := strings.TrimSpace(scanner.Text())
        if text == "" {
            continue
        }
        fields := strings.Fields(text)
        if len(fields) != 2 {
            return nil, fmt.Errorf("line %d: want topic and minutes", line)
        }
        minutes, err := strconv.Atoi(fields[1])
        if err != nil || minutes <= 0 {
            return nil, fmt.Errorf("line %d: invalid minutes %q", line, fields[1])
        }
        totals[fields[0]] += minutes
    }
    return totals, scanner.Err()
}

func main() {
    totals, err := parse(strings.NewReader("go 30\nmath 45\n\ngo 25\n"))
    if err != nil {
        fmt.Println(err)
        return
    }
    for _, topic := range slices.Sorted(maps.Keys(totals)) {
        fmt.Printf("%-6s%4d min\n", topic, totals[topic])
    }
    _, err = parse(strings.NewReader("go 30\nmath soon"))
    fmt.Println(err)
}`,
    out: 'go      55 min\nmath    45 min\nline 2: invalid minutes "soon"',
    walk: ['Scanner 逐行讀取；迴圈結束後要回傳 scanner.Err()，才不會漏掉讀取錯誤。', '空白行直接略過，但行號仍然累加，錯誤訊息才準確。', '%-6s 靠左補滿 6 格、%4d 靠右 4 格，輸出自然對齊。', '改成真正的工具時，只要把 strings.NewReader 換成 os.Stdin。'],
    traps: [['忽略 strconv.Atoi 的錯誤', '失敗時得到 0，報表會默默少算。每個錯誤都要處理。'], ['把讀取、計算、列印全寫在 main', '無法測試，也難以換成檔案輸入。拆成接收參數的小函式。']],
    task: ['寫 longest(totals map[string]int) (string, int)，回傳時間最多的主題；時間相同時取字母較前者。', c`func longest(totals map[string]int) (string, int) {
    topic, best := "", 0
    for _, name := range slices.Sorted(maps.Keys(totals)) {
        if totals[name] > best {
            topic, best = name, totals[name]
        }
    }
    return topic, best
}`, ['slices.Sorted(maps.Keys(totals))', '> best'], '先排序鍵再用 > 比較，同分時自然保留較前者。'],
    quiz: ['parse 接收 io.Reader 而不是檔名，最大的好處是什麼？', ['執行較快', '自動處理錯誤', '檔案不用關閉', '可用字串、檔案或網路作為來源，也容易測試'], 3, '只依賴「能讀取」的能力，來源就能自由替換。'],
    test: { cases: ['同一主題多行應加總。', '空輸入與空白行應得到空結果、沒有錯誤。', '欄位不足、非數字、負數都應回報正確行號。'], code: c`package main

import (
    "bufio"
    "fmt"
    "io"
    "strconv"
    "strings"
    "testing"
)

func parse(r io.Reader) (map[string]int, error) {
    totals := map[string]int{}
    scanner := bufio.NewScanner(r)
    for line := 1; scanner.Scan(); line++ {
        fields := strings.Fields(scanner.Text())
        if len(fields) == 0 {
            continue
        }
        if len(fields) != 2 {
            return nil, fmt.Errorf("line %d: bad format", line)
        }
        n, err := strconv.Atoi(fields[1])
        if err != nil || n <= 0 {
            return nil, fmt.Errorf("line %d: bad minutes", line)
        }
        totals[fields[0]] += n
    }
    return totals, scanner.Err()
}

func TestParse(t *testing.T) {
    got, err := parse(strings.NewReader("go 30\n\ngo 25"))
    if err != nil || got["go"] != 55 {
        t.Errorf("got %v, %v", got, err)
    }
    got, err = parse(strings.NewReader(""))
    if err != nil || len(got) != 0 {
        t.Errorf("empty input: %v, %v", got, err)
    }
    for _, input := range []string{"go 1\ngo", "go 1\ngo x", "go 1\n\ngo -5"} {
        _, err := parse(strings.NewReader(input))
        if err == nil || !strings.HasPrefix(err.Error(), "line ") {
            t.Errorf("input %q: err = %v", input, err)
        }
    }
}`, debug: '結果少算時，在解析後先用 fmt.Printf("%+v", totals) 印出中間資料，判斷是解析錯還是計算錯。從 Windows 複製的檔案可能有 \\r，用 %q 印出原始行即可看見。', quiz: ['為什麼空白行仍要增加行號？', ['讓迴圈能停止', '錯誤訊息的行號才會和原檔一致', '避免重複加總', 'Scanner 的規定'], 1, '使用者會依行號回去找資料，數錯就失去作用。'] }
  },
  'structs-methods': {
    why: 'struct 把相關欄位組成一個型別，方法則是帶有接收者的函式。接收者有兩種：值接收者拿到複本，適合小而不變的資料；指標接收者能修改原物件，也避免複製大型結構。同一型別的方法應統一使用其中一種，只要有一個需要指標，通常就全部用指標。\n\nGo 沒有建構子，慣例是寫 NewXxx 函式來驗證與初始化。更理想的設計是讓零值就能使用，像 bytes.Buffer 與 sync.Mutex。名稱大寫開頭才會對其他 package 公開，欄位小寫可保護內部規則。',
    code: c`package main

import (
    "errors"
    "fmt"
)

type Account struct {
    owner   string
    balance int
}

func NewAccount(owner string) (*Account, error) {
    if owner == "" {
        return nil, errors.New("owner is required")
    }
    return &Account{owner: owner}, nil
}

func (a *Account) Deposit(amount int) error {
    if amount <= 0 {
        return errors.New("amount must be positive")
    }
    a.balance += amount
    return nil
}

func (a *Account) Balance() int { return a.balance }

func main() {
    account, err := NewAccount("Amy")
    if err != nil {
        panic(err)
    }
    _ = account.Deposit(100)
    fmt.Println(account.Deposit(-5))
    fmt.Println(account.Balance())
    copied := *account
    _ = copied.Deposit(50)
    fmt.Println(account.Balance(), copied.Balance())
    fmt.Printf("%+v\n", *account)
}`,
    out: 'amount must be positive\n100\n100 150\n{owner:Amy balance:100}',
    walk: ['Deposit 使用指標接收者，才能改到原本的帳戶。', '欄位小寫，其他 package 只能透過 Deposit 修改，規則不會被繞過。', '指派 struct 會複製全部欄位，所以 copied 的變動不影響 account。', '%+v 會連欄位名稱一起印出，除錯很方便。'],
    traps: [['用值接收者寫修改用的方法', '只改到複本，呼叫後沒有任何變化。修改狀態必須用指標接收者。'], ['複製含有 sync.Mutex 的 struct', '鎖也被複製，保護失效。這類型別一律傳指標，go vet 會提醒。']],
    task: ['寫 type Counter struct { value int } 與指標方法 Add(n int)、值的讀取方法 Value() int（也用指標接收者）。', c`type Counter struct{ value int }

func (c *Counter) Add(n int) { c.value += n }

func (c *Counter) Value() int { return c.value }`, ['func (c *Counter) Add(n int)', 'c.value += n', 'func (c *Counter) Value() int'], '接收者寫在 func 與方法名稱之間。'],
    quiz: ['呼叫方法後物件沒有改變，應先檢查什麼？', ['方法名稱是否大寫', '接收者是不是值而非指標', '有沒有 import fmt', 'struct 是否太大'], 1, '值接收者收到的是複本，修改不會反映到原物件。'],
    test: { cases: ['存入後餘額應增加。', '零值帳戶也應可直接使用。', '存入 0 或負數應回傳錯誤，餘額不變。'], code: c`package main

import (
    "errors"
    "testing"
)

type Account struct{ balance int }

func (a *Account) Deposit(amount int) error {
    if amount <= 0 {
        return errors.New("amount must be positive")
    }
    a.balance += amount
    return nil
}

func TestDeposit(t *testing.T) {
    var a Account
    if err := a.Deposit(100); err != nil || a.balance != 100 {
        t.Fatalf("balance = %d, err = %v", a.balance, err)
    }
    for _, amount := range []int{0, -5} {
        if err := a.Deposit(amount); err == nil || a.balance != 100 {
            t.Errorf("Deposit(%d): balance = %d, err = %v", amount, a.balance, err)
        }
    }
}`, debug: '懷疑改到複本時，用 %p 印出方法內接收者與外部變數的位址是否相同。nil pointer dereference 則往上找該指標從哪裡來，通常是忽略了 NewXxx 回傳的錯誤。', quiz: ['為什麼失敗後還要檢查餘額仍為 100？', ['確認失敗的操作沒有留下部分修改', '測試覆蓋率規定', '避免溢位', '確認型別正確'], 0, '好的契約是失敗就不改變狀態。'] }
  },
  interfaces: {
    why: 'interface 描述「能做什麼」，型別只要具備所有方法就自動符合，不需宣告 implements。這讓你能為別人的型別定義介面。慣例是介面要小，通常一到三個方法，而且定義在使用者那一方，而不是實作者那一方。\n\n介面值內部包含「動態型別」與「動態值」兩部分，兩者都為空才等於 nil。因此把值為 nil 的 *MyError 放進 error 後，err != nil 會是 true，這是著名的陷阱。需要取回具體型別時，用型別斷言或 type switch，並檢查 ok。',
    code: c`package main

import (
    "fmt"
    "strings"
)

type Notifier interface{ Notify(message string) error }

type Console struct{ prefix string }

func (c Console) Notify(message string) error {
    fmt.Println(c.prefix + message)
    return nil
}

type Memory struct{ sent []string }

func (m *Memory) Notify(message string) error {
    m.sent = append(m.sent, message)
    return nil
}

func remind(n Notifier, names ...string) error {
    return n.Notify("remind " + strings.Join(names, ","))
}

func describe(value any) string {
    switch v := value.(type) {
    case nil:
        return "nil"
    case fmt.Stringer:
        return "stringer " + v.String()
    case int, int64:
        return fmt.Sprintf("integer %v", v)
    default:
        return fmt.Sprintf("other %T", v)
    }
}

func main() {
    memory := &Memory{}
    _ = remind(Console{"> "}, "Amy", "Bob")
    _ = remind(memory, "Cat")
    fmt.Println(memory.sent)
    fmt.Println(describe(7), describe(nil), describe(true))
}`,
    out: '> remind Amy,Bob\n[remind Cat]\ninteger 7 nil other bool',
    walk: ['remind 只要求 Notify 一個方法，因此正式版寄信、測試版存在記憶體都可行。', 'Memory 的方法用指標接收者，所以只有 *Memory 符合介面。', 'type switch 中，單一型別的 case 會把 v 變成該型別；多型別時仍是 any。'],
    traps: [['函式宣告回傳 error，卻 return 型別為 *MyError 的 nil 變數', '介面含有型別資訊而不等於 nil。成功時直接寫 return nil。'], ['還沒有第二種實作就先設計大型介面', '增加間接層卻沒有好處。等使用端真的需要替換時再抽出小介面。']],
    task: ['定義 Shape 介面（Area() float64），寫 total(shapes ...Shape) float64 加總面積。', c`type Shape interface{ Area() float64 }

func total(shapes ...Shape) float64 {
    sum := 0.0
    for _, shape := range shapes {
        sum += shape.Area()
    }
    return sum
}`, ['type Shape interface', 'Area() float64', 'shape.Area()'], '...Shape 在函式內就是 []Shape。'],
    quiz: ['型別要怎樣才算實作某個 interface？', ['寫 implements 關鍵字', '嵌入該介面', '向編譯器註冊', '具備介面要求的所有方法'], 3, 'Go 採結構化的隱式實作。'],
    test: { cases: ['以記憶體替身測試 remind，應收到一則正確訊息。', '沒有名字時仍應呼叫一次，內容為空清單。', '通知失敗時，錯誤應原樣傳回呼叫端。'], code: c`package main

import (
    "errors"
    "strings"
    "testing"
)

type Notifier interface{ Notify(string) error }

func remind(n Notifier, names ...string) error {
    return n.Notify("remind " + strings.Join(names, ","))
}

type fake struct {
    sent []string
    err  error
}

func (f *fake) Notify(message string) error {
    f.sent = append(f.sent, message)
    return f.err
}

var _ Notifier = (*fake)(nil)

func TestRemind(t *testing.T) {
    f := &fake{}
    if err := remind(f, "Amy", "Bob"); err != nil || f.sent[0] != "remind Amy,Bob" {
        t.Errorf("sent = %v, err = %v", f.sent, err)
    }
    if err := remind(f); err != nil || len(f.sent) != 2 {
        t.Errorf("sent = %v, err = %v", f.sent, err)
    }
    f.err = errors.New("offline")
    if err := remind(f, "Amy"); !errors.Is(err, f.err) {
        t.Errorf("err = %v, want offline", err)
    }
}`, debug: '出現 does not implement 時，訊息會列出缺少的方法；若寫著 method has pointer receiver，就改傳 &value。err 明明是 nil 卻進入錯誤分支時，用 fmt.Printf("%T %v") 印出，看到 *MyError <nil> 即為 typed nil。', quiz: ['var _ Notifier = (*fake)(nil) 的作用是什麼？', ['建立一個 fake', '編譯時確認 *fake 符合介面', '清空記憶體', '執行 Notify'], 1, '不產生執行期成本，少實作方法時會立即編譯失敗。'] }
  },
  errors: {
    why: 'Go 把錯誤當成一般回傳值，呼叫端必須決定：處理、加上說明後往上傳，或重試。加說明用 fmt.Errorf 搭配 %w，它會保留原始錯誤，形成一條錯誤鏈；之後用 errors.Is 比對特定錯誤、errors.As 取出特定型別。\n\n原則是每個錯誤只處理一次：要嘛記錄，要嘛回傳，兩者都做會讓日誌重複。訊息以小寫開頭、不加句點，因為常會被串接。panic 只用於程式本身的錯誤，例如不可能發生的狀態，不要拿來處理使用者輸入。',
    code: c`package main

import (
    "errors"
    "fmt"
    "strconv"
)

var ErrNotFound = errors.New("course not found")

func findCourse(id string) (string, error) {
    n, err := strconv.Atoi(id)
    if err != nil {
        return "", fmt.Errorf("parse course id: %w", err)
    }
    if n != 1 {
        return "", fmt.Errorf("find course %d: %w", n, ErrNotFound)
    }
    return "Go", nil
}

func main() {
    for _, id := range []string{"1", "9", "x"} {
        title, err := findCourse(id)
        var numError *strconv.NumError
        switch {
        case err == nil:
            fmt.Println("ok", title)
        case errors.Is(err, ErrNotFound):
            fmt.Println("404:", err)
        case errors.As(err, &numError):
            fmt.Println("400: bad input", numError.Num)
        }
    }
}`,
    out: 'ok Go\n404: find course 9: course not found\n400: bad input x',
    walk: ['%w 保留原因，訊息又加上「正在做什麼」，由左到右讀就是發生路徑。', 'errors.Is 會沿著錯誤鏈往下找，所以包裝過仍能比對到。', 'errors.As 取出具體型別，可以拿到更多欄位。', '發生錯誤時，其他回傳值應為零值，呼叫端不該使用。'],
    traps: [['用 err.Error() == "course not found" 判斷', '加上說明後就比對失敗。改用 errors.Is。'], ['value, _ := work()', '忽略錯誤會讓後續使用零值，問題在更遠處才爆發。確實不需處理時，也要寫註解說明原因。']],
    task: ['寫 divide(a, b int) (int, error)，b 為 0 時回傳 ErrDivideByZero；該變數也要宣告。', c`var ErrDivideByZero = errors.New("divide by zero")

func divide(a, b int) (int, error) {
    if b == 0 {
        return 0, ErrDivideByZero
    }
    return a / b, nil
}`, ['errors.New(', 'return 0, ErrDivideByZero', 'return a / b, nil'], '宣告在套件層級，呼叫端才能用 errors.Is 比對。'],
    quiz: ['fmt.Errorf 使用 %w 與 %v 有何不同？', ['%w 較快', '%w 保留可比對的原始錯誤', '%v 不能放錯誤', '沒有差別'], 1, '%v 只留下文字，errors.Is 就找不到原因。'],
    test: { cases: ['合法 id 應回傳課程，錯誤為 nil。', '包裝兩層後，errors.Is 仍應找得到原始錯誤。', '輸入錯誤與找不到應能區分，不可混為同一類。'], code: c`package main

import (
    "errors"
    "fmt"
    "strconv"
    "testing"
)

var ErrNotFound = errors.New("not found")

func find(id string) (string, error) {
    n, err := strconv.Atoi(id)
    if err != nil {
        return "", fmt.Errorf("parse id: %w", err)
    }
    if n != 1 {
        return "", fmt.Errorf("find %d: %w", n, ErrNotFound)
    }
    return "Go", nil
}

func TestFind(t *testing.T) {
    if title, err := find("1"); err != nil || title != "Go" {
        t.Errorf("find(1) = %q, %v", title, err)
    }
    _, err := find("9")
    if wrapped := fmt.Errorf("handler: %w", err); !errors.Is(wrapped, ErrNotFound) {
        t.Errorf("lost cause: %v", wrapped)
    }
    _, err = find("x")
    var num *strconv.NumError
    if !errors.As(err, &num) || errors.Is(err, ErrNotFound) {
        t.Errorf("wrong category: %v", err)
    }
}`, debug: 'errors.Is 回傳 false 時，檢查鏈中是否有人用了 %v 或 errors.New(err.Error())，兩者都會切斷關聯。訊息看不出位置時，在每一層補上動作與識別碼，而不是印出堆疊。', quiz: ['同一個錯誤在日誌出現三次，通常代表什麼？', ['發生三次', '每一層都記錄後又往上回傳', '日誌工具壞掉', '用了 errors.Is'], 1, '只在最後處理的地方記錄一次，其餘各層只加說明。'] }
  },
  'packages-testing': {
    why: '一個目錄就是一個 package，名稱應簡短並描述提供的功能，避免 utils、common 這類什麼都放的名稱。大寫開頭的識別字對外公開；放在 internal 目錄下的 package 只有同模組能引用，適合隱藏實作。循環引用不允許，這會迫使你理清依賴方向。\n\n測試與程式放在同一目錄，用表格驅動寫法把多組輸入列成 slice，再以 t.Run 執行子測試。新增案例只要加一行。t.Errorf 會繼續執行，t.Fatalf 會立即停止，適合後面步驟依賴前面結果的情況。',
    code: c`package main

import (
    "fmt"
    "strings"
)

// 實際專案可拆成：
//   go.mod                    module example.com/academy
//   cmd/academy/main.go       程式進入點
//   internal/slug/slug.go     只供本模組使用
//   internal/slug/slug_test.go

// Slug 把標題轉成網址片段。
func Slug(title string) string {
    var b strings.Builder
    dash := false
    for _, r := range strings.ToLower(title) {
        switch {
        case r >= 'a' && r <= 'z' || r >= '0' && r <= '9':
            if dash && b.Len() > 0 {
                b.WriteByte('-')
            }
            dash = false
            b.WriteRune(r)
        default:
            dash = true
        }
    }
    return b.String()
}

func main() {
    fmt.Println(Slug("Hello, Go World!"))
    fmt.Println(Slug("  Go -- 1.26  "))
}`,
    out: 'hello-go-world\ngo-1-26',
    walk: ['註解以函式名稱開頭，go doc 會把它當成文件。', 'dash 只記住「需要分隔」，等下一個有效字元才寫入，因此不會有開頭、結尾或重複的連字號。', 'strings.Builder 避免反覆建立新字串。', '先寫註解中的結構，再把 Slug 搬到 internal/slug，練習 package 的拆分。'],
    traps: [['兩個 package 互相 import', '編譯失敗：import cycle。把共用型別移到第三個 package，或在使用端定義介面。'], ['為了測試把所有函式都改成大寫', '同 package 的測試本來就能存取小寫名稱，不必公開。']],
    task: ['寫測試 TestSquare：用表格測 0、3、-4 的平方（函式 Square(int) int 已存在）。', c`func TestSquare(t *testing.T) {
    tests := []struct{ input, want int }{{0, 0}, {3, 9}, {-4, 16}}
    for _, tt := range tests {
        if got := Square(tt.input); got != tt.want {
            t.Errorf("Square(%d) = %d, want %d", tt.input, got, tt.want)
        }
    }
}`, ['func TestSquare(t *testing.T)', '{-4, 16}', 't.Errorf('], '錯誤訊息要包含輸入、實際值與期望值。'],
    taskPre: 'func Square(n int) int { return n * n }',
    quiz: ['只想讓同一模組使用的 package，應放在哪裡？', ['vendor', 'private', 'internal', 'main'], 2, '編譯器會強制 internal 只能由父目錄之下的程式碼引用。'],
    test: { cases: ['一般標題應轉小寫並以連字號相接。', '開頭與結尾的符號、連續空白不可產生多餘連字號。', '空字串或只有符號時應得到空字串，由呼叫端決定如何處理。'], code: c`package main

import (
    "regexp"
    "strings"
    "testing"
)

var invalid = regexp.MustCompile("[^a-z0-9]+")

func Slug(title string) string {
    return strings.Trim(invalid.ReplaceAllString(strings.ToLower(title), "-"), "-")
}

func TestSlug(t *testing.T) {
    tests := map[string]string{
        "Hello, Go World!": "hello-go-world",
        "  Go -- 1.26 ":    "go-1-26",
        "":                 "",
        "!!!":              "",
    }
    for input, want := range tests {
        t.Run(input, func(t *testing.T) {
            got := Slug(input)
            if got != want {
                t.Errorf("Slug(%q) = %q, want %q", input, got, want)
            }
            if Slug(got) != got {
                t.Errorf("Slug is not idempotent for %q", got)
            }
        })
    }
}`, debug: '改了程式卻看到 (cached)，表示輸入沒變而沿用結果，用 go test -count=1 強制重跑。涵蓋率用 go test -cover；go test ./... 會測試所有 package，發現只在某個 package 失敗時再單獨執行。', quiz: ['t.Fatalf 與 t.Errorf 的差別是什麼？', ['Fatalf 立即停止該測試，Errorf 會繼續', '完全相同', 'Errorf 不算失敗', 'Fatalf 會關閉電腦上的程式'], 0, '後續步驟依賴前面結果時才使用 Fatalf。'] }
  },
  'slice-capacity': {
    why: 'slice 只是一個小結構：指標、長度、容量。切片 a[1:3] 不會複製資料，兩者共用同一底層陣列，所以修改其中一個可能影響另一個。append 時若容量足夠就直接寫入原陣列，不足才配置更大的新陣列，因此「是否互相影響」取決於容量，這是許多奇怪錯誤的來源。\n\n要切斷關係可用 slices.Clone，或三索引切片 a[1:3:3] 限制容量，強迫下次 append 重新配置。另外，從大檔案切出一小段會讓整個底層陣列無法回收，長期保存時也應先複製。',
    code: c`package main

import (
    "fmt"
    "slices"
)

func main() {
    base := []int{1, 2, 3, 4}
    head := base[:2]
    fmt.Println(len(head), cap(head))
    head = append(head, 99)
    fmt.Println(base)

    safe := base[:2:2]
    safe = append(safe, 7)
    fmt.Println(base, safe)

    clone := slices.Clone(base)
    clone[0] = 0
    fmt.Println(base[0], clone[0])

    items := make([]int, 0, 100)
    grown := 0
    for i, last := 0, cap(items); i < 100; i++ {
        items = append(items, i)
        if cap(items) != last {
            grown++
            last = cap(items)
        }
    }
    fmt.Println("grown", grown)
}`,
    out: '2 4\n[1 2 99 4]\n[1 2 99 4] [1 2 7]\n1 0\ngrown 0',
    walk: ['head 長度 2 但容量 4，所以 append 直接覆寫 base 的第三格。', 'base[:2:2] 把容量限制為 2，append 只好配置新陣列，base 不受影響。', 'slices.Clone 明確表示「我要自己的一份」。', '已知數量時用 make 預先配置，整個過程完全沒有擴充。'],
    traps: [['func add(s []int) { s = append(s, 1) }，以為呼叫端會變長', '函式只改到自己的 slice 結構。請回傳新的 slice 並由呼叫端接住。'], ['保存 bigBuffer[:10] 到全域快取', '整塊 bigBuffer 都無法回收。先用 bytes.Clone 複製需要的部分。']],
    task: ['寫 removeAt(values []int, index int) []int，回傳移除該位置後的新 slice，不可改到原本的資料；索引無效時回傳複本。', c`func removeAt(values []int, index int) []int {
    result := slices.Clone(values)
    if index < 0 || index >= len(result) {
        return result
    }
    return slices.Delete(result, index, index+1)
}`, ['slices.Clone(values)', 'index >= len(result)', 'slices.Delete('], '先複製再刪除，原 slice 就不會被搬動。'],
    quiz: ['b := a[:2]; b = append(b, 9) 可能改到 a[2]，條件是什麼？', ['永遠不會', 'a 的元素是字串', 'b 的容量大於 2', 'a 是全域變數'], 2, '容量足夠時 append 會沿用底層陣列。'],
    test: { cases: ['移除中間元素，結果順序正確。', '第一個、最後一個，以及只有一個元素的情況。', '索引無效時內容不變，而且原 slice 在所有情況都不可被改動。'], code: c`package main

import (
    "slices"
    "testing"
)

func removeAt(values []int, index int) []int {
    result := slices.Clone(values)
    if index < 0 || index >= len(result) {
        return result
    }
    return slices.Delete(result, index, index+1)
}

func TestRemoveAt(t *testing.T) {
    tests := []struct {
        index int
        want  []int
    }{{1, []int{1, 3}}, {0, []int{2, 3}}, {2, []int{1, 2}}, {-1, []int{1, 2, 3}}, {3, []int{1, 2, 3}}}
    for _, tt := range tests {
        input := []int{1, 2, 3}
        if got := removeAt(input, tt.index); !slices.Equal(got, tt.want) {
            t.Errorf("removeAt(%d) = %v, want %v", tt.index, got, tt.want)
        }
        if !slices.Equal(input, []int{1, 2, 3}) {
            t.Errorf("input was modified: %v", input)
        }
    }
    if got := removeAt([]int{5}, 0); len(got) != 0 {
        t.Errorf("single element: %v", got)
    }
}`, debug: '資料莫名被改時，印出兩個 slice 的 len、cap 與第一個元素位址（%p），位址相同就是共用。暫時改用 slices.Clone；若問題消失，就能確定原因，再決定該由哪一方負責複製。', quiz: ['只檢查回傳值的測試，可能漏掉什麼錯誤？', ['編譯錯誤', '函式偷偷修改了呼叫端的資料', '函式太慢', '回傳型別錯誤'], 1, '共用底層陣列時結果可能正確，原資料卻已被破壞。'] }
  },
  'map-set': {
    why: 'Go 沒有內建集合型別，慣例是用 map[T]struct{}：空結構不佔空間，也清楚表示「只在乎鍵是否存在」。若覺得語法繁瑣，map[T]bool 也可以，判斷時直接寫 if seen[x]。\n\nmap 的鍵必須可比較：字串、數字、陣列、只含可比較欄位的 struct 都行，slice 與 map 不行。用 struct 當複合鍵比拼接字串安全，不會有 "a"+"bc" 與 "ab"+"c" 相同的問題。map 不是並行安全的，同時讀寫會直接讓程式中止，需要用 Mutex 保護。',
    code: c`package main

import "fmt"

type Set[T comparable] map[T]struct{}

func NewSet[T comparable](items ...T) Set[T] {
    set := make(Set[T], len(items))
    for _, item := range items {
        set[item] = struct{}{}
    }
    return set
}

func (s Set[T]) Has(item T) bool { _, ok := s[item]; return ok }

func (s Set[T]) Intersect(other Set[T]) Set[T] {
    result := Set[T]{}
    for item := range s {
        if other.Has(item) {
            result[item] = struct{}{}
        }
    }
    return result
}

type Seat struct {
    Class string
    No    int
}

func main() {
    a, b := NewSet(1, 2, 2, 3), NewSet(2, 3, 4)
    fmt.Println(len(a), a.Has(4), len(a.Intersect(b)))

    names := map[Seat]string{{"701", 1}: "Amy", {"701", 2}: "Bob"}
    fmt.Println(names[Seat{"701", 2}])
    if name, ok := names[Seat{"702", 1}]; !ok {
        fmt.Printf("empty seat %q\n", name)
    }
}`,
    out: '3 false 2\nBob\nempty seat ""',
    walk: ['comparable 約束保證型別可以當作鍵。', '重複的 2 只留一份，因此長度是 3。', 'Seat 作為鍵，班級與座號同時相同才算同一格。', '複合字面值中的型別名稱可省略，直接寫 {"701", 1}。'],
    traps: [['用 fmt.Sprint(class, no) 當鍵', '1 班 11 號和 11 班 1 號可能產生相同字串。用 struct 當鍵。'], ['多個 goroutine 同時寫入同一個 map', '程式會以 concurrent map writes 中止，且無法 recover。使用 Mutex 或集中由單一 goroutine 處理。']],
    task: ['寫泛型函式 unique[T comparable](items []T) []T，去除重複並保留首次出現的順序。', c`func unique[T comparable](items []T) []T {
    seen := make(map[T]struct{}, len(items))
    result := make([]T, 0, len(items))
    for _, item := range items {
        if _, ok := seen[item]; ok {
            continue
        }
        seen[item] = struct{}{}
        result = append(result, item)
    }
    return result
}`, ['unique[T comparable]', 'map[T]struct{}', 'append(result, item)'], 'map 負責判斷重複，slice 負責保留順序。'],
    quiz: ['下列哪一種不能當 map 的鍵？', ['string', '[2]int', '[]int', '只含 int 欄位的 struct'], 2, 'slice 不可用 == 比較，因此不能作為鍵。'],
    test: { cases: ['有重複的資料應保留第一次出現的順序。', 'nil 與全部相同的輸入，分別得到 0 個與 1 個。', '複合鍵只有一部分相同時，必須視為不同項目。'], code: c`package main

import (
    "slices"
    "testing"
)

func unique[T comparable](items []T) []T {
    seen := map[T]bool{}
    var result []T
    for _, item := range items {
        if !seen[item] {
            seen[item] = true
            result = append(result, item)
        }
    }
    return result
}

type seat struct{ class, no int }

func TestUnique(t *testing.T) {
    if got := unique([]string{"b", "a", "b"}); !slices.Equal(got, []string{"b", "a"}) {
        t.Errorf("order changed: %v", got)
    }
    if got := unique([]int(nil)); len(got) != 0 {
        t.Errorf("nil input: %v", got)
    }
    if got := unique([]int{7, 7, 7}); len(got) != 1 {
        t.Errorf("same values: %v", got)
    }
    if got := unique([]seat{{1, 11}, {11, 1}}); len(got) != 2 {
        t.Errorf("composite keys merged: %v", got)
    }
}`, debug: '查不到明明存在的鍵時，用 %q 印出鍵，常見原因是多了空白、換行或大小寫不同。出現 concurrent map 錯誤則用 go test -race，它會列出兩個同時存取的位置。', quiz: ['為什麼特別測 {1,11} 與 {11,1}？', ['數字較大', '可抓出用字串拼接當鍵而造成的碰撞', 'struct 不能比較', '測試排序'], 1, '兩者直接拼接都會變成 "111"。'] }
  },
  'strings-unicode': {
    why: 'Go 的 string 是唯讀的位元組序列，通常以 UTF-8 編碼。len 計算位元組數，一個中文字佔 3 個位元組；用索引 s[i] 取得的是單一位元組，不是字。以 range 走訪時會自動解碼成 rune（Unicode 碼點），索引則是該字的起始位元組位置。\n\n一個看得見的字未必等於一個 rune：表情符號或帶重音的字母可能由多個碼點組成。擷取顯示文字時至少要以 rune 為單位；需要完全正確的字形邊界則要使用專門函式庫。大量串接請用 strings.Builder。',
    code: c`package main

import (
    "fmt"
    "strings"
    "unicode/utf8"
)

func truncate(text string, limit int) string {
    if utf8.RuneCountInString(text) <= limit {
        return text
    }
    return string([]rune(text)[:limit]) + "…"
}

func main() {
    text := "Go語言"
    fmt.Println(len(text), utf8.RuneCountInString(text))
    for i, r := range text {
        fmt.Printf("%d:%c ", i, r)
    }
    fmt.Println()
    fmt.Println(truncate("學習程式設計", 4), truncate("Go", 4))
    fmt.Println(utf8.ValidString(text[:3]))

    before, after, found := strings.Cut("name=Amy=Lin", "=")
    fmt.Println(before, after, found)
    fmt.Println(strings.EqualFold("GO", "go"), strings.Fields("  a  b "))
}`,
    out: '8 4\n0:G 1:o 2:語 5:言 \n學習程式… Go\nfalse\nname Amy=Lin true\ntrue [a b]',
    walk: ['8 個位元組是 2 個英文字母加上 2 個中文字各 3 位元組。', 'range 的索引從 2 跳到 5，因為「語」佔 3 個位元組。', 'text[:3] 把「語」切成一半，因此不是合法 UTF-8。', 'strings.Cut 只在第一個分隔符號切開，很適合處理 key=value。'],
    traps: [['用 text[:10] 截斷中文標題', '可能切斷字元而顯示成 �。先轉成 []rune 或用 range 找邊界。'], ['在迴圈中用 result += part 串接上萬次', '每次都複製整個字串。改用 strings.Builder 或 strings.Join。']],
    task: ['寫 reverse(text string) string，以 rune 為單位反轉，中文不可變成亂碼。', c`func reverse(text string) string {
    runes := []rune(text)
    slices.Reverse(runes)
    return string(runes)
}`, ['[]rune(text)', 'string(runes)'], '先轉成 []rune，再用 slices.Reverse。'],
    quiz: ['len("你好") 的結果是多少？', ['2', '4', '6', '1'], 2, 'len 計算位元組，常用中文在 UTF-8 中各佔 3 個位元組。'],
    test: { cases: ['中文與英文混合時，應以字為單位截斷。', '長度剛好等於上限時不加省略號，空字串維持空白。', '任何截斷結果都必須是合法 UTF-8。'], code: c`package main

import (
    "testing"
    "unicode/utf8"
)

func truncate(text string, limit int) string {
    if utf8.RuneCountInString(text) <= limit {
        return text
    }
    return string([]rune(text)[:limit]) + "…"
}

func TestTruncate(t *testing.T) {
    tests := []struct {
        text  string
        limit int
        want  string
    }{{"學Go語言", 3, "學Go…"}, {"四個字喔", 4, "四個字喔"}, {"", 3, ""}, {"abc", 0, "…"}}
    for _, tt := range tests {
        if got := truncate(tt.text, tt.limit); got != tt.want {
            t.Errorf("truncate(%q, %d) = %q, want %q", tt.text, tt.limit, got, tt.want)
        }
    }
    text := "混合abc文字🙂"
    for limit := range 10 {
        if !utf8.ValidString(truncate(text, limit)) {
            t.Errorf("limit %d produced invalid UTF-8", limit)
        }
    }
}`, debug: '看到 � 時，用 fmt.Printf("% x") 印出位元組，並用 utf8.ValidString 找出從哪一步開始不合法。比對兩個看似相同的字串卻不相等，可用 %+q 顯示碼點，可能一個是單一字元、另一個由字母加重音組成。', quiz: ['在畫面看到 �，最可能發生了什麼？', ['字型太小', '以位元組切斷了多位元組字元', '字串太長', '使用了 rune'], 1, '不完整的 UTF-8 序列會以替代字元顯示。'] }
  },
  'embedding-method-sets': {
    why: 'Go 沒有繼承，而是用嵌入（embedding）組合能力：把型別不寫欄位名稱放進 struct，它的欄位與方法就會「提升」到外層，可直接呼叫。這只是語法便利，內層方法並不知道外層存在，因此不會有多型的「子類別覆寫後父類別改呼叫新版本」。\n\n方法集決定型別是否符合介面：T 的方法集只含值接收者的方法，*T 則兩者都有。所以有指標接收者的方法時，只有 &value 能放進介面。介面也能嵌入介面，例如 io.ReadWriter 就是 Reader 加 Writer。',
    code: c`package main

import (
    "fmt"
    "strings"
)

type Logger struct{ lines []string }

func (l *Logger) Log(message string) { l.lines = append(l.lines, message) }

type Service struct {
    *Logger
    name string
}

func (s Service) Start() { s.Log(s.name + " started") }

type upperLogger struct{ *Logger }

func (u upperLogger) Log(message string) { u.Logger.Log(strings.ToUpper(message)) }

type Log interface{ Log(string) }

func main() {
    base := &Logger{}
    service := Service{Logger: base, name: "api"}
    service.Start()

    var out Log = upperLogger{base}
    out.Log("ready")
    fmt.Println(base.lines)

    var direct Log = base
    direct.Log("done")
    fmt.Println(len(service.lines))
}`,
    out: '[api started READY]\n3',
    walk: ['Service 沒有自己的 Log，s.Log 會呼叫提升上來的 Logger.Log。', 'upperLogger 定義同名方法會遮蔽內層，但仍可用 u.Logger.Log 呼叫原版，這是裝飾者的寫法。', '嵌入的是指標，所以三處共用同一份 lines。', 'Logger 的方法使用指標接收者，因此要用 base（*Logger）才能指派給介面。'],
    traps: [['嵌入 nil 指標後呼叫提升方法', '編譯能過，執行時 panic。在 NewXxx 中確保嵌入欄位有值。'], ['在公開 struct 嵌入 sync.Mutex', 'Lock 與 Unlock 也變成公開 API，外部可任意上鎖。改用具名的小寫欄位 mu。']],
    task: ['定義 type Named struct{ Name string } 與方法 Hello()，回傳 "hi " 加名稱；再定義 Student 嵌入 Named 並有欄位 Class string。', c`type Named struct{ Name string }

func (n Named) Hello() string { return "hi " + n.Name }

type Student struct {
    Named
    Class string
}`, ['type Named struct', 'Hello() string', 'type Student struct', 'Class string'], '嵌入時只寫型別名稱，不寫欄位名稱。'],
    quiz: ['方法使用指標接收者時，誰符合介面？', ['只有 T', 'T 與 *T 都符合', '兩者都不符合', '只有 *T'], 3, 'T 的方法集不包含指標接收者的方法。'],
    test: { cases: ['嵌入後可直接呼叫內層方法。', '外層定義同名方法時應使用外層版本，內層仍可明確呼叫。', '以 any 做型別斷言，確認值型別不符合介面、指標才符合。'], code: c`package main

import "testing"

type Runner interface{ Run() string }

type Job struct{ runs int }

func (j *Job) Run() string { j.runs++; return "job" }

type Timed struct{ *Job }

func (t Timed) Run() string { return "timed " + t.Job.Run() }

type Plain struct{ Job }

func TestEmbedding(t *testing.T) {
    plain := &Plain{}
    if got := plain.Run(); got != "job" || plain.runs != 1 {
        t.Errorf("promoted method: %q, runs = %d", got, plain.runs)
    }
    timed := Timed{&Job{}}
    if got := timed.Run(); got != "timed job" || timed.runs != 1 {
        t.Errorf("override: %q, runs = %d", got, timed.runs)
    }
    if _, ok := any(Job{}).(Runner); ok {
        t.Errorf("Job value should not satisfy Runner")
    }
    if _, ok := any(&Job{}).(Runner); !ok {
        t.Errorf("*Job should satisfy Runner")
    }
}`, debug: '出現 ambiguous selector 表示兩個嵌入型別有同名成員，請明確寫出 x.A.Name。呼叫到意外的版本時，記得內層方法永遠使用內層資料，不會回頭呼叫外層；需要這種行為時改用介面傳入。', quiz: ['內層方法呼叫自己的 Log 時，會使用外層覆寫的版本嗎？', ['會，和繼承相同', '不會，內層不知道外層存在', '看編譯選項', '只有指標才會'], 1, '嵌入是組合而非繼承，沒有虛擬方法。'] }
  }
};
