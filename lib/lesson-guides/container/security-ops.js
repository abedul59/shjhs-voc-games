import { code as c } from '../code.js';
import { containerTest as t } from './container-test.js';

export default {
  'rootless-capabilities': {
    why: '容器與主機共用核心，因此要假設程式可能被入侵，並減少入侵者能做的事。Linux 把 root 的權力拆成許多 capability，例如綁定低編號埠、變更檔案擁有者、管理網路。容器預設只保留一部分，但大多數應用連這些也不需要，可以用 --cap-drop=ALL 全部移除，再加回真正必要的項目。\n\n其他限制各自阻擋不同的途徑：非 root 使用者限制檔案存取；no-new-privileges 防止透過 setuid 程式取得更高權限；--read-only 讓攻擊者無法修改程式或放置工具；記憶體與程序數量上限避免拖垮主機。rootless 模式則讓整個引擎以一般使用者執行，即使逃離容器也沒有主機的 root 權限。--privileged 會移除幾乎所有隔離，除了少數系統工具，不應使用。seccomp 與 AppArmor／SELinux 預設已啟用，不要關閉。',
    code: c`image=docker.io/library/alpine:3.21
try() { # 說明 指令…
  label=$1; shift
  "$@" > /dev/null 2>&1 && echo "$label：允許" || echo "$label：拒絕"
}
box() { podman run --rm "$@"; }

echo '--- 逐項移除權力'
try '預設 chown' box $image chown 1000 /tmp
try '移除 capability 後 chown' box --cap-drop=ALL $image chown 1000 /tmp
try '只加回 CHOWN' box --cap-drop=ALL --cap-add=CHOWN $image chown 1000 /tmp
try '唯讀根目錄寫入' box --read-only --read-only-tmpfs=false $image touch /x
try '唯讀但提供 tmpfs' box --read-only --tmpfs /tmp $image touch /tmp/x

echo '--- capability 集合（0 表示完全沒有）'
caps() { box "$@" $image awk '/^CapEff/ { print ($2 ~ /^0+$/ ? "0" : "部分") }' /proc/self/status; }
echo "預設：$(caps)"
echo "cap-drop=ALL：$(caps --cap-drop=ALL)"
echo "一般使用者：$(caps --user 1000)"

echo '--- 防止取得新權限'
box --security-opt=no-new-privileges $image awk '/^NoNewPrivs/ { print "NoNewPrivs", $2 }' /proc/self/status

echo '--- 綜合：符合多數網站服務的設定'
podman run -d --name hardened --user 1000:1000 --read-only --tmpfs /tmp \
  --cap-drop=ALL --security-opt=no-new-privileges \
  docker.io/library/node:22-alpine node -e 'require("http").createServer((q, s) => s.end("ok")).listen(3000)' > /dev/null 2>&1
for _ in $(seq 40); do podman exec hardened wget -qO- http://127.0.0.1:3000 2>/dev/null && break; sleep 0.25; done; echo
podman exec hardened sh -c 'echo x > /etc/passwd' 2> /dev/null || echo '不能修改系統檔'
podman rm -f -t 0 hardened > /dev/null

echo '--- 引擎本身是否以一般使用者執行'
podman info --format 'rootless={{.Host.Security.Rootless}}'`,
    out: '--- 逐項移除權力\n預設 chown：允許\n移除 capability 後 chown：拒絕\n只加回 CHOWN：允許\n唯讀根目錄寫入：拒絕\n唯讀但提供 tmpfs：允許\n--- capability 集合（0 表示完全沒有）\n預設：部分\ncap-drop=ALL：0\n一般使用者：0\n--- 防止取得新權限\nNoNewPrivs 1\n--- 綜合：符合多數網站服務的設定\nok\n不能修改系統檔\n--- 引擎本身是否以一般使用者執行\nrootless=true',
    walk: ['chown 需要 CHOWN 這個 capability；移除後，即使是容器內的 root 也會失敗。', '一般使用者的有效 capability 為 0，因此指定 USER 本身就很有效。', '應用程式需要暫存檔時，用 tmpfs 提供特定目錄，不必放棄唯讀。', 'Docker 使用相同的選項名稱；另可加上 --memory 與 --pids-limit 限制資源。'],
    traps: [['程式出現 Operation not permitted，就加上 --privileged', '這會放棄幾乎所有隔離。找出缺少的 capability，只加回那一項。'], ['加上 --read-only 後程式無法啟動', '找出它需要寫入的目錄，通常是 /tmp、/run 或快取，以 tmpfs 或 volume 提供。']],
    task: ['以 UID 1000 執行 demo:1：根目錄唯讀、/tmp 使用 tmpfs、移除所有 capability、禁止取得新權限，並限制最多 100 個程序。', c`docker run --rm --user 1000:1000 --read-only --tmpfs /tmp --cap-drop=ALL --security-opt=no-new-privileges --pids-limit=100 demo:1`, ['--user 1000:1000', '--read-only', '--tmpfs /tmp', '--cap-drop=ALL', '--security-opt=no-new-privileges', '--pids-limit=100'], '每項限制都是獨立的選項，放在映像檔名稱之前。'],
    quiz: ['程式只需要變更檔案擁有者，最合適的設定是？', ['--privileged', '--cap-drop=ALL 再 --cap-add=CHOWN', '關閉 seccomp', '以主機 root 執行'], 1, '先移除全部，再加回唯一需要的權力，符合最小權限原則。'],
    test: { cases: ['加上所有限制後，應用程式仍應正常執行。', '提供的 tmpfs 應可寫入。', '修改系統檔、變更擁有者與取得新權限，都必須被拒絕。'], code: t`trap - EXIT
image=docker.io/library/alpine:3.21
safe() {
  podman run --rm --user 1000:1000 --read-only --read-only-tmpfs=false --tmpfs /tmp:mode=1777 \
    --cap-drop=ALL --security-opt=no-new-privileges "$@"
}
field() { safe $image awk -v key="$1:" '$1 == key { print $2 }' /proc/self/status; }

check '程式可執行' 'ok' "$(safe $image echo ok 2>/dev/null)"
check '不是 root' 1000 "$(safe $image id -u 2>/dev/null)"
check '暫存目錄可寫' 0 "$(status safe $image touch /tmp/x)"
check '根目錄唯讀' 1 "$(status safe $image touch /x)"
check '不能修改系統檔' 1 "$(status safe $image sh -c 'echo x >> /etc/passwd')"
check '不能變更擁有者' 1 "$(status safe $image sh -c 'touch /tmp/a && chown 0 /tmp/a')"
check '沒有 capability' '0000000000000000' "$(field CapEff)"
check '禁止取得新權限' 1 "$(field NoNewPrivs)"
check '引擎為 rootless' 'true' "$(podman info --format '{{.Host.Security.Rootless}}')"`, debug: '權限問題要一次只移除一項限制來定位：先拿掉 --read-only，再依序測試使用者與 capability，找到原因後只放寬那一項。\n\n綁定 80 埠失敗時，讓程式監聽 8080 並以 -p 80:8080 對應，通常不需要增加任何權限。', quiz: ['rootless 容器引擎主要降低哪一種風險？', ['密碼太短', '程式逃離容器後，直接取得主機的 root 權限', '映像檔太大', '網路速度'], 1, '逃離後也只有該一般使用者的權限；仍需保護這個使用者的檔案與金鑰。'] }
  },
  'secrets-config': {
    why: '設定與秘密的處理方式不同。一般設定（紀錄等級、網址）可以放在環境變數並提交範例；秘密（密碼、金鑰、權杖）則不能出現在 Git、映像檔、指令紀錄與日誌。環境變數會出現在 docker inspect、子程序，甚至錯誤回報中，因此秘密優先以檔案掛載。\n\n建置時也可能需要秘密，例如下載私人套件。ARG 與 ENV 會留在映像檔或建置資訊中，正確做法是 BuildKit 的 --secret，它只在該次 RUN 期間掛載。執行時使用 Compose secrets、Podman secret 或雲端的秘密管理服務。Kubernetes Secret 預設只是編碼而不是加密，需要另外設定加密與權限。秘密也要能更換：程式應能重新讀取檔案，並支援新舊兩組短暫並存。一旦外洩，刪除是不夠的，必須立即更換。',
    code: c`cd "$(mktemp -d)"
printf 'build-token-123' > token.txt
leaks() { # 在建置紀錄與所有 layer 中尋找
  rm -rf x && mkdir x && docker save "$1" | tar x -C x
  { docker history --no-trunc "$1"; for b in x/blobs/sha256/*; do tar xOf "$b" 2>/dev/null || cat "$b"; done; } | grep -aqF 'build-token-123' && echo '找得到秘密' || echo '沒有秘密'
}

echo '--- 建置時：ARG 會留下，secret 不會'
printf 'FROM alpine:3.21\nARG TOKEN\nRUN echo "使用 $TOKEN 下載" > /dev/null\n' > arg.Dockerfile
docker build -q --build-arg TOKEN="$(cat token.txt)" -f arg.Dockerfile -t leak:arg . > /dev/null 2>&1
echo "ARG：$(leaks leak:arg)"
cat > secret.Dockerfile <<'EOF'
FROM alpine:3.21
RUN --mount=type=secret,id=token,required=true wc -c < /run/secrets/token > /length.txt
EOF
docker build -q --secret id=token,src=token.txt -f secret.Dockerfile -t leak:secret . > /dev/null
echo "secret：$(leaks leak:secret)；建置時讀到 $(docker run --rm leak:secret cat /length.txt) 個字元"

echo '--- 執行時：環境變數看得到，檔案掛載看不到'
docker run -d --init --name by-env -e DB_PASSWORD=run-secret alpine:3.21 sleep infinity > /dev/null
printf 'run-secret' > db_password.txt
docker run -d --init --name by-file -v "$PWD/db_password.txt:/run/secrets/db_password:ro" alpine:3.21 sleep infinity > /dev/null
for name in by-env by-file; do echo "$name 在 inspect 出現 $(docker inspect $name | grep -c 'run-secret' || true) 次"; done

echo '--- 程式啟動時檢查，錯誤訊息不包含內容'
cat > config.js <<'EOF'
const fs = require('node:fs');
function secret(name) {
  const file = process.env[name + '_FILE'];
  if (!file) throw new Error('缺少設定 ' + name + '_FILE');
  const value = fs.readFileSync(file, 'utf8').trim();
  if (value.length < 8) throw new Error(name + ' 長度不足');
  return value;
}
try { secret('DB_PASSWORD'); console.log('設定完整'); } catch (error) { console.log('無法啟動：' + error.message); }
EOF
DB_PASSWORD_FILE=db_password.txt node config.js
node config.js
echo abc > short.txt; DB_PASSWORD_FILE=short.txt node config.js

docker rm -f by-env by-file > /dev/null; docker rmi -f leak:arg leak:secret > /dev/null`,
    out: '--- 建置時：ARG 會留下，secret 不會\nARG：找得到秘密\nsecret：沒有秘密；建置時讀到 15 個字元\n--- 執行時：環境變數看得到，檔案掛載看不到\nby-env 在 inspect 出現 1 次\nby-file 在 inspect 出現 0 次\n--- 程式啟動時檢查，錯誤訊息不包含內容\n設定完整\n無法啟動：缺少設定 DB_PASSWORD_FILE\n無法啟動：DB_PASSWORD 長度不足',
    walk: ['build-arg 的值保存在建置紀錄中，取得映像檔的人都能讀取。', 'required=true 讓缺少秘密時建置立即失敗，不會產生不完整的映像檔。', '只更換秘密的內容不會使建置快取失效，需要重新執行時加上 --no-cache。', '讀取檔案時 trim()，避免編輯器加入的換行造成密碼錯誤。', '錯誤訊息只說明缺少哪一項，不印出內容。'],
    traps: [['秘密已提交到 Git，之後刪除檔案', '歷史紀錄仍然存在。先立即更換秘密，再處理歷史紀錄。'], ['除錯時印出整個 process.env', '所有環境變數都會進入日誌。只印出設定的名稱是否存在，並遮蔽已知的秘密欄位。']],
    task: ['以 ./npm_token.txt 作為 id 為 npm 的 build secret，建置 app:1；另外寫出 Dockerfile 中掛載它執行 npm ci 的指令（以註解表示）。', c`# RUN --mount=type=secret,id=npm,env=NPM_TOKEN npm ci
docker build --secret id=npm,src=./npm_token.txt -t app:1 .`, ['--mount=type=secret,id=npm', 'docker build --secret id=npm,src=./npm_token.txt', '-t app:1'], 'Dockerfile 與建置指令使用相同的 id。'],
    quiz: ['建置映像檔時需要權杖下載私人套件，應使用？', ['ENV', 'ARG', 'RUN --mount=type=secret', 'COPY 後再刪除'], 2, '只有 secret 掛載不會留在映像檔 layer 與建置紀錄。'],
    test: { cases: ['建置時應能讀取秘密，執行時能由檔案取得。', '更新秘密檔案並重新讀取後，應取得新的內容。', '缺少秘密時建置必須失敗；映像檔與 inspect 中不得找到秘密。'], code: t`secret="s3cret-$run"
printf '%s' "$secret" > token
printf 'FROM alpine:3.21\nRUN --mount=type=secret,id=t,required=true sha256sum < /run/secrets/t | cut -c1-64 > /hash\n' > Dockerfile
docker build -q --no-cache --secret id=t,src=token -t "$run:1" . > /dev/null
check '建置時讀得到' "$(sha256sum < token | cut -c1-64)" "$(docker run --rm "$run:1" cat /hash)"
check '缺少秘密時失敗' 1 "$(status docker build --no-cache .)"

contains() { # 映像檔 文字
  rm -rf x && mkdir x && docker save "$1" | tar x -C x
  { docker history --no-trunc "$1"; for b in x/blobs/sha256/*; do tar xOf "$b" 2>/dev/null || cat "$b"; done; } | grep -acF "$2" > /dev/null
}
check '映像檔沒有秘密' 1 "$(status contains "$run:1" "$secret")"
printf 'FROM alpine:3.21\nARG T\nRUN echo "$T" > /dev/null\n' > Bad
docker build -q --build-arg T="$secret" -f Bad -t "$run:bad" . > /dev/null 2>&1
check '能偵測 ARG 外洩' 0 "$(status contains "$run:bad" "$secret")"

mkdir secrets && cp token secrets/db
docker run -d --init --name "$run-app" -v "$PWD/secrets:/run/secrets:ro" alpine:3.21 sleep 300 > /dev/null
check '執行時讀得到' "$secret" "$(docker exec "$run-app" cat /run/secrets/db)"
check 'inspect 沒有秘密' 0 "$(docker inspect "$run-app" | grep -c "$secret" || true)"
printf 'rotated' > secrets/new && mv secrets/new secrets/db
check '更換後讀到新內容' 'rotated' "$(docker exec "$run-app" cat /run/secrets/db)"`, debug: '密碼正確卻登入失敗時，檢查檔案結尾是否有換行；以 wc -c 比較長度，不要把內容印出來。\n\n只掛載單一檔案時，以更名方式取代的新檔案不會反映在容器中；應掛載整個目錄，或重建容器。', quiz: ['秘密不小心出現在公開的映像檔中，第一步應該？', ['刪除 tag', '立即更換該秘密', '重新命名映像檔', '等待有人回報'], 1, '已公開的內容可能早已被下載；只有更換才能讓它失效。'] }
  },
  'scan-policy': {
    why: '映像檔包含作業系統套件與程式語言套件，其中任何一個都可能有已知漏洞。Trivy 等工具會比對漏洞資料庫，也能檢查 Dockerfile 的錯誤設定與不小心放入的秘密。掃描結果通常很多，重點是建立可執行的規則：例如有修補版本的嚴重漏洞才阻擋發布，其餘建立追蹤項目。\n\n掃描器以 --exit-code 控制是否讓 CI 失敗。例外必須寫在檔案中，附上原因與到期日，避免變成永久忽略。最有效的修補方式通常是更新基底映像檔並重新建置，因為漏洞多半來自基底；減少套件數量則能長期降低數量。已發布的映像檔也要定期重新掃描，因為漏洞是在之後才被公布。嚴重等級不等於實際風險，還要考慮程式是否真的使用到，以及是否對外開放。',
    code: c`cd "$(mktemp -d)"
cat > Dockerfile <<'EOF'
FROM node:latest
COPY . /app
CMD node /app/server.js
EOF
echo '--- 檢查 Dockerfile 的設定'
problems() { trivy config --quiet --severity HIGH,MEDIUM "$@" -f json . | node -p '
  const r = JSON.parse(require("fs").readFileSync(0)).Results ?? [];
  r.flatMap((x) => x.Misconfigurations ?? []).map((m) => m.Severity + " " + m.Title).sort().join("\n") || "沒有問題"'; }
problems
printf 'FROM node:22-alpine\nWORKDIR /app\nCOPY server.js ./\nUSER node\nCMD ["node", "server.js"]\n' > Dockerfile
echo "修正後：$(problems)"

echo '--- 秘密掃描'
mkdir leak && printf 'aws_access_key_id = AKIA%s\n' 'IOSFODNN7ABCDEFG' > leak/config.ini
trivy fs --quiet --scanners secret --exit-code 1 leak > /dev/null && echo '通過' || echo "發現秘密，結束代碼 $?"

echo '--- 依規則判斷：示範資料'
cat > report.json <<'EOF'
[ {"id":"CVE-2026-0001","severity":"CRITICAL","fixed":"1.2.4"},
  {"id":"CVE-2026-0002","severity":"CRITICAL","fixed":""},
  {"id":"CVE-2026-0003","severity":"HIGH","fixed":"3.0.1"},
  {"id":"CVE-2026-0004","severity":"LOW","fixed":"0.9.1"} ]
EOF
cat > exceptions.json <<'EOF'
[ {"id":"CVE-2026-0003","reason":"沒有使用該功能","expires":"2026-06-30"} ]
EOF
cat > gate.js <<'EOF'
const read = (f) => JSON.parse(require('node:fs').readFileSync(f, 'utf8'));
const today = process.argv[2];
const allowed = new Set(read('exceptions.json').filter((e) => e.reason && e.expires >= today).map((e) => e.id));
const blocked = read('report.json').filter((v) => ['CRITICAL', 'HIGH'].includes(v.severity) && v.fixed && !allowed.has(v.id));
console.log(today, blocked.length ? '阻擋：' + blocked.map((v) => v.id + ' → 更新至 ' + v.fixed).join('、') : '通過');
process.exitCode = blocked.length ? 1 : 0;
EOF
node gate.js 2026-05-01 || true
node gate.js 2026-07-01 || true

# 掃描映像檔：只阻擋有修補版本的高風險漏洞
# trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 course-app:1.0`,
    out: '--- 檢查 Dockerfile 的設定\nHIGH Image user should not be \'root\'\nMEDIUM \':latest\' tag used\n修正後：沒有問題\n--- 秘密掃描\n發現秘密，結束代碼 1\n--- 依規則判斷：示範資料\n2026-05-01 阻擋：CVE-2026-0001 → 更新至 1.2.4\n2026-07-01 阻擋：CVE-2026-0001 → 更新至 1.2.4、CVE-2026-0003 → 更新至 3.0.1',
    walk: ['設定檢查不需要建置映像檔，適合在提交前執行。', '規則只阻擋「高風險而且已有修補」的項目，團隊才能立即處理。', '沒有修補版本的 0002 不阻擋發布，但應另外追蹤或採取其他保護。', '例外到期後，0003 會重新出現，必須重新評估。'],
    traps: [['掃描有上百項，於是整個關閉', '先縮小規則範圍：只看高風險且可修補的項目，再更換為較精簡的基底。'], ['掃描通過後就不再檢查', '新漏洞每天公布。排程定期掃描正在使用的映像檔，並定期重新建置。']],
    task: ['以 Trivy 掃描 course-app:1.0：只看 HIGH 與 CRITICAL、忽略沒有修補版本的項目，發現時以代碼 1 結束。', c`trivy image --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 course-app:1.0`, ['trivy image', '--severity HIGH,CRITICAL', '--ignore-unfixed', '--exit-code 1'], '預設即使發現漏洞也會以 0 結束。'],
    quiz: ['漏洞例外清單中，最重要的兩個欄位是？', ['顏色與字型', '原因與到期日', '檔名與大小', '作者與標題'], 1, '沒有原因無法審查，沒有到期日則會變成永久忽略。'],
    test: { cases: ['符合規範的 Dockerfile 應通過，沒有修補版本的漏洞不應阻擋。', '例外在到期當天仍有效，隔天失效。', '以 root 執行、含有秘密或有可修補的高風險漏洞時，必須失敗。'], code: t`trap - EXIT
mkdir good bad secret clean
printf 'FROM alpine:3.21\nUSER 1000\nCMD ["true"]\n' > good/Dockerfile
printf 'FROM alpine:latest\nCMD ["true"]\n' > bad/Dockerfile
config() { trivy config --quiet --severity HIGH,MEDIUM --exit-code 1 "$1"; }
check '設定正確' 0 "$(status config good)"
check '沒有指定使用者' 1 "$(status config bad)"

printf 'key = AKIA%s\n' 'IOSFODNN7ABCDEFG' > secret/a.ini; echo 'key = none' > clean/a.ini
secrets() { trivy fs --quiet --scanners secret --exit-code 1 "$1"; }
check '沒有秘密' 0 "$(status secrets clean)"
check '發現秘密' 1 "$(status secrets secret)"

cat > gate.js <<'EOF'
const [today, vulns, exceptions] = [process.argv[2], JSON.parse(process.argv[3]), JSON.parse(process.argv[4])];
const ok = new Set(exceptions.filter((e) => e.reason && e.expires >= today).map((e) => e.id));
process.exit(vulns.some((v) => /HIGH|CRITICAL/.test(v.s) && v.fixed && !ok.has(v.id)) ? 1 : 0);
EOF
gate() { node gate.js "$@"; }
vuln='[{"id":"A","s":"HIGH","fixed":"2"}]'
exception='[{"id":"A","reason":"未使用","expires":"2026-06-30"}]'
check '可修補的高風險' 1 "$(status gate 2026-06-01 "$vuln" '[]')"
check '沒有修補版本' 0 "$(status gate 2026-06-01 '[{"id":"A","s":"CRITICAL","fixed":""}]' '[]')"
check '到期當天有效' 0 "$(status gate 2026-06-30 "$vuln" "$exception")"
check '隔天失效' 1 "$(status gate 2026-07-01 "$vuln" "$exception")"
check '沒有原因的例外無效' 1 "$(status gate 2026-06-01 "$vuln" '[{"id":"A","expires":"2026-06-30"}]')"`, debug: '同一個映像檔的結果突然增加，通常是漏洞資料庫更新，而不是映像檔改變。記錄掃描時間與資料庫版本以便比對。\n\n找不到漏洞的來源套件時，查看報告中的路徑與 layer，判斷來自基底、系統套件還是應用程式相依套件。', quiz: ['為什麼要使用 --ignore-unfixed？', ['隱藏所有漏洞', '讓發布規則只阻擋目前能處理的問題', '加快建置', '取代更新'], 1, '沒有修補版本的項目仍應追蹤，但阻擋發布並不能解決它。'] }
  },
  'logging-metrics': {
    why: '容器隨時會被取代，因此不能依賴登入主機查看檔案。應用程式應把日誌寫到標準輸出，由引擎統一收集。採用一行一筆的 JSON，並包含時間、等級、請求編號與必要欄位，才能搜尋與統計；密碼、權杖與個人資料則不可寫入。Docker 預設的 json-file 不會自動輪替，長時間執行可能塞滿磁碟，要設定 max-size 與 max-file。\n\n日誌說明單一事件，指標則呈現整體趨勢。Prometheus 定期向服務的 /metrics 取得數值；計數器只增不減，要以 rate 計算速率。先監控四項：流量、錯誤率、延遲與資源飽和度。指標標籤只能使用種類有限的值，若放入使用者編號或完整網址，資料量會爆炸。跨越多個服務的請求，則以 trace 串起每一段耗時，OpenTelemetry 是目前共通的標準。告警應針對使用者受到的影響，並附上處理步驟。',
    code: c`cd "$(mktemp -d)"
cat > app.js <<'EOF'
const http = require('node:http'); const { randomUUID } = require('node:crypto');
const counts = {};
http.createServer((req, res) => {
  if (req.url === '/metrics') {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4');
    return res.end('# TYPE http_requests_total counter\n' +
      Object.entries(counts).map(([k, v]) => 'http_requests_total{' + k + '} ' + v + '\n').join(''));
  }
  const id = req.headers['x-request-id'] ?? randomUUID();
  // 標籤使用固定的路由名稱，不使用完整網址
  const route = req.url.startsWith('/users/') ? '/users/:id' : 'other';
  res.statusCode = route === 'other' ? 500 : 200;
  const key = 'route="' + route + '",status="' + res.statusCode + '"';
  counts[key] = (counts[key] ?? 0) + 1;
  console.log(JSON.stringify({ level: res.statusCode < 500 ? 'info' : 'error', id, route, status: res.statusCode }));
  res.end();
}).listen(3000);
EOF
printf 'global: { scrape_interval: 1s }\nscrape_configs:\n  - job_name: app\n    static_configs: [{ targets: ["app:3000"] }]\n' > prometheus.yml
cat > compose.yaml <<'EOF'
name: obs-demo
services:
  app:
    image: node:22-alpine
    init: true
    command: node /app.js
    volumes: ["./app.js:/app.js:ro"]
    ports: ["127.0.0.1:3000:3000"]
    logging: { driver: json-file, options: { max-size: 10m, max-file: "3" } }
  prometheus:
    image: prom/prometheus
    volumes: ["./prometheus.yml:/etc/prometheus/prometheus.yml:ro"]
    ports: ["127.0.0.1:9090:9090"]
EOF
chmod -R a+rX . && docker compose up -d > /dev/null 2>&1
for _ in $(seq 40); do curl -fs http://127.0.0.1:3000/metrics > /dev/null && break; sleep 0.25; done
for i in 1 2 3; do curl -s -H "X-Request-Id: req-$i" http://127.0.0.1:3000/users/$i; done
curl -s -H 'X-Request-Id: req-4' http://127.0.0.1:3000/boom

echo '--- 結構化日誌：找出錯誤的請求'
docker compose logs --no-log-prefix app | node -e '
  const lines = require("fs").readFileSync(0, "utf8").trim().split("\n").map(JSON.parse);
  console.log(lines.length, "筆；錯誤：", lines.filter((l) => l.level === "error").map((l) => l.id).join());'

echo '--- 指標：三個使用者只產生一組標籤'
curl -s http://127.0.0.1:3000/metrics

echo '--- Prometheus 計算錯誤比例'
query() { curl -s --data-urlencode "query=$1" http://127.0.0.1:9090/api/v1/query | node -p 'JSON.parse(require("fs").readFileSync(0)).data?.result[0]?.value[1] ?? ""'; }
ratio='sum(http_requests_total{status="500"}) / sum(http_requests_total)'
for _ in $(seq 60); do [ "$(query "$ratio" 2>/dev/null)" = 0.25 ] && break; sleep 0.5; done
query "$ratio"
echo '--- 日誌輪替設定'
docker inspect -f '{{json .HostConfig.LogConfig.Config}}' obs-demo-app-1
docker compose down -v > /dev/null 2>&1`,
    out: '--- 結構化日誌：找出錯誤的請求\n4 筆；錯誤： req-4\n--- 指標：三個使用者只產生一組標籤\n# TYPE http_requests_total counter\nhttp_requests_total{route="/users/:id",status="200"} 3\nhttp_requests_total{route="other",status="500"} 1\n--- Prometheus 計算錯誤比例\n0.25\n--- 日誌輪替設定\n{"max-file":"3","max-size":"10m"}',
    walk: ['請求編號由入口產生並向後傳遞，就能找到同一次請求在各服務的紀錄。', 'Prometheus 3 會檢查 Content-Type，/metrics 必須回傳正確的類型，否則不會收錄。', '路由使用 /users/:id，因此指標數量不會隨使用者增加。', 'logging 設定每個檔案最大 10 MB，最多保留 3 個。', '正式的告警應使用 rate(http_requests_total[5m]) 計算近期速率，而不是累計值。'],
    traps: [['以使用者編號作為指標標籤，Prometheus 記憶體用盡', '每個不同的值都會建立一組資料。使用者編號應放在日誌，指標只用種類有限的標籤。'], ['磁碟被容器日誌塞滿', '預設沒有輪替。在 Compose 或引擎設定 max-size 與 max-file。']],
    task: ['撰寫 compose 片段：api 使用 json-file，每個檔案最大 10m，最多保留 3 個。', c`services:
  api:
    logging:
      driver: json-file
      options:
        max-size: 10m
        max-file: "3"`, ['logging:', 'driver: json-file', 'max-size: 10m', 'max-file: "3"'], '數字選項要以引號表示為文字。'],
    quiz: ['哪一個適合作為指標標籤？', ['使用者 email', '完整網址與參數', 'HTTP 狀態碼', '請求編號'], 2, '狀態碼的種類有限；其他值會不斷增加，應寫入日誌。'],
    test: { cases: ['每一行日誌都應是有效的 JSON，並包含請求編號。', '不同使用者的請求，應只產生一組指標。', '密碼與權杖不得出現在日誌中；超過大小時日誌必須輪替。'], code: t`cat > log.js <<'EOF'
const hidden = /password|token|authorization/i;
const redact = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) =>
  [k, hidden.test(k) ? '[已遮蔽]' : v && typeof v === 'object' ? redact(v) : v]));
const log = (level, id, data = {}) => console.log(JSON.stringify({ level, id, ...redact(data) }));
const counts = new Map();
const count = (path) => { const r = path.replace(/\/\d+/g, '/:id'); counts.set(r, (counts.get(r) ?? 0) + 1); };
log('info', 'r1', { user: 'ming', password: 'p@ss-1', headers: { Authorization: 'Bearer abc-1' } });
log('error', 'r2', { message: '第一行\n第二行' });
['/users/1', '/users/2', '/users/2/notes/9'].forEach(count);
log('info', 'metrics', { series: counts.size });
EOF
docker run --name "$run-log" -v "$PWD/log.js:/log.js:ro" node:22-alpine node /log.js > /dev/null
docker logs "$run-log" > out.txt
parse() { node -p "const l = require('fs').readFileSync('out.txt', 'utf8').trim().split('\n').map(JSON.parse); $1"; }
check '每行都是 JSON' 3 "$(parse l.length)"
check '都有請求編號' 'true' "$(parse 'l.every((x) => x.id)')"
check '換行保留在同一筆' 2 "$(parse 'l[1].message.split("\n").length')"
check '指標種類' 2 "$(parse 'l[2].series')"
check '沒有秘密' 0 "$(grep -cE 'p@ss-1|abc-1' out.txt || true)"
check '保留一般欄位' 'ming' "$(parse 'l[0].user')"

docker run --name "$run-rotate" --log-opt max-size=10k --log-opt max-file=2 alpine:3.21 seq 5000 > /dev/null
check '舊日誌已輪替' 1 "$(docker logs "$run-rotate" | grep -qx 1; echo $?)"
check '保留最新日誌' 0 "$(docker logs "$run-rotate" | grep -qx 5000; echo $?)"`, debug: 'Prometheus 沒有資料時，先在 /targets 頁面查看該目標是否為 UP，再以瀏覽器開啟服務的 /metrics 確認格式。\n\ndocker logs 沒有輸出時，檢查程式是否把日誌寫到檔案，或使用了不支援讀取的日誌 driver。', quiz: ['告警應優先針對哪一種情況？', ['任何 CPU 短暫上升', '使用者受到影響的現象，例如錯誤率上升', '每一筆日誌', '容器名稱改變'], 1, '太多無法處理的告警會被忽略；每一則都應代表需要採取行動。'] }
  },
  'incident-lab': {
    why: '服務出問題時，最容易犯的錯誤是立刻重新啟動，讓證據消失。較好的順序是：確認影響範圍、保留證據、恢復服務，最後才找出根本原因。若有上一個正常版本，先回復版本通常比當場修正更快。\n\nDocker 提供的線索包括：退出代碼（137 常是記憶體不足或強制終止，143 是收到停止訊號）、OOMKilled 旗標、重新啟動次數、健康檢查紀錄、事件時間軸與日誌。先收集這些資料，再與最近的變更比對。事後檢討應說明時間軸、影響、根本原因與改善項目，重點是改善系統而不是責怪個人。這個實戰會製造三種常見故障，練習以證據分辨，而不是憑感覺猜測。',
    code: c`cd "$(mktemp -d)"
collect() { # 收集證據：重新啟動之前先執行
  mkdir -p "evidence/$1"
  docker inspect "$1" > "evidence/$1/inspect.json"
  docker logs --timestamps "$1" > "evidence/$1/logs.txt" 2>&1
  docker top "$1" > "evidence/$1/top.txt" 2>&1 || true
}
diagnose() {
  read -r state code oom restarts health <<< "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}} {{.State.OOMKilled}} {{.RestartCount}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$1")"
  if [ "$oom" = true ]; then echo "$1：記憶體不足（代碼 $code）"
  elif [ "$restarts" -gt 0 ]; then echo "$1：反覆重新啟動；$(docker logs "$1" 2>&1 | grep -m1 '^Error')"
  elif [ "$health" = unhealthy ]; then echo "$1：執行中但不健康；$(docker inspect -f '{{(index .State.Health.Log 0).Output}}' "$1" | head -1)"
  elif [ "$state" = exited ]; then echo "$1：已停止（代碼 $code）"
  else echo "$1：正常"; fi
}

echo '--- 製造故障'
docker run -d --name memory --memory 32m --memory-swap 32m alpine:3.21 sh -c 'tail /dev/zero' > /dev/null
docker run -d --name crash --restart on-failure:2 node:22-alpine node -e 'throw new Error("缺少 DATABASE_URL")' > /dev/null
docker run -d --init --name stuck --health-cmd 'echo 無法連線資料庫; exit 1' --health-interval 1s --health-retries 1 alpine:3.21 sleep infinity > /dev/null
docker run -d --init --name good alpine:3.21 sleep infinity > /dev/null
for _ in $(seq 60); do
  [ "$(docker inspect -f '{{.State.Status}}' memory crash | xargs)" = 'exited exited' ] &&
    [ "$(docker inspect -f '{{.State.Health.Status}}' stuck)" = unhealthy ] && break
  sleep 0.5
done

echo '--- 診斷'
for name in memory crash stuck good; do collect $name; diagnose $name; done
ls evidence | xargs

echo '--- 事件時間軸'
docker events --since 2m --until "$(date +%s)" --filter container=memory --format '{{.Action}}' | xargs

echo '--- 恢復：回到上一個正常版本'
docker rm -f crash > /dev/null
docker run -d --init --name crash -e DATABASE_URL=ok node:22-alpine node -e 'if (!process.env.DATABASE_URL) throw 1; setInterval(() => {}, 1000)' > /dev/null
sleep 1; diagnose crash
grep -c 'DATABASE_URL' evidence/crash/logs.txt | awk '{ print ($1 > 0 ? "證據仍保留" : "證據遺失") }'
docker rm -f memory crash stuck good > /dev/null`,
    out: '--- 製造故障\n--- 診斷\nmemory：記憶體不足（代碼 137）\ncrash：反覆重新啟動；Error: 缺少 DATABASE_URL\nstuck：執行中但不健康；無法連線資料庫\ngood：正常\ncrash good memory stuck\n--- 事件時間軸\ncreate start oom die\n--- 恢復：回到上一個正常版本\ncrash：正常\n證據仍保留',
    walk: ['先執行 collect，再移除容器，因此事後仍能分析。', 'inspect 的內容可能含有環境變數，分享證據前要檢查並遮蔽秘密。', '同樣是無法使用，三種故障的處理方式完全不同：增加記憶體或修正洩漏、補上設定、檢查相依服務。', 'events 顯示 oom 與 die 的先後，可與部署時間比對。'],
    traps: [['一出問題就執行 docker compose down', '容器與日誌一起消失。先收集證據，再恢復服務。'], ['退出代碼 137 就判斷為記憶體不足', '強制終止也會得到 137。必須再查看 OOMKilled 與事件紀錄。']],
    task: ['收集容器 api 的證據：把 inspect 存成 inspect.json，把最近 30 分鐘含時間的日誌（包含錯誤輸出）存成 logs.txt。', c`docker inspect api > inspect.json
docker logs --since 30m --timestamps api > logs.txt 2>&1`, ['docker inspect api > inspect.json', 'docker logs --since 30m --timestamps api', '2>&1'], '錯誤輸出要一起導向檔案。'],
    quiz: ['服務在新版部署後發生錯誤，通常應先做什麼？', ['在正式環境直接修改程式', '保留證據並回復到上一個正常版本', '刪除所有容器', '等待自行恢復'], 1, '先恢復使用者的服務，再利用保留的證據分析原因。'],
    test: { cases: ['正常的容器應判斷為正常。', '強制終止與記憶體不足，應能分辨。', '崩潰、不健康與記憶體不足，必須各自得到正確的診斷，且證據不得遺失。'], code: t`diagnose() {
  read -r state code oom health <<< "$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}} {{.State.OOMKilled}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$run-$1")"
  if [ "$oom" = true ]; then echo oom
  elif [ "$state" = exited ] && [ "$code" = 137 ]; then echo killed
  elif [ "$state" = exited ] && [ "$code" != 0 ]; then echo "crash-$code"
  elif [ "$health" = unhealthy ]; then echo unhealthy
  else echo ok; fi
}
start() { docker run -d --name "$run-$1" "§{@:2}" > /dev/null; }
is() { [ "$(diagnose "$1")" = "$2" ]; }
start good --init alpine:3.21 sleep 300
start killed --init alpine:3.21 sleep 300
start crash alpine:3.21 sh -c 'echo 設定錯誤 >&2; exit 3'
start memory --memory 32m --memory-swap 32m alpine:3.21 sh -c 'tail /dev/zero'
start sick --init --health-cmd false --health-interval 1s --health-retries 1 alpine:3.21 sleep 300
docker kill "$run-killed" > /dev/null
wait_for is memory oom; wait_for is sick unhealthy

check '正常' 'ok' "$(diagnose good)"
check '強制終止' 'killed' "$(diagnose killed)"
check '崩潰' 'crash-3' "$(diagnose crash)"
check '記憶體不足' 'oom' "$(diagnose memory)"
check '不健康' 'unhealthy' "$(diagnose sick)"

docker logs "$run-crash" > evidence.txt 2>&1
docker rm "$run-crash" > /dev/null
check '證據保留' '設定錯誤' "$(cat evidence.txt)"`, debug: '沒有日誌也沒有錯誤時，從事件與主機層面檢查：docker events、磁碟空間（docker system df）與主機的 journalctl。\n\n間歇性問題要先記錄發生時間，再比對部署、排程工作與流量變化，不要同時修改多個設定。', quiz: ['事後檢討的主要目的是？', ['找出要懲罰的人', '找出系統與流程的改善項目，避免再次發生', '證明工具有問題', '延長會議'], 1, '不責怪個人的檢討，才能讓大家誠實說明過程並改善系統。'] }
  }
};
