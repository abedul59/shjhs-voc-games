// gemini-note-capture 依預先設定的提示操作 Gemini 網頁，並匯出成讀書筆記專區可匯入的 JSON。
package main

import (
	"bufio"
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"time"
)

func main() {
	if err := start(); err != nil {
		fmt.Fprintln(os.Stderr, "無法啟動：", err)
		fmt.Fprintln(os.Stderr, "按 Enter 關閉。")
		bufio.NewReader(os.Stdin).ReadString('\n')
		os.Exit(1)
	}
}

func start() error {
	cache, err := os.UserCacheDir() // Windows 為 %LocalAppData%
	if err != nil {
		return err
	}
	dir := flag.String("data", filepath.Join(cache, "GeminiNoteCapture"), "資料保存位置")
	quiet := flag.Bool("no-open", false, "不自動開啟控制台")
	flag.Parse()

	store, err := openStore(*dir)
	if err != nil {
		return err
	}
	// 固定連接埠可避免同時開啟兩份而互相覆寫資料。
	listener, err := net.Listen("tcp", "127.0.0.1:47631")
	if err != nil {
		return fmt.Errorf("本工具可能已經開啟，請先關閉先前的視窗（%w）", err)
	}
	runner := newRunner(store, func(browser string) (int, error) {
		return launchBrowser(filepath.Join(*dir, "browser"), store.Settings().StartURL, browser)
	})
	server := newServer(store, runner, listener.Addr().String())
	fmt.Println("Gemini 筆記擷取工具")
	fmt.Println("控制台：", server.address())
	fmt.Println("資料位置：", *dir)
	fmt.Println("使用期間請保留這個視窗；關閉視窗即結束程式。")
	if !*quiet {
		if err := openInDefaultBrowser(server.address()); err != nil {
			fmt.Println("請自行以瀏覽器開啟上方的控制台網址。")
		}
	}
	return (&http.Server{Handler: server, ReadHeaderTimeout: 10 * time.Second}).Serve(listener)
}
