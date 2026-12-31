@echo off
chcp 65001 >nul
rem 需要先安裝 Go 1.24 以上：https://go.dev/dl/
cd /d "%~dp0"
go build -trimpath -ldflags "-s -w" -o Gemini筆記擷取工具.exe .
if errorlevel 1 (echo 建置失敗) else (echo 已產生 Gemini筆記擷取工具.exe)
pause
