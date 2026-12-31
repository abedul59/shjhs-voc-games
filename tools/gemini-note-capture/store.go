package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

type Step struct {
	Name    string `json:"name"`
	Field   string `json:"field"` // summary、introduction、transcript、personal_notes、quiz
	Prompt  string `json:"prompt"`
	Enabled bool   `json:"enabled"`
}

type Selectors struct {
	Editor   []string `json:"editor"`
	Send     []string `json:"send"`
	Stop     []string `json:"stop"`
	Response []string `json:"response"`
	Content  []string `json:"content"`
}

type Settings struct {
	Subject   string    `json:"subject"`
	Topics    string    `json:"topics"`
	StartURL  string    `json:"startUrl"`
	Browser   string    `json:"browser"`
	Interval  int       `json:"interval"` // 每次送出之間的秒數
	Timeout   int       `json:"timeout"`  // 單次回答的上限（分鐘）
	SaveLink  bool      `json:"saveLink"`
	Steps     []Step    `json:"steps"`
	Selectors Selectors `json:"selectors"`
}

type Note struct {
	ID        string     `json:"id"`
	Subject   string     `json:"subject"`
	Topic     string     `json:"topic"`
	Intro     string     `json:"introduction"`
	Summary   string     `json:"summary"`
	Extra     string     `json:"transcript"`
	Personal  []string   `json:"personal_notes"`
	Questions []Question `json:"quiz_questions"`
	URL       string     `json:"url"`
	Warnings  []string   `json:"warnings"`
	Created   time.Time  `json:"created"`
}

var fields = map[string]bool{"summary": true, "introduction": true, "transcript": true, "personal_notes": true, "quiz": true}

const geminiURL = "https://gemini.google.com/app"

func defaultSelectors() Selectors {
	return Selectors{
		Editor:   []string{`rich-textarea .ql-editor[contenteditable="true"]`, `[data-test-id="prompt-input"][contenteditable="true"]`, `.ql-editor[contenteditable="true"]`, `div[role="textbox"][contenteditable="true"]`},
		Send:     []string{`button.send-button:not(.stop)`, `[data-test-id="send-button-container"] button`, `button[aria-label="傳送訊息"]`, `button[aria-label="提交"]`, `button[aria-label="Send message"]`, `button[aria-label="Submit"]`},
		Stop:     []string{`button.send-button.stop`, `button[aria-label*="停止回覆"]`, `button[aria-label*="停止生成"]`, `button[aria-label*="停止產生"]`, `button[aria-label*="Stop response"]`, `button[aria-label*="Stop generating"]`},
		Response: []string{`model-response`, `[data-test-id="model-response"]`, `.model-response-text`},
		Content:  []string{`message-content .markdown`, `message-content`, `.model-response-text .markdown`, `.markdown`},
	}
}

func defaultSettings() Settings {
	return Settings{
		StartURL: geminiURL, Interval: 20, Timeout: 8, SaveLink: true, Selectors: defaultSelectors(),
		Steps: []Step{
			{Name: "講義", Field: "summary", Enabled: true, Prompt: "你是臺灣司法官與律師考試的教學老師。請以繁體中文撰寫「{{科目}}」科目中「{{主題}}」的完整講義。\n\n{{補充}}\n\n請依序包含：\n1. 核心概念與體系位置\n2. 相關條文（寫出法規名稱與條號，說明要件與效果）\n3. 學說與實務見解的爭點，以表格比較\n4. 重要實務見解\n5. 考試答題架構與常見錯誤\n6. 一個案例與解析\n\n條號、判決字號或年度不確定時，請標示「待查證」，不要自行編造。直接從講義內容開始，不要加入開場白與結尾提問。"},
			{Name: "簡介", Field: "introduction", Enabled: true, Prompt: "請以 80 字以內的一段純文字，寫出上述「{{主題}}」講義的簡介。只輸出簡介本身，不要標題或格式。"},
			{Name: "隨堂測驗", Field: "quiz", Enabled: true, Prompt: "請依上述「{{主題}}」講義設計 5 題單選題，每題四個選項、只有一個正確答案，並說明每個選項正確或錯誤的理由。\n\n只輸出一個 JSON 程式碼區塊，內容為陣列，每一題使用以下欄位：\n[{\"question_text\":\"題目\",\"opt_a\":\"選項A\",\"opt_b\":\"選項B\",\"opt_c\":\"選項C\",\"opt_d\":\"選項D\",\"answer\":\"A\",\"exp_a_text\":\"A 的理由\",\"exp_b_text\":\"B 的理由\",\"exp_c_text\":\"C 的理由\",\"exp_d_text\":\"D 的理由\"}]\n\n文字內請使用「」，不要使用英文雙引號。"},
		},
	}
}

func (s *Settings) normalize(allowed func(*url.URL) bool) error {
	address, err := url.Parse(strings.TrimSpace(s.StartURL))
	if err != nil || !allowed(address) {
		return errors.New("Gemini 網址必須以 https://gemini.google.com/ 開頭")
	}
	s.StartURL = address.String()
	s.Subject = strings.TrimSpace(s.Subject)
	s.Browser = strings.Trim(strings.TrimSpace(s.Browser), `"`)
	s.Interval = min(max(s.Interval, 10), 600)
	s.Timeout = min(max(s.Timeout, 1), 30)
	for _, step := range s.Steps {
		if !fields[step.Field] {
			return fmt.Errorf("步驟「%s」的存放位置不正確", step.Name)
		}
		if step.Enabled && strings.TrimSpace(step.Prompt) == "" {
			return fmt.Errorf("步驟「%s」沒有填寫提示", step.Name)
		}
	}
	defaults := defaultSelectors()
	for _, pair := range [][2]*[]string{{&s.Selectors.Editor, &defaults.Editor}, {&s.Selectors.Send, &defaults.Send}, {&s.Selectors.Stop, &defaults.Stop}, {&s.Selectors.Response, &defaults.Response}, {&s.Selectors.Content, &defaults.Content}} {
		if len(*pair[0]) == 0 {
			*pair[0] = *pair[1]
		}
	}
	return nil
}

type Topic struct{ Title, Extra string }

// parseTopics：每行一個主題，可用「｜」加入補充說明；空行與 # 開頭略過。
func parseTopics(text string) ([]Topic, error) {
	var topics []Topic
	seen := map[string]bool{}
	for _, line := range strings.Split(text, "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		title, extra, _ := strings.Cut(strings.Replace(line, "|", "｜", 1), "｜")
		title = strings.TrimSpace(title)
		if title == "" {
			return nil, fmt.Errorf("「%s」沒有主題名稱", line)
		}
		if seen[title] {
			return nil, fmt.Errorf("主題「%s」重複", title)
		}
		seen[title] = true
		topics = append(topics, Topic{title, strings.TrimSpace(extra)})
	}
	return topics, nil
}

var blankLines = regexp.MustCompile(`\n{3,}`)

func fillPrompt(prompt, subject string, topic Topic) string {
	text := strings.NewReplacer("{{科目}}", subject, "{{主題}}", topic.Title, "{{補充}}", topic.Extra).Replace(strings.ReplaceAll(prompt, "\r\n", "\n"))
	return strings.TrimSpace(blankLines.ReplaceAllString(text, "\n\n"))
}

// Store 將設定與結果保存在本機；每完成一講就寫入，中途關閉也不會遺失。
type Store struct {
	mu       sync.Mutex
	dir      string
	settings Settings
	notes    []Note
	allowed  func(*url.URL) bool
}

func isGemini(address *url.URL) bool {
	return address.Scheme == "https" && address.Host == "gemini.google.com" && address.User == nil
}

func openStore(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return nil, err
	}
	store := &Store{dir: dir, settings: defaultSettings(), allowed: isGemini}
	for name, out := range map[string]any{"settings.json": &store.settings, "notes.json": &store.notes} {
		data, err := os.ReadFile(filepath.Join(dir, name))
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			return nil, err
		}
		if err := json.Unmarshal(data, out); err != nil {
			return nil, fmt.Errorf("無法讀取 %s：%w", filepath.Join(dir, name), err)
		}
	}
	return store, nil
}

func (s *Store) write(name string, value any) error {
	data, err := json.MarshalIndent(value, "", "  ")
	if err != nil {
		return err
	}
	path := filepath.Join(s.dir, name)
	if err := os.WriteFile(path+".tmp", data, 0o600); err != nil {
		return err
	}
	return os.Rename(path+".tmp", path)
}

func (s *Store) Settings() Settings {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.settings
}

func (s *Store) SaveSettings(settings Settings) error {
	if err := settings.normalize(s.allowed); err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.write("settings.json", settings); err != nil {
		return err
	}
	s.settings = settings
	return nil
}

func (s *Store) Notes() []Note {
	s.mu.Lock()
	defer s.mu.Unlock()
	return append([]Note{}, s.notes...)
}

// SaveNote 以科目與主題辨識；重新產生時取代舊的結果。
func (s *Store) SaveNote(note Note) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	notes := append([]Note{}, s.notes...)
	replaced := false
	for i := range notes {
		if notes[i].Subject == note.Subject && notes[i].Topic == note.Topic {
			note.ID = notes[i].ID
			notes[i], replaced = note, true
		}
	}
	if !replaced {
		notes = append(notes, note)
	}
	return s.replace(notes)
}

func (s *Store) DeleteNote(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	notes := []Note{}
	for _, note := range s.notes {
		if note.ID != id {
			notes = append(notes, note)
		}
	}
	return s.replace(notes)
}

func (s *Store) replace(notes []Note) error {
	if err := s.write("notes.json", notes); err != nil {
		return err
	}
	s.notes = notes
	return nil
}

func (s *Store) Has(subject, topic string) bool {
	for _, note := range s.Notes() {
		if note.Subject == subject && note.Topic == topic {
			return true
		}
	}
	return false
}

// exportNotes 產生「個人讀書筆記專區」可直接匯入的 JSON；順序與選取順序相同。
func exportNotes(notes []Note, saveLink bool) ([]byte, error) {
	if len(notes) == 0 {
		return nil, errors.New("請先勾選要匯出的筆記")
	}
	rows := make([]map[string]any, 0, len(notes))
	for _, note := range notes {
		if note.Subject != notes[0].Subject {
			return nil, errors.New("一次只能匯出同一個科目")
		}
		personal, questions, link := note.Personal, note.Questions, ""
		if personal == nil {
			personal = []string{}
		}
		if questions == nil {
			questions = []Question{}
		}
		if saveLink && note.URL != "" {
			address := html.EscapeString(note.URL)
			link = `<p>Gemini 對話：<a href="` + address + `">` + address + `</a></p>`
		}
		rows = append(rows, map[string]any{
			"subject": note.Subject, "topic": note.Topic, "introduction": note.Intro, "summary": note.Summary, "transcript": note.Extra,
			"personal_notes": personal, "associated_urls": link, "quiz_questions": questions,
		})
	}
	return json.MarshalIndent(map[string]any{"course_notes": rows}, "", "  ")
}
