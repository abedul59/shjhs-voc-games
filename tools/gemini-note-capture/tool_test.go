package main

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestParseQuiz(t *testing.T) {
	good := `[{"question_text":"題","opt_a":"甲","opt_b":"乙","answer":"(b)",}]`
	questions, err := parseQuiz([]string{good}, "")
	if err != nil || questions[0].Answer != "B" {
		t.Fatal(questions, err)
	}
	if _, err := parseQuiz(nil, "以下是題目："+good+"。"); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"沒有題目", "[]", `[{"question_text":"題","opt_a":"甲","opt_b":"乙","answer":"C"}]`, `[{"question_text":"題","answer":"A"}]`, `[{"question`} {
		if _, err := parseQuiz([]string{bad}, bad); err == nil {
			t.Errorf("應拒絕 %s", bad)
		}
	}
}

func TestTopicsAndPrompt(t *testing.T) {
	topics, err := parseTopics("# 註解\r\n第 1 講｜重點\r\n\r\n第 2 講 | 甲｜乙\n第 3 講")
	if err != nil || len(topics) != 3 || topics[1] != (Topic{"第 2 講", "甲｜乙"}) {
		t.Fatal(topics, err)
	}
	if _, err := parseTopics("甲\n甲"); err == nil {
		t.Error("重複主題應提示")
	}
	if got := fillPrompt("{{科目}}\n\n{{補充}}\n\n{{主題}}", "民法", topics[2]); got != "民法\n\n第 3 講" {
		t.Errorf("%q", got)
	}
}

func TestSettingsRejectOtherSites(t *testing.T) {
	for _, address := range []string{"http://gemini.google.com/app", "https://gemini.google.com.example.com/", "https://example.com/", ""} {
		settings := defaultSettings()
		settings.StartURL = address
		if settings.normalize(isGemini) == nil {
			t.Errorf("應拒絕 %q", address)
		}
	}
}

func TestStoreKeepsNotes(t *testing.T) {
	dir := t.TempDir()
	store, err := openStore(dir)
	if err != nil {
		t.Fatal(err)
	}
	for _, summary := range []string{"舊", "新"} {
		note := newNote("民法", "第 1 講")
		note.Summary = summary
		if err := store.SaveNote(note); err != nil {
			t.Fatal(err)
		}
	}
	store, err = openStore(dir)
	if err != nil || len(store.Notes()) != 1 || store.Notes()[0].Summary != "新" {
		t.Fatal(store.Notes(), err)
	}
	if err := store.DeleteNote(store.Notes()[0].ID); err != nil || len(store.Notes()) != 0 {
		t.Fatal(err)
	}
}

func TestServerRequiresKey(t *testing.T) {
	store, _ := openStore(t.TempDir())
	server := newServer(store, newRunner(store, nil), "127.0.0.1:47631")
	for _, test := range []struct {
		host, key string
		want      int
	}{{"127.0.0.1:47631", server.token, 200}, {"127.0.0.1:47631", "", 403}, {"evil.example", server.token, 403}} {
		request := httptest.NewRequest("GET", "/api/notes", nil)
		request.Host = test.host
		request.Header.Set("X-Key", test.key)
		response := httptest.NewRecorder()
		server.ServeHTTP(response, request)
		if response.Code != test.want {
			t.Errorf("%+v 得到 %d", test, response.Code)
		}
	}
}

// 以下測試需要 Chrome 或 Chromium；可用 TEST_BROWSER 指定位置。
type fixture struct {
	store  *Store
	runner *Runner
	mode   string
}

func setup(t *testing.T) *fixture {
	t.Helper()
	browser, err := findBrowser(os.Getenv("TEST_BROWSER"))
	if err != nil {
		t.Skip(err)
	}
	f := &fixture{}
	site := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, request *http.Request) {
		// 與 Gemini 相同，禁止直接指定 innerHTML。
		w.Header().Set("Content-Security-Policy", "require-trusted-types-for 'script'; script-src 'nonce-t'")
		if f.mode == "signin" {
			io.WriteString(w, `<a href="https://accounts.google.com/ServiceLogin">登入</a>`)
			return
		}
		http.ServeFile(w, request, "testdata/gemini.html")
	}))
	t.Cleanup(site.Close)
	f.store, err = openStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	f.store.allowed = func(*url.URL) bool { return true }
	settings := f.store.Settings()
	settings.StartURL, settings.Subject = site.URL+"/app", "民法物權"
	if err := f.store.SaveSettings(settings); err != nil {
		t.Fatal(err)
	}
	profile, err := os.MkdirTemp("", "profile")
	if err != nil {
		t.Fatal(err)
	}
	f.runner = newRunner(f.store, func(string) (int, error) {
		return launchBrowser(profile, site.URL+"/app", browser, "--headless=new", "--no-sandbox")
	})
	f.runner.poll, f.runner.settle, f.runner.started = 100*time.Millisecond, 700*time.Millisecond, 3*time.Second
	f.runner.gap = func(Settings) time.Duration { return 0 }
	t.Cleanup(func() {
		if f.runner.page != nil {
			f.runner.page.call(context.Background(), "Browser.close", nil, nil)
		}
		time.Sleep(300 * time.Millisecond)
		os.RemoveAll(profile)
	})
	return f
}

func (f *fixture) run(t *testing.T, topics string) string {
	t.Helper()
	settings := f.store.Settings()
	settings.Topics = topics
	if err := f.store.SaveSettings(settings); err != nil {
		t.Fatal(err)
	}
	if err := f.runner.Start(true); err != nil {
		t.Fatal(err)
	}
	for range 300 {
		time.Sleep(100 * time.Millisecond)
		if !f.runner.Status().Running {
			time.Sleep(50 * time.Millisecond)
			return strings.Join(f.runner.Status().Log, "\n")
		}
	}
	t.Fatal("沒有結束")
	return ""
}

func TestCaptureAndExport(t *testing.T) {
	t.Parallel()
	f := setup(t)
	log := f.run(t, "第 1 講 登記｜重點\n第 2 講 壞掉")
	notes := f.store.Notes()
	if len(notes) != 2 {
		t.Fatal(log)
	}
	want := `<h2>核心概念</h2><p>第 758 條 <b>登記生效</b> &lt;b&gt;不是標籤&lt;/b&gt; <a href="https://law.moj.gov.tw/">民法</a></p>` +
		`<table><thead><tr><td>學說</td><td>內容</td></tr></thead><tbody><tr><td>甲說</td><td>肯定</td></tr></tbody></table><ul><li><p>要件一</p></li></ul><code>a+b</code><p>提示長度 `
	if !strings.HasPrefix(notes[0].Summary, want) {
		t.Errorf("講義內容不符：\n%s", notes[0].Summary)
	}
	if notes[0].Intro != "這是簡介。" || len(notes[0].Questions) != 2 || len(notes[0].Warnings) != 0 || !strings.Contains(notes[0].URL, "/app/chat") {
		t.Errorf("%+v", notes[0])
	}
	if len(notes[1].Questions) != 0 || len(notes[1].Warnings) != 1 || notes[1].Summary == "" {
		t.Errorf("測驗格式錯誤時應保留講義並警告：%+v", notes[1])
	}

	// 以網站真正的匯入程式解析。
	data, err := exportNotes(notes, true)
	if err != nil {
		t.Fatal(err)
	}
	root, _ := filepath.Abs("../..")
	if _, err := os.Stat(filepath.Join(root, "node_modules", "papaparse")); err != nil {
		t.Skip("未安裝網站套件，略過匯入檢查")
	}
	command := exec.Command("node", "--input-type=module", "-e", `
		import { parseCustomNotes } from './utils/customNoteImport.js';
		let text = ''; for await (const part of process.stdin) text += part;
		console.log(JSON.stringify(parseCustomNotes('notes.json', text)));`)
	command.Dir, command.Stdin = root, strings.NewReader(string(data))
	output, err := command.CombinedOutput()
	var parsed struct {
		Notes []struct {
			Subject, Topic, Introduction, Summary string
			URLs                                  string     `json:"associated_urls"`
			Questions                             []Question `json:"quiz_questions"`
		}
		Warnings []string
	}
	if err != nil || json.Unmarshal(output, &parsed) != nil {
		t.Fatalf("%v %s", err, output)
	}
	first := parsed.Notes[0]
	if len(parsed.Notes) != 2 || len(parsed.Warnings) != 0 || first.Topic != "第 1 講 登記" || first.Subject != "民法物權" || first.Introduction != "這是簡介。" ||
		!strings.Contains(first.Summary, "<table><thead><tr><td>學說</td>") || len(first.Questions) != 2 || first.Questions[0] != notes[0].Questions[0] || !strings.Contains(first.URLs, "/app/chat") {
		t.Errorf("%s", output)
	}

	// 已完成的主題不重做；手動擷取取代指定欄位。
	if err := f.runner.Start(true); err == nil {
		t.Error("全部完成時應提示")
	}
	if err := f.runner.CaptureCurrent("民法物權", "第 1 講 登記", "personal_notes"); err != nil {
		t.Fatal(err)
	}
	if notes = f.store.Notes(); len(notes) != 2 || len(notes[0].Personal) != 1 || notes[0].Summary == "" {
		t.Errorf("%+v", notes[0])
	}
}

func TestPauseOnLimit(t *testing.T) {
	t.Parallel()
	f := setup(t)
	log := f.run(t, "第 1 講\n達到上限\n第 3 講")
	if len(f.store.Notes()) != 1 || !strings.Contains(log, "已暫停") || !strings.Contains(log, "用量上限") {
		t.Error(log)
	}
}

func TestPauseWhenSignedOut(t *testing.T) {
	t.Parallel()
	f := setup(t)
	f.mode = "signin"
	if log := f.run(t, "第 1 講"); !strings.Contains(log, "尚未登入") || len(f.store.Notes()) != 0 {
		t.Error(log)
	}
}

func TestStopAndClosedWindow(t *testing.T) {
	t.Parallel()
	f := setup(t)
	settings := f.store.Settings()
	settings.Topics = "第 1 講"
	f.store.SaveSettings(settings)
	if err := f.runner.Start(true); err != nil {
		t.Fatal(err)
	}
	if err := f.runner.Open(); err != errBusy {
		t.Error("執行期間應拒絕其他動作", err)
	}
	time.Sleep(1500 * time.Millisecond)
	f.runner.Stop()
	time.Sleep(500 * time.Millisecond)
	if f.runner.Status().Running || len(f.store.Notes()) != 0 {
		t.Error("沒有停止")
	}
	f.runner.page.call(context.Background(), "Browser.close", nil, nil)
	time.Sleep(time.Second)
	// 關閉視窗後再次開始會重新開啟。
	if log := f.run(t, "第 1 講"); len(f.store.Notes()) != 1 {
		t.Error(log)
	}
}
