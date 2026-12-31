package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// Page 以 Chrome DevTools Protocol 控制一個分頁，只使用本工具需要的幾個指令。
type Page struct {
	conn    *websocket.Conn
	writeMu sync.Mutex
	mu      sync.Mutex
	nextID  int
	pending map[int]chan cdpReply
	closed  chan struct{}
}

type cdpReply struct {
	ID     int             `json:"id"`
	Result json.RawMessage `json:"result"`
	Error  *struct {
		Message string `json:"message"`
	} `json:"error"`
}

type target struct {
	ID    string `json:"id"`
	Type  string `json:"type"`
	URL   string `json:"url"`
	WSURL string `json:"webSocketDebuggerUrl"`
}

// 本機連線不可經過系統代理。
var localClient = &http.Client{Timeout: 5 * time.Second, Transport: &http.Transport{Proxy: nil}}

var errPageClosed = errors.New("Gemini 視窗已關閉，請按「開啟 Gemini」重新開啟")

func browserRequest(method, address string, out any) error {
	request, err := http.NewRequest(method, address, nil)
	if err != nil {
		return err
	}
	response, err := localClient.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	body, err := io.ReadAll(io.LimitReader(response.Body, 8<<20))
	if err != nil {
		return err
	}
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("瀏覽器回應 %d", response.StatusCode)
	}
	return json.Unmarshal(body, out)
}

// openPage 找出網址屬於 base 的分頁；沒有時建立新分頁。
func openPage(port int, base string) (*Page, error) {
	root := fmt.Sprintf("http://127.0.0.1:%d", port)
	var targets []target
	if err := browserRequest(http.MethodGet, root+"/json/list", &targets); err != nil {
		return nil, err
	}
	wanted, err := url.Parse(base)
	if err != nil {
		return nil, err
	}
	var found *target
	for i, item := range targets {
		current, err := url.Parse(item.URL)
		if err == nil && item.Type == "page" && current.Host == wanted.Host {
			found = &targets[i]
			break
		}
	}
	if found == nil {
		found = &target{}
		if err := browserRequest(http.MethodPut, root+"/json/new?"+url.QueryEscape(base), found); err != nil {
			return nil, err
		}
	}
	if !strings.HasPrefix(found.WSURL, "ws://") {
		return nil, errors.New("無法連接分頁，請關閉該視窗的開發人員工具後重試")
	}
	conn, _, err := (&websocket.Dialer{HandshakeTimeout: 5 * time.Second}).Dial(found.WSURL, nil)
	if err != nil {
		return nil, err
	}
	page := &Page{conn: conn, pending: map[int]chan cdpReply{}, closed: make(chan struct{})}
	go page.read()
	// 視窗在背景時仍視為有焦點，回答才會持續更新。
	if err := page.call(context.Background(), "Emulation.setFocusEmulationEnabled", map[string]any{"enabled": true}, nil); err != nil {
		page.Close()
		return nil, err
	}
	return page, nil
}

func (p *Page) read() {
	defer close(p.closed)
	for {
		var reply cdpReply
		if err := p.conn.ReadJSON(&reply); err != nil {
			return
		}
		p.mu.Lock()
		channel := p.pending[reply.ID]
		delete(p.pending, reply.ID)
		p.mu.Unlock()
		if channel != nil {
			channel <- reply
		}
	}
}

func (p *Page) Close() { p.conn.Close() }

func (p *Page) Alive() bool {
	select {
	case <-p.closed:
		return false
	default:
		return true
	}
}

func (p *Page) call(ctx context.Context, method string, params any, out any) error {
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	channel := make(chan cdpReply, 1)
	p.mu.Lock()
	p.nextID++
	id := p.nextID
	p.pending[id] = channel
	p.mu.Unlock()
	defer func() {
		p.mu.Lock()
		delete(p.pending, id)
		p.mu.Unlock()
	}()
	p.writeMu.Lock()
	err := p.conn.WriteJSON(map[string]any{"id": id, "method": method, "params": params})
	p.writeMu.Unlock()
	if err != nil {
		return errPageClosed
	}
	select {
	case reply := <-channel:
		if reply.Error != nil {
			return errors.New(reply.Error.Message)
		}
		if out == nil {
			return nil
		}
		return json.Unmarshal(reply.Result, out)
	case <-p.closed:
		return errPageClosed
	case <-ctx.Done():
		return ctx.Err()
	}
}

// Eval 執行 pageScript 內的函式，並將回傳值解析到 out。
func (p *Page) Eval(ctx context.Context, function string, out any, args ...any) error {
	encoded, err := json.Marshal(args)
	if err != nil {
		return err
	}
	expression := fmt.Sprintf("(() => {%s\nreturn %s(...%s);})()", pageScript, function, encoded)
	var reply struct {
		Result struct {
			Value json.RawMessage `json:"value"`
		} `json:"result"`
		Exception *struct {
			Text      string `json:"text"`
			Exception struct {
				Description string `json:"description"`
			} `json:"exception"`
		} `json:"exceptionDetails"`
	}
	err = p.call(ctx, "Runtime.evaluate", map[string]any{"expression": expression, "returnByValue": true, "awaitPromise": true}, &reply)
	if err != nil {
		return err
	}
	if reply.Exception != nil {
		return fmt.Errorf("畫面操作失敗：%s", strings.SplitN(reply.Exception.Exception.Description+reply.Exception.Text, "\n", 2)[0])
	}
	if out == nil || len(reply.Result.Value) == 0 {
		return nil
	}
	return json.Unmarshal(reply.Result.Value, out)
}

func (p *Page) Navigate(ctx context.Context, address string) error {
	return p.call(ctx, "Page.navigate", map[string]any{"url": address}, nil)
}

func (p *Page) InsertText(ctx context.Context, text string) error {
	return p.call(ctx, "Input.insertText", map[string]any{"text": text}, nil)
}

func (p *Page) PressEnter(ctx context.Context) error {
	key := map[string]any{"type": "keyDown", "key": "Enter", "code": "Enter", "windowsVirtualKeyCode": 13, "text": "\r"}
	if err := p.call(ctx, "Input.dispatchKeyEvent", key, nil); err != nil {
		return err
	}
	return p.call(ctx, "Input.dispatchKeyEvent", map[string]any{"type": "keyUp", "key": "Enter", "code": "Enter", "windowsVirtualKeyCode": 13}, nil)
}
