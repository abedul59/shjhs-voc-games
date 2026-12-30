import { code as c } from '../code.js';
import { containerTest as t } from './container-test.js';

export default {
  'image-layers': {
    why: '映像檔由多個唯讀的 layer 疊成，每個 layer 記錄一組檔案變更，再加上說明啟動指令、環境變數等資訊的設定檔。layer 以內容的雜湊命名，因此多個映像檔使用相同基底時，只需要下載與保存一次。刪除檔案的指令只是在新的 layer 標記「已刪除」，原本的內容仍存在下層，不會縮小映像檔，也不能清除秘密。\n\ntag 是可以移動的名稱：今天的 nginx:1.29-alpine 與下個月的內容可能不同。digest（sha256:…）則由內容計算，永遠指向同一份映像檔。開發時使用明確的版本 tag；正式環境可再加上 digest 固定內容，並用工具定期更新，否則會收不到安全修補。支援多架構的映像檔，其 digest 指向一份清單，引擎再依平台選擇對應的版本。',
    code: c`cd "$(mktemp -d)"
cat > Dockerfile <<'EOF'
FROM alpine:3.21
RUN echo 'SECRET=abc' > /secret.txt
RUN rm /secret.txt
CMD ["echo", "done"]
EOF
docker build -q -t layer-demo:1 . > /dev/null

echo '--- 每個會改變檔案的指令產生一個 layer'
docker history --format '{{.CreatedBy}}' layer-demo:1 | cut -c1-44 | head -3
echo "alpine 有 $(docker image inspect -f '{{len .RootFS.Layers}}' alpine:3.21) 層，layer-demo 有 $(docker image inspect -f '{{len .RootFS.Layers}}' layer-demo:1) 層"

echo '--- 基底的 layer 完全共用'
base=$(docker image inspect -f '{{index .RootFS.Layers 0}}' alpine:3.21)
[ "$base" = "$(docker image inspect -f '{{index .RootFS.Layers 0}}' layer-demo:1)" ] && echo '第一層相同'

echo '--- 刪除的檔案仍在下層'
docker run --rm layer-demo:1 ls /secret.txt 2>/dev/null || echo '容器中看不到'
docker save layer-demo:1 -o image.tar && mkdir image && tar xf image.tar -C image
for blob in image/blobs/sha256/*; do
  tar tf "$blob" 2>/dev/null | grep -qx 'secret.txt' && tar xOf "$blob" secret.txt
done

echo '--- tag 可以移動，digest 不會'
docker tag layer-demo:1 layer-demo:stable
before=$(docker image inspect -f '{{.Id}}' layer-demo:stable)
docker tag alpine:3.21 layer-demo:stable
[ "$before" = "$(docker image inspect -f '{{.Id}}' layer-demo:stable)" ] || echo '同一個 tag，內容已不同'
digest=$(docker image inspect -f '{{index .RepoDigests 0}}' alpine:3.21)
echo "$digest" | sed 's/\(sha256:\).*/\1<64 位雜湊>/'
docker run --rm "$digest" echo '以 digest 執行成功'

docker rmi -f layer-demo:1 layer-demo:stable > /dev/null 2>&1`,
    out: '--- 每個會改變檔案的指令產生一個 layer\nCMD ["echo" "done"]\nRUN /bin/sh -c rm /secret.txt # buildkit\nRUN /bin/sh -c echo \'SECRET=abc\' > /secret.t\nalpine 有 1 層，layer-demo 有 3 層\n--- 基底的 layer 完全共用\n第一層相同\n--- 刪除的檔案仍在下層\n容器中看不到\nSECRET=abc\n--- tag 可以移動，digest 不會\n同一個 tag，內容已不同\nalpine@sha256:<64 位雜湊>\n以 digest 執行成功',
    walk: ['history 由新到舊列出指令；CMD 只修改設定，不會產生檔案 layer。', 'rm 指令也產生一層，但只記錄刪除標記。', 'docker save 匯出的檔案中，每個 layer 都是可直接解開的 tar。', '同時寫成 nginx:1.29-alpine@sha256:… 時，實際依 digest 取得，tag 只供人閱讀。'],
    traps: [['在 Dockerfile 複製金鑰，用完再 RUN rm', '金鑰仍留在前一層，任何取得映像檔的人都能取出。改用 BuildKit 的 secret 掛載，並更換已外洩的金鑰。'], ['正式環境使用 latest，某天重新部署後行為改變', 'latest 只是一般名稱，內容會變。使用明確版本，必要時固定 digest。']],
    task: ['查看 nginx:1.29-alpine 的建置歷程，再以 --format 顯示它的 RepoDigests。', c`docker history nginx:1.29-alpine
docker image inspect --format '{{.RepoDigests}}' nginx:1.29-alpine`, ['docker history nginx:1.29-alpine', 'docker image inspect --format', '{{.RepoDigests}}'], 'RepoDigests 記錄從 registry 取得時的 digest。'],
    quiz: ['Dockerfile 先 COPY 金鑰，再於下一個 RUN 刪除，結果是？', ['金鑰完全消失', '金鑰仍保存在較早的 layer', '建置失敗', '金鑰會自動加密'], 1, '每個指令各自成為一層；後面的刪除無法改變前面已建立的內容。'],
    test: { cases: ['從同一基底建立的映像檔，應共用基底的 layer。', '只修改設定的指令，不應增加檔案 layer。', '在後續指令刪除的檔案，必須被檢查出仍存在於映像檔中。'], code: t`layers() { docker image inspect -f '{{len .RootFS.Layers}}' "$1"; }
build() { docker build -q -t "$run:$1" - > /dev/null; }
base=$(layers alpine:3.21)

printf 'FROM alpine:3.21\nENV A=1\nCMD ["true"]\n' | build config
check '設定不增加 layer' "$base" "$(layers "$run:config")"
printf 'FROM alpine:3.21\nRUN echo x > /x\n' | build file
check '檔案變更增加一層' "$((base + 1))" "$(layers "$run:file")"
first() { docker image inspect -f '{{index .RootFS.Layers 0}}' "$1"; }
check '共用基底' "$(first alpine:3.21)" "$(first "$run:file")"

leaked() {
  rm -rf out && mkdir out && docker save "$1" | tar x -C out
  for blob in out/blobs/sha256/*; do tar tf "$blob" 2>/dev/null | grep -qx key && return 0; done
  return 1
}
printf 'FROM alpine:3.21\nRUN echo k > /key\nRUN rm /key\n' | build bad
printf 'FROM alpine:3.21\nRUN echo k > /key && rm /key\n' | build good
check '分開刪除仍會外洩' 0 "$(status leaked "$run:bad")"
check '同一指令內刪除' 1 "$(status leaked "$run:good")"`, debug: '映像檔比預期大時，用 docker history 找出最大的 layer，再檢查該指令是否留下快取或暫存檔。\n\ndigest 比較不同時，確認比較的是同一種：映像檔 ID、單一平台的 manifest 與多架構清單，各有不同的雜湊。', quiz: ['正式部署想確保每次取得完全相同的映像檔，應使用？', ['latest', 'digest', '較短的名稱', '建立日期'], 1, 'digest 由內容計算，內容不同就不可能有相同的 digest。'] }
  },
  containerfile: {
    why: 'Containerfile 與 Dockerfile 的語法相同，內容是一連串從上到下執行的指令。FROM 選擇基底、WORKDIR 設定工作目錄、COPY 放入檔案、RUN 在建置時執行、USER 指定執行身分、CMD 說明容器啟動時要執行什麼。RUN 發生在建置階段，CMD 發生在執行階段，這是初學者最容易混淆的地方。\n\nCMD 應使用 JSON 陣列形式，程式才會成為 PID 1 並直接收到停止訊號；寫成一般文字時，會多一層 shell。ENTRYPOINT 與 CMD 同時存在時，前者是固定的執行檔，後者是可被覆寫的預設參數。基底映像檔預設多以 root 執行，應建立或使用現有的一般使用者，並在需要 root 的步驟完成之後再切換。複製檔案時優先使用 COPY；ADD 會自動解壓縮或下載，行為較難預期。',
    code: c`cd "$(mktemp -d)"
cat > package.json <<'EOF'
{ "name": "demo", "version": "1.0.0", "type": "module", "scripts": { "start": "node server.js" } }
EOF
cat > server.js <<'EOF'
import http from 'node:http';
const server = http.createServer((req, res) => res.end('hello\n')).listen(3000);
console.log('PID', process.pid, 'UID', process.getuid(), 'NODE_ENV', process¤.env.NODE_ENV);
process.on('SIGTERM', () => server.close(() => { console.log('正常關閉'); process.exit(0); }));
EOF
printf 'node_modules\n.git\n.env\n' > .dockerignore

cat > Dockerfile <<'EOF'
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json ./
# 有 lockfile 時改用：RUN npm ci --omit=dev
COPY --chown=node:node server.js ./
USER node
EXPOSE 3000
CMD ["node", "server.js"]
EOF

docker build -q -t file-demo:1 . > /dev/null
docker run -d --name file-demo -p 127.0.0.1:3000:3000 file-demo:1 > /dev/null
curl -s --retry 10 --retry-all-errors --retry-delay 1 http://127.0.0.1:3000
docker stop file-demo > /dev/null
docker logs file-demo

echo '--- CMD 可以在執行時覆寫'
docker run --rm file-demo:1 node -p '6 * 7'

echo '--- shell 形式：PID 1 是 sh，而不是程式'
printf 'FROM file-demo:1\nCMD node server.js; echo end\n' | docker build -q -t file-demo:shell - > /dev/null
docker run -d --name file-shell file-demo:shell > /dev/null
docker exec file-shell cat /proc/1/comm

echo '--- ENTRYPOINT 固定執行檔，CMD 提供預設參數'
printf 'FROM alpine:3.21\nENTRYPOINT ["echo", "你好"]\nCMD ["世界"]\n' | docker build -q -t file-demo:entry - > /dev/null
docker run --rm file-demo:entry
docker run --rm file-demo:entry 同學

docker rm -f file-demo file-shell > /dev/null
docker rmi -f file-demo:1 file-demo:shell file-demo:entry > /dev/null 2>&1`,
    out: 'hello\nPID 1 UID 1000 NODE_ENV production\n正常關閉\n--- CMD 可以在執行時覆寫\n42\n--- shell 形式：PID 1 是 sh，而不是程式\nsh\n--- ENTRYPOINT 固定執行檔，CMD 提供預設參數\n你好 世界\n你好 同學',
    walk: ['UID 1000 是 node 映像檔內建的一般使用者，表示程式沒有以 root 執行。', 'PID 1 收到 SIGTERM 後正常關閉，因此停止時不必等待。', 'docker run 在映像檔後面的文字會取代 CMD，但不會取代 ENTRYPOINT。', 'EXPOSE 只是說明；實際開放由 -p 決定。'],
    traps: [['把啟動伺服器寫在 RUN', 'RUN 在建置時執行，建置會一直卡住。啟動指令應放在 CMD。'], ['切換 USER 之後，程式無法寫入 /app', 'WORKDIR 建立的目錄屬於 root。只對需要寫入的目錄調整擁有者，不要使用 chmod 777。']],
    task: ['撰寫 Dockerfile：以 node:22-alpine 為基底、工作目錄 /app、複製 server.js、以 node 使用者執行，並用 JSON 陣列形式啟動 node server.js。', c`FROM node:22-alpine
WORKDIR /app
COPY server.js ./
USER node
CMD ["node", "server.js"]`, ['FROM node:22-alpine', 'WORKDIR /app', 'USER node', 'CMD ["node", "server.js"]'], '依基底、目錄、檔案、身分、啟動指令的順序撰寫。'],
    quiz: ['CMD ["node", "server.js"] 比 CMD node server.js 更適合服務，原因是？', ['字數較少', '程式會直接成為 PID 1，能收到停止訊號', '建置較快', '會自動開放埠'], 1, 'shell 形式由 sh 啟動程式，訊號可能不會傳遞，停止時要等到逾時。'],
    test: { cases: ['映像檔應以一般使用者執行，且主程序就是應用程式。', '執行時提供參數，應覆寫 CMD 但保留 ENTRYPOINT。', '一般使用者不得修改程式檔案；複製不存在的檔案時建置必須失敗。'], code: t`echo 'setInterval(() => {}, 1000); process.on("SIGTERM", () => process.exit(0));' > app.js
cat > Dockerfile <<'EOF'
FROM node:22-alpine
WORKDIR /app
COPY app.js ./
USER node
CMD ["node", "app.js"]
EOF
docker build -q -t "$run:1" . > /dev/null
docker run -d --name "$run-app" "$run:1" > /dev/null
in_app() { docker exec "$run-app" "$@"; }
check '不是 root' 1000 "$(in_app id -u)"
check 'PID 1 是 node' 'node' "$(in_app cat /proc/1/comm)"
check '工作目錄' '/app' "$(in_app pwd)"
check '不能修改程式' 1 "$(status in_app sh -c 'echo x >> /app/app.js')"
sleep 1; docker stop -t 5 "$run-app" > /dev/null
check '正常停止' 0 "$(docker inspect -f '{{.State.ExitCode}}' "$run-app")"

printf 'FROM alpine:3.21\nENTRYPOINT ["echo", "a"]\nCMD ["b"]\n' | docker build -q -t "$run:2" - > /dev/null
check '預設參數' 'a b' "$(docker run --rm "$run:2")"
check '覆寫參數' 'a c' "$(docker run --rm "$run:2" c)"

printf 'FROM alpine:3.21\nCOPY missing.txt /\n' > Bad
check '缺少檔案' 1 "$(status docker build -f Bad .)"`, debug: '建置失敗時，加上 --progress=plain 查看完整輸出，並從最後成功的步驟開始檢查；也可以用 --target 只建到某個階段，再進入查看。\n\n容器啟動後立即停止，先用 docker inspect -f \'{{.Config.Entrypoint}} {{.Config.Cmd}}\' 映像檔 確認實際執行的指令。', quiz: ['RUN 與 CMD 的差別是？', ['RUN 在建置時執行，CMD 在容器啟動時執行', '兩者相同', 'CMD 在建置時執行', 'RUN 只能使用一次'], 0, 'RUN 的結果會保存在映像檔中；CMD 只是記錄預設的啟動指令。'] }
  },
  'build-context': {
    why: '執行 docker build 時，最後的路徑（通常是一個點）就是 build context，也就是 COPY 能讀取的範圍。範圍外的檔案無法複製，即使寫 ../ 也一樣。把整個專案連同 node_modules、.git 一起納入，會讓建置變慢、快取容易失效，還可能把 .env 等秘密複製進映像檔。\n\n.dockerignore 用來排除不需要的檔案，語法與 .gitignore 相近但規則不同：樣式以 context 根目錄為準，因此要排除所有子目錄的同名項目，必須加上 **/。比較安全的作法是先全部排除，再列出需要的項目，這樣新增的檔案不會無意間進入。若 Dockerfile 名稱不同，可以使用同名加上 .dockerignore 的專用檔案，例如 api.Dockerfile.dockerignore。',
    code: c`cd "$(mktemp -d)"
mkdir -p src .git node_modules/pkg packages/ui/node_modules
echo 'console.log(1)' > src/app.js; echo 'KEY=abc' > .env; echo x > .git/HEAD
echo x > node_modules/pkg/a.js; echo x > packages/ui/node_modules/b.js; echo ui > packages/ui/index.js
echo '# notes' > README.md

cat > Dockerfile <<'EOF'
FROM alpine:3.21
COPY . /app
CMD ["sh", "-c", "cd /app && find . -type f | sort"]
EOF
files() { docker build -q -t context-demo . > /dev/null 2>&1 && docker run --rm context-demo; }

echo '--- 沒有 .dockerignore：秘密與產物全部進入'
files | xargs

echo '--- 排除清單：注意子目錄的 node_modules'
printf '.git\n.env\nnode_modules\n' > .dockerignore
files | xargs
printf '.git\n**/.env*\n**/node_modules\n' > .dockerignore
files | xargs

echo '--- 允許清單：預設全部排除，較安全'
printf '*\n!src\n!packages/ui/index.js\n' > .dockerignore
files | xargs

echo '--- context 以外的檔案無法複製'
echo outside > ../outside-demo.txt
printf 'FROM alpine:3.21\nCOPY ../outside-demo.txt /\n' > Bad.Dockerfile
docker build -f Bad.Dockerfile . 2>&1 | grep -o 'not found' | head -1
rm ../outside-demo.txt
docker rmi -f context-demo > /dev/null`,
    out: '--- 沒有 .dockerignore：秘密與產物全部進入\n./.env ./.git/HEAD ./Dockerfile ./README.md ./node_modules/pkg/a.js ./packages/ui/index.js ./packages/ui/node_modules/b.js ./src/app.js\n--- 排除清單：注意子目錄的 node_modules\n./.dockerignore ./Dockerfile ./README.md ./packages/ui/index.js ./packages/ui/node_modules/b.js ./src/app.js\n./.dockerignore ./Dockerfile ./README.md ./packages/ui/index.js ./src/app.js\n--- 允許清單：預設全部排除，較安全\n./packages/ui/index.js ./src/app.js\n--- context 以外的檔案無法複製\nnot found',
    walk: ['第二次的結果仍包含 packages/ui/node_modules，因為 node_modules 只比對根目錄。', '** 可以比對任意層級的目錄。', '允許清單以 * 排除全部，再用 ! 重新納入。', 'BuildKit 會依需要傳送檔案，但 COPY . 仍會要求整個範圍。'],
    traps: [['已寫在 .gitignore，建置時仍被複製', 'Docker 不讀取 .gitignore。必須另外維護 .dockerignore。'], ['建置時顯示檔案 not found，但檔案確實存在', '檢查它是否在 context 內、是否被 .dockerignore 排除，以及大小寫是否相同。']],
    task: ['撰寫 .dockerignore：排除 .git，以及任何目錄中的 node_modules 與 .env 開頭的檔案。', c`.git
**/node_modules
**/.env*`, ['.git', '**/node_modules', '**/.env*'], '兩個星號加斜線，表示任意層級的目錄。'],
    starter: '# TODO：排除 .git、所有 node_modules，以及 .env 開頭的檔案\n',
    quiz: ['.dockerignore 寫了 node_modules，packages/ui/node_modules 會被排除嗎？', ['會，所有同名目錄都排除', '不會，要寫成 **/node_modules', '只在 Linux 會', '取決於 .gitignore'], 1, '樣式以 context 根目錄為準，這點與 .gitignore 不同。'],
    test: { cases: ['需要的程式檔案應出現在映像檔中。', '任何層級的秘密檔與套件目錄都應被排除。', '複製被排除或範圍外的檔案時，建置必須失敗。'], code: t`mkdir -p src web/node_modules node_modules
echo app > src/app.js; echo s > .env; echo s > web/.env.local; echo x > node_modules/a; echo x > web/node_modules/b
printf 'FROM alpine:3.21\nCOPY . /app\n' > Dockerfile
printf '**/.env*\n**/node_modules\nDockerfile\n.dockerignore\n' > .dockerignore
docker build -q -t "$run:1" . > /dev/null
files=$(docker run --rm "$run:1" sh -c 'cd /app && find . -type f | sort | xargs')
check '只包含程式' './src/app.js' "$files"

echo new > src/new.js
docker build -q -t "$run:2" . > /dev/null
check '新檔案會納入' 0 "$(status docker run --rm "$run:2" test -f /app/src/new.js)"

printf 'FROM alpine:3.21\nCOPY .env /\n' > Excluded
check '複製被排除的檔案' 1 "$(status docker build -f Excluded .)"
printf 'FROM alpine:3.21\nCOPY ../secret /\n' > Outside
echo s > ../secret
check '複製範圍外的檔案' 1 "$(status docker build -f Outside .)"
rm ../secret`, debug: '想知道實際包含哪些檔案，暫時使用 COPY . /ctx 與 RUN find /ctx 建立除錯映像檔，再加上 --progress=plain 與 --no-cache 查看清單。\n\n建置一開始就花很久，觀察 transferring context 的大小，通常是漏掉大型目錄。', quiz: ['哪一種 .dockerignore 策略，最能避免未來新增的秘密檔被複製？', ['只排除已知的檔名', '先排除全部，再列出需要的項目', '依賴 .gitignore', '建置後再刪除'], 1, '允許清單讓新檔案預設不會進入，忘記更新時也只會造成建置失敗，而不是外洩。'] }
  },
  'cache-order': {
    why: 'BuildKit 會為每個步驟計算快取鍵：前面的步驟、指令文字與輸入檔案的內容都相同，就直接使用上次的結果；一旦某個步驟改變，它之後的步驟全部重做。因此順序應由「最少變動」排到「最常變動」：先複製套件清單並安裝，再複製原始碼。這樣修改程式時，不需要重新安裝套件。\n\n--mount=type=cache 是另一種快取：它提供一個跨次建置保留的目錄，適合套件管理工具的下載快取，內容不會進入映像檔。CI 每次都是新機器時，可用 --cache-from 與 --cache-to 把快取存到 registry。要注意，RUN apk update 這類指令的文字不變就會一直命中快取，不會取得新版本；需要更新安全修補時，使用 --pull 與 --no-cache 重新建置。',
    code: c`cd "$(mktemp -d)"
id=$(date +%s)   # 每次執行使用不同內容，避免受上次的快取影響
echo '{"name":"demo-'$id'","version":"1.0.0"}' > package.json
echo 'v1' > app.js
cat > bad.Dockerfile <<'EOF'
FROM alpine:3.21
WORKDIR /app
COPY . .
RUN echo "安裝套件" && cat package.json > installed.txt
EOF
cat > good.Dockerfile <<'EOF'
FROM alpine:3.21
WORKDIR /app
COPY package.json ./
RUN echo "安裝套件" && cat package.json > installed.txt
COPY . .
EOF
printf '*.Dockerfile\n' > .dockerignore

installed() {
  docker build --progress=plain -t cache-demo -f "$1" . > build.log 2>&1
  step=$(grep -m1 'RUN echo' build.log | cut -d' ' -f1)
  grep -q "^$step CACHED" build.log && echo '使用快取' || echo '重新安裝'
}
printf 'build.log\n' >> .dockerignore
installed bad.Dockerfile > /dev/null; installed good.Dockerfile > /dev/null

echo '--- 只修改程式碼'
echo 'v2' > app.js
echo "順序錯誤：$(installed bad.Dockerfile)"
echo "順序正確：$(installed good.Dockerfile)"

echo '--- 修改套件清單'
echo '{"name":"demo-'$id'","version":"1.0.1"}' > package.json
echo "順序正確：$(installed good.Dockerfile)"

echo '--- cache mount：內容跨次保留，但不進入映像檔'
cat > mount.Dockerfile <<'EOF'
FROM alpine:3.21
ARG BUILD=1
RUN --mount=type=cache,target=/cache echo "build $BUILD" >> /cache/log && tail -2 /cache/log > /result
EOF
docker build -q --build-arg BUILD=1 -t cache-demo -f mount.Dockerfile . > /dev/null
docker build -q --build-arg BUILD=2 -t cache-demo -f mount.Dockerfile . > /dev/null
docker run --rm cache-demo sh -c 'cat /result; ls /cache 2>/dev/null | wc -l'
docker rmi -f cache-demo > /dev/null

# npm 專案的寫法
# COPY package.json package-lock.json ./
# RUN --mount=type=cache,target=/root/.npm npm ci`,
    out: '--- 只修改程式碼\n順序錯誤：重新安裝\n順序正確：使用快取\n--- 修改套件清單\n順序正確：重新安裝\n--- cache mount：內容跨次保留，但不進入映像檔\nbuild 1\nbuild 2\n0',
    walk: ['快取依檔案內容判斷，只修改時間不會使 COPY 失效。', '順序正確時，修改 app.js 只會重做最後的 COPY。', '套件清單改變時，安裝步驟會正確地重做。', '/cache 在映像檔中是空的，證明快取目錄不會被打包。'],
    traps: [['每次建置都重新安裝套件', '在安裝之前就 COPY . .，任何檔案改變都會使快取失效。先只複製套件清單與 lockfile。'], ['重建後仍是舊的系統套件', 'RUN 指令文字沒有改變，因此直接使用快取。定期以 docker build --pull --no-cache 建置。']],
    task: ['撰寫 Dockerfile 片段：先複製 package.json 與 package-lock.json，以 npm 的 cache mount 執行 npm ci，再複製其他檔案。', c`COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .`, ['COPY package.json package-lock.json ./', 'RUN --mount=type=cache,target=/root/.npm npm ci', 'COPY . .'], '最少變動的內容放在最前面。'],
    quiz: ['為什麼要先複製 lockfile 並安裝套件，再複製原始碼？', ['npm 規定如此', '修改原始碼時，安裝步驟仍可使用快取', '映像檔會加密', '可以省略 lockfile'], 1, '某一步失效後，其後的步驟都要重做，因此常變動的內容要放在最後。'],
    test: { cases: ['只修改程式碼時，安裝步驟應使用快取。', '沒有任何改變時，重複建置應得到相同的結果。', '套件清單改變時，安裝步驟必須重做，不可沿用舊結果。'], code: t`echo 1 > deps.txt; echo 1 > app.txt
cat > Dockerfile <<'EOF'
FROM alpine:3.21
COPY deps.txt /deps.txt
RUN cat /proc/sys/kernel/random/uuid > /installed
COPY app.txt /app.txt
EOF
build() { docker build -q -t "$run:1" . > /dev/null && docker run --rm "$run:1" cat /installed; }
same() { test "$1" = "$2"; }

first=$(build)
check '沒有改變' "$first" "$(build)"
touch app.txt
check '只改時間仍使用快取' "$first" "$(build)"
echo 2 > app.txt
check '修改程式碼不重裝' "$first" "$(build)"
check '程式碼已更新' 2 "$(docker run --rm "$run:1" cat /app.txt)"
echo 2 > deps.txt
check '套件改變時重裝' 1 "$(status same "$first" "$(build)")"
second=$(build)
docker build -q --no-cache -t "$run:1" . > /dev/null
check 'no-cache 全部重做' 1 "$(status same "$second" "$(docker run --rm "$run:1" cat /installed)")"`, debug: '以 --progress=plain 建置，找出第一個沒有標示 CACHED 的步驟；問題就在它的輸入，後面的步驟只是跟著失效。\n\nCOPY 意外失效時，檢查是否把紀錄檔、.git 或建置產物納入 context。', quiz: ['--mount=type=cache 的內容會進入最後的映像檔嗎？', ['會，成為新的一層', '不會，只在該次 RUN 期間掛載', '只有 npm 會', '會，但經過壓縮'], 1, '它只用來加速建置；需要留在映像檔的檔案，必須寫到其他路徑。'] }
  },
  'multi-stage': {
    why: '建置程式需要編譯器與開發套件，執行時卻不需要。multi-stage 在同一個 Dockerfile 使用多個 FROM：前面的階段負責編譯，最後的階段只用 COPY --from 取得成品。這樣映像檔更小、下載更快，也減少可能有漏洞的套件；前面階段的原始碼與工具不會留在最後的映像檔。\n\n階段可以命名，並用 --target 只建到指定階段，例如在 CI 建立測試階段。BuildKit 只執行目標需要的階段，因此測試階段不會自動執行，必須另外指定。執行階段要選擇相容的基底：以 glibc 編譯的程式不一定能在使用 musl 的 alpine 執行；完全靜態的執行檔則可以放進 scratch 或 distroless。後者沒有 shell，較安全但較難進入除錯。',
    code: c`cd "$(mktemp -d)"
cat > package.json <<'EOF'
{ "name": "demo", "private": true, "scripts": { "build": "node build.js", "test": "node test.js" } }
EOF
mkdir src && echo 'console.log("建置後的程式");' > src/app.js
echo 'const fs = require("fs"); fs.mkdirSync("dist", { recursive: true }); fs.copyFileSync("src/app.js", "dist/app.js");' > build.js
echo 'require("assert").ok(require("fs").readFileSync("dist/app.js", "utf8").includes("建置後")); console.log("測試通過");' > test.js

cat > Dockerfile <<'EOF'
FROM node:22-alpine AS build
WORKDIR /src
COPY . .
RUN npm run build

FROM build AS test
RUN npm test

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /src/dist ./dist
USER node
CMD ["node", "dist/app.js"]
EOF

docker build -q -t stage-demo:1 . > /dev/null
docker run --rm stage-demo:1

echo '--- 最後的映像檔只有成品'
docker run --rm stage-demo:1 find /app -type f
docker run --rm stage-demo:1 ls /src 2>/dev/null || echo '沒有原始碼目錄'

echo '--- 測試階段要另外指定，預設不會執行'
docker build --progress=plain --no-cache . 2>&1 | grep -c '測試通過' || true
docker build --progress=plain --target test --no-cache . 2>&1 | grep -o '測試通過' | head -1

echo '--- 也可以從其他映像檔取得檔案'
printf 'FROM alpine:3.21\nCOPY --from=nginx:1.29-alpine /etc/nginx/mime.types /mime.types\n' | docker build -q -t stage-demo:2 - > /dev/null
docker run --rm stage-demo:2 grep -c 'text/css' /mime.types
docker rmi -f stage-demo:1 stage-demo:2 > /dev/null`,
    out: '建置後的程式\n--- 最後的映像檔只有成品\n/app/dist/app.js\n沒有原始碼目錄\n--- 測試階段要另外指定，預設不會執行\n0\n測試通過\n--- 也可以從其他映像檔取得檔案\n1',
    walk: ['AS build 為階段命名，後面以 --from=build 引用。', 'test 階段沒有被 runtime 使用，因此預設建置會略過。', '--target test 適合 CI；測試失敗時，建置會以非 0 結束。', 'COPY --from 也能指定映像檔，方便取得單一工具或設定檔。'],
    traps: [['執行階段顯示 not found，但檔案確實存在', '多半是執行檔的動態連結函式庫不相容。使用相同系列的基底，或改為靜態編譯。'], ['以為 Dockerfile 中的測試每次建置都會執行', 'BuildKit 會略過不需要的階段。在 CI 明確執行 docker build --target test。']],
    task: ['撰寫執行階段：以 node:22-alpine 為基底、工作目錄 /app，從 build 階段複製 /src/dist 到 ./dist，並以 node 使用者執行 dist/app.js。', c`FROM node:22-alpine
WORKDIR /app
COPY --from=build /src/dist ./dist
USER node
CMD ["node", "dist/app.js"]`, ['COPY --from=build /src/dist ./dist', 'USER node', 'CMD ["node", "dist/app.js"]'], '用 --from 指定來源階段的名稱。'],
    quiz: ['multi-stage 能縮小映像檔，原因是？', ['自動壓縮圖片', '最後映像檔只包含最後階段的內容', '刪除所有註解', '合併多個容器'], 1, '編譯工具與原始碼留在前面的階段，不會進入成品。'],
    test: { cases: ['成品應能執行，且輸出正確。', '最後的映像檔不應含有原始碼與建置工具。', '測試失敗時，以 test 階段為目標的建置必須失敗。'], code: t`echo 'hello' > source.txt
cat > Dockerfile <<'EOF'
FROM alpine:3.21 AS build
RUN echo tool > /usr/local/bin/compiler
COPY source.txt /src/
RUN tr a-z A-Z < /src/source.txt > /out.txt

FROM build AS test
RUN grep -qx HELLO /out.txt

FROM alpine:3.21
COPY --from=build /out.txt /out.txt
CMD ["cat", "/out.txt"]
EOF
docker build -q -t "$run:1" . > /dev/null
check '成品正確' 'HELLO' "$(docker run --rm "$run:1")"
check '沒有原始碼' 1 "$(status docker run --rm "$run:1" test -e /src)"
check '沒有建置工具' 1 "$(status docker run --rm "$run:1" test -e /usr/local/bin/compiler)"
check '測試階段通過' 0 "$(status docker build --target test .)"

echo 'other' > source.txt
check '測試階段失敗' 1 "$(status docker build --target test .)"
check '預設建置不執行測試' 0 "$(status docker build .)"
check '不存在的階段' 1 "$(status docker build --target missing .)"`, debug: '成品缺少檔案時，用 docker build --target build -t debug . 建立中間階段，再執行 docker run --rm debug find /src 查看實際產出。\n\n出現 no such file or directory 但檔案存在，檢查腳本第一行的直譯器，以及執行檔是否需要該基底沒有的函式庫。', quiz: ['CI 要確保 Dockerfile 的測試階段真的執行，應使用？', ['docker build .', 'docker build --target test .', 'docker pull', 'docker tag'], 1, '沒有被最後階段使用的內容會被略過，因此必須明確指定。'] }
  },
  'buildkit-buildx': {
    why: 'BuildKit 是目前 Docker 的建置引擎，會分析階段的相依關係並平行執行，也支援 cache mount、secret 與多架構。buildx 是操作它的指令；docker build 已預設使用。\n\n多架構映像檔讓同一個名稱同時支援 Intel／AMD 與 ARM，例如 Apple 晶片與部分雲端主機。registry 中保存一份清單，各平台指向不同的映像檔。建立方式有三種：以 QEMU 模擬（最簡單但很慢）、各架構使用原生機器、或利用 BUILDPLATFORM 在原生平台交叉編譯。若程式本身與架構無關，例如純 JavaScript 或靜態網頁，可以在原生階段完成建置，再複製到各平台的執行階段，速度最快。使用預設 builder 時，需要啟用 containerd 映像檔儲存；較舊的環境則要建立 docker-container 類型的 builder。',
    code: c`cd "$(mktemp -d)"
cat > Dockerfile <<'EOF'
# 編譯階段固定在建置機器的平台，避免模擬
FROM --platform=$BUILDPLATFORM alpine:3.21 AS build
ARG TARGETARCH
RUN echo "為 $TARGETARCH 產生的成品" > /out.txt

FROM alpine:3.21
COPY --from=build /out.txt /out.txt
CMD ["cat", "/out.txt"]
EOF

docker run -d --name bx-registry -p 127.0.0.1:5000:5000 registry:3 > /dev/null
sleep 1
docker build -q --platform linux/amd64,linux/arm64 -t localhost:5000/demo:1 . > /dev/null
docker push -q localhost:5000/demo:1 > /dev/null

echo '--- 一個名稱，兩個平台'
docker buildx imagetools inspect localhost:5000/demo:1 | awk '/Platform:/ && $2 != "unknown/unknown" { print $2 }'

echo '--- 引擎依平台自動選擇；也可以指定'
native=$(docker version --format '{{.Server.Arch}}')
[ "$(docker run --rm localhost:5000/demo:1)" = "為 $native 產生的成品" ] && echo '預設取得本機架構'

echo '--- 只輸出檔案，不建立映像檔'
printf 'FROM alpine:3.21 AS b\nRUN echo result > /r.txt\nFROM scratch\nCOPY --from=b /r.txt /\n' > export.Dockerfile
docker build -q -f export.Dockerfile --output out . > /dev/null
cat out/r.txt

echo '--- 目前使用的 builder'
docker buildx inspect --format '{{.Driver}}' 2>/dev/null || docker buildx inspect | awk '/^Driver:/ { print $2 }'

docker rm -f bx-registry > /dev/null
docker rmi -f localhost:5000/demo:1 > /dev/null

# 舊環境需要獨立的 builder：
# docker buildx create --name multi --driver docker-container --use`,
    out: '--- 一個名稱，兩個平台\nlinux/amd64\nlinux/arm64\n--- 引擎依平台自動選擇；也可以指定\n預設取得本機架構\n--- 只輸出檔案，不建立映像檔\nresult\n--- 目前使用的 builder\ndocker',
    walk: ['BUILDPLATFORM 是建置機器的平台，TARGETARCH 是目前要產生的架構，兩者由 BuildKit 自動提供。', 'ARG 必須在使用它的階段內宣告，否則是空值。', '清單中的 unknown/unknown 項目是建置來源證明，不是可執行的平台。', '--output 可以把建置容器當成編譯環境，直接取得檔案。'],
    traps: [['arm64 建置花費十倍以上的時間', '整個編譯都在模擬環境執行。將編譯階段設為 $BUILDPLATFORM 並交叉編譯，或使用原生 ARM 機器。'], ['exec format error', '映像檔架構與主機不同，而且沒有模擬支援。檢查映像檔的架構，並重新建置或指定正確平台。']],
    task: ['以 buildx 為 linux/amd64 與 linux/arm64 建置目前目錄，標示為 ghcr.io/owner/app:1.0.0，並直接推送。', c`docker buildx build --platform linux/amd64,linux/arm64 -t ghcr.io/owner/app:1.0.0 --push .`, ['docker buildx build', '--platform linux/amd64,linux/arm64', '--push'], '多個平台以逗號分隔，中間不加空格。'],
    quiz: ['在多架構建置中，FROM --platform=$BUILDPLATFORM 的作用是？', ['強制使用 ARM', '讓該階段在建置機器的原生平台執行，避免模擬', '同時建立所有平台', '關閉快取'], 1, '編譯通常最耗時，以原生速度交叉編譯，再把成品放入各平台。'],
    test: { cases: ['清單應包含所有指定的平台。', '每個平台的內容應對應自己的架構。', '基底不支援的平台必須在建置時失敗，不可默默略過。'], code: t`printf 'FROM --platform=$BUILDPLATFORM alpine:3.21 AS b\nARG TARGETARCH\nRUN echo $TARGETARCH > /arch\nFROM scratch\nCOPY --from=b /arch /arch\n' > Dockerfile
docker run -d --name "$run-reg" -p 127.0.0.1::5000 registry:3 > /dev/null
registry="localhost:$(docker port "$run-reg" 5000 | cut -d: -f2)"
wait_for curl -fs "http://$registry/v2/"
image="$registry/$run:1"
docker build -q --platform linux/amd64,linux/arm64 -t "$image" . > /dev/null
docker push -q "$image" > /dev/null
platforms() { docker buildx imagetools inspect "$image" | awk '/Platform:/ && !/unknown/ { print $2 }' | sort | xargs; }
check '兩個平台' 'linux/amd64 linux/arm64' "$(platforms)"
docker rmi -f "$image" > /dev/null

for arch in amd64 arm64; do
  docker build -q --platform "linux/$arch" --output "out-$arch" . > /dev/null
  check "$arch 的內容" "$arch" "$(cat "out-$arch/arch")"
done
printf 'FROM nginx:1.29-alpine\n' > Dockerfile
check '不支援的平台' 1 "$(status docker build --platform windows/amd64 .)"`, debug: '出現 Multi-platform build is not supported 時，代表目前的儲存方式不支援；啟用 containerd 映像檔儲存，或建立 docker-container builder。\n\n某個平台執行失敗時，用 docker run --platform 指定該平台測試，並確認 RUN 中下載的檔案是否依 TARGETARCH 選擇。', quiz: ['同一個映像檔名稱支援兩種架構，registry 中保存了什麼？', ['一個混合兩種架構的檔案', '一份清單，分別指向各平台的映像檔', '兩個不同的 tag', '原始碼'], 1, '拉取時，引擎依自己的平台從清單選擇對應的內容。'] }
  },
  'buildah-skopeo': {
    why: 'Buildah 與 Skopeo 是 Podman 家族中專責的工具。Buildah 只負責建置映像檔，不需要常駐服務，也不必以 root 執行，適合受限的 CI 環境；它可以讀取 Dockerfile，也可以用指令逐步組合，讓 shell 腳本控制流程。\n\nSkopeo 則處理 registry 之間的操作：不必下載整個映像檔，就能查看 tag、digest 與設定，也能直接把映像檔從一個 registry 複製到另一個，或存成檔案。它支援多種位置表示法，例如 docker:// 是 registry、oci: 是目錄、docker-archive: 是 tar 檔。常見用途有升級前確認 digest、把外部映像檔同步到公司內部，以及在部署前檢查架構。複製多架構映像檔時要加上 --all，否則只會取得目前平台。',
    code: c`cd "$(mktemp -d)"
echo '--- Buildah：讀取 Dockerfile'
printf 'FROM docker.io/library/alpine:3.21\nRUN echo from-file > /msg\nCMD ["cat", "/msg"]\n' > Containerfile
buildah build -q -t localhost/file-demo:1 . > /dev/null 2>&1
podman run --rm localhost/file-demo:1 2>/dev/null

echo '--- Buildah：以腳本逐步建立'
container=$(buildah from docker.io/library/alpine:3.21 2>/dev/null)
echo 'from-script' > msg
buildah copy -q "$container" msg /msg > /dev/null
buildah config --user 1000 --cmd '["cat", "/msg"]' --label org.opencontainers.image.version=2 "$container"
buildah commit -q "$container" localhost/script-demo:2 > /dev/null 2>&1
buildah rm "$container" > /dev/null
podman run --rm localhost/script-demo:2 2>/dev/null

echo '--- Skopeo：不下載就查看 registry'
skopeo inspect docker://docker.io/library/alpine:3.21 --format '{{.Architecture}} {{.Os}}' | grep -c linux
echo "支援的平台數：$(skopeo inspect --raw docker://docker.io/library/alpine:3.21 | grep -o '"architecture"' | wc -l | awk '{ print ($1 > 1 ? "多個" : "一個") }')"

echo '--- Skopeo：在不同位置之間複製'
skopeo copy -q containers-storage:localhost/script-demo:2 oci:saved:2
ls saved
skopeo inspect --config oci:saved:2 --format '{{.Config.User}} {{index .Config.Labels "org.opencontainers.image.version"}}'

echo '--- 複製前後 digest 相同，內容沒有改變'
skopeo copy -q oci:saved:2 oci:again:2
[ "$(skopeo inspect oci:saved:2 --format '{{.Digest}}')" = "$(skopeo inspect oci:again:2 --format '{{.Digest}}')" ] && echo '相同'
podman rmi -f localhost/file-demo:1 localhost/script-demo:2 > /dev/null 2>&1`,
    out: '--- Buildah：讀取 Dockerfile\nfrom-file\n--- Buildah：以腳本逐步建立\nfrom-script\n--- Skopeo：不下載就查看 registry\n1\n支援的平台數：多個\n--- Skopeo：在不同位置之間複製\nblobs\nindex.json\noci-layout\n1000 2\n--- 複製前後 digest 相同，內容沒有改變\n相同',
    walk: ['buildah from 建立工作容器並回傳名稱，後續步驟都對它操作。', 'commit 把工作容器存成映像檔；完成後要 rm 清除工作容器。', 'skopeo inspect 只讀取描述資料，--raw 顯示原始清單。', 'oci: 目錄符合 OCI 標準，可以離線保存或交給其他工具。'],
    traps: [['從 registry 複製後，ARM 主機無法執行', 'skopeo copy 預設只複製目前平台。加上 --all 複製完整清單。'], ['buildah 建立的映像檔，docker images 看不到', '兩者的儲存位置不同。使用 podman images 查看，或以 skopeo copy 傳送到 docker-daemon: 或 registry。']],
    task: ['不下載映像檔，查看 docker.io/library/alpine:3.21；再把它的所有平台複製到 oci:alpine:3.21 目錄。', c`skopeo inspect docker://docker.io/library/alpine:3.21
skopeo copy --all docker://docker.io/library/alpine:3.21 oci:alpine:3.21`, ['skopeo inspect docker://docker.io/library/alpine:3.21', 'skopeo copy --all', 'oci:alpine:3.21'], '來源與目的地都要寫出傳輸類型。'],
    quiz: ['想在不下載映像檔的情況下查看 digest 與架構，應使用？', ['docker run', 'skopeo inspect', 'buildah commit', 'podman stop'], 1, 'Skopeo 只向 registry 讀取描述資料，因此快速且不占空間。'],
    test: { cases: ['以檔案與腳本建立的映像檔，應能得到相同的執行結果。', '複製後的 digest 應保持不變。', '不存在的 tag 必須回報錯誤，不能當成空的映像檔。'], code: t`trap - EXIT
image=docker.io/library/alpine:3.21
printf 'FROM %s\nENV MODE=a\nCMD ["printenv", "MODE"]\n' $image > Containerfile
buildah build -q -t "localhost/$run:file" . > /dev/null 2>&1
work=$(buildah from $image 2>/dev/null)
buildah config --env MODE=a --cmd '["printenv", "MODE"]' "$work"
buildah commit -q "$work" "localhost/$run:script" > /dev/null 2>&1
buildah rm "$work" > /dev/null
output() { podman run --rm "localhost/$run:$1" 2>/dev/null; }
check '檔案方式' 'a' "$(output file)"
check '腳本方式結果相同' "$(output file)" "$(output script)"

digest() { skopeo inspect "$1" --format '{{.Digest}}'; }
skopeo copy -q "containers-storage:localhost/$run:file" oci:one:1
skopeo copy -q oci:one:1 oci:two:1
check '複製後 digest 不變' "$(digest oci:one:1)" "$(digest oci:two:1)"
check '不存在的 tag' 1 "$(status skopeo inspect oci:one:missing)"
podman rmi -f "localhost/$run:file" "localhost/$run:script" > /dev/null 2>&1`, debug: '連線 registry 失敗時，加上 --debug 查看實際網址；公司內部使用自簽憑證時，應安裝正確的 CA，不要長期使用 --tls-verify=false。\n\n權限不足時，先以 skopeo login 登入；它與 podman 共用登入資料，但與 docker 的設定檔位置不同。', quiz: ['把外部映像檔同步到公司 registry，並保留所有平台，應使用？', ['skopeo copy --all', 'skopeo inspect', 'buildah from', 'docker logs'], 0, '--all 會複製整份多架構清單，否則只有目前平台。'] }
  },
  'registry-tags': {
    why: '映像檔的完整名稱由四部分組成：registry 網址、命名空間、名稱與 tag，例如 ghcr.io/school/api:1.4.2。沒有寫 registry 時預設為 docker.io。推送前必須先用 docker tag 加上正確的完整名稱，它只是另一個名稱，不會複製內容。\n\ntag 策略要讓人能從正式環境追溯到原始碼。常見做法是每次建置使用 Git 提交雜湊作為不重複的 tag，發布時再加上版本號；不要重複使用已發布的版本。registry 若支援不可變 tag，應啟用它。登入使用權限最小、有期限的權杖，並以 --password-stdin 傳入，避免留在指令紀錄；在 CI 中優先使用平台提供的短期權杖。舊映像檔要有清理規則，但必須保留可回復的版本。',
    code: c`cd "$(mktemp -d)"
docker run -d --name reg-demo -p 127.0.0.1:5000:5000 registry:3 > /dev/null
sleep 1
repo=localhost:5000/school/api

build() { printf 'FROM alpine:3.21\nCMD ["echo", "%s"]\n' "$1" | docker build -q -t "$repo:$2" - > /dev/null; }
build 'version 1' git-a1b2c3d
docker tag "$repo:git-a1b2c3d" "$repo:1.0.0"
docker push -q "$repo:git-a1b2c3d"
docker push -q "$repo:1.0.0"

echo '--- registry 中的 tag'
curl -s http://localhost:5000/v2/school/api/tags/list | tr -d '\n'; echo
echo '--- 兩個 tag 指向同一份內容'
digest() { docker buildx imagetools inspect "$repo:$1" --format '{{.Manifest.Digest}}'; }
[ "$(digest 1.0.0)" = "$(digest git-a1b2c3d)" ] && echo '相同 digest'

echo '--- 覆蓋已發布版本的後果'
saved=$(digest 1.0.0)
build 'version 1 被改過' 1.0.0 && docker push -q "$repo:1.0.0" > /dev/null
docker run --rm --pull always "$repo:1.0.0" 2>/dev/null
docker run --rm "$repo@$saved" 2>/dev/null

echo '--- 發布前檢查：版本不得重複'
publish() {
  if docker buildx imagetools inspect "$repo:$1" > /dev/null 2>&1; then echo "$1 已存在，停止發布"; return 1; fi
  docker tag "$repo:git-a1b2c3d" "$repo:$1" && docker push -q "$repo:$1"
}
publish 1.0.0 || true
publish 1.0.1

docker rm -fv reg-demo > /dev/null
docker images -q "$repo" | sort -u | xargs docker rmi -f > /dev/null 2>&1

# GitHub Container Registry
# echo "$TOKEN" | docker login ghcr.io -u USERNAME --password-stdin`,
    out: 'localhost:5000/school/api:git-a1b2c3d\nlocalhost:5000/school/api:1.0.0\n--- registry 中的 tag\n{"name":"school/api","tags":["1.0.0","git-a1b2c3d"]}\n--- 兩個 tag 指向同一份內容\n相同 digest\n--- 覆蓋已發布版本的後果\nversion 1 被改過\nversion 1\n--- 發布前檢查：版本不得重複\n1.0.0 已存在，停止發布\nlocalhost:5000/school/api:1.0.1',
    walk: ['localhost:5000 是練習用的本機 registry，不需要登入，也不可對外開放。', '同一份內容可以有多個 tag，只會保存一次。', '以 digest 執行仍能取得原本的版本，因此部署紀錄應保存 digest。', '--pull always 會重新確認 registry，否則會直接使用本機已有的同名映像檔。'],
    traps: [['push 顯示 denied 或 requested access to the resource is denied', '名稱沒有包含正確的 registry 與命名空間，或權杖缺少寫入權限。先用 docker tag 修正名稱。'], ['重新推送同一個 tag，伺服器仍執行舊版', '主機已有同名映像檔，不會自動更新。使用新的 tag 或 digest 部署。']],
    task: ['把 demo:dev 標示為 ghcr.io/owner/demo:1.0.0，並推送。', c`docker tag demo:dev ghcr.io/owner/demo:1.0.0
docker push ghcr.io/owner/demo:1.0.0`, ['docker tag demo:dev ghcr.io/owner/demo:1.0.0', 'docker push ghcr.io/owner/demo:1.0.0'], '先寫來源名稱，再寫目標名稱。'],
    quiz: ['為什麼不應重新推送已發布的 1.0.0？', ['registry 會自動刪除帳號', '不同主機可能執行不同內容，也無法追查與回復', '檔案會變大', 'tag 只能使用英文'], 1, '已發布的版本應視為不可變；有修正就使用新的版本號。'],
    test: { cases: ['推送後刪除本機映像檔，應能從 registry 重新取得相同內容。', '同一內容使用不同 tag 時，digest 應相同。', '重複發布同一版本，以及取得不存在的 tag，都必須失敗。'], code: t`docker run -d --name "$run-reg" -p 127.0.0.1::5000 registry:3 > /dev/null
host="localhost:$(docker port "$run-reg" 5000 | cut -d: -f2)"
wait_for curl -fs "http://$host/v2/"
repo="$host/$run"
build() { printf 'FROM alpine:3.21\nCMD ["echo", "%s"]\n' "$1" | docker build -q -t "$run:local" - > /dev/null; }
digest() { docker buildx imagetools inspect "$repo:$1" --format '{{.Manifest.Digest}}'; }
publish() {
  if digest "$1" > /dev/null 2>&1; then return 9; fi
  docker tag "$run:local" "$repo:$1" && docker push -q "$repo:$1"
}

build one
publish git-1 > /dev/null; publish 1.0.0 > /dev/null
check '內容相同' "$(digest git-1)" "$(digest 1.0.0)"
docker rmi -f "$repo:git-1" "$repo:1.0.0" "$run:local" > /dev/null
check '可重新取得' 'one' "$(docker run --rm "$repo:1.0.0" 2>/dev/null)"

saved=$(digest 1.0.0)
build two
result=$(status publish 1.0.0)
check '拒絕重複發布' 9 "$result"
check '原版本不變' "$saved" "$(digest 1.0.0)"
check '不存在的 tag' 1 "$(status docker pull "$repo:9.9.9")"
docker rmi -f "$repo:1.0.0" > /dev/null 2>&1 || true`, debug: '登入問題先以 docker logout 主機 清除舊資料，再重新登入；權杖過期與權限不足的訊息相同，應到平台確認範圍與期限。\n\n推送後找不到時，用 docker buildx imagetools inspect 完整名稱 直接查詢 registry，不要只看本機的 docker images。', quiz: ['docker tag 會做什麼？', ['複製一份完整映像檔', '為同一份映像檔新增一個名稱', '上傳到 registry', '壓縮 layer'], 1, '它只建立名稱，不增加儲存空間；上傳要另外執行 push。'] }
  },
  'sbom-sign': {
    why: '使用映像檔時，需要回答三個問題：裡面有什麼、從哪裡來、有沒有被改過。SBOM 是軟體元件清單，出現新漏洞時，可以快速查出哪些映像檔受影響。provenance 記錄由哪個流程、從哪個原始碼建置。簽章則讓使用者以公鑰或身分驗證內容確實由你發布。\n\n這些資料都必須與 digest 綁定，因為 tag 可以被移動：簽署 tag 沒有意義。cosign 支援兩種方式：自行保管金鑰，或在 CI 使用平台身分進行 keyless 簽署，不必保存長期私鑰。產生資料只是第一步，部署時必須真的驗證，並在失敗時拒絕。簽章只證明來源與完整性，不代表沒有漏洞，仍要搭配掃描。',
    code: c`cd "$(mktemp -d)"
docker run -d --name sign-reg -p 127.0.0.1:5000:5000 registry:3 > /dev/null
sleep 1
printf 'FROM alpine:3.21\nLABEL org.opencontainers.image.revision=a1b2c3d\nCMD ["echo", "app"]\n' > Dockerfile
docker build -q -t localhost:5000/app:1.0 . > /dev/null
docker push -q localhost:5000/app:1.0 > /dev/null
digest=$(docker buildx imagetools inspect localhost:5000/app:1.0 --format '{{.Manifest.Digest}}')
image="localhost:5000/app@$digest"

echo '--- 1. 產生 SBOM 並查詢元件'
syft -q "$image" -o spdx-json > sbom.json
node -e '
  const { packages } = JSON.parse(require("fs").readFileSync("sbom.json"));
  console.log("包含 busybox：", packages.some((p) => p.name === "busybox"));
  console.log("包含 log4j：", packages.some((p) => /log4j/.test(p.name)));'

echo '--- 2. 以 digest 簽署'
export COSIGN_PASSWORD=demo-only
cosign generate-key-pair > /dev/null 2>&1
ls cosign.*
cosign sign --yes --tlog-upload=false --key cosign.key "$image" > /dev/null 2>&1

echo '--- 3. 部署前驗證'
verify() { cosign verify --insecure-ignore-tlog=true --key "$1" "$2" > /dev/null 2>&1 && echo 通過 || echo 拒絕; }
echo "正確公鑰：$(verify cosign.pub "$image")"

COSIGN_PASSWORD=x cosign generate-key-pair --output-key-prefix other > /dev/null 2>&1
echo "其他公鑰：$(verify other.pub "$image")"

echo '--- 4. 有人用同一個 tag 推送其他內容'
printf 'FROM alpine:3.21\nCMD ["echo", "evil"]\n' | docker build -q -t localhost:5000/app:1.0 - > /dev/null
docker push -q localhost:5000/app:1.0 > /dev/null
echo "被替換的 tag：$(verify cosign.pub localhost:5000/app:1.0)"
echo "原本的 digest：$(verify cosign.pub "$image")"

docker rm -fv sign-reg > /dev/null
docker rmi -f localhost:5000/app:1.0 > /dev/null 2>&1

# 公開專案建議在 CI 使用 keyless：cosign sign --yes 映像檔@digest
# 建置時直接附上：docker buildx build --sbom=true --provenance=mode=max --push ...`,
    out: '--- 1. 產生 SBOM 並查詢元件\n包含 busybox： true\n包含 log4j： false\n--- 2. 以 digest 簽署\ncosign.key\ncosign.pub\n--- 3. 部署前驗證\n正確公鑰：通過\n其他公鑰：拒絕\n--- 4. 有人用同一個 tag 推送其他內容\n被替換的 tag：拒絕\n原本的 digest：通過',
    walk: ['先取得 digest，之後的簽署與驗證都針對它。', '範例停用公開透明紀錄，只適合離線練習；正式使用時不要加上這兩個選項。', '私鑰以密碼加密，仍應存放在秘密管理系統，不可提交到 Git。', '被替換的 tag 沒有對應的簽章，因此驗證失敗。'],
    traps: [['已經簽署，卻沒有任何地方驗證', '沒有保護效果。在部署流程或叢集的准入規則中驗證，失敗就停止。'], ['驗證 tag 之後，再以 tag 部署', '兩個步驟之間 tag 可能被移動。先解析成 digest，驗證與部署都使用同一個 digest。']],
    task: ['以 cosign.key 簽署 ghcr.io/owner/app 的 digest（以 $DIGEST 表示），再用 cosign.pub 驗證。', c`cosign sign --key cosign.key "ghcr.io/owner/app@$DIGEST"
cosign verify --key cosign.pub "ghcr.io/owner/app@$DIGEST"`, ['cosign sign --key cosign.key', 'cosign verify --key cosign.pub', '@$DIGEST'], '名稱後面接 @ 與 digest，不要使用 tag。'],
    quiz: ['簽章驗證通過，可以證明什麼？', ['沒有任何漏洞', '內容來自持有該金鑰的人，且沒有被修改', '程式執行較快', '適用所有平台'], 1, '來源與完整性不等於安全性，漏洞仍需要掃描與修補。'],
    test: { cases: ['簽署後應能以對應的公鑰驗證，並能從 SBOM 找到已知元件。', '同內容的另一個 tag，指向相同 digest 時也應通過。', '未簽署、公鑰錯誤或 tag 被替換時，都必須拒絕。'], code: t`docker run -d --name "$run-reg" -p 127.0.0.1::5000 registry:3 > /dev/null
host="localhost:$(docker port "$run-reg" 5000 | cut -d: -f2)"
wait_for curl -fs "http://$host/v2/"
image="$host/$run-app"
push() { printf 'FROM alpine:3.21\nCMD ["echo", "%s"]\n' "$1" | docker build -q -t "$image:$2" - > /dev/null; docker push -q "$image:$2" > /dev/null; docker rmi -f "$image:$2" > /dev/null; }
export COSIGN_PASSWORD=test
cosign generate-key-pair > /dev/null 2>&1
cosign generate-key-pair --output-key-prefix other > /dev/null 2>&1
verify() { cosign verify --insecure-ignore-tlog=true --key "$1.pub" "$2"; }

push one 1.0
check '尚未簽署' 1 "$(test "$(status verify cosign "$image:1.0")" = 0; echo $?)"
digest=$(docker buildx imagetools inspect "$image:1.0" --format '{{.Manifest.Digest}}')
cosign sign --yes --tlog-upload=false --key cosign.key "$image@$digest" > /dev/null 2>&1
check '驗證通過' 0 "$(status verify cosign "$image@$digest")"
check '公鑰錯誤' 1 "$(test "$(status verify other "$image@$digest")" = 0; echo $?)"

docker buildx imagetools create -t "$image:stable" "$image@$digest" > /dev/null 2>&1
check '相同 digest 的其他 tag' 0 "$(status verify cosign "$image:stable")"
push evil 1.0
check 'tag 被替換' 1 "$(test "$(status verify cosign "$image:1.0")" = 0; echo $?)"
check '元件清單' 0 "$(syft -q "$image@$digest" -o json | grep -c '"busybox"' > /dev/null; echo $?)"`, debug: '驗證失敗時，先用 cosign tree 映像檔@digest 查看是否真的附有簽章，再比對簽署與部署使用的 digest 是否相同。\n\nkeyless 驗證必須同時指定預期的身分與簽發者；只檢查「有簽章」，等於接受任何人的簽署。', quiz: ['為什麼要簽署 digest，而不是 tag？', ['digest 較容易記憶', 'tag 可以改指其他內容，digest 與內容綁定', 'tag 不支援英文', '簽署速度較快'], 1, '以 digest 為準，才能確定驗證與執行的是同一份內容。'] }
  },
  'image-lab': {
    why: '這個實戰把本階段的內容組成一個可交付的映像檔：使用明確版本的基底、允許清單式的 .dockerignore、先安裝後複製的順序、多階段建置、非 root 使用者、健康檢查，以及能追溯到原始碼的標籤。\n\n完成後要以自動檢查證明，而不是只看建置成功。檢查項目包括：使用者不是 root、映像檔中沒有測試與秘密檔、能正常處理停止訊號、相同輸入再次建置能得到相同的內容。要重現完全相同的 digest，需要固定基底 digest 與時間戳記（SOURCE_DATE_EPOCH），並避免在建置時下載未固定版本的內容。這些檢查應寫成腳本，由 CI 每次執行。',
    code: c`cd "$(mktemp -d)"
mkdir src test
cat > package.json <<'EOF'
{ "name": "course-app", "version": "1.0.0", "private": true, "scripts": { "test": "node --test" } }
EOF
cat > src/server.js <<'EOF'
const http = require('node:http');
exports.handler = (req, res) => { res.statusCode = req.url === '/health' ? 200 : 404; res.end(req.url === '/health' ? 'ok' : 'not found'); };
if (require.main === module) {
  const server = http.createServer(exports.handler).listen(3000);
  process.on('SIGTERM', () => server.close(() => process.exit(0)));
}
EOF
cat > test/server.test.js <<'EOF'
const test = require('node:test'); const assert = require('node:assert');
const { handler } = require('../src/server.js');
test('health', () => { const res = { end(body) { this.body = body; } }; handler({ url: '/health' }, res); assert.equal(res.body, 'ok'); });
EOF
echo 'KEY=abc' > .env
printf '*\n!src\n!test\n!package.json\n' > .dockerignore

cat > Dockerfile <<'EOF'
FROM node:22-alpine AS base
WORKDIR /app
COPY package.json ./

FROM base AS test
COPY src ./src
COPY test ./test
RUN npm test

FROM base AS runtime
ARG REVISION=unknown
LABEL org.opencontainers.image.revision=$REVISION
ENV NODE_ENV=production
COPY src ./src
USER node
EXPOSE 3000
HEALTHCHECK --interval=2s --start-period=10s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "src/server.js"]
EOF

docker build -q --target test . > /dev/null && echo '測試階段通過'
docker build -q --build-arg REVISION=a1b2c3d -t course-app:1.0 . > /dev/null

echo '--- 驗收'
docker run -d --name course-app -p 127.0.0.1:3000:3000 --read-only course-app:1.0 > /dev/null
for _ in $(seq 60); do [ "$(docker inspect -f '{{.State.Health.Status}}' course-app)" = healthy ] && break; sleep 0.25; done
echo "健康狀態：$(docker inspect -f '{{.State.Health.Status}}' course-app)"
echo "執行身分：$(docker exec course-app id -un)"
echo "檔案：$(docker exec course-app find . -type f | sort | xargs)"
echo "來源版本：$(docker image inspect -f '{{index .Config.Labels "org.opencontainers.image.revision"}}' course-app:1.0)"
curl -s -o /dev/null -w '未知路徑：%{http_code}\n' http://127.0.0.1:3000/x
docker stop course-app > /dev/null
echo "停止代碼：$(docker inspect -f '{{.State.ExitCode}}' course-app)"

docker rm course-app > /dev/null && docker rmi -f course-app:1.0 > /dev/null`,
    out: '測試階段通過\n--- 驗收\n健康狀態：healthy\n執行身分：node\n檔案：./package.json ./src/server.js\n來源版本：a1b2c3d\n未知路徑：404\n停止代碼：0',
    walk: ['test 與 runtime 都由 base 延伸，套件清單只處理一次。', '最後的映像檔沒有 test 目錄與 .env，因為執行階段只複製 src。', 'REVISION 由 CI 傳入 Git 提交雜湊，可從執行中的容器追溯原始碼。', '--read-only 仍能正常執行，表示程式不依賴寫入根檔案系統。'],
    traps: [['建置參數傳入 token 來下載私人套件', 'ARG 會留在建置紀錄與來源證明中。改用 --secret 掛載。'], ['HEALTHCHECK 使用 localhost，結果一直失敗', 'localhost 可能先解析成 IPv6。使用 127.0.0.1，或讓服務同時監聽 IPv6。']],
    task: ['以最新的基底重新建置 course-app:1.0，並傳入建置參數 REVISION=a1b2c3d，最後查看建置歷程。', c`docker build --pull --build-arg REVISION=a1b2c3d -t course-app:1.0 .
docker history course-app:1.0`, ['docker build --pull', '--build-arg REVISION=a1b2c3d', '-t course-app:1.0', 'docker history course-app:1.0'], '--pull 會向 registry 確認基底是否有更新。'],
    quiz: ['哪一項最能從執行中的容器追溯到原始碼？', ['容器名稱', '記錄 Git 提交雜湊的映像檔標籤', '容器啟動時間', '檔案大小'], 1, 'CI 在建置時寫入提交雜湊，發生問題就能立即找到對應版本。'],
    test: { cases: ['映像檔應能變成 healthy，並在收到停止訊號後正常結束。', '相同輸入與固定時間重新建置，應得到相同的 layer。', '含有 root 身分、秘密檔或 latest 基底時，驗收必須失敗。'], code: t`echo 'require("http").createServer((q, s) => s.end("ok")).listen(3000); process.on("SIGTERM", () => process.exit(0));' > app.js
echo 'KEY=1' > .env
cat > Dockerfile <<'EOF'
FROM node:22-alpine
WORKDIR /app
COPY app.js ./
USER node
HEALTHCHECK --interval=1s CMD wget -qO- http://127.0.0.1:3000 || exit 1
CMD ["node", "app.js"]
EOF
accept() { # Dockerfile 映像檔
  ! grep -Eq '^FROM [^ ]+:latest|^FROM [^:@]+$' "$1" || return 2
  [ "$(docker run --rm "$2" id -u)" != 0 ] || return 3
  ! docker run --rm "$2" sh -c 'ls -A /app' | grep -q '^\.env' || return 4
}
build() { docker build -q -f "$1" -t "$run:$2" . > /dev/null; }

build Dockerfile good
check '驗收通過' 0 "$(status accept Dockerfile "$run:good")"
docker run -d --name "$run-app" "$run:good" > /dev/null
healthy() { [ "$(docker inspect -f '{{.State.Health.Status}}' "$run-app")" = healthy ]; }
wait_for healthy
check '健康' 0 "$(status healthy)"
docker stop -t 5 "$run-app" > /dev/null
check '正常停止' 0 "$(docker inspect -f '{{.State.ExitCode}}' "$run-app")"

layers() { docker image inspect -f '{{json .RootFS.Layers}}' "$run:good"; }
first=$(layers) && build Dockerfile good
check '可重複建置' "$first" "$(layers)"

sed '/^USER/d' Dockerfile > Root && build Root root
check '以 root 執行' 3 "$(status accept Root "$run:root")"
sed 's/COPY app.js/COPY ./' Dockerfile > Secret && build Secret secret
check '含有秘密檔' 4 "$(status accept Secret "$run:secret")"
sed 's/:22-alpine/:latest/' Dockerfile > Latest
check '使用 latest' 2 "$(status accept Latest "$run:good")"`, debug: '驗收失敗時，先用 docker run --rm --entrypoint sh 映像檔 -c "id; ls -la /app" 查看實際內容，再回到 Dockerfile 找出對應步驟。\n\n兩次建置結果不同時，依序比較每個 layer，第一個不同的步驟通常含有時間、隨機值或未固定版本的下載。', quiz: ['為什麼驗收檢查要在 CI 執行，而不是只寫在文件？', ['文件無法儲存', '自動檢查每次都執行，能阻止不合格的映像檔發布', 'CI 可以取代測試', '可以不用版本號'], 1, '人工步驟容易遺漏；自動化後，任何修改都會套用相同標準。'] }
  }
};
