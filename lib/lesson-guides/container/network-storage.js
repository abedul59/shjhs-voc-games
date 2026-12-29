import { code as c } from '../code.js';
import { containerTest as t } from './container-test.js';

export default {
  'network-drivers': {
    why: '每個容器有自己的網路環境，由 network driver 決定如何對外連線。bridge 是單機預設：容器連到虛擬交換器，對外經過位址轉換，外部要進來必須開放埠。host 直接使用主機網路，沒有隔離，也不需要開放埠。none 完全沒有對外網路，適合處理不可信資料。overlay 則跨越多台主機，主要由 Swarm 使用；macvlan 讓容器在實體網路上擁有獨立位址，較少需要。\n\nbridge 又分兩種：預設的 bridge 不提供名稱解析，自行建立的 bridge 才能以容器名稱互連，因此一律建立自己的網路。網路也是隔離工具：把資料庫放在標示 internal 的網路，它就無法連到外部，只有同一網路的 API 能連線。一個容器可以同時加入多個網路，擔任兩側的橋梁。',
    code: c`docker network create front > /dev/null
docker network create --internal back > /dev/null
docker run -d --init --name db --network back alpine:3.21 sleep infinity > /dev/null
docker run -d --name api --network back nginx:1.29-alpine > /dev/null
docker network connect front api
docker run -d --init --name client --network front alpine:3.21 sleep infinity > /dev/null

reach() { docker exec "$1" wget -q -T 2 -O /dev/null "http://$2" 2>/dev/null && echo "$1 → $2：可以" || echo "$1 → $2：不行"; }
for _ in $(seq 20); do docker exec api wget -qO /dev/null http://127.0.0.1 2>/dev/null && break; sleep 0.25; done
echo '--- 同一網路才能互連'
reach client api
reach db api
docker exec client ping -c 1 -W 1 db > /dev/null 2>&1 && echo 'client → db：可以' || echo 'client → db：不行'

echo '--- internal 網路沒有對外路由'
docker exec db ip route | grep -c default || true
docker exec client ip route | grep -c default

echo '--- 預設 bridge 沒有名稱解析'
docker run -d --init --name old alpine:3.21 sleep infinity > /dev/null
docker run --rm alpine:3.21 ping -c 1 -W 1 old > /dev/null 2>&1 || echo '無法以名稱連線'

echo '--- none 只有 loopback'
docker run --rm --network none alpine:3.21 ls /sys/class/net | grep -vE 'tunl|sit|gre|ip_vti|ip6' | xargs
echo '--- host 與主機共用網路'
[ "$(docker run --rm --network host alpine:3.21 hostname)" = "$(docker info -f '{{.Name}}')" ] && echo '主機名稱相同'

docker rm -f db api client old > /dev/null
docker network rm front back > /dev/null`,
    out: '--- 同一網路才能互連\nclient → api：可以\ndb → api：可以\nclient → db：不行\n--- internal 網路沒有對外路由\n0\n1\n--- 預設 bridge 沒有名稱解析\n無法以名稱連線\n--- none 只有 loopback\nlo\n--- host 與主機共用網路\n主機名稱相同',
    walk: ['api 同時加入 front 與 back，因此兩側都能連到它。', 'client 不在 back 網路，連 db 的名稱都無法解析。', '沒有 default 路由，就無法連到其他網段。', '同一網路內的容器互連不需要 -p，它只用來讓主機以外的來源連線。'],
    traps: [['容器之間以 IP 位址連線，重建後失效', 'IP 會重新分配。使用自訂網路，並以容器或服務名稱連線。'], ['為了解決連線問題而使用 --network host', '這會失去隔離，並造成埠衝突。應檢查兩個容器是否在同一個自訂網路。']],
    task: ['建立名為 backend、不能連到外部的網路，並以它啟動名為 cache 的 redis:8-alpine。', c`docker network create --internal backend
docker run -d --name cache --network backend redis:8-alpine`, ['docker network create --internal backend', '--network backend', 'redis:8-alpine'], '--internal 會移除對外路由。'],
    quiz: ['為什麼要使用自行建立的 bridge，而不是預設的 bridge？', ['速度快十倍', '提供以名稱互連的 DNS，並可隔離不同專案', '可以不用映像檔', '會自動加密'], 1, '預設 bridge 只能用 IP 連線，且所有未指定網路的容器都在一起。'],
    test: { cases: ['同一自訂網路的容器應能以名稱連線。', '同時加入兩個網路的容器，兩側都應能連到。', '不同網路的容器必須無法連線；internal 網路不得有對外路由。'], code: t`docker network create "$run-front" > /dev/null
docker network create --internal "$run-back" > /dev/null
docker run -d --name "$run-api" --network "$run-back" nginx:1.29-alpine > /dev/null
docker network connect "$run-front" "$run-api"
docker run -d --name "$run-db" --network "$run-back" nginx:1.29-alpine > /dev/null
from() { docker run --rm --network "$run-$1" alpine:3.21 "§{@:2}"; }
get() { from "$1" wget -q -T 2 -O /dev/null "http://$run-$2"; }
wait_for get back db

check '同一網路' 0 "$(status get back db)"
check '前端連到 API' 0 "$(status get front api)"
check '後端連到 API' 0 "$(status get back api)"
check '前端不能連到資料庫' 1 "$(status get front db)"
check '一般網路有對外路由' 1 "$(from front ip route | grep -c default || true)"
check 'internal 沒有對外路由' 0 "$(from back ip route | grep -c default || true)"

docker network disconnect "$run-front" "$run-api"
check '離開網路後無法連線' 1 "$(status get front api)"`, debug: '先用 docker network inspect 網路名稱 確認兩個容器都在清單中，再從其中一個容器測試名稱解析與連線。\n\n與公司 VPN 或校內網段衝突時，建立網路時以 --subnet 指定沒有使用的範圍。', quiz: ['資料庫放在 internal 網路的好處是？', ['查詢更快', '即使資料庫容器被入侵，也不能直接連到外部', '不需要密碼', '自動備份'], 1, '沒有對外路由，減少資料外傳的途徑；仍應設定密碼與權限。'] }
  },
  'dns-connectivity': {
    why: '自訂網路中，Docker 在 127.0.0.11 提供內部 DNS，把容器名稱、服務名稱與別名轉換成目前的 IP。因此應用程式的設定應寫 db:5432，而不是 IP。使用別名可以讓多個容器共用同一個名稱，DNS 會回傳全部位址。\n\n連線失敗時要逐層檢查，不要一次改很多設定。第一層是名稱：能否解析？第二層是網路：是否在同一個網路？第三層是埠：服務是否真的在監聽？第四層是監聽位址：若只監聽 127.0.0.1，其他容器無法連線，必須監聽 0.0.0.0。錯誤訊息能直接指出位置：bad address 或 ENOTFOUND 是名稱問題；Connection refused 是沒有程式監聽；逾時則多半是防火牆或路由。',
    code: c`docker network create dns-demo > /dev/null
serve() { docker run -d --init --name "$1" --network dns-demo "§{@:3}" alpine:3.21 sh -c "while true; do echo ok | nc -l -s $2 -p 8000; done" > /dev/null; }
serve good 0.0.0.0
serve local-only 127.0.0.1
docker run -d --init --name box --network dns-demo alpine:3.21 sleep infinity > /dev/null
sleep 0.5

echo '--- 容器使用的 DNS'
docker exec box awk '/^nameserver/ { print $2 }' /etc/resolv.conf

diagnose() { # 主機 埠
  if ! docker exec box getent hosts "$1" > /dev/null; then echo "$1:$2 → 名稱無法解析"; return; fi
  docker exec box nc -z -w 2 "$1" "$2" && echo "$1:$2 → 正常" || echo "$1:$2 → 名稱正確，但沒有程式監聽"
}
echo '--- 逐層診斷'
diagnose good 8000
diagnose good 9999
diagnose typo 8000
diagnose local-only 8000

echo '--- 找出只監聽 127.0.0.1 的程式'
docker exec local-only netstat -ltn 2>/dev/null | awk '/:8000/ { print $4 }'

echo '--- 別名：多個容器共用一個名稱'
docker run -d --init --name w1 --network dns-demo --network-alias worker alpine:3.21 sleep infinity > /dev/null
docker run -d --init --name w2 --network dns-demo --network-alias worker alpine:3.21 sleep infinity > /dev/null
docker exec box nslookup worker 2>/dev/null | awk '/^Address/ && !/127.0.0.11/' | wc -l | tr -d ' '

echo '--- 從容器連到主機上的服務'
docker run --rm --add-host host.docker.internal:host-gateway alpine:3.21 getent hosts host.docker.internal | awk '{ print $2 }'

docker rm -f good local-only box w1 w2 > /dev/null && docker network rm dns-demo > /dev/null`,
    out: '--- 容器使用的 DNS\n127.0.0.11\n--- 逐層診斷\ngood:8000 → 正常\ngood:9999 → 名稱正確，但沒有程式監聽\ntypo:8000 → 名稱無法解析\nlocal-only:8000 → 名稱正確，但沒有程式監聽\n--- 找出只監聽 127.0.0.1 的程式\n127.0.0.1:8000\n--- 別名：多個容器共用一個名稱\n2\n--- 從容器連到主機上的服務\nhost.docker.internal',
    walk: ['getent 只檢查名稱解析，nc -z 只檢查能否建立連線，兩者分開才能定位問題。', 'local-only 在自己的容器內可連線，從其他容器則失敗。', 'worker 解析出兩個位址；是否輪流使用由用戶端決定。', 'Docker Desktop 已內建 host.docker.internal，Linux 需要加上 --add-host。'],
    traps: [['容器內以 localhost 連線其他服務', 'localhost 是容器自己。使用服務名稱；連主機則使用 host.docker.internal。'], ['開發伺服器在容器中啟動，主機卻連不到', '許多工具預設只監聽 127.0.0.1。加上 --host 0.0.0.0，例如 vite --host 0.0.0.0。']],
    task: ['在容器 api 中，先以 getent 確認 db 的名稱解析，再以 nc 測試 db 的 5432 埠，最多等待 2 秒。', c`docker exec api getent hosts db
docker exec api nc -z -w 2 db 5432`, ['docker exec api getent hosts db', 'nc -z -w 2 db 5432'], '-z 只測試連線，不傳送資料。'],
    quiz: ['出現 Connection refused，最可能的原因是？', ['名稱無法解析', '找到主機，但該埠沒有程式監聽', '密碼錯誤', '映像檔太大'], 1, '對方主動拒絕，表示網路已到達；檢查服務是否啟動、埠與監聽位址。'],
    test: { cases: ['名稱與埠都正確時，診斷應為正常。', '別名應解析出所有使用它的容器。', '名稱錯誤、埠錯誤與只監聽本機，必須分別得到正確的診斷。'], code: t`docker network create "$run" > /dev/null
serve() { docker run -d --init --name "$run-$1" --network "$run" --network-alias "$1" alpine:3.21 sh -c "while true; do echo | nc -l -s $2 -p 80; done" > /dev/null; }
serve open 0.0.0.0; serve closed 127.0.0.1
docker run -d --init --name "$run-box" --network "$run" alpine:3.21 sleep 300 > /dev/null
box() { docker exec "$run-box" "$@"; }
diagnose() {
  box getent hosts "$1" > /dev/null || { echo dns; return; }
  box nc -z -w 2 "$1" "$2" || { echo port; return; }
  echo ok
}
ready() { [ "$(diagnose open 80)" = ok ]; }
wait_for ready

check '正常' 'ok' "$(diagnose open 80)"
check '名稱錯誤' 'dns' "$(diagnose missing 80)"
check '埠錯誤' 'port' "$(diagnose open 81)"
check '只監聽本機' 'port' "$(diagnose closed 80)"
check '容器自己可連線' 0 "$(status docker exec "$run-closed" nc -z -w 2 127.0.0.1 80)"

for i in 1 2 3; do docker run -d --init --name "$run-w$i" --network "$run" --network-alias worker alpine:3.21 sleep 300 > /dev/null; done
check '別名' 3 "$(box nslookup worker 2>/dev/null | awk '/^Address/ && !/127.0.0.11/' | wc -l | tr -d ' ')"`, debug: '精簡的映像檔沒有測試工具時，不必安裝進去：以 docker run --rm -it --network container:目標容器 alpine 進入相同的網路環境，再執行 netstat 與 nc。\n\n容器重建後仍連到舊位址，可能是應用程式永久快取了 DNS 結果，要調整連線池或快取時間。', quiz: ['服務在容器內測試正常，其他容器卻連不到，應先檢查？', ['磁碟空間', '它是否只監聽 127.0.0.1', '映像檔 tag', '時區'], 1, '監聽 127.0.0.1 只接受同一容器內的連線，要改為 0.0.0.0。'] }
  },
  'volumes-binds': {
    why: '容器的可寫層會隨容器刪除，需要保留的資料要放在容器之外。named volume 由 Docker 管理，不必知道實際路徑，效能穩定，適合資料庫。bind mount 直接對應主機的目錄，適合開發時掛載原始碼或提供設定檔，但會依賴主機路徑與權限。tmpfs 存在記憶體，適合不應寫入磁碟的暫存資料。\n\n兩者有一個重要差異：掛載到容器中已有內容的目錄時，空的 named volume 會先複製映像檔中的內容，bind mount 則直接遮住原有內容。這就是掛載整個專案後 node_modules 消失的原因。--mount 語法較長但清楚，來源不存在時會報錯；-v 則會自動建立目錄，可能掩蓋打錯的路徑。只需要讀取時，一律加上唯讀。',
    code: c`cd "$(mktemp -d)"
mkdir host && echo 'from host' > host/index.html
page=/usr/share/nginx/html

echo '--- 空的 volume 會取得映像檔內容；bind mount 會遮住'
docker run --rm --mount type=volume,src=vol-demo,dst=$page nginx:1.29-alpine ls $page | xargs
docker run --rm --mount type=bind,src="$PWD/host",dst=$page nginx:1.29-alpine ls $page | xargs

echo '--- volume 的資料可跨容器保留'
docker run --rm -v vol-demo:/data alpine:3.21 sh -c 'echo saved > /data/note'
docker run --rm -v vol-demo:/data alpine:3.21 cat /data/note

echo '--- 唯讀掛載'
docker run --rm --mount type=bind,src="$PWD/host",dst=/data,readonly alpine:3.21 \
  sh -c 'cat /data/index.html; touch /data/x 2>/dev/null || echo 無法寫入'

echo '--- 路徑打錯：--mount 會報錯，-v 會默默建立空目錄'
docker run --rm --mount type=bind,src="$PWD/hots",dst=/data alpine:3.21 true 2>&1 | grep -o 'bind source path does not exist'
docker run --rm -v "$PWD/hots:/data" alpine:3.21 ls -A /data | wc -l | tr -d ' '
test -d hots && echo '主機多了 hots 目錄'

echo '--- tmpfs：容器停止後消失，也不寫入磁碟'
docker run --rm --mount type=tmpfs,dst=/cache,tmpfs-size=16m alpine:3.21 df -h /cache | awk 'NR == 2 { print $1, $2 }'

echo '--- 確認沒有使用中的容器後再刪除'
docker ps -aq --filter volume=vol-demo | wc -l | tr -d ' '
docker volume rm vol-demo`,
    out: '--- 空的 volume 會取得映像檔內容；bind mount 會遮住\n50x.html index.html\nindex.html\n--- volume 的資料可跨容器保留\nsaved\n--- 唯讀掛載\nfrom host\n無法寫入\n--- 路徑打錯：--mount 會報錯，-v 會默默建立空目錄\nbind source path does not exist\n0\n主機多了 hots 目錄\n--- tmpfs：容器停止後消失，也不寫入磁碟\ntmpfs 16.0M\n--- 確認沒有使用中的容器後再刪除\n0\nvol-demo',
    walk: ['第一次使用時，vol-demo 自動建立並複製了 nginx 的兩個預設檔案。', 'bind mount 只顯示主機目錄的內容；映像檔的檔案仍在，只是被遮住。', '唯讀限制在掛載層，即使容器內是 root 也不能寫入。', 'docker ps --filter volume= 能找出仍在使用某個 volume 的容器。'],
    traps: [['開發時掛載整個專案，出現找不到套件', '主機沒有 node_modules，遮住了映像檔中的內容。再為 /app/node_modules 加上一個 volume，或使用 Compose watch。'], ['執行 docker volume prune 清理空間，資料消失', '沒有被容器使用的 volume 可能會被刪除，即使資料很重要。清理前先列出並備份。']],
    task: ['以 --mount 執行 alpine:3.21，把目前目錄的 config 唯讀掛載到 /config，並列出內容，結束後刪除容器。', c`docker run --rm --mount type=bind,src="$PWD/config",dst=/config,readonly alpine:3.21 ls /config`, ['docker run --rm', '--mount type=bind,src="$PWD/config",dst=/config,readonly', 'alpine:3.21 ls /config'], '各設定以逗號分隔，中間不加空格。'],
    quiz: ['把主機的空目錄 bind mount 到容器中已有檔案的目錄，會看到？', ['兩邊的檔案合併', '空目錄，原有檔案被遮住', '主機目錄自動複製檔案', '啟動失敗'], 1, '只有空的 named volume 會複製映像檔內容；bind mount 一律以主機為準。'],
    test: { cases: ['volume 的資料在容器刪除後仍應存在。', '空的 volume 應取得映像檔內容，bind mount 則不會。', '唯讀掛載必須拒絕寫入；來源不存在時 --mount 必須失敗。'], code: t`mkdir src && echo host > src/file
box() { docker run --rm "$@"; }
box -v "$run-v:/d" alpine:3.21 sh -c 'echo keep > /d/file'
check 'volume 保留資料' 'keep' "$(box -v "$run-v:/d" alpine:3.21 cat /d/file)"

html=/usr/share/nginx/html
check '空 volume 取得內容' 0 "$(status box -v "$run-h:$html" nginx:1.29-alpine test -f $html/index.html)"
check 'bind mount 遮住內容' 1 "$(status box -v "$PWD/src:$html" nginx:1.29-alpine test -f $html/index.html)"

mount="type=bind,src=$PWD/src,dst=/d"
check '唯讀拒絕寫入' 1 "$(status box --mount "$mount,readonly" alpine:3.21 touch /d/new)"
check '主機沒有新檔案' 1 "$(status test -e src/new)"
check '可寫掛載' 0 "$(status box --mount "$mount" alpine:3.21 touch /d/new)"
check '主機看得到新檔案' 0 "$(status test -e src/new)"
check '來源不存在' 125 "$(status box --mount "type=bind,src=$PWD/none,dst=/d" alpine:3.21 true)"

docker run -d --init --name "$run-user" -v "$run-v:/d" alpine:3.21 sleep 300 > /dev/null
check '使用中的 volume 不能刪除' 1 "$(status docker volume rm "$run-v")"
docker rm -f "$run-user" > /dev/null; docker volume rm -f "$run-v" "$run-h" > /dev/null`, debug: '看不到預期的檔案時，用 docker inspect -f \'{{json .Mounts}}\' 容器 確認實際掛載的類型、來源與目的地。\n\nDocker Desktop 的 bind mount 需要經過虛擬機器，大量小檔案會很慢；資料庫與套件目錄應改用 volume。', quiz: ['正式環境的 PostgreSQL 資料，單機部署時通常使用？', ['容器可寫層', 'named volume', 'tmpfs', '映像檔 layer'], 1, 'volume 獨立於容器生命週期；但它不是備份，仍要另外匯出並保存到其他位置。'] }
  },
  'permissions-selinux': {
    why: '容器與主機共用相同的 UID 數字，檔案系統只認數字，不認名稱。容器中以 UID 1000 寫入 bind mount 的檔案，在主機上就屬於 UID 1000；以 root 執行則產生 root 擁有的檔案，主機使用者便無法修改。解決方式是讓容器使用與目錄擁有者相同的 UID，或調整特定目錄的擁有者，而不是 chmod 777。\n\nrootless Podman 多了一層對應：容器中的 root 對應主機的一般使用者，其他 UID 則對應到一段保留範圍。--userns=keep-id 讓容器內外使用相同的 UID，適合開發。在 Fedora、RHEL 等啟用 SELinux 的系統，即使權限正確仍可能被拒絕，因為檔案缺少容器可用的標籤；掛載時加上 :Z（單一容器專用）或 :z（多個容器共用）會重新標記。不要對家目錄或 /etc 使用這兩個選項。',
    code: c`cd "$(mktemp -d)"
mkdir data
image=docker.io/library/alpine:3.21
me=$(id -u)

owner() { [ "$(stat -c %u "$1")" = "$me" ] && echo '主機的我' || echo '其他 UID，主機無法直接修改'; }

echo '--- rootless：容器的 root 對應到主機的我'
podman run --rm -v "$PWD/data:/data" $image sh -c 'id -u; touch /data/by-root'
owner data/by-root

echo '--- 容器的一般使用者，預設沒有權限'
podman run --rm --user 1000 -v "$PWD/data:/data" $image touch /data/x 2>&1 | grep -o 'Permission denied'

echo '--- keep-id：容器內外使用相同 UID'
podman run --rm --userns=keep-id -v "$PWD/data:/data" $image sh -c '[ "$(id -u)" != 0 ] && echo 不是 root; touch /data/by-me'
owner data/by-me

echo '--- 只調整需要寫入的目錄'
mkdir uploads
podman unshare chown 1000 uploads
owner uploads
podman run --rm --user 1000 -v "$PWD/uploads:/data" $image sh -c 'touch /data/ok && echo 可以寫入'
podman unshare rm -rf uploads

echo '--- UID 對應表：容器 0 → 主機使用者'
podman unshare awk 'NR == 1 { print ($2 == '"$me"' ? "0 對應到目前使用者" : "其他對應") }' /proc/self/uid_map

# 啟用 SELinux 的系統
# podman run --rm -v "$PWD/data:/data:Z" $image ls /data
# ls -Z data                 # 應包含 container_file_t`,
    out: '--- rootless：容器的 root 對應到主機的我\n0\n主機的我\n--- 容器的一般使用者，預設沒有權限\nPermission denied\n--- keep-id：容器內外使用相同 UID\n不是 root\n主機的我\n--- 只調整需要寫入的目錄\n其他 UID，主機無法直接修改\n可以寫入\n--- UID 對應表：容器 0 → 主機使用者\n0 對應到目前使用者',
    walk: ['看似以 root 執行，實際在主機上只有一般使用者的權限。', 'keep-id 讓容器中建立的檔案直接屬於目前使用者。', 'podman unshare 進入相同的 UID 對應環境，才能正確 chown。', '在使用 root 的 Docker 中，容器的 root 就是主機的 root，因此產生的檔案屬於 root。'],
    traps: [['出現 Permission denied 就執行 chmod -R 777', '任何使用者都能修改檔案。先比對 UID，再只調整需要寫入的目錄。'], ['在 Fedora 掛載目錄，權限正確仍被拒絕', '以 ls -Z 檢查標籤，對專用目錄加上 :Z；不要關閉 SELinux。']],
    task: ['以 rootless Podman 執行 alpine，讓容器內外使用相同 UID，把目前目錄的 data 掛載到 /data 並重新標記為專用，建立 /data/ok。', c`podman run --rm --userns=keep-id -v "$PWD/data:/data:Z" docker.io/library/alpine:3.21 touch /data/ok`, ['--userns=keep-id', '-v "$PWD/data:/data:Z"', 'touch /data/ok'], ':Z 適合只供一個容器使用的目錄。'],
    quiz: ['bind mount 的檔案權限，核心依據什麼判斷？', ['使用者名稱', 'UID／GID 數字', '容器名稱', '映像檔大小'], 1, '容器與主機的名稱可能不同，但檔案系統只記錄數字。'],
    test: { cases: ['使用 keep-id 時，建立的檔案應屬於目前使用者。', '目錄擁有者與容器 UID 相同時，應能寫入。', 'UID 不符或唯讀掛載時，寫入必須失敗。'], code: t`trap - EXIT
image=docker.io/library/alpine:3.21
mkdir data uploads
box() { podman run --rm "$@"; }
check '容器 root 可寫入' 0 "$(status box -v "$PWD/data:/d" $image touch /d/a)"
box --userns=keep-id -v "$PWD/data:/d" $image touch /d/b 2>/dev/null
check 'keep-id 的擁有者' "$(id -u)" "$(stat -c %u data/b)"
check 'UID 不符' 1 "$(status box --user 1000 -v "$PWD/data:/d" $image touch /d/c)"

podman unshare chown 1000 uploads
check '調整擁有者後' 0 "$(status box --user 1000 -v "$PWD/uploads:/d" $image touch /d/ok)"
check '其他 UID 仍不可寫入' 1 "$(status box --user 2000 -v "$PWD/uploads:/d" $image touch /d/no)"
check '唯讀掛載' 1 "$(status box -v "$PWD/data:/d:ro" $image touch /d/x)"
podman unshare rm -rf uploads`, debug: '依序確認三件事：容器內的 id、主機上 ls -ln 顯示的數字，以及啟用 SELinux 時 ls -Z 的標籤。\n\nSELinux 拒絕會記錄在稽核紀錄，可用 ausearch -m avc -ts recent 查看；若沒有紀錄，就是一般權限問題。', quiz: ['SELinux 系統上，:z 與 :Z 的差別是？', ['沒有差別', ':z 供多個容器共用，:Z 只供單一容器', ':z 是唯讀', ':Z 會加密檔案'], 1, '兩者都會修改主機檔案的標籤，因此只能用在專用目錄。'] }
  },
  'backup-restore': {
    why: 'volume 能讓資料獨立於容器，但它不是備份：誤刪、程式錯誤與磁碟故障都會同時影響它。備份方式取決於資料類型。資料庫要使用它自己的工具（例如 pg_dump）取得一致的內容；直接複製執行中資料庫的檔案，很可能得到無法使用的備份。一般檔案則可用暫時容器把 volume 打包。\n\n備份只有在成功還原過才算存在。因此流程應包含：匯出、檢查結束代碼與檔案大小、存放到另一台機器或雲端、保留多個時間點，並定期還原到全新的環境驗證內容。要先決定兩個數字：可以接受遺失多久的資料（決定備份頻率），以及可以接受多久恢復（決定流程）。備份含有正式資料，必須加密並限制存取，也不能提交到 Git。',
    code: c`cd "$(mktemp -d)"
umask 077   # 備份檔只有自己可以讀取
start_pg() {
  docker run -d --name "$1" -e POSTGRES_PASSWORD=dev-only postgres:17-alpine > /dev/null
  for _ in $(seq 60); do docker exec "$1" pg_isready -q -h 127.0.0.1 -U postgres && break; sleep 0.5; done
}
sql() { docker exec "$1" psql -U postgres -tAc "$2"; }

start_pg pg-main
sql pg-main "create table notes (id int primary key, body text); insert into notes select i, 'note ' || i from generate_series(1, 100) i" > /dev/null

echo '--- 1. 資料庫備份：先寫入暫存檔，成功才改名'
docker exec pg-main pg_dump -U postgres -Fc postgres > backup.tmp && mv backup.tmp backup.dump
test -s backup.dump && echo '備份完成'

echo '--- 2. 還原到全新的資料庫並比對'
start_pg pg-restore
docker exec -i pg-restore pg_restore -U postgres -d postgres --exit-on-error < backup.dump
fingerprint() { sql "$1" "select count(*) || ' 筆 ' || md5(string_agg(body, ',' order by id)) from notes"; }
[ "$(fingerprint pg-main)" = "$(fingerprint pg-restore)" ] && echo "內容相同：$(sql pg-restore 'select count(*) from notes') 筆"

echo '--- 3. 損壞的備份必須被發現'
head -c 500 backup.dump > broken.dump
docker exec -i pg-restore pg_restore -U postgres -d postgres --exit-on-error < broken.dump 2> /dev/null || echo '還原失敗，備份不可用'
docker rm -fv pg-main pg-restore > /dev/null

echo '--- 4. 一般檔案的 volume'
docker run --rm -v files-old:/data alpine:3.21 sh -c 'echo photo > /data/a.jpg; chown 1000 /data/a.jpg'
docker run --rm -v files-old:/data:ro alpine:3.21 tar czf - -C /data . > files.tgz
docker run --rm -i -v files-new:/data alpine:3.21 tar xzf - -C /data < files.tgz
docker run --rm -v files-new:/data alpine:3.21 stat -c '%n 擁有者 %u' /data/a.jpg
docker volume rm files-old files-new > /dev/null`,
    out: '--- 1. 資料庫備份：先寫入暫存檔，成功才改名\n備份完成\n--- 2. 還原到全新的資料庫並比對\n內容相同：100 筆\n--- 3. 損壞的備份必須被發現\n還原失敗，備份不可用\n--- 4. 一般檔案的 volume\n/data/a.jpg 擁有者 1000',
    walk: ['pg_dump 取得一致的快照，資料庫可以繼續運作。', '-Fc 是壓縮的自訂格式，可由 pg_restore 選擇性還原。', '比對筆數與內容雜湊，比只看「沒有錯誤」更可靠。', '以 root 執行的 tar 會保留檔案的 UID，還原後應用程式仍能讀取。'],
    traps: [['每天都有備份檔，需要時才發現是 0 位元組', '匯出失敗仍建立了檔案。先寫暫存檔並檢查結束代碼，再定期實際還原。'], ['直接打包執行中的資料庫 volume', '檔案可能處於不一致的狀態。使用 pg_dump，或先停止資料庫再複製。']],
    task: ['從容器 pg 以自訂格式匯出 app 資料庫到 app.dump，再把它還原到容器 pg-test 的 app 資料庫，發生錯誤時立即停止。', c`docker exec pg pg_dump -U postgres -Fc app > app.dump
docker exec -i pg-test pg_restore -U postgres -d app --exit-on-error < app.dump`, ['docker exec pg pg_dump -U postgres -Fc app > app.dump', 'docker exec -i pg-test pg_restore', '--exit-on-error < app.dump'], '從標準輸入讀取檔案時，exec 需要 -i。'],
    quiz: ['如何確認備份真的可用？', ['查看檔名', '實際還原到新的環境並比對資料', '確認檔案存在', '查看備份工具的版本'], 1, '只有完成還原並驗證內容，才能證明備份可以救回資料。'],
    test: { cases: ['還原後的資料應與原始資料完全相同。', '備份之後的變更，不應出現在還原結果。', '損壞的備份或匯出失敗時，必須回報錯誤，且不得覆蓋上一份好的備份。'], code: t`start() { docker run -d --name "$run-$1" -e POSTGRES_PASSWORD=x postgres:17-alpine > /dev/null; }
sql() { docker exec "$run-$1" psql -U postgres -qtAc "$2"; }
start a; start b
for db in a b; do wait_for docker exec "$run-$db" pg_isready -h 127.0.0.1 -U postgres; done
sql a "create table t (id int primary key, v text); insert into t values (1, '中文'), (2, null)"

backup() { # 資料庫名稱
  if docker exec "$run-a" pg_dump -U postgres -Fc "$1" > new.tmp; then mv new.tmp backup.dump; else rm -f new.tmp; return 1; fi
}
restore() { docker exec -i "$run-b" pg_restore -U postgres -d postgres --exit-on-error < "$1"; }
rows() { sql "$1" "select string_agg(id || ':' || coalesce(v, 'null'), ',' order by id) from t"; }

result=$(status backup postgres)
check '備份成功' 0 "$result"
before=$(rows a)
sql a 'insert into t values (3, null)'
result=$(status restore backup.dump)
check '還原成功' 0 "$result"
check '內容為備份當時' "$before" "$(rows b)"

sum=$(cksum < backup.dump)
result=$(status backup missing)
check '匯出失敗' 1 "$result"
check '保留上一份備份' "$sum" "$(cksum < backup.dump)"
head -c 300 backup.dump > broken.dump
check '損壞的備份' 1 "$(status restore broken.dump)"`, debug: '還原時出現 already exists，表示目標不是空的；應使用全新的資料庫，避免新舊資料混在一起。\n\n出現 role does not exist 時，備份只包含單一資料庫，角色要另外以 pg_dumpall --globals-only 匯出。', quiz: ['為什麼備份要存放在另一台機器？', ['檔案會變小', '主機故障或被入侵時，volume 與同機備份會一起消失', '還原較快', '資料庫規定'], 1, '備份的目的是應付整台機器失效的情況，因此不能與原始資料放在一起。'] }
  },
  'nginx-proxy': {
    why: '反向代理站在所有服務前面，統一接收請求再轉送到後端。這樣只有代理需要對外開放，並能集中處理 HTTPS、靜態檔案、逾時與上傳大小限制。應用程式看到的連線都來自代理，因此代理要傳遞原始資訊：Host、用戶端位址與通訊協定；應用程式也只能信任來自代理的這些標頭，否則使用者可以偽造。\n\nNginx 有兩個容易混淆的行為。第一，proxy_pass 網址結尾有沒有斜線，決定是否移除比對到的前綴。第二，它在啟動時解析一次後端名稱，之後容器重建換了 IP，就會持續連到舊位址而出現 502；使用 Docker 的 resolver 搭配變數可以重新解析。修改設定後，先用 nginx -t 檢查，再 reload，正在處理的請求不會中斷。',
    code: c`cd "$(mktemp -d)"
cat > api.js <<'EOF'
require('node:http').createServer((req, res) => {
  const h = req.headers;
  res.end(req.url + ' host=' + h.host + ' proto=' + h['x-forwarded-proto'] + ' 有用戶端位址=' + Boolean(h['x-real-ip']) + '\n');
}).listen(3000);
EOF
cat > default.conf <<'EOF'
server {
  listen 80;
  resolver 127.0.0.11 valid=5s;
  client_max_body_size 1m;

  location = /health { access_log off; return 200 "ok\n"; }

  location /api/ {
    set $api http://api:3000;
    rewrite ^/api/(.*)$ /$1 break;
    proxy_pass $api;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_connect_timeout 2s;
  }

  location / { root /usr/share/nginx/html; try_files $uri $uri/ /index.html; }
}
EOF

docker network create proxy-demo > /dev/null
api() { docker run -d --init --name api --network proxy-demo -v "$PWD/api.js:/api.js:ro" node:22-alpine node /api.js > /dev/null; }
api
docker run -d --name proxy --network proxy-demo -p 127.0.0.1:8080:80 -v "$PWD:/etc/nginx/conf.d:ro" nginx:1.29-alpine > /dev/null
get() { curl -s --retry 10 --retry-all-errors --retry-delay 1 "$@"; }

echo '--- 路徑轉換與標頭'
get --fail http://127.0.0.1:8080/api/users?page=2
echo '--- 用戶端偽造的標頭會被覆蓋'
get -H 'X-Forwarded-Proto: https' http://127.0.0.1:8080/api/
echo '--- 前端路由'
get -o /dev/null -w '/any/page：%{http_code}\n' http://127.0.0.1:8080/any/page
echo '--- 超過大小限制'
head -c 2000000 /dev/zero > big.bin
curl -s -o /dev/null -w '%{http_code}\n' --data-binary @big.bin http://127.0.0.1:8080/api/upload

echo '--- 後端停止'
docker rm -f api > /dev/null; sleep 6
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/api/
echo '--- 後端重建後自動恢復'
api
for _ in $(seq 20); do curl -fs http://127.0.0.1:8080/api/ > /dev/null && break; sleep 0.5; done
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8080/api/

echo '--- 先檢查設定，再重新載入'
docker exec proxy nginx -t 2>&1 | grep -o 'test is successful'
docker exec proxy nginx -s reload 2> /dev/null && echo '已重新載入'
docker rm -f api proxy > /dev/null && docker network rm proxy-demo > /dev/null`,
    out: '--- 路徑轉換與標頭\n/users?page=2 host=127.0.0.1 proto=http 有用戶端位址=true\n--- 用戶端偽造的標頭會被覆蓋\n/ host=127.0.0.1 proto=http 有用戶端位址=true\n--- 前端路由\n/any/page：200\n--- 超過大小限制\n413\n--- 後端停止\n502\n--- 後端重建後自動恢復\n200\n--- 先檢查設定，再重新載入\ntest is successful\n已重新載入',
    walk: ['後端收到 /users?page=2，/api 前綴已移除。', 'proto 仍是 http，因為代理以 $scheme 覆蓋使用者傳入的值。', '413 表示請求內容太大，由代理直接拒絕，不會送到後端。', '後端停止時回傳 502，重建後不需要重新啟動 Nginx。'],
    traps: [['後端容器重建後，Nginx 一直回傳 502', '它仍使用啟動時解析的 IP。使用 resolver 與變數，或在部署後 reload。'], ['後端產生的網址是 http:// 而非 https://', '沒有傳遞或信任 X-Forwarded-Proto。在代理設定標頭，並在應用程式設定信任的代理。']],
    task: ['撰寫 Nginx 的 location：把 /api/ 轉送到 http://api:3000/（移除前綴），並傳遞 Host 與通訊協定。', c`location /api/ {
  proxy_pass http://api:3000/;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-Proto $scheme;
}`, ['location /api/ {', 'proxy_pass http://api:3000/;', 'proxy_set_header Host $host;', 'proxy_set_header X-Forwarded-Proto $scheme;'], '網址結尾的斜線會取代比對到的前綴。'],
    starter: 'location /api/ {\n  # TODO：轉送到後端，並設定標頭\n}\n',
    quiz: ['代理回傳 502 Bad Gateway，代表？', ['使用者輸入錯誤', '代理無法從後端取得有效回應', '檔案太大', '沒有登入'], 1, '應檢查後端是否執行、名稱與埠是否正確，並查看代理的錯誤紀錄。'],
    test: { cases: ['請求應轉送到後端，並移除前綴。', '用戶端傳入的轉送標頭，應被代理覆蓋。', '後端不存在時應回傳 502；內容過大時應回傳 413。'], code: t`cat > default.conf <<'EOF'
server {
  listen 80;
  client_max_body_size 1k;
  resolver 127.0.0.11 valid=1s;
  location /api/ {
    set $target http://api:3000;
    rewrite ^/api/(.*)$ /$1 break;
    proxy_pass $target;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
EOF
echo 'require("http").createServer((q, s) => s.end(q.url + " " + q.headers["x-forwarded-proto"])).listen(3000)' > api.js
docker network create "$run" > /dev/null
docker run -d --init --name "$run-api" --network "$run" --network-alias api -v "$PWD/api.js:/api.js:ro" node:22-alpine node /api.js > /dev/null
docker run -d --name "$run-proxy" --network "$run" -p 127.0.0.1::80 -v "$PWD/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.29-alpine > /dev/null
url="http://$(docker port "$run-proxy" 80)"
wait_for curl -fs "$url/api/"
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

check '移除前綴' '/users?a=1 http' "$(curl -s "$url/api/users?a=1")"
check '覆蓋偽造標頭' '/ http' "$(curl -s -H 'X-Forwarded-Proto: https' "$url/api/")"
check '內容過大' 413 "$(code -d "$(printf '%02000d' 0)" "$url/api/")"
check '設定檔正確' 0 "$(status docker exec "$run-proxy" nginx -t)"
docker rm -f "$run-api" > /dev/null; sleep 2
check '後端不存在' 502 "$(code "$url/api/")"`, debug: '先查看 docker logs 代理容器 的錯誤：host not found 是名稱問題，connection refused 是後端沒有監聽，upstream timed out 則是處理過慢。\n\n再從代理容器內直接呼叫後端，例如 docker exec proxy wget -qO- http://api:3000/，區分是代理設定或後端的問題。', quiz: ['應用程式可以無條件信任 X-Forwarded-For 標頭嗎？', ['可以，它由瀏覽器保證', '不行，使用者可以偽造，只能信任由自己的代理設定的值', '可以，它有加密', '只在 HTTPS 時可以'], 1, '後端不應直接對外開放，代理則要覆蓋這些標頭，避免偽造來源位址。'] }
  },
  traefik: {
    why: 'Traefik 也是反向代理，特點是自動發現服務：它監看 Docker 的事件，讀取容器標籤產生路由。新增服務時只要加上標籤，不必修改代理設定或重新載入，適合服務經常變動的環境；它也能自動申請與更新憑證。\n\n運作分為四個部分：entrypoint 是監聽的埠，router 依主機名稱或路徑決定交給誰，middleware 在中間處理（驗證、限速、移除前綴），service 則是後端。必須設定 exposedByDefault=false，讓容器只有明確加上 traefik.enable=true 才會對外開放。它需要讀取 docker.sock，而這等同主機的管理權限；即使唯讀掛載也不能限制 API 操作，正式環境應透過只允許讀取的 socket 代理，或改用檔案設定。',
    code: c`cd "$(mktemp -d)"
cat > compose.yaml <<'EOF'
name: traefik-demo
services:
  proxy:
    image: traefik:v3.6
    command:
      - --providers.docker=true
      - --providers.docker.exposedbydefault=false
      - --providers.docker.constraints=Label(´demo´,´traefik´)
      - --entrypoints.web.address=:80
    ports: ["127.0.0.1:8080:80"]
    volumes: ["/var/run/docker.sock:/var/run/docker.sock:ro"]
  shop:
    image: nginx:1.29-alpine
    labels:
      demo: traefik
      traefik.enable: "true"
      traefik.http.routers.shop.rule: Host(´shop.localhost´)
  admin:
    image: nginx:1.29-alpine
    labels:
      demo: traefik
      traefik.enable: "true"
      traefik.http.routers.admin.rule: Host(´admin.localhost´)
      traefik.http.routers.admin.middlewares: admin-auth
      # 密碼為 dev-only；Compose 中的 $ 要寫成 $$
      traefik.http.middlewares.admin-auth.basicauth.users: "ming:{SHA}gvaBcLLGhOxDpBCw1WxYUZHLWqE="
  hidden:
    image: nginx:1.29-alpine
    labels: { demo: traefik }
EOF
hash=$(printf 'dev-only' | openssl dgst -sha1 -binary | openssl base64)
sed -i.bak "s|{SHA}.*|{SHA}$hash\"|" compose.yaml

docker compose up -d > /dev/null 2>&1
code() { curl -s -m 2 -o /dev/null -w '%{http_code}' -H "Host: $1.localhost" "§{@:2}" http://127.0.0.1:8080; }
for _ in $(seq 60); do [ "$(code shop)" = 200 ] && [ "$(code admin)" = 401 ] && break; sleep 0.5; done
echo "shop：$(code shop)"
echo "admin 沒有登入：$(code admin)"
echo "admin 登入：$(code admin -u ming:dev-only)"
echo "hidden 沒有啟用：$(code hidden)"

echo '--- 新增服務時，不需要修改代理'
docker run -d --name traefik-new --network traefik-demo_default -l demo=traefik -l traefik.enable=true \
  -l 'traefik.http.routers.new.rule=Host(´new.localhost´)' nginx:1.29-alpine > /dev/null
for _ in $(seq 40); do [ "$(code new)" = 200 ] && break; sleep 0.25; done
echo "new：$(code new)"
docker rm -f traefik-new > /dev/null
for _ in $(seq 40); do [ "$(code new)" = 404 ] && break; sleep 0.25; done
echo "移除後：$(code new)"
docker compose down > /dev/null 2>&1`,
    out: 'shop：200\nadmin 沒有登入：401\nadmin 登入：200\nhidden 沒有啟用：404\n--- 新增服務時，不需要修改代理\nnew：200\n移除後：404',
    walk: ['constraints 讓這個代理只處理帶有指定標籤的容器，避免影響主機上的其他專案。', 'hidden 正在執行，但沒有啟用標籤，因此回傳 404。', 'basicauth 中介軟體在請求到達後端之前就先驗證。範例使用 SHA1 只為方便產生，正式環境應使用 bcrypt。', '容器啟動與停止時，路由會自動更新。'],
    traps: [['加上標籤後仍出現 404', '規則使用反引號包住主機名稱；也要確認標籤寫在 services 下，並已設定 traefik.enable=true。'], ['出現 Bad Gateway 或逾時', '服務使用多個埠，或與 Traefik 不在同一網路。以 loadbalancer.server.port 指定容器埠，並以 traefik.docker.network 指定網路。']],
    task: ['撰寫 compose 的 labels：啟用 Traefik、讓名為 api 的 router 處理 api.localhost，並指定容器埠 3000。', c`labels:
  - traefik.enable=true
  - traefik.http.routers.api.rule=Host(´api.localhost´)
  - traefik.http.services.api.loadbalancer.server.port=3000`, ['traefik.enable=true', 'traefik.http.routers.api.rule=Host(', 'loadbalancer.server.port=3000'], '主機名稱以反引號包住。'],
    quiz: ['為什麼要設定 exposedByDefault=false？', ['提升速度', '避免未經確認的容器自動對外開放', '停用所有服務', '節省憑證'], 1, '改為明確啟用後，新增資料庫等內部服務時，不會意外出現在入口。'],
    test: { cases: ['主機名稱符合規則時，應轉送到正確的服務。', '容器停止後，路由應自動移除。', '沒有啟用標籤，或主機名稱不符時，必須回傳 404。'], code: t`docker network create "$run" > /dev/null
docker run -d --name "$run-proxy" --network "$run" -p 127.0.0.1::80 -v /var/run/docker.sock:/var/run/docker.sock:ro traefik:v3.6 \
  --providers.docker --providers.docker.exposedbydefault=false --providers.docker.network="$run" \
  --providers.docker.constraints="Label(\´run\´,\´$run\´)" --entrypoints.web.address=:80 > /dev/null
service() { # 名稱 其他標籤
  docker run -d --name "$run-$1" --network "$run" -l "run=$run" "§{@:2}" \
    -l "traefik.http.routers.$run-$1.rule=Host(\´$1.test\´)" nginx:1.29-alpine \
    sh -c "echo $1 > /usr/share/nginx/html/index.html; exec nginx -g 'daemon off;'" > /dev/null
}
service one -l traefik.enable=true
service two -l traefik.enable=true
service off
url="http://$(docker port "$run-proxy" 80)"
get() { curl -s -m 2 -H "Host: $1.test" "$url"; }
code() { curl -s -m 2 -o /dev/null -w '%{http_code}' -H "Host: $1.test" "$url"; }
is() { [ "$(code "$1")" = "$2" ]; }
wait_for is one 200; wait_for is two 200

check '第一個服務' 'one' "$(get one)"
check '第二個服務' 'two' "$(get two)"
check '沒有啟用' 404 "$(code off)"
check '沒有規則' 404 "$(code other)"
docker rm -f "$run-one" > /dev/null
wait_for is one 404
check '移除後' 404 "$(code one)"
check '其他服務不受影響' 'two' "$(get two)"`, debug: '先查看 Traefik 的紀錄，規則語法錯誤會在這裡顯示；再於開發環境啟用 --api.insecure 查看儀表板中的 router 與 service，正式環境不可開啟。\n\n紀錄出現 client version is too old 時，是 Traefik 版本與新版 Docker API 不相容，應更新 Traefik。', quiz: ['把 docker.sock 以唯讀方式掛載給 Traefik，代表安全嗎？', ['完全安全', '不是，仍可透過 socket 呼叫 Docker API', '只有 Windows 不安全', '會自動加密'], 1, '唯讀只限制檔案本身，不限制 API；應使用限制操作的 socket 代理。'] }
  },
  'tls-domains': {
    why: '對外的網站都應使用 HTTPS，保護內容不被偷看與竄改。憑證把網域與公鑰綁定，並由瀏覽器信任的機構簽署。正式環境通常使用 Let’s Encrypt，以 ACME 協定自動申請；驗證方式有 HTTP（需要 80 埠可從外部連線）與 DNS（適合萬用網域與內部網路）。憑證期限越來越短，因此一定要自動更新，並監控到期日。\n\n部署順序是：先把網域的 A／AAAA 紀錄指向主機，開放 80 與 443，再申請憑證，最後把 HTTP 轉址到 HTTPS。測試時使用 staging 環境，避免超過申請次數限制。本機開發可建立自己的憑證機構；要讓測試工具信任它，而不是關閉驗證。私鑰的檔案權限要限制，也不能放進映像檔或 Git。HSTS 會讓瀏覽器長時間強制使用 HTTPS，確認正常後再逐步加長期限。',
    code: c`cd "$(mktemp -d)"
echo '--- 建立本機憑證機構，並簽發 app.localhost'
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=Local Dev CA' -keyout ca.key -out ca.crt 2> /dev/null
openssl req -newkey rsa:2048 -nodes -subj '/CN=app.localhost' -keyout site.key -out site.csr 2> /dev/null
printf 'subjectAltName=DNS:app.localhost\n' > san.ext
openssl x509 -req -in site.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 1 -extfile san.ext -out site.crt 2> /dev/null
openssl x509 -in site.crt -noout -ext subjectAltName | tail -1 | xargs

cat > default.conf <<'EOF'
server { listen 80; return 301 https://$host$request_uri; }
server {
  listen 443 ssl;
  http2 on;
  server_name app.localhost;
  ssl_certificate /certs/site.crt;
  ssl_certificate_key /certs/site.key;
  ssl_protocols TLSv1.2 TLSv1.3;
  add_header Strict-Transport-Security "max-age=300" always;
  location / { return 200 "secure\n"; }
}
EOF
docker run -d --name tls-demo -p 127.0.0.1:8080:80 -p 127.0.0.1:8443:443 \
  -v "$PWD/default.conf:/etc/nginx/conf.d/default.conf:ro" \
  -v "$PWD/site.crt:/certs/site.crt:ro" -v "$PWD/site.key:/certs/site.key:ro" nginx:1.29-alpine > /dev/null
request() { curl -s --noproxy '*' --resolve "$1:8443:127.0.0.1" --resolve "$1:8080:127.0.0.1" "§{@:2}"; }
for _ in $(seq 40); do request app.localhost -o /dev/null http://app.localhost:8080 && break; sleep 0.25; done

echo '--- 信任憑證機構後，驗證通過'
request app.localhost --cacert ca.crt https://app.localhost:8443
echo '--- 沒有信任、網域不符，都必須失敗'
request app.localhost https://app.localhost:8443 || echo "不信任：curl 代碼 $?"
request other.localhost --cacert ca.crt https://other.localhost:8443 || echo "網域不符：curl 代碼 $?"
echo '--- HTTP 轉址'
request app.localhost -o /dev/null -w '%{http_code} %{redirect_url}\n' http://app.localhost:8080/a?b=1
echo '--- 舊版協定'
request app.localhost --cacert ca.crt --tls-max 1.1 https://app.localhost:8443 || echo '拒絕 TLS 1.1'
echo '--- 檢查是否在 30 天內到期'
openssl x509 -in site.crt -noout -checkend $((30 * 86400)) > /dev/null || echo '即將到期，需要更新'
docker rm -f tls-demo > /dev/null`,
    out: '--- 建立本機憑證機構，並簽發 app.localhost\nDNS:app.localhost\n--- 信任憑證機構後，驗證通過\nsecure\n--- 沒有信任、網域不符，都必須失敗\n不信任：curl 代碼 60\n網域不符：curl 代碼 60\n--- HTTP 轉址\n301 https://app.localhost/a?b=1\n--- 舊版協定\n拒絕 TLS 1.1\n--- 檢查是否在 30 天內到期\n即將到期，需要更新',
    walk: ['瀏覽器依 subjectAltName 比對網域，只有 CN 並不足夠。', '--resolve 讓 curl 使用指定位址，因此不必修改 hosts 檔。', 'curl 代碼 60 表示憑證或網域驗證失敗，這是正確的保護。', '-checkend 適合放進監控，以秒為單位檢查到期日。'],
    traps: [['憑證錯誤時加上 curl -k 或關閉驗證', '這等於接受任何人的憑證。應安裝正確的憑證機構，或修正網域與中繼憑證。'], ['申請憑證時驗證失敗', '檢查 DNS 是否指向這台主機、80 埠是否能從外部連線，以及是否有錯誤的 AAAA 紀錄。']],
    task: ['查看 site.crt 的到期日，再檢查它是否會在 30 天（2592000 秒）內到期。', c`openssl x509 -in site.crt -noout -enddate
openssl x509 -in site.crt -noout -checkend 2592000`, ['openssl x509 -in site.crt', '-noout -enddate', '-checkend 2592000'], '-checkend 以結束代碼表示是否會到期。'],
    quiz: ['內部網路的主機沒有對外開放 80 埠，要申請公開信任的憑證，適合使用？', ['HTTP 驗證', 'DNS 驗證', '關閉憑證檢查', '自行宣告網域'], 1, 'DNS 驗證只需要新增一筆 TXT 紀錄，不需要外部能連到主機。'],
    test: { cases: ['信任憑證機構且網域相符時，連線應成功。', 'HTTP 應轉址到 HTTPS，並保留路徑與參數。', '不信任、網域不符或憑證即將到期，都必須被偵測。'], code: t`openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj '/CN=ca' -keyout ca.key -out ca.crt 2>/dev/null
openssl req -newkey rsa:2048 -nodes -subj '/CN=x' -keyout s.key -out s.csr 2>/dev/null
echo 'subjectAltName=DNS:good.test' > ext
openssl x509 -req -in s.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 2 -extfile ext -out s.crt 2>/dev/null
cat > default.conf <<'EOF'
server { listen 80; return 301 https://$host$request_uri; }
server { listen 443 ssl; ssl_certificate /c/s.crt; ssl_certificate_key /c/s.key; location / { return 200 "ok"; } }
EOF
docker run -d --name "$run-web" -p 127.0.0.1::80 -p 127.0.0.1::443 -v "$PWD:/c:ro" -v "$PWD/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:1.29-alpine > /dev/null
https=$(docker port "$run-web" 443 | cut -d: -f2); http=$(docker port "$run-web" 80 | cut -d: -f2)
get() { curl -s --noproxy '*' --resolve "$1:$https:127.0.0.1" "§{@:2}" "https://$1:$https/"; }
wait_for get good.test --cacert ca.crt

check '驗證通過' 'ok' "$(get good.test --cacert ca.crt)"
check '不信任的憑證' 60 "$(status get good.test)"
check '網域不符' 60 "$(status get bad.test --cacert ca.crt)"
location=$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -H 'Host: good.test' "http://127.0.0.1:$http/a?b=1")
check '轉址保留路徑' '301 https://good.test/a?b=1' "$location"

expires_within() { ! openssl x509 -in s.crt -noout -checkend "$(($1 * 86400))"; }
check '一天內不會到期' 1 "$(status expires_within 1)"
check '三天內會到期' 0 "$(status expires_within 3)"
modulus() { openssl "$1" -in "$2" -noout -modulus; }
check '憑證與私鑰相符' "$(modulus rsa s.key)" "$(modulus x509 s.crt)"`, debug: '以 openssl s_client -connect 主機:443 -servername 網域 查看伺服器實際提供的憑證鏈；手機失敗但電腦正常，常是缺少中繼憑證。\n\n更新憑證後仍顯示舊的到期日，通常是代理沒有重新載入，或前面的 CDN 仍使用舊憑證。', quiz: ['憑證自動更新後，還需要監控到期日嗎？', ['不需要', '需要，自動更新可能默默失敗', '只在第一年需要', '由瀏覽器負責'], 1, 'DNS 或防火牆變更都可能使更新失敗；應從外部檢查實際提供的憑證。'] }
  },
  'portainer-cockpit': {
    why: '圖形介面能快速查看容器狀態、紀錄與資源用量，也方便不熟悉指令的管理者。Portainer 是以容器執行的管理平台，可管理多個 Docker 環境。Cockpit 是 Linux 主機的網頁管理工具，由系統的 systemd 啟動，搭配 cockpit-podman 管理 Podman，並使用系統帳號登入。\n\n選用前要理解風險：能管理容器，就能掛載主機檔案，因此這些介面等同主機管理權限。不要直接開放到網際網路，應只綁定 127.0.0.1，再透過 VPN 或 SSH 通道使用，並立即設定強密碼與多重驗證。另一個問題是設定漂移：在介面手動修改的內容不會回到 compose.yaml，下次部署就會消失。因此適合用它觀察與緊急處理，正式變更仍應透過版本控制中的檔案。',
    code: c`echo '--- Portainer：只開放給本機'
docker run -d --name portainer-demo -p 127.0.0.1:9000:9000 -v portainer-demo:/data \
  -v /var/run/docker.sock:/var/run/docker.sock portainer/portainer-ce:lts > /dev/null
api=http://127.0.0.1:9000/api
for _ in $(seq 60); do curl -fs $api/system/status > /dev/null && break; sleep 0.5; done
curl -s -o /dev/null -w '狀態 API：%{http_code}\n' $api/system/status
docker port portainer-demo 9000

echo '--- 沒有登入不能管理容器'
curl -s -o /dev/null -w '%{http_code}\n' $api/endpoints

echo '--- 設定漂移：手動修改不會出現在 compose.yaml'
cd "$(mktemp -d)"
printf 'name: drift-demo\nservices:\n  web:\n    image: alpine:3.21\n    init: true\n    command: sleep infinity\n    mem_limit: 64m\n' > compose.yaml
docker compose up -d > /dev/null 2>&1
memory() { echo "$(($(docker inspect -f '{{.HostConfig.Memory}}' drift-demo-web-1) / 1048576)) MB"; }
echo "檔案設定：$(memory)"
docker update --memory 128m --memory-swap 128m drift-demo-web-1 > /dev/null   # 等同在介面上調整
echo "手動調整：$(memory)"
docker compose up -d --force-recreate > /dev/null 2>&1
echo "重新部署：$(memory)"
docker compose down > /dev/null 2>&1

docker rm -f portainer-demo > /dev/null && docker volume rm portainer-demo > /dev/null

# 從自己的電腦透過 SSH 通道使用
# ssh -L 9000:127.0.0.1:9000 user@server
# Fedora／RHEL 的 Cockpit
# sudo dnf install cockpit cockpit-podman && sudo systemctl enable --now cockpit.socket`,
    out: '--- Portainer：只開放給本機\n狀態 API：200\n127.0.0.1:9000\n--- 沒有登入不能管理容器\n401\n--- 設定漂移：手動修改不會出現在 compose.yaml\n檔案設定：64 MB\n手動調整：128 MB\n重新部署：64 MB',
    walk: ['埠只綁定 127.0.0.1，其他機器無法直接連線。', 'Portainer 首次啟動後要在限定時間內建立管理員，否則會停止服務。', '手動調整在重新部署後被檔案設定取代，這就是設定漂移。', 'Cockpit 使用系統服務啟動，不需要掛載 docker.sock。'],
    traps: [['為了方便，將管理介面開放到公開 IP', '取得這個介面就等於取得主機。只綁定本機，並使用 VPN 或 SSH 通道。'], ['在介面修改環境變數，下次部署後消失', '正式設定應修改版本控制中的檔案。介面上的緊急調整，事後必須補回檔案。']],
    task: ['以 SSH 通道，把自己電腦的 9000 連到 user@server 上只開放給本機的 9000。', c`ssh -L 9000:127.0.0.1:9000 user@server`, ['ssh -L 9000:127.0.0.1:9000', 'user@server'], '格式為：本機埠:遠端看到的主機:遠端埠。'],
    quiz: ['能使用 Portainer 管理容器的人，實際擁有什麼權限？', ['只能查看紀錄', '接近主機管理員，因為可以掛載主機檔案', '只能重新啟動', '沒有特殊權限'], 1, '他可以建立掛載主機根目錄的容器，因此帳號要像主機管理帳號一樣保護。'],
    test: { cases: ['檔案與實際設定一致時，不應回報漂移。', '以檔案重新部署後，漂移應消失。', '手動修改後必須偵測到漂移；對外開放的管理埠必須被指出。'], code: t`cat > compose.yaml <<'EOF'
services:
  web: { image: "alpine:3.21", init: true, command: sleep 300, mem_limit: 64m, restart: "no" }
EOF
dc() { docker compose -p "$run" "$@"; }
drift() {
  want=$(dc config --format json | node -p 'const w = JSON.parse(require("fs").readFileSync(0)).services.web; w.mem_limit + " " + w.restart')
  have=$(docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.RestartPolicy.Name}}' "$run-web-1")
  [ "$want" = "$have" ] && echo 一致 || echo 漂移
}
dc up -d > /dev/null 2>&1
check '剛部署' '一致' "$(drift)"
docker update --restart always "$run-web-1" > /dev/null
check '手動修改' '漂移' "$(drift)"
dc up -d --force-recreate > /dev/null 2>&1
check '重新部署' '一致' "$(drift)"

exposed() { docker port "$1" | grep -qv ' 127.0.0.1:'; }
docker run -d --init --name "$run-safe" -p 127.0.0.1::9000 alpine:3.21 sleep 300 > /dev/null
docker run -d --init --name "$run-open" -p 9000 alpine:3.21 sleep 300 > /dev/null
check '只開放給本機' 1 "$(status exposed "$run-safe")"
check '對外開放' 0 "$(status exposed "$run-open")"`, debug: '介面顯示的內容與指令不同時，確認兩者連到相同的環境：rootless 與系統層級的 Podman、不同的 docker context，會看到完全不同的容器。\n\nPortainer 顯示逾時並停止，是因為沒有及時建立管理員；重新啟動容器後立即完成設定。', quiz: ['圖形管理介面最適合用於？', ['取代版本控制', '觀察狀態與緊急處理，正式變更仍透過檔案', '保存密碼', '公開展示'], 1, '檔案能審查、重現與回復；手動修改則容易遺失，也不知道是誰改的。'] }
  },
  'network-lab': {
    why: '這個實戰把網路與儲存組合成一套入口：只有反向代理對外開放 443，前端與 API 位於 front 網路，資料庫在 internal 的 back 網路，資料存在 named volume 並能備份還原。每個邊界都有理由：入口集中處理 TLS、前端不需要接觸資料庫、資料庫不需要連到外部。\n\n驗收時不只檢查「能連線」，更要檢查「不該連線的確實不能」。從 proxy 嘗試連接資料庫必須失敗，從主機連接 API 的埠也必須失敗。最後模擬災難：刪除資料庫與它的 volume，再從備份還原，確認使用者看到相同的資料。把這些步驟寫成腳本，才能在每次修改架構後重新驗證。',
    code: c`cd "$(mktemp -d)"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=school.localhost' -addext 'subjectAltName=DNS:school.localhost' -keyout site.key -out site.crt 2> /dev/null
cat > default.conf <<'EOF'
server {
  listen 443 ssl;
  ssl_certificate /certs/site.crt;
  ssl_certificate_key /certs/site.key;
  location /api/ { proxy_pass http://api:3000/; proxy_set_header X-Forwarded-Proto $scheme; }
  location / { return 200 "frontend\n"; }
}
EOF
echo 'require("node:http").createServer((q, s) => s.end("api " + q.headers["x-forwarded-proto"] + "\n")).listen(3000);' > api.js
cat > compose.yaml <<'EOF'
name: net-lab
services:
  proxy:
    image: nginx:1.29-alpine
    ports: ["127.0.0.1:8443:443"]
    volumes: ["./default.conf:/etc/nginx/conf.d/default.conf:ro", "./site.crt:/certs/site.crt:ro", "./site.key:/certs/site.key:ro"]
    networks: [front]
    depends_on: [api]
  api:
    image: node:22-alpine
    init: true
    command: node /api.js
    volumes: ["./api.js:/api.js:ro"]
    networks: [front, back]
    depends_on: { db: { condition: service_healthy } }
  db:
    image: postgres:17-alpine
    environment: { POSTGRES_PASSWORD: dev-only }
    volumes: ["db:/var/lib/postgresql/data"]
    networks: [back]
    healthcheck: { test: ["CMD", "pg_isready", "-h", "127.0.0.1", "-U", "postgres"], interval: 1s, retries: 30 }
networks: { front: {}, back: { internal: true } }
volumes: { db: {} }
EOF
docker compose up -d > /dev/null 2>&1
get() { curl -s --noproxy '*' --cacert site.crt --resolve school.localhost:8443:127.0.0.1 --retry 10 --retry-all-errors --retry-delay 1 "https://school.localhost:8443$1"; }
sql() { docker compose exec -T db psql -U postgres -qtAc "$1"; }

echo '--- 對外入口'
get /; get /api/
echo '--- 網路邊界'
reach() { docker compose exec -T "$1" nc -z -w 2 "$2" "$3" > /dev/null 2>&1 && echo "$1 → $2：可以" || echo "$1 → $2：不行"; }
reach api db 5432
reach proxy db 5432
echo "對主機開放：$(docker compose ps --format '{{.Service}} {{.Ports}}' | grep -- '->' | cut -d' ' -f1 | xargs)"

echo '--- 備份、災難、還原'
sql "create table students (name text); insert into students values ('小明'), ('小美')"
docker compose exec -T db pg_dump -U postgres -Fc postgres > backup.dump
docker compose down -v > /dev/null 2>&1
docker compose up -d > /dev/null 2>&1
sql 'select count(*) from students' 2>&1 | grep -o 'does not exist'
docker compose exec -T db pg_restore -U postgres -d postgres --exit-on-error < backup.dump
sql 'select string_agg(name, $$、$$) from students'
docker compose down -v > /dev/null 2>&1`,
    out: '--- 對外入口\nfrontend\napi https\n--- 網路邊界\napi → db：可以\nproxy → db：不行\n對主機開放：proxy\n--- 備份、災難、還原\ndoes not exist\n小明、小美',
    walk: ['api 是唯一同時位於兩個網路的服務，因此由它控制所有資料存取。', 'proxy 無法解析 db 的名稱，即使入口被入侵也不能直接連到資料庫。', 'down -v 刻意刪除 volume，模擬資料完全遺失。', '還原的驗證是讀出實際資料，不只是確認指令成功。'],
    traps: [['所有服務都放在同一個網路', '入口被入侵後可以直接連到資料庫。依需要分成 front 與 back，並把 back 設為 internal。'], ['備份檔放在同一台主機的 volume', '主機故障時會一起遺失。備份後立即傳送到其他位置並加密。']],
    task: ['撰寫 compose 片段：定義 front 與不能連到外部的 back 網路；api 加入兩者，db 只加入 back。', c`services:
  api:
    networks: [front, back]
  db:
    networks: [back]
networks:
  front:
  back:
    internal: true`, ['networks: [front, back]', 'networks: [back]', 'internal: true'], '最外層定義網路，服務中選擇要加入哪些。'],
    quiz: ['驗收網路架構時，哪一項最容易被忽略卻最重要？', ['首頁顏色', '確認不該連線的路徑確實無法連線', '容器名稱', '映像檔大小'], 1, '功能正常只證明允許的路徑可用；隔離必須以失敗的連線來證明。'],
    test: { cases: ['從入口應能經由 HTTPS 取得 API 回應。', '備份還原後，資料應完全相同。', '入口不得連到資料庫；資料庫與 API 不得對主機開放。'], code: t`openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=lab.test' -addext 'subjectAltName=DNS:lab.test' -keyout k.pem -out c.pem 2>/dev/null
echo 'server { listen 443 ssl; ssl_certificate /c/c.pem; ssl_certificate_key /c/k.pem; location / { proxy_pass http://api; } }' > proxy.conf
cat > compose.yaml <<'EOF'
services:
  proxy: { image: "nginx:1.29-alpine", ports: ["127.0.0.1::443"], networks: [front], depends_on: [api], volumes: [".:/c:ro", "./proxy.conf:/etc/nginx/conf.d/default.conf:ro"] }
  api: { image: "nginx:1.29-alpine", networks: [front, back] }
  db: { image: "postgres:17-alpine", networks: [back], environment: { POSTGRES_PASSWORD: x } }
networks: { front: {}, back: { internal: true } }
EOF
dc() { docker compose -p "$run" "$@"; }
up() { dc up -d > /dev/null 2>&1; wait_for dc exec -T db pg_isready -h 127.0.0.1 -U postgres; }
up
port=$(dc port proxy 443 | cut -d: -f2)
get() { curl -s --noproxy '*' --cacert c.pem --resolve "lab.test:$port:127.0.0.1" -o /dev/null -w '%{http_code}' "https://lab.test:$port/"; }
wait_for get
check 'HTTPS 入口' 200 "$(get)"
reach() { dc exec -T "$1" nc -z -w 2 "$2" "$3"; }
check 'API 可連資料庫' 0 "$(status reach api db 5432)"
check '入口不可連資料庫' 1 "$(status reach proxy db 5432)"
check 'API 與資料庫不對外' '' "$(docker port "$run-api-1")$(docker port "$run-db-1")"

sql() { dc exec -T db psql -U postgres -qtAc "$1"; }
sql "create table t (v text); insert into t values ('一'), ('二')"
dc exec -T db pg_dump -U postgres -Fc postgres > b.dump
before=$(sql 'select string_agg(v, $$,$$ order by v) from t')
dc down -v > /dev/null 2>&1; up
dc exec -T db pg_restore -U postgres -d postgres --exit-on-error < b.dump
check '還原後相同' "$before" "$(sql 'select string_agg(v, $$,$$ order by v) from t')"`, debug: '從外到內逐層檢查：網域解析、TLS 握手、代理設定、API、資料庫。每一層都有直接的測試指令，不要跳過中間步驟。\n\n入口回傳 502 時，先從 proxy 容器呼叫 API；若成功，問題在代理設定，否則再檢查網路與 API 本身。', quiz: ['為什麼 API 可以同時加入 front 與 back？', ['Compose 規定', '它需要接受入口的請求，也需要存取資料庫', '為了加快速度', '避免使用密碼'], 1, '它是兩個區域之間唯一的通道，因此可以集中檢查權限與輸入。'] }
  }
};
