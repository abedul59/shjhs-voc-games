import { code as c } from '../code.js';
import { containerTest as t } from './container-test.js';

export default {
  'ci-build': {
    why: '在 CI 建置映像檔，可以確保產出來自已審查的程式碼，而不是某個人的電腦。流程通常是：檢查 Dockerfile、執行測試階段、建置、掃描、以 Git 提交雜湊標示、推送，最後記錄 digest 供部署使用。同一份映像檔要依序通過測試與正式環境，不可在每個環境重新建置，否則測試過的內容與上線的內容可能不同。\n\n來自 fork 的 Pull Request 不可信任，只能建置與測試，不能取得推送權限或秘密。GitHub Actions 的權限要明確設定為最小範圍，第三方 action 以完整的提交雜湊固定。CI 主機每次都是全新的，因此需要把建置快取保存到外部，例如 type=gha 或 registry。推送成功後輸出 digest，後續的簽章與部署都使用它。',
    code: c`cd "$(mktemp -d)"
git init -q && git config user.name CI && git config user.email ci@example.test
cat > Dockerfile <<'EOF'
FROM alpine:3.21 AS test
COPY app.sh /app.sh
RUN sh /app.sh | grep -qx 'hello'

FROM alpine:3.21
ARG REVISION
LABEL org.opencontainers.image.revision=$REVISION
COPY app.sh /app.sh
USER 1000
CMD ["sh", "/app.sh"]
EOF
echo 'echo hello' > app.sh
git add . && git commit -qm 'first'

cat > ci.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
# 用法：ci.sh <pull_request|push> <映像檔名稱>
event=$1 image=$2 sha=$(git rev-parse HEAD)
[ -z "$(git status --porcelain)" ] || { echo '有未提交的修改，停止'; exit 1; }
docker build -q --target test . > /dev/null 2>&1 || { echo '測試失敗，停止'; exit 1; }
docker build -q --build-arg REVISION="$sha" -t "$image:git-$sha" . > /dev/null
echo '建置完成'
[ "$event" = push ] || { echo 'Pull Request 不推送'; exit 0; }
docker push -q "$image:git-$sha" > /dev/null
docker buildx imagetools inspect "$image:git-$sha" --format '{{.Manifest.Digest}}' > ../digest.txt
echo '已推送並記錄 digest'
EOF
git add ci.sh && git commit -qm 'ci'

docker run -d --name ci-registry -p 127.0.0.1:5000:5000 registry:3 > /dev/null; sleep 1
image=localhost:5000/app
echo '--- Pull Request'
bash ci.sh pull_request $image
echo '--- 合併到主分支'
bash ci.sh push $image

echo '--- 部署使用 digest，並能追溯原始碼'
ref="$image@$(cat ../digest.txt)"
docker run --rm "$ref" 2> /dev/null
[ "$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$ref")" = "$(git rev-parse HEAD)" ] && echo '對應到目前提交'

echo '--- 測試失敗時不會推送'
echo 'echo broken' > app.sh && git commit -qam 'broken'
bash ci.sh push $image || echo "結束代碼 $?"
curl -s http://localhost:5000/v2/app/tags/list | grep -o 'git-' | wc -l | tr -d ' '
docker rm -fv ci-registry > /dev/null
docker images -q $image | sort -u | xargs docker rmi -f > /dev/null

# .github/workflows/image.yml 的重點
# permissions: { contents: read, packages: write }
# docker/build-push-action：push: §{{ github.event_name != 'pull_request' }}
#   cache-from: type=gha   cache-to: type=gha,mode=max`,
    out: '--- Pull Request\n建置完成\nPull Request 不推送\n--- 合併到主分支\n建置完成\n已推送並記錄 digest\n--- 部署使用 digest，並能追溯原始碼\nhello\n對應到目前提交\n--- 測試失敗時不會推送\n測試失敗，停止\n結束代碼 1\n1',
    walk: ['把流程寫成腳本，開發者可以在本機重現 CI 的問題。', '有未提交的修改時停止，確保標籤中的提交雜湊能代表實際內容。', 'Pull Request 只驗證能否建置，不需要任何秘密。', 'registry 中仍只有一個 tag，失敗的版本沒有被推送。'],
    traps: [['每個環境各自重新建置', '基底或套件可能已更新，正式環境執行的是沒有測試過的內容。建置一次，並以同一個 digest 逐步推進。'], ['使用 pull_request_target 並執行 fork 的程式碼', '外部程式碼會取得儲存庫權限與秘密。對外部貢獻使用 pull_request，且不提供推送權限。']],
    task: ['以目前 Git 提交雜湊建置 ghcr.io/owner/app:git-$SHA：先將雜湊存入 SHA，再先執行 test 階段，最後建置並傳入 REVISION。', c`SHA=$(git rev-parse HEAD)
docker build --target test .
docker build --build-arg REVISION="$SHA" -t "ghcr.io/owner/app:git-$SHA" .`, ['SHA=$(git rev-parse HEAD)', 'docker build --target test .', '--build-arg REVISION="$SHA"', 'ghcr.io/owner/app:git-$SHA'], '先測試，通過後才建置正式映像檔。映像檔名稱只能使用小寫。'],
    quiz: ['為什麼映像檔應該只建置一次，再依序部署到各環境？', ['節省電費', '確保正式環境執行的就是已測試的內容', 'registry 限制', '讓 tag 較短'], 1, '重新建置可能取得不同的基底或套件；使用相同 digest 才能保證一致。'],
    test: { cases: ['推送事件應建置、推送，並產生可執行的 digest。', 'Pull Request 應完成建置，但不得推送。', '測試失敗或有未提交的修改時，必須停止且不得推送。'], code: t`mkdir repo && cd repo
git init -q && git config user.name t && git config user.email t@example.test
printf 'FROM alpine:3.21 AS test\nCOPY v /v\nRUN grep -qx ok /v\nFROM alpine:3.21\nCOPY v /v\nCMD ["cat", "/v"]\n' > Dockerfile
echo ok > v && git add . && git commit -qm init
docker run -d --name "$run-reg" -p 127.0.0.1::5000 registry:3 > /dev/null
host="localhost:$(docker port "$run-reg" 5000 | cut -d: -f2)"
wait_for curl -fs "http://$host/v2/"
image="$host/$run"

ci() {
  local sha; sha=$(git rev-parse HEAD)
  [ -z "$(git status --porcelain)" ] || return 2
  docker build -q --target test . || return 3
  docker build -q -t "$image:$sha" . || return 4
  [ "$1" = push ] || return 0
  docker push -q "$image:$sha" || return 5
}
tags() { curl -s "http://$host/v2/$run/tags/list" | node -p 'JSON.parse(require("fs").readFileSync(0)).tags?.length ?? 0'; }

result=$(status ci pull_request)
check 'PR 可建置' 0 "$result"
check 'PR 不推送' 0 "$(tags)"
result=$(status ci push)
check '推送成功' 0 "$result"
check '已有一個版本' 1 "$(tags)"
digest=$(docker buildx imagetools inspect "$image:$(git rev-parse HEAD)" --format '{{.Manifest.Digest}}')
check '以 digest 執行' 'ok' "$(docker run --rm "$image@$digest" 2>/dev/null)"

echo dirty > v
check '有未提交的修改' 2 "$(status ci push)"
git commit -qam broken
check '測試失敗' 3 "$(status ci push)"
check '沒有推送失敗的版本' 1 "$(tags)"`, debug: 'CI 失敗但本機成功時，先確認是否有未提交的檔案，再以 --no-cache --pull 在本機重建，排除快取與舊基底的影響。\n\n推送出現 denied 時，檢查工作流程的 permissions，以及該套件是否已允許這個儲存庫寫入。', quiz: ['來自 fork 的 Pull Request，CI 應該怎麼做？', ['直接推送並部署', '只建置與測試，不提供秘密與推送權限', '完全忽略', '先合併再測試'], 1, '任何人都能提出 Pull Request，因此內容必須視為不可信。'] }
  },
  'compose-production': {
    why: '小型服務使用單機 Compose 部署，是合理而且容易維護的選擇。與開發環境的差異在於：使用已建置的映像檔而不是 build、固定 tag 或 digest、設定重新啟動政策與資源上限、不掛載原始碼，只有反向代理對外開放。\n\n部署流程應該可以重複執行並能失敗回復：先拉取新映像檔，備份資料庫，執行遷移，更新服務並等待健康，最後進行 smoke test；任何一步失敗，就回到上一個版本。回滾程式很容易，回滾資料庫卻很難，因此遷移要向後相容：先新增欄位，等舊版程式完全停用後才移除舊欄位。Compose 更新單一容器時會有短暫中斷；若不能接受，需要藍綠部署或改用叢集。伺服器本身也要維護：定期更新、清理舊映像檔，並監控磁碟。',
    code: c`cd "$(mktemp -d)"
cat > compose.yaml <<'EOF'
name: prod-demo
services:
  api:
    image: prod-demo-api:§{TAG:?請指定 TAG}
    restart: unless-stopped
    init: true
    mem_limit: 128m
    pids_limit: 100
    read_only: true
    ports: ["127.0.0.1:8080:3000"]
    healthcheck: { test: "wget -qO- http://127.0.0.1:3000/health || exit 1", interval: 1s, timeout: 2s, retries: 5 }
EOF
release() { # 版本 健康狀態碼
  printf 'FROM node:22-alpine\nUSER node\nCMD ["node", "-e", "require(´http´).createServer((q, s) => { s.statusCode = %s; s.end(´%s´) }).listen(3000)"]\n' "$2" "$1" | tr '´' "'" |
    docker build -q -t "prod-demo-api:$1" - > /dev/null
}
release 1.0.0 200; release 1.1.0 200; release 1.2.0 500

cat > deploy.sh <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
new=$1
previous=$(cat current 2>/dev/null || true)
start() { TAG=$1 docker compose up -d --wait --wait-timeout 30 > /dev/null 2>&1; }
docker image inspect "prod-demo-api:$new" > /dev/null 2>&1 || { echo "找不到 $new，沒有變更"; exit 1; }
if start "$new"; then
  echo "$new" > current; echo "已部署 $new"
else
  echo "$new 不健康"
  [ -n "$previous" ] && start "$previous" && echo "已回復到 $previous"
  exit 1
fi
EOF

serving() { curl -s http://127.0.0.1:8080; echo; }
bash deploy.sh 1.0.0; bash deploy.sh 1.1.0
echo "服務中：$(serving)"
echo '--- 部署有問題的版本'
bash deploy.sh 1.2.0 || echo "部署失敗，代碼 $?"
echo "服務中：$(serving)；紀錄：$(cat current)"
echo '--- 部署不存在的版本'
bash deploy.sh 9.9.9 || true
echo "服務中：$(serving)"

TAG=1.1.0 docker compose down > /dev/null 2>&1
docker images -q prod-demo-api | sort -u | xargs docker rmi -f > /dev/null`,
    out: '已部署 1.0.0\n已部署 1.1.0\n服務中：1.1.0\n--- 部署有問題的版本\n1.2.0 不健康\n已回復到 1.1.0\n部署失敗，代碼 1\n服務中：1.1.0；紀錄：1.1.0\n--- 部署不存在的版本\n找不到 9.9.9，沒有變更\n服務中：1.1.0',
    walk: ['TAG 是必填，避免忘記指定時部署到錯誤的版本。', '--wait 只有在健康檢查通過時才會成功，因此能作為判斷依據。', 'current 記錄目前版本，回復時不需要憑記憶。', '拉取或尋找映像檔在變更服務之前完成，失敗時不影響使用者。'],
    traps: [['在伺服器上 git pull 後直接 build', '伺服器需要建置工具，也可能產生未測試的內容。由 CI 建置，伺服器只拉取指定版本。'], ['回復程式版本後，仍因資料表結構改變而失敗', '遷移不相容。將移除欄位等變更分成多次發布，並在遷移前備份。']],
    task: ['以版本 1.1.0 部署：先拉取映像檔，再背景啟動並等待健康；兩個指令都以 TAG 環境變數指定版本。', c`TAG=1.1.0 docker compose pull
TAG=1.1.0 docker compose up -d --wait`, ['TAG=1.1.0 docker compose pull', 'TAG=1.1.0 docker compose up -d --wait'], '先拉取可以縮短服務更新的時間。'],
    quiz: ['要讓程式能安全回滾，資料庫遷移應該？', ['每次刪除重建', '保持向後相容，移除欄位延到之後的版本', '在程式之後執行', '由使用者手動處理'], 1, '回滾時舊程式仍需使用目前的資料表，因此結構必須同時支援兩個版本。'],
    test: { cases: ['部署健康的新版本後，應提供新內容。', '重複部署同一版本時，應成功且不重建容器。', '新版本不健康或不存在時，必須維持或回復到原本版本。'], code: t`cat > compose.yaml <<'EOF'
services:
  web:
    image: "§{IMAGE:?}"
    init: true
    ports: ["127.0.0.1::80"]
    healthcheck: { test: "test -f /healthy", interval: 1s, retries: 2 }
EOF
build() { # 版本 是否健康
  printf 'FROM nginx:1.29-alpine\nRUN echo %s > /usr/share/nginx/html/index.html%s\n' "$1" "$2" | docker build -q -t "$run:$1" - > /dev/null
}
build 1 ' && touch /healthy'; build 2 ' && touch /healthy'; build bad ''
dc() { IMAGE="$run:$1" docker compose -p "$run" "§{@:2}"; }
deploy() {
  docker image inspect "$run:$1" || return 2
  if dc "$1" up -d --wait --wait-timeout 15; then echo "$1" > current; return 0; fi
  dc "$(cat current)" up -d --wait && return 1
}
body() { curl -s --retry 5 --retry-all-errors --retry-delay 1 "http://$(docker port "$run-web-1" 80)"; }

result=$(status deploy 1)
check '第一次部署' 0 "$result"
result=$(status deploy 2)
check '更新內容' '2' "$(body)"
id=$(docker inspect -f '{{.Id}}' "$run-web-1")
result=$(status deploy 2)
check '重複部署不重建' "$id" "$(docker inspect -f '{{.Id}}' "$run-web-1")"

result=$(status deploy bad)
check '不健康時回報失敗' 1 "$result"
check '已回復' '2' "$(body)"
check '不存在的版本' 2 "$(status deploy missing)"
check '服務不受影響' '2' "$(body)"
check '版本紀錄' '2' "$(cat current)"`, debug: '部署後仍是舊內容時，查看 docker compose images 確認實際使用的映像檔，再檢查 tag 是否被重複使用或瀏覽器快取。\n\n--wait 逾時代表健康檢查沒有通過，先看服務紀錄與健康檢查輸出，不要只延長等待時間。', quiz: ['部署腳本為什麼要記錄上一個版本？', ['統計用途', '失敗時能立即回復，不必猜測', '減少磁碟空間', 'Compose 規定'], 1, '發生問題時時間緊迫，明確的紀錄能讓回復自動完成。'] }
  },
  'podman-systemd': {
    why: '在 Linux 主機上，systemd 負責服務的開機啟動、重新啟動、相依順序與日誌。Podman 沒有常駐服務，因此以 Quadlet 整合：撰寫 .container、.network、.volume 等設定檔，由 systemd 自動產生對應的服務，不需要自己寫冗長的 podman run 指令，也不必使用已過時的 podman generate systemd。\n\nrootless 的設定檔放在 ~/.config/containers/systemd，系統層級放在 /etc/containers/systemd。修改後必須執行 daemon-reload，才會重新產生服務。使用者服務預設會在登出後停止，需要以 loginctl enable-linger 啟用持續執行。[Install] 區段的 WantedBy 決定是否開機啟動，產生的服務不能使用 systemctl enable。AutoUpdate=registry 可定期檢查新映像檔，但只適合使用固定大版本 tag，而且可接受自動更新的服務。',
    code: c`cd "$(mktemp -d)"
cat > app.network <<'EOF'
[Network]
Internal=false
EOF
cat > notes.volume <<'EOF'
[Volume]
EOF
cat > notes.container <<'EOF'
[Unit]
Description=筆記 API

[Container]
Image=docker.io/library/nginx:1.29-alpine
PublishPort=127.0.0.1:8080:80
Network=app.network
Volume=notes.volume:/data
ReadOnly=true
Tmpfs=/var/cache/nginx
Tmpfs=/run
NoNewPrivileges=true
HealthCmd=wget -qO- http://127.0.0.1/
HealthInterval=30s

[Service]
Restart=on-failure
TimeoutStartSec=120

[Install]
WantedBy=default.target
EOF

echo '--- 不需啟動就能檢查產生的服務'
quadlet=/usr/lib/podman/quadlet; [ -x $quadlet ] || quadlet=/usr/libexec/podman/quadlet
QUADLET_UNIT_DIRS=$PWD $quadlet --user --dryrun > units.txt 2> errors.txt
grep '^---' units.txt | sed 's/^---//; s/---$//' | sort | xargs

echo '--- 自動加入的相依關係'
grep -E '^(Requires|After)=.*(network|volume)' units.txt | sort -u
echo '--- 實際執行的 podman 指令片段'
grep '^ExecStart=.*nginx' units.txt | grep -oE -e '--read-only|--publish [^ ]+|--security-opt[= ][^ ]+'

echo '--- 錯字會被指出'
mkdir bad && printf '[Container]\nImage=x:1\nPublishPorts=80:80\n' > bad/typo.container
QUADLET_UNIT_DIRS=$PWD/bad $quadlet --user --dryrun 2>&1 | grep -o "unsupported key '[^']*'" | head -1

# 安裝與啟動（使用者服務）
# mkdir -p ~/.config/containers/systemd && cp *.container *.network *.volume ~/.config/containers/systemd/
# systemctl --user daemon-reload
# systemctl --user start notes.service
# journalctl --user -u notes.service -f
# loginctl enable-linger "$USER"          # 登出後繼續執行`,
    out: '--- 不需啟動就能檢查產生的服務\napp-network.service notes-volume.service notes.service\n--- 自動加入的相依關係\nAfter=app-network.service\nAfter=notes-volume.service\nRequires=app-network.service\nRequires=notes-volume.service\n--- 實際執行的 podman 指令片段\n--security-opt=no-new-privileges\n--read-only\n--publish 127.0.0.1:8080:80\n--- 錯字會被指出\nunsupported key \'PublishPorts\'',
    walk: ['notes.container 會產生 notes.service，notes.volume 則產生 notes-volume.service。', '引用 app.network 時，Quadlet 會自動加入先後順序。', 'dryrun 只顯示結果，不會啟動任何服務，適合放進 CI。', '欄位名稱是 PublishPort（單數），打錯會使整個服務無法產生。'],
    traps: [['新增設定檔後出現 Unit notes.service not found', '尚未執行 daemon-reload，或設定檔有錯而沒有產生。使用 quadlet --dryrun 查看原因。'], ['登出 SSH 後服務就停止', '使用者服務預設跟隨登入工作階段。執行 loginctl enable-linger。']],
    task: ['撰寫 web.container：使用 docker.io/library/nginx:1.29-alpine，只在本機開放 8080 對應容器 80，失敗時重新啟動，並在使用者環境啟動時執行。', c`[Container]
Image=docker.io/library/nginx:1.29-alpine
PublishPort=127.0.0.1:8080:80

[Service]
Restart=on-failure

[Install]
WantedBy=default.target`, ['[Container]', 'Image=docker.io/library/nginx:1.29-alpine', 'PublishPort=127.0.0.1:8080:80', 'Restart=on-failure', 'WantedBy=default.target'], '容器設定、服務行為與開機啟動分別放在三個區段。'],
    quiz: ['修改 Quadlet 設定檔後，必須先執行什麼？', ['重新安裝 Podman', 'systemctl --user daemon-reload', 'docker compose up', 'systemctl enable'], 1, '服務由設定檔產生，重新載入後才會更新；接著再重新啟動該服務。'],
    test: { cases: ['設定檔應產生服務，並包含指定的限制。', '引用 volume 與 network 時，應自動建立相依關係。', '欄位錯誤或缺少映像檔時，必須回報失敗。'], code: t`trap - EXIT
quadlet=/usr/lib/podman/quadlet; [ -x $quadlet ] || quadlet=/usr/libexec/podman/quadlet
generate() { QUADLET_UNIT_DIRS="$PWD/$1" $quadlet --user --dryrun; }
mkdir good typo empty
printf '[Volume]\n' > good/data.volume
printf '[Network]\n' > good/net.network
cat > good/app.container <<'EOF'
[Container]
Image=docker.io/library/alpine:3.21
Volume=data.volume:/data
Network=net.network
ReadOnly=true
[Service]
Restart=always
EOF
check '設定正確' 0 "$(status generate good)"
generate good > units.txt 2>/dev/null
has() { grep -q -e "$1" units.txt; }
check '產生服務' 0 "$(status has '---app.service---')"
check '唯讀限制' 0 "$(status has '--read-only')"
check '重新啟動政策' 0 "$(status has '^Restart=always')"
check 'volume 相依' 0 "$(status has '^Requires=data-volume.service')"
check 'network 相依' 0 "$(status has '^Requires=net-network.service')"

printf '[Container]\nImage=a:1\nReadonly=true\n' > typo/a.container
check '欄位錯誤' 1 "$(status generate typo)"
printf '[Container]\nReadOnly=true\n' > empty/a.container
check '缺少映像檔' 1 "$(status generate empty)"`, debug: '服務無法啟動時，依序查看 systemctl --user status、journalctl --user -u 名稱，再以 systemctl --user cat 名稱 檢查產生的內容。\n\n第一次啟動逾時，常是因為下載映像檔花費太久；先手動 podman pull，或延長 TimeoutStartSec。', quiz: ['哪個檔案會產生 notes.service？', ['notes.container', 'notes.json', 'compose.lock', 'Dockerfile'], 0, 'Quadlet 依檔名產生服務；volume 與 network 則會加上類型後綴。'] }
  },
  'kubernetes-bridge': {
    why: 'Compose 管理一台主機上的容器；Kubernetes 管理多台主機，持續讓實際狀態符合你宣告的狀態。容器停止時自動補上、主機失效時移到其他主機、更新時逐步替換，都由控制器完成。代價是明顯較高的學習與維護成本，因此應在確實需要多主機、自動擴展或零停機時才採用。\n\n概念可以對照：服務對應 Deployment 加上 Service，環境變數對應 ConfigMap 與 Secret，volume 對應 PersistentVolumeClaim，入口則由 Ingress 或 Gateway 處理。Pod 是最小的執行單位，隨時可能被取代，所以要透過 Service 名稱連線。readiness 探測決定是否接收流量，liveness 探測決定是否重新啟動；後者若依賴資料庫，可能造成所有 Pod 同時重啟。requests 用於排程，limits 則是上限。學習時可用 kind 在本機建立叢集，或以 podman kube play 執行簡單的設定。',
    code: c`cd "$(mktemp -d)"
cat > app.yaml <<'EOF'
apiVersion: v1
kind: ConfigMap
metadata: { name: api-config }
data: { APP_ENV: production }
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: api }
spec:
  replicas: 1
  selector: { matchLabels: { app: api } }
  template:
    metadata: { labels: { app: api } }
    spec:
      containers:
        - name: api
          image: docker.io/library/nginx:1.29-alpine
          ports: [{ containerPort: 80, hostPort: 8080 }]
          envFrom: [{ configMapRef: { name: api-config } }]
          resources:
            requests: { cpu: 50m, memory: 32Mi }
            limits: { memory: 128Mi }
          readinessProbe: { httpGet: { path: /, port: 80 } }
---
apiVersion: v1
kind: Service
metadata: { name: api }
spec: { selector: { app: api }, ports: [{ port: 80, targetPort: 80 }] }
EOF

echo '--- 一份檔案可以包含多種資源'
grep '^kind:' app.yaml

echo '--- 以 Podman 執行同一份設定（不需要叢集）'
podman kube play app.yaml > /dev/null 2>&1
podman pod ps --format '{{.Name}} {{.Status}}'
for _ in $(seq 40); do curl -fs http://127.0.0.1:8080 > /dev/null && break; sleep 0.25; done
curl -s -o /dev/null -w '回應：%{http_code}\n' http://127.0.0.1:8080
podman exec api-pod-api printenv APP_ENV
podman kube down app.yaml > /dev/null 2>&1
podman pod ps -q | wc -l | tr -d ' '

# 在本機叢集練習：
# kind create cluster --name lab
# kind load docker-image course-app:1.0 --name lab
# kubectl apply -f app.yaml && kubectl rollout status deployment/api
# kubectl scale deployment/api --replicas=3
# kubectl set image deployment/api api=course-app:1.1
# kubectl rollout undo deployment/api
# kind delete cluster --name lab`,
    out: '--- 一份檔案可以包含多種資源\nkind: ConfigMap\nkind: Deployment\nkind: Service\n--- 以 Podman 執行同一份設定（不需要叢集）\napi-pod Running\n回應：200\nproduction\n0',
    walk: ['Service 的 selector 必須與 Pod 的 labels 相同，否則不會有任何後端。', 'hostPort 只是為了讓 Podman 在本機開放；在叢集中應透過 Service 與 Ingress，並移除它。', 'podman kube play 只支援部分資源，會略過 Service，不能取代真正的叢集測試。', 'rollout undo 會回到上一個版本，過程中由控制器逐步替換 Pod。'],
    traps: [['Service 存在，但連線一直失敗', '以 kubectl get endpointslices 檢查是否有後端；多半是 selector 不符，或 readiness 沒有通過。'], ['kind 顯示 ErrImagePull 或 ImagePullBackOff', '叢集看不到主機的映像檔。使用 kind load docker-image，並使用非 latest 的 tag。']],
    task: ['以 kubectl 套用 app.yaml，等待 Deployment api 完成更新，再擴展為 3 份。', c`kubectl apply -f app.yaml
kubectl rollout status deployment/api
kubectl scale deployment/api --replicas=3`, ['kubectl apply -f app.yaml', 'kubectl rollout status deployment/api', 'kubectl scale deployment/api --replicas=3'], '先套用，再等待，最後調整數量。'],
    quiz: ['readiness 探測失敗時，Kubernetes 會怎麼做？', ['立即刪除 Deployment', '暫停將流量送到該 Pod', '重新安裝叢集', '忽略它'], 1, '重新啟動由 liveness 決定；readiness 只控制是否接收流量。'],
    test: { cases: ['selector 與 labels 相符，且設定完整時，應通過檢查。', '只有一個錯誤時，應只回報該項目。', 'selector 不符、使用 latest 或缺少資源限制時，必須被指出。'], code: t`cat > lint.js <<'EOF'
// 檢查已轉成 JSON 的設定；正式流程可再使用 kubeconform 與 kubectl diff
const items = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
const problems = [];
const matches = (selector, labels) => Object.entries(selector).every(([k, v]) => labels[k] === v);
const deployments = items.filter((i) => i.kind === 'Deployment');
for (const { metadata, spec } of deployments) {
  const { labels } = spec.template.metadata;
  if (!matches(spec.selector.matchLabels, labels)) problems.push(metadata.name + ' selector 不符');
  for (const box of spec.template.spec.containers) {
    if (!/(:(?!latest$)[^/:]+|@sha256:.+)$/.test(box.image)) problems.push(box.name + ' 映像檔沒有固定版本');
    if (!box.resources?.requests || !box.resources?.limits?.memory) problems.push(box.name + ' 缺少資源設定');
    if (!box.readinessProbe) problems.push(box.name + ' 缺少 readiness');
  }
}
for (const { metadata, spec } of items.filter((i) => i.kind === 'Service')) {
  if (!deployments.some((d) => matches(spec.selector, d.spec.template.metadata.labels))) problems.push(metadata.name + ' 沒有後端');
}
console.log(problems.join('、') || '正常');
EOF
trap - EXIT
manifest() { # 要套用的修改（JavaScript）
  node -e '
    const box = { name: "api", image: "api:1.0", readinessProbe: {}, resources: { requests: { cpu: "50m" }, limits: { memory: "128Mi" } } };
    const deploy = { kind: "Deployment", metadata: { name: "api" }, spec: { selector: { matchLabels: { app: "api" } }, template: { metadata: { labels: { app: "api" } }, spec: { containers: [box] } } } };
    const service = { kind: "Service", metadata: { name: "svc" }, spec: { selector: { app: "api" } } };
    eval(process.argv[1]); console.log(JSON.stringify([deploy, service]));' "$1" | node lint.js
}
check '設定完整' '正常' "$(manifest '')"
check '使用 digest' '正常' "$(manifest 'box.image = "api@sha256:abc"')"
check '含埠號的 registry' '正常' "$(manifest 'box.image = "localhost:5000/api:1.0"')"
check 'Service 沒有後端' 'svc 沒有後端' "$(manifest 'service.spec.selector.app = "web"')"
check '使用 latest' 'api 映像檔沒有固定版本' "$(manifest 'box.image = "api:latest"')"
check '沒有 tag' 'api 映像檔沒有固定版本' "$(manifest 'box.image = "localhost:5000/api"')"
check '缺少資源限制' 'api 缺少資源設定' "$(manifest 'delete box.resources.limits')"
check '缺少 readiness' 'api 缺少 readiness' "$(manifest 'delete box.readinessProbe')"`, debug: '排查順序固定為：kubectl get pods 查看狀態、kubectl describe pod 查看事件、kubectl logs --previous 查看上一次崩潰的紀錄。\n\nPending 通常是資源不足或 volume 無法掛載；CrashLoopBackOff 則是程式啟動後立即結束，要看日誌而不是重新套用設定。', quiz: ['什麼情況最適合從 Compose 改用 Kubernetes？', ['只有一個小型網站', '需要跨多台主機、自動復原與逐步更新', '想要較短的設定檔', '沒有人維護'], 1, '單機 Compose 的維護成本低得多；應依實際需求決定，而不是因為流行。'] }
  },
  'final-capstone': {
    why: '最後的專題把整個課程串成可以交付的成果：開發者以一個指令啟動環境；CI 測試、建置並記錄 digest；部署使用固定版本、最小權限與網路隔離；有監控、備份，以及經過演練的回復流程。\n\n評量重點是證據，而不是功能數量。請準備：從全新環境啟動的紀錄、不該連線的路徑確實失敗、部署壞版本後自動回復、從備份還原後資料相同，以及一份別人能照著操作的文件。範例以一個腳本完成端到端驗收，包含正常流程與三種故障。實際專案可以更大，但保持相同的結構：每個承諾都有一項自動檢查。完成後請另一位同學只依文件操作，他卡住的地方就是需要補充的內容。',
    code: c`cd "$(mktemp -d)"
cat > api.js <<'EOF'
const http = require('node:http'); const net = require('node:net');
const dbReady = () => new Promise((done) => {
  const s = net.connect({ host: 'db', port: 5432, timeout: 500 }, () => { s.destroy(); done(true); });
  s.on('error', () => done(false)).on('timeout', () => { s.destroy(); done(false); });
});
http.createServer(async (req, res) => {
  const ok = !process.env.BROKEN && await dbReady();
  res.statusCode = ok ? 200 : 503; res.end(process.env.VERSION + '\n');
}).listen(3000);
process.on('SIGTERM', () => process.exit(0));
EOF
cat > Dockerfile <<'EOF'
FROM node:22-alpine
ARG VERSION
ARG BROKEN=
ENV VERSION=$VERSION BROKEN=$BROKEN
WORKDIR /app
COPY api.js ./
USER node
HEALTHCHECK --interval=1s --retries=5 CMD wget -qO- http://127.0.0.1:3000 || exit 1
CMD ["node", "api.js"]
EOF
cat > compose.yaml <<'EOF'
name: capstone
services:
  api:
    image: capstone-api:§{TAG:?}
    init: true
    read_only: true
    cap_drop: [ALL]
    security_opt: ["no-new-privileges:true"]
    mem_limit: 128m
    ports: ["127.0.0.1:8080:3000"]
    networks: [front, back]
    depends_on: { db: { condition: service_healthy } }
  db:
    image: postgres:17-alpine
    environment: { POSTGRES_PASSWORD_FILE: /run/secrets/db }
    secrets: [db]
    volumes: ["data:/var/lib/postgresql/data"]
    networks: [back]
    healthcheck: { test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres"], interval: 1s, retries: 30 }
secrets: { db: { file: ./db_password.txt } }
networks: { front: {}, back: { internal: true } }
volumes: { data: {} }
EOF
openssl rand -hex 16 > db_password.txt
docker build -q --build-arg VERSION=1.0 -t capstone-api:1.0 . > /dev/null
docker build -q --build-arg VERSION=1.1 --build-arg BROKEN=1 -t capstone-api:1.1 . > /dev/null

up() { TAG=$1 docker compose up -d --wait --wait-timeout 40 > /dev/null 2>&1; }
sql() { TAG=1.0 docker compose exec -T db psql -U postgres -qtAc "$1"; }
expect() { # 說明 預期 實際
  [ "$2" = "$3" ] && echo "✓ $1" || { echo "✗ $1（預期 $2，實際 $3）"; failed=1; }
}
failed=0
up 1.0
expect '一個指令啟動' 1.0 "$(curl -s http://127.0.0.1:8080)"
expect '不以 root 執行' node "$(docker exec capstone-api-1 id -un)"
expect '資料庫不對外' '' "$(docker port capstone-db-1)"
expect '秘密不在環境變數' 0 "$(docker inspect capstone-db-1 | grep -cf db_password.txt || true)"

up 1.1 || up 1.0
expect '壞版本自動回復' 1.0 "$(curl -s http://127.0.0.1:8080)"

docker stop capstone-db-1 > /dev/null
expect '資料庫中斷時回報 503' 503 "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080)"
docker start capstone-db-1 > /dev/null; up 1.0

sql "create table notes (body text); insert into notes values ('重要資料')"
TAG=1.0 docker compose exec -T db pg_dump -U postgres -Fc postgres > backup.dump
TAG=1.0 docker compose down -v > /dev/null 2>&1; up 1.0
TAG=1.0 docker compose exec -T db pg_restore -U postgres -d postgres --exit-on-error < backup.dump
expect '災難後還原' '重要資料' "$(sql 'select body from notes')"

[ $failed = 0 ] && echo '驗收通過'
TAG=1.0 docker compose down -v > /dev/null 2>&1
docker rmi -f capstone-api:1.0 capstone-api:1.1 > /dev/null`,
    out: '✓ 一個指令啟動\n✓ 不以 root 執行\n✓ 資料庫不對外\n✓ 秘密不在環境變數\n✓ 壞版本自動回復\n✓ 資料庫中斷時回報 503\n✓ 災難後還原\n驗收通過',
    walk: ['每一個 expect 對應一項承諾，失敗時會指出預期與實際值。', '1.1 刻意回傳 503，用來證明部署與回復流程有效。', '資料庫中斷時 API 仍能回應，並以 503 說明狀態，而不是直接崩潰。', '驗收腳本可以直接放進 CI，每次修改都重新證明。'],
    traps: [['只展示成功的畫面', '真實環境一定會故障。至少演練部署失敗、相依服務中斷與資料遺失三種情境。'], ['文件只有作者自己看得懂', '請沒有參與的人從全新環境依文件操作，記錄卡住的步驟並補充。']],
    task: ['撰寫部署驗收指令：以 TAG=1.0.0 啟動並等待健康，確認 http://127.0.0.1:8080 成功回應，再匯出 app 資料庫到 backup.dump。', c`TAG=1.0.0 docker compose up -d --wait
curl --fail --silent http://127.0.0.1:8080
TAG=1.0.0 docker compose exec -T db pg_dump -U postgres -Fc app > backup.dump`, ['TAG=1.0.0 docker compose up -d --wait', 'curl --fail', 'pg_dump -U postgres -Fc app > backup.dump'], 'curl 加上 --fail，錯誤狀態碼才會以非 0 結束。'],
    quiz: ['哪一項最能證明專題可以交付？', ['功能很多', '他人能從全新環境重現，且故障與還原流程經過驗證', '使用最新工具', '簡報很漂亮'], 1, '可重現與可復原才是能長期維護的基礎。'],
    test: { cases: ['全新環境應能啟動，並通過 smoke test。', '重複部署相同版本時，結果應保持不變。', '部署壞版本、資料庫中斷與資料遺失後，都必須能恢復。'], code: t`cat > compose.yaml <<'EOF'
services:
  api:
    image: "§{IMAGE:?}"
    ports: ["127.0.0.1::80"]
    networks: [front, back]
    depends_on: { db: { condition: service_healthy } }
  db:
    image: postgres:17-alpine
    environment: { POSTGRES_PASSWORD: x }
    volumes: ["data:/var/lib/postgresql/data"]
    networks: [back]
    healthcheck: { test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres"], interval: 1s, retries: 30 }
networks: { front: {}, back: { internal: true } }
volumes: { data: {} }
EOF
build() { printf 'FROM nginx:1.29-alpine\nRUN echo %s > /usr/share/nginx/html/index.html\nHEALTHCHECK --interval=1s --retries=2 CMD %s\n' "$1" "$2" | docker build -q -t "$run:$1" - > /dev/null; }
build v1 'nc -z db 5432'; build v2 false
dc() { IMAGE="$run:v1" docker compose -p "$run" "$@"; }
up() { IMAGE="$run:$1" docker compose -p "$run" up -d --wait --wait-timeout 30; }
deploy() { up "$1" || { up v1; return 1; }; }
body() { curl -s --retry 5 --retry-all-errors --retry-delay 1 "http://$(docker port "$run-api-1" 80)"; }
sql() { dc exec -T db psql -U postgres -qtAc "$1"; }

result=$(status deploy v1)
check '全新啟動' '0 v1' "$result $(body)"
result=$(status deploy v1)
check '重複部署' '0 v1' "$result $(body)"
result=$(status deploy v2)
check '壞版本回復' '1 v1' "$result $(body)"
check '資料庫不對外' '' "$(docker port "$run-db-1")"

sql "create table t (v int); insert into t values (42)"
docker restart -t 5 "$run-db-1" > /dev/null
result=$(status up v1)
check '資料庫重啟後資料仍在' 42 "$(sql 'select v from t')"
dc exec -T db pg_dump -U postgres -Fc postgres > b.dump
dc down -v > /dev/null 2>&1
result=$(status up v1)
dc exec -T db pg_restore -U postgres -d postgres --exit-on-error < b.dump
check '備份還原' 42 "$(sql 'select v from t')"`, debug: '端到端驗收失敗時，先找出第一個失敗的項目，後面的失敗常是連帶影響；再單獨重現該步驟。\n\n結果時好時壞通常是等待方式的問題：用健康檢查或重試取代固定時間的 sleep。', quiz: ['專題完成後，哪一種改善最值得優先進行？', ['增加更多服務', '把仍需人工執行的檢查與回復步驟自動化', '更換所有工具', '調整容器名稱'], 1, '自動化能減少人為遺漏，也讓每次修改都能快速確認安全。'] }
  }
};
