package main

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"sync"
	"time"
)

type pageState struct {
	URL        string `json:"url"`
	Host       string `json:"host"`
	Ready      bool   `json:"ready"`
	SignIn     bool   `json:"signIn"`
	Verify     bool   `json:"verify"`
	Editor     bool   `json:"editor"`
	Draft      string `json:"draft"`
	Send       bool   `json:"send"`
	Generating bool   `json:"generating"`
	Count      int    `json:"count"`
	Length     int    `json:"length"`
	Text       string `json:"text"`
	Alerts     string `json:"alerts"`
}

type captured struct {
	URL  string   `json:"url"`
	HTML string   `json:"html"`
	Text string   `json:"text"`
	Code []string `json:"code"`
}

// Status 供控制台顯示。
type Status struct {
	Running bool     `json:"running"`
	Browser bool     `json:"browser"`
	Total   int      `json:"total"`
	Done    int      `json:"done"`
	Current string   `json:"current"`
	Log     []string `json:"log"`
}

type Runner struct {
	store   *Store
	launch  func(browser string) (int, error)
	poll    time.Duration
	settle  time.Duration // 內容多久沒有變化才視為完成
	gap     func(Settings) time.Duration
	started time.Duration // 送出後多久沒有回應視為失敗

	mu     sync.Mutex
	status Status
	cancel context.CancelFunc
	busy   bool
	page   *Page
	sent   time.Time
}

func newRunner(store *Store, launch func(string) (int, error)) *Runner {
	return &Runner{store: store, launch: launch, poll: time.Second, settle: 5 * time.Second, started: 90 * time.Second,
		gap: func(s Settings) time.Duration { return time.Duration(s.Interval) * time.Second }}
}

func (r *Runner) log(format string, args ...any) {
	line := time.Now().Format("15:04:05") + "　" + fmt.Sprintf(format, args...)
	fmt.Println(line)
	r.mu.Lock()
	defer r.mu.Unlock()
	r.status.Log = append(r.status.Log, line)
	if len(r.status.Log) > 300 {
		r.status.Log = r.status.Log[len(r.status.Log)-300:]
	}
}

func (r *Runner) Status() Status {
	r.mu.Lock()
	defer r.mu.Unlock()
	status := r.status
	status.Browser = r.page != nil && r.page.Alive()
	status.Log = append([]string{}, status.Log...)
	return status
}

var errBusy = errors.New("目前正在執行其他動作，請稍候或先停止")

func (r *Runner) acquire() error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.busy {
		return errBusy
	}
	r.busy = true
	return nil
}

func (r *Runner) release() {
	r.mu.Lock()
	r.busy = false
	r.mu.Unlock()
}

func (r *Runner) connect() (*Page, error) {
	r.mu.Lock()
	page := r.page
	r.mu.Unlock()
	if page != nil && page.Alive() {
		return page, nil
	}
	settings := r.store.Settings()
	port, err := r.launch(settings.Browser)
	if err != nil {
		return nil, err
	}
	page, err = openPage(port, settings.StartURL)
	if err != nil {
		return nil, fmt.Errorf("無法連接瀏覽器：%w", err)
	}
	r.mu.Lock()
	r.page = page
	r.mu.Unlock()
	return page, nil
}

func (r *Runner) Open() error {
	if err := r.acquire(); err != nil {
		return err
	}
	defer r.release()
	if _, err := r.connect(); err != nil {
		return err
	}
	r.log("已開啟 Gemini 視窗。第一次使用請在該視窗自行登入，並選擇要使用的模型。")
	return nil
}

// Check 顯示各畫面元素是否找得到，方便判斷是否改版。
func (r *Runner) Check() (map[string]any, error) {
	if err := r.acquire(); err != nil {
		return nil, err
	}
	defer r.release()
	page, err := r.connect()
	if err != nil {
		return nil, err
	}
	var state pageState
	if err := page.Eval(context.Background(), "inspect", &state, r.store.Settings().Selectors); err != nil {
		return nil, err
	}
	problem := ""
	if err := blocked(state); err != nil {
		problem = err.Error()
	}
	return map[string]any{"url": state.URL, "problem": problem, "editor": state.Editor, "send": state.Send, "responses": state.Count, "generating": state.Generating}, nil
}

// CaptureCurrent 擷取目前視窗中的最後一則回答，不送出任何提示。
func (r *Runner) CaptureCurrent(subject, topic, field string) error {
	subject, topic = strings.TrimSpace(subject), strings.TrimSpace(topic)
	if subject == "" || topic == "" {
		return errors.New("請填寫科目與主題")
	}
	if !fields[field] {
		return errors.New("存放位置不正確")
	}
	if err := r.acquire(); err != nil {
		return err
	}
	defer r.release()
	page, err := r.connect()
	if err != nil {
		return err
	}
	settings := r.store.Settings()
	var state pageState
	if err := page.Eval(context.Background(), "inspect", &state, settings.Selectors); err != nil {
		return err
	}
	if state.Generating {
		return errors.New("Gemini 還在回答，請等待完成後再擷取")
	}
	answer, err := capture(context.Background(), page, settings.Selectors)
	if err != nil {
		return err
	}
	note := newNote(subject, topic)
	for _, existing := range r.store.Notes() {
		if existing.Subject == subject && existing.Topic == topic {
			note = existing
		}
	}
	// 手動擷取是取代該欄位，不是接在後面。
	switch field {
	case "summary":
		note.Summary = ""
	case "transcript":
		note.Extra = ""
	case "quiz":
		note.Questions = nil
	}
	if err := apply(&note, Step{Field: field}, answer); err != nil {
		return err
	}
	if err := r.store.SaveNote(note); err != nil {
		return err
	}
	r.log("已手動擷取「%s」", topic)
	return nil
}

func newNote(subject, topic string) Note {
	return Note{ID: rand.Text(), Subject: subject, Topic: topic, Created: time.Now()}
}

func (r *Runner) Start(skipDone bool) error {
	settings := r.store.Settings()
	topics, err := parseTopics(settings.Topics)
	if err != nil {
		return err
	}
	var steps []Step
	for _, step := range settings.Steps {
		if step.Enabled {
			steps = append(steps, step)
		}
	}
	if settings.Subject == "" || len(topics) == 0 || len(steps) == 0 {
		return errors.New("請先填寫科目、至少一個主題，並啟用至少一個步驟")
	}
	if skipDone {
		var remaining []Topic
		for _, topic := range topics {
			if !r.store.Has(settings.Subject, topic.Title) {
				remaining = append(remaining, topic)
			}
		}
		if topics = remaining; len(topics) == 0 {
			return errors.New("所有主題都已完成；要重新產生，請取消「略過已完成」")
		}
	}
	if err := r.acquire(); err != nil {
		return err
	}
	ctx, cancel := context.WithCancel(context.Background())
	r.mu.Lock()
	r.cancel = cancel
	r.status.Running, r.status.Total, r.status.Done, r.status.Current = true, len(topics), 0, ""
	r.mu.Unlock()
	go func() {
		defer r.release()
		defer cancel()
		err := r.run(ctx, settings, topics, steps)
		r.mu.Lock()
		r.status.Running, r.status.Current = false, ""
		done := r.status.Done
		r.mu.Unlock()
		switch {
		case errors.Is(err, context.Canceled):
			r.log("已停止，完成 %d／%d 講；已完成的內容都已保存。", done, len(topics))
		case err != nil:
			r.log("⚠ 已暫停：%s。完成 %d／%d 講，處理後可再按「開始」接續。", err, done, len(topics))
		default:
			r.log("全部完成，共 %d 講。請核對內容後匯出。", done)
		}
	}()
	return nil
}

func (r *Runner) Stop() {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.cancel != nil {
		r.cancel()
	}
}

func (r *Runner) run(ctx context.Context, settings Settings, topics []Topic, steps []Step) error {
	page, err := r.connect()
	if err != nil {
		return err
	}
	for _, topic := range topics {
		note := newNote(settings.Subject, topic.Title)
		if err := r.newChat(ctx, page, settings); err != nil {
			return err
		}
		for _, step := range steps {
			r.mu.Lock()
			r.status.Current = topic.Title + "／" + step.Name
			r.mu.Unlock()
			answer, err := r.ask(ctx, page, settings, fillPrompt(step.Prompt, settings.Subject, topic))
			if err != nil {
				return fmt.Errorf("「%s」的%s：%w", topic.Title, step.Name, err)
			}
			if err := apply(&note, step, answer); err != nil {
				// 測驗格式錯誤不影響講義，保留警告讓使用者決定是否重做。
				note.Warnings = append(note.Warnings, step.Name+"："+err.Error())
				r.log("⚠ 「%s」%s：%s", topic.Title, step.Name, err)
			}
			note.URL = answer.URL
		}
		if err := r.store.SaveNote(note); err != nil {
			return fmt.Errorf("無法保存結果：%w", err)
		}
		r.mu.Lock()
		r.status.Done++
		r.mu.Unlock()
		r.log("完成「%s」（%d 題測驗）", topic.Title, len(note.Questions))
	}
	return nil
}

func wait(ctx context.Context, duration time.Duration) error {
	timer := time.NewTimer(duration)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-timer.C:
		return nil
	}
}

// blocked：需要使用者處理的狀況一律暫停，不嘗試繞過。
func blocked(state pageState) error {
	switch {
	case state.Verify:
		return errors.New("Google 要求驗證，請在 Gemini 視窗自行完成")
	case state.SignIn:
		return errors.New("尚未登入，請在 Gemini 視窗登入 Google 帳號")
	}
	return nil
}

func (r *Runner) newChat(ctx context.Context, page *Page, settings Settings) error {
	if err := page.Navigate(ctx, settings.StartURL); err != nil {
		return err
	}
	deadline := time.Now().Add(45 * time.Second)
	for {
		if err := wait(ctx, r.poll); err != nil {
			return err
		}
		var state pageState
		err := page.Eval(ctx, "inspect", &state, settings.Selectors)
		if errors.Is(err, errPageClosed) || errors.Is(err, context.Canceled) {
			return err
		}
		if err == nil && state.Ready {
			if err := blocked(state); err != nil {
				return err
			}
			if state.Editor && state.Count == 0 {
				return nil
			}
		}
		if time.Now().After(deadline) {
			if state.Count > 0 {
				return errors.New("起始網址是既有對話，請改用新對話或 Gem 的網址")
			}
			return errors.New("找不到輸入框，請按「檢查畫面」確認 Gemini 是否改版")
		}
	}
}

var limitText = regexp.MustCompile(`(?i)(已達|達到|超過).{0,20}(上限|限制)|用量.{0,10}上限|reached.{0,30}limit|limit.{0,20}reset|稍後再試|try again (later|in)|發生錯誤|something went wrong`)

func (r *Runner) ask(ctx context.Context, page *Page, settings Settings, prompt string) (*captured, error) {
	// 控制送出頻率；從上一次送出開始計算。
	if remaining := time.Until(r.sent.Add(r.gap(settings))); !r.sent.IsZero() && remaining > 0 {
		if err := wait(ctx, remaining); err != nil {
			return nil, err
		}
	}
	inspect := func() (pageState, error) {
		var state pageState
		err := page.Eval(ctx, "inspect", &state, settings.Selectors)
		if err == nil {
			err = blocked(state)
		}
		return state, err
	}
	before, err := inspect()
	if err != nil {
		return nil, err
	}
	var filled bool
	if err := page.Eval(ctx, "fill", &filled, settings.Selectors, prompt); err != nil {
		return nil, err
	}
	if !filled {
		if err := page.Eval(ctx, "focusEditor", &filled, settings.Selectors); err != nil || !filled {
			return nil, errors.New("找不到輸入框")
		}
		if err := page.InsertText(ctx, prompt); err != nil {
			return nil, err
		}
		if err := page.Eval(ctx, "matches", &filled, settings.Selectors, prompt); err != nil || !filled {
			return nil, errors.New("提示沒有完整填入輸入框，因此沒有送出")
		}
	}
	sent := false
	for try := 0; try < 10 && !sent; try++ {
		if err := wait(ctx, r.poll/2); err != nil {
			return nil, err
		}
		if err := page.Eval(ctx, "send", &sent, settings.Selectors); err != nil {
			return nil, err
		}
	}
	if !sent {
		if err := page.PressEnter(ctx); err != nil {
			return nil, err
		}
	}
	r.sent = time.Now()

	deadline := r.sent.Add(time.Duration(settings.Timeout) * time.Minute)
	last, changed := pageState{}, time.Now()
	for {
		if err := wait(ctx, r.poll); err != nil {
			return nil, err
		}
		state, err := inspect()
		if err != nil {
			return nil, err
		}
		if state.Count != last.Count || state.Length != last.Length || state.Text != last.Text || state.Generating {
			last, changed = state, time.Now()
		}
		answered := state.Count > before.Count && state.Length > 0
		if answered && !state.Generating && time.Since(changed) >= r.settle {
			break
		}
		if !answered && !state.Generating && limitText.MatchString(state.Alerts) {
			return nil, fmt.Errorf("Gemini 顯示「%s」", firstLine(state.Alerts))
		}
		if state.Count <= before.Count && !state.Generating && time.Since(r.sent) > r.started {
			return nil, errors.New("送出後沒有收到回答")
		}
		if time.Now().After(deadline) {
			return nil, fmt.Errorf("等待超過 %d 分鐘", settings.Timeout)
		}
	}
	answer, err := capture(ctx, page, settings.Selectors)
	if err != nil {
		return nil, err
	}
	if len([]rune(answer.Text)) < 150 && len(answer.Code) == 0 && limitText.MatchString(answer.Text) {
		return nil, fmt.Errorf("Gemini 回覆「%s」", firstLine(answer.Text))
	}
	return answer, nil
}

func firstLine(text string) string { return strings.SplitN(strings.TrimSpace(text), "\n", 2)[0] }

func capture(ctx context.Context, page *Page, selectors Selectors) (*captured, error) {
	var answer *captured
	if err := page.Eval(ctx, "capture", &answer, selectors); err != nil {
		return nil, err
	}
	if answer == nil || answer.HTML == "" {
		return nil, errors.New("找不到 Gemini 的回答")
	}
	return answer, nil
}

// apply 將回答放入步驟指定的欄位；同一欄位有多個步驟時依序接上。
func apply(note *Note, step Step, answer *captured) error {
	if note.URL == "" {
		note.URL = answer.URL
	}
	switch step.Field {
	case "summary":
		note.Summary += answer.HTML
	case "transcript":
		note.Extra += answer.HTML
	case "personal_notes":
		note.Personal = append(note.Personal, answer.HTML)
	case "introduction":
		note.Intro = strings.Join(strings.Fields(answer.Text), " ")
	case "quiz":
		questions, err := parseQuiz(answer.Code, answer.Text)
		if err != nil {
			return err
		}
		note.Questions = append(note.Questions, questions...)
	}
	return nil
}
