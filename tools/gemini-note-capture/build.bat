@echo off
cd /d "%~dp0"
python -m pip install -r requirements.txt pyinstaller==6.22.3 || goto failed
python -m PyInstaller --noconfirm --clean --onefile --windowed --name GeminiNoteCapture --add-data "page.js;." app.py || goto failed
echo Created dist\GeminiNoteCapture.exe
pause
exit /b 0
:failed
echo Build failed
pause
exit /b 1
