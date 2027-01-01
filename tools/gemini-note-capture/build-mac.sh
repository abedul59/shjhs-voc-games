#!/bin/sh
set -e
cd "$(dirname "$0")"
python3 -m pip install -r requirements.txt pyinstaller==6.22.3
python3 -m PyInstaller --noconfirm --clean --windowed --name GeminiNoteCapture --osx-bundle-identifier tw.gemini-note-capture --add-data "page.js:." app.py
echo "Created dist/GeminiNoteCapture.app"
