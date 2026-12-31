package main

import (
	"crypto/rand"
	"crypto/subtle"
	_ "embed"
	"encoding/json"
	"io"
	"net/http"
	"slices"
)

//go:embed page.js
var pageScript string

//go:embed panel.html
var panelHTML []byte

type Server struct {
	mux   *http.ServeMux
	host  string
	token string
}

func newServer(store *Store, runner *Runner, host string) *Server {
	server := &Server{mux: http.NewServeMux(), host: host, token: rand.Text()}
	handle := func(route string, action func(body []byte) (any, error)) {
		server.mux.HandleFunc(route, func(w http.ResponseWriter, request *http.Request) {
			body, err := io.ReadAll(http.MaxBytesReader(w, request.Body, 4<<20))
			var result any
			if err == nil {
				result, err = action(body)
			}
			if err != nil {
				respond(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
				return
			}
			respond(w, http.StatusOK, result)
		})
	}
	ok := map[string]bool{"ok": true}
	handle("GET /api/settings", func([]byte) (any, error) { return store.Settings(), nil })
	handle("PUT /api/settings", func(body []byte) (any, error) {
		var settings Settings
		if err := json.Unmarshal(body, &settings); err != nil {
			return nil, err
		}
		if _, err := parseTopics(settings.Topics); err != nil {
			return nil, err
		}
		if err := store.SaveSettings(settings); err != nil {
			return nil, err
		}
		return store.Settings(), nil
	})
	handle("GET /api/defaults", func([]byte) (any, error) { return defaultSettings(), nil })
	handle("GET /api/status", func([]byte) (any, error) { return runner.Status(), nil })
	handle("GET /api/notes", func([]byte) (any, error) { return store.Notes(), nil })
	handle("POST /api/open", func([]byte) (any, error) { return ok, runner.Open() })
	handle("POST /api/check", func([]byte) (any, error) { return runner.Check() })
	handle("POST /api/stop", func([]byte) (any, error) { runner.Stop(); return ok, nil })
	handle("POST /api/start", func(body []byte) (any, error) {
		var options struct {
			SkipDone bool `json:"skipDone"`
		}
		if err := json.Unmarshal(body, &options); err != nil {
			return nil, err
		}
		return ok, runner.Start(options.SkipDone)
	})
	handle("POST /api/capture", func(body []byte) (any, error) {
		var form struct{ Subject, Topic, Field string }
		if err := json.Unmarshal(body, &form); err != nil {
			return nil, err
		}
		return ok, runner.CaptureCurrent(form.Subject, form.Topic, form.Field)
	})
	handle("POST /api/delete", func(body []byte) (any, error) {
		var form struct{ ID string }
		if err := json.Unmarshal(body, &form); err != nil {
			return nil, err
		}
		return ok, store.DeleteNote(form.ID)
	})
	handle("POST /api/export", func(body []byte) (any, error) {
		var form struct{ IDs []string }
		if err := json.Unmarshal(body, &form); err != nil {
			return nil, err
		}
		var notes []Note
		for _, note := range store.Notes() {
			if slices.Contains(form.IDs, note.ID) {
				notes = append(notes, note)
			}
		}
		data, err := exportNotes(notes, store.Settings().SaveLink)
		return json.RawMessage(data), err
	})
	return server
}

func (s *Server) address() string { return "http://" + s.host + "/?key=" + s.token }

// 只接受帶有本次密鑰的本機請求，其他網站無法操作。
func (s *Server) ServeHTTP(w http.ResponseWriter, request *http.Request) {
	key := request.Header.Get("X-Key")
	if request.URL.Path == "/" {
		key = request.URL.Query().Get("key")
	}
	if request.Host != s.host || subtle.ConstantTimeCompare([]byte(key), []byte(s.token)) != 1 {
		http.Error(w, "請使用程式視窗顯示的控制台網址。", http.StatusForbidden)
		return
	}
	header := w.Header()
	header.Set("Cache-Control", "no-store")
	header.Set("X-Content-Type-Options", "nosniff")
	header.Set("Referrer-Policy", "no-referrer")
	if request.URL.Path == "/" {
		header.Set("Content-Type", "text/html; charset=utf-8")
		header.Set("X-Frame-Options", "DENY")
		w.Write(panelHTML)
		return
	}
	s.mux.ServeHTTP(w, request)
}

func respond(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	encoder := json.NewEncoder(w)
	encoder.SetEscapeHTML(false)
	encoder.Encode(value)
}
