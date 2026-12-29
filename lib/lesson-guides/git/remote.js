import { code as c } from '../code.js';
import { shellTest as t } from './shell-test.js';

export default {
  'remote-model': {
    why: 'remote 是另一份 repository 的網址簡稱，origin 只是 clone 時自動使用的預設名稱，可以改成其他名字，也可以同時有多個。遠端可以是 GitHub，也可以是同一台電腦的資料夾；本專區用資料夾模擬伺服器，指令完全相同。\n\n要分清三種分支：伺服器上的 main、本機的 main，以及 origin/main。最後者稱為遠端追蹤分支，它是「上次連線時，伺服器的 main 在哪裡」的本機紀錄，不會自動更新，只有 fetch、pull 或 push 才會改變。upstream 則是本機分支預設對應的遠端分支，設定後就能直接輸入 git push 與 git pull，status 也會顯示領先或落後幾筆。',
    code: c`cd "$(mktemp -d)"
git init -q --bare server.git
git clone -q server.git ming 2>/dev/null
git clone -q server.git hua 2>/dev/null

cd ming
echo 1 > app.txt && git add . && git commit -qm "feat: first"
git push -q -u origin main
echo '--- 遠端網址'
git remote -v | sed "s#$(dirname "$PWD")#..#"
echo '--- 本機分支與 upstream'
git for-each-ref --format='%(refname:short) -> %(upstream:short)' refs/heads

# 同事推送新提交
cd ../hua
git pull -q origin main
echo 2 >> app.txt && git commit -qam "feat: second" && git push -q origin main

cd ../ming
echo '--- 尚未連線：紀錄還是舊的'
git status --short --branch
git log -1 --format='origin/main：%s' origin/main
echo '--- fetch 之後'
git fetch -q
git status --short --branch
git log -1 --format='origin/main：%s' origin/main
git log -1 --format='main：%s' main`,
    out: '--- 遠端網址\norigin	../server.git (fetch)\norigin	../server.git (push)\n--- 本機分支與 upstream\nmain -> origin/main\n--- 尚未連線：紀錄還是舊的\n## main...origin/main\norigin/main：feat: first\n--- fetch 之後\n## main...origin/main [behind 1]\norigin/main：feat: second\nmain：feat: first',
    walk: ['--bare 建立沒有工作檔案的 repository，適合當作伺服器。', 'status 顯示的 behind 1 是依本機紀錄計算，因此先 fetch 才準確。', 'fetch 只更新 origin/main，本機 main 與工作檔案都不會改變。', 'git branch -vv 也能查看每個分支對應的 upstream。'],
    traps: [['status 顯示已是最新，但同事明明推送了新內容', '它只和本機的 origin/main 比較。先執行 git fetch，再看 status。'], ['推送時顯示 no upstream branch', '新分支尚未設定對應關係。第一次使用 git push -u origin 分支名稱。']],
    task: ['列出所有遠端的網址，再顯示每個本機分支對應的 upstream。', c`git remote -v
git branch -vv`, ['git remote -v', 'git branch -vv'], '第二個指令要用兩個 v，才會顯示對應的遠端分支。'],
    quiz: ['origin/main 代表什麼？', ['伺服器目前的即時狀態', '上次連線時，伺服器 main 所在位置的本機紀錄', '本機的 main 分支', 'GitHub 的網址'], 1, '它儲存在本機，必須透過 fetch、pull 或 push 才會更新。'],
    test: { cases: ['fetch 之後，origin/main 應更新，本機 main 不變。', '遠端沒有新內容時，重複 fetch 不應改變任何分支。', '遠端網址不存在時應失敗，原有紀錄必須保留。'], code: t`git init -q --bare -b main server.git
git clone -q server.git a 2>/dev/null
cd a && git switch -qc main 2>/dev/null || true
commit f.txt 1 "one" && git push -q -u origin main
git clone -q ../server.git ../b
cd ../b && commit f.txt 2 "two" && git push -q
cd ../a

old=$(git rev-parse main)
check '連線前紀錄未更新' "$old" "$(git rev-parse origin/main)"
git fetch -q
check '本機分支不變' "$old" "$(git rev-parse main)"
check '落後一筆' 1 "$(git rev-list --count main..origin/main)"

seen=$(git rev-parse origin/main)
git fetch -q
check '重複執行沒有改變' "$seen" "$(git rev-parse origin/main)"

git remote set-url origin ../missing.git
check '網址錯誤時失敗' 128 "$(status git fetch)"
check '紀錄仍保留' "$seen" "$(git rev-parse origin/main)"`, debug: '先用 git remote -v 確認網址，再用 git ls-remote origin 直接查詢伺服器目前有哪些分支；它不使用本機紀錄。\n\nls-remote 成功但 origin/main 沒有更新時，檢查 git config --get-all remote.origin.fetch，單一分支的 clone 只會追蹤一個分支。', quiz: ['哪個指令會直接查詢伺服器，而不是讀取本機紀錄？', ['git branch -r', 'git ls-remote origin', 'git log origin/main', 'git status'], 1, '其他三個都只讀取本機儲存的資料，未連線時內容可能已過時。'] }
  },
  clone: {
    why: 'clone 會下載完整歷史、建立 origin，並取出預設分支的檔案。完整的歷史讓你能離線查詢、比較與提交，一般專案應維持這種方式。\n\n專案很大時有三種選擇。--depth 1 只取最近一次提交，適合用完即丟的 CI；但看不到歷史，也無法正確使用 blame 或計算 merge base。--filter=blob:none 保留全部提交，檔案內容則在需要時才下載，適合日常開發大型專案。--single-branch 只追蹤一個分支。淺層複本日後可用 git fetch --unshallow 補齊。clone 不會取得別人的 hooks 與本機設定，但不熟悉的專案仍可能在安裝套件或執行腳本時帶來風險，執行前要先閱讀。',
    code: c`cd "$(mktemp -d)"
git init -q source && cd source
for n in 1 2 3 4 5; do echo "$n" > app.txt; git add . && git commit -qm "第 $n 版"; done
git branch docs
cd ..
url="file://$PWD/source"

git clone -q "$url" full
echo "完整：$(git -C full rev-list --count HEAD) 筆提交，$(git -C full branch -r | grep -vc HEAD) 個遠端分支"

git clone -q --depth 1 "$url" shallow
echo "淺層：$(git -C shallow rev-list --count HEAD) 筆提交"
git -C shallow rev-parse --is-shallow-repository
git -C shallow branch -r

echo '--- 補齊歷史'
git -C shallow fetch -q --unshallow
echo "補齊後：$(git -C shallow rev-list --count HEAD) 筆提交"

git -C source config uploadpack.allowFilter true
git clone -q --filter=blob:none "$url" partial
echo '--- 部分複本：提交齊全，舊檔案內容尚未下載'
echo "提交：$(git -C partial rev-list --count HEAD) 筆"
echo "缺少的物件：$(git -C partial rev-list --objects --all --missing=print | grep -c '^?')"
git -C partial show HEAD~4:app.txt
echo "讀取一個舊檔後：$(git -C partial rev-list --objects --all --missing=print | grep -c '^?')"`,
    out: '完整：5 筆提交，2 個遠端分支\n淺層：1 筆提交\ntrue\n  origin/HEAD -> origin/main\n  origin/main\n--- 補齊歷史\n補齊後：5 筆提交\n--- 部分複本：提交齊全，舊檔案內容尚未下載\n提交：5 筆\n缺少的物件：4\n1\n讀取一個舊檔後：3',
    walk: ['--depth 會自動啟用 --single-branch，因此看不到 docs 分支。', '對本機資料夾要使用 file:// 開頭，淺層選項才會生效。', '部分複本讀取舊檔時會自動連線下載，離線時可能失敗。', '想指定資料夾名稱，寫在網址後面，例如 git clone URL my-app。'],
    traps: [['CI 使用淺層複本，git describe 或版本計算失敗', '缺少 tag 與歷史。在 actions/checkout 設定 fetch-depth: 0，或只對需要的工作取得完整歷史。'], ['在 GitHub 按下 Download ZIP 後，無法提交或更新', 'ZIP 沒有 .git 資料夾。需要參與開發時使用 git clone。']],
    task: ['從 URL 以部分複本方式下載到 repo 資料夾：保留所有提交，檔案內容需要時才取得。', c`git clone --filter=blob:none URL repo`, ['git clone', '--filter=blob:none', 'URL repo'], '過濾 blob 就是延後下載檔案內容。'],
    quiz: ['日常開發大型專案，又需要查詢完整提交歷史，最適合哪一種？', ['--depth 1', '--filter=blob:none', 'Download ZIP', '--no-checkout'], 1, '部分複本擁有全部提交，只延後下載檔案內容。'],
    test: { cases: ['完整複本的提交數與分支都應與來源一致。', '淺層複本只有一筆，補齊後要與完整複本相同。', '來源不存在時應失敗，且不留下資料夾。'], code: t`git init -q -b main source && cd source
for n in 1 2 3; do commit a.txt "$n" "v$n"; done
git branch docs && cd ..
url="file://$PWD/source"

git clone -q "$url" full
check '完整提交' 3 "$(git -C full rev-list --count HEAD)"
check '包含其他分支' 0 "$(status git -C full rev-parse origin/docs)"

git clone -q --depth 1 "$url" shallow
check '淺層只有一筆' 1 "$(git -C shallow rev-list --count HEAD)"
check '檔案內容仍完整' '1 2 3' "$(xargs < shallow/a.txt)"
check '沒有其他分支' 128 "$(status git -C shallow rev-parse origin/docs)"

git -C shallow fetch -q --unshallow
check '補齊後相同' "$(git -C full rev-parse HEAD~2)" "$(git -C shallow rev-parse HEAD~2)"

check '來源不存在' 128 "$(status git clone "file://$PWD/none" broken)"
check '不留下資料夾' 1 "$(status test -d broken)"`, debug: '歷史比預期少時，執行 git rev-parse --is-shallow-repository；結果為 true 就代表是淺層複本。\n\n下載中斷時，網路或檔案太大是常見原因，可先用 --filter=blob:none 完成，再逐步取得需要的內容。', quiz: ['在淺層複本中執行 git blame，結果為什麼可能誤導？', ['blame 需要網路', '較早的提交不存在，內容會全部算在最早可見的提交', '它只支援 main', '檔案內容不完整'], 1, '歷史被截斷後，Git 無法繼續往前追查，因此會停在邊界的提交。'] }
  },
  'fetch-pull': {
    why: 'fetch 只下載資料並更新 origin/* 紀錄，不會碰到你的檔案，隨時執行都安全。pull 則等於 fetch 之後立刻整合到目前分支，因此可能產生合併提交或衝突。把兩步分開，就能先查看別人改了什麼，再決定如何整合。\n\n當本機與遠端都有新提交時，pull 需要知道整合方式：--ff-only 只允許快轉，分岔就停止；--rebase 把自己的提交重播到遠端之後；--no-rebase 則建立合併提交。建議把 pull.ff 設為 only 當作安全預設，遇到分岔時再刻意選擇。--prune 會清除伺服器已刪除的分支紀錄，避免列表越積越多。',
    code: c`cd "$(mktemp -d)"
git init -q --bare server.git
git clone -q server.git ming 2>/dev/null && cd ming
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit app.txt 1 "base" && git push -q -u origin main
git push -q origin main:old-branch && git fetch -q
git clone -q ../server.git ../hua
( cd ../hua; commit hua.txt 1 "feat: hua"; git push -q; git push -q origin --delete old-branch )
commit ming.txt 1 "feat: ming"

echo '--- 先下載，再查看'
git fetch -q --prune
git log --format='對方新增：%s' HEAD..origin/main
git log --format='我方新增：%s' origin/main..HEAD
git branch -r

echo '--- 分岔時，只允許快轉的 pull 會停止'
git pull --ff-only > /dev/null 2>&1 || echo "停止，結束代碼 $?"

echo '--- 選擇 rebase 整合'
git pull -q --rebase
git log --graph --format='%s%d'
git push -q && git status --short --branch`,
    out: '--- 先下載，再查看\n對方新增：feat: hua\n我方新增：feat: ming\n  origin/main\n--- 分岔時，只允許快轉的 pull 會停止\n停止，結束代碼 128\n--- 選擇 rebase 整合\n* feat: ming (HEAD -> main)\n* feat: hua (origin/main)\n* base\n## main...origin/main',
    walk: ['HEAD..origin/main 是「遠端有、我沒有」的提交，方向相反則是尚未推送的提交。', '--prune 移除了 origin/old-branch 的紀錄，本機同名分支則不受影響。', '--rebase 之後，自己的提交接在遠端之後，因此可以直接推送。', '用 git config --global pull.ff only 設定安全預設，用 fetch.prune true 自動清理。'],
    traps: [['pull 時顯示 Need to specify how to reconcile divergent branches', '兩邊都有新提交，但沒有指定整合方式。先看差異，再選擇 --rebase 或 --no-rebase，不要隨意照抄設定。'], ['有未提交修改時 pull --rebase 被拒絕', '先提交，或使用 git pull --rebase --autostash 讓 Git 暫時收起並自動取回。']],
    task: ['下載 origin 的最新內容並清除已刪除的分支紀錄，再列出遠端 main 比目前分支多出的提交。', c`git fetch --prune origin
git log --oneline HEAD..origin/main`, ['git fetch --prune origin', 'git log', 'HEAD..origin/main'], '兩個點的左邊是自己，右邊是遠端。'],
    quiz: ['git fetch 會改變哪一項？', ['目前分支的檔案', 'origin/main 等遠端追蹤紀錄', '本機 main 的位置', '伺服器上的分支'], 1, '它只更新本機儲存的遠端紀錄，因此不會影響正在進行的工作。'],
    test: { cases: ['只有遠端有新提交時，--ff-only 應成功快轉。', '遠端沒有更新時，pull 應成功且位置不變。', '兩邊分岔時，--ff-only 必須失敗；改用 rebase 後兩邊提交都在。'], code: t`git init -q --bare -b main server.git
git init -q -b main a && cd a && git remote add origin ../server.git
commit f.txt 1 "base" && git push -q -u origin main
git clone -q ../server.git ../b
( cd ../b; commit b.txt 1 "b1"; git push -q )

git pull -q --ff-only
check '快轉成功' "$(git rev-parse origin/main)" "$(git rev-parse HEAD)"
same=$(git rev-parse HEAD)
check '沒有更新仍成功' 0 "$(status git pull --ff-only)"
check '位置不變' "$same" "$(git rev-parse HEAD)"

( cd ../b; commit b.txt 2 "b2"; git push -q )
commit a.txt 1 "a1"
before=$(git rev-parse HEAD)
result=$(status git pull --ff-only)
check '分岔時停止' 128 "$result"
check '停止後位置不變' "$before" "$(git rev-parse HEAD)"

git pull -q --rebase
check '順序正確' 'b2 a1' "$(git log --reverse --format=%s HEAD~2..HEAD | xargs)"
check '沒有合併提交' 0 "$(git rev-list --merges --count HEAD)"`, debug: '先只執行 git fetch，再用 git log --oneline --graph HEAD origin/main 看清分岔位置，這一步不會改變任何檔案。\n\n整合後才發現不對時，可用 git reset --hard ORIG_HEAD 回到 pull 之前；執行前先確認沒有未提交的修改。', quiz: ['把 pull.ff 設為 only 的好處是？', ['下載較快', '分岔時會停止，不會無意間建立合併提交', '可以離線使用', '自動解決衝突'], 1, '它把整合方式的決定權留給你，避免歷史出現沒有意義的合併。'] }
  },
  push: {
    why: 'push 會把本機的提交上傳，並要求伺服器移動分支。伺服器只接受快轉：若遠端有你沒有的提交，就會以 non-fast-forward 拒絕，避免覆蓋別人的工作。此時正確做法是先 fetch 並整合，再推送一次。\n\n只有在刻意改寫自己的分支（例如 rebase 或 amend）後，才需要強制推送，而且應使用 --force-with-lease。它會確認伺服器仍停在你上次看到的位置；若別人已推送新內容就會拒絕，而 --force 則直接覆蓋。需要注意，若背景工具自動執行 fetch，紀錄會被更新，保護就可能失效，因此可再加上 --force-if-includes。main 等共用分支應由平台規則禁止強制推送。',
    code: c`cd "$(mktemp -d)"
git init -q --bare server.git
git clone -q server.git ming 2>/dev/null && cd ming
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit app.txt 1 "base" && git push -q -u origin main
git switch -qc feature/search && commit s.txt 1 "feat: search"
git push -q -u origin feature/search
git status --short --branch

git clone -q -b feature/search ../server.git ../hua
( cd ../hua; commit s.txt 2 "feat: by hua"; git push -q )

echo '--- 對方已推送：一般 push 被拒絕'
commit t.txt 1 "test: search"
git push 2>&1 | grep -o '(fetch first)'

echo '--- 改寫後，--force-with-lease 也會保護對方'
git commit -q --amend -m "test: add search test"
git push --force-with-lease 2>&1 | grep -o '(.*)'

echo '--- 整合後即可正常推送'
git pull -q --rebase && git push -q
git log --format='%s' origin/feature/search

echo '--- 工作完成，刪除遠端分支'
git push -q origin --delete feature/search
git ls-remote --heads origin | cut -f2`,
    out: '## feature/search...origin/feature/search\n--- 對方已推送：一般 push 被拒絕\n(fetch first)\n--- 改寫後，--force-with-lease 也會保護對方\n(stale info)\n--- 整合後即可正常推送\ntest: add search test\nfeat: by hua\nfeat: search\nbase\n--- 工作完成，刪除遠端分支\nrefs/heads/main',
    walk: ['-u 只要在第一次推送時使用，之後直接輸入 git push。', 'fetch first 表示伺服器有本機沒有的提交；stale info 表示伺服器位置與你上次看到的不同。', '先整合再推送，兩個人的提交都會保留。', '刪除遠端分支後，其他人要用 git fetch --prune 才會清除紀錄。'],
    traps: [['push 被拒絕後，直接加上 --force', '會刪除遠端上同事的提交。先 git fetch，再用 git log HEAD..@{upstream} 查看會被覆蓋的內容。'], ['把含有密碼的提交推送後，立即 force push 移除', '別人可能已經下載，平台也可能保留紀錄。必須先撤銷並更換憑證，再處理歷史。']],
    task: ['第一次推送 feature/search 並設定 upstream；之後改寫了提交，再以有保護的方式強制推送。', c`git push -u origin feature/search
git push --force-with-lease`, ['git push -u origin feature/search', 'git push --force-with-lease'], '有保護的選項會先核對伺服器目前的位置。'],
    quiz: ['--force-with-lease 與 --force 最大的不同是？', ['速度較快', '遠端位置與上次看到的不同時會拒絕', '只能用在 main', '不需要權限'], 1, '這能避免在不知情的情況下，刪除同事剛推送的提交。'],
    test: { cases: ['推送後，伺服器與本機應指向同一個提交。', '改寫自己的提交後，若沒有人更新遠端，--force-with-lease 應成功。', '遠端有未取得的提交時，一般推送與有保護的強制推送都必須失敗。'], code: t`git init -q --bare -b main server.git
git init -q -b main a && cd a && git remote add origin ../server.git
remote_head() { git ls-remote origin main | cut -f1; }

commit f.txt 1 "one" && git push -q -u origin main
check '推送後一致' "$(git rev-parse HEAD)" "$(remote_head)"

git commit -q --amend -m "one (edited)"
check '改寫後一般推送失敗' 1 "$(status git push)"
git push -q --force-with-lease
check '有保護的強制推送成功' "$(git rev-parse HEAD)" "$(remote_head)"

git clone -q ../server.git ../b
( cd ../b; commit b.txt 1 "by b"; git push -q )
theirs=$(remote_head)
commit a.txt 1 "by a"
check '一般推送被拒絕' 1 "$(status git push)"
check '保護同事的提交' 1 "$(status git push --force-with-lease)"
check '伺服器內容不變' "$theirs" "$(remote_head)"`, debug: '閱讀拒絕訊息的括號內容：fetch first 與 non-fast-forward 要先整合；stale info 表示紀錄過時；protected branch 或 hook declined 則是伺服器規則，必須改走 PR。\n\n權限不足時，先用 git remote -v 確認網址，再檢查登入身分。', quiz: ['push 顯示 (fetch first) 時，正確的下一步是？', ['git push --force', 'git fetch，查看差異後整合再推送', '刪除本機專案', '更改分支名稱後放棄'], 1, '遠端含有你沒有的提交，先取得並整合，才不會覆蓋別人的工作。'] }
  },
  ssh: {
    why: 'SSH 使用一對金鑰驗證身分：私鑰留在自己的電腦，公鑰登記在 GitHub。連線時以私鑰證明身分，私鑰本身不會傳送出去。每台裝置應使用不同的金鑰，遺失其中一台時，只要在 GitHub 刪除對應的公鑰即可。\n\n建議使用 ed25519，並設定密語（passphrase）保護私鑰檔案；搭配 ssh-agent，每次開機只需要輸入一次。第一次連線時，SSH 會顯示主機指紋，必須與 GitHub 官方文件公布的內容比對，相同才輸入 yes，否則可能連到假冒的伺服器。有多個帳號時，用 ~/.ssh/config 為每個帳號設定別名與金鑰。',
    code: c`cd "$(mktemp -d)"

# 示範用途：-N '' 表示沒有密語；自己的金鑰請省略這個選項並輸入密語
ssh-keygen -q -t ed25519 -C "ming@laptop" -N '' -f ./id_ed25519
echo '--- 產生兩個檔案'
ls
echo '--- 公鑰（可公開，貼到 GitHub）'
awk '{ print $1, "<公鑰內容>", $3 }' id_ed25519.pub
echo '--- 私鑰（不可公開）'
head -1 id_ed25519
stat -c '權限 %a' id_ed25519 2>/dev/null || stat -f '權限 %Lp' id_ed25519

echo '--- 兩個檔案的指紋相同，表示是一對'
ssh-keygen -y -f id_ed25519 > derived.pub
[ "$(ssh-keygen -lf derived.pub | cut -d' ' -f2)" = "$(ssh-keygen -lf id_ed25519.pub | cut -d' ' -f2)" ] && echo '相符'

cat > config <<'EOF'
Host github-work
  HostName github.com
  User git
  IdentityFile ~/.ssh/id_work
  IdentitiesOnly yes
EOF
echo '--- 別名實際使用的設定'
ssh -T -F config -G github-work | grep -E '^(hostname|user|identitiesonly) '

# 真實使用流程
# ssh-keygen -t ed25519 -C "ming@laptop"
# 到 GitHub：Settings → SSH and GPG keys → New SSH key，貼上 .pub 內容
# ssh -T git@github.com
# git remote set-url origin git@github.com:帳號/專案.git
# 使用別名：git clone git@github-work:公司/專案.git`,
    out: '--- 產生兩個檔案\nid_ed25519\nid_ed25519.pub\n--- 公鑰（可公開，貼到 GitHub）\nssh-ed25519 <公鑰內容> ming@laptop\n--- 私鑰（不可公開）\n-----BEGIN OPENSSH PRIVATE KEY-----\n權限 600\n--- 兩個檔案的指紋相同，表示是一對\n相符\n--- 別名實際使用的設定\nuser git\nhostname github.com\nidentitiesonly yes',
    walk: ['只有 .pub 結尾的檔案可以貼到網站或傳給別人。', '-C 是註解，用來辨識這把金鑰屬於哪一台裝置。', 'ssh -G 只顯示解析後的設定，不會真的連線，適合檢查 config。', 'IdentitiesOnly yes 避免 SSH 逐一嘗試其他金鑰，登入到錯誤的帳號。'],
    traps: [['顯示 Permission denied (publickey)', '依序檢查網址是否為 git@github.com、公鑰是否已登記，以及 ssh -vT git@github.com 實際使用了哪一把金鑰。'], ['顯示 REMOTE HOST IDENTIFICATION HAS CHANGED', '先不要刪除 known_hosts。到官方公告確認主機金鑰是否更換，排除遭攔截後，再用 ssh-keygen -R github.com 更新。']],
    task: ['以 you@example.com 為註解產生 ed25519 金鑰，再測試與 GitHub 的連線。', c`ssh-keygen -t ed25519 -C "you@example.com"
ssh -T git@github.com`, ['ssh-keygen -t ed25519', '-C "you@example.com"', 'ssh -T git@github.com'], '連線的使用者名稱固定是 git，不是自己的帳號。'],
    quiz: ['要登記到 GitHub 的是哪一個檔案？', ['id_ed25519', 'id_ed25519.pub', 'known_hosts', 'config'], 1, '.pub 是公鑰，可以公開；沒有副檔名的是私鑰，必須留在自己的電腦。'],
    test: { cases: ['私鑰簽署的內容，應能以對應的公鑰驗證。', '別名設定應解析到正確的主機與金鑰，未列出的主機不受影響。', '使用另一把公鑰驗證，或內容遭修改時，必須失敗。'], code: t`ssh-keygen -q -t ed25519 -N '' -C laptop -f laptop
ssh-keygen -q -t ed25519 -N '' -C other -f other
echo 'hello' > msg
ssh-keygen -q -Y sign -f laptop -n test msg 2>/dev/null
verify() { ssh-keygen -Y verify -f "$1" -I me -n test -s msg.sig < "$2"; }

echo "me $(cat laptop.pub)" > good
echo "me $(cat other.pub)" > bad
check '正確公鑰' 0 "$(status verify good msg)"
check '錯誤公鑰' 255 "$(status verify bad msg)"
echo 'changed' > altered
check '內容遭修改' 255 "$(status verify good altered)"

printf 'Host work\n  HostName github.com\n  IdentityFile /keys/work\n' > config
value() { ssh -F config -G "$1" | awk -v key="$2" '$1 == key { print $2; exit }'; }
check '別名主機' 'github.com' "$(value work hostname)"
check '別名金鑰' '/keys/work' "$(value work identityfile)"
check '其他主機不受影響' 'example.com' "$(value example.com hostname)"`, debug: '連線失敗時執行 ssh -vT git@github.com，尋找「Offering public key」與「Server accepts key」兩行，就能知道嘗試了哪些金鑰。\n\n公司或學校網路可能封鎖 22 埠；可依 GitHub 文件改用 ssh.github.com 的 443 埠，或改用 HTTPS。', quiz: ['為什麼每台裝置要使用不同的 SSH 金鑰？', ['連線較快', '遺失一台時，只要撤銷該裝置的公鑰', 'GitHub 每把金鑰只能用一次', '金鑰會每天過期'], 1, '分開管理可以縮小影響範圍，不必同時更換所有裝置。'] }
  },
  'https-auth': {
    why: 'GitHub 已不接受以帳號密碼進行 Git 操作。使用 HTTPS 時，最簡單的方式是透過 GitHub CLI 或 Git Credential Manager 在瀏覽器登入，由工具取得權杖並存放在系統的安全儲存區，之後不必重複輸入。\n\nGit 透過 credential helper 取得憑證：需要登入時，Git 把主機名稱交給 helper，helper 回傳帳號與權杖。了解這個流程，就能排查「登入了錯誤帳號」的問題。必須自行建立 token 時，使用 fine-grained token，只選擇需要的專案與權限，並設定到期日。不要把 token 寫進網址或指令：它會留在 .git/config、終端機紀錄與程式清單中。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop

# 用自訂 helper 示範 Git 詢問憑證的過程；真實環境由 gh 或 GCM 負責
cat > ../helper.sh <<'EOF'
#!/bin/sh
[ "$1" = get ] || exit 0
while IFS='=' read -r key value; do
  [ "$key" = host ] && host=$value
done
if [ "$host" = github.com ]; then
  echo username=ming
  echo password=示範權杖
fi
EOF
chmod +x ../helper.sh
git config --local credential.helper ''
git config --local --add credential.helper "$PWD/../helper.sh"
export GIT_TERMINAL_PROMPT=0

echo '--- 詢問 github.com'
printf 'protocol=https\nhost=github.com\n\n' | git credential fill
echo '--- 詢問其他主機：沒有憑證就失敗'
printf 'protocol=https\nhost=evil.example\n\n' | git credential fill > /dev/null 2>&1 || echo '不會提供'

echo '--- 檢查網址是否藏有 token'
git remote add origin 'https://ming:TOKEN@github.com/ming/shop.git'
git remote -v | grep -q '//[^/]*:[^/]*@' && echo '網址含有憑證，請立即移除並撤銷'
git remote set-url origin 'https://github.com/ming/shop.git'
git remote get-url origin

# 真實使用流程
# gh auth login          選擇 HTTPS，並在瀏覽器登入
# gh auth setup-git      讓 Git 使用 gh 提供憑證
# gh auth status         查看目前登入的帳號與權限`,
    out: '--- 詢問 github.com\nprotocol=https\nhost=github.com\nusername=ming\npassword=示範權杖\n--- 詢問其他主機：沒有憑證就失敗\n不會提供\n--- 檢查網址是否藏有 token\n網址含有憑證，請立即移除並撤銷\nhttps://github.com/ming/shop.git',
    walk: ['第一個空的 credential.helper 會清除上層設定，之後只使用自己加入的項目。', 'helper 依主機名稱回應，因此憑證不會送到其他網站。', 'GIT_TERMINAL_PROMPT=0 讓腳本在缺少憑證時直接失敗，而不是停下來等待輸入。', 'remote set-url 只改網址，不影響歷史；曾寫在網址中的 token 仍應撤銷。'],
    traps: [['輸入 GitHub 密碼後顯示 Authentication failed', '密碼已不能用於 Git。改用 gh auth login，或在密碼欄輸入 token。'], ['顯示 Repository not found，但專案確實存在', 'GitHub 對沒有權限的私人專案也會這樣回應。用 gh auth status 確認登入的帳號與權限。']],
    task: ['以 GitHub CLI 登入，並讓 Git 使用它提供的憑證。', c`gh auth login
gh auth setup-git`, ['gh auth login', 'gh auth setup-git'], '第一個指令登入，第二個設定 credential helper。'],
    quiz: ['為什麼不該把 token 直接寫進 remote 網址？', ['網址長度有限', '它會以明文保存在 .git/config，並可能出現在紀錄中', 'Git 無法解析', '會使 clone 變慢'], 1, '應由 credential helper 存放在系統安全儲存區，並限制 token 的權限與期限。'],
    test: { cases: ['已設定的主機應取得正確帳號。', '有多個帳號時，應能依專案路徑選擇。', '未知主機或沒有設定 helper 時，必須失敗，不得洩漏其他主機的憑證。'], code: t`export GIT_TERMINAL_PROMPT=0 GIT_CONFIG_GLOBAL="$PWD/cfg" GIT_CONFIG_NOSYSTEM=1
ask() {
  printf 'url=%s\n\n' "$1" | git credential fill 2>/dev/null | sed -n 's/^username=//p' || true
}
check '沒有 helper 時不回傳' '' "$(ask https://github.com/me/app)"

cat > helper <<'EOF'
#!/bin/sh
input=$(cat)
case "$input" in
  *host=github.com*path=company/*) echo username=work; echo password=x ;;
  *host=github.com*) echo username=personal; echo password=x ;;
esac
EOF
chmod +x helper
git config --global credential.helper "$PWD/helper"
git config --global credential.useHttpPath true

check '個人專案' 'personal' "$(ask https://github.com/me/app)"
check '公司專案' 'work' "$(ask https://github.com/company/app)"
check '未知主機' '' "$(ask https://evil.example/company/app)"`, debug: '用 git config --show-origin --get-all credential.helper 列出所有 helper；同時存在多個時，較早回應的會先被採用。\n\n登入到舊帳號時，先在系統的憑證管理員刪除 github.com 項目，或執行 gh auth switch 切換帳號，再重新操作。', quiz: ['自動化腳本設定 GIT_TERMINAL_PROMPT=0 的目的是？', ['隱藏輸出', '缺少憑證時立即失敗，不會停下來等待輸入', '自動建立 token', '關閉 HTTPS'], 1, 'CI 沒有人可以輸入，若不關閉提示，工作可能一直等待到逾時。'] }
  },
  forks: {
    why: '沒有原始專案的寫入權限時，先在 GitHub 建立 fork，也就是自己帳號下的完整副本。接著 clone 自己的 fork（origin），並把原始專案加入為 upstream。工作流程是：從 upstream 取得最新內容、在自己的分支開發、推送到 origin，再向原始專案提出 PR。\n\nfork 不會自動更新，因此要定期同步。讓 fork 的 main 只跟隨 upstream，自己的修改一律放在分支，就能永遠使用快轉更新，避免混亂。參與開源前，先閱讀 CONTRIBUTING 與授權條款。維護者則要注意，來自 fork 的程式碼不可信任，不應讓它在 CI 中取得秘密。',
    code: c`cd "$(mktemp -d)"
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
# 原始專案與自己的 fork
git init -q --bare original.git
git clone -q original.git maintainer 2>/dev/null
( cd maintainer; commit app.txt 1 "feat: v1"; git push -q origin main )
git clone -q --bare original.git fork.git

git clone -q fork.git work && cd work
git remote add upstream ../original.git
git remote set-url --push upstream DISABLED
echo '--- 兩個遠端'
git remote -v | sed "s#$(dirname "$PWD")#..#"

git switch -qc fix/typo && commit README.md 'fix' "docs: fix typo"

# 同時，原始專案又有新提交
( cd ../maintainer; commit app.txt 2 "feat: v2"; git push -q origin main )

echo '--- 同步 main：只允許快轉'
git fetch -q upstream
git switch -q main
git merge -q --ff-only upstream/main
git push -q origin main
git log -1 --format='%s%d'

echo '--- 更新工作分支並推送到自己的 fork'
git switch -q fix/typo
git rebase -q main
git push -q -u origin fix/typo
git log --format='PR 內容：%s' upstream/main..HEAD

echo '--- 防止誤推到原始專案'
git push upstream main > /dev/null 2>&1 || echo '已阻擋'`,
    out: '--- 兩個遠端\norigin	../fork.git (fetch)\norigin	../fork.git (push)\nupstream	../original.git (fetch)\nupstream	DISABLED (push)\n--- 同步 main：只允許快轉\nfeat: v2 (HEAD -> main, upstream/main, origin/main, origin/HEAD)\n--- 更新工作分支並推送到自己的 fork\nPR 內容：docs: fix typo\n--- 防止誤推到原始專案\n已阻擋',
    walk: ['把 upstream 的推送網址設成無效值，可以避免誤操作。', 'main 沒有自己的提交，所以永遠可以快轉。', 'PR 的內容就是 upstream/main..HEAD，提出前先檢查一次。', '使用 gh repo fork 專案 --clone 時，會自動設定好兩個遠端。'],
    traps: [['在 fork 的 main 上直接開發', '之後無法快轉同步，每個 PR 也會混入舊修改。先用分支保存提交，再把 main 重設到 upstream/main。'], ['PR 顯示許多別人的提交', '分支從過時的位置建立，或錯誤合併。取得 upstream 後，將分支 rebase 到 upstream/main。']],
    task: ['加入網址為 URL 的 upstream 遠端，取得內容後，把 main 快轉到 upstream/main。', c`git remote add upstream URL
git fetch upstream
git switch main
git merge --ff-only upstream/main`, ['git remote add upstream URL', 'git fetch upstream', 'git merge --ff-only upstream/main'], '先加入遠端、下載，再切換分支並快轉。'],
    quiz: ['在 fork 工作流程中，origin 與 upstream 通常分別是？', ['原始專案、自己的 fork', '自己的 fork、原始專案', '本機、GitHub', '兩者相同'], 1, 'clone 自己的 fork 會得到 origin，原始專案則另外加入為 upstream。'],
    test: { cases: ['同步後，fork 的 main 應與原始專案相同。', '原始專案沒有更新時，同步不應產生變更。', 'main 含有自己的提交時，快轉同步必須失敗，提醒先整理。'], code: t`git init -q --bare -b main original.git
git init -q -b main owner
( cd owner; git remote add origin ../original.git; commit a.txt 1 one; git push -q origin main )
git clone -q --bare original.git fork.git
git clone -q fork.git work && cd work
git remote add upstream ../original.git
sync() { git fetch -q upstream && git switch -q main && git merge -q --ff-only upstream/main; }

before=$(git rev-parse main)
check '沒有更新仍成功' 0 "$(status sync)"
check '位置不變' "$before" "$(git rev-parse main)"

( cd ../owner; commit a.txt 2 two; git push -q origin main )
sync && git push -q origin main
check 'fork 已同步' "$(git ls-remote upstream main | cut -f1)" "$(git ls-remote origin main | cut -f1)"

commit mine.txt 1 "on main"
( cd ../owner; commit a.txt 3 three; git push -q origin main )
result=$(status sync)
check 'main 有自己的提交時失敗' 128 "$result"
check '自己的提交仍在' 'on main' "$(git log -1 --format=%s main)"`, debug: '同步失敗時，執行 git log --oneline upstream/main..main；有輸出就表示 main 混入了自己的提交。\n\n先執行 git branch my-work main 保存它們，再把 main 重設到 upstream/main，之後從分支提出 PR。', quiz: ['讓 fork 的 main 保持乾淨，最主要的好處是？', ['GitHub 會加快速度', '永遠能以快轉方式同步，不會混入無關的提交', '不需要建立分支', '可以直接推送到 upstream'], 1, '自己的修改都放在分支，main 只負責跟隨原始專案。'] }
  },
  'pull-requests': {
    why: 'Pull Request（PR）是請求把一個分支合併到另一個分支，同時提供討論、審查與自動檢查的地方。它是 GitHub 的功能，不是 Git 指令；底層比較的是目標分支與來源分支的共同祖先，因此只顯示你的修改。\n\n好的 PR 只處理一件事，並讓審查者能快速回答三個問題：為什麼要改、改了什麼、如何驗證。提出前先自己看一次差異、更新到最新的目標分支並執行測試。尚未完成時使用 draft。畫面變動要附上前後截圖；有風險的變更要說明如何復原。在說明中寫 Closes #12，合併到預設分支時會自動關閉對應的 issue。',
    code: c`cd "$(mktemp -d)"
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
git init -q --bare server.git
git clone -q server.git work 2>/dev/null && cd work
commit app.txt 1 "base" && git push -q -u origin main
git switch -qc feature/search
commit search.py 'def search(): ...' "feat: add search"
commit test_search.py 'def test(): ...' "test: cover empty keyword"
git push -q -u origin feature/search

# 提出前的自我檢查
git fetch -q origin
echo '--- PR 會包含的提交'
git log --reverse --format='%s' origin/main..HEAD
echo '--- PR 會顯示的檔案差異'
git diff --stat origin/main...HEAD
echo '--- 是否會衝突（不改變任何檔案）'
git merge-tree --write-tree origin/main HEAD > /dev/null && echo '可以乾淨合併'
echo '--- 是否已推送全部提交'
[ -z "$(git log @{upstream}..HEAD --oneline)" ] && echo '已全部推送'

cat > ../body.md <<'EOF'
## 為什麼
使用者無法依名稱尋找商品。Closes #12

## 改了什麼
- 新增 search()，空白關鍵字回傳空清單

## 如何驗證
- pytest test_search.py

## 風險與復原
只有新增功能；撤銷合併提交即可復原。
EOF
echo "說明共 $(grep -c '^## ' ../body.md) 個段落"

# 在 GitHub 上的操作
# gh pr create --base main --title "feat: add search" --body-file ../body.md
# gh pr checks --watch
# gh pr merge --squash --delete-branch`,
    out: '--- PR 會包含的提交\nfeat: add search\ntest: cover empty keyword\n--- PR 會顯示的檔案差異\n search.py      | 1 +\n test_search.py | 1 +\n 2 files changed, 2 insertions(+)\n--- 是否會衝突（不改變任何檔案）\n可以乾淨合併\n--- 是否已推送全部提交\n已全部推送\n說明共 4 個段落',
    walk: ['提交範圍用兩個點，差異用三個點，這正是 GitHub 頁面的比較方式。', 'merge-tree --write-tree 可預先檢查衝突，需要 Git 2.38 以上。', '@{upstream} 代表目前分支對應的遠端分支。', '合併後切回 main、更新並刪除本機分支，才算完整結束。'],
    traps: [['一個 PR 有上千行、包含多項不相關修改', '審查品質會明顯下降。拆成多個能獨立合併的 PR，並先送出重構。'], ['合併後繼續在同一個分支工作', '使用 squash 合併時，舊提交會重複出現並造成衝突。每次都從最新的 main 建立新分支。']],
    task: ['以 GitHub CLI 建立目標為 main 的 PR，標題為「feat: add search」，說明取自 body.md，再持續觀看檢查結果。', c`gh pr create --base main --title "feat: add search" --body-file body.md
gh pr checks --watch`, ['gh pr create', '--base main', '--body-file body.md', 'gh pr checks --watch'], '用檔案提供說明，可以避免引號與換行的問題。'],
    quiz: ['GitHub PR 的「Files changed」主要比較哪兩個位置？', ['分支與上一個提交', '共同祖先與來源分支的最新提交', '兩個人的電腦', 'main 的第一個提交與最後一個提交'], 1, '它等同三個點的比較，因此不會把 main 之後的變動算進來。'],
    test: { cases: ['PR 應只包含分支自己的提交與檔案。', '目標分支有其他更新時，差異內容不應改變。', '兩邊修改同一行時，預先檢查必須回報衝突，且不改變工作樹。'], code: t`git init -q -b main demo && cd demo
commit a.txt base "base"
git switch -qc feature && commit f.txt 1 "feat: f"
files() { git diff --name-only main...feature | xargs; }
mergeable() { status git merge-tree --write-tree main feature; }

check '只有分支檔案' 'f.txt' "$(files)"
check '可以合併' 0 "$(mergeable)"

git switch -q main && commit other.txt 1 "main work"
check 'main 更新後差異不變' 'f.txt' "$(files)"
check '提交數不變' 1 "$(git rev-list --count main..feature)"

echo from-main > a.txt && git commit -qam "main edits a"
git switch -q feature && echo from-feature > a.txt && git commit -qam "feature edits a"
check '偵測到衝突' 1 "$(mergeable)"
check '工作樹不變' '' "$(git status --porcelain)"
check '內容不變' 'from-feature' "$(cat a.txt)"`, debug: 'PR 出現不認識的提交時，先 git fetch，再比較 git log origin/main..HEAD；多出來的內容通常來自錯誤的起點。\n\n檢查沒有執行時，確認工作流程的觸發條件包含 pull_request，且 PR 沒有衝突；有衝突時，GitHub 不會執行 pull_request 的工作。', quiz: ['PR 說明中最能幫助審查者的內容是？', ['每一行程式的翻譯', '修改原因、範圍與可重複執行的驗證方式', '開發花費的時間', '所有提交的雜湊'], 1, '差異本身已顯示改了什麼，說明應補充原因、風險與如何確認正確。'] }
  },
  review: {
    why: 'Code Review 的目的，是在合併前找出缺陷並分享知識，不是評價個人。審查時先理解目的，再依重要性檢查：行為是否正確、安全與資料是否受影響、邊界與錯誤是否處理、測試能否證明，最後才是命名與可讀性。格式問題應交給自動工具。\n\n意見要具體，說明原因並提供做法，同時標明是必須修改、建議或只是疑問，作者才知道如何處理。只看網頁差異常常不夠，較大的變更應取回本機實際執行。作者收到意見後，逐項回覆「已修改，見某提交」或說明不採用的理由；審查期間以新增提交回應，避免強制推送，讓對方只需查看新的部分。',
    code: c`cd "$(mktemp -d)"
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
git init -q --bare server.git
git clone -q server.git author 2>/dev/null
cd author
commit cart.py 'def total(items):' "base" && git push -q -u origin main
git switch -qc feature/total
echo '    return sum(items) / len(items)' >> cart.py
git commit -qam "feat: add total" && git push -q -u origin feature/total
# GitHub 會為每個 PR 建立唯讀位置 refs/pull/編號/head，這裡手動模擬
git push -q origin HEAD:refs/pull/7/head

echo '--- 審查者取回 PR 並查看'
git clone -q ../server.git ../reviewer && cd ../reviewer
git fetch -q origin pull/7/head:pr-7
git switch -q pr-7
git diff --unified=0 origin/main...pr-7 | grep '^+ '
reviewed=$(git rev-parse HEAD)

cat > ../comment.md <<'EOF'
【必須修改】cart.py 第 2 行：空清單會除以零，而且 total 應該是總和。
建議：return sum(items)，並補上空清單的測試。
EOF
cat ../comment.md

echo '--- 作者以新提交回應'
cd ../author
sed -i.bak 's# / len(items)##' cart.py && rm cart.py.bak
echo 'assert total([]) == 0' > test_cart.py
git add . && git commit -qm "fix: return sum and cover empty cart"
git push -q origin HEAD:refs/pull/7/head

echo '--- 審查者只看上次之後的變更'
cd ../reviewer
git fetch -q origin pull/7/head
git diff --stat "$reviewed" FETCH_HEAD

# GitHub CLI：gh pr checkout 7、gh pr diff 7、gh pr review 7 --approve`,
    out: '--- 審查者取回 PR 並查看\n+    return sum(items) / len(items)\n【必須修改】cart.py 第 2 行：空清單會除以零，而且 total 應該是總和。\n建議：return sum(items)，並補上空清單的測試。\n--- 作者以新提交回應\n--- 審查者只看上次之後的變更\n cart.py      | 2 +-\n test_cart.py | 1 +\n 2 files changed, 2 insertions(+), 1 deletion(-)',
    walk: ['pull/7/head 可取回任何人的 PR，不需要加入對方的 fork。', '必須修改的意見同時寫出位置、後果與建議做法。', '記住看過的雜湊，下次就能只比較新增部分。', '審查來自外部的 PR 時，先閱讀再執行，因為安裝與測試腳本都可能含有惡意內容。'],
    traps: [['只留下「這樣寫不好」', '作者無法行動。寫出會發生什麼問題、為什麼，以及一種可行的修改方式。'], ['看到 CI 全部通過就直接核准', 'CI 只檢查已寫好的規則。仍要確認需求是否正確、測試是否真的涵蓋新行為。']],
    task: ['以 GitHub CLI 取回第 7 號 PR，查看差異，並以「請補上空清單測試」要求修改。', c`gh pr checkout 7
gh pr diff 7
gh pr review 7 --request-changes --body "請補上空清單測試"`, ['gh pr checkout 7', 'gh pr diff 7', '--request-changes', '請補上空清單測試'], '要求修改時，必須提供 body 說明原因。'],
    quiz: ['哪一則意見最適合標示為「必須修改」？', ['我比較喜歡單引號', '這裡沒有驗證權限，任何人都能刪除資料', '變數名稱可以再短一點', '這一行可以合併'], 1, '會造成安全、資料或行為錯誤的問題才應阻擋合併；偏好應標為建議或交給工具。'],
    test: { cases: ['取回 PR 後，內容應與作者推送的提交相同。', '作者新增提交後，應能只列出上次審查之後的變更。', 'PR 編號不存在時應失敗，且不建立本機分支。'], code: t`git init -q --bare -b main server.git
git init -q -b main author && cd author && git remote add origin ../server.git
commit a.txt 1 "base" && git push -q origin main
git switch -qc feature && commit f.txt 1 "feat"
git push -q origin HEAD:refs/pull/7/head
git clone -q ../server.git ../reviewer && cd ../reviewer

git fetch -q origin pull/7/head:pr-7
check '取得相同提交' "$(git -C ../author rev-parse HEAD)" "$(git rev-parse pr-7)"
check '一般 clone 不含 PR 分支' '' "$(git branch -r --list '*pull*')"

seen=$(git rev-parse pr-7)
( cd ../author; commit test.txt 1 "test"; git push -q origin HEAD:refs/pull/7/head )
git fetch -q origin pull/7/head
check '只看新增部分' 'test.txt' "$(git diff --name-only "$seen" FETCH_HEAD)"
check '沒有改寫歷史' 0 "$(status git merge-base --is-ancestor "$seen" FETCH_HEAD)"

check '不存在的 PR' 128 "$(status git fetch origin pull/99/head:pr-99)"
check '沒有建立分支' 128 "$(status git rev-parse --verify pr-99)"`, debug: '本機看到的內容與網頁不同時，比較 git rev-parse HEAD 與 PR 頁面最後一個提交；作者可能已經推送新版本。\n\n作者強制推送後，無法直接比較新增部分，可用 git range-diff main 舊提交 新提交 查看兩組提交的差異。', quiz: ['審查進行中，作者回應意見時為什麼應避免強制推送？', ['會刪除 PR', '審查者無法只查看新增的變更，先前意見也可能失去對應位置', 'GitHub 禁止強制推送', '會重新編號'], 1, '以新提交回應最容易追蹤；需要整理時，可在合併時使用 squash。'] }
  },
  release: {
    why: 'Release 是 GitHub 以 tag 為基礎建立的發布頁面，包含說明與可下載的檔案。版本號採用語意化版本「主版號.次版號.修訂號」：破壞相容性增加主版號，新增相容功能增加次版號，相容的修正增加修訂號；0.x 表示尚未穩定。\n\n可靠的發布要能追溯：從 tag 就能找到唯一的提交，並重新產生相同的檔案。因此應由 CI 從 tag 建置，不要在個人電腦打包；同時附上檔案的 SHA-256，讓下載者驗證完整性。發布後不要移動 tag 或替換檔案，發現問題就發布新的修訂版。說明應以使用者的角度列出新功能、修正，以及升級時必須做的事。',
    code: c`cd "$(mktemp -d)"
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
git init -q shop && cd shop
commit app.py 'print("v1")' "feat: first release"
git tag -a v1.3.0 -m "v1.3.0"
commit app.py 'print("search")' "feat: add search"
commit app.py 'print("fix")' "fix: empty keyword"
commit README.md 'usage' "docs: update usage"

version=v1.4.0
[ -z "$(git status --porcelain)" ] || exit 1
previous=$(git describe --tags --abbrev=0)
git tag -a "$version" -m "Release $version"

echo "--- $previous → $version"
{
  echo '## 新功能'; git log --reverse --format='- %s' --grep='^feat' "$previous..$version"
  echo '## 修正'; git log --reverse --format='- %s' --grep='^fix' "$previous..$version"
} | tee notes.md

# 從 tag 打包，而不是從目前資料夾打包
build() { git archive --format=tar --prefix="shop-$version/" "$version" > "$1"; }
mkdir -p ../dist && build "../dist/shop-$version.tar"
cd ../dist && sha256sum "shop-$version.tar" > SHA256SUMS
echo '--- 內容'
tar tf "shop-$version.tar"
echo '--- 下載者驗證'
sha256sum --check SHA256SUMS

echo '--- 重新建置會得到相同檔案'
cd ../shop && build ../again.tar
cmp ../dist/shop-$version.tar ../again.tar && echo '完全相同'

# git push origin v1.4.0
# gh release create v1.4.0 ../dist/* --verify-tag --notes-file notes.md`,
    out: '--- v1.3.0 → v1.4.0\n## 新功能\n- feat: add search\n## 修正\n- fix: empty keyword\n--- 內容\nshop-v1.4.0/\nshop-v1.4.0/README.md\nshop-v1.4.0/app.py\n--- 下載者驗證\nshop-v1.4.0.tar: OK\n--- 重新建置會得到相同檔案\n完全相同',
    walk: ['describe --abbrev=0 找出最近的 tag，作為說明的起點。', 'git archive 只包含 tag 中已提交的內容，不會帶入本機檔案。', '--prefix 讓解壓縮後的內容放在同一個資料夾。', '--verify-tag 要求 tag 已存在於 GitHub，否則 gh 會自動建立一個，可能指向錯誤位置。'],
    traps: [['發布後替換附件或移動 tag', '已下載的人會得到不同內容，雜湊驗證也會失敗。保留原版本，發布新的修訂版。'], ['在有未提交修改的資料夾打包', '產物無法重現。先確認 git status 乾淨，並改由 CI 從 tag 建置。']],
    task: ['為已推送的 tag v1.4.0 建立 Release：確認 tag 存在，並自動產生說明。', c`gh release create v1.4.0 --verify-tag --generate-notes`, ['gh release create v1.4.0', '--verify-tag', '--generate-notes'], '--verify-tag 可避免無意間建立新的 tag。'],
    quiz: ['移除一個公開 API，版本應從 2.3.1 變成？', ['2.3.2', '2.4.0', '3.0.0', '2.3.1-fix'], 2, '破壞相容性必須增加主版號，並把次版號與修訂號歸零。'],
    test: { cases: ['打包內容應只包含 tag 中的檔案。', '同一個 tag 重複打包，檔案雜湊必須相同。', '檔案遭竄改時，雜湊驗證必須失敗。'], code: t`git init -q -b main demo && cd demo
commit app.txt 1 "feat: one"
git tag -a v1.0.0 -m "v1.0.0"
echo secret > local.txt
echo later >> app.txt
build() { git archive --format=tar --prefix=app/ "$1" > "$2"; }

build v1.0.0 ../one.tar
check '不含本機檔案' 'app/ app/app.txt' "$(tar tf ../one.tar | xargs)"
check '內容來自 tag' '1' "$(tar xOf ../one.tar app/app.txt)"

build v1.0.0 ../two.tar
check '可重複建置' 0 "$(status cmp ../one.tar ../two.tar)"

cd .. && sha256sum one.tar > SUMS
check '驗證通過' 0 "$(status sha256sum --check SUMS)"
echo x >> one.tar
check '竄改後失敗' 1 "$(status sha256sum --check SUMS)"

cd demo
check 'tag 不存在時失敗' 128 "$(status git archive v9.9.9)"`, debug: '兩次打包結果不同時，先比較 tar tvf 的檔案清單與時間；從 tag 產生的時間固定，手動打包則會使用目前時間。\n\n說明缺少提交時，檢查起點 tag 是否正確，以及 CI 是否只下載了部分歷史。', quiz: ['為什麼要用 git archive 從 tag 打包，而不是壓縮目前資料夾？', ['檔名較短', '只包含該版本已提交的內容，結果可以重現', '不需要安裝 Git', '會自動上傳'], 1, '目前資料夾可能混入未提交修改、套件或秘密檔。'] }
  }
};
