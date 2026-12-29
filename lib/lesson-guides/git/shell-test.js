import { code } from '../code.js';

/** 測試腳本的共用開頭：在暫存資料夾執行，任何檢查不成立就停止。 */
const PRELUDE = code`#!/usr/bin/env bash
set -euo pipefail
cd "$(mktemp -d)"

# check 名稱 預期 實際
check() {
  if [ "$2" != "$3" ]; then echo "失敗：$1（預期「$2」，實際「$3」）"; exit 1; fi
}
# 執行指令並只印出結束代碼
status() { "$@" >/dev/null 2>&1 && echo 0 || echo $?; }
# commit 檔案 內容 訊息
commit() { echo "$2" >> "$1"; git add -- "$1"; git commit -qm "$3"; }

`;

export const shellTest = (...args) => `${PRELUDE}${code(...args)}\necho '全部通過'`;
