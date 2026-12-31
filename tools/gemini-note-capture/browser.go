package main

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

func findBrowser(custom string) (string, error) {
	if custom != "" {
		if info, err := os.Stat(custom); err != nil || info.IsDir() {
			return "", fmt.Errorf("找不到指定的瀏覽器：%s", custom)
		}
		return custom, nil
	}
	if runtime.GOOS != "windows" {
		for _, name := range []string{"google-chrome", "microsoft-edge", "chromium"} {
			if path, err := exec.LookPath(name); err == nil {
				return path, nil
			}
		}
		return "", errors.New("找不到 Chrome 或 Edge")
	}
	for _, relative := range []string{`Google\Chrome\Application\chrome.exe`, `Microsoft\Edge\Application\msedge.exe`} {
		for _, root := range []string{"ProgramFiles", "ProgramFiles(x86)", "LocalAppData"} {
			if base := os.Getenv(root); base != "" {
				path := filepath.Join(base, relative)
				if _, err := os.Stat(path); err == nil {
					return path, nil
				}
			}
		}
	}
	return "", errors.New("找不到 Chrome 或 Edge，請在「進階設定」填寫瀏覽器位置")
}

func readPort(profile string) int {
	data, err := os.ReadFile(filepath.Join(profile, "DevToolsActivePort"))
	if err != nil {
		return 0
	}
	port, _ := strconv.Atoi(strings.TrimSpace(strings.SplitN(string(data), "\n", 2)[0]))
	if port == 0 {
		return 0
	}
	var version map[string]any
	if browserRequest(http.MethodGet, fmt.Sprintf("http://127.0.0.1:%d/json/version", port), &version) != nil {
		return 0
	}
	return port
}

// launchBrowser 以專用的使用者資料夾開啟瀏覽器，不接觸平常使用的 Chrome 資料。
func launchBrowser(profile, startURL, custom string, extra ...string) (int, error) {
	if port := readPort(profile); port != 0 {
		return port, nil // 上次開啟的視窗還在
	}
	path, err := findBrowser(custom)
	if err != nil {
		return 0, err
	}
	if err := os.MkdirAll(profile, 0o700); err != nil {
		return 0, err
	}
	os.Remove(filepath.Join(profile, "DevToolsActivePort"))
	args := append([]string{
		"--user-data-dir=" + profile, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check",
		// 視窗被遮住時仍持續更新畫面，否則回答會停在一半。
		"--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
	}, extra...)
	command := exec.Command(path, append(args, startURL)...)
	if err := command.Start(); err != nil {
		return 0, fmt.Errorf("無法開啟瀏覽器：%w", err)
	}
	go command.Wait()
	for deadline := time.Now().Add(30 * time.Second); time.Now().Before(deadline); time.Sleep(200 * time.Millisecond) {
		if port := readPort(profile); port != 0 {
			return port, nil
		}
	}
	return 0, errors.New("瀏覽器沒有回應；請關閉先前由本工具開啟的 Gemini 視窗後重試")
}

func openInDefaultBrowser(address string) error {
	if runtime.GOOS == "windows" {
		return exec.Command("rundll32", "url.dll,FileProtocolHandler", address).Start()
	}
	return exec.Command("xdg-open", address).Start()
}
