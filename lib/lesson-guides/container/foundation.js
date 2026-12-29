import { code as c } from '../code.js';
import { containerTest as t } from './container-test.js';

export default {
  'container-model': {
    why: '容器是一個「被隔離的普通程序」，不是縮小版的虛擬機。Linux 核心用 namespace 讓它只看到自己的程序、網路與檔案系統，再用 cgroup 限制可用的 CPU 與記憶體。它與主機共用同一個核心，不必啟動另一套作業系統，因此通常不到一秒就能開始執行；主程序結束，容器也隨之停止。\n\n映像檔（image）是唯讀的範本，容器則是「映像檔＋一層可寫空間＋執行中的程序」。同一個映像檔可以建立很多容器，彼此的修改互不影響；刪除容器時，寫在可寫層的資料也會消失。因為共用核心，隔離強度低於虛擬機，執行不信任的程式時仍要限制權限與資源。本專區的範例第一次執行會自動下載映像檔，需要等待片刻，並出現額外的下載訊息。',
    code: c`echo '--- 容器內的作業系統檔案來自映像檔'
docker run --rm alpine:3.21 grep PRETTY_NAME /etc/os-release

echo '--- 核心則與主機共用（macOS、Windows 是與其中的 Linux VM 共用）'
[ "$(docker run --rm alpine:3.21 uname -r)" = "$(docker run --rm nginx:1.29-alpine uname -r)" ] && echo '兩個容器的核心相同'

echo '--- PID namespace：容器只看到自己的程序'
docker run --rm alpine:3.21 ps

echo '--- 同一個映像檔的兩個容器，修改互不影響'
docker run -d --name model-a alpine:3.21 sleep 60 > /dev/null
docker run -d --name model-b alpine:3.21 sleep 60 > /dev/null
docker exec model-a sh -c 'echo changed > /note.txt'
docker exec model-a cat /note.txt
docker exec model-b cat /note.txt 2>/dev/null || echo 'model-b 沒有這個檔案'

echo '--- 可寫層相對於映像檔的變更'
docker diff model-a

echo '--- 主程序結束，容器就停止'
docker run --name model-c alpine:3.21 sh -c 'echo 工作完成; exit 3' || true
docker ps -a --filter name=model-c --format '{{.State}}'
docker inspect -f '結束代碼 {{.State.ExitCode}}' model-c

docker rm -f model-a model-b model-c > /dev/null`,
    out: '--- 容器內的作業系統檔案來自映像檔\nPRETTY_NAME="Alpine Linux v3.21"\n--- 核心則與主機共用（macOS、Windows 是與其中的 Linux VM 共用）\n兩個容器的核心相同\n--- PID namespace：容器只看到自己的程序\nPID   USER     TIME  COMMAND\n    1 root      0:00 ps\n--- 同一個映像檔的兩個容器，修改互不影響\nchanged\nmodel-b 沒有這個檔案\n--- 可寫層相對於映像檔的變更\nA /note.txt\n--- 主程序結束，容器就停止\n工作完成\nexited\n結束代碼 3',
    walk: ['第一個程序的 PID 是 1，它就是容器的主程序。', 'docker diff 的 A 表示新增、C 表示修改、D 表示刪除。', '--rm 讓容器結束後自動刪除，適合一次性工作。', '容器的結束代碼就是主程序的結束代碼，腳本與 CI 可以直接判斷。'],
    traps: [['重新建立容器後，之前存的檔案不見了', '資料寫在可寫層，會隨容器刪除。需要保留的資料應放在 volume。'], ['docker run ubuntu 之後容器立刻停止', '主程序沒有工作就結束了，這是正常行為。需要互動時加上 -it，服務則要讓主程序在前景執行。']],
    task: ['以 alpine:3.21 執行一次性容器，印出 /etc/os-release，結束後自動刪除容器。', c`docker run --rm alpine:3.21 cat /etc/os-release`, ['docker run', '--rm', 'alpine:3.21 cat /etc/os-release'], '映像檔名稱之後的文字，就是要在容器內執行的指令。'],
    quiz: ['容器比虛擬機啟動快，主要原因是？', ['檔案經過加密', '與主機共用核心，只需要啟動程序', '不使用記憶體', '只能執行 JavaScript'], 1, '虛擬機要啟動完整的作業系統；容器只是受到隔離的程序。'],
    test: { cases: ['同一映像檔的不同容器，檔案修改應互相隔離。', '主程序成功結束時，代碼是 0；容器應停止而不是繼續存在於執行清單。', '主程序失敗時，結束代碼必須原樣傳回。'], code: t`docker run -d --name "$run-a" alpine:3.21 sleep 60 > /dev/null
docker run -d --name "$run-b" alpine:3.21 sleep 60 > /dev/null
docker exec "$run-a" touch /only-a
check 'a 有檔案' 0 "$(status docker exec "$run-a" test -f /only-a)"
check 'b 沒有檔案' 1 "$(status docker exec "$run-b" test -f /only-a)"
check '新容器也沒有' 1 "$(status docker run --rm alpine:3.21 test -f /only-a)"
check '主程序是 PID 1' 'sleep' "$(docker exec "$run-a" cat /proc/1/comm)"

check '成功代碼' 0 "$(status docker run --name "$run-ok" alpine:3.21 true)"
check '已停止' 'exited' "$(docker inspect -f '{{.State.Status}}' "$run-ok")"
check '失敗代碼原樣傳回' 7 "$(status docker run --rm alpine:3.21 sh -c 'exit 7')"
check '找不到指令' 127 "$(status docker run --rm alpine:3.21 no-such-command)"`, debug: '容器立刻停止時，依序查看 docker ps -a 的狀態、docker logs 的輸出，以及 docker inspect 的 ExitCode。\n\n常見代碼：125 是 docker 本身的錯誤，126 是檔案不能執行，127 是找不到指令，137 是遭強制終止或記憶體不足。', quiz: ['docker run 回傳 127，代表什麼？', ['記憶體不足', '容器內找不到要執行的指令', '網路中斷', '映像檔下載成功'], 1, '這是 shell 的慣例，通常是指令拼錯，或映像檔中沒有安裝該程式。'] }
  },
  'docker-podman': {
    why: 'Docker 與 Podman 都使用 OCI 標準的映像檔，大部分指令相同，差別在架構。Docker 由常駐的 dockerd 管理所有容器，CLI 只負責傳送請求；Podman 沒有常駐服務，由指令直接啟動容器，預設以一般使用者身分執行（rootless），也能搭配 systemd 管理。\n\n選擇時考慮三點：團隊與 CI 已使用哪一種、是否需要 Docker Desktop 或 Compose 的完整生態，以及主機是否禁止需要 root 的常駐服務。Docker Desktop 對較大型的公司需要付費授權，條款可能更新，採用前應查看官方說明；Docker Engine 與 Podman 則是開源軟體。無論選哪一種，專案文件都要寫明支援的工具，不要假設兩者完全相同。',
    code: c`echo '--- 架構差異'
docker version --format 'Docker：用戶端連線到伺服器（{{.Server.Os}}）'
echo "Podman 是否以一般使用者執行：$(podman info --format '{{.Host.Security.Rootless}}')"

echo '--- 相同指令、相同映像檔'
for engine in docker podman; do
  $engine run --rm docker.io/library/alpine:3.21 echo "$engine 執行成功" 2>/dev/null
done

echo '--- 差異 1：映像檔短名稱'
echo 'Docker 固定視為 docker.io；Podman 依 registries.conf 決定，因此請寫完整名稱'

echo '--- 差異 2：容器內的 root 對應到主機的哪個使用者'
podman run --rm docker.io/library/alpine:3.21 cat /proc/self/uid_map 2>/dev/null |
  awk 'NR == 1 { print ($2 == 0 ? "主機 root" : "主機一般使用者") }'

echo '--- 差異 3：Podman 可把多個容器放進同一個 pod'
podman pod create --name demo-pod > /dev/null 2>&1
podman run -d --pod demo-pod --name demo-web docker.io/library/nginx:1.29-alpine > /dev/null 2>&1
sleep 1
podman run --rm --pod demo-pod docker.io/library/alpine:3.21 wget -qO- http://localhost 2>/dev/null | grep '<title>'
podman pod rm -f demo-pod > /dev/null 2>&1

echo '--- 兩者的映像檔各自存放，可用檔案傳遞'
docker save docker.io/library/alpine:3.21 | podman load 2>/dev/null | grep -o 'alpine:3.21'`,
    out: '--- 架構差異\nDocker：用戶端連線到伺服器（linux）\nPodman 是否以一般使用者執行：true\n--- 相同指令、相同映像檔\ndocker 執行成功\npodman 執行成功\n--- 差異 1：映像檔短名稱\nDocker 固定視為 docker.io；Podman 依 registries.conf 決定，因此請寫完整名稱\n--- 差異 2：容器內的 root 對應到主機的哪個使用者\n主機一般使用者\n--- 差異 3：Podman 可把多個容器放進同一個 pod\n<title>Welcome to nginx!</title>\n--- 兩者的映像檔各自存放，可用檔案傳遞\nalpine:3.21',
    walk: ['docker version 分成 Client 與 Server 兩段；連不到 Server 時，問題在服務而不是指令。', 'uid_map 說明容器內的 UID 0 對應到主機的哪個 UID；rootless 時不是主機的 root。', '同一個 pod 的容器共用網路，因此可以用 localhost 互連。', 'docker save 與 podman load 適合離線傳遞映像檔。'],
    traps: [['把 docker 設成 podman 的別名後，部分腳本失敗', '使用 docker.sock 的工具、部分 Compose 行為與網路名稱不完全相同。需要時啟用 podman.socket，並實際測試。'], ['Podman 顯示 short-name 無法解析', '改用完整名稱，例如 docker.io/library/nginx:1.29-alpine。']],
    task: ['用 Podman 以完整映像檔名稱執行 alpine:3.21，印出 hello，並在結束後刪除容器。', c`podman run --rm docker.io/library/alpine:3.21 echo hello`, ['podman run', '--rm', 'docker.io/library/alpine:3.21', 'echo hello'], '官方映像檔的完整名稱以 docker.io/library/ 開頭。'],
    quiz: ['Podman 與 Docker 在架構上最主要的差別是？', ['Podman 不能執行 nginx', 'Podman 不需要常駐的管理服務', 'Docker 不使用映像檔', 'Podman 只支援 Windows'], 1, 'Podman 由指令直接啟動容器；Docker 則由 dockerd 統一管理。'],
    test: { cases: ['同一個映像檔在兩種工具中應有相同輸出。', '主程序的失敗代碼，兩者都要一致傳回。', '匯出再匯入後，映像檔內容必須相同。'], code: t`image=docker.io/library/alpine:3.21
both() { echo "$(status docker "$@") $(status podman "$@")"; }

check '內容一致' "$(docker run --rm $image cat /etc/alpine-release)" "$(podman run --rm $image cat /etc/alpine-release 2>/dev/null)"
check '成功代碼一致' '0 0' "$(both run --rm $image true)"
check '失敗代碼一致' '9 9' "$(both run --rm $image sh -c 'exit 9')"
check '不存在的選項都要失敗' '125 125' "$(both run --no-such-option $image)"

docker tag $image "$run:1"
docker save "$run:1" -o image.tar
podman load -q -i image.tar > /dev/null 2>&1
check '匯入後可執行' 'ok' "$(podman run --rm "docker.io/library/$run:1" echo ok 2>/dev/null)"
podman rmi "docker.io/library/$run:1" > /dev/null 2>&1`, debug: '先確認實際使用的工具：type docker 會顯示它是否為別名；docker version 若出現 Podman Engine，代表連到 Podman。\n\nrootless 行為不同時，比較 podman info 中的網路與儲存設定；低於 1024 的埠在 rootless 模式預設無法使用。', quiz: ['為什麼 Podman 建議使用 docker.io/library/nginx 這樣的完整名稱？', ['下載較快', '短名稱會依設定對應到不同 registry，可能取得非預期的映像檔', 'Podman 不支援 tag', '可以略過驗證'], 1, '明確寫出來源可避免歧義，也能降低取得仿冒映像檔的風險。'] }
  },
  'install-desktop': {
    why: '容器需要 Linux 核心，因此在 Windows 與 macOS 上，Docker Desktop、Podman Desktop 等工具都會在背景執行一個 Linux 虛擬機。Windows 使用 WSL2；macOS 使用系統內建的虛擬化功能。理解這一點，就能解釋三個常見現象：容器用到的 CPU 與記憶體受虛擬機上限限制、把專案資料夾掛進容器會比 Linux 慢，以及 localhost 需要工具代為轉發。\n\n安裝時只從官方網站下載。Windows 先更新 WSL（wsl --update），並把專案放在 WSL 的檔案系統中，速度會明顯較快。Apple 晶片的 Mac 是 ARM 架構，部分只有 amd64 的映像檔需要模擬執行，速度較慢。記憶體依實際需求設定，不必把所有資源都給虛擬機。',
    code: c`# 安裝後的檢查腳本，三種作業系統都能使用
echo "伺服器系統：$(docker info --format '{{.OSType}}')"

engine_arch=$(docker run --rm alpine:3.21 uname -m)
case "$engine_arch" in
  x86_64) platform=linux/amd64 ;;
  aarch64) platform=linux/arm64 ;;
esac
echo "容器預設平台是否與引擎一致：$([ "$(docker image inspect -f '{{.Os}}/{{.Architecture}}' alpine:3.21)" = "$platform" ] && echo 是)"

echo '--- 分配給容器的資源（數字依電腦而不同）'
docker info --format '{{.NCPU}} {{.MemTotal}}' | awk '{ print ($1 >= 2 ? "CPU 足夠" : "CPU 偏少"); print ($2 >= 4e9 ? "記憶體足夠" : "記憶體低於 4 GB") }'

echo '--- 掛載目前資料夾：容器能讀到主機檔案'
cd "$(mktemp -d)" && echo '來自主機' > hello.txt
docker run --rm -v "$PWD:/work" alpine:3.21 cat /work/hello.txt

echo '--- 埠轉發：從主機連到容器'
docker run -d --name desktop-check -p 127.0.0.1:8080:80 nginx:1.29-alpine > /dev/null
sleep 1
curl -s http://127.0.0.1:8080 | grep '<title>'
docker rm -f desktop-check > /dev/null

# Windows：wsl --update、wsl --list --verbose
# Podman：podman machine init --cpus 2 --memory 4096、podman machine start`,
    out: '伺服器系統：linux\n容器預設平台是否與引擎一致：是\n--- 分配給容器的資源（數字依電腦而不同）\nCPU 足夠\n記憶體足夠\n--- 掛載目前資料夾：容器能讀到主機檔案\n來自主機\n--- 埠轉發：從主機連到容器\n<title>Welcome to nginx!</title>',
    walk: ['OSType 是 linux，表示引擎在 Linux 執行；在 Windows 與 macOS 就是背景的虛擬機。', 'MemTotal 是虛擬機的上限，而不是電腦的全部記憶體。', '掛載與埠轉發是桌面環境最容易出問題的兩項，因此一起檢查。', 'macOS 只允許掛載已分享的資料夾；預設包含個人目錄與暫存目錄。'],
    traps: [['Windows 上專案安裝套件或重新載入非常慢', '專案放在 C 槽，每次讀寫都要跨越系統。移到 WSL 的家目錄，例如 \\\\wsl$\\Ubuntu\\home\\使用者。'], ['Apple 晶片顯示 platform does not match', '映像檔沒有 arm64 版本。優先更換支援多架構的映像檔；暫時需要時才指定 --platform linux/amd64。']],
    task: ['顯示引擎的作業系統類型，再執行一次性 alpine:3.21 容器，查看 CPU 架構。', c`docker info --format '{{.OSType}}'
docker run --rm alpine:3.21 uname -m`, ['docker info --format', '{{.OSType}}', 'uname -m'], '第一個指令詢問引擎，第二個在容器中執行。'],
    quiz: ['在 macOS 上執行 Linux 容器，實際上使用哪一個核心？', ['macOS 的核心', '背景 Linux 虛擬機的核心', '映像檔內附的核心', '瀏覽器的核心'], 1, '映像檔不含核心；桌面工具會先啟動 Linux 虛擬機，再於其中執行容器。'],
    test: { cases: ['掛載的檔案應能雙向讀寫。', '唯讀掛載時，容器內不能修改檔案。', '埠已被使用時，啟動必須失敗並指出原因。'], code: t`echo host > a.txt
docker run --rm -v "$PWD:/work" alpine:3.21 sh -c 'cat /work/a.txt; echo container > /work/b.txt' > out.txt
check '容器讀取主機檔案' 'host' "$(cat out.txt)"
check '主機讀取容器寫入' 'container' "$(cat b.txt)"
check '唯讀掛載不能寫入' 1 "$(status docker run --rm -v "$PWD:/work:ro" alpine:3.21 touch /work/c.txt)"
check '沒有產生檔案' 1 "$(status test -f c.txt)"

docker run -d --name "$run-web" -p 127.0.0.1::80 nginx:1.29-alpine > /dev/null
address=$(docker port "$run-web" 80)
wait_for curl -fs "http://$address"
check '埠轉發' 200 "$(curl -s -o /dev/null -w '%{http_code}' "http://$address")"
check '重複使用同一個埠' 125 "$(status docker run --name "$run-dup" -p "$address:80" nginx:1.29-alpine)"`, debug: '出現 Cannot connect to the Docker daemon 時，先確認桌面程式已啟動完成，再用 docker context ls 檢查是否連到正確的引擎。\n\n掛載後資料夾是空的，通常是路徑錯誤或沒有分享權限；在 Git Bash 中，路徑可能被自動轉換，可在指令前加上 MSYS_NO_PATHCONV=1。', quiz: ['容器回報記憶體不足，但電腦仍有很多可用記憶體，在桌面環境應先檢查？', ['瀏覽器分頁', '虛擬機分配到的記憶體上限', '映像檔名稱', '網域設定'], 1, '容器只能使用虛擬機的資源，上限可在桌面工具的設定中調整。'] }
  },
  'install-linux': {
    why: '在 Linux 上容器直接由主機核心執行，不需要虛擬機。安裝 Docker Engine 應使用官方套件來源，不要使用發行版中過舊的套件，也不要未經閱讀就把網路腳本直接交給 shell 執行。\n\n權限是最重要的部分。加入 docker 群組的使用者，可以掛載主機的任何目錄，因此等同擁有 root 權限，不應隨意授予。較安全的選擇是 rootless：Docker 與 Podman 都支援，容器內的 root 會對應到主機的一般使用者。它需要 /etc/subuid 與 /etc/subgid 設定可用的 UID 範圍；若要在登出後繼續執行服務，還要啟用 linger。rootless 的限制包括預設不能使用 1024 以下的埠，網路效能也可能較低。',
    code: c`echo '--- 引擎狀態'
docker info --format '儲存驅動已設定：{{if .Driver}}是{{end}}'

echo '--- docker 群組等同 root：一般使用者也能讀取主機的 /etc/shadow'
echo "目前使用者是 root 嗎：$([ "$(id -u)" = 0 ] && echo 是 || echo 否)"
head -c1 /etc/shadow > /dev/null 2>&1 || echo '直接讀取：拒絕'
docker run --rm -v /etc:/host:ro alpine:3.21 sh -c 'head -c4 /host/shadow; echo " ← 經由容器讀到了"'

echo '--- rootless Podman 做同樣的事會被擋下'
podman run --rm -v /etc:/host:ro docker.io/library/alpine:3.21 head -c4 /host/shadow 2>&1 | grep -o 'Permission denied'

echo '--- rootless 需要的 UID 範圍'
grep "^$(id -un):" /etc/subuid | awk -F: '{ print "可用 UID 數量：" $3 }'

echo '--- 容器內是 root，主機上是自己'
podman run -d --name rootless-demo docker.io/library/alpine:3.21 sleep 30 > /dev/null 2>&1
podman exec rootless-demo id -un
pid=$(podman inspect -f '{{.State.Pid}}' rootless-demo)
[ "$(stat -c %u "/proc/$pid")" = "$(id -u)" ] && echo '主機上的擁有者是目前使用者'
podman rm -f -t 0 rootless-demo > /dev/null 2>&1

# 安裝與開機啟動（依官方文件設定套件來源之後）
# sudo apt-get install docker-ce docker-ce-cli containerd.io docker-compose-plugin
# sudo systemctl enable --now docker
# rootless 服務在登出後繼續執行：loginctl enable-linger "$USER"`,
    out: '--- 引擎狀態\n儲存驅動已設定：是\n--- docker 群組等同 root：一般使用者也能讀取主機的 /etc/shadow\n目前使用者是 root 嗎：否\n直接讀取：拒絕\nroot ← 經由容器讀到了\n--- rootless Podman 做同樣的事會被擋下\nPermission denied\n--- rootless 需要的 UID 範圍\n可用 UID 數量：65536\n--- 容器內是 root，主機上是自己\nroot\n主機上的擁有者是目前使用者',
    walk: ['範例以屬於 docker 群組的一般使用者執行，證明群組權限足以讀取主機的機密檔案。', 'rootless 模式中，容器內的 root 沒有主機 root 的權限，因此被核心拒絕。', '65536 是一個使用者慣用的範圍大小，足以對應容器內的所有 UID。', 'linger 只影響使用者層級的 systemd 服務。'],
    traps: [['為了省去 sudo，把所有人加入 docker 群組', '等同給予 root 權限。多人共用的主機應採用 rootless，或只授權給管理員。'], ['rootless 模式無法使用 80 埠', '改用 8080 等高位埠，前方再放反向代理；不要為了方便改回 root 執行。']],
    task: ['顯示 Podman 是否以 rootless 執行，並讓目前使用者的服務在登出後繼續執行。', c`podman info --format '{{.Host.Security.Rootless}}'
loginctl enable-linger "$USER"`, ['podman info --format', '{{.Host.Security.Rootless}}', 'loginctl enable-linger'], '第二個指令屬於 systemd，不是 Podman。'],
    quiz: ['為什麼 docker 群組的成員幾乎等同 root？', ['群組密碼與 root 相同', '可以啟動掛載主機目錄並以 root 執行的容器', '可以關閉螢幕', '可以修改映像檔名稱'], 1, 'dockerd 以 root 執行，能控制它的人就能藉由容器存取整台主機。'],
    test: { cases: ['rootless 容器內應顯示為 root，但建立的檔案在主機上屬於自己。', '以其他 UID 執行時，檔案應對應到從屬 UID，而不是主機上的同號使用者。', 'rootless 容器不得讀取只有 root 能讀的主機檔案。'], code: t`pod() { podman run --rm -v "$PWD:/w" docker.io/library/alpine:3.21 "$@" 2>/dev/null; }

check '確認為一般使用者' 1 "$(status test "$(id -u)" = 0)"
check '容器內為 root' 0 "$(pod id -u)"
pod touch /w/by-root
check '主機上屬於自己' "$(id -u)" "$(stat -c %u by-root)"

chmod 777 .
podman run --rm --user 1000 -v "$PWD:/w" docker.io/library/alpine:3.21 touch /w/by-1000 2>/dev/null
start=$(grep "^$(id -un):" /etc/subuid | cut -d: -f2)
check '對應到從屬 UID' "$((start + 999))" "$(stat -c %u by-1000)"

check '不能讀取主機機密檔案' 1 "$(status podman run --rm -v /etc:/host:ro docker.io/library/alpine:3.21 cat /host/shadow)"
podman unshare rm -f by-1000`, debug: '出現 permission denied while trying to connect to the Docker daemon socket 時，先確認服務是否執行，再判斷是否真的需要授權；重新加入群組後要重新登入。\n\nrootless 啟動失敗時，依序檢查 /etc/subuid、是否安裝 uidmap 套件，以及核心是否允許 user namespace。', quiz: ['rootless 容器以 UID 1000 建立檔案，主機上看到的擁有者會是？', ['主機的 UID 1000', '從屬 UID 範圍中的一個號碼', 'root', '沒有擁有者'], 1, '容器內除了 0 以外的 UID，會依序對應到 /etc/subuid 設定的範圍。'] }
  },
  'cli-lifecycle': {
    why: '容器有明確的生命週期：create 建立、start 啟動、stop 停止、rm 刪除；run 則是建立加啟動。停止的容器仍保留可寫層與紀錄，可以再次啟動，也能用來查問題，因此不會自動消失，要自行刪除或一開始就加上 --rm。\n\nstop 會先送出 SIGTERM，讓程式有時間完成收尾，預設等待 10 秒後才以 SIGKILL 強制結束。因此主程序必須能接收訊號：若以 shell 包住程式，訊號可能傳不到，每次停止都要等滿 10 秒，而且結束代碼是 137。restart policy 決定異常結束時是否自動重啟，unless-stopped 適合單機服務；手動停止後不會再啟動。設定（埠、環境變數）在建立後大多不能修改，正確做法是刪除後重新建立。',
    code: c`state() { docker inspect -f '{{.State.Status}}' life; }

docker create --name life nginx:1.29-alpine > /dev/null; echo "create  → $(state)"
docker start life > /dev/null;                            echo "start   → $(state)"
docker pause life > /dev/null;                            echo "pause   → $(state)"
docker unpause life > /dev/null
docker exec life sh -c 'echo kept > /tmp/note'
docker stop life > /dev/null;                             echo "stop    → $(state)"
docker start life > /dev/null
echo "再次啟動，資料仍在：$(docker exec life cat /tmp/note)"
docker rm life > /dev/null 2>&1 || echo '執行中的容器不能直接刪除'
docker rm -f life > /dev/null

echo '--- 訊號：正常處理與忽略的差別'
docker run -d --name good alpine:3.21 sh -c 'trap "echo 收尾完成; exit 0" TERM; while :; do sleep 0.1; done' > /dev/null
docker run -d --name bad alpine:3.21 sh -c 'while :; do sleep 0.1; done' > /dev/null
docker stop -t 2 good bad > /dev/null
docker logs good
docker inspect -f '{{.Name}} 結束代碼 {{.State.ExitCode}}' good bad

echo '--- 自動重啟'
docker run -d --name retry --restart on-failure:2 alpine:3.21 sh -c 'echo 失敗; exit 1' > /dev/null
for _ in $(seq 40); do [ "$(docker inspect -f '{{.State.Status}}' retry)" = exited ] && break; sleep 0.25; done
docker inspect -f '重啟 {{.RestartCount}} 次後停止' retry
docker rm -f good bad retry > /dev/null`,
    out: 'create  → created\nstart   → running\npause   → paused\nstop    → exited\n再次啟動，資料仍在：kept\n執行中的容器不能直接刪除\n--- 訊號：正常處理與忽略的差別\n收尾完成\n/good 結束代碼 0\n/bad 結束代碼 137\n--- 自動重啟\n重啟 2 次後停止',
    walk: ['pause 會凍結程序，記憶體仍被占用；stop 則結束程序。', '137 等於 128＋9，表示被 SIGKILL 強制結束。', 'on-failure:2 只在結束代碼非 0 時重啟，最多兩次，避免無限循環。', 'docker rm -f 會直接強制終止，不等待收尾；正式服務應先 stop。'],
    traps: [['每次 docker stop 都要等 10 秒', '主程序沒有收到或處理 SIGTERM。CMD 使用 JSON 陣列形式，並在程式中處理訊號；必要時加上 --init。'], ['出現 container name is already in use', '同名的舊容器仍存在。先用 docker ps -a 確認內容不需要，再刪除，或改用 --rm。']],
    task: ['以背景方式執行名為 web 的 nginx:1.29-alpine，轉發本機 8080 埠，然後停止並刪除它。', c`docker run -d --name web -p 127.0.0.1:8080:80 nginx:1.29-alpine
docker stop web
docker rm web`, ['docker run -d --name web', '-p 127.0.0.1:8080:80', 'docker stop web', 'docker rm web'], '先正常停止，再刪除，不要直接使用 rm -f。'],
    quiz: ['容器停止後顯示結束代碼 137，通常表示？', ['程式正常完成', '被 SIGKILL 強制結束', '找不到指令', '埠被占用'], 1, '可能是沒有處理 SIGTERM 而逾時，或記憶體超過限制；以 inspect 的 OOMKilled 區分。'],
    test: { cases: ['停止再啟動後，可寫層的資料應保留；刪除重建後則不應存在。', '能處理 SIGTERM 的程式，應在期限內以代碼 0 結束。', '執行中的容器直接刪除必須失敗，且服務不受影響。'], code: t`name="$run-a"
start() { docker run -d --name "$name" alpine:3.21 sh -c 'trap "exit 0" TERM; while :; do sleep 0.1; done' > /dev/null; }
start
docker exec "$name" touch /kept
check '執行中不能刪除' 1 "$(status docker rm "$name")"
check '服務不受影響' 'running' "$(docker inspect -f '{{.State.Status}}' "$name")"

docker stop -t 5 "$name" > /dev/null
check '正常結束' 0 "$(docker inspect -f '{{.State.ExitCode}}' "$name")"
docker start "$name" > /dev/null
check '停止後資料保留' 0 "$(status docker exec "$name" test -f /kept)"

docker rm -f "$name" > /dev/null && start
check '重建後資料消失' 1 "$(status docker exec "$name" test -f /kept)"
check '名稱不能重複' 125 "$(status docker run --name "$name" alpine:3.21 true)"

docker run -d --name "$run-deaf" alpine:3.21 sleep 60 > /dev/null
docker stop -t 1 "$run-deaf" > /dev/null
check '忽略訊號會被強制結束' 137 "$(docker inspect -f '{{.State.ExitCode}}' "$run-deaf")"`, debug: '停止太慢時，用 docker top 容器 查看 PID 1 是哪個程序；若是 sh，代表程式由 shell 包住，沒有直接收到訊號。\n\n容器不斷重啟時，先執行 docker update --restart=no 容器，再以 docker logs 查看原因。', quiz: ['為什麼要讓主程序處理 SIGTERM？', ['可以增加記憶體', '能完成進行中的工作並關閉連線，避免資料遺失', '可以略過健康檢查', 'Docker 要求固定的名稱'], 1, '部署更新時每次都會送出 SIGTERM，正常收尾才能做到不中斷服務。'] }
  },
  'inspect-logs-exec': {
    why: '診斷容器時，由外往內逐步確認。先用 docker ps -a 看狀態與結束代碼，再用 docker logs 看程式輸出，接著以 docker inspect 核對實際設定（埠、環境變數、掛載、限制），最後才用 docker exec 進入容器。這個順序能避免一開始就在容器內盲目尋找。\n\nlogs 只收集主程序的標準輸出與錯誤輸出，因此應用程式應把紀錄寫到這裡，而不是容器內的檔案。inspect 的內容很長，搭配 --format 只取出需要的欄位，也方便寫進腳本。exec 適合查看，不適合修正：在容器內手動修改的檔案，重建後就會消失，也沒有人知道改過什麼。精簡映像檔可能沒有 shell，可另外啟動一個共用網路與程序空間的除錯容器。',
    code: c`docker run -d --name web -e APP_ENV=dev -p 127.0.0.1:8080:80 nginx:1.29-alpine > /dev/null
sleep 1
curl -s http://127.0.0.1:8080/ > /dev/null
curl -s http://127.0.0.1:8080/missing > /dev/null

echo '--- 1. 狀態'
docker ps --filter name=web --format '{{.Names}} {{.State}} {{.Ports}}'

echo '--- 2. 輸出（標準輸出與錯誤輸出分開）'
docker logs web 2>/dev/null | grep -oE '"GET [^"]*" [0-9]+'
docker logs web 2>&1 >/dev/null | grep -o 'open() .* failed'

echo '--- 3. 實際設定'
docker inspect -f '重啟策略：{{.HostConfig.RestartPolicy.Name}}' web
docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' web | grep APP_ENV
docker inspect -f '記憶體不足：{{.State.OOMKilled}}' web

echo '--- 4. 進入容器查看'
docker exec web nginx -v 2>&1 | cut -d/ -f1
docker exec web ls /usr/share/nginx/html

echo '--- 5. 沒有工具時，使用除錯容器共用網路與程序'
docker run --rm --network container:web --pid container:web alpine:3.21 sh -c 'ps | grep -c "[n]ginx: worker" > /dev/null && wget -qO- http://localhost | grep "<title>"'

echo '--- 6. 取出檔案，不必進入容器'
docker cp web:/etc/nginx/nginx.conf - | tar tf -
docker rm -f web > /dev/null`,
    out: '--- 1. 狀態\nweb running 127.0.0.1:8080->80/tcp\n--- 2. 輸出（標準輸出與錯誤輸出分開）\n"GET / HTTP/1.1" 200\n"GET /missing HTTP/1.1" 404\nopen() "/usr/share/nginx/html/missing" failed\n--- 3. 實際設定\n重啟策略：no\nAPP_ENV=dev\n記憶體不足：false\n--- 4. 進入容器查看\nnginx version: nginx\n50x.html\nindex.html\n--- 5. 沒有工具時，使用除錯容器共用網路與程序\n<title>Welcome to nginx!</title>\n--- 6. 取出檔案，不必進入容器\nnginx.conf',
    walk: ['nginx 的存取紀錄在標準輸出，錯誤紀錄在錯誤輸出，因此可以分開查看。', '--tail 100 -f 會先顯示最後 100 行，再持續跟隨；--since 10m 則限定時間。', 'container:web 表示共用該容器的網路或程序空間，不必修改原本的映像檔。', '即使容器已停止，docker logs、inspect 與 cp 仍可使用。'],
    traps: [['docker logs 沒有內容，但程式確實有紀錄', '程式把紀錄寫入檔案，或因緩衝尚未輸出。改寫到標準輸出；Python 可設定 PYTHONUNBUFFERED=1。'], ['進入容器修改設定後恢復正常，重新部署又壞掉', '修改只存在該容器。把設定改在映像檔、掛載檔或環境變數，並重新建立。']],
    task: ['針對容器 web：顯示最後 100 行輸出，再以 --format 顯示它的結束代碼。', c`docker logs --tail 100 web
docker inspect --format '{{.State.ExitCode}}' web`, ['docker logs --tail 100 web', 'docker inspect --format', '{{.State.ExitCode}}'], '兩個大括號中寫的是欄位路徑。'],
    quiz: ['容器已經停止，想知道原因，哪個指令仍然可用？', ['docker exec', 'docker logs', 'docker top', 'docker stats'], 1, '停止的容器仍保留輸出與設定；exec 與 top 需要程序正在執行。'],
    test: { cases: ['標準輸出與錯誤輸出都應被收集，並可分開讀取。', '停止後的容器仍能讀取紀錄與檔案。', '對已停止的容器執行 exec 必須失敗。'], code: t`name="$run-app"
docker run -d --name "$name" -e MODE=demo alpine:3.21 \
  sh -c 'echo to-stdout; echo to-stderr >&2; echo in-file > /tmp/app.log; exit 5' > /dev/null
docker wait "$name" > /dev/null

check '標準輸出' 'to-stdout' "$(docker logs "$name" 2>/dev/null)"
check '錯誤輸出' 'to-stderr' "$(docker logs "$name" 2>&1 >/dev/null)"
check '寫入檔案的內容不在紀錄中' 0 "$(docker logs "$name" 2>&1 | grep -c in-file || true)"
check '停止後仍可取出檔案' 'in-file' "$(docker cp "$name:/tmp/app.log" - | tar xO)"
check '結束代碼' 5 "$(docker inspect -f '{{.State.ExitCode}}' "$name")"
check '環境變數' 1 "$(docker inspect -f '{{json .Config.Env}}' "$name" | grep -c 'MODE=demo')"
check '停止後不能 exec' 1 "$(status docker exec "$name" true)"
check '不存在的容器' 1 "$(status docker inspect "$run-missing")"`, debug: '紀錄太多時加上 --since 與 --until 縮小時間範圍，再加 --timestamps 與其他服務的時間比對。\n\ninspect 的格式寫錯會出現 template 錯誤；先用 docker inspect 容器 | less 找到欄位位置，再寫成路徑。', quiz: ['映像檔沒有 shell，如何檢查該容器的網路？', ['無法檢查', '啟動除錯容器並使用 --network container:名稱', '把 shell 複製到主機', '修改 DNS 伺服器'], 1, '除錯容器共用相同的網路空間，因此看到的 localhost 與連線完全一致。'] }
  },
  'ports-env': {
    why: '容器有自己的網路，主機預設連不到它。-p 主機位址:主機埠:容器埠 建立轉發；省略主機位址時會綁定所有網路介面，同一網路的人都能連線，而且 Docker 的規則可能繞過 ufw 等防火牆設定。因此開發用的服務，尤其資料庫，應固定寫成 127.0.0.1。Dockerfile 的 EXPOSE 只是說明，不會真的開放。\n\n環境變數適合傳入隨環境改變的一般設定，例如埠號、紀錄等級與服務網址，讓同一個映像檔能用在開發與正式環境。它不適合存放密碼：docker inspect、錯誤回報與子程序都可能看到。另外，容器內的服務必須監聽 0.0.0.0；若只監聽 127.0.0.1，只有容器自己能連線，即使設定了轉發也沒有用。',
    code: c`cd "$(mktemp -d)"
cat > server.js <<'EOF'
const http = require('node:http');
const { HOST = '0.0.0.0', PORT = 3000, APP_ENV = 'development' } = process.env;
http.createServer((req, res) => res.end('env=' + APP_ENV + '\n')).listen(PORT, HOST);
EOF
app() { docker run -d --rm -v "$PWD:/app:ro" "$@" node:22-alpine node /app/server.js > /dev/null; }
get() { curl -s --retry 10 --retry-all-errors --retry-delay 1 --max-time 3 "$1" || echo '連不到'; }

echo '--- 同一個映像檔，不同設定'
app --name dev  -p 127.0.0.1:3001:3000
app --name prod -p 127.0.0.1:3002:8080 -e APP_ENV=production -e PORT=8080
get http://127.0.0.1:3001; get http://127.0.0.1:3002

echo '--- 綁定的位址'
docker port dev
docker run -d --rm --name public -p 8080:80 nginx:1.29-alpine > /dev/null
docker port public | head -1

echo '--- 容器內只監聽 127.0.0.1：有轉發仍連不到'
app --name local -p 127.0.0.1:3003:3000 -e HOST=127.0.0.1
sleep 1
curl -s --max-time 3 http://127.0.0.1:3003 || echo '連不到'

echo '--- 從檔案讀取設定'
printf 'APP_ENV=staging\nLOG_LEVEL=info\n' > app.env
docker run --rm --env-file app.env alpine:3.21 sh -c 'echo $APP_ENV $LOG_LEVEL'

echo '--- 環境變數會被 inspect 看見，不可放密碼'
docker inspect -f '{{range .Config.Env}}{{println .}}{{end}}' prod | grep APP_ENV
docker rm -f dev prod public local > /dev/null`,
    out: '--- 同一個映像檔，不同設定\nenv=development\nenv=production\n--- 綁定的位址\n3000/tcp -> 127.0.0.1:3001\n80/tcp -> 0.0.0.0:8080\n--- 容器內只監聽 127.0.0.1：有轉發仍連不到\n連不到\n--- 從檔案讀取設定\nstaging info\n--- 環境變數會被 inspect 看見，不可放密碼\nAPP_ENV=production',
    walk: ['冒號左邊是主機，右邊是容器；3002:8080 表示從主機 3002 連到容器 8080。', '0.0.0.0:8080 代表所有介面都能連線，開發時應避免。', '主機埠留空（127.0.0.1::3000）會自動分配，再用 docker port 查詢，適合測試。', '--env-file 每行一個 KEY=VALUE，不會去除引號，與 shell 的寫法不同。'],
    traps: [['埠轉發已設定，瀏覽器仍顯示連線重設', '程式只監聽 127.0.0.1。改成 0.0.0.0，再以 docker logs 確認監聽位址。'], ['資料庫使用 -p 5432:5432，不久後出現陌生登入', '它綁定到所有介面。改成 127.0.0.1:5432:5432；只供其他容器使用時，根本不需要 -p。']],
    task: ['執行一次性的 nginx:1.29-alpine：只允許本機連線到 8080，並設定環境變數 APP_ENV=dev。', c`docker run --rm -p 127.0.0.1:8080:80 -e APP_ENV=dev nginx:1.29-alpine`, ['docker run --rm', '-p 127.0.0.1:8080:80', '-e APP_ENV=dev'], '選項都要寫在映像檔名稱之前。'],
    quiz: ['-p 8080:80 與 -p 127.0.0.1:8080:80 的差別是？', ['完全相同', '前者允許其他電腦連線，後者只允許本機', '前者使用 UDP', '後者會改變容器埠'], 1, '沒有指定主機位址時，會綁定所有網路介面。'],
    test: { cases: ['環境變數應傳入容器，並可覆寫預設值。', '只綁定本機時，主機位址必須是 127.0.0.1。', '沒有設定轉發時，主機不應出現任何對應的埠；EXPOSE 不算。'], code: t`name="$run-web"
docker run -d --name "$name" -p 127.0.0.1::80 nginx:1.29-alpine > /dev/null
address=$(docker port "$name" 80)
check '只綁定本機' '127.0.0.1' "§{address%:*}"
wait_for curl -fs "http://$address"
check '可以連線' 0 "$(status curl -fs "http://$address")"

docker run -d --name "$run-hidden" nginx:1.29-alpine > /dev/null
check '映像檔有 EXPOSE' 1 "$(docker inspect -f '{{len .Config.ExposedPorts}}' "$run-hidden")"
check '沒有對外開放' '' "$(docker port "$run-hidden")"

show() { docker run --rm "$@" alpine:3.21 sh -c 'echo "§{MODE:-default}"'; }
check '沒有設定時使用預設' 'default' "$(show)"
check '設定值' 'dev' "$(show -e MODE=dev)"
printf 'MODE=file\n' > app.env
check '從檔案讀取' 'file' "$(show --env-file app.env)"
check '-e 優先於檔案' 'cli' "$(show --env-file app.env -e MODE=cli)"
check '檔案不存在時失敗' 125 "$(status docker run --rm --env-file missing alpine:3.21 true)"`, debug: '連不到服務時，分三段確認：容器內 docker exec 名稱 wget -qO- http://127.0.0.1:埠；轉發設定 docker port 名稱；最後才從主機連線。\n\n第一段成功而主機失敗，通常是監聽位址或埠號寫反。', quiz: ['Dockerfile 寫了 EXPOSE 80，主機能直接連到嗎？', ['可以，固定使用 80 埠', '不行，仍要使用 -p 建立轉發', '只有 Windows 可以', '重新啟動後可以'], 1, 'EXPOSE 是給使用者與工具看的說明，並不會開放主機的埠。'] }
  },
  'resources-health': {
    why: '沒有限制的容器可以用盡整台主機的資源。至少應設定記憶體、CPU 與程序數量：超過記憶體限制時，核心會強制終止程序（OOMKilled，代碼 137）；超過 CPU 限制則只會變慢。數值應先觀察實際用量再決定，並保留尖峰空間。\n\n程序存在不代表服務正常，它可能卡住或還在啟動。healthcheck 會定期在容器內執行指令，依結果標示 starting、healthy 或 unhealthy。單獨使用 Docker 時，它只會標示狀態，不會自動重啟；Compose 可以用它決定啟動順序。檢查內容應輕量，並只反映這個服務本身：若把外部資料庫也納入，資料庫短暫中斷就會讓所有容器同時被視為故障。',
    code: c`echo '--- 限制確實寫入設定'
docker run -d --name limited --memory 128m --cpus 0.5 --pids-limit 100 nginx:1.29-alpine > /dev/null
docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.NanoCpus}} {{.HostConfig.PidsLimit}}' limited |
  awk '{ printf "記憶體 %d MB、CPU %.1f、程序 %d\n", $1 / 1048576, $2 / 1e9, $3 }'

echo '--- 超過記憶體限制'
docker run --name hungry --memory 32m --memory-swap 32m node:22-alpine \
  node -e 'const a = []; for (;;) a.push(Buffer.alloc(1e7, 1))' > /dev/null 2>&1 || echo "結束代碼 $?"
docker inspect -f '因記憶體不足終止：{{.State.OOMKilled}}' hungry

echo '--- 健康檢查：由未就緒變成正常，再變成異常'
docker run -d --name checked \
  --health-cmd 'test -f /tmp/ready' --health-interval 1s --health-retries 2 --health-start-period 20s \
  alpine:3.21 sleep 60 > /dev/null
health() { docker inspect -f '{{.State.Health.Status}}' checked; }
wait_health() { for _ in $(seq 60); do [ "$(health)" = "$1" ] && break; sleep 0.25; done; health; }
health
docker exec checked touch /tmp/ready && wait_health healthy
docker exec checked rm /tmp/ready && wait_health unhealthy
docker inspect -f '程序仍在執行：{{.State.Running}}' checked

docker rm -f limited hungry checked > /dev/null`,
    out: '--- 限制確實寫入設定\n記憶體 128 MB、CPU 0.5、程序 100\n--- 超過記憶體限制\n結束代碼 137\n因記憶體不足終止：true\n--- 健康檢查：由未就緒變成正常，再變成異常\nstarting\nhealthy\nunhealthy\n程序仍在執行：true',
    walk: ['--memory-swap 與 --memory 相同時，不允許使用交換空間，結果較容易預測。', 'start-period 期間的失敗不計入次數，適合啟動較慢的服務。', 'unhealthy 時容器仍在執行，需要由編排工具或監控採取行動。', '執行中的即時用量，可用 docker stats --no-stream 查看。'],
    traps: [['容器偶爾消失，紀錄沒有任何錯誤', '可能遭 OOM 終止，程式沒有機會寫紀錄。查看 inspect 的 OOMKilled，再調整限制或修正記憶體使用。'], ['健康檢查使用 curl，卻一直是 unhealthy', '精簡映像檔可能沒有 curl。改用映像檔已有的工具，例如 alpine 的 wget 或應用程式自帶的檢查指令。']],
    task: ['以背景執行名為 limited 的 nginx:1.29-alpine：記憶體 256 MB、CPU 0.5、程序最多 100。', c`docker run -d --name limited --memory 256m --cpus 0.5 --pids-limit 100 nginx:1.29-alpine`, ['--memory 256m', '--cpus 0.5', '--pids-limit 100'], '三個限制分別對應三個選項。'],
    quiz: ['單獨使用 docker run 時，容器變成 unhealthy 會發生什麼事？', ['自動刪除', '自動重啟', '只標示狀態，容器繼續執行', '主機重新開機'], 2, 'restart policy 只看程序是否結束；要依健康狀態處理，需要編排工具或監控。'],
    test: { cases: ['在限制內的工作應正常完成。', '啟動寬限期內的失敗，不應立即標示為 unhealthy。', '超過記憶體限制時必須被終止，並能由 inspect 辨識原因。'], code: t`limited() { docker run --name "$1" --memory 64m --memory-swap 64m node:22-alpine node -e "$2"; }
check '限制內正常' 0 "$(status limited "$run-ok" 'Buffer.alloc(1e7, 1)')"
check '不是記憶體不足' 'false' "$(docker inspect -f '{{.State.OOMKilled}}' "$run-ok")"
result=$(status limited "$run-big" 'const a = []; for (;;) a.push(Buffer.alloc(1e7, 1))')
check '超過限制被終止' 137 "$result"
check '標示記憶體不足' 'true' "$(docker inspect -f '{{.State.OOMKilled}}' "$run-big")"

checked() {
  docker run -d --name "$1" --health-cmd "$2" --health-interval 1s --health-retries 1 \
    --health-start-period "$3" alpine:3.21 sleep 60 > /dev/null
}
is() { [ "$(docker inspect -f '{{.State.Health.Status}}' "$1")" = "$2" ]; }
checked "$run-good" true 0s
checked "$run-bad" false 0s
checked "$run-slow" false 60s
wait_for is "$run-good" healthy
wait_for is "$run-bad" unhealthy
check '正常服務' 0 "$(status is "$run-good" healthy)"
check '異常服務仍在執行' 'true' "$(docker inspect -f '{{.State.Running}}' "$run-bad")"
check '寬限期內不判定異常' 0 "$(status is "$run-slow" starting)"`, debug: '健康檢查失敗時，查看最近的輸出：docker inspect -f \'{{json .State.Health.Log}}\' 容器，裡面包含指令的結束代碼與訊息。\n\n記憶體問題要看趨勢：持續上升代表可能洩漏，只有尖峰超過則應調整限制或降低同時處理量。', quiz: ['為什麼健康檢查不應順便檢查外部資料庫？', ['資料庫沒有網址', '資料庫短暫中斷時，所有應用容器會一起被判定故障', '會用完磁碟', 'Docker 禁止連線'], 1, '健康檢查應反映服務自身狀態；依賴的狀況應由監控與程式的錯誤處理負責。'] }
  },
  'contexts-sockets': {
    why: 'docker 指令本身不執行容器，而是連線到某個引擎。context 保存「連到哪裡」的設定，可以是本機 socket，也可以是透過 SSH 連線的遠端主機。因此同一個指令，切換 context 後就會作用在另一台機器；在正式主機誤刪容器，常常就是忘記目前的 context。\n\n/var/run/docker.sock 是引擎的控制入口，能使用它的程式可以建立任意容器、掛載主機目錄，等同擁有主機的 root 權限。部分管理工具要求把它掛進容器，加上 :ro 也沒有保護作用，因為唯讀只影響檔案本身，仍可透過它送出請求。遠端連線應使用 SSH，不要直接開放 2375 埠，那是沒有加密也沒有驗證的入口。',
    code: c`# 使用獨立的設定資料夾，不影響自己原本的 context
export DOCKER_CONFIG="$(mktemp -d)"

echo '--- 建立 context'
docker context create staging --description '測試主機' --docker host=ssh://deploy@staging.example.com > /dev/null 2>&1
docker context create local-copy --docker host=unix:///var/run/docker.sock > /dev/null 2>&1
docker context ls --format '{{.Name}}{{if .Current}} ← 目前{{end}}'

echo '--- 只對單一指令指定，比切換更安全'
docker --context local-copy version --format '連線成功：{{.Server.Os}}'

echo '--- 切換後，所有指令都會送到新的位置'
docker context use staging > /dev/null 2>&1
docker context show
docker context use default > /dev/null 2>&1

echo '--- 腳本中的防護：確認目標才繼續'
expected=default
[ "$(docker context show)" = "$expected" ] && echo '目標正確，可以執行'

echo '--- DOCKER_HOST 會蓋過 context'
DOCKER_HOST=tcp://127.0.0.1:1 docker version > /dev/null 2>&1 || echo '指令改連到 DOCKER_HOST，因此失敗'

echo '--- 為什麼 docker.sock 不能隨意掛載：:ro 也擋不住'
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock:ro alpine:3.21 sh -c '
  printf "GET /containers/json HTTP/1.0\r\n\r\n" | nc local:/var/run/docker.sock | head -1' | tr -d '\r'`,
    out: '--- 建立 context\ndefault ← 目前\nlocal-copy\nstaging\n--- 只對單一指令指定，比切換更安全\n連線成功：linux\n--- 切換後，所有指令都會送到新的位置\nstaging\n--- 腳本中的防護：確認目標才繼續\n目標正確，可以執行\n--- DOCKER_HOST 會蓋過 context\n指令改連到 DOCKER_HOST，因此失敗\n--- 為什麼 docker.sock 不能隨意掛載：:ro 也擋不住\nHTTP/1.0 200 OK',
    walk: ['DOCKER_CONFIG 指定設定資料夾，適合測試或自動化時隔離環境。', '--context 只影響該次指令，不會留下切換後忘記還原的風險。', '優先順序為 DOCKER_HOST、DOCKER_CONTEXT、目前選用的 context。', '最後一行的 200 OK，表示容器內的程式已能直接控制引擎。'],
    traps: [['在正式主機執行了原本要在本機執行的清理指令', '切換後忘記還原。操作遠端時使用 --context，並在終端機提示字元顯示目前的 context。'], ['為了遠端管理，開放 tcp 2375 埠', '任何連得到的人都能取得主機控制權。改用 SSH context，或使用雙向 TLS 的 2376。']],
    task: ['列出所有 context，再以 staging 這個 context 查看遠端容器，但不要切換目前的 context。', c`docker context ls
docker --context staging ps`, ['docker context ls', 'docker --context staging ps'], '選項放在 docker 與子指令之間。'],
    quiz: ['以 :ro 掛載 docker.sock，能防止容器控制主機嗎？', ['可以', '不行，仍能透過它送出任何 API 請求', '只在 Linux 可以', '加上密碼就可以'], 1, '唯讀掛載只防止修改 socket 檔案本身，不限制經由它進行的通訊。'],
    test: { cases: ['以 --context 執行單一指令，不應改變目前的選擇。', 'DOCKER_HOST 存在時，應優先於 context。', '指向不存在的主機或名稱時必須失敗，不可退回本機執行。'], code: t`export DOCKER_CONFIG="$PWD/config"
docker context create good --docker host=unix:///var/run/docker.sock > /dev/null
docker context create broken --docker host=tcp://127.0.0.1:1 > /dev/null

check '預設 context' 'default' "$(docker context show)"
check '指定可用的 context' 0 "$(status docker --context good version)"
check '目前選擇不變' 'default' "$(docker context show)"
check '指定失效的 context' 1 "$(status docker --context broken version)"

docker context use good > /dev/null
check '已切換' 'good' "$(docker context show)"
check '環境變數優先' 1 "$(DOCKER_HOST=tcp://127.0.0.1:1 status docker version)"
check '不存在的名稱' 1 "$(status docker context use missing)"
check '失敗後選擇不變' 'good' "$(docker context show)"

guard() { [ "$(docker context show)" = default ] || return 9; }
check '防護會阻止非預期目標' 9 "$(status guard)"
docker context use default > /dev/null
check '目標正確時通過' 0 "$(status guard)"`, debug: '指令結果與預期主機不符時，依序檢查 echo $DOCKER_HOST、docker context show，以及 docker info 顯示的主機名稱（Name）。\n\nSSH context 失敗時，先直接執行 ssh 使用者@主機 docker version，確認登入與權限都正常。', quiz: ['自動化腳本要操作遠端主機，哪種方式較安全？', ['先 docker context use，再執行一連串指令', '每個指令都明確指定 --context', '開放 2375 埠', '把正式主機設為預設'], 1, '明確指定不會影響後續工作，也能從紀錄看出實際操作的目標。'] }
  },
  'foundation-lab': {
    why: '這個實戰把前面的觀念組合成一個受控的網站容器：只允許本機連線、限制資源、設定健康檢查、以唯讀方式執行，並完成診斷與清理。重點不是記住所有選項，而是知道每個選項在防止哪種問題。\n\n啟動後要主動驗證，而不是看到指令沒有錯誤就結束：確認健康狀態、實際發出請求、核對限制是否生效，再模擬一次故障，練習由外往內的診斷順序。清理時只處理自己建立的名稱。docker system prune 會刪除所有停止的容器與未使用的網路，加上 -a --volumes 甚至會刪除其他專案的映像檔與資料，不應當成日常指令。',
    code: c`cd "$(mktemp -d)"
mkdir site && echo '<h1>Hello</h1>' > site/index.html

docker run -d --name first-web \
  -p 127.0.0.1:8080:80 \
  --memory 128m --cpus 0.5 --pids-limit 100 \
  --read-only --tmpfs /var/cache/nginx --tmpfs /run \
  --security-opt no-new-privileges \
  --health-cmd 'wget -qO- http://127.0.0.1/ > /dev/null' --health-interval 1s \
  -v "$PWD/site:/usr/share/nginx/html:ro" \
  nginx:1.29-alpine > /dev/null

for _ in $(seq 60); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' first-web)" = healthy ] && break; sleep 0.25
done

echo '--- 驗證'
docker inspect -f '健康：{{.State.Health.Status}}' first-web
curl -s http://127.0.0.1:8080
echo "連線位址：$(docker port first-web 80)"
docker inspect -f '唯讀：{{.HostConfig.ReadonlyRootfs}}' first-web
docker exec first-web touch /etc/x 2>&1 | grep -o 'Read-only file system'

echo '--- 內容更新不必重建容器'
echo '<h1>Version 2</h1>' > site/index.html
curl -s http://127.0.0.1:8080

echo '--- 模擬故障並診斷'
rm site/index.html
curl -s -o /dev/null -w 'HTTP %{http_code}\n' http://127.0.0.1:8080
docker logs --tail 5 first-web 2>&1 | grep -oE 'directory index .* is forbidden' | head -1

echo '--- 只清理自己建立的容器'
docker stop -t 5 first-web > /dev/null && docker rm first-web > /dev/null
docker ps -a --filter name=first-web --format '{{.Names}}' | wc -l | tr -d ' '`,
    out: '--- 驗證\n健康：healthy\n<h1>Hello</h1>\n連線位址：127.0.0.1:8080\n唯讀：true\nRead-only file system\n--- 內容更新不必重建容器\n<h1>Version 2</h1>\n--- 模擬故障並診斷\nHTTP 403\ndirectory index of "/usr/share/nginx/html/" is forbidden\n--- 只清理自己建立的容器\n0',
    walk: ['唯讀模式下，nginx 仍需要寫入快取與 PID 檔，因此以 tmpfs 提供暫時空間。', '等待健康狀態，比固定 sleep 幾秒更可靠。', '網站內容以唯讀掛載提供，容器內無法修改主機檔案。', '403 加上紀錄中的 forbidden，說明目錄存在但缺少首頁檔案。'],
    traps: [['加上 --read-only 後，容器立刻停止', '程式需要寫入特定目錄。從 docker logs 找出路徑，以 --tmpfs 或 volume 提供，不要直接取消唯讀。'], ['用 docker system prune -a --volumes 清理練習', '可能刪除其他專案的資料。只刪除自己命名的資源，或以 label 篩選。']],
    task: ['啟動名為 first-web 的 nginx:1.29-alpine：背景執行、只允許本機 8080、記憶體 128 MB、CPU 0.5，接著用 curl 確認。', c`docker run -d --name first-web -p 127.0.0.1:8080:80 --memory 128m --cpus 0.5 nginx:1.29-alpine
curl --retry 5 --retry-all-errors http://127.0.0.1:8080`, ['--name first-web', '-p 127.0.0.1:8080:80', '--memory 128m', '--cpus 0.5', 'curl'], '服務啟動需要一點時間，因此讓 curl 自動重試。'],
    quiz: ['以 --read-only 執行容器，主要好處是？', ['執行速度加倍', '程式被入侵時，無法在根檔案系統寫入或修改檔案', '不再需要映像檔', '可以取消記憶體限制'], 1, '攻擊者較難留下惡意程式；必要的寫入位置再以 tmpfs 或 volume 明確提供。'],
    test: { cases: ['服務應變成 healthy，並回傳掛載的內容。', '只提供必要的寫入位置，其他路徑必須拒絕寫入。', '內容檔案不存在時應回傳錯誤，而不是假裝正常。'], code: t`mkdir site && echo 'hello' > site/index.html
name="$run-web"
docker run -d --name "$name" -p 127.0.0.1::80 --memory 128m --read-only \
  --tmpfs /var/cache/nginx --tmpfs /run -v "$PWD/site:/usr/share/nginx/html:ro" \
  --health-cmd 'wget -qO- http://127.0.0.1/ > /dev/null' --health-interval 1s nginx:1.29-alpine > /dev/null
healthy() { [ "$(docker inspect -f '{{.State.Health.Status}}' "$name")" = healthy ]; }
wait_for healthy
check '健康' 0 "$(status healthy)"

url="http://$(docker port "$name" 80)"
code() { curl -s -o /dev/null -w '%{http_code}' "$url$1"; }
check '內容正確' 'hello' "$(curl -s "$url")"
check '找不到的頁面' 404 "$(code /missing)"
check '根目錄唯讀' 1 "$(status docker exec "$name" touch /etc/x)"
check '暫存目錄可寫' 0 "$(status docker exec "$name" touch /run/x)"
check '掛載內容唯讀' 1 "$(status docker exec "$name" touch /usr/share/nginx/html/x)"
check '限制已生效' 134217728 "$(docker inspect -f '{{.HostConfig.Memory}}' "$name")"

rm site/index.html
check '缺少首頁' 403 "$(code /)"`, debug: '容器啟動後立即停止，先看 docker logs；唯讀模式常見的訊息是 mkdir 或 open 失敗，後面就是需要開放的路徑。\n\n健康檢查失敗但從主機連線正常時，檢查健康指令使用的位址：容器內 localhost 可能先解析成 IPv6，而服務只監聽 IPv4。', quiz: ['啟動腳本為什麼應等待健康狀態，而不是固定 sleep 5？', ['sleep 會消耗記憶體', '啟動時間不固定，等待實際狀態較快也較可靠', 'Docker 不支援 sleep', '可以省略紀錄'], 1, '固定時間不是太長就是太短；檢查真實狀態並設定上限，才能穩定運作。'] }
  }
};
