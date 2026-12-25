import { goCode as c } from '../code.js';

export default {
  'io-files': {
    why: 'io.Reader 與 io.Writer 各只有一個方法，卻讓檔案、網路、壓縮、記憶體緩衝區都能互相串接。函式只要接收介面，就不必在意資料來自哪裡。處理大檔案應採串流：讀一段處理一段，記憶體用量固定，而 os.ReadFile 會一次載入全部。\n\n寫入檔案時，Close 也可能回報錯誤，因為緩衝資料到那時才寫出，所以寫檔要檢查 Close 的結果。更新重要檔案時，先寫到同目錄的暫存檔，再用 os.Rename 取代，避免中途失敗留下半個檔案。',
    code: c`package main

import (
    "bufio"
    "fmt"
    "io"
    "os"
    "path/filepath"
    "strings"
)

func countLines(r io.Reader) (int, error) {
    scanner := bufio.NewScanner(r)
    count := 0
    for scanner.Scan() {
        count++
    }
    return count, scanner.Err()
}

func writeAtomic(path string, content io.Reader) (err error) {
    temp, err := os.CreateTemp(filepath.Dir(path), ".tmp-*")
    if err != nil {
        return err
    }
    defer os.Remove(temp.Name())
    if _, err = io.Copy(temp, content); err != nil {
        temp.Close()
        return err
    }
    if err = temp.Close(); err != nil {
        return err
    }
    return os.Rename(temp.Name(), path)
}

func main() {
    dir, err := os.MkdirTemp("", "io-lesson")
    if err != nil {
        panic(err)
    }
    defer os.RemoveAll(dir)
    path := filepath.Join(dir, "notes.txt")
    fmt.Println(writeAtomic(path, strings.NewReader("one\ntwo\nthree")))
    file, err := os.Open(path)
    if err != nil {
        panic(err)
    }
    defer file.Close()
    fmt.Println(countLines(io.TeeReader(file, os.Stdout)))
    _, err = os.Open(filepath.Join(dir, "missing"))
    fmt.Println(os.IsNotExist(err))
}`,
    out: '<nil>\none\ntwo\nthree3 <nil>\ntrue',
    walk: ['countLines 只要求 Reader，檔案或字串都能用；最後一行沒有換行也會算到。', 'io.Copy 以固定大小緩衝區搬移，檔案再大也不會佔滿記憶體。', '暫存檔放在同一目錄，Rename 才不會跨磁碟而失敗。', 'TeeReader 讀取時同時輸出一份，常用於邊下載邊計算雜湊。'],
    traps: [['用 Scanner 讀取超長的行', '預設單行上限 64 KB，超過會停止並回報 token too long。用 scanner.Buffer 加大，或改用 bufio.Reader。'], ['寫檔後只寫 defer file.Close()', '關閉時的寫入錯誤被忽略。成功路徑要明確呼叫並檢查。']],
    task: ['寫 copyLimited(dst io.Writer, src io.Reader, limit int64) error：最多複製 limit 位元組，超過則回傳錯誤。', c`func copyLimited(dst io.Writer, src io.Reader, limit int64) error {
    written, err := io.Copy(dst, io.LimitReader(src, limit+1))
    if err != nil {
        return err
    }
    if written > limit {
        return fmt.Errorf("content exceeds %d bytes", limit)
    }
    return nil
}`, ['io.LimitReader(src, limit+1)', 'written > limit'], '多讀 1 個位元組，才能分辨「剛好」與「超過」。'],
    quiz: ['處理 10 GB 日誌檔，應使用哪種方式？', ['os.ReadFile', 'io.ReadAll', '以 Scanner 逐行串流處理', '先轉成 []rune'], 2, 'ReadFile 與 ReadAll 都會把整個檔案放進記憶體。'],
    test: { cases: ['一般文字的行數應正確。', '空內容為 0 行；最後一行沒有換行也要計算。', '讀取途中發生錯誤時，應回傳錯誤而不是假裝成功。'], code: c`package main

import (
    "bufio"
    "errors"
    "io"
    "strings"
    "testing"
    "testing/iotest"
)

func countLines(r io.Reader) (int, error) {
    scanner := bufio.NewScanner(r)
    count := 0
    for scanner.Scan() {
        count++
    }
    return count, scanner.Err()
}

func TestCountLines(t *testing.T) {
    for text, want := range map[string]int{"a\nb\n": 2, "a\nb": 2, "": 0, "\n": 1} {
        if got, err := countLines(strings.NewReader(text)); got != want || err != nil {
            t.Errorf("countLines(%q) = %d, %v", text, got, err)
        }
        if got, _ := countLines(iotest.OneByteReader(strings.NewReader(text))); got != want {
            t.Errorf("one byte at a time: %q = %d", text, got)
        }
    }
    broken := errors.New("disk error")
    if _, err := countLines(iotest.ErrReader(broken)); !errors.Is(err, broken) {
        t.Errorf("err = %v, want disk error", err)
    }
}`, debug: '檔案內容缺尾巴時，檢查 bufio.Writer 是否忘了 Flush。路徑錯誤先印 os.Getwd()。too many open files 表示有路徑沒關閉，在 Linux 可用 ls /proc/PID/fd 查看。', quiz: ['iotest.OneByteReader 用來驗證什麼？', ['檔案存在', '程式不依賴每次 Read 能讀到多少資料', '編碼正確', '讀取速度'], 1, 'Read 可以只回傳部分資料，正確的程式不應受切割影響。'] }
  },
  'json-http': {
    why: 'encoding/json 依 struct 標籤對應欄位，只處理大寫開頭的欄位。解碼時不認識的欄位預設會忽略，缺少的欄位則保留零值；若要分辨「沒給」與「給了 0」，欄位用指標型別。\n\n呼叫外部 API 時，http.DefaultClient 沒有逾時，對方不回應就會永遠等待，所以一定要自訂 Timeout 或使用帶期限的 context。收到回應後要檢查狀態碼（404、500 不會變成 err）、限制讀取大小，並關閉 Body，連線才能重複使用。',
    code: c`package main

import (
    "context"
    "encoding/json"
    "fmt"
    "io"
    "net/http"
    "net/http/httptest"
    "time"
)

type Course struct {
    ID    int    ´json:"id"´
    Title string ´json:"title"´
    Hours *int   ´json:"hours,omitempty"´
}

func fetchCourse(ctx context.Context, client *http.Client, url string) (Course, error) {
    var course Course
    request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
    if err != nil {
        return course, err
    }
    response, err := client.Do(request)
    if err != nil {
        return course, fmt.Errorf("get course: %w", err)
    }
    defer response.Body.Close()
    if response.StatusCode != http.StatusOK {
        return course, fmt.Errorf("get course: unexpected status %d", response.StatusCode)
    }
    err = json.NewDecoder(io.LimitReader(response.Body, 1<<20)).Decode(&course)
    return course, err
}

func main() {
    server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        if r.URL.Path != "/1" {
            http.Error(w, "missing", http.StatusNotFound)
            return
        }
        fmt.Fprint(w, ´{"id":1,"title":"Go","extra":true}´)
    }))
    defer server.Close()
    client := &http.Client{Timeout: 2 * time.Second}
    course, err := fetchCourse(context.Background(), client, server.URL+"/1")
    fmt.Println(course.ID, course.Title, course.Hours == nil, err)
    _, err = fetchCourse(context.Background(), client, server.URL+"/9")
    fmt.Println(err)
    data, _ := json.Marshal(course)
    fmt.Println(string(data))
}`,
    out: '1 Go true <nil>\nget course: unexpected status 404\n{"id":1,"title":"Go"}',
    walk: ['httptest.NewServer 在本機開啟真的 HTTP 服務，不需要網路也能練習。', 'Hours 是指標且為 nil，因此知道對方沒有提供，輸出時也會省略。', '404 要自己檢查；client.Do 只有連線層級失敗才回傳 err。', 'client 應重複使用，它內部維護連線池。'],
    traps: [['struct 欄位小寫，例如 title string', 'json 看不到它，解碼後永遠是空字串，也沒有錯誤。欄位大寫並用標籤指定名稱。'], ['每次請求都建立新的 http.Transport', '連線無法重用，大量請求時會耗盡連接埠。共用同一個 client。']],
    task: ['寫 decodeCourse(r io.Reader) (Course, error)，拒絕未知欄位，且 Title 不可為空。', c`func decodeCourse(r io.Reader) (Course, error) {
    var course Course
    decoder := json.NewDecoder(r)
    decoder.DisallowUnknownFields()
    if err := decoder.Decode(&course); err != nil {
        return Course{}, fmt.Errorf("decode course: %w", err)
    }
    if course.Title == "" {
        return Course{}, errors.New("title is required")
    }
    return course, nil
}`, ['decoder.DisallowUnknownFields()', 'decoder.Decode(&course)', 'course.Title == ""'], 'JSON 格式正確不代表資料合法，兩者要分開檢查。'],
    taskPre: 'type Course struct { ID int; Title string }',
    quiz: ['伺服器回傳 500 時，client.Do 的 err 會是什麼？', ['一定不是 nil', '是 nil，要自己檢查 StatusCode', 'io.EOF', '會 panic'], 1, '成功收到回應就沒有 err，無論狀態碼是多少。'],
    test: { cases: ['正常 JSON 應正確對應到欄位。', '缺少選填欄位與未知欄位應依設計處理。', '404、壞掉的 JSON、逾時都應回傳錯誤。'], code: c`package main

import (
    "context"
    "encoding/json"
    "fmt"
    "net/http"
    "net/http/httptest"
    "testing"
    "time"
)

func fetchTitle(ctx context.Context, url string) (string, error) {
    request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
    if err != nil {
        return "", err
    }
    response, err := http.DefaultClient.Do(request)
    if err != nil {
        return "", err
    }
    defer response.Body.Close()
    if response.StatusCode != http.StatusOK {
        return "", fmt.Errorf("status %d", response.StatusCode)
    }
    var body struct{ Title string }
    err = json.NewDecoder(response.Body).Decode(&body)
    return body.Title, err
}

func TestFetchTitle(t *testing.T) {
    mux := http.NewServeMux()
    mux.HandleFunc("/ok", func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, ´{"title":"Go","x":1}´) })
    mux.HandleFunc("/bad", func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, ´{"title":´) })
    mux.HandleFunc("/slow", func(w http.ResponseWriter, r *http.Request) { <-r.Context().Done() })
    server := httptest.NewServer(mux)
    defer server.Close()

    if got, err := fetchTitle(t.Context(), server.URL+"/ok"); got != "Go" || err != nil {
        t.Errorf("ok: %q, %v", got, err)
    }
    for _, path := range []string{"/bad", "/missing", "/slow"} {
        ctx, cancel := context.WithTimeout(t.Context(), 100*time.Millisecond)
        _, err := fetchTitle(ctx, server.URL+path)
        cancel()
        if err == nil {
            t.Errorf("%s: expected an error", path)
        }
    }
}`, debug: '欄位是空值時，先印出原始回應內容，再比對標籤拼字與欄位大小寫。invalid character \'<\' 通常代表收到 HTML 錯誤頁，應先檢查狀態碼與網址。', quiz: ['解碼成功但 Title 為空，最可能的原因是什麼？', ['網路太慢', '標籤名稱與 JSON 不符，或對方沒有提供', 'Body 沒有關閉', 'JSON 語法錯誤'], 1, '缺少或不匹配的欄位不會報錯，只會留下零值。'] }
  },
  'tooling-observability': {
    why: '好的服務要能回答三個問題：發生了什麼（日誌）、多常發生與多久（指標）、一個請求經過哪些地方（追蹤）。Go 標準庫的 log/slog 提供結構化日誌，以鍵值輸出 JSON，方便搜尋與統計，不必再用正規表示式拆文字。\n\n開發時搭配三個指令：gofmt 統一格式、go vet 找出可疑寫法、go test -race 檢查競爭，並放進 CI。HTTP handler 用 httptest.NewRecorder 測試，不需要真的開連接埠。日誌絕對不能包含密碼、權杖或完整個資。',
    code: c`package main

import (
    "fmt"
    "log/slog"
    "net/http"
    "net/http/httptest"
    "os"
)

type recorder struct {
    http.ResponseWriter
    status int
}

func (r *recorder) WriteHeader(status int) {
    r.status = status
    r.ResponseWriter.WriteHeader(status)
}

func logging(logger *slog.Logger, next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        rec := &recorder{ResponseWriter: w, status: http.StatusOK}
        next.ServeHTTP(rec, r)
        logger.Info("request", "method", r.Method, "path", r.URL.Path, "status", rec.status)
    })
}

func main() {
    options := &slog.HandlerOptions{ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
        if a.Key == slog.TimeKey {
            return slog.Attr{} // 示範時移除時間，讓輸出固定
        }
        return a
    }}
    logger := slog.New(slog.NewJSONHandler(os.Stdout, options))
    mux := http.NewServeMux()
    mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "ok") })
    handler := logging(logger, mux)
    for _, path := range []string{"/health", "/nope"} {
        handler.ServeHTTP(httptest.NewRecorder(), httptest.NewRequest("GET", path, nil))
    }
}`,
    out: '{"level":"INFO","msg":"request","method":"GET","path":"/health","status":200}\n{"level":"INFO","msg":"request","method":"GET","path":"/nope","status":404}',
    walk: ['middleware 包住原本的 handler，所有路由都會自動記錄。', 'recorder 嵌入 ResponseWriter 並攔截 WriteHeader，才能得知狀態碼。', '沒有明確呼叫 WriteHeader 時預設為 200，所以先填入初始值。', '實際使用時保留時間，並加上 duration 與 request_id。'],
    traps: [['logger.Info("user " + name + " failed " + code)', '無法依欄位查詢。改為固定訊息加鍵值："login failed", "code", code。'], ['把使用者 ID 當成指標的標籤', '每個值都產生一組時間序列，會塞爆監控系統。ID 放日誌，指標只用路由、狀態碼等少量類別。']],
    task: ['寫 health(w http.ResponseWriter, r *http.Request)，回傳 Content-Type 為 application/json、內容 {"status":"ok"}。', c`func health(w http.ResponseWriter, r *http.Request) {
    w.Header().Set("Content-Type", "application/json")
    json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
}`, ['w.Header().Set("Content-Type", "application/json")', 'Encode('], '標頭必須在寫入內容之前設定。'],
    quiz: ['想知道「最近 5 分鐘有多少比例的請求失敗」，最適合用什麼？', ['指標', '單筆日誌', '原始碼', 'go vet'], 0, '指標適合彙總數量與趨勢；日誌用來深入查看個別事件。'],
    test: { cases: ['/health 應回傳 200 與正確內容。', '沒有呼叫 WriteHeader 的 handler，記錄到的狀態應為 200。', '不存在的路徑應記錄為 404，且日誌為合法 JSON。'], code: c`package main

import (
    "bytes"
    "encoding/json"
    "log/slog"
    "net/http"
    "net/http/httptest"
    "testing"
)

type recorder struct {
    http.ResponseWriter
    status int
}

func (r *recorder) WriteHeader(s int) { r.status = s; r.ResponseWriter.WriteHeader(s) }

func logging(l *slog.Logger, next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        rec := &recorder{w, http.StatusOK}
        next.ServeHTTP(rec, r)
        l.Info("request", "path", r.URL.Path, "status", rec.status)
    })
}

func TestLogging(t *testing.T) {
    mux := http.NewServeMux()
    mux.HandleFunc("GET /health", func(w http.ResponseWriter, r *http.Request) { w.Write([]byte("ok")) })
    for path, want := range map[string]int{"/health": 200, "/nope": 404} {
        var log bytes.Buffer
        response := httptest.NewRecorder()
        handler := logging(slog.New(slog.NewJSONHandler(&log, nil)), mux)
        handler.ServeHTTP(response, httptest.NewRequest("GET", path, nil))
        var entry struct{ Status int }
        if err := json.Unmarshal(log.Bytes(), &entry); err != nil {
            t.Fatalf("log is not JSON: %v", err)
        }
        if response.Code != want || entry.Status != want {
            t.Errorf("%s: response %d, logged %d, want %d", path, response.Code, entry.Status, want)
        }
    }
}`, debug: '排查線上問題時，先從指標確定開始時間與受影響的路由，再以 request_id 找出該請求的全部日誌。日誌找不到關聯，就表示該欄位沒有一路傳遞，應從 context 取出並加進 logger。', quiz: ['為什麼測試 handler 不需要啟動真正的伺服器？', ['Go 不支援', 'handler 只依賴 ResponseWriter 與 Request，可用 httptest 提供', '測試不檢查 HTTP', '因為已經部署'], 1, '直接呼叫 ServeHTTP，既快又不佔用連接埠。'] }
  },
  'custom-errors': {
    why: '不是所有錯誤都需要自訂型別。只需要辨識種類時，用 sentinel 變數（如 ErrNotFound）搭配 errors.Is；需要附帶資料，例如哪個欄位不合法，才定義實作 Error() string 的型別，搭配 errors.As。這些一旦公開就是 API 契約，改變會影響使用者。\n\n自訂型別包住原因時，要實作 Unwrap，錯誤鏈才不會中斷。errors.Join 能合併多個錯誤，適合一次回報表單的所有問題。對外回應時則轉成穩定的代碼，不要把資料庫訊息直接給使用者。',
    code: c`package main

import (
    "errors"
    "fmt"
)

var ErrNotFound = errors.New("not found")

type FieldError struct{ Field, Reason string }

func (e *FieldError) Error() string { return e.Field + " " + e.Reason }

type QueryError struct {
    Op  string
    Err error
}

func (e *QueryError) Error() string { return e.Op + ": " + e.Err.Error() }
func (e *QueryError) Unwrap() error { return e.Err }

func validate(title string, hours int) error {
    var problems []error
    if title == "" {
        problems = append(problems, &FieldError{"title", "is required"})
    }
    if hours < 1 {
        problems = append(problems, &FieldError{"hours", "must be positive"})
    }
    return errors.Join(problems...)
}

func status(err error) int {
    var field *FieldError
    switch {
    case err == nil:
        return 200
    case errors.As(err, &field):
        return 422
    case errors.Is(err, ErrNotFound):
        return 404
    default:
        return 500
    }
}

func main() {
    fmt.Println(validate("", 0))
    fmt.Println(status(validate("", 1)), status(validate("Go", 1)))
    fmt.Println(status(&QueryError{"load course", ErrNotFound}), status(errors.New("disk")))
}`,
    out: 'title is required\nhours must be positive\n422 200\n404 500',
    walk: ['errors.Join 沒有任何錯誤時回傳 nil，所以不必另外判斷。', 'errors.As 也能在 Join 的結果中找到 FieldError。', 'QueryError 有 Unwrap，因此包裝後仍辨識得出 ErrNotFound。', '錯誤到狀態碼的對應集中在 status，各 handler 就不必重複判斷。'],
    traps: [['errors.As(err, FieldError{})', '第二個參數必須是指向目標型別的指標，否則 panic。先宣告 var field *FieldError 再傳 &field。'], ['自訂型別包住原因卻沒有 Unwrap', 'errors.Is 找不到內層錯誤。補上 Unwrap() error。']],
    task: ['定義 TimeoutError（欄位 Op string），實作 Error，並寫 isTimeout(err error) bool，用 errors.As 判斷。', c`type TimeoutError struct{ Op string }

func (e *TimeoutError) Error() string { return e.Op + " timed out" }

func isTimeout(err error) bool {
    var target *TimeoutError
    return errors.As(err, &target)
}`, ['func (e *TimeoutError) Error() string', 'var target *TimeoutError', 'errors.As(err, &target)'], '接收者用指標，比對目標也要用相同的指標型別。'],
    quiz: ['只需要讓呼叫端判斷「找不到」，最簡單的設計是什麼？', ['自訂含十個欄位的型別', '匯出 ErrNotFound 並用 errors.Is', '比對錯誤文字', '使用 panic'], 1, '沒有附加資料時，sentinel 變數最簡潔。'],
    test: { cases: ['合法資料應回傳 nil。', '兩個欄位都錯時，應同時回報兩項。', '多層包裝後仍能取出 FieldError 與正確欄位名稱。'], code: c`package main

import (
    "errors"
    "fmt"
    "strings"
    "testing"
)

type FieldError struct{ Field string }

func (e *FieldError) Error() string { return e.Field + " is invalid" }

func validate(title string, hours int) error {
    var problems []error
    if title == "" {
        problems = append(problems, &FieldError{"title"})
    }
    if hours < 1 {
        problems = append(problems, &FieldError{"hours"})
    }
    return errors.Join(problems...)
}

func TestValidate(t *testing.T) {
    if err := validate("Go", 1); err != nil {
        t.Errorf("valid input: %v", err)
    }
    text := validate("", 0).Error()
    if !strings.Contains(text, "title") || !strings.Contains(text, "hours") {
        t.Errorf("missing a problem: %q", text)
    }
    wrapped := fmt.Errorf("create: %w", fmt.Errorf("check: %w", validate("Go", 0)))
    var field *FieldError
    if !errors.As(wrapped, &field) || field.Field != "hours" {
        t.Errorf("lost field error: %v", wrapped)
    }
}`, debug: 'errors.As 找不到時，用迴圈印出每一層：for e := err; e != nil; e = errors.Unwrap(e) { fmt.Printf("%T\\n", e) }。型別是 FieldError 還是 *FieldError 必須與宣告一致；Join 的結果則有多個分支，需用 Unwrap() []error 查看。', quiz: ['對外 API 回傳資料庫原始錯誤有什麼問題？', ['訊息太短', '洩漏內部結構，也讓使用者依賴不穩定的文字', '狀態碼會改變', '無法轉成 JSON'], 1, '應轉成穩定的錯誤代碼，詳細原因留在日誌。'] }
  },
  'modules-workspaces': {
    why: 'module 是版本發布的單位，由 go.mod 定義名稱、Go 版本與依賴；go.sum 記錄內容雜湊，確保下載到的內容沒有被更改，兩者都要提交到 Git。Go 採最小版本選擇：若 A 需要 v1.2、B 需要 v1.4，就用 1.4，不會自動跳到更新的 1.9，因此建置結果穩定。\n\n版本 2 以上屬於不相容變更，匯入路徑必須加上 /v2。同時開發多個模組時，用 go work 建立工作區，改動立即生效，不必在 go.mod 寫 replace。go mod tidy 會加入缺少的依賴，並移除沒用到的。',
    code: c`# 建立模組並加入依賴
go mod init example.com/academy
go get golang.org/x/sync@latest
go mod tidy

# 查看：為什麼需要某個依賴、有哪些可更新
go mod why golang.org/x/sync
go list -m -u all

# 只升級修正版，再執行測試
go get -u=patch ./...
go test ./...

# 同時開發兩個本機模組
go work init ./academy ./textkit
go work use ./another

# 發布版本（以 Git 標籤表示）
git tag v1.2.0
git push origin v1.2.0

# go.mod
module example.com/academy

go 1.25

require golang.org/x/sync v0.16.0`,
    noRun: true,
    out: 'go: creating new go.mod: module example.com/academy\ngo: added golang.org/x/sync v0.16.0',
    walk: ['模組名稱通常是程式碼所在的網址，別人才能用 go get 下載。', 'go get 指定版本：@latest、@v1.2.0，或 @none 移除。', 'go.work 只影響本機開發，通常不提交到 Git。', '私有模組要設定 GOPRIVATE，避免向公開代理與檢查服務查詢。'],
    traps: [['提交指向自己電腦路徑的 replace', '其他人與 CI 都無法建置。本機開發改用 go.work。'], ['已發布的標籤刪掉重打', '代理與 go.sum 仍保存舊內容，使用者會得到 checksum mismatch。發現問題應發布新的修正版。']],
    task: ['寫一份 go.mod：模組 example.com/shop、Go 1.25、需要 golang.org/x/text v0.28.0。', c`module example.com/shop

go 1.25

require golang.org/x/text v0.28.0`, ['module example.com/shop', 'go 1.25', 'require golang.org/x/text v0.28.0'], '三個部分依序是 module、go、require。'],
    taskNoRun: true,
    quiz: ['模組從 v1 升到不相容的 v2，使用者要怎麼匯入？', ['路徑不變', '路徑結尾加上 /v2', '刪除 go.sum', '使用 replace'], 1, '不同主版本視為不同匯入路徑，兩者甚至可同時存在。'],
    test: { cases: ['修正版、次版本與主版本的先後應判斷正確。', 'v1.9.0 必須小於 v1.10.0，不可用字串比較。', '格式錯誤的版本應被拒絕，不可默默當成 0。'], code: c`package main

import (
    "fmt"
    "slices"
    "strconv"
    "strings"
    "testing"
)

func parse(version string) ([]int, error) {
    parts := strings.Split(strings.TrimPrefix(version, "v"), ".")
    if !strings.HasPrefix(version, "v") || len(parts) != 3 {
        return nil, fmt.Errorf("invalid version %q", version)
    }
    numbers := make([]int, 3)
    for i, part := range parts {
        n, err := strconv.Atoi(part)
        if err != nil || n < 0 {
            return nil, fmt.Errorf("invalid version %q", version)
        }
        numbers[i] = n
    }
    return numbers, nil
}

func TestVersions(t *testing.T) {
    ordered := []string{"v1.2.3", "v1.2.4", "v1.9.0", "v1.10.0", "v2.0.0"}
    for i := 1; i < len(ordered); i++ {
        a, errA := parse(ordered[i-1])
        b, errB := parse(ordered[i])
        if errA != nil || errB != nil || slices.Compare(a, b) >= 0 {
            t.Errorf("%s should be before %s", ordered[i-1], ordered[i])
        }
    }
    for _, bad := range []string{"1.2.3", "v1.2", "v1.x.0", ""} {
        if _, err := parse(bad); err == nil {
            t.Errorf("parse(%q) should fail", bad)
        }
    }
}`, debug: '建置結果與預期版本不同時，先檢查上層目錄是否有 go.work（go env GOWORK）。missing go.sum entry 執行 go mod tidy。找出誰帶入某個依賴，用 go mod why -m 或 go mod graph。', quiz: ['為什麼 v1.9.0 與 v1.10.0 不能用字串比較？', ['長度不同就不能比', '字元 9 大於 1，會誤判 1.9.0 較新', 'Go 不能比較字串', '兩者相同'], 1, '字典序逐字元比較，版本必須逐段轉成數字。'] }
  },
  'embed-build-tags': {
    why: '//go:embed 會在編譯時把檔案放進執行檔，部署時只需要一個檔案，不會發生「忘了複製樣板」的問題。可以嵌入成 string、[]byte，或以 embed.FS 嵌入整個目錄，並搭配 http.FileServerFS 直接提供網頁。\n\nbuild tag 讓檔案只在特定條件下編譯，例如 //go:build linux，或自訂標籤 integration 來區分需要資料庫的測試。檔名後綴 _windows.go、_linux.go 也有同樣效果。//go:generate 則記錄產生程式碼的指令，由 go generate 執行；它不會在 go build 時自動執行。',
    code: c`package main

import (
    "embed"
    "fmt"
    "io/fs"
    "runtime"
    "strings"
)

//go:embed version.txt
var version string

//go:embed *.txt
var files embed.FS

func main() {
    fmt.Println("version", strings.TrimSpace(version))
    entries, err := fs.ReadDir(files, ".")
    if err != nil {
        panic(err)
    }
    for _, entry := range entries {
        data, err := files.ReadFile(entry.Name())
        fmt.Println(entry.Name(), len(data), err)
    }
    _, err = files.ReadFile("missing.txt")
    fmt.Println(err != nil, runtime.GOOS != "")
}`,
    files: { 'version.txt': '1.4.2\n', 'hello.txt': 'hi' },
    out: 'version 1.4.2\nhello.txt 2 <nil>\nversion.txt 6 <nil>\ntrue true',
    walk: ['先在 main.go 旁建立 version.txt（內容 1.4.2）與 hello.txt（內容 hi）。', '//go:embed 與 go 之間不可有空格，且必須緊接在變數上方。', '嵌入字串仍包含檔尾換行，所以用 TrimSpace。', 'embed.FS 是唯讀的 fs.FS，可以和 os.DirFS 互換，測試也能換成 fstest.MapFS。'],
    traps: [['嵌入 ../templates', '只能嵌入 package 目錄內的檔案。把資源移到該 package 之下，或在資源所在處建立一個小 package。'], ['嵌入含有密鑰的 .env', '任何人取得執行檔都能讀出。祕密要在執行時由環境提供。']],
    task: ['寫出嵌入 static 目錄的宣告：變數名 assets、型別 embed.FS。', c`//go:embed static
var assets embed.FS`, ['//go:embed static', 'var assets embed.FS'], '註解的 // 與 go:embed 之間不能有空格。'],
    taskNoRun: true,
    quiz: ['修改被嵌入的檔案後，正在執行的程式會怎樣？', ['立即更新', '仍用舊內容，需要重新編譯', '自動重啟', '發生錯誤'], 1, '內容在編譯時就固定在執行檔內。'],
    test: { cases: ['存在的檔案應讀到正確內容。', '空檔案應成功讀取，並得到空內容而不是錯誤。', '不存在的檔案應回傳 fs.ErrNotExist。'], code: c`package main

import (
    "errors"
    "io/fs"
    "testing"
    "testing/fstest"
)

func render(files fs.FS, name string) (string, error) {
    data, err := fs.ReadFile(files, "pages/"+name+".html")
    return string(data), err
}

func TestRender(t *testing.T) {
    files := fstest.MapFS{
        "pages/home.html":  {Data: []byte("<h1>Home</h1>")},
        "pages/empty.html": {Data: nil},
    }
    if got, err := render(files, "home"); got != "<h1>Home</h1>" || err != nil {
        t.Errorf("home: %q, %v", got, err)
    }
    if got, err := render(files, "empty"); got != "" || err != nil {
        t.Errorf("empty: %q, %v", got, err)
    }
    if _, err := render(files, "missing"); !errors.Is(err, fs.ErrNotExist) {
        t.Errorf("missing: %v", err)
    }
    if _, err := render(files, "../../etc/passwd"); err == nil {
        t.Errorf("path traversal was accepted")
    }
}`, debug: 'pattern no matching files 表示路徑錯誤，或只比對到以 . 與 _ 開頭而被略過的檔案；要包含它們可用 all: 前綴。檔案沒被編譯時，用 go list -f "{{.GoFiles}} {{.IgnoredGoFiles}}" 查看是否被 build tag 排除。', quiz: ['函式接收 fs.FS 而不是 embed.FS，有什麼好處？', ['執行檔更小', '測試時可換成記憶體中的 MapFS', '可以寫入檔案', '不需要編譯'], 1, '依賴介面後，正式、開發與測試可以使用不同來源。'] }
  },
  'testing-doubles': {
    why: '測試替身用來取代慢、不穩定或難以重現的依賴，例如時間、網路、寄信。常見三種：stub 回傳固定值；spy 記錄被怎麼呼叫；fake 是簡化但可運作的實作，例如記憶體版資料庫。Go 的小介面讓你手寫幾行就能完成，多半不需要 mock 框架。\n\n優先驗證結果，而不是驗證「呼叫了哪些內部函式」，後者會讓重構時大量測試無故失敗。共用的檢查抽成輔助函式並呼叫 t.Helper()，失敗訊息才會指向真正的測試行；清理工作交給 t.Cleanup。',
    code: c`package main

import (
    "errors"
    "fmt"
    "time"
)

type Mailer interface{ Send(to, text string) error }

type Reminder struct {
    mailer Mailer
    now    func() time.Time
}

func (r Reminder) Remind(to string, due time.Time) (bool, error) {
    if due.Sub(r.now()) > 24*time.Hour {
        return false, nil
    }
    if err := r.mailer.Send(to, "due soon"); err != nil {
        return false, fmt.Errorf("remind %s: %w", to, err)
    }
    return true, nil
}

type spyMailer struct {
    sent []string
    err  error
}

func (s *spyMailer) Send(to, text string) error {
    s.sent = append(s.sent, to)
    return s.err
}

func main() {
    today := time.Date(2026, 9, 1, 8, 0, 0, 0, time.UTC)
    spy := &spyMailer{}
    r := Reminder{mailer: spy, now: func() time.Time { return today }}
    fmt.Println(r.Remind("amy", today.Add(3*time.Hour)))
    fmt.Println(r.Remind("bob", today.Add(72*time.Hour)))
    fmt.Println(spy.sent)
    spy.err = errors.New("smtp down")
    fmt.Println(r.Remind("cat", today))
}`,
    out: 'true <nil>\nfalse <nil>\n[amy]\nfalse remind cat: smtp down',
    walk: ['時間以函式欄位注入，正式程式傳 time.Now，測試則傳固定時間。', 'spy 同時能記錄呼叫並模擬失敗。', 'Bob 還有三天，因此沒有寄信，用 sent 就能驗證。', '例子放在 main 方便執行；實際專案把 spyMailer 放進 _test.go。'],
    traps: [['替整個資料庫套件的每個方法寫 mock', '測試只驗證了 mock 自己。改以記憶體 fake，或用真正的資料庫做整合測試。'], ['測試中真的等待 24 小時的邏輯或使用 Sleep', '慢又不穩定。注入時鐘，或用 testing/synctest 控制時間。']],
    task: ['寫輔助函式 assertEqual[T comparable](t *testing.T, got, want T)，不同時回報，且失敗位置指向呼叫端。', c`func assertEqual[T comparable](t *testing.T, got, want T) {
    t.Helper()
    if got != want {
        t.Errorf("got %v, want %v", got, want)
    }
}`, ['t.Helper()', 'got != want', 't.Errorf('], 't.Helper() 放在第一行。'],
    quiz: ['以記憶體 map 實作、可正常存取的資料庫替身稱為什麼？', ['stub', 'fake', 'spy', 'benchmark'], 1, 'fake 有真正可運作的簡化邏輯；stub 只回傳預設值。'],
    test: { cases: ['即將到期應寄出一次，且收件人正確。', '剛好 24 小時要寄，多 1 秒則不寄。', '寄信失敗時應回傳錯誤，並標示為未寄出。'], code: c`package main

import (
    "errors"
    "testing"
    "time"
)

type mailFunc func(string) error

func remind(send mailFunc, now, due time.Time, to string) (bool, error) {
    if due.Sub(now) > 24*time.Hour {
        return false, nil
    }
    if err := send(to); err != nil {
        return false, err
    }
    return true, nil
}

func assertEqual[T comparable](t *testing.T, got, want T) {
    t.Helper()
    if got != want {
        t.Errorf("got %v, want %v", got, want)
    }
}

func TestRemind(t *testing.T) {
    now := time.Date(2026, 9, 1, 0, 0, 0, 0, time.UTC)
    var sent []string
    send := func(to string) error { sent = append(sent, to); return nil }
    ok, err := remind(send, now, now.Add(24*time.Hour), "amy")
    assertEqual(t, ok, true)
    assertEqual(t, err, nil)
    ok, _ = remind(send, now, now.Add(24*time.Hour+time.Second), "bob")
    assertEqual(t, ok, false)
    assertEqual(t, len(sent), 1)
    down := errors.New("down")
    ok, err = remind(func(string) error { return down }, now, now, "cat")
    assertEqual(t, ok, false)
    assertEqual(t, errors.Is(err, down), true)
}`, debug: '重構後大量測試失敗，但功能正常，通常是測試綁定了內部呼叫順序，應改為檢查結果。只有整批執行才失敗時，用 go test -shuffle=on 找出互相影響的共用狀態。', quiz: ['t.Helper() 有什麼作用？', ['加快測試', '失敗訊息顯示呼叫輔助函式的那一行', '自動產生資料', '略過測試'], 1, '否則每次失敗都指向輔助函式內部，難以定位。'] }
  },
  'fuzz-property': {
    why: '一般測試只檢查你想得到的輸入，fuzzing 則由工具不斷改造種子輸入，並依覆蓋率引導，尋找會讓程式出錯的內容。它內建於 go test：函式以 Fuzz 開頭，用 f.Add 提供種子，f.Fuzz 內檢查性質。\n\n因為不知道每個隨機輸入的正確答案，所以要檢查「永遠成立的性質」：編碼再解碼等於原值、結果長度不超過上限、任何輸入都不 panic。發現失敗時，Go 會把縮小後的輸入存到 testdata/fuzz，之後一般的 go test 也會自動重跑，成為回歸測試。',
    code: c`package main

import (
    "fmt"
    "strings"
    "unicode/utf8"
)

// 每個欄位以長度作前綴，因此內容可包含任何字元
func encode(fields []string) string {
    var b strings.Builder
    for _, field := range fields {
        fmt.Fprintf(&b, "%d:%s", len(field), field)
    }
    return b.String()
}

func decode(text string) ([]string, error) {
    var fields []string
    for text != "" {
        size, rest, ok := strings.Cut(text, ":")
        n := 0
        if !ok || size == "" || len(size) > 9 {
            return nil, fmt.Errorf("invalid length %q", size)
        }
        for _, r := range size {
            if r < '0' || r > '9' {
                return nil, fmt.Errorf("invalid length %q", size)
            }
            n = n*10 + int(r-'0')
        }
        if n > len(rest) {
            return nil, fmt.Errorf("need %d bytes, have %d", n, len(rest))
        }
        fields, text = append(fields, rest[:n]), rest[n:]
    }
    return fields, nil
}

func main() {
    packed := encode([]string{"a:b", "", "中"})
    fmt.Println(packed)
    fields, err := decode(packed)
    fmt.Printf("%q %v\n", fields, err)
    _, err = decode("99:hi")
    fmt.Println(err, utf8.ValidString(packed))
}`,
    out: '3:a:b0:3:中\n["a:b" "" "中"] <nil>\nneed 99 bytes, have 2 true',
    walk: ['以長度前綴解決「內容本身含有分隔符號」的問題。', 'decode 先限制數字長度再計算，避免整數溢位。', '宣稱的長度大於剩餘內容時立即拒絕，而不是切片越界。', 'encode 與 decode 互為反函數，正好是理想的 fuzz 性質。'],
    traps: [['在 f.Fuzz 中只呼叫函式而不檢查任何性質', '只能找到 panic。加上往返、長度上限或格式合法等檢查。'], ['刪除 testdata/fuzz 中的失敗案例', '同樣錯誤可能再次出現。修正後應連同檔案一起提交。']],
    task: ['寫 FuzzReverse：種子 "Go"，檢查 reverse(reverse(s)) 等於 s；輸入不是合法 UTF-8 時略過。', c`func FuzzReverse(f *testing.F) {
    f.Add("Go")
    f.Fuzz(func(t *testing.T, s string) {
        if !utf8.ValidString(s) {
            t.Skip()
        }
        if got := reverse(reverse(s)); got != s {
            t.Errorf("reverse twice = %q, want %q", got, s)
        }
    })
}`, ['f.Add("Go")', 'f.Fuzz(func(t *testing.T, s string)', 'reverse(reverse(s))'], '執行：go test -fuzz=FuzzReverse -fuzztime=10s。'],
    taskNoRun: true,
    quiz: ['fuzz 測試最適合檢查哪種敘述？', ['encode("a") 等於 "1:a"', '任何輸入解碼後再編碼都不應 panic 且能還原', '頁面顏色正確', '函式執行 3 次'], 1, '隨機輸入沒有預先知道的答案，因此要用普遍成立的性質。'],
    test: { cases: ['一般欄位編碼後解碼應還原。', '空欄位、含冒號與中文的內容也要能還原。', '任意隨機文字送入 decode，都只能成功或回傳錯誤，不可 panic。'], code: c`package main

import (
    "fmt"
    "strconv"
    "strings"
    "testing"
)

func encode(field string) string { return fmt.Sprintf("%d:%s", len(field), field) }

func decode(text string) (string, error) {
    size, rest, ok := strings.Cut(text, ":")
    n, err := strconv.Atoi(size)
    if !ok || err != nil || n < 0 || n != len(rest) {
        return "", fmt.Errorf("invalid input %q", text)
    }
    return rest, nil
}

func FuzzRoundTrip(f *testing.F) {
    for _, seed := range []string{"", "Go", "a:b", "中文", "-1:"} {
        f.Add(seed)
    }
    f.Fuzz(func(t *testing.T, input string) {
        got, err := decode(encode(input))
        if err != nil || got != input {
            t.Errorf("round trip of %q = %q, %v", input, got, err)
        }
        if value, err := decode(input); err == nil && len(value) >= len(input) {
            t.Errorf("decoded value is longer than input %q", input)
        }
    })
}`, debug: 'fuzz 失敗會顯示 testdata/fuzz/FuzzXxx/ 檔名與重跑指令。用 go test -run=FuzzXxx/檔名 重現，再加入印出中間值。若很久都沒有新路徑（new interesting 不增加），可提供更多樣的種子。', quiz: ['一般的 go test（不加 -fuzz）會如何處理 Fuzz 函式？', ['完全忽略', '執行種子與 testdata 中保存的案例', '執行一小時', '編譯失敗'], 1, '因此保存下來的失敗案例會自動成為回歸測試。'] }
  },
  'tcp-networking': {
    why: 'TCP 提供可靠且有順序的位元組流，但沒有「訊息」的概念：對方送兩次，你可能一次收到，也可能分成五次。因此協定必須自己定義邊界，常見做法是以換行分隔，或在前面加上長度。\n\n伺服器用 net.Listen 等待連線，每個連線以一個 goroutine 處理，Go 的執行環境會在背後使用高效的事件通知。每條連線都要設定期限，否則沒有動作的客戶端會一直佔用資源；同時限制單則訊息大小，避免對方不斷傳送而耗盡記憶體。',
    code: c`package main

import (
    "bufio"
    "errors"
    "fmt"
    "io"
    "net"
    "strings"
    "time"
)

const maxLine = 64

func readLine(r *bufio.Reader) (string, error) {
    line, err := r.ReadSlice('\n')
    if errors.Is(err, bufio.ErrBufferFull) {
        return "", errors.New("line too long")
    }
    if err != nil {
        return "", err
    }
    return strings.TrimRight(string(line), "\r\n"), nil
}

func handle(conn net.Conn) {
    defer conn.Close()
    reader := bufio.NewReaderSize(conn, maxLine)
    for {
        conn.SetDeadline(time.Now().Add(2 * time.Second))
        line, err := readLine(reader)
        if err != nil {
            if !errors.Is(err, io.EOF) {
                fmt.Fprintln(conn, "error:", err)
            }
            return
        }
        fmt.Fprintln(conn, strings.ToUpper(line))
    }
}

func main() {
    listener, err := net.Listen("tcp", "127.0.0.1:0")
    if err != nil {
        panic(err)
    }
    defer listener.Close()
    go func() {
        for {
            conn, err := listener.Accept()
            if err != nil {
                return
            }
            go handle(conn)
        }
    }()
    client, err := net.Dial("tcp", listener.Addr().String())
    if err != nil {
        panic(err)
    }
    defer client.Close()
    fmt.Fprint(client, "hel")
    fmt.Fprint(client, "lo\nping\n")
    replies := bufio.NewReader(client)
    for range 2 {
        fmt.Println(readLine(replies))
    }
    fmt.Fprint(client, strings.Repeat("x", maxLine+1))
    fmt.Println(readLine(replies))
}`,
    out: 'HELLO <nil>\nPING <nil>\nerror: line too long <nil>',
    walk: ['連接埠 0 表示由系統挑選空閒的，練習與測試都不會衝突。', 'hel 與 lo 分兩次送出，仍被正確組成一行。', '緩衝區大小即為單行上限，超過就回報並關閉連線。', '每讀一行就更新期限，閒置超過 2 秒會自動中斷。'],
    traps: [['conn.Read(buffer) 一次就當成完整訊息', '只在本機測試時剛好正確。使用 bufio 讀到分隔符號，或用 io.ReadFull 讀滿指定長度。'], ['Accept 迴圈中直接處理連線，沒有使用 goroutine', '第一個慢速客戶端會擋住所有人。每個連線交給獨立的 goroutine。']],
    task: ['寫 readFrame(r io.Reader, limit uint32) ([]byte, error)：先讀 4 位元組大端序長度，超過 limit 回傳錯誤，再讀滿內容。', c`func readFrame(r io.Reader, limit uint32) ([]byte, error) {
    var header [4]byte
    if _, err := io.ReadFull(r, header[:]); err != nil {
        return nil, err
    }
    size := binary.BigEndian.Uint32(header[:])
    if size > limit {
        return nil, fmt.Errorf("frame of %d bytes exceeds limit", size)
    }
    body := make([]byte, size)
    _, err := io.ReadFull(r, body)
    return body, err
}`, ['io.ReadFull(r, header[:])', 'binary.BigEndian.Uint32(', 'size > limit'], '一定要先檢查上限再配置記憶體。'],
    quiz: ['客戶端送了 100 位元組，伺服器一次 Read 會收到多少？', ['一定是 100', '可能是 1 到 100 之間', '一定是 0', '固定 4096'], 1, 'TCP 不保留傳送時的切割方式。'],
    test: { cases: ['完整的 frame 應讀出原內容。', '長度為 0，以及逐位元組到達的資料也要正確。', '宣稱超大長度、內容不足時都應回傳錯誤，且不可先配置大量記憶體。'], code: c`package main

import (
    "bytes"
    "encoding/binary"
    "errors"
    "fmt"
    "io"
    "testing"
    "testing/iotest"
)

func readFrame(r io.Reader, limit uint32) ([]byte, error) {
    var size uint32
    if err := binary.Read(r, binary.BigEndian, &size); err != nil {
        return nil, err
    }
    if size > limit {
        return nil, fmt.Errorf("frame too large: %d", size)
    }
    body := make([]byte, size)
    _, err := io.ReadFull(r, body)
    return body, err
}

func TestReadFrame(t *testing.T) {
    got, err := readFrame(bytes.NewReader([]byte{0, 0, 0, 2, 'h', 'i'}), 10)
    if string(got) != "hi" || err != nil {
        t.Errorf("got %q, %v", got, err)
    }
    slow := iotest.OneByteReader(bytes.NewReader([]byte{0, 0, 0, 2, 'h', 'i'}))
    if got, err := readFrame(slow, 10); string(got) != "hi" || err != nil {
        t.Errorf("slow: %q, %v", got, err)
    }
    if got, err := readFrame(bytes.NewReader(make([]byte, 4)), 10); len(got) != 0 || err != nil {
        t.Errorf("empty: %q, %v", got, err)
    }
    if _, err := readFrame(bytes.NewReader([]byte{255, 255, 255, 255}), 10); err == nil {
        t.Errorf("huge frame was accepted")
    }
    _, err = readFrame(bytes.NewReader([]byte{0, 0, 0, 5, 'h'}), 10)
    if !errors.Is(err, io.ErrUnexpectedEOF) {
        t.Errorf("truncated: %v", err)
    }
}`, debug: '用 nc 127.0.0.1 PORT 手動測試文字協定，用 tcpdump 或 Wireshark 看實際內容。連線數一直增加時，檢查每條路徑是否都 Close，並確認有設定期限。connection reset 代表對方在仍有資料時關閉。', quiz: ['為什麼要先檢查長度上限再 make？', ['make 只能用一次', '否則一個 4 位元組的封包就能要求配置 4 GB', '避免排序', '提高讀取速度'], 1, '長度來自外部，不可信任；先配置等於讓對方控制你的記憶體。'] }
  },
  'grpc-protobuf': {
    why: 'gRPC 以 .proto 檔定義服務契約，再產生各語言的用戶端與伺服器程式碼，適合內部服務互相呼叫。它使用 HTTP/2 與二進位的 Protobuf，體積小、有型別，也支援串流。對瀏覽器公開的 API，JSON over HTTP 仍較方便。\n\n相容性的關鍵是欄位編號：傳輸時只有編號與內容，沒有名稱。編號一旦使用就不能改變或重複利用，刪除欄位要用 reserved 保留。每次呼叫都應帶期限；錯誤以 codes（NotFound、InvalidArgument 等）表示，用戶端才能分辨是否值得重試。',
    code: c`// course.proto
syntax = "proto3";
package academy.v1;
option go_package = "example.com/academy/gen/academyv1";

service CourseService {
  rpc GetCourse(GetCourseRequest) returns (Course);
  rpc WatchCourses(WatchCoursesRequest) returns (stream Course);
}
message GetCourseRequest { int64 id = 1; }
message WatchCoursesRequest {}
message Course {
  int64 id = 1;
  string title = 2;
  reserved 3; // 已刪除的欄位，編號不可再用
}

// 產生程式碼
// protoc --go_out=. --go-grpc_out=. course.proto

// server.go（重點）
type server struct {
    academyv1.UnimplementedCourseServiceServer
    titles map[int64]string
}

func (s *server) GetCourse(ctx context.Context, r *academyv1.GetCourseRequest) (*academyv1.Course, error) {
    title, ok := s.titles[r.GetId()]
    if !ok {
        return nil, status.Errorf(codes.NotFound, "course %d", r.GetId())
    }
    return &academyv1.Course{Id: r.GetId(), Title: title}, nil
}

// client.go（重點）
ctx, cancel := context.WithTimeout(ctx, time.Second)
defer cancel()
course, err := client.GetCourse(ctx, &academyv1.GetCourseRequest{Id: 1})
if status.Code(err) == codes.NotFound {
    fmt.Println("找不到課程")
}`,
    noRun: true,
    out: '找不到課程',
    walk: ['package 帶有 v1，日後不相容的改版可新增 v2 並同時運作。', '嵌入 UnimplementedCourseServiceServer，新增 rpc 後舊伺服器仍能編譯。', '用 GetId() 取值，即使訊息為 nil 也安全。', '需要先安裝 protoc 與兩個 Go 外掛；產生的程式碼不要手動修改。'],
    traps: [['把 title 的編號由 2 改成 3', '新舊程式會把內容解讀到錯誤欄位。只能新增編號。'], ['直接 return err', '用戶端得到 codes.Unknown，不知能否重試。轉成明確的 status 代碼。']],
    task: ['為 Lesson 訊息寫定義：id 為 int64（編號 1）、title 為 string（編號 2）、tags 為重複字串（編號 4），並保留已刪除的編號 3。', c`message Lesson {
  int64 id = 1;
  string title = 2;
  reserved 3;
  repeated string tags = 4;
}`, ['int64 id = 1;', 'string title = 2;', 'reserved 3;', 'repeated string tags = 4;'], 'repeated 代表清單。'],
    taskNoRun: true,
    quiz: ['在 Protobuf 中，哪一項改動會破壞相容性？', ['新增編號 5 的欄位', '更改欄位名稱但編號不變', '更改既有欄位的編號', '新增一個 rpc'], 2, '二進位格式只認編號，改編號等於換了欄位。'],
    test: { cases: ['編碼後再讀取，編號與數值應還原。', '讀到不認識的欄位時應略過，舊程式才能處理新訊息。', '被截斷的資料應回傳錯誤，不可越界。'], code: c`package main

import (
    "encoding/binary"
    "errors"
    "testing"
)

// 以標準庫模擬 Protobuf 的 varint 欄位：tag = 編號<<3，後面接數值
func appendField(b []byte, number, value uint64) []byte {
    return binary.AppendUvarint(binary.AppendUvarint(b, number<<3), value)
}

func readField(b []byte, want uint64) (value uint64, found bool, err error) {
    for len(b) > 0 {
        tag, n := binary.Uvarint(b)
        if n <= 0 {
            return 0, false, errors.New("bad tag")
        }
        v, m := binary.Uvarint(b[n:])
        if m <= 0 {
            return 0, false, errors.New("truncated value")
        }
        if tag>>3 == want {
            value, found = v, true
        }
        b = b[n+m:]
    }
    return value, found, nil
}

func TestFields(t *testing.T) {
    message := appendField(appendField(nil, 1, 300), 9, 7)
    if v, ok, err := readField(message, 1); v != 300 || !ok || err != nil {
        t.Errorf("field 1 = %d, %v, %v", v, ok, err)
    }
    if _, ok, err := readField(message, 2); ok || err != nil {
        t.Errorf("unknown fields must be skipped: %v, %v", ok, err)
    }
    if _, _, err := readField(message[:2], 1); err == nil {
        t.Errorf("truncated message was accepted")
    }
}`, debug: '用 grpcurl -plaintext localhost:50051 list 查看服務（需開啟 reflection）。Unavailable 多為連線或位址問題，DeadlineExceeded 是超時，Unimplemented 則常是兩端 proto 版本不同。欄位值跑掉時，比對兩邊的欄位編號。', quiz: ['新版伺服器多回傳一個欄位，舊用戶端會怎樣？', ['當機', '略過不認識的編號並正常運作', '拒絕整個訊息', '自動更新'], 1, '這就是只新增編號能保持相容的原因。'] }
  },
  'sql-transactions': {
    why: 'sql.DB 不是單一連線，而是可並行使用的連線池，整個程式共用一個即可。要設定連線上限與存活時間，避免耗盡資料庫。查詢一律使用參數（? 或 $1），由驅動程式分開傳遞，才能防止 SQL 注入。\n\n交易保證一組變更全部成功或全部取消，典型例子是轉帳。開始後立刻 defer tx.Rollback()：若已 Commit，它不會有作用；若中途 return，就會自動取消。交易內的所有查詢都必須透過 tx 執行，用到 db 就會跑到另一條連線，不受交易保護。',
    code: c`package main

import (
    "context"
    "database/sql"
    "errors"
    "fmt"

    _ "modernc.org/sqlite"
)

var ErrInsufficient = errors.New("insufficient balance")

func transfer(ctx context.Context, db *sql.DB, from, to string, amount int) error {
    tx, err := db.BeginTx(ctx, nil)
    if err != nil {
        return err
    }
    defer tx.Rollback()
    result, err := tx.ExecContext(ctx,
        "UPDATE accounts SET balance = balance - ? WHERE name = ? AND balance >= ?", amount, from, amount)
    if err != nil {
        return fmt.Errorf("debit: %w", err)
    }
    if n, err := result.RowsAffected(); err != nil || n != 1 {
        return errors.Join(ErrInsufficient, err)
    }
    result, err = tx.ExecContext(ctx, "UPDATE accounts SET balance = balance + ? WHERE name = ?", amount, to)
    if err != nil {
        return fmt.Errorf("credit: %w", err)
    }
    if n, _ := result.RowsAffected(); n != 1 {
        return fmt.Errorf("account %s not found", to)
    }
    return tx.Commit()
}

func balance(db *sql.DB, name string) (amount int) {
    if err := db.QueryRow("SELECT balance FROM accounts WHERE name = ?", name).Scan(&amount); err != nil {
        return -1
    }
    return amount
}

func main() {
    db, err := sql.Open("sqlite", ":memory:")
    if err != nil {
        panic(err)
    }
    defer db.Close()
    db.SetMaxOpenConns(1)
    if _, err := db.Exec("CREATE TABLE accounts(name TEXT PRIMARY KEY, balance INT); INSERT INTO accounts VALUES ('amy', 100), ('bob', 0)"); err != nil {
        panic(err)
    }
    ctx := context.Background()
    fmt.Println(transfer(ctx, db, "amy", "bob", 30), balance(db, "amy"), balance(db, "bob"))
    fmt.Println(transfer(ctx, db, "amy", "bob", 500), balance(db, "amy"))
    fmt.Println(transfer(ctx, db, "amy", "zoe", 10), balance(db, "amy"))
}`,
    out: '<nil> 70 30\ninsufficient balance 70\naccount zoe not found 70',
    walk: ['練習使用純 Go 的 SQLite：go get modernc.org/sqlite，不需安裝資料庫。', '扣款條件寫在 WHERE 內，檢查與更新是同一個原子動作。', '收款帳戶不存在時已經扣了款，但 Rollback 會還原，餘額仍是 70。', ':memory: 每條連線都是獨立資料庫，因此限制為一條連線。'],
    traps: [['"SELECT ... WHERE name = \'" + name + "\'"', '輸入可改變 SQL 內容。一律使用參數。'], ['Query 之後忘記 rows.Close() 與檢查 rows.Err()', '連線不會歸還，最後整個服務卡住。立即 defer rows.Close()，迴圈後檢查 Err。']],
    task: ['寫 findTitle(ctx context.Context, db *sql.DB, id int64) (string, error)：查無資料時回傳 ErrNotFound（已宣告）。', c`func findTitle(ctx context.Context, db *sql.DB, id int64) (string, error) {
    var title string
    err := db.QueryRowContext(ctx, "SELECT title FROM courses WHERE id = ?", id).Scan(&title)
    if errors.Is(err, sql.ErrNoRows) {
        return "", ErrNotFound
    }
    return title, err
}`, ['QueryRowContext(ctx', 'WHERE id = ?', 'errors.Is(err, sql.ErrNoRows)'], '把 sql.ErrNoRows 轉成自己的錯誤，上層就不必認識 database/sql。'],
    taskPre: 'var ErrNotFound = errors.New("not found")',
    quiz: ['交易已成功 Commit 後，defer 的 Rollback 會怎樣？', ['撤銷已提交的資料', '回傳 ErrTxDone，沒有任何影響', '造成 panic', '再次 Commit'], 1, '因此可以安心地在開始交易後立即 defer。'],
    test: { cases: ['正常轉帳後雙方餘額正確，總額不變。', '剛好轉出全部餘額應成功，餘額變成 0。', '餘額不足或第二步失敗時，兩邊都必須維持原狀。'], code: c`package main

import (
    "database/sql"
    "errors"
    "testing"

    _ "modernc.org/sqlite"
)

func move(db *sql.DB, from, to string, amount int) error {
    tx, err := db.Begin()
    if err != nil {
        return err
    }
    defer tx.Rollback()
    for _, step := range []struct {
        name  string
        delta int
    }{{from, -amount}, {to, amount}} {
        r, err := tx.Exec("UPDATE a SET n = n + ? WHERE name = ? AND n + ? >= 0", step.delta, step.name, step.delta)
        if err != nil {
            return err
        }
        if count, _ := r.RowsAffected(); count != 1 {
            return errors.New("rejected " + step.name)
        }
    }
    return tx.Commit()
}

func TestMove(t *testing.T) {
    db, err := sql.Open("sqlite", ":memory:")
    if err != nil {
        t.Fatal(err)
    }
    t.Cleanup(func() { db.Close() })
    db.SetMaxOpenConns(1)
    if _, err := db.Exec("CREATE TABLE a(name TEXT, n INT); INSERT INTO a VALUES ('x', 100), ('y', 0)"); err != nil {
        t.Fatal(err)
    }
    tests := []struct {
        to     string
        amount int
        ok     bool
        x, y   int
    }{{"y", 30, true, 70, 30}, {"y", 71, false, 70, 30}, {"nobody", 10, false, 70, 30}, {"y", 70, true, 0, 100}}
    for _, tt := range tests {
        err := move(db, "x", tt.to, tt.amount)
        var x, y int
        if scan := db.QueryRow("SELECT (SELECT n FROM a WHERE name='x'), (SELECT n FROM a WHERE name='y')").Scan(&x, &y); scan != nil {
            t.Fatal(scan)
        }
        if (err == nil) != tt.ok || x != tt.x || y != tt.y {
            t.Errorf("move %d to %s: err = %v, x = %d, y = %d", tt.amount, tt.to, err, x, y)
        }
    }
}`, debug: '服務卡在等待連線時，印出 db.Stats() 看 InUse 與 WaitCount；InUse 一直等於上限代表有 Rows 或交易沒關閉。converting NULL to string 則表示欄位可為空，要用 sql.NullString 或指標接收。', quiz: ['為什麼測試要特別讓第二步失敗？', ['比較容易撰寫', '驗證第一步的扣款真的被還原', '讓資料庫當機', '測試連線速度'], 1, '交易的價值就在部分失敗時，只測成功看不出是否有交易保護。'] }
  },
  'repository-migrations': {
    why: 'repository 把資料存取集中在一處，讓業務邏輯只認識「依 id 取得課程」這類動作，而不是 SQL。介面由使用它的服務定義，只包含需要的方法，測試時就能換成記憶體版本。不要為每張表機械式地產生一整套 CRUD。\n\nmigration 是有版本順序的資料庫變更，記錄已執行到哪一版，每個版本只執行一次。上線時新舊程式會同時存在一段時間，因此要分階段：先新增可為空的欄位，部署會寫入新欄位的程式，回填舊資料，最後才加上限制或刪除舊欄位。已執行過的檔案不可修改，要另寫新的版本。',
    code: c`package main

import (
    "database/sql"
    "fmt"

    _ "modernc.org/sqlite"
)

var migrations = []string{
    "CREATE TABLE courses(id INTEGER PRIMARY KEY, title TEXT NOT NULL)",
    "ALTER TABLE courses ADD COLUMN summary TEXT",
    "UPDATE courses SET summary = title WHERE summary IS NULL",
}

func migrate(db *sql.DB, steps []string) (applied int, err error) {
    var version int
    if err := db.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
        return 0, err
    }
    for i := version; i < len(steps); i++ {
        tx, err := db.Begin()
        if err != nil {
            return applied, err
        }
        if _, err := tx.Exec(steps[i]); err == nil {
            _, err = tx.Exec(fmt.Sprintf("PRAGMA user_version = %d", i+1))
        }
        if err != nil {
            tx.Rollback()
            return applied, fmt.Errorf("migration %d: %w", i+1, err)
        }
        if err := tx.Commit(); err != nil {
            return applied, err
        }
        applied++
    }
    return applied, nil
}

func main() {
    db, err := sql.Open("sqlite", ":memory:")
    if err != nil {
        panic(err)
    }
    defer db.Close()
    db.SetMaxOpenConns(1)
    fmt.Println(migrate(db, migrations[:1]))
    if _, err := db.Exec("INSERT INTO courses(title) VALUES ('Go')"); err != nil {
        panic(err)
    }
    fmt.Println(migrate(db, migrations))
    fmt.Println(migrate(db, migrations))
    var summary string
    fmt.Println(db.QueryRow("SELECT summary FROM courses").Scan(&summary), summary)
}`,
    out: '1 <nil>\n2 <nil>\n0 <nil>\n<nil> Go',
    walk: ['user_version 是 SQLite 內建的版本欄位；其他資料庫通常建立 schema_migrations 表。', '每一步與版本更新在同一個交易，不會出現「做了一半」的狀態。', '第三次執行沒有新步驟，因此套用 0 個，重複執行是安全的。', '多台伺服器同時啟動時，還需要資料庫鎖，建議使用 goose 或 golang-migrate 這類工具。'],
    traps: [['修改已在正式環境執行過的 migration', '各環境的結構會不一致。永遠新增下一個版本。'], ['同一次部署就把欄位改名', '舊版程式仍在執行，會立即出錯。採新增、雙寫、回填、切換、刪除的步驟。']],
    task: ['定義介面 CourseReader：方法 FindCourse(ctx context.Context, id int64) (Course, error)；並寫 title(ctx, reader, id) 回傳課程標題。', c`type CourseReader interface {
    FindCourse(ctx context.Context, id int64) (Course, error)
}

func title(ctx context.Context, reader CourseReader, id int64) (string, error) {
    course, err := reader.FindCourse(ctx, id)
    if err != nil {
        return "", fmt.Errorf("load title: %w", err)
    }
    return course.Title, nil
}`, ['type CourseReader interface', 'FindCourse(ctx context.Context, id int64) (Course, error)', 'reader.FindCourse(ctx, id)'], '只宣告此處真正需要的一個方法。'],
    taskPre: 'type Course struct { ID int64; Title string }',
    quiz: ['要在大型正式資料表加入必填欄位，第一步應該是什麼？', ['直接加上 NOT NULL', '先加入可為 NULL 的欄位', '刪除整張表', '停止所有服務一天'], 1, '先相容新舊程式，再回填，最後才加上限制。'],
    test: { cases: ['從空資料庫執行，應依序套用全部版本。', '重複執行應套用 0 個，資料不變。', '其中一步語法錯誤時，版本應停在前一步，修正後可繼續。'], code: c`package main

import (
    "errors"
    "testing"
)

type database struct {
    version int
    applied []string
}

func migrate(db *database, steps []func(*database) error) error {
    for i := db.version; i < len(steps); i++ {
        backup := append([]string(nil), db.applied...)
        if err := steps[i](db); err != nil {
            db.applied = backup
            return err
        }
        db.version = i + 1
    }
    return nil
}

func step(name string, err error) func(*database) error {
    return func(db *database) error {
        db.applied = append(db.applied, name)
        return err
    }
}

func TestMigrate(t *testing.T) {
    db := &database{}
    broken := errors.New("syntax error")
    err := migrate(db, []func(*database) error{step("create", nil), step("alter", broken), step("fill", nil)})
    if !errors.Is(err, broken) || db.version != 1 || len(db.applied) != 1 {
        t.Errorf("after failure: %+v, %v", db, err)
    }
    fixed := []func(*database) error{step("create", nil), step("alter", nil), step("fill", nil)}
    for range 2 {
        if err := migrate(db, fixed); err != nil || db.version != 3 || len(db.applied) != 3 {
            t.Errorf("after fix: %+v, %v", db, err)
        }
    }
}`, debug: '部署時 migration 失敗，先查看版本表記錄到哪一步，並比對實際結構。有些資料庫（如 MySQL）的 DDL 不能回滾，可能留下部分變更，需手動核對。上線前以正式資料的複本演練並記錄耗時。', quiz: ['為什麼 migration 要能安全地重複執行？', ['每次啟動或部署都可能再執行一次', '讓資料庫變大', '可以省略備份', 'SQL 規定'], 0, '版本紀錄讓已完成的步驟被略過，重新部署才不會出錯。'] }
  }
};
