import { code as c } from '../code.js';
import { containerTest as t } from './container-test.js';

export default {
  'compose-model': {
    why: 'Compose 用一份 compose.yaml 描述整組服務，取代一長串 docker run 指令。檔案包含 services（要執行的容器）、networks（如何互連）與 volumes（要保留的資料）。執行 docker compose up 時，它會比較「檔案描述的狀態」與「目前的狀態」，只重建有改變的服務，因此可以重複執行。\n\n一組服務稱為 project，名稱預設取自資料夾，所有容器、網路與 volume 都會加上這個前綴，讓不同專案互不干擾；檔案開頭用 name 明確指定更穩定。Compose 會自動建立專案網路，服務之間直接以服務名稱連線。down 會移除容器與網路，但保留 named volume；加上 -v 才會刪除資料，因此要特別小心。目前的指令是 docker compose（中間有空格），檔案也不再需要 version 欄位。',
    code: c`cd "$(mktemp -d)"
mkdir site && echo 'v1' > site/index.html
cat > compose.yaml <<'EOF'
name: model-demo
services:
  web:
    image: nginx:1.29-alpine
    ports: ["127.0.0.1:8080:80"]
    volumes: ["./site:/usr/share/nginx/html:ro"]
  store:
    image: alpine:3.21
    command: sleep infinity
    init: true
    volumes: ["data:/data"]
volumes:
  data:
EOF

docker compose config --quiet && echo '設定檔正確'
docker compose up -d --quiet-pull 2> /dev/null
echo '--- 服務'
docker compose ps --format '{{.Service}} {{.State}}'

echo '--- 以服務名稱互連'
docker compose exec -T store wget -qO- http://web

echo '--- 只重建有改變的服務'
id() { docker compose ps -q "$1"; }
web=$(id web); store=$(id store)
sed -i.bak 's/8080:80/8081:80/' compose.yaml
docker compose up -d 2> /dev/null
[ "$web" = "$(id web)" ] && echo 'web 不變' || echo 'web 已重建'
[ "$store" = "$(id store)" ] && echo 'store 不變' || echo 'store 已重建'

echo '--- down 保留 volume，-v 才會刪除'
docker compose exec -T store sh -c 'echo saved > /data/file'
docker compose down 2> /dev/null
docker compose up -d 2> /dev/null
docker compose exec -T store cat /data/file
docker compose down -v 2> /dev/null
docker volume ls -q --filter name=model-demo | wc -l | tr -d ' '`,
    out: '設定檔正確\n--- 服務\nstore running\nweb running\n--- 以服務名稱互連\nv1\n--- 只重建有改變的服務\nweb 已重建\nstore 不變\n--- down 保留 volume，-v 才會刪除\nsaved\n0',
    walk: ['config --quiet 只檢查格式與變數，適合放在 CI。', 'exec 的 -T 會關閉終端機模式，在腳本中使用才不會出錯。', '修改埠之後，只有 web 被重新建立。', 'named volume 的實際名稱是 model-demo_data，包含專案前綴。'],
    traps: [['執行 docker compose down -v 後，資料庫資料消失', '-v 會刪除 named volume。平時使用 down 即可，需要重設資料時才加上 -v，並先備份。'], ['移除某個服務後，舊容器仍在執行', '使用 docker compose up -d --remove-orphans 清除檔案中已不存在的服務。']],
    task: ['檢查設定檔是否正確，以背景啟動所有服務，再查看狀態。', c`docker compose config --quiet
docker compose up -d
docker compose ps`, ['docker compose config --quiet', 'docker compose up -d', 'docker compose ps'], '先檢查，再啟動，最後確認。'],
    quiz: ['docker compose down（沒有其他選項）會刪除什麼？', ['容器與網路，保留 named volume', '所有資料與映像檔', '只有映像檔', '整個專案資料夾'], 0, '資料存放在 named volume，因此下次啟動仍然存在；加上 -v 才會刪除。'],
    test: { cases: ['服務之間應能以名稱連線，資料在 down 之後保留。', '重複執行 up 時，沒有改變的服務不應重建。', '設定檔有錯誤時必須失敗，不得啟動任何服務。'], code: t`cat > compose.yaml <<'EOF'
services:
  web: { image: "nginx:1.29-alpine" }
  box: { image: "alpine:3.21", command: sleep 300, init: true, volumes: ["data:/data"] }
volumes: { data: }
EOF
dc() { docker compose -p "$run" "$@" 2>/dev/null; }
dc up -d
wait_for dc exec -T box wget -qO- http://web
check '以名稱連線' 0 "$(status dc exec -T box wget -qO- http://web)"

before=$(dc ps -q | sort | xargs)
dc up -d
check '重複啟動不重建' "$before" "$(dc ps -q | sort | xargs)"

dc exec -T box sh -c 'echo saved > /data/f'
dc down && dc up -d
check 'down 保留資料' 'saved' "$(dc exec -T box cat /data/f)"
dc down -v && dc up -d
check 'down -v 刪除資料' 1 "$(status dc exec -T box test -f /data/f)"

printf 'services:\n  web:\n    imagee: nginx\n' > bad.yaml
check '錯誤的欄位' 1 "$(status docker compose -p "$run-bad" -f bad.yaml up -d)"
check '沒有啟動服務' '' "$(docker ps -aq --filter "name=$run-bad")"`, debug: '先用 docker compose config 查看合併變數後的最終設定，縮排與變數問題通常在這裡就能看出來。\n\n服務沒有更新時，確認目前目錄與專案名稱；用 docker compose ls 列出所有專案，避免操作到另一份。', quiz: ['修改 compose.yaml 中一個服務的環境變數後，如何套用？', ['重新開機', '再次執行 docker compose up -d', 'docker compose restart', '刪除所有映像檔'], 1, 'up 會比較差異並重建該服務；restart 只重新啟動舊設定的容器。'] }
  },
  'compose-dependencies': {
    why: 'depends_on 的簡短寫法只保證「先啟動」，不保證「已就緒」。資料庫容器的程序啟動後，還需要時間初始化；此時應用程式就連線，便會失敗。搭配 condition 才能表達真正的條件：service_healthy 等待健康檢查通過，service_completed_successfully 等待一次性工作（例如資料庫遷移）成功結束。\n\n這只解決啟動時的順序。執行期間資料庫仍可能重新啟動或短暫斷線，所以應用程式本身也要有逾時與重試，這點無法由 Compose 代替。健康檢查要使用能反映真實狀態的指令，例如 pg_isready，並設定 start_period 給予初始化時間。使用 docker compose up -d --wait，會等到所有服務健康才回傳，適合腳本與 CI。',
    code: c`cd "$(mktemp -d)"
cat > compose.yaml <<'EOF'
name: deps-demo
services:
  db:
    image: postgres:17-alpine
    environment: { POSTGRES_PASSWORD: dev-only }
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]
      interval: 1s
      timeout: 3s
      retries: 30
  migrate:
    image: postgres:17-alpine
    environment: { PGPASSWORD: dev-only }
    command: psql -h db -U postgres -c "create table notes(id int)"
    depends_on:
      db: { condition: service_healthy }
  api:
    image: postgres:17-alpine
    environment: { PGPASSWORD: dev-only }
    command: sh -c 'psql -h db -U postgres -tAc "select count(*) from notes" && sleep infinity'
    init: true
    depends_on:
      migrate: { condition: service_completed_successfully }
EOF

docker compose up -d 2> /dev/null
for _ in $(seq 40); do docker compose logs api 2>/dev/null | grep -q '| 0' && break; sleep 0.25; done

echo '--- 三個服務的狀態'
docker compose ps -a --format '{{.Service}} {{.State}} {{.ExitCode}}'
echo '--- api 啟動時，資料表已經存在'
docker compose logs --no-log-prefix api

echo '--- 實際啟動順序'
started() { docker inspect -f '{{.State.StartedAt}}' "$(docker compose ps -aq "$1")"; }
for s in api db migrate; do echo "$(started $s) $s"; done | sort | cut -d' ' -f2 | xargs

echo '--- 遷移失敗時，api 不會啟動'
docker compose down -v 2> /dev/null
sed -i.bak 's/create table notes(id int)/create tabel notes/' compose.yaml
docker compose up -d > /dev/null 2>&1 || echo "啟動失敗，代碼 $?"
docker compose ps -a --format '{{.Service}} {{.State}}' | grep -E 'api|migrate'
docker compose down -v 2> /dev/null`,
    out: '--- 三個服務的狀態\napi running 0\ndb running 0\nmigrate exited 0\n--- api 啟動時，資料表已經存在\n0\n--- 實際啟動順序\ndb migrate api\n--- 遷移失敗時，api 不會啟動\n啟動失敗，代碼 1\napi created\nmigrate exited',
    walk: ['pg_isready 使用 -h 127.0.0.1，避免把初始化期間的暫時伺服器誤判為就緒。', 'migrate 是一次性服務，成功結束後代碼為 0。', 'api 只需要依賴 migrate，因為 migrate 已依賴 db。', '遷移失敗時 api 停在 created，不會以錯誤的資料結構執行。'],
    traps: [['已寫 depends_on，應用程式仍偶爾連不到資料庫', '簡短寫法不等待就緒。加上健康檢查與 condition: service_healthy，並讓程式能重試。'], ['設定 service_healthy，但服務永遠不啟動', '被依賴的服務沒有 healthcheck，或檢查指令在映像檔中不存在。先單獨啟動並查看健康紀錄。']],
    task: ['撰寫 compose 片段：api 必須等待 db 健康；db 每 2 秒以 pg_isready -U postgres 檢查。', c`services:
  api:
    depends_on:
      db:
        condition: service_healthy
  db:
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "postgres"]
      interval: 2s`, ['depends_on:', 'condition: service_healthy', 'healthcheck:', 'pg_isready', 'interval: 2s'], '條件寫在 depends_on 的服務名稱底下。'],
    quiz: ['資料庫遷移應該使用哪一種相依條件，讓 api 等待？', ['service_started', 'service_healthy', 'service_completed_successfully', '不需要條件'], 2, '遷移是執行一次就結束的工作，要等它成功結束，而不是保持健康。'],
    test: { cases: ['依賴的服務健康後，應用才啟動。', '一次性工作成功後，後續服務應能看到結果。', '依賴的服務一直不健康或工作失敗時，應用不得啟動。'], code: t`compose() {
  cat > compose.yaml <<EOF
services:
  db:
    image: alpine:3.21
    init: true
    command: sh -c 'sleep 2; touch /ready; sleep 300'
    healthcheck: { test: "$1", interval: 1s, retries: 5 }
  job:
    image: alpine:3.21
    command: sh -c '$2'
    volumes: ["data:/data"]
    depends_on: { db: { condition: service_healthy } }
  app:
    image: alpine:3.21
    init: true
    command: sh -c 'cat /data/result; sleep 300'
    volumes: ["data:/data"]
    depends_on: { job: { condition: service_completed_successfully } }
volumes: { data: }
EOF
}
dc() { docker compose -p "$run" "$@"; }
state() { docker inspect -f '{{.State.Status}}' "$run-app-1"; }

compose 'test -f /ready' 'echo done > /data/result'
result=$(status dc up -d)
check '啟動成功' 0 "$result"
check '應用執行中' 'running' "$(state)"
wait_for sh -c "docker logs $run-app-1 | grep -q done"
check '看得到工作結果' 'done' "$(docker logs "$run-app-1")"
dc down -v > /dev/null 2>&1

compose 'test -f /ready' 'exit 3'
result=$(status dc up -d)
check '工作失敗' 1 "$result"
check '應用沒有啟動' 'created' "$(state)"
dc down -v > /dev/null 2>&1

compose 'false' 'true'
result=$(status dc up -d)
check '永遠不健康' 1 "$result"
check '應用仍沒有啟動' 'created' "$(state)"`, debug: '服務卡在 created 時，用 docker compose ps -a 查看它依賴的服務狀態，再以 docker inspect 查看健康檢查的輸出。\n\n出現 dependency failed to start 時，錯誤原因在被依賴的服務，應查看該服務的 logs。', quiz: ['已使用 service_healthy，應用程式還需要連線重試嗎？', ['不需要', '需要，執行期間資料庫仍可能重新啟動', '只有 Redis 需要', '只有開發環境需要'], 1, '相依條件只作用在啟動時，後續的中斷要由程式自行處理。'] }
  },
  'compose-env': {
    why: 'Compose 中的變數有兩種用途，常被混淆。第一種是「插值」：compose.yaml 內的 ${TAG} 由 shell 環境或專案的 .env 檔取代，發生在解析檔案時。第二種是「容器環境變數」：由 environment 或 env_file 設定，程式執行時才讀得到。寫在 .env 的內容不會自動進入容器，除非在 environment 中引用。\n\n插值可以設定預設值與必填檢查：${PORT:-8080} 在未設定時使用 8080；${DB_NAME:?請設定 DB_NAME} 則直接中止並顯示訊息。密碼應使用 secrets，它以檔案形式掛載在 /run/secrets，不會出現在 docker inspect 的環境變數中；許多官方映像檔支援以 _FILE 結尾的變數讀取檔案。秘密檔與 .env 都要加入 .gitignore，並提供 .env.example 說明需要哪些項目。',
    code: c`cd "$(mktemp -d)"
printf 'dev-only-password' > db_password.txt
printf 'APP_PORT=8090\nLOG_LEVEL=info\n' > .env
cat > compose.yaml <<'EOF'
name: env-demo
services:
  api:
    image: alpine:3.21
    command: sleep infinity
    init: true
    ports: ["127.0.0.1:§{APP_PORT:-8080}:80"]
    environment:
      LOG_LEVEL: §{LOG_LEVEL}
      DB_NAME: §{DB_NAME:?請設定 DB_NAME}
      DB_PASSWORD_FILE: /run/secrets/db_password
    secrets: [db_password]
secrets:
  db_password:
    file: ./db_password.txt
EOF

echo '--- 缺少必填變數'
docker compose config 2>&1 | grep -o '請設定 DB_NAME' | head -1

export DB_NAME=course
echo '--- 插值結果；shell 變數優先於 .env'
docker compose config | grep -E 'published|LOG_LEVEL'
LOG_LEVEL=debug docker compose config | grep LOG_LEVEL

docker compose up -d 2> /dev/null
echo '--- .env 的內容沒有自動進入容器'
docker compose exec -T api sh -c 'echo "APP_PORT=[$APP_PORT] LOG_LEVEL=[$LOG_LEVEL]"'

echo '--- 秘密以檔案提供，不在環境變數中'
docker compose exec -T api sh -c 'wc -c < $DB_PASSWORD_FILE'
docker inspect -f '{{json .Config.Env}}' "$(docker compose ps -q api)" | grep -c 'dev-only-password' || true
docker compose down 2> /dev/null

echo '--- 官方映像檔以 _FILE 讀取秘密'
docker run -d --name env-pg -e POSTGRES_PASSWORD_FILE=/run/secrets/pw -v "$PWD/db_password.txt:/run/secrets/pw:ro" postgres:17-alpine > /dev/null
for _ in $(seq 60); do docker exec env-pg pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 0.5; done
docker exec env-pg sh -c 'PGPASSWORD=$(cat /run/secrets/pw) psql -h "$(hostname -i)" -U postgres -tAc "select 1"'
docker rm -fv env-pg > /dev/null`,
    out: '--- 缺少必填變數\n請設定 DB_NAME\n--- 插值結果；shell 變數優先於 .env\n      LOG_LEVEL: info\n        published: "8090"\n      LOG_LEVEL: debug\n--- .env 的內容沒有自動進入容器\nAPP_PORT=[] LOG_LEVEL=[info]\n--- 秘密以檔案提供，不在環境變數中\n17\n0\n--- 官方映像檔以 _FILE 讀取秘密\n1',
    walk: ['${變數:-預設} 在變數未設定或為空時使用預設值。', '環境優先順序：shell 變數、.env、預設值。', 'APP_PORT 在容器中是空的，因為沒有寫進 environment。', '秘密掛載在 /run/secrets/名稱，程式讀取檔案內容即可。'],
    traps: [['已修改 .env，容器內的值沒有改變', '需要重新執行 docker compose up -d 才會重建容器；restart 不會重新讀取設定。'], ['密碼含有錢號，結果少了幾個字', 'Compose 會把 $ 當成插值。寫成 $$ 才代表一個錢號，或改用 secrets 檔案。']],
    task: ['撰寫 compose 片段：api 使用名為 db_password 的 secret，內容來自 ./db_password.txt。', c`services:
  api:
    secrets: [db_password]
secrets:
  db_password:
    file: ./db_password.txt`, ['secrets: [db_password]', 'db_password:', 'file: ./db_password.txt'], '服務中引用名稱，最外層定義來源。'],
    quiz: ['.env 檔中的變數，預設會出現在容器裡嗎？', ['會，全部傳入', '不會，它只用於 compose.yaml 的插值', '只有大寫的會', '只在 Linux 會'], 1, '要讓容器取得，必須在 environment 引用，或使用 env_file。'],
    test: { cases: ['已設定的變數應正確插值，未設定時使用預設值。', 'shell 變數應優先於 .env。', '缺少必填變數時必須失敗；秘密不得出現在 inspect 的結果中。'], code: t`printf 'top-secret-value' > pw.txt
printf 'TAG=3.21\n' > .env
cat > compose.yaml <<'EOF'
services:
  app:
    image: alpine:§{TAG:-latest}
    init: true
    command: sleep 300
    environment: { NAME: "§{NAME:?required}", LEVEL: "§{LEVEL:-info}" }
    secrets: [pw]
secrets: { pw: { file: ./pw.txt } }
EOF
dc() { docker compose -p "$run" "$@"; }
check '缺少必填變數' 1 "$(status dc config)"

export NAME=demo
value() { dc config --format json | node -p "const s = JSON.parse(require('fs').readFileSync(0)).services.app; $1"; }
check '讀取 .env' 'alpine:3.21' "$(value s.image)"
check '使用預設值' 'info' "$(value s.environment.LEVEL)"
check 'shell 優先' 'alpine:9' "$(TAG=9 value s.image)"

dc up -d > /dev/null 2>&1
check '秘密可讀取' 'top-secret-value' "$(dc exec -T app cat /run/secrets/pw)"
check '環境變數沒有秘密' 0 "$(dc exec -T app env | grep -c top-secret || true)"
check 'inspect 沒有秘密' 0 "$(docker inspect "$run-app-1" | grep -c top-secret || true)"
check '沒有引用的變數不傳入' '' "$(dc exec -T app printenv TAG || true)"`, debug: '變數結果不對時，執行 docker compose config 查看最終值，再依序檢查 shell 環境、指令指定的 --env-file 與專案目錄的 .env。\n\n注意 docker compose config 的輸出可能含有插值後的秘密，不要直接貼到公開的地方。', quiz: ['要讓缺少 DB_NAME 時立即停止並顯示原因，應寫成？', ['${DB_NAME}', '${DB_NAME:-course}', '${DB_NAME:?請設定 DB_NAME}', '$DB_NAME'], 2, '冒號加問號表示必填；沒有這個檢查時，空值會讓服務以錯誤的設定啟動。'] }
  },
  postgres: {
    why: '以容器執行 PostgreSQL 很方便，但要理解幾個行為。資料目錄必須放在 volume，否則刪除容器後資料就會消失。POSTGRES_* 變數與 /docker-entrypoint-initdb.d 的腳本，只在資料目錄是空的時候執行一次；之後修改密碼變數不會有任何作用。\n\n大版本升級（例如 16 到 17）的資料格式不同，不能只更換映像檔 tag，必須匯出再匯入，或使用 pg_upgrade。官方映像檔從 18 開始也改變了預設的資料目錄，升級前要閱讀說明。資料表結構應由版本化的遷移工具管理，initdb 腳本只適合建立角色與擴充套件。埠只綁定 127.0.0.1；若只供其他容器使用，連埠都不需要開放。停止時要給予足夠時間，讓資料庫完成收尾。',
    code: c`cd "$(mktemp -d)"
mkdir init
cat > init/01-schema.sql <<'EOF'
create role app login password 'dev-only';
create table notes (id serial primary key, body text not null);
grant select, insert on notes to app;
grant usage on sequence notes_id_seq to app;
insert into notes (body) values ('第一筆');
EOF

start() {
  docker run -d --name pg-demo -e POSTGRES_PASSWORD="$1" -e POSTGRES_DB=course \
    -v pg-demo-data:/var/lib/postgresql/data -v "$PWD/init:/docker-entrypoint-initdb.d:ro" \
    postgres:17-alpine > /dev/null
  for _ in $(seq 60); do docker exec pg-demo pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 0.5; done
}
sql() { docker exec pg-demo psql -U postgres -d course -tAc "$1"; }
# 以網路連線並使用密碼，等同應用程式的連線方式
login() { docker run --rm --network container:pg-demo -e PGPASSWORD="$2" postgres:17-alpine psql -h "$(docker inspect -f '{{.Config.Hostname}}' pg-demo)" -U "$1" -d course -tAc "$3" 2>&1; }

start first-password
echo '--- 初始化腳本已執行'
sql 'select body from notes'

echo '--- 應用程式使用權限較小的帳號'
login app dev-only "insert into notes (body) values ('第二筆') returning id" | head -1
login app dev-only 'drop table notes' | grep -o 'must be owner of table notes'

echo '--- 刪除容器後重建：資料保留，新密碼變數無效'
docker stop -t 30 pg-demo > /dev/null && docker rm pg-demo > /dev/null
start second-password
sql 'select count(*) from notes'
login postgres second-password 'select 1' | grep -o 'password authentication failed'
login postgres first-password "select '原密碼仍有效'"

echo '--- 正確的修改方式'
sql "alter role postgres password 'second-password'"
login postgres second-password "select '新密碼有效'"

docker rm -f pg-demo > /dev/null && docker volume rm pg-demo-data > /dev/null`,
    out: '--- 初始化腳本已執行\n第一筆\n--- 應用程式使用權限較小的帳號\n2\nmust be owner of table notes\n--- 刪除容器後重建：資料保留，新密碼變數無效\n2\npassword authentication failed\n原密碼仍有效\n--- 正確的修改方式\nALTER ROLE\n新密碼有效',
    walk: ['pg_isready 指定 -h 127.0.0.1，因為初始化期間的暫時伺服器只接受 socket 連線。', '容器內以 socket 連線預設不需要密碼，因此要從網路測試才能驗證密碼。', 'app 帳號只有需要的權限，即使程式有漏洞，也不能刪除資料表。', '第二次啟動時資料目錄已有內容，initdb 腳本不會再執行。'],
    traps: [['修改 POSTGRES_PASSWORD 後仍無法登入', '它只在第一次初始化時使用。以 ALTER ROLE 修改，或在確定不需要資料時刪除 volume。'], ['把 tag 從 16 改成 17 後無法啟動', '紀錄會顯示 database files are incompatible。先改回舊版匯出資料，再匯入新版。']],
    task: ['以背景啟動名為 pg 的 postgres:17-alpine：密碼 dev-only，只允許本機連線 5432，資料放在 pgdata volume。', c`docker run -d --name pg -e POSTGRES_PASSWORD=dev-only -p 127.0.0.1:5432:5432 -v pgdata:/var/lib/postgresql/data postgres:17-alpine`, ['-e POSTGRES_PASSWORD=dev-only', '-p 127.0.0.1:5432:5432', '-v pgdata:/var/lib/postgresql/data', 'postgres:17-alpine'], '17 版的資料目錄是 /var/lib/postgresql/data。'],
    quiz: ['/docker-entrypoint-initdb.d 中的腳本何時執行？', ['每次啟動', '只在資料目錄為空、第一次初始化時', '每天一次', '每次連線'], 1, '因此它不能取代資料庫遷移；後續的結構變更要使用遷移工具。'],
    test: { cases: ['初始化腳本應執行，資料在重建容器後仍存在。', '應用帳號可以新增資料，但不能修改結構。', '密碼錯誤，或違反資料限制時，必須拒絕。'], code: t`mkdir init
echo "create role app login password 'app-pw'; create table t (id int primary key); grant insert, select on t to app;" > init/1.sql
start() {
  docker run -d --name "$run-pg" -e POSTGRES_PASSWORD=admin-pw -v "$run-data:/var/lib/postgresql/data" \
    -v "$PWD/init:/docker-entrypoint-initdb.d:ro" postgres:17-alpine > /dev/null
  wait_for docker exec "$run-pg" pg_isready -h 127.0.0.1 -U postgres
}
as() {
  docker run --rm --network "container:$run-pg" -e PGPASSWORD="$2" postgres:17-alpine \
    psql -v ON_ERROR_STOP=1 -h "$(docker inspect -f '{{.Config.Hostname}}' "$run-pg")" -U "$1" -d postgres -tAc "$3"
}
start
check '應用帳號可新增' 0 "$(status as app app-pw 'insert into t values (1)')"
check '不能修改結構' 1 "$(status as app app-pw 'drop table t')"
check '重複主鍵' 1 "$(status as app app-pw 'insert into t values (1)')"
check '密碼錯誤' 2 "$(status as app wrong 'select 1')"

docker rm -f "$run-pg" > /dev/null && start
check '重建後資料保留' 1 "$(as app app-pw 'select count(*) from t')"
docker rm -f "$run-pg" > /dev/null && docker volume rm "$run-data" > /dev/null && start
check '刪除 volume 後重新初始化' 0 "$(as app app-pw 'select count(*) from t')"`, debug: '初始化失敗會讓資料目錄處於不完整狀態，之後不會重試。修正腳本後，要刪除該 volume 再重新開始；正式資料則絕對不可這樣處理。\n\n連線失敗時，分辨訊息：Connection refused 是服務未就緒或位址錯誤，password authentication failed 才是帳號問題。', quiz: ['為什麼應用程式不應使用 postgres 超級使用者連線？', ['連線較慢', '程式有漏洞時，攻擊者能刪除或讀取所有資料', '無法使用密碼', '不支援中文'], 1, '最小權限能限制損害範圍，結構變更則由另外的遷移帳號執行。'] }
  },
  redis: {
    why: 'Redis 把資料放在記憶體，速度快，適合快取、計數器、工作佇列與 Session。用作快取時，要先回答三個問題：資料多久過期（TTL）、記憶體滿了要淘汰誰（maxmemory-policy），以及 Redis 停止時程式能否改為直接查詢資料庫。\n\n沒有設定 maxmemory 時，它會一直使用記憶體，直到容器被終止。快取適合 allkeys-lru；若存放不可遺失的資料，則應使用 noeviction 並啟用 AOF 持久化。預設沒有密碼，因此絕不能把 6379 對外開放。常見的寫法是 cache-aside：先讀快取，沒有才查資料庫並寫回，更新資料時則刪除快取。另外要避免大量項目同時過期，可在 TTL 加上隨機秒數。Redis 近年變更過授權方式，若有散布需求，可評估相容的 Valkey。',
    code: c`cd "$(mktemp -d)"
docker run -d --name redis-demo -v redis-demo-data:/data redis:8-alpine \
  redis-server --requirepass dev-only --maxmemory 4mb --maxmemory-policy allkeys-lru --appendonly yes > /dev/null
r() { docker exec -e REDISCLI_AUTH=dev-only redis-demo redis-cli "$@"; }
for _ in $(seq 40); do [ "$(r ping 2>/dev/null)" = PONG ] && break; sleep 0.25; done

echo '--- 沒有密碼會被拒絕'
docker exec redis-demo redis-cli get x | head -1

echo '--- TTL：到期自動刪除'
r set user:1 小明 EX 1
r get user:1
sleep 1.2
echo "到期後：[$(r get user:1)]"

echo '--- cache-aside'
db_reads=0
find_user() {
  value=$(r get "user:$1")
  if [ -z "$value" ]; then db_reads=$((db_reads + 1)); value="使用者$1"; r set "user:$1" "$value" EX 60 > /dev/null; fi
}
find_user 7; find_user 7; find_user 7
echo "$value，查詢資料庫 $db_reads 次"
r del user:7 > /dev/null; find_user 7
echo "更新資料並刪除快取後，查詢 $db_reads 次"

echo '--- 記憶體達到上限時，淘汰較少使用的項目'
r eval "for i = 1, 5000 do redis.call('set', 'k' .. i, string.rep('x', 1000)) end" 0 > /dev/null
[ "$(r dbsize)" -lt 5000 ] && echo '部分項目已被淘汰，但寫入沒有失敗'

echo '--- 計數器：指令是原子操作'
r set visits 0 > /dev/null
for _ in 1 2 3; do r incr visits > /dev/null & done; wait
r get visits

echo '--- 重新啟動後資料仍在（AOF）'
docker restart -t 5 redis-demo > /dev/null
for _ in $(seq 40); do [ "$(r ping 2>/dev/null)" = PONG ] && break; sleep 0.25; done
r get visits
docker rm -f redis-demo > /dev/null && docker volume rm redis-demo-data > /dev/null`,
    out: '--- 沒有密碼會被拒絕\nNOAUTH Authentication required.\n--- TTL：到期自動刪除\nOK\n小明\n到期後：[]\n--- cache-aside\n使用者7，查詢資料庫 1 次\n更新資料並刪除快取後，查詢 2 次\n--- 記憶體達到上限時，淘汰較少使用的項目\n部分項目已被淘汰，但寫入沒有失敗\n--- 計數器：指令是原子操作\n3\n--- 重新啟動後資料仍在（AOF）\n3',
    walk: ['REDISCLI_AUTH 避免把密碼寫在 redis-cli 的參數中。', '只有第一次與刪除快取後才查詢資料庫。', 'allkeys-lru 是近似演算法，不保證淘汰的一定是最久未使用的項目。', 'incr 在伺服器端一次完成，多個用戶端同時執行也不會遺漏。'],
    traps: [['先讀出數字、加一、再寫回，計數不正確', '同時執行時會互相覆蓋。使用 INCR 等原子指令，或以 Lua 腳本完成。'], ['Redis 停止後，整個網站無法使用', '快取應該是可省略的。為 Redis 操作設定很短的逾時，失敗時直接查詢資料庫。']],
    task: ['用容器 redis 中的 redis-cli，把 key 為 session:1、值為 abc 的資料設定 60 秒後過期，再查詢剩餘秒數。', c`docker exec redis redis-cli set session:1 abc EX 60
docker exec redis redis-cli ttl session:1`, ['redis-cli set session:1 abc EX 60', 'redis-cli ttl session:1'], 'EX 後面是秒數，可以在 set 時一併設定。'],
    quiz: ['Redis 作為純快取時，哪一種記憶體策略最合適？', ['noeviction', 'allkeys-lru', '不設定上限', '每天手動清空'], 1, '記憶體滿時淘汰較少使用的項目，仍可繼續寫入；noeviction 會讓寫入失敗。'],
    test: { cases: ['設定 TTL 的項目到期後應消失，沒有 TTL 的應保留。', '同時遞增時，計數必須正確。', '使用 noeviction 且記憶體已滿時，寫入必須回報錯誤；沒有密碼必須拒絕。'], code: t`docker run -d --name "$run-r" redis:8-alpine redis-server --requirepass pw --maxmemory 3mb --maxmemory-policy noeviction > /dev/null
r() { docker exec -e REDISCLI_AUTH=pw "$run-r" redis-cli "$@"; }
ready() { [ "$(r ping)" = PONG ]; }
wait_for ready

r set short 1 PX 300 > /dev/null; r set long 1 > /dev/null
check '尚未到期' 1 "$(r exists short)"
sleep 0.5
check '已到期' 0 "$(r exists short)"
check '沒有 TTL 的保留' 1 "$(r exists long)"
check '沒有設定期限' '-1' "$(r ttl long)"

for _ in 1 2 3 4 5 6 7 8; do r incr n > /dev/null & done; wait
check '同時遞增' 8 "$(r get n)"

check '沒有密碼' 1 "$(docker exec "$run-r" redis-cli get n 2>&1 | grep -c NOAUTH)"
# 已開始寫入的腳本會執行完畢，下一個寫入指令才會被拒絕
r eval "for i = 1, 5000 do redis.call('set', 'k' .. i, string.rep('x', 1000)) end" 0 > /dev/null
check '記憶體已滿' 1 "$(r set more 1 2>&1 | grep -c 'OOM')"
check '既有資料仍可讀取' 8 "$(r get n)"`, debug: '先用 redis-cli info memory 查看 used_memory 與 maxmemory，再看 info stats 的 evicted_keys 與 expired_keys，分辨項目是被淘汰還是到期。\n\n不要在正式環境使用 KEYS *，它會阻塞整個伺服器；改用 SCAN 分批查詢。', quiz: ['更新資料庫後，cache-aside 模式通常如何處理快取？', ['保留舊值', '刪除該項快取，下次讀取時重新載入', '清空整個 Redis', '重新啟動 Redis'], 1, '刪除比直接改寫快取更不容易出現不一致；仍應設定 TTL 作為最後保障。'] }
  },
  'mail-object-tools': {
    why: '開發時不應該寄出真正的信，也不該把測試檔案放進正式的雲端儲存。Mailpit 是假的 SMTP 伺服器：接收所有郵件但不寄出，並提供網頁與 API 查看，自動測試可以用 API 確認收件人與內容。\n\n物件儲存大多相容 S3 API，因此可用本機替身測試上傳與下載。這類工具變動較快：過去常用的 MinIO 已調整社群版的發布方式，其 Docker Hub 映像檔不一定能取得，採用前要查看官方公告；其他選擇包括 SeaweedFS、Garage、RustFS 與 Adobe S3Mock。關鍵是程式只透過網址與憑證設定連線位置，更換服務時就不需要改程式。替身與真實服務仍有差異，例如權限與一致性，上線前要在真實的測試環境再驗證一次。',
    code: c`cd "$(mktemp -d)"
docker network create tools-demo > /dev/null
docker run -d --name mailpit --network tools-demo -p 127.0.0.1:8025:8025 axllent/mailpit > /dev/null
docker run -d --name s3 --network tools-demo -p 127.0.0.1:9090:9090 -e COM_ADOBE_TESTING_S3MOCK_STORE_INITIAL_BUCKETS=uploads adobe/s3mock > /dev/null

echo '--- 寄出測試信'
printf 'From: app@example.test\nTo: ming@example.test\nSubject: Welcome\n\nHello Ming\n' > mail.txt
for _ in $(seq 40); do curl -fs http://127.0.0.1:8025/readyz > /dev/null && break; sleep 0.25; done
docker run --rm -i --network tools-demo curlimages/curl -s smtp://mailpit:1025 \
  --mail-from app@example.test --mail-rcpt ming@example.test --upload-file - < mail.txt

echo '--- 以 API 檢查，不需要開啟信箱'
curl -s http://127.0.0.1:8025/api/v1/messages | node -e '
  const { total, messages: [m] } = JSON.parse(require("fs").readFileSync(0));
  console.log(total, "封；收件人", m.To[0].Address, "；主旨", m.Subject);'

echo '--- S3 相容儲存'
for _ in $(seq 120); do curl -fs http://127.0.0.1:9090/uploads > /dev/null && break; sleep 0.25; done
echo 'report content' > report.txt
curl -s -o /dev/null -w '上傳：%{http_code}\n' -T report.txt http://127.0.0.1:9090/uploads/2026/report.txt
curl -s http://127.0.0.1:9090/uploads/2026/report.txt
curl -s 'http://127.0.0.1:9090/uploads?list-type=2' | grep -o '<Key>[^<]*</Key>'
curl -s -o /dev/null -w '不存在的檔案：%{http_code}\n' http://127.0.0.1:9090/uploads/none

docker rm -fv mailpit s3 > /dev/null && docker network rm tools-demo > /dev/null

# 應用程式只讀取設定，正式環境改為真實服務
# SMTP_URL=smtp://mailpit:1025
# S3_ENDPOINT=http://s3:9090   S3_BUCKET=uploads`,
    out: '--- 寄出測試信\n--- 以 API 檢查，不需要開啟信箱\n1 封；收件人 ming@example.test ；主旨 Welcome\n--- S3 相容儲存\n上傳：200\nreport content\n<Key>2026/report.txt</Key>\n不存在的檔案：404',
    walk: ['example.test 是保留給測試的網域，不會寄到真實的人。', '應用程式以服務名稱 mailpit:1025 連線，只有查看用的 8025 開放給本機。', 'S3 的 key 可以包含斜線，但它只是名稱，並沒有真正的資料夾。', '範例的 S3Mock 沒有驗證簽章，只能用於測試。'],
    traps: [['測試環境不小心寄信給真實使用者', '匯入了正式資料，又使用真實 SMTP。測試環境的寄信設定只能指向 Mailpit，並限制對外連線。'], ['本機上傳正常，換成雲端後失敗', '雲端會檢查權限、區域與簽章。以相同程式連到專用的測試 bucket 再驗證。']],
    task: ['以背景啟動 axllent/mailpit，命名為 mailpit，網頁 8025 與 SMTP 1025 都只開放給本機。', c`docker run -d --name mailpit -p 127.0.0.1:8025:8025 -p 127.0.0.1:1025:1025 axllent/mailpit`, ['--name mailpit', '-p 127.0.0.1:8025:8025', '-p 127.0.0.1:1025:1025', 'axllent/mailpit'], '每個埠各需要一個 -p。'],
    quiz: ['開發環境使用 Mailpit 的主要目的是？', ['加快寄信速度', '攔截所有郵件並可檢查，不會真的寄出', '取代正式郵件服務', '過濾垃圾郵件'], 1, '它讓你安全地測試寄信流程，也能由自動測試確認內容。'],
    test: { cases: ['寄出的信應能由 API 查到正確的收件人與內容。', '同時寄給多位收件人時，每位都應被記錄。', '服務停止時，寄信必須回報失敗，不可當作成功。'], code: t`docker network create "$run" > /dev/null
docker run -d --name "$run-mail" --network "$run" -p 127.0.0.1::8025 axllent/mailpit > /dev/null
api="http://$(docker port "$run-mail" 8025)/api/v1"
wait_for curl -fs "$api/info"
send() { # 主旨 收件人...
  subject=$1; shift
  printf 'From: a@example.test\nSubject: %s\n\nbody of %s\n' "$subject" "$subject" > mail.txt
  args=(); for to in "$@"; do args+=(--mail-rcpt "$to"); done
  docker run --rm -i --network "$run" curlimages/curl -s --max-time 10 "smtp://$run-mail:1025" \
    --mail-from a@example.test "§{args[@]}" --upload-file - < mail.txt
}
query() { curl -s "$api/$1" | node -p "const d = JSON.parse(require('fs').readFileSync(0)); $2"; }

check '一開始沒有信' 0 "$(query messages d.total)"
send hello one@example.test
check '收到一封' 1 "$(query messages d.total)"
check '主旨' 'hello' "$(query messages 'd.messages[0].Subject')"
check '內容' 'body of hello' "$(query message/latest 'd.Text.trim()')"

send group one@example.test two@example.test
check '兩位收件人' 2 "$(query messages 'const m = d.messages[0]; (m.To ?? []).length + (m.Bcc ?? []).length')"
docker stop -t 1 "$run-mail" > /dev/null
check '服務停止時失敗' 1 "$(test "$(status send lost one@example.test)" = 0; echo $?)"`, debug: '沒有收到信時，先查看 docker logs mailpit，再確認應用程式在容器內使用的是 mailpit:1025，而不是 localhost:1025。\n\nS3 用戶端連不到 bucket 時，檢查是否需要 path-style 網址；預設的 bucket.主機名稱 形式在本機通常無法解析。', quiz: ['為什麼測試資料要使用 example.test 這類網域？', ['寄送較快', '它保留給測試使用，不會寄到真實信箱', 'Mailpit 只支援它', '可以略過驗證'], 1, '即使設定錯誤、真的送出郵件，也不會打擾任何人。'] }
  },
  'profiles-watch': {
    why: '同一份設定要適合不同情境，Compose 提供三種機制。profiles 讓部分服務只在需要時啟動，例如資料庫管理介面或監控工具；沒有標示 profile 的服務永遠會啟動。override 則是多份檔案合併：compose.yaml 放共通設定，compose.override.yaml 會自動套用，適合開發；正式環境用 -f 明確指定要合併的檔案。\n\nwatch 讓修改程式後自動更新容器：sync 直接複製檔案，適合有熱重載的程式；rebuild 在套件清單改變時重新建置；sync+restart 複製後重新啟動。它比 bind mount 更容易避免 node_modules 被主機蓋掉的問題。合併規則要特別注意：單一值會被後面的檔案取代，但 ports、volumes 等清單會累加。因此應以 docker compose config 檢查最後結果。',
    code: c`cd "$(mktemp -d)"
mkdir src && echo 'version 1' > src/index.html
cat > Dockerfile <<'EOF'
FROM nginx:1.29-alpine
COPY src /usr/share/nginx/html
EOF
cat > compose.yaml <<'EOF'
name: watch-demo
services:
  web:
    build: .
    environment: { APP_ENV: production }
    develop:
      watch:
        - { action: sync, path: ./src, target: /usr/share/nginx/html }
        - { action: rebuild, path: ./Dockerfile }
  debug:
    image: alpine:3.21
    command: sleep infinity
    init: true
    profiles: [debug]
EOF
cat > compose.override.yaml <<'EOF'
services:
  web:
    ports: ["127.0.0.1:8080:80"]
    environment: { APP_ENV: development }
EOF

echo '--- 預設合併 override；正式環境明確指定檔案'
docker compose config | grep APP_ENV
docker compose -f compose.yaml config | grep APP_ENV
docker compose -f compose.yaml config | grep -c 'published' || true

echo '--- profile 決定哪些服務啟動'
docker compose config --services | xargs
docker compose --profile debug config --services | sort | xargs

echo '--- watch：修改檔案後自動同步'
docker compose up -d --build > /dev/null 2>&1
before=$(docker compose ps -q web)
docker compose watch --no-up > watch.log 2>&1 &
watcher=$!
for _ in $(seq 40); do grep -q 'Watch enabled' watch.log && break; sleep 0.25; done
sleep 1; echo 'version 2' > src/index.html
for _ in $(seq 40); do [ "$(curl -s http://127.0.0.1:8080)" = 'version 2' ] && break; sleep 0.25; done
curl -s http://127.0.0.1:8080
[ "$before" = "$(docker compose ps -q web)" ] && echo '容器沒有重建'
kill $watcher
docker compose --profile debug down --rmi local > /dev/null 2>&1`,
    out: '--- 預設合併 override；正式環境明確指定檔案\n      APP_ENV: development\n      APP_ENV: production\n0\n--- profile 決定哪些服務啟動\nweb\ndebug web\n--- watch：修改檔案後自動同步\nversion 2\n容器沒有重建',
    walk: ['compose.override.yaml 只在沒有使用 -f 時自動套用。', '正式設定沒有開放任何埠，避免把開發用的入口帶上線。', 'sync 會把檔案複製到執行中的容器，不需要重新建置。', '使用 --profile 啟動的服務，停止時也要加上相同的 --profile。'],
    traps: [['正式環境意外套用了開發設定', '目錄中的 compose.override.yaml 會自動合併。部署時一律以 -f 指定檔案，並先用 config 檢查。'], ['在 override 改了 ports，結果兩個埠都開放', '清單會累加。需要取代時使用 !override 標籤，或把開發用的埠只寫在 override。']],
    task: ['合併 compose.yaml 與 compose.prod.yaml，檢查結果後以背景啟動；兩個指令都要指定檔案。', c`docker compose -f compose.yaml -f compose.prod.yaml config --quiet
docker compose -f compose.yaml -f compose.prod.yaml up -d`, ['docker compose -f compose.yaml -f compose.prod.yaml config --quiet', 'docker compose -f compose.yaml -f compose.prod.yaml up -d'], '後面的檔案會覆蓋前面的設定。'],
    quiz: ['執行 docker compose up 時，哪個檔案會自動與 compose.yaml 合併？', ['compose.prod.yaml', 'compose.override.yaml', 'compose.test.yaml', '所有 yaml 檔'], 1, '只有這個固定名稱會自動載入，其他檔案要以 -f 指定。'],
    test: { cases: ['override 應覆蓋單一值，並累加清單。', '沒有指定 profile 時，選用服務不應啟動。', '明確指定檔案時，開發設定不得出現在正式設定中。'], code: t`cat > compose.yaml <<'EOF'
services:
  app: { image: "alpine:3.21", command: sleep 300, init: true, environment: { MODE: prod }, ports: ["127.0.0.1::80"] }
  tool: { image: "alpine:3.21", command: sleep 300, init: true, profiles: [debug] }
EOF
cat > compose.override.yaml <<'EOF'
services:
  app: { environment: { MODE: dev, EXTRA: "1" }, ports: ["127.0.0.1::81"] }
EOF
dc() { docker compose -p "$run" "$@"; }
app() { node -p "const s = JSON.parse(require('fs').readFileSync(0)).services.app; $1"; }

check '覆蓋單一值' 'dev' "$(dc config --format json | app s.environment.MODE)"
check '清單會累加' 2 "$(dc config --format json | app s.ports.length)"
check '正式設定' 'prod' "$(dc -f compose.yaml config --format json | app s.environment.MODE)"
check '不含開發變數' 'undefined' "$(dc -f compose.yaml config --format json | app s.environment.EXTRA)"

running() { dc --profile debug ps --services | sort | xargs; }
dc up -d > /dev/null 2>&1
check '預設服務' 'app' "$(running)"
dc --profile debug up -d > /dev/null 2>&1
check '啟用 profile' 'app tool' "$(running)"
check '檔案不存在' 1 "$(test "$(status dc -f missing.yaml config)" = 0; echo $?)"`, debug: '設定與預期不同時，使用 docker compose config 查看合併結果，並加上 --environment 檢查插值來源。\n\nwatch 沒有反應時，確認修改的檔案位於 path 之下、沒有被 .dockerignore 排除，而且容器內的使用者能寫入 target。', quiz: ['只有套件清單改變時才需要重新建置，watch 應使用哪個動作？', ['sync', 'rebuild', 'pull', 'down'], 1, '程式碼用 sync 即可；安裝套件屬於建置步驟，因此監看清單檔並使用 rebuild。'] }
  },
  'dev-containers': {
    why: 'Dev Container 把整套開發工具描述在專案中：語言版本、系統套件、編輯器擴充功能與啟動指令。新成員打開專案後，編輯器會自動建立容器並連線進去，不必在自己的電腦逐一安裝。VS Code、JetBrains 與 GitHub Codespaces 都支援同一份 devcontainer.json。\n\n它與正式映像檔的目的不同：開發容器需要編譯器、除錯工具與 shell，正式映像檔則越精簡越好，因此兩者應分開。專案需要資料庫時，可以引用 compose.yaml，讓編輯器連到其中一個服務。features 是可重複使用的安裝單元，方便加入 GitHub CLI 等工具，但它會在建置時執行外部腳本，應固定版本並只使用可信來源。打開陌生專案前先閱讀設定，因為 postCreateCommand 會自動執行指令。',
    code: c`cd "$(mktemp -d)"
mkdir .devcontainer
cat > .devcontainer/devcontainer.json <<'EOF'
{
  // 這個格式允許註解
  "name": "course",
  "image": "node:22-alpine",
  "remoteUser": "node",
  "containerEnv": { "APP_ENV": "development" },
  "forwardPorts": [3000],
  "postCreateCommand": "node --version > .node-version",
  "customizations": {
    "vscode": {
      "extensions": ["dbaeumer.vscode-eslint"],
      "settings": { "editor.formatOnSave": true }
    }
  }
}
EOF
echo '{ "name": "demo", "private": true }' > package.json

# 編輯器做的事也能用指令完成：npm install -g @devcontainers/cli
echo '--- 建立並啟動'
devcontainer up --workspace-folder . --id-label demo=devc 2> /dev/null | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8").trim().split("\n").at(-1)).outcome'

run() { devcontainer exec --workspace-folder . --id-label demo=devc "$@" 2> /dev/null; }
echo '--- 在開發環境中執行指令'
run id -un
run printenv APP_ENV
echo '--- 專案資料夾已掛載，postCreateCommand 的結果在主機也看得到'
grep -c '^v22' .node-version
run sh -c 'test -f package.json && echo 看得到專案檔案'

docker ps -q --filter label=demo=devc | xargs docker rm -f > /dev/null`,
    out: '--- 建立並啟動\nsuccess\n--- 在開發環境中執行指令\nnode\ndevelopment\n--- 專案資料夾已掛載，postCreateCommand 的結果在主機也看得到\n1\n看得到專案檔案',
    walk: ['image 適合簡單專案；需要額外套件時改用 build.dockerfile，需要多個服務時使用 dockerComposeFile。', 'remoteUser 讓編輯器與終端機以一般使用者執行，建立的檔案不會屬於 root。', 'postCreateCommand 只在第一次建立後執行，適合安裝專案套件。', 'CI 也可以使用同一個 CLI，確保與開發環境一致。'],
    traps: [['修改 devcontainer.json 後沒有效果', '容器已經建立。在編輯器執行 Rebuild Container，或刪除舊容器後重新開啟。'], ['Linux 上容器建立的檔案，主機無法修改', 'UID 不一致。使用 remoteUser 並保留 updateRemoteUserUID 的預設值，讓工具自動對應。']],
    task: ['撰寫 devcontainer.json：名稱 course、映像檔 node:22-alpine、以 node 使用者執行，建立後自動執行 npm ci。', c`{
  "name": "course",
  "image": "node:22-alpine",
  "remoteUser": "node",
  "postCreateCommand": "npm ci"
}`, ['"name": "course"', '"image": "node:22-alpine"', '"remoteUser": "node"', '"postCreateCommand": "npm ci"'], '建立後執行一次的指令使用 postCreateCommand。'],
    starter: '{\n  // TODO：名稱、映像檔、使用者與建立後的指令\n}\n',
    quiz: ['為什麼不直接把開發容器當成正式映像檔？', ['名稱不同', '它含有編譯器與除錯工具，體積較大且攻擊面較廣', '無法執行 Node.js', '不能使用網路'], 1, '正式映像檔只應包含執行所需的內容，開發環境則以便利為主。'],
    test: { cases: ['必要欄位齊全的設定應通過檢查。', '含有註解的設定仍應能解析。', '以 root 執行、使用 latest，或同時指定兩種來源時，必須被指出。'], code: t`cat > check.js <<'EOF'
const fs = require('node:fs');
// 移除整行註解；正式工具請使用 jsonc-parser
const config = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/^\s*\/\/.*$/gm, ''));
const problems = [];
const sources = ['image', 'build', 'dockerComposeFile'].filter((key) => key in config);
if (sources.length !== 1) problems.push('必須只指定一種來源');
if (/:latest$|^[^:]+$/.test(config.image ?? 'ok:1')) problems.push('映像檔沒有固定版本');
if ((config.remoteUser ?? 'root') === 'root') problems.push('以 root 執行');
if (config.dockerComposeFile && !config.service) problems.push('缺少 service');
console.log(problems.join('、') || '正常');
EOF
lint() { cat > config.json; node check.js config.json; }

check '基本設定' '正常' "$(lint <<< '{ "image": "node:22-alpine", "remoteUser": "node" }')"
check '允許註解' '正常' "$(lint <<< $'{\n  // 說明\n  "image": "node:22", "remoteUser": "node"\n}')"
check '使用 Compose' '正常' "$(lint <<< '{ "dockerComposeFile": "../compose.yaml", "service": "api", "remoteUser": "node" }')"
check '缺少 service' '缺少 service' "$(lint <<< '{ "dockerComposeFile": "../compose.yaml", "remoteUser": "node" }')"
check '使用 latest' '映像檔沒有固定版本' "$(lint <<< '{ "image": "node:latest", "remoteUser": "node" }')"
check '以 root 執行' '以 root 執行' "$(lint <<< '{ "image": "node:22" }')"
check '兩種來源' '必須只指定一種來源' "$(lint <<< '{ "image": "node:22", "build": {}, "remoteUser": "node" }')"
check '格式錯誤' 1 "$(status node check.js check.js)"`, debug: '啟動失敗時，在編輯器查看 Dev Containers 的紀錄；多數問題是映像檔缺少 shell 必要工具，或 postCreateCommand 執行失敗。\n\n先單獨以 docker run 執行同一個映像檔，確認映像檔本身正常，再檢查 devcontainer.json。', quiz: ['打開陌生專案的 Dev Container 之前，應先檢查什麼？', ['檔案數量', '設定中自動執行的指令、掛載與映像檔來源', '專案名稱長度', '編輯器主題'], 1, 'postCreateCommand 等指令會自動執行，掛載也可能讓容器接觸主機檔案。'] }
  },
  testcontainers: {
    why: '以假物件模擬資料庫，無法發現 SQL 語法、限制條件或交易隔離的問題；共用一個測試資料庫，則會讓測試互相干擾。Testcontainers 讓測試程式在執行時啟動真正的服務，取得隨機的連線埠，結束後自動清除，因此每個人與 CI 都有相同且乾淨的環境。\n\n它支援 Node.js、Java、Go、Python、.NET 等語言。使用時有幾個原則：映像檔版本要與正式環境相同；等待服務真正就緒，而不是固定時間；整個測試檔案共用一個容器，再以交易回復或重建資料表隔離每項測試，否則會太慢。它適合驗證資料存取層，不應取代單元測試。CI 執行環境必須能使用 Docker，並注意不要把 docker.sock 交給不信任的程式碼。',
    code: c`cd "$(mktemp -d)"
cat > db.test.mjs <<'EOF'
import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { GenericContainer, Wait } from 'testcontainers';

let db;
const sql = async (text) => {
  const { output, exitCode } = await db.exec(['psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tAc', text]);
  if (exitCode !== 0) throw new Error(output);
  return output.trim();
};

before(async () => {
  db = await new GenericContainer('postgres:17-alpine')
    .withEnvironment({ POSTGRES_PASSWORD: 'test' })
    .withExposedPorts(5432)
    // 初始化時會啟動兩次，第二次出現才是真正就緒
    .withWaitStrategy(Wait.forLogMessage(/ready to accept connections/, 2))
    .start();
  await sql('create table users (id serial primary key, email text unique not null)');
});
after(() => db.stop());
beforeEach(() => sql('truncate users restart identity'));

test('新增使用者', async () => {
  await sql("insert into users (email) values ('a@example.test')");
  assert.equal(await sql('select count(*) from users'), '1');
});

test('每項測試都從空資料開始', async () => {
  assert.equal(await sql('select count(*) from users'), '0');
});

test('重複的 email 由資料庫拒絕', async () => {
  await sql("insert into users (email) values ('a@example.test')");
  await assert.rejects(sql("insert into users (email) values ('a@example.test')"), /duplicate key/);
});

test('連線埠由系統分配，不會衝突', () => {
  assert.notEqual(db.getMappedPort(5432), 5432);
});
EOF

# npm install -D testcontainers
node --test --test-reporter=tap db.test.mjs | grep -E '^(ok|not ok|# (pass|fail))'
echo "殘留的容器：$(docker ps -q --filter ancestor=postgres:17-alpine --filter label=org.testcontainers | wc -l | tr -d ' ')"`,
    out: 'ok 1 - 新增使用者\nok 2 - 每項測試都從空資料開始\nok 3 - 重複的 email 由資料庫拒絕\nok 4 - 連線埠由系統分配，不會衝突\n# pass 4\n# fail 0\n殘留的容器：0',
    walk: ['before 只啟動一次容器，beforeEach 清空資料，兼顧速度與隔離。', '等待紀錄出現兩次，是因為 PostgreSQL 初始化時會先啟動暫時的伺服器。', 'getMappedPort 取得實際的主機埠，連線設定必須由它產生。', '實務上可使用 @testcontainers/postgresql 模組，它已提供等待條件與連線網址。'],
    traps: [['每項測試都啟動新容器，整組要執行十分鐘', '在 before 啟動一次並共用，測試之間只清理資料。'], ['測試中斷後留下容器', '正常情況由 Ryuk 輔助容器清理。CI 若停用它，要另外依 org.testcontainers 標籤清除。']],
    task: ['以 GenericContainer 啟動 redis:8-alpine，開放 6379，等待紀錄出現 Ready to accept connections，並存入 redis 常數。', c`const redis = await new GenericContainer('redis:8-alpine')
  .withExposedPorts(6379)
  .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/))
  .start();`, ["new GenericContainer('redis:8-alpine')", '.withExposedPorts(6379)', 'Wait.forLogMessage(', '.start()'], '依序設定埠與等待條件，最後才 start。'],
    quiz: ['Testcontainers 為什麼使用隨機的主機埠？', ['增加安全性', '避免與本機服務或同時執行的其他測試衝突', '資料庫要求', '讓連線較快'], 1, '測試應能平行執行，也不應依賴開發者電腦上某個埠是空的。'],
    test: { cases: ['真實資料庫應能執行與正式環境相同的 SQL。', '每次測試開始時，資料必須是乾淨的。', '違反唯一限制時必須失敗，且測試結束後不得留下容器。'], code: t`# 以相同概念寫成的最小版本：啟動、等待就緒、隔離、清除
with_db() {
  local name="$run-db-$RANDOM"
  docker run -d --name "$name" -e POSTGRES_PASSWORD=x postgres:17-alpine > /dev/null
  wait_for docker exec "$name" pg_isready -h 127.0.0.1 -U postgres
  local code=0
  "$1" "$name" || code=$?
  docker rm -fv "$name" > /dev/null
  return $code
}
sql() { docker exec "$1" psql -U postgres -v ON_ERROR_STOP=1 -qtAc "$2"; }

unique_email() {
  sql "$1" 'create table users (email text unique)'
  sql "$1" "insert into users values ('a')"
  [ "$(sql "$1" 'select count(*) from users')" = 1 ] || return 2
  ! sql "$1" "insert into users values ('a')" 2>/dev/null || return 3
}
starts_empty() { [ "$(sql "$1" "select count(*) from pg_tables where schemaname = 'public'")" = 0 ]; }
broken() { sql "$1" 'select * from missing'; }

check '唯一限制' 0 "$(status with_db unique_email)"
check '新的資料庫是空的' 0 "$(status with_db starts_empty)"
check '測試失敗要傳回失敗' 1 "$(test "$(status with_db broken)" = 0; echo $?)"
check '沒有殘留容器' '' "$(docker ps -aq --filter "name=$run-db")"`, debug: '等待逾時的時候，先查看該映像檔的正常輸出，確認等待的文字與次數正確；第一次下載映像檔也可能花費較長時間。\n\nCI 顯示 Could not find a working container runtime strategy，代表執行環境無法連線 Docker，要檢查服務設定或 DOCKER_HOST。', quiz: ['哪一種問題最適合用 Testcontainers 找出？', ['按鈕顏色錯誤', 'SQL 語法與資料庫限制的實際行為', '變數命名', '文件錯字'], 1, '真實資料庫才能驗證 SQL 與限制；純邏輯仍應使用較快的單元測試。'] }
  },
  'compose-lab': {
    why: '這個實戰建立一套完整的本機開發環境：API、PostgreSQL、Redis、Mailpit 與資料庫遷移，用一個指令啟動，並等到全部就緒。重點在服務之間的關係：遷移等待資料庫健康、API 等待遷移完成；資料庫與 Redis 不對外開放，只有 API 與郵件查看介面綁定本機。\n\n完成後要能通過三項驗證。第一，全新的 clone 能以一個指令啟動。第二，停止再啟動後資料仍在，而執行 down -v 後能重新建立初始狀態。第三，Redis 停止時 API 仍能回應，證明快取是可省略的。把這些檢查寫成 smoke test，日後修改設定時就能立即發現問題，也能在 CI 執行。',
    code: c`cd "$(mktemp -d)"
mkdir migrations
echo 'create table if not exists notes (id serial primary key, body text not null);' > migrations/001.sql
cat > api.js <<'EOF'
// 為了讓範例不需安裝套件，直接以 TCP 檢查服務；實務上使用 pg 與 redis 套件
const http = require('node:http'); const net = require('node:net');
const reach = (host, port) => new Promise((done) => {
  const socket = net.connect({ host, port, timeout: 500 }, () => { socket.destroy(); done(true); });
  socket.on('error', () => done(false)).on('timeout', () => { socket.destroy(); done(false); });
});
http.createServer(async (req, res) => {
  const [db, cache] = await Promise.all([reach('db', 5432), reach('redis', 6379)]);
  res.statusCode = db ? 200 : 503;
  res.end(JSON.stringify({ db, cache }) + '\n');
}).listen(3000);
process.on('SIGTERM', () => process.exit(0));
EOF
cat > compose.yaml <<'EOF'
name: dev-stack
services:
  db:
    image: postgres:17-alpine
    environment: { POSTGRES_PASSWORD: dev-only }
    volumes: ["db:/var/lib/postgresql/data"]
    healthcheck: { test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres"], interval: 1s, retries: 30 }
  migrate:
    image: postgres:17-alpine
    environment: { PGPASSWORD: dev-only }
    volumes: ["./migrations:/migrations:ro"]
    command: sh -c 'for f in /migrations/*.sql; do psql -h db -U postgres -v ON_ERROR_STOP=1 -f "$$f" || exit 1; done'
    depends_on: { db: { condition: service_healthy } }
  redis: { image: "redis:8-alpine", command: redis-server --maxmemory 64mb --maxmemory-policy allkeys-lru }
  mail: { image: axllent/mailpit, ports: ["127.0.0.1:8025:8025"] }
  api:
    image: node:22-alpine
    command: node /app/api.js
    volumes: ["./api.js:/app/api.js:ro"]
    ports: ["127.0.0.1:3000:3000"]
    healthcheck: { test: "wget -qO- http://127.0.0.1:3000 || exit 1", interval: 1s, retries: 20 }
    depends_on:
      migrate: { condition: service_completed_successfully }
      redis: { condition: service_started }
volumes: { db: }
EOF

docker compose config --quiet && docker compose up -d > /dev/null 2>&1
get() { curl -s --retry 10 --retry-all-errors --retry-delay 1 http://127.0.0.1:3000; }
sql() { docker compose exec -T db psql -U postgres -tAc "$1"; }
echo '--- 啟動完成'
get
echo '--- 對主機開放的服務'
docker compose ps --format '{{.Service}} {{.Ports}}' | grep 127.0.0.1 | cut -d' ' -f1 | sort | xargs

echo '--- 停止再啟動，資料仍在'
sql "insert into notes (body) values ('hello')" > /dev/null
docker compose down > /dev/null 2>&1 && docker compose up -d > /dev/null 2>&1
sql 'select body from notes'

echo '--- Redis 停止時，API 仍可使用'
docker compose stop redis > /dev/null 2>&1
get
echo '--- 重設為初始狀態'
docker compose down -v > /dev/null 2>&1 && docker compose up -d > /dev/null 2>&1
sql 'select count(*) from notes'
docker compose down -v > /dev/null 2>&1`,
    out: '--- 啟動完成\n{"db":true,"cache":true}\n--- 對主機開放的服務\napi mail\n--- 停止再啟動，資料仍在\nhello\n--- Redis 停止時，API 仍可使用\n{"db":true,"cache":false}\n--- 重設為初始狀態\n0',
    walk: ['command 中的 $$f 會變成 $f，避免被 Compose 當成插值變數。', '遷移使用 if not exists，重複執行也不會失敗；實務上使用會記錄版本的工具。', '只有 api 與 mail 綁定 127.0.0.1，資料庫與 Redis 只在專案網路內可用。', 'cache 為 false 時仍回傳 200，db 失敗才回傳 503。'],
    traps: [['API 容器使用 localhost:5432 連資料庫', '容器內的 localhost 是自己。使用服務名稱 db；只有從主機連線時才使用 localhost。'], ['新成員啟動後缺少資料表', '遷移沒有納入 Compose，只存在於某個人的步驟。把它設為 API 的相依服務。']],
    task: ['檢查設定、以背景啟動並等待所有服務就緒，最後在 api 服務中執行 npm test。', c`docker compose config --quiet
docker compose up -d --wait
docker compose exec api npm test`, ['docker compose config --quiet', 'docker compose up -d --wait', 'docker compose exec api npm test'], '--wait 會等到健康檢查通過才回傳。'],
    quiz: ['在這套環境中，哪個服務最應該避免開放到主機以外？', ['API', 'PostgreSQL', 'Mailpit 網頁', '全部都應公開'], 1, '資料庫只需要供 API 使用；不設定 ports，就只能由同一專案網路存取。'],
    test: { cases: ['一個指令就能啟動，並完成遷移。', '遷移重複執行時應成功，資料保持不變。', '遷移失敗時 API 不得啟動；資料庫不得對主機開放。'], code: t`mkdir migrations
echo 'create table if not exists notes (body text);' > migrations/001.sql
cat > compose.yaml <<'EOF'
services:
  db:
    image: postgres:17-alpine
    environment: { POSTGRES_PASSWORD: x }
    healthcheck: { test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres"], interval: 1s, retries: 30 }
  migrate:
    image: postgres:17-alpine
    environment: { PGPASSWORD: x }
    volumes: ["./migrations:/m:ro"]
    command: psql -h db -U postgres -v ON_ERROR_STOP=1 -f /m/001.sql
    depends_on: { db: { condition: service_healthy } }
  api:
    image: nginx:1.29-alpine
    ports: ["127.0.0.1::80"]
    depends_on: { migrate: { condition: service_completed_successfully } }
EOF
dc() { docker compose -p "$run" "$@"; }
sql() { dc exec -T db psql -U postgres -tAc "$1"; }
result=$(status dc up -d)
check '啟動成功' 0 "$result"
url="http://$(dc port api 80)"
wait_for curl -fs "$url"
check 'API 可用' 200 "$(curl -s -o /dev/null -w '%{http_code}' "$url")"
check '資料庫沒有開放' '' "$(docker port "$run-db-1")"

sql "insert into notes values ('a')" > /dev/null
result=$(status dc run --rm migrate)
check '重複遷移' 0 "$result"
check '資料不變' 1 "$(sql 'select count(*) from notes')"

dc down -v > /dev/null 2>&1
echo 'create tabel broken;' > migrations/001.sql
result=$(status dc up -d)
check '遷移失敗' 1 "$result"
check 'API 沒有啟動' 'created' "$(docker inspect -f '{{.State.Status}}' "$run-api-1")"`, debug: '啟動卡住時，用 docker compose ps -a 找出第一個不是 healthy 或 exited (0) 的服務，再查看它的 logs；後面的服務只是在等待。\n\n只有自己電腦能啟動時，另外 clone 一份並使用不同的專案名稱測試，通常會發現遺漏的檔案或變數。', quiz: ['smoke test 為什麼要包含「停止 Redis」的情境？', ['Redis 經常需要更新', '確認快取失效時服務仍能運作', '可以節省記憶體', '測試 Docker 版本'], 1, '快取是可省略的加速層；若它停止就讓整個網站中斷，表示錯誤處理不足。'] }
  }
};
