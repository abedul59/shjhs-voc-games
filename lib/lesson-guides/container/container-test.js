import { code } from '../code.js';

/** 測試腳本的共用開頭：使用本次專用的名稱，結束時只清除自己建立的資源。 */
const PRELUDE = code`#!/usr/bin/env bash
set -euo pipefail
cd "$(mktemp -d)"
run="labtest$$x"   # 所有容器、網路、volume 與映像都包含這個名稱

cleanup() {
  docker ps -aq --filter "name=$run" | xargs -r docker rm -fv
  docker network ls -q --filter "name=$run" | xargs -r docker network rm
  docker volume ls -q --filter "name=$run" | xargs -r docker volume rm
  docker images --format '{{.Repository}} {{if eq .Tag "<none>"}}{{.ID}}{{else}}{{.Repository}}:{{.Tag}}{{end}}' |
    awk -v run="$run" 'index($1, run) { print $2 }' | xargs -r docker rmi -f
}
trap 'cleanup >/dev/null 2>&1 || true' EXIT

# check 名稱 預期 實際
check() {
  if [ "$2" != "$3" ]; then echo "失敗：$1（預期「$2」，實際「$3」）"; exit 1; fi
}
# 執行指令並只印出結束代碼
status() { "$@" >/dev/null 2>&1 && echo 0 || echo $?; }
# 重試指令直到成功，最多 30 秒
wait_for() { for _ in $(seq 60); do "$@" >/dev/null 2>&1 && return 0; sleep 0.5; done; return 1; }

`;

export const containerTest = (...args) => `${PRELUDE}${code(...args)}\necho '全部通過'`;
