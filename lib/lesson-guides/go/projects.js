import { goCode as c } from '../code.js';

export default {
  'cli-project': {
    why: '這個專案要做待辦事項工具：todo add 標題、todo done 編號、todo list。把程式分成三部分：run 解析參數並決定動作、純函式處理任務規則、Store 負責讀寫 JSON。main 只有一行 os.Exit(run(...))，其餘都能測試。\n\nrun 接收參數與輸出目標（io.Writer），回傳結束碼，因此測試不用真的啟動程式。建議順序：先寫任務規則與測試，再做記憶體 Store 與指令，最後加入檔案儲存，並用暫存檔加 rename 避免寫到一半損壞。每一步完成後都應該能執行。',
    code: c`package main

import (
    "errors"
    "fmt"
    "io"
    "os"
    "strconv"
    "strings"
)

type Task struct {
    ID    int
    Title string
    Done  bool
}

type List struct{ tasks []Task }

func (l *List) Add(title string) (Task, error) {
    title = strings.TrimSpace(title)
    if title == "" {
        return Task{}, errors.New("title is required")
    }
    task := Task{ID: len(l.tasks) + 1, Title: title}
    l.tasks = append(l.tasks, task)
    return task, nil
}

func (l *List) Complete(id int) error {
    for i := range l.tasks {
        if l.tasks[i].ID == id {
            l.tasks[i].Done = true
            return nil
        }
    }
    return fmt.Errorf("task %d not found", id)
}

func run(list *List, args []string, out, errOut io.Writer) int {
    err := errors.New("usage: todo add TITLE | done ID | list")
    switch {
    case len(args) >= 2 && args[0] == "add":
        var task Task
        if task, err = list.Add(strings.Join(args[1:], " ")); err == nil {
            fmt.Fprintf(out, "added %d\n", task.ID)
        }
    case len(args) == 2 && args[0] == "done":
        var id int
        if id, err = strconv.Atoi(args[1]); err == nil {
            err = list.Complete(id)
        }
    case len(args) == 1 && args[0] == "list":
        err = nil
        for _, t := range list.tasks {
            mark := map[bool]string{true: "x", false: " "}[t.Done]
            fmt.Fprintf(out, "[%s] %d %s\n", mark, t.ID, t.Title)
        }
    }
    if err != nil {
        fmt.Fprintln(errOut, "todo:", err)
        return 1
    }
    return 0
}

func main() {
    list := &List{}
    for _, line := range []string{"add read Go", "add write tests", "done 1", "list", "done 9"} {
        if code := run(list, strings.Fields(line), os.Stdout, os.Stdout); code != 0 {
            fmt.Println("exit", code)
        }
    }
}`,
    out: 'added 1\nadded 2\n[x] 1 read Go\n[ ] 2 write tests\ntodo: task 9 not found\nexit 1',
    walk: ['規則都在 List 的方法內，不涉及輸出與檔案。', 'Complete 以索引修改元素，若用 range 的值變數只會改到複本。', '示範的 main 依序執行多個指令；正式版改為 os.Exit(run(list, os.Args[1:], os.Stdout, os.Stderr))。', '下一步：用 json.MarshalIndent 儲存 tasks，啟動時讀回，檔案不存在視為空清單。'],
    traps: [['以 len(tasks)+1 當編號，又允許刪除', '刪除後會產生重複編號。加入刪除功能時，改存「下一個編號」。'], ['錯誤時印出訊息卻回傳 0', '腳本會誤判為成功。失敗必須回傳非 0。']],
    task: ['寫 pending(tasks []Task) []Task，只回傳未完成的任務並保持順序。', c`func pending(tasks []Task) []Task {
    result := make([]Task, 0, len(tasks))
    for _, task := range tasks {
        if !task.Done {
            result = append(result, task)
        }
    }
    return result
}`, ['!task.Done', 'append(result, task)'], '建立新的 slice，不要改動原本的清單。'],
    taskPre: 'type Task struct { ID int; Title string; Done bool }',
    quiz: ['為什麼 run 接收 io.Writer 而不直接使用 fmt.Println？', ['fmt.Println 較慢', '測試可用 bytes.Buffer 取得輸出內容', 'os.Stdout 不能寫入', '為了支援顏色'], 1, '把輸出目標變成參數，就能在測試中檢查。'],
    test: { cases: ['新增後完成，列表應顯示已完成標記。', '標題前後空白應去除，空清單應輸出空白。', '未知指令、非數字編號、不存在的任務都應回傳 1，且不輸出到 stdout。'], code: c`package main

import (
    "bytes"
    "errors"
    "fmt"
    "io"
    "strconv"
    "testing"
)

func run(done map[int]bool, args []string, out, errOut io.Writer) int {
    err := errors.New("usage: done ID | list")
    if len(args) == 2 && args[0] == "done" {
        var id int
        if id, err = strconv.Atoi(args[1]); err == nil {
            if _, ok := done[id]; ok {
                done[id] = true
            } else {
                err = fmt.Errorf("task %d not found", id)
            }
        }
    } else if len(args) == 1 && args[0] == "list" {
        err = nil
        fmt.Fprint(out, done)
    }
    if err != nil {
        fmt.Fprintln(errOut, err)
        return 1
    }
    return 0
}

func TestRun(t *testing.T) {
    tests := []struct {
        args []string
        code int
        out  string
    }{
        {[]string{"done", "1"}, 0, ""}, {[]string{"list"}, 0, "map[1:true]"},
        {[]string{"done", "9"}, 1, ""}, {[]string{"done", "x"}, 1, ""}, {nil, 1, ""}, {[]string{"fly"}, 1, ""},
    }
    done := map[int]bool{1: false}
    for _, tt := range tests {
        var out, errOut bytes.Buffer
        if code := run(done, tt.args, &out, &errOut); code != tt.code || out.String() != tt.out {
            t.Errorf("run(%v) = %d, out %q, err %q", tt.args, code, out.String(), errOut.String())
        }
        if (errOut.Len() > 0) != (tt.code != 0) {
            t.Errorf("run(%v): stderr %q does not match exit code", tt.args, errOut.String())
        }
    }
}`, debug: '用 go run . add "read Go" 時，引號由終端機處理；先印 os.Args 確認收到什麼。用 echo $? 看結束碼。資料沒有保存時，確認檔案路徑是相對於目前目錄，還是使用者設定目錄（os.UserConfigDir）。', quiz: ['為什麼要檢查「有錯誤時 stdout 是空的」？', ['stdout 不能為空', '避免錯誤文字混入管線的正常資料', '讓測試較快', '只有 Windows 需要'], 1, '其他程式會讀取 stdout，錯誤訊息應只出現在 stderr。'] }
  },
  'api-project': {
    why: '這個專案以標準庫建立課程 REST API。Go 1.22 起，ServeMux 支援方法與路徑參數，例如 "GET /courses/{id}"，小型服務不需要框架。handler 只做四件事：解析輸入、呼叫服務、把錯誤轉成狀態碼、輸出 JSON。\n\n狀態碼要準確：建立成功 201、格式錯誤 400、找不到 404、方法不對 405、資料不合規則 422。請求內容用 http.MaxBytesReader 限制大小。正式的 http.Server 必須設定讀寫逾時，並在收到終止訊號時用 Shutdown 讓進行中的請求完成。',
    code: c`package main

import (
    "encoding/json"
    "fmt"
    "net/http"
    "net/http/httptest"
    "strconv"
    "strings"
    "sync"
)

type Course struct {
    ID    int    ´json:"id"´
    Title string ´json:"title"´
}

type API struct {
    mu      sync.Mutex
    courses []Course
}

func (a *API) Routes() http.Handler {
    mux := http.NewServeMux()
    mux.HandleFunc("POST /courses", a.create)
    mux.HandleFunc("GET /courses/{id}", a.get)
    return mux
}

func reply(w http.ResponseWriter, status int, body any) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(status)
    json.NewEncoder(w).Encode(body)
}

func fail(w http.ResponseWriter, status int, message string) {
    reply(w, status, map[string]string{"error": message})
}

func (a *API) create(w http.ResponseWriter, r *http.Request) {
    var input struct{ Title string }
    if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<16)).Decode(&input); err != nil {
        fail(w, http.StatusBadRequest, "invalid JSON")
        return
    }
    if strings.TrimSpace(input.Title) == "" {
        fail(w, http.StatusUnprocessableEntity, "title is required")
        return
    }
    a.mu.Lock()
    course := Course{len(a.courses) + 1, input.Title}
    a.courses = append(a.courses, course)
    a.mu.Unlock()
    w.Header().Set("Location", fmt.Sprintf("/courses/%d", course.ID))
    reply(w, http.StatusCreated, course)
}

func (a *API) get(w http.ResponseWriter, r *http.Request) {
    id, err := strconv.Atoi(r.PathValue("id"))
    a.mu.Lock()
    defer a.mu.Unlock()
    if err != nil || id < 1 || id > len(a.courses) {
        fail(w, http.StatusNotFound, "course not found")
        return
    }
    reply(w, http.StatusOK, a.courses[id-1])
}

func main() {
    handler := (&API{}).Routes()
    for _, call := range [][3]string{
        {"POST", "/courses", ´{"title":"Go"}´}, {"GET", "/courses/1", ""}, {"GET", "/courses/9", ""},
        {"POST", "/courses", ´{"title":" "}´}, {"POST", "/courses", "{"}, {"DELETE", "/courses/1", ""},
    } {
        w := httptest.NewRecorder()
        handler.ServeHTTP(w, httptest.NewRequest(call[0], call[1], strings.NewReader(call[2])))
        fmt.Println(call[0], w.Code, strings.TrimSpace(w.Body.String()))
    }
}`,
    out: 'POST 201 {"id":1,"title":"Go"}\nGET 200 {"id":1,"title":"Go"}\nGET 404 {"error":"course not found"}\nPOST 422 {"error":"title is required"}\nPOST 400 {"error":"invalid JSON"}\nDELETE 405 Method Not Allowed',
    walk: ['路由字串同時包含方法與路徑，方法不符時自動回傳 405。', 'reply 必須先設定標頭，再 WriteHeader，最後寫內容，順序不能換。', '每個 handler 會同時在多個 goroutine 執行，共享資料要上鎖。', '啟動：&http.Server{Addr: ":8080", Handler: handler, ReadHeaderTimeout: 5 * time.Second}。', '下一步：把 courses 換成 repository，並加入分頁與登入驗證。'],
    traps: [['回傳錯誤後忘了 return', '會繼續執行並再次寫入，出現 superfluous WriteHeader。每個錯誤分支都要 return。'], ['使用 http.ListenAndServe 而不設逾時', '緩慢的連線會一直佔用資源。自行建立 http.Server 並設定 ReadHeaderTimeout。']],
    task: ['寫 health(w http.ResponseWriter, r *http.Request)：以 application/json 回傳 200 與 {"status":"ok"}。', c`func health(w http.ResponseWriter, r *http.Request) {
    w.Header().Set("Content-Type", "application/json")
    w.WriteHeader(http.StatusOK)
    fmt.Fprint(w, ´{"status":"ok"}´)
}`, ['w.Header().Set("Content-Type", "application/json")', 'http.StatusOK', '"status":"ok"'], '標頭、狀態碼、內容，依序寫出。'],
    quiz: ['JSON 格式正確，但 title 是空白，應回傳哪個狀態碼？', ['200', '404', '422', '500'], 2, '語法能解析但內容不合規則，屬於用戶端可修正的錯誤。'],
    test: { cases: ['建立後應可由回傳的 Location 讀取同一筆。', '內容剛好在大小上限內應接受。', '格式錯誤、內容過大、id 非數字都應得到 4xx，不可是 500。'], code: c`package main

import (
    "encoding/json"
    "net/http"
    "net/http/httptest"
    "strings"
    "testing"
)

func routes() http.Handler {
    titles := map[string]string{}
    mux := http.NewServeMux()
    mux.HandleFunc("POST /courses", func(w http.ResponseWriter, r *http.Request) {
        var in struct{ Title string }
        if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 64)).Decode(&in); err != nil {
            http.Error(w, "invalid", http.StatusBadRequest)
            return
        }
        titles["1"] = in.Title
        w.Header().Set("Location", "/courses/1")
        w.WriteHeader(http.StatusCreated)
    })
    mux.HandleFunc("GET /courses/{id}", func(w http.ResponseWriter, r *http.Request) {
        title, ok := titles[r.PathValue("id")]
        if !ok {
            http.NotFound(w, r)
            return
        }
        w.Write([]byte(title))
    })
    return mux
}

func call(h http.Handler, method, path, body string) *httptest.ResponseRecorder {
    w := httptest.NewRecorder()
    h.ServeHTTP(w, httptest.NewRequest(method, path, strings.NewReader(body)))
    return w
}

func TestAPI(t *testing.T) {
    h := routes()
    created := call(h, "POST", "/courses", ´{"title":"Go"}´)
    if created.Code != 201 {
        t.Fatalf("create: %d", created.Code)
    }
    if got := call(h, "GET", created.Header().Get("Location"), ""); got.Code != 200 || got.Body.String() != "Go" {
        t.Errorf("get: %d %q", got.Code, got.Body)
    }
    tests := []struct {
        method, path, body string
        want               int
    }{
        {"POST", "/courses", "{", 400}, {"POST", "/courses", ´{"title":"´ + strings.Repeat("x", 99) + ´"}´, 400},
        {"GET", "/courses/abc", "", 404}, {"PUT", "/courses/1", "", 405}, {"GET", "/nope", "", 404},
    }
    for _, tt := range tests {
        if got := call(h, tt.method, tt.path, tt.body).Code; got != tt.want {
            t.Errorf("%s %s = %d, want %d", tt.method, tt.path, got, tt.want)
        }
    }
}`, debug: '用 curl -i 觀察狀態碼與標頭，用 curl -v 看請求內容。出現 404 時檢查路由是否有多餘的斜線；405 檢查方法。內容正確但前端讀不到，多半是缺少 Content-Type 或 CORS 設定。', quiz: ['為什麼要限制請求內容大小？', ['JSON 規格要求', '避免惡意或錯誤的大型請求耗盡記憶體', '讓回應變快', '便於排序'], 1, '伺服器不能相信客戶端會自我節制。'] }
  },
  'crawler-project': {
    why: '這個專案同時檢查許多網站是否正常。逐一檢查太慢，每個網址開一個 goroutine 又可能壓垮自己或對方，因此採 worker pool：固定數量的 worker 從 jobs channel 取網址，把結果送到 results。\n\n需要考慮的細節有：每個請求各自有期限、整體可以取消、單一網址失敗不影響其他、結果要對應回原本順序。檢查時只需要狀態碼，仍要讀取並關閉 Body 才能重用連線。若要對外部網站使用，請遵守 robots.txt、限制每個網域的頻率，並標示自己的 User-Agent。',
    code: c`package main

import (
    "context"
    "fmt"
    "io"
    "net/http"
    "net/http/httptest"
    "sync"
    "time"
)

type Result struct {
    URL    string
    Status int
    Err    error
}

func check(ctx context.Context, client *http.Client, url string) Result {
    ctx, cancel := context.WithTimeout(ctx, 200*time.Millisecond)
    defer cancel()
    request, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
    if err != nil {
        return Result{URL: url, Err: err}
    }
    response, err := client.Do(request)
    if err != nil {
        return Result{URL: url, Err: err}
    }
    defer response.Body.Close()
    io.Copy(io.Discard, io.LimitReader(response.Body, 1<<16))
    return Result{URL: url, Status: response.StatusCode}
}

func checkAll(ctx context.Context, client *http.Client, urls []string, workers int) []Result {
    results := make([]Result, len(urls))
    jobs := make(chan int)
    var wg sync.WaitGroup
    for range max(1, workers) {
        wg.Add(1)
        go func() {
            defer wg.Done()
            for i := range jobs {
                results[i] = check(ctx, client, urls[i])
            }
        }()
    }
    for i := range urls {
        jobs <- i
    }
    close(jobs)
    wg.Wait()
    return results
}

func main() {
    mux := http.NewServeMux()
    mux.HandleFunc("/ok", func(w http.ResponseWriter, r *http.Request) {})
    mux.HandleFunc("/slow", func(w http.ResponseWriter, r *http.Request) { <-r.Context().Done() })
    server := httptest.NewServer(mux)
    defer server.Close()
    urls := []string{server.URL + "/ok", server.URL + "/missing", server.URL + "/slow", "::bad"}
    for i, result := range checkAll(context.Background(), server.Client(), urls, 2) {
        fmt.Println(i, result.Status, result.Err != nil)
    }
}`,
    out: '0 200 false\n1 404 false\n2 0 true\n3 0 true',
    walk: ['jobs 傳送的是索引，結果寫回相同位置，因此輸出順序固定。', 'context 取消後，剩餘工作的 check 會立即失敗，因此仍會產生完整的結果清單。', 'Body 只讀取有限的量就丟棄，讓連線能重複使用。', '404 是成功取得的回應，不是 Err；報表應把兩者分開。'],
    traps: [['任一網址失敗就回傳並結束整個檢查', '一個壞網站讓其他結果全部遺失。錯誤屬於個別結果。'], ['每個 check 都 new 一個 http.Client 與 Transport', '連線無法重用。共用傳入的 client。']],
    task: ['寫 summary(results []Result) (ok, failed int)：Err 為 nil 且狀態碼在 200～399 算成功。', c`func summary(results []Result) (ok, failed int) {
    for _, result := range results {
        if result.Err == nil && result.Status >= 200 && result.Status < 400 {
            ok++
        } else {
            failed++
        }
    }
    return ok, failed
}`, ['result.Err == nil', 'result.Status < 400', 'failed++'], '3xx 視為正常轉址，4xx 與 5xx 算失敗。'],
    taskPre: 'type Result struct { URL string; Status int; Err error }',
    quiz: ['為什麼 worker 數量要固定？', ['Go 最多只能開 8 個', '限制同時連線數，避免壓垮自己與對方', '結果才會排序', '為了省略 WaitGroup'], 1, '並行度是需要明確控制的資源。'],
    test: { cases: ['結果數量與順序應和輸入一致。', '清單為空、worker 比網址多時都應正常結束。', '記錄同時進行的最大數量，不可超過設定的 worker 數。'], code: c`package main

import (
    "sync"
    "sync/atomic"
    "testing"
    "time"
)

func mapLimited(items []int, workers int, f func(int) int) []int {
    results := make([]int, len(items))
    jobs := make(chan int)
    var wg sync.WaitGroup
    for range max(1, workers) {
        wg.Add(1)
        go func() {
            defer wg.Done()
            for i := range jobs {
                results[i] = f(items[i])
            }
        }()
    }
    for i := range items {
        jobs <- i
    }
    close(jobs)
    wg.Wait()
    return results
}

func TestMapLimited(t *testing.T) {
    var active, peak atomic.Int32
    work := func(n int) int {
        now := active.Add(1)
        defer active.Add(-1)
        for old := peak.Load(); now > old && !peak.CompareAndSwap(old, now); old = peak.Load() {
        }
        time.Sleep(time.Millisecond)
        return n * 10
    }
    items := make([]int, 30)
    for i := range items {
        items[i] = i
    }
    for i, got := range mapLimited(items, 4, work) {
        if got != i*10 {
            t.Errorf("result %d = %d", i, got)
        }
    }
    if peak.Load() > 4 {
        t.Errorf("peak concurrency %d exceeds 4", peak.Load())
    }
    if got := mapLimited(nil, 4, work); len(got) != 0 {
        t.Errorf("empty input: %v", got)
    }
    if got := mapLimited([]int{5}, 9, work); got[0] != 50 {
        t.Errorf("more workers than jobs: %v", got)
    }
}`, debug: '程式不結束時，檢查 jobs 是否有 close，以及傳送是否與接收在同一個 goroutine。大量 timeout 可能是同時連線過多，先把 worker 降到 1 測試。以錯誤類型分組統計，比逐筆看訊息更快找到規律。', quiz: ['測試量測 peak 的目的是什麼？', ['計算平均值', '證明並行上限真的有效', '測網速', '排序結果'], 1, '只檢查結果正確，無法發現限制失效。'] }
  },
  'auth-security': {
    why: '驗證（authentication）確認你是誰，授權（authorization）決定你能做什麼，兩者必須分開檢查。登入後的每個操作都要在伺服器端確認對該筆資料的權限，前端隱藏按鈕不算保護；只檢查「已登入」而沒檢查擁有者，是最常見的漏洞之一。\n\n密碼不可加密保存，要用慢速且加鹽的雜湊，例如 bcrypt 或 argon2id（golang.org/x/crypto）。登入權杖用 crypto/rand 產生，資料庫只存其 SHA-256，外洩時才無法直接使用。比較祕密值要用固定時間的 subtle.ConstantTimeCompare。Cookie 設定 HttpOnly、Secure 與 SameSite。',
    code: c`package main

import (
    "crypto/rand"
    "crypto/sha256"
    "encoding/hex"
    "errors"
    "fmt"
    "time"
)

type User struct {
    ID   int64
    Role string
}

type session struct {
    user    User
    expires time.Time
}

type Sessions struct {
    byHash map[string]session
    now    func() time.Time
}

func hash(token string) string {
    sum := sha256.Sum256([]byte(token))
    return hex.EncodeToString(sum[:])
}

func (s *Sessions) Create(user User) string {
    token := rand.Text()
    s.byHash[hash(token)] = session{user, s.now().Add(time.Hour)}
    return token
}

var ErrUnauthenticated = errors.New("login required")

func (s *Sessions) User(token string) (User, error) {
    found, ok := s.byHash[hash(token)]
    if !ok || !s.now().Before(found.expires) {
        return User{}, ErrUnauthenticated
    }
    return found.user, nil
}

func canEdit(user User, ownerID int64) bool {
    return user.ID != 0 && (user.ID == ownerID || user.Role == "admin")
}

func main() {
    now := time.Date(2026, 9, 1, 8, 0, 0, 0, time.UTC)
    sessions := &Sessions{byHash: map[string]session{}, now: func() time.Time { return now }}
    token := sessions.Create(User{ID: 7, Role: "student"})
    user, err := sessions.User(token)
    fmt.Println(len(token) >= 26, user, err)
    fmt.Println(canEdit(user, 7), canEdit(user, 8), canEdit(User{ID: 1, Role: "admin"}, 8), canEdit(User{}, 0))
    now = now.Add(time.Hour)
    _, err = sessions.User(token)
    fmt.Println(err)
}`,
    out: 'true {7 student} <nil>\ntrue false true false\nlogin required',
    walk: ['rand.Text 以密碼學安全的亂數產生權杖，絕不可用 math/rand。', '儲存的是權杖雜湊；權杖本身足夠隨機，因此用 SHA-256 即可，密碼則需要慢速雜湊。', '剛好到期就視為失效，邊界要明確。', 'canEdit 排除 ID 0，避免「未登入使用者」與「沒有擁有者的資料」互相吻合。'],
    traps: [['登入失敗時分別回覆「帳號不存在」與「密碼錯誤」', '攻擊者可以藉此找出有效帳號。使用相同訊息。'], ['從請求內容讀取 user_id 或 role 作為身分', '使用者可任意竄改。身分只能來自伺服器驗證過的 session。']],
    task: ['寫 equalSecret(got, want string) bool，用固定時間比較，且 want 為空時一律回傳 false。', c`func equalSecret(got, want string) bool {
    if want == "" {
        return false
    }
    return subtle.ConstantTimeCompare([]byte(got), []byte(want)) == 1
}`, ['want == ""', 'subtle.ConstantTimeCompare('], '忘了設定祕密時，空字串不可通過驗證。'],
    quiz: ['學生已登入，並修改網址中的 id 查看別人的成績。缺少了什麼？', ['驗證', '對該筆資料的授權檢查', 'HTTPS', '更長的密碼'], 1, '身分已確認，但沒有檢查他是否有權存取這筆資料。'],
    test: { cases: ['擁有者與管理員可以編輯。', '權杖剛好到期的那一刻應視為失效。', '其他使用者、未登入者、偽造的權杖都必須被拒絕。'], code: c`package main

import (
    "testing"
    "time"
)

type User struct {
    ID   int64
    Role string
}

func canEdit(user User, ownerID int64) bool {
    return user.ID != 0 && (user.ID == ownerID || user.Role == "admin")
}

func valid(now, expires time.Time) bool { return now.Before(expires) }

func TestCanEdit(t *testing.T) {
    tests := []struct {
        name  string
        user  User
        owner int64
        want  bool
    }{
        {"owner", User{7, "student"}, 7, true},
        {"admin", User{1, "admin"}, 7, true},
        {"other student", User{8, "student"}, 7, false},
        {"anonymous", User{}, 7, false},
        {"anonymous and ownerless", User{}, 0, false},
        {"unknown role", User{8, "Admin"}, 7, false},
    }
    for _, tt := range tests {
        if got := canEdit(tt.user, tt.owner); got != tt.want {
            t.Errorf("%s: got %v", tt.name, got)
        }
    }
}

func TestExpiry(t *testing.T) {
    end := time.Unix(1000, 0)
    if !valid(end.Add(-time.Nanosecond), end) || valid(end, end) || valid(end.Add(time.Second), end) {
        t.Errorf("expiry boundary is wrong")
    }
}`, debug: '登入後仍被要求登入時，用瀏覽器開發者工具檢查 cookie 是否有送出：Secure 需要 HTTPS，SameSite 與 Path 也會影響。權限問題記錄使用者 ID、資源 ID 與判斷結果，但不可記錄權杖或密碼。', quiz: ['權限測試中，最重要的是哪一類案例？', ['管理員能做什麼', '不該有權限的人確實被拒絕', '畫面顏色', '執行速度'], 1, '漏掉的拒絕檢查就是漏洞，正常操作反而很快會被發現。'] }
  },
  'logging-tracing': {
    why: '一個請求可能經過多個服務，要把散落的日誌串起來，必須有共同的識別碼。入口處產生 trace ID，放進 context，並透過 HTTP 標頭 traceparent 傳給下游；所有日誌自動帶上它，就能用一個編號查出完整經過。\n\n追蹤（tracing）更進一步，以 span 記錄每一段工作的開始、結束與父子關係，能看出時間花在哪個服務，標準做法是 OpenTelemetry。日誌等級要有一致定義：Error 表示需要人處理，Warn 是可自行恢復的異常，Info 是重要事件，Debug 平時關閉。',
    code: c`package main

import (
    "context"
    "errors"
    "log/slog"
    "os"
)

type traceKey struct{}

func WithTrace(ctx context.Context, id string) context.Context {
    return context.WithValue(ctx, traceKey{}, id)
}

// traceHandler 為每筆日誌自動加上 context 中的 trace_id
type traceHandler struct{ slog.Handler }

func (h traceHandler) Handle(ctx context.Context, record slog.Record) error {
    if id, ok := ctx.Value(traceKey{}).(string); ok {
        record.AddAttrs(slog.String("trace_id", id))
    }
    return h.Handler.Handle(ctx, record)
}

func (h traceHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
    return traceHandler{h.Handler.WithAttrs(attrs)}
}

type Secret string

func (Secret) LogValue() slog.Value { return slog.StringValue("[redacted]") }

func save(ctx context.Context, logger *slog.Logger, courseID int) error {
    err := errors.New("database timeout")
    logger.ErrorContext(ctx, "save failed", "course_id", courseID, "error", err)
    return err
}

func main() {
    text := slog.NewTextHandler(os.Stdout, &slog.HandlerOptions{
        ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
            if a.Key == slog.TimeKey {
                return slog.Attr{}
            }
            return a
        },
    })
    logger := slog.New(traceHandler{text}).With("service", "api")
    ctx := WithTrace(context.Background(), "abc123")
    logger.InfoContext(ctx, "login", "user_id", 7, "token", Secret("s3cret"))
    _ = save(ctx, logger, 9)
    logger.DebugContext(ctx, "not shown")
}`,
    out: 'level=INFO msg=login service=api user_id=7 token=[redacted] trace_id=abc123\nlevel=ERROR msg="save failed" service=api course_id=9 error="database timeout" trace_id=abc123',
    walk: ['context 的鍵使用私有型別 traceKey，不會與其他 package 衝突。', '必須使用 InfoContext 這類帶 ctx 的方法，handler 才拿得到 trace ID。', 'WithAttrs 要重新包裝，否則呼叫 With 之後就失去自動加入的功能。', 'Secret 實作 LogValue，即使不小心記錄也只會出現 [redacted]。'],
    traps: [['每一層都記錄同一個錯誤再回傳', '一次失敗出現五筆 Error。只在最外層記錄。'], ['把整個請求內容寫進日誌', '可能包含密碼與個資，也會大幅增加成本。只挑需要的欄位。']],
    task: ['寫 traceID(ctx context.Context) string：從 traceKey{} 取出字串，沒有時回傳 "unknown"。', c`func traceID(ctx context.Context) string {
    if id, ok := ctx.Value(traceKey{}).(string); ok && id != "" {
        return id
    }
    return "unknown"
}`, ['ctx.Value(traceKey{}).(string)', 'return "unknown"'], '型別斷言要用兩個回傳值的形式，才不會 panic。'],
    taskPre: 'type traceKey struct{}',
    quiz: ['跨三個服務追查一次失敗的請求，最需要什麼？', ['更長的錯誤訊息', '一路傳遞的共同 trace ID', '每個服務使用相同語言', '關閉快取'], 1, '有共同識別碼才能把各服務的日誌關聯起來。'],
    test: { cases: ['有 trace ID 的 context，日誌應帶有該欄位。', '沒有 trace ID 時仍能正常記錄，不可 panic。', '敏感值絕不可出現在輸出中。'], code: c`package main

import (
    "bytes"
    "context"
    "log/slog"
    "strings"
    "testing"
)

type key struct{}

type traced struct{ slog.Handler }

func (h traced) Handle(ctx context.Context, r slog.Record) error {
    if id, ok := ctx.Value(key{}).(string); ok {
        r.AddAttrs(slog.String("trace_id", id))
    }
    return h.Handler.Handle(ctx, r)
}

type Secret string

func (Secret) LogValue() slog.Value { return slog.StringValue("[redacted]") }

func TestLogging(t *testing.T) {
    var out bytes.Buffer
    logger := slog.New(traced{slog.NewTextHandler(&out, nil)})
    logger.InfoContext(context.WithValue(t.Context(), key{}, "abc"), "login", "token", Secret("hunter2"))
    if !strings.Contains(out.String(), "trace_id=abc") {
        t.Errorf("missing trace id: %s", &out)
    }
    if strings.Contains(out.String(), "hunter2") {
        t.Errorf("secret leaked: %s", &out)
    }
    out.Reset()
    logger.InfoContext(t.Context(), "background")
    if strings.Contains(out.String(), "trace_id") || !strings.Contains(out.String(), "background") {
        t.Errorf("unexpected log: %s", &out)
    }
}`, debug: '某些日誌缺少 trace ID 時，檢查是否用了 logger.Info 而非 InfoContext，或在 goroutine 中改用 context.Background()。追蹤圖斷成兩段則代表下游沒有收到標頭，檢查 HTTP client 是否注入 traceparent。', quiz: ['用字串 "trace" 當 context 鍵有什麼風險？', ['太長', '可能與其他 package 使用相同鍵而互相覆蓋', '不能存字串', '會變慢'], 1, '私有型別只有自己的 package 能建立，因此不會衝突。'] }
  },
  'config-secrets': {
    why: '同一份程式要在開發、測試、正式環境執行，差異應由外部設定提供，通常是環境變數。啟動時一次讀取並驗證全部設定，有問題就立刻結束並列出所有錯誤，不要等到半夜才在某個請求中發現少了密碼。\n\n讀取後把設定放進有型別的 struct，再傳給需要的元件，不要在各處呼叫 os.Getenv。祕密值（密碼、API 金鑰）應由祕密管理服務或部署平台注入，不可進入 Git、映像檔或日誌；一旦曾經提交，就必須視為外洩並更換，只刪除檔案沒有用，因為歷史紀錄仍在。',
    code: c`package main

import (
    "errors"
    "fmt"
    "strconv"
    "time"
)

type Secret string

func (Secret) String() string   { return "[redacted]" }
func (Secret) GoString() string { return "[redacted]" }

type Config struct {
    Port     int
    Timeout  time.Duration
    Database Secret
}

func Load(getenv func(string) string) (Config, error) {
    config := Config{Port: 8080, Timeout: 5 * time.Second}
    var problems []error
    if text := getenv("PORT"); text != "" {
        port, err := strconv.Atoi(text)
        if err != nil || port < 1 || port > 65535 {
            problems = append(problems, fmt.Errorf("PORT %q must be 1-65535", text))
        }
        config.Port = port
    }
    if text := getenv("TIMEOUT"); text != "" {
        timeout, err := time.ParseDuration(text)
        if err != nil || timeout <= 0 {
            problems = append(problems, fmt.Errorf("TIMEOUT %q must be like 5s", text))
        }
        config.Timeout = timeout
    }
    config.Database = Secret(getenv("DATABASE_URL"))
    if config.Database == "" {
        problems = append(problems, errors.New("DATABASE_URL is required"))
    }
    if err := errors.Join(problems...); err != nil {
        return Config{}, err
    }
    return config, nil
}

func main() {
    env := map[string]string{"DATABASE_URL": "postgres://user:pw@db/app", "TIMEOUT": "2s"}
    get := func(key string) string { return env[key] }
    config, err := Load(get)
    fmt.Printf("%+v %v\n", config, err)
    env = map[string]string{"PORT": "99999", "TIMEOUT": "soon"}
    _, err = Load(get)
    fmt.Println(err)
}`,
    out: '{Port:8080 Timeout:2s Database:[redacted]} <nil>\nPORT "99999" must be 1-65535\nTIMEOUT "soon" must be like 5s\nDATABASE_URL is required',
    walk: ['Load 接收 getenv 函式，正式環境傳入 os.Getenv，測試則用 map。', '收集全部問題後一次回報，使用者不必改一個、重啟、再發現下一個。', 'Secret 的 String 讓 %v 與 %+v 都不會印出內容。', '錯誤訊息包含變數名稱與正確格式，但祕密的值不可放進訊息。'],
    traps: [['設定錯誤時默默使用預設值', '打錯字的 TIMEOUT 會讓系統以錯誤行為運作。有提供但不合法就必須失敗。'], ['把 .env 提交到 Git', '所有能讀取專案的人都得到密碼。加入 .gitignore，並提供不含真值的 .env.example。']],
    task: ['寫 validPort(port int) error，合法範圍 1～65535，否則回傳包含該數字的錯誤。', c`func validPort(port int) error {
    if port < 1 || port > 65535 {
        return fmt.Errorf("port %d is out of range 1-65535", port)
    }
    return nil
}`, ['port < 1 || port > 65535', 'fmt.Errorf(', '%d'], '訊息中包含實際值，才容易修正。'],
    quiz: ['發現 API 金鑰曾經提交到 Git，第一步應做什麼？', ['刪除檔案再提交', '撤銷並更換金鑰', '把專案改成私有', '改檔名'], 1, '歷史紀錄與複本都還在，必須讓舊金鑰失效。'],
    test: { cases: ['只提供必要設定時，其餘應使用預設值。', '連接埠 1 與 65535 應接受。', '多個錯誤應一次列出，且訊息不可包含祕密內容。'], code: c`package main

import (
    "errors"
    "fmt"
    "strconv"
    "strings"
    "testing"
)

type Secret string

func (Secret) String() string { return "[redacted]" }

type Config struct {
    Port int
    Key  Secret
}

func Load(env map[string]string) (Config, error) {
    config := Config{Port: 8080, Key: Secret(env["KEY"])}
    var problems []error
    if text, ok := env["PORT"]; ok {
        port, err := strconv.Atoi(text)
        if err != nil || port < 1 || port > 65535 {
            problems = append(problems, fmt.Errorf("invalid PORT %q", text))
        }
        config.Port = port
    }
    if len(config.Key) < 8 {
        problems = append(problems, errors.New("KEY must have at least 8 characters"))
    }
    return config, errors.Join(problems...)
}

func TestLoad(t *testing.T) {
    config, err := Load(map[string]string{"KEY": "12345678"})
    if err != nil || config.Port != 8080 {
        t.Errorf("defaults: %+v, %v", config, err)
    }
    if strings.Contains(fmt.Sprintf("%v %+v", config, config), "12345678") {
        t.Errorf("secret is visible when printed")
    }
    for port, ok := range map[string]bool{"1": true, "65535": true, "0": false, "65536": false, "": false} {
        if _, err := Load(map[string]string{"KEY": "12345678", "PORT": port}); (err == nil) != ok {
            t.Errorf("PORT %q: err = %v", port, err)
        }
    }
    _, err = Load(map[string]string{"PORT": "x", "KEY": "short"})
    if err == nil || !strings.Contains(err.Error(), "PORT") || !strings.Contains(err.Error(), "KEY") {
        t.Errorf("not all problems were reported: %v", err)
    }
    if strings.Contains(err.Error(), "short") {
        t.Errorf("error message contains the secret")
    }
}`, debug: '設定沒有生效時，啟動時印出設定來源與非祕密值。常見原因：變數只在另一個終端機設定、容器沒有傳入、值的前後有空白或引號。用 %q 印出就能看見多餘字元。', quiz: ['PORT 有提供但格式錯誤，應如何處理？', ['使用預設值', '啟動失敗並說明原因', '忽略', '隨機選一個'], 1, '使用者明確想設定卻寫錯，默默忽略只會讓問題更難發現。'] }
  },
  'container-deploy': {
    why: 'Go 能編譯成不依賴系統函式庫的單一執行檔，因此很適合小型容器。多階段 Dockerfile 先在含工具鏈的映像中編譯，再把執行檔複製到幾乎空白的映像，體積小、可被攻擊的東西也少，並以非 root 使用者執行。\n\n部署時平台會先送出 SIGTERM，等待一段時間才強制終止。程式要接住訊號、停止接收新請求、等待進行中的工作完成，稱為優雅關閉。健康檢查分兩種：liveness 表示程式還活著，失敗就重啟；readiness 表示可以接流量，資料庫斷線時應回報未就緒，而不是被不斷重啟。',
    code: c`// Dockerfile
// FROM golang:1.25 AS build
// WORKDIR /src
// COPY go.mod go.sum ./
// RUN go mod download
// COPY . .
// RUN CGO_ENABLED=0 go build -trimpath -o /app ./cmd/server
//
// FROM gcr.io/distroless/static:nonroot
// COPY --from=build /app /app
// ENTRYPOINT ["/app"]
package main

import (
    "context"
    "errors"
    "fmt"
    "io"
    "net"
    "net/http"
    "os/signal"
    "syscall"
    "time"
)

func serve(ctx context.Context, listener net.Listener, handler http.Handler) error {
    server := &http.Server{Handler: handler, ReadHeaderTimeout: 5 * time.Second}
    failed := make(chan error, 1)
    go func() { failed <- server.Serve(listener) }()
    select {
    case err := <-failed:
        return err
    case <-ctx.Done():
    }
    grace, cancel := context.WithTimeout(context.Background(), 5*time.Second)
    defer cancel()
    if err := server.Shutdown(grace); err != nil {
        return fmt.Errorf("shutdown: %w", err)
    }
    if err := <-failed; !errors.Is(err, http.ErrServerClosed) {
        return err
    }
    return nil
}

func main() {
    ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
    defer stop()
    listener, err := net.Listen("tcp", "127.0.0.1:0")
    if err != nil {
        panic(err)
    }
    started := make(chan struct{})
    handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        close(started)
        time.Sleep(50 * time.Millisecond)
        fmt.Fprint(w, "finished")
    })
    reply := make(chan string, 1)
    go func() {
        response, err := http.Get("http://" + listener.Addr().String())
        if err != nil {
            reply <- err.Error()
            return
        }
        defer response.Body.Close()
        body, _ := io.ReadAll(response.Body)
        reply <- string(body)
    }()
    go func() {
        <-started
        syscall.Kill(syscall.Getpid(), syscall.SIGTERM) // 模擬平台要求停止
    }()
    err = serve(ctx, listener, handler)
    fmt.Println(<-reply, err)
}`,
    out: 'finished <nil>',
    walk: ['先複製 go.mod 並下載依賴，之後只改程式碼時就能沿用快取層。', 'CGO_ENABLED=0 產生靜態執行檔，才能放進幾乎空白的映像。', 'signal.NotifyContext 把系統訊號變成 context 取消。', '寬限期使用新的 Background，因為原本的 ctx 已經取消。', '請求處理到一半收到 SIGTERM，仍完整得到 finished。（範例的 syscall.Kill 適用於 Linux 與 macOS。）'],
    traps: [['main 在 ListenAndServe 返回後立刻結束', 'Shutdown 一開始它就會返回，進行中的請求被切斷。必須等待 Shutdown 完成。'], ['liveness 檢查資料庫', '資料庫短暫中斷會讓所有副本一起重啟，情況更糟。依賴檢查應放在 readiness。']],
    task: ['寫 ready(check func(context.Context) error) http.HandlerFunc：以 1 秒期限呼叫 check，失敗回傳 503，成功回傳 200。', c`func ready(check func(context.Context) error) http.HandlerFunc {
    return func(w http.ResponseWriter, r *http.Request) {
        ctx, cancel := context.WithTimeout(r.Context(), time.Second)
        defer cancel()
        if err := check(ctx); err != nil {
            http.Error(w, "not ready", http.StatusServiceUnavailable)
            return
        }
        w.WriteHeader(http.StatusOK)
    }
}`, ['context.WithTimeout(r.Context(), time.Second)', 'http.StatusServiceUnavailable', 'http.StatusOK'], '健康檢查本身也要有期限。'],
    quiz: ['資料庫暫時中斷，哪個檢查應該失敗？', ['liveness', 'readiness', '兩者都要重啟容器', '都不需要'], 1, '停止導入流量即可；重啟程式無法修復資料庫。'],
    test: { cases: ['依賴正常時 readiness 回傳 200。', '檢查卡住時應在期限內回傳 503，不會一直等待。', '依賴失敗時 liveness 仍為 200，避免不必要的重啟。'], code: c`package main

import (
    "context"
    "errors"
    "net/http"
    "net/http/httptest"
    "testing"
    "time"
)

func routes(check func(context.Context) error, limit time.Duration) http.Handler {
    mux := http.NewServeMux()
    mux.HandleFunc("GET /livez", func(w http.ResponseWriter, r *http.Request) {})
    mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
        ctx, cancel := context.WithTimeout(r.Context(), limit)
        defer cancel()
        if err := check(ctx); err != nil {
            http.Error(w, "not ready", http.StatusServiceUnavailable)
        }
    })
    return mux
}

func TestHealth(t *testing.T) {
    checks := []struct {
        name  string
        check func(context.Context) error
        want  int
    }{
        {"healthy", func(context.Context) error { return nil }, 200},
        {"down", func(context.Context) error { return errors.New("db down") }, 503},
        {"stuck", func(ctx context.Context) error { <-ctx.Done(); return ctx.Err() }, 503},
    }
    for _, tt := range checks {
        handler := routes(tt.check, 20*time.Millisecond)
        for path, want := range map[string]int{"/readyz": tt.want, "/livez": 200} {
            w := httptest.NewRecorder()
            handler.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
            if w.Code != want {
                t.Errorf("%s %s = %d, want %d", tt.name, path, w.Code, want)
            }
        }
    }
}`, debug: '容器啟動就結束時，用 docker logs 查看；no such file or directory 常是忘了 CGO_ENABLED=0。收不到 SIGTERM 通常是 ENTRYPOINT 用了 shell 格式，應改為 ["/app"]。本機要連得到容器，程式需監聽 0.0.0.0 而不是 127.0.0.1。', quiz: ['為什麼先 COPY go.mod 再 COPY 其餘程式碼？', ['Docker 規定', '依賴沒變時可重用下載過的快取層', '讓檔案較小', '避免編譯'], 1, '每一層只在它的輸入改變時才重建。'] }
  },
  'message-worker-project': {
    why: '訊息佇列讓耗時工作在背景執行。大多數佇列保證「至少送達一次」，也就是可能重複：worker 完成工作卻在確認前當機，訊息會再送一次。因此處理必須冪等，同一訊息處理兩次的結果要和一次相同，常見做法是把訊息 ID 與業務變更寫在同一個交易。\n\n失敗要分類：暫時性錯誤（網路中斷）等待後重試，永久性錯誤（格式錯誤）重試也沒用，直接送入死信佇列供人檢查。重試次數要有上限並逐次延長間隔，否則壞訊息會永遠佔住 worker。',
    code: c`package main

import (
    "errors"
    "fmt"
    "time"
)

var ErrPermanent = errors.New("permanent failure")

type Message struct {
    ID      string
    Body    string
    Attempt int
}

type Worker struct {
    maxAttempts int
    done        map[string]bool
    dead        []Message
    retries     []time.Duration
}

func (w *Worker) Process(message Message, handle func(Message) error) (retry bool) {
    if w.done[message.ID] {
        return false
    }
    message.Attempt++
    err := handle(message)
    switch {
    case err == nil:
        w.done[message.ID] = true
        return false
    case errors.Is(err, ErrPermanent) || message.Attempt >= w.maxAttempts:
        w.dead = append(w.dead, message)
        return false
    default:
        w.retries = append(w.retries, time.Second<<(message.Attempt-1))
        return true
    }
}

func main() {
    worker := &Worker{maxAttempts: 3, done: map[string]bool{}}
    queue := []Message{{ID: "1", Body: "ok"}, {ID: "1", Body: "ok"}, {ID: "2", Body: "bad"}, {ID: "3", Body: "flaky"}, {ID: "4", Body: "down"}}
    calls := 0
    handle := func(m Message) error {
        calls++
        switch {
        case m.Body == "bad":
            return fmt.Errorf("decode: %w", ErrPermanent)
        case m.Body == "down", m.Body == "flaky" && m.Attempt < 2:
            return errors.New("timeout")
        }
        return nil
    }
    for len(queue) > 0 {
        message := queue[0]
        queue = queue[1:]
        if worker.Process(message, handle) {
            message.Attempt++
            queue = append(queue, message)
        }
    }
    fmt.Println("calls", calls, "done", len(worker.done))
    for _, m := range worker.dead {
        fmt.Println("dead", m.ID, "attempts", m.Attempt)
    }
    fmt.Println("delays", worker.retries)
}`,
    out: 'calls 7 done 2\ndead 2 attempts 1\ndead 4 attempts 3\ndelays [1s 1s 2s]',
    walk: ['訊息 1 送來兩次，第二次因已完成而略過。', '訊息 2 是永久錯誤，只嘗試一次就進死信。', '訊息 4 持續逾時，達到 3 次上限後才進死信。', 'time.Second<<n 產生 1、2、4 秒的指數間隔；正式環境還要加上隨機抖動與上限。', '這裡以 map 記錄完成；正式版用資料表的唯一鍵，並和業務資料同一交易寫入。'],
    traps: [['先確認訊息再處理', '處理中當機就永久遺失。先完成工作再確認。'], ['所有錯誤都重試', '格式錯誤的訊息會浪費資源並拖慢其他工作。先區分永久與暫時。']],
    task: ['寫 retryable(err error, attempt, limit int) bool：err 非 nil、不是 ErrPermanent，且 attempt 小於 limit 才回傳 true。', c`func retryable(err error, attempt, limit int) bool {
    return err != nil && !errors.Is(err, ErrPermanent) && attempt < limit
}`, ['err != nil', '!errors.Is(err, ErrPermanent)', 'attempt < limit'], '用 errors.Is 才能辨識被包裝過的錯誤。'],
    taskPre: 'var ErrPermanent = errors.New("permanent")',
    quiz: ['為什麼 worker 必須具備冪等性？', ['訊息可能重複送達', '讓程式更短', '避免使用資料庫', '訊息一定依順序到達'], 0, '至少一次的保證代表重複是正常情況，不是例外。'],
    test: { cases: ['同一訊息送達兩次，業務動作只應執行一次。', '達到次數上限的那一次應進死信，不可再重試。', '永久錯誤（即使被包裝）應立即停止重試。'], code: c`package main

import (
    "errors"
    "fmt"
    "testing"
)

var ErrPermanent = errors.New("permanent")

type outcome string

func decide(err error, attempt, limit int) outcome {
    switch {
    case err == nil:
        return "ack"
    case errors.Is(err, ErrPermanent), attempt >= limit:
        return "dead"
    default:
        return "retry"
    }
}

func TestDecide(t *testing.T) {
    timeout := errors.New("timeout")
    tests := []struct {
        err     error
        attempt int
        want    outcome
    }{
        {nil, 1, "ack"}, {nil, 3, "ack"}, {timeout, 1, "retry"}, {timeout, 2, "retry"},
        {timeout, 3, "dead"}, {timeout, 9, "dead"}, {fmt.Errorf("decode: %w", ErrPermanent), 1, "dead"},
    }
    for _, tt := range tests {
        if got := decide(tt.err, tt.attempt, 3); got != tt.want {
            t.Errorf("decide(%v, %d) = %s, want %s", tt.err, tt.attempt, got, tt.want)
        }
    }
}

func TestIdempotent(t *testing.T) {
    seen, balance := map[string]bool{}, 0
    deposit := func(id string, amount int) {
        if !seen[id] {
            seen[id] = true
            balance += amount
        }
    }
    deposit("m1", 100)
    deposit("m1", 100)
    deposit("m2", 50)
    if balance != 150 {
        t.Errorf("balance = %d, want 150", balance)
    }
}`, debug: '佇列一直變長時，比較進入與完成速率，再看重試佔多少比例。同一訊息反覆出現，檢查可見性逾時是否短於實際處理時間。死信要設定告警並記錄最後的錯誤，修正後再重新送回原佇列。', quiz: ['處理時間比佇列的可見性逾時還長，會發生什麼？', ['訊息自動刪除', '同一訊息被另一個 worker 重複處理', '處理變快', '佇列停止'], 1, '佇列以為前一個 worker 已失敗，於是重新派送。'] }
  },
  'websocket-project': {
    why: 'WebSocket 讓伺服器能主動推送，適合聊天、即時計分。常見架構是 Hub：由它管理所有連線，收到訊息後廣播給每個客戶端；每個連線有自己的傳送佇列，以及各一個讀取與寫入 goroutine，因為同一連線不允許多個 goroutine 同時寫入。\n\n最關鍵的是慢速客戶端：如果廣播時等待它，所有人都會被拖住。做法是佇列設定上限，滿了就中斷該連線，由客戶端重新連線並補抓資料。另外要定期傳送 ping 偵測斷線，並檢查 Origin，防止其他網站冒用使用者身分連線。',
    code: c`package main

import (
    "fmt"
    "sync"
)

type Client struct {
    name string
    out  chan string
}

type Hub struct {
    mu      sync.Mutex
    clients map[*Client]struct{}
}

func NewHub() *Hub { return &Hub{clients: map[*Client]struct{}{}} }

func (h *Hub) Join(name string, buffer int) *Client {
    client := &Client{name, make(chan string, buffer)}
    h.mu.Lock()
    defer h.mu.Unlock()
    h.clients[client] = struct{}{}
    return client
}

func (h *Hub) Leave(client *Client) {
    h.mu.Lock()
    defer h.mu.Unlock()
    h.remove(client)
}

func (h *Hub) remove(client *Client) {
    if _, ok := h.clients[client]; ok {
        delete(h.clients, client)
        close(client.out)
    }
}

func (h *Hub) Broadcast(message string) (dropped int) {
    h.mu.Lock()
    defer h.mu.Unlock()
    for client := range h.clients {
        select {
        case client.out <- message:
        default:
            h.remove(client)
            dropped++
        }
    }
    return dropped
}

func main() {
    hub := NewHub()
    fast, slow := hub.Join("fast", 8), hub.Join("slow", 1)
    fmt.Println("dropped", hub.Broadcast("one"))
    fmt.Println("dropped", hub.Broadcast("two"))
    hub.Leave(fast)
    hub.Leave(fast)
    for message := range fast.out {
        fmt.Println("fast got", message)
    }
    for message := range slow.out {
        fmt.Println("slow got", message)
    }
}`,
    out: 'dropped 0\ndropped 1\nfast got one\nfast got two\nslow got one',
    walk: ['Hub 核心與網路無關，因此能直接測試；網路層只負責把 out 的內容寫到連線。', 'select 的 default 讓廣播永遠不會等待。', '關閉 out 後，寫入 goroutine 的 range 會自然結束並關閉連線。', 'remove 先確認仍在名單中，重複離開才不會二次 close 而 panic。', '網路部分可使用 github.com/coder/websocket，每個連線啟動 readLoop 與 writeLoop。'],
    traps: [['讀取與廣播兩個 goroutine 都直接寫入同一連線', '訊框會交錯損壞。所有寫入都經過單一的寫入 goroutine。'], ['只在讀取結束時清理，寫入失敗卻不理會', '斷線的客戶端留在 Hub 中。任一方向失敗都要呼叫 Leave。']],
    task: ['寫 enqueue(out chan<- []byte, message []byte) bool：放得進去回傳 true，佇列已滿立即回傳 false。', c`func enqueue(out chan<- []byte, message []byte) bool {
    select {
    case out <- message:
        return true
    default:
        return false
    }
}`, ['case out <- message:', 'default:', 'return false'], '呼叫端收到 false 就中斷該客戶端。'],
    quiz: ['某位客戶端網路很慢，佇列已滿，最好的處理是什麼？', ['所有人一起等待', '中斷該連線，讓它重新連線', '無限加大佇列', '關閉伺服器'], 1, '隔離慢速客戶端，才能維持其他人的即時性。'],
    test: { cases: ['廣播後每個客戶端都應收到訊息。', '重複離開，以及沒有任何客戶端時廣播，都不可 panic。', '佇列已滿的客戶端應被移除，其他人不受影響。'], code: c`package main

import (
    "sync"
    "testing"
)

type Hub struct {
    mu      sync.Mutex
    clients map[chan string]bool
}

func (h *Hub) Join(size int) chan string {
    h.mu.Lock()
    defer h.mu.Unlock()
    out := make(chan string, size)
    h.clients[out] = true
    return out
}

func (h *Hub) remove(out chan string) {
    if h.clients[out] {
        delete(h.clients, out)
        close(out)
    }
}

func (h *Hub) Leave(out chan string) { h.mu.Lock(); defer h.mu.Unlock(); h.remove(out) }

func (h *Hub) Broadcast(message string) {
    h.mu.Lock()
    defer h.mu.Unlock()
    for out := range h.clients {
        select {
        case out <- message:
        default:
            h.remove(out)
        }
    }
}

func TestHub(t *testing.T) {
    hub := &Hub{clients: map[chan string]bool{}}
    hub.Broadcast("nobody")
    fast, slow := hub.Join(4), hub.Join(1)
    hub.Broadcast("a")
    hub.Broadcast("b")
    if len(hub.clients) != 1 || len(fast) != 2 || len(slow) != 1 {
        t.Errorf("clients %d, fast %d, slow %d", len(hub.clients), len(fast), len(slow))
    }
    hub.Leave(fast)
    hub.Leave(fast)
    var wg sync.WaitGroup
    for range 50 {
        wg.Add(1)
        go func() {
            defer wg.Done()
            out := hub.Join(1)
            hub.Broadcast("x")
            hub.Leave(out)
        }()
    }
    wg.Wait()
    if len(hub.clients) != 0 {
        t.Errorf("%d clients leaked", len(hub.clients))
    }
}`, debug: '連線馬上中斷時，在瀏覽器開發者工具的 Network → WS 查看關閉代碼。經過反向代理時，確認有轉送 Upgrade 標頭，並檢查閒置逾時是否短於 ping 間隔。goroutine 數量持續增加，表示有連線結束後沒有 Leave。', quiz: ['為什麼 remove 要先檢查客戶端是否還在名單？', ['為了排序', '避免對同一 channel 關閉兩次而 panic', '節省記憶體', '計算人數'], 1, '讀取失敗與佇列已滿可能同時觸發移除。'] }
  },
  'production-capstone': {
    why: '總整專案把前面內容組成一個可營運的課程服務：REST API、資料庫、背景工作、登入權限、觀測與部署。請以垂直切片前進：第一個里程碑只做「建立並讀取一門課程」，但要從 HTTP 一路到資料庫、測試、容器都完成；之後每次加入一個功能，都維持可部署。\n\n先寫下完成的定義，例如：p95 低於 200 毫秒、任一依賴失敗不會整個停擺、可在 5 分鐘內回復前一版。還要準備操作手冊：如何查看狀態、如何回滾、常見告警怎麼處理。能說明取捨與限制，比功能數量更重要。',
    code: c`package main

import (
    "context"
    "errors"
    "fmt"
    "net/http"
    "net/http/httptest"
    "sync"
    "time"
)

// Checker 彙整所有依賴的狀態，供 /readyz 使用
type Checker struct {
    timeout time.Duration
    checks  map[string]func(context.Context) error
}

func (c Checker) Run(ctx context.Context) map[string]error {
    ctx, cancel := context.WithTimeout(ctx, c.timeout)
    defer cancel()
    var mu sync.Mutex
    var wg sync.WaitGroup
    failures := map[string]error{}
    for name, check := range c.checks {
        wg.Add(1)
        go func() {
            defer wg.Done()
            if err := check(ctx); err != nil {
                mu.Lock()
                defer mu.Unlock()
                failures[name] = err
            }
        }()
    }
    wg.Wait()
    return failures
}

func (c Checker) ServeHTTP(w http.ResponseWriter, r *http.Request) {
    if failures := c.Run(r.Context()); len(failures) > 0 {
        w.WriteHeader(http.StatusServiceUnavailable)
        fmt.Fprintf(w, "%d dependency failed", len(failures))
        return
    }
    fmt.Fprint(w, "ready")
}

// recovery 讓單一請求的 panic 不會影響其他請求，並回傳一致的 500
func recovery(next http.Handler) http.Handler {
    return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
        defer func() {
            if value := recover(); value != nil {
                http.Error(w, "internal error", http.StatusInternalServerError)
            }
        }()
        next.ServeHTTP(w, r)
    })
}

func main() {
    healthy := func(context.Context) error { return nil }
    down := func(context.Context) error { return errors.New("connection refused") }
    mux := http.NewServeMux()
    mux.Handle("GET /readyz", Checker{time.Second, map[string]func(context.Context) error{"db": healthy, "queue": healthy}})
    mux.Handle("GET /broken", Checker{time.Second, map[string]func(context.Context) error{"db": healthy, "queue": down}})
    mux.HandleFunc("GET /bug", func(http.ResponseWriter, *http.Request) { panic("bug") })
    for _, path := range []string{"/readyz", "/broken", "/bug"} {
        w := httptest.NewRecorder()
        recovery(mux).ServeHTTP(w, httptest.NewRequest("GET", path, nil))
        fmt.Println(path, w.Code, w.Body.String())
    }
}`,
    out: '/readyz 200 ready\n/broken 503 1 dependency failed\n/bug 500 internal error\n',
    walk: ['各項檢查並行執行並共用一個期限，最慢的依賴決定總時間。', '對外只回報數量，詳細原因寫入日誌，避免洩漏內部資訊。', 'recovery 放在最外層；正式版還要記錄堆疊並增加錯誤指標。', '建議里程碑：課程 CRUD、登入與權限、背景通知、指標與告警、CI 與回滾演練。', '每個里程碑都要有測試、migration 與部署紀錄。'],
    traps: [['先花一個月完成所有資料表與介面，最後才串接', '整合問題全部集中在期限前。以垂直切片及早串接並部署。'], ['只測試正常情況就宣布完成', '實際關掉資料庫、塞滿佇列並演練回滾，才知道是否可靠。']],
    task: ['寫 errorBudget(total, failed int, target float64) bool：成功率大於等於 target（例如 0.999）回傳 true；total 為 0 視為達標。', c`func errorBudget(total, failed int, target float64) bool {
    if total == 0 {
        return true
    }
    return float64(total-failed)/float64(total) >= target
}`, ['total == 0', 'float64(total-failed)/float64(total)', '>= target'], '沒有流量時無法計算比例，要先處理。'],
    quiz: ['總整專案的第一個里程碑最適合是什麼？', ['完成全部資料表', '一個小功能，從 HTTP 到資料庫與部署全部打通', '設計十個微服務', '先做最漂亮的介面'], 1, '及早驗證整條路徑，風險才會提早浮現。'],
    test: { cases: ['所有依賴正常時應為就緒。', '沒有任何檢查項目，以及剛好達到目標成功率時應算通過。', '其中一項卡住時，應在期限內回報失敗，並指出是哪一項。'], code: c`package main

import (
    "context"
    "errors"
    "sync"
    "testing"
    "time"
)

type check func(context.Context) error

func runChecks(ctx context.Context, limit time.Duration, checks map[string]check) map[string]error {
    ctx, cancel := context.WithTimeout(ctx, limit)
    defer cancel()
    var mu sync.Mutex
    var wg sync.WaitGroup
    failures := map[string]error{}
    for name, run := range checks {
        wg.Add(1)
        go func() {
            defer wg.Done()
            if err := run(ctx); err != nil {
                mu.Lock()
                failures[name] = err
                mu.Unlock()
            }
        }()
    }
    wg.Wait()
    return failures
}

func withinBudget(total, failed int, target float64) bool {
    return total == 0 || float64(total-failed)/float64(total) >= target
}

func TestRunChecks(t *testing.T) {
    ok := func(context.Context) error { return nil }
    stuck := func(ctx context.Context) error { <-ctx.Done(); return ctx.Err() }
    if got := runChecks(t.Context(), time.Second, map[string]check{"db": ok, "queue": ok}); len(got) != 0 {
        t.Errorf("healthy: %v", got)
    }
    if got := runChecks(t.Context(), time.Second, nil); len(got) != 0 {
        t.Errorf("no checks: %v", got)
    }
    got := runChecks(t.Context(), 20*time.Millisecond, map[string]check{"db": ok, "queue": stuck})
    if len(got) != 1 || !errors.Is(got["queue"], context.DeadlineExceeded) {
        t.Errorf("stuck queue: %v", got)
    }
}

func TestBudget(t *testing.T) {
    if !withinBudget(1000, 1, 0.999) || withinBudget(1000, 2, 0.999) || !withinBudget(0, 0, 0.999) {
        t.Errorf("budget boundary is wrong")
    }
}`, debug: '事故處理先止血再找原因：確認影響範圍、回滾最近的變更、恢復服務，之後才深入分析。依序看指標（何時開始）、追蹤（哪一段）、日誌（什麼錯誤），最後寫下檢討與可避免再發的行動。', quiz: ['剛部署後錯誤率上升，第一步通常應該是什麼？', ['慢慢閱讀程式碼', '回滾到前一個正常版本', '重灌所有主機', '關閉告警'], 1, '先恢復服務，再在不影響使用者的情況下找原因。'] }
  }
};
