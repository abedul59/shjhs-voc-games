import { code as c } from '../code.js';
import { shellTest as t } from './shell-test.js';

export default {
  'install-config': {
    why: 'Git 是安裝在自己電腦上的版本控制工具，GitHub 則是放置 Git 專案的網站；沒有網路或帳號時，Git 仍可完整運作。Windows 建議安裝 Git for Windows，並在附帶的 Git Bash 執行本專區的指令；macOS 可用 Homebrew，Linux 使用發行版的套件管理員。\n\n安裝後要先設定姓名與 Email，因為它們會寫進每一個 commit，事後很難全面修改。設定分三層：system 影響整台電腦、global 影響目前使用者、local 只影響一個專案；同一個項目以範圍最小的為準。因此常見做法是在 global 放個人信箱，再於公司專案用 local 改成公司信箱。推送到公開專案前，可使用 GitHub 提供的 noreply 信箱，避免公開私人地址。',
    code: c`cd "$(mktemp -d)"
# 改用暫時的全域設定檔示範，不會動到你原本的設定
export GIT_CONFIG_GLOBAL="$PWD/global.gitconfig"

git config --global user.name "林小明"
git config --global user.email "ming@example.com"
git config --global init.defaultBranch main

git init -q work && cd work
echo "預設分支：$(git branch --show-current)"

# 這個專案改用公司信箱
git config --local user.email "ming@company.example"

echo '--- 每一層的值'
git config --show-scope --get-all user.email
echo "實際生效：$(git config --get user.email)"

echo '--- 移除專案設定後，回到全域值'
git config --local --unset user.email
git config --get user.email

echo '--- 沒有設定的項目會回傳代碼 1'
git config --get core.editor || echo "結束代碼：$?"`,
    out: '預設分支：main\n--- 每一層的值\nglobal	ming@example.com\nlocal	ming@company.example\n實際生效：ming@company.example\n--- 移除專案設定後，回到全域值\nming@example.com\n--- 沒有設定的項目會回傳代碼 1\n結束代碼：1',
    walk: ['GIT_CONFIG_GLOBAL 指定另一個全域設定檔，適合練習與測試；實際設定自己的電腦時不需要這一行。', '--show-scope 會標出值來自哪一層，再加上 --show-origin 可以看到檔案位置，是排查設定問題的第一步。', 'local 設定存放在專案的 .git/config，不會隨著 push 傳給其他人。', '每台新電腦都要重新設定一次，設定不會跟著 GitHub 帳號同步。'],
    traps: [['GitHub 上的提交沒有連到自己的帳號', 'commit 內的 Email 沒有加入 GitHub 帳號。先用 git log -1 --format=%ae 查看，再修正 user.email；GitHub 只比對 Email，不比對姓名。'], ['同一檔案在 Windows 與 Mac 之間整份顯示為已修改', '行尾符號不同。在專案加入 .gitattributes 並寫上 * text=auto，讓全隊使用相同規則，不要依賴每個人的 core.autocrlf。']],
    task: ['只為目前的專案把提交信箱設定為 ming@company.example，再印出實際生效的信箱。', c`git config --local user.email "ming@company.example"
git config --get user.email`, ['git config --local user.email', 'git config --get user.email'], '範圍選項用 local，讀取時不指定範圍才會得到生效值。'],
    quiz: ['global 與 local 都設定了 user.email，在該專案提交時會使用哪一個？', ['先設定的那一個', 'local 的值', 'global 的值', '兩個都寫入 commit'], 1, '範圍越小，優先順序越高，因此專案的 local 設定會蓋過 global。'],
    test: { cases: ['專案設定存在時，提交應使用專案的信箱。', '移除專案設定後，應回到全域的值。', '要求明確設定信箱卻找不到時，提交必須失敗，不能自動猜測。'], code: t`export GIT_CONFIG_GLOBAL="$PWD/global.gitconfig"
git config --global user.name "測試者"
git config --global user.email "me@example.com"
git config --global user.useConfigOnly true
git init -q -b main demo && cd demo

git config user.email "me@company.example"
commit a.txt 1 "first"
check '使用專案信箱' 'me@company.example' "$(git log -1 --format=%ae)"

git config --unset user.email
commit a.txt 2 "second"
check '回到全域信箱' 'me@example.com' "$(git log -1 --format=%ae)"

git config --global --unset user.email
check '沒有信箱時拒絕提交' 128 "$(status git commit --allow-empty -m third)"
check '沒有產生多餘提交' 2 "$(git rev-list --count HEAD)"`, debug: '先執行 git config --show-origin --show-scope --get-all user.email，確認每個值來自哪個檔案。\n\n如果提交仍使用意料之外的身分，檢查環境變數 GIT_AUTHOR_EMAIL 與 GIT_COMMITTER_EMAIL；它們的優先順序高於所有設定檔。', quiz: ['測試為什麼要用 GIT_CONFIG_GLOBAL 指向暫存檔？', ['讓 Git 執行較快', '避免測試改動使用者真正的設定，也不受原本設定影響', '否則無法建立 commit', '用來隱藏錯誤訊息'], 1, '測試應該與外部環境隔離，才能在任何電腦得到相同結果。'] }
  },
  'init-status': {
    why: 'git init 會在資料夾內建立 .git，所有歷史、分支與設定都存放在裡面；刪除 .git 就等於刪除整段歷史。專案檔案會經過三個區域：工作樹是你正在編輯的檔案；index（暫存區）是下一次提交的內容；repository 則是已經提交的歷史。\n\ngit status 的作用，就是比較這三個區域。剛建立的檔案是 untracked，加入後成為 staged，提交後若再修改則是 modified。養成在每個動作前後都執行 status 的習慣，就能避免提交錯檔案。自動化腳本應使用 --porcelain，因為它的格式固定，不會隨語言或版本改變。',
    code: c`cd "$(mktemp -d)"
git init -q -b main shop && cd shop

echo '# 商店' > README.md
echo '--- 新檔案'
git status --short

git add README.md
echo '--- 加入暫存區'
git status --short

git commit -qm "docs: add readme"
echo '--- 提交後（乾淨）'
git status --short

echo '第一版' >> README.md
git add README.md
echo '第二版' >> README.md
touch todo.txt
echo '--- 暫存後又修改，另有新檔案'
git status --short --branch

echo '--- 三個區域各自的行數'
echo "repository：$(git show HEAD:README.md | wc -l)"
echo "index：$(git show :README.md | wc -l)"
echo "工作樹：$(wc -l < README.md)"`,
    out: '--- 新檔案\n?? README.md\n--- 加入暫存區\nA  README.md\n--- 提交後（乾淨）\n--- 暫存後又修改，另有新檔案\n## main\nMM README.md\n?? todo.txt\n--- 三個區域各自的行數\nrepository：1\nindex：2\n工作樹：3',
    walk: ['short 格式的第一欄是暫存區狀態，第二欄是工作樹狀態；?? 代表尚未追蹤。', 'MM 表示同一檔案暫存後又再修改，此時提交只會包含暫存的那一版。', 'HEAD:路徑 讀取最近一次提交的內容，前面只有冒號的 :路徑 則讀取暫存區。', '沒有任何輸出代表工作樹是乾淨的。'],
    traps: [['在家目錄或桌面執行了 git init', '整個資料夾都會變成一個專案。先用 git rev-parse --show-toplevel 確認專案根目錄，若確定是誤建，再移除該處的 .git。'], ['專案內又出現另一個 .git', '外層只會記錄一個連結，不會收錄內層的檔案。若不打算使用 submodule，應移除內層的 .git 後重新加入。']],
    task: ['建立名為 notes 的新專案，預設分支為 main，進入後以精簡格式顯示狀態。', c`git init -b main notes
cd notes
git status --short`, ['git init', 'main', 'git status --short'], 'init 後面可以直接加上資料夾名稱。'],
    quiz: ['git status --short 顯示「MM app.js」，現在提交會得到哪個內容？', ['工作樹的最新內容', '暫存區的內容，不含之後的修改', '兩次修改都會提交', '提交會失敗'], 1, 'commit 只讀取暫存區；第二欄的 M 是尚未暫存的後續修改。'],
    test: { cases: ['提交所有檔案後，狀態應完全沒有輸出。', '檔案暫存後再修改，應同時顯示兩種狀態。', '在不是 Git 專案的資料夾查詢狀態，必須回傳錯誤。'], code: t`check '不是專案時失敗' 128 "$(status git status)"

git init -q -b main demo && cd demo
echo one > a.txt
check '新檔案未追蹤' '?? a.txt' "$(git status --porcelain)"

git add a.txt && git commit -qm "add a"
check '提交後乾淨' '' "$(git status --porcelain)"

echo two >> a.txt && git add a.txt
echo three >> a.txt
check '暫存後再修改' 'MM a.txt' "$(git status --porcelain)"

git commit -qm "add two"
check '提交只含暫存內容' 'two' "$(git show HEAD:a.txt | tail -1)"
check '後續修改仍保留' ' M a.txt' "$(git status --porcelain)"`, debug: '用 git diff 看工作樹與暫存區的差異，再用 git diff --staged 看暫存區與上次提交的差異，就能知道修改停在哪一區。\n\n若檔案完全沒出現在狀態中，執行 git check-ignore -v 路徑，查看是否被忽略規則排除。', quiz: ['自動化腳本判斷專案是否乾淨，最適合用哪個指令？', ['解析 git status 的完整文字', 'git status --porcelain 是否沒有輸出', '檢查資料夾修改時間', 'git log 是否為空'], 1, 'porcelain 是為程式設計的固定格式，沒有輸出就代表乾淨。'] }
  },
  staging: {
    why: '暫存區讓你決定「這次提交要包含什麼」，而不是把所有修改一起存檔。工作時常會順手修正錯字或加上除錯訊息，先挑選再提交，才能讓每個 commit 只說明一件事，也方便日後單獨撤銷。\n\ngit add 會把檔案當下的內容複製到暫存區，所以加入後再修改，必須重新 add。git add -p 可以把同一檔案拆成多個區塊逐一選擇，是整理提交最實用的工具。git add . 雖然方便，卻容易帶入秘密檔與產物；使用前先看 status，提交前再用 git diff --staged 檢查一次。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
printf 'def price():\n    return 100\n\n\n\n\n\n\ndef tax():\n    return 5\n' > shop.py
git add shop.py && git commit -qm "feat: add price and tax"

# 同一個檔案有兩件不相關的修改，另外還有一個新檔案
sed -i.bak 's/return 100/return 120/; s/return 5/return 6/' shop.py && rm shop.py.bak
echo 'API_KEY=secret' > .env

echo '--- 只選第一個區塊（y），略過第二個（n）'
printf 'y\nn\n' | git add -p shop.py > /dev/null
git status --short

echo '--- 將提交的內容'
git diff --staged --unified=0 | grep '^[+-] '
echo '--- 留在工作樹的內容'
git diff --unified=0 | grep '^[+-] '

git commit -qm "fix: correct price"
echo '--- 提交後'
git status --short`,
    out: '--- 只選第一個區塊（y），略過第二個（n）\nMM shop.py\n?? .env\n--- 將提交的內容\n-    return 100\n+    return 120\n--- 留在工作樹的內容\n-    return 5\n+    return 6\n--- 提交後\n M shop.py\n?? .env',
    walk: ['add -p 會逐一詢問每個區塊：y 加入、n 略過、s 再切小、q 結束、? 顯示說明。平常直接在終端機互動操作即可。', 'git diff --staged 比較暫存區與上次提交，也就是這次會提交的內容。', '沒有選取的修改仍留在工作樹，可以放進下一個提交。', '.env 一直是 ??，因為這裡沒有使用 git add . 全部加入。'],
    traps: [['加入後又改檔案，提交卻沒有包含最新內容', '暫存區保存的是 add 當下的內容。修改後重新 git add，並以 git diff --staged 確認。'], ['用 git add . 誤加了 .env 或大型產物', '尚未提交時，用 git restore --staged .env 移出暫存區，再把它寫進 .gitignore。若已經推送，憑證必須立即撤銷。']],
    task: ['只把 README.md 加入暫存區，並檢查即將提交的差異。', c`git add README.md
git diff --staged`, ['git add README.md', 'git diff --staged'], '指定檔名，不要使用 add .；檢查暫存內容要加上 --staged。'],
    quiz: ['想把同一個檔案中的兩個修改分成兩次提交，應該使用？', ['git add .', 'git add -p', 'git commit -a', 'git stash'], 1, '互動式暫存可以逐一挑選區塊，因此同一檔案也能拆成多個提交。'],
    test: { cases: ['只加入指定檔案時，提交不應包含其他修改。', '暫存後又移出暫存區，工作樹的內容必須保留。', '沒有暫存任何內容時，提交應失敗，不產生空提交。'], code: t`git init -q demo && cd demo
commit base.txt base "base"
echo a > a.txt; echo b > b.txt

git add a.txt
git commit -qm "add a"
check '只提交指定檔案' 'a.txt' "$(git show --format= --name-only HEAD)"
check '其他檔案仍未追蹤' '?? b.txt' "$(git status --porcelain)"

echo changed >> a.txt && git add a.txt
git restore --staged a.txt
check '移出暫存區' ' M a.txt' "$(git status --porcelain a.txt)"
check '修改仍保留' 'changed' "$(tail -1 a.txt)"

check '沒有暫存內容不能提交' 1 "$(status git commit -m empty)"
check '提交數不變' 2 "$(git rev-list --count HEAD)"`, debug: '提交內容不對時，依序比較 git diff（尚未暫存）與 git diff --staged（已暫存），找出檔案停在哪一區。\n\n剛提交就發現漏了檔案，且還沒推送，可以補上後執行 git commit --amend --no-edit；已推送則另外建立一個提交。', quiz: ['git commit 回傳代碼 1 並顯示 nothing to commit，最可能的原因是？', ['沒有連上網路', '沒有把修改加入暫存區，或根本沒有修改', '分支名稱錯誤', '必須先 push'], 1, '提交只讀取暫存區；暫存區與上次提交相同時，就沒有可提交的內容。'] }
  },
  commit: {
    why: 'commit 是整個專案在某一刻的快照，並記錄作者、時間、訊息與上一個 commit。原子提交指一個 commit 只完成一件事，而且該版本能正常執行。這樣審查者容易閱讀，出錯時可以只撤銷那一筆，也能用二分搜尋快速找到問題。\n\n訊息的第一行用一句話說明「這個提交會做什麼」，空一行後再解釋原因與影響。程式碼本身已經顯示改了什麼，訊息應補充為什麼。最近一次提交若尚未推送，可以用 --amend 修正；它會產生全新的 commit，因此不要用在已經分享的提交。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
echo 'total = price' > cart.py
git add cart.py
git commit -qm "feat: add cart total" -m "先不含運費；運費規則確定後再加入。"

echo '--- 第一次提交'
git log -1 --format='標題：%s%n內文：%b作者：%an'

echo '--- 漏了測試檔，補進同一個提交'
before=$(git rev-parse HEAD)
echo 'assert True' > test_cart.py
git add test_cart.py
git commit -q --amend --no-edit
git show --stat --format='%s' HEAD

echo "提交數：$(git rev-list --count HEAD)"
[ "$before" = "$(git rev-parse HEAD)" ] && echo '雜湊相同' || echo '雜湊已改變'`,
    out: '--- 第一次提交\n標題：feat: add cart total\n內文：先不含運費；運費規則確定後再加入。\n作者：林小明\n--- 漏了測試檔，補進同一個提交\nfeat: add cart total\n\n cart.py      | 1 +\n test_cart.py | 1 +\n 2 files changed, 2 insertions(+)\n提交數：1\n雜湊已改變',
    walk: ['第二個 -m 會成為空行之後的內文；內容較長時省略 -m，Git 會開啟編輯器。', '--amend 以新的 commit 取代最近一次提交，--no-edit 沿用原本的訊息。', 'commit 的雜湊由內容、作者、時間、訊息與父提交共同計算，任何一項改變都會得到新值。', '提交前可先執行 git diff --staged 與測試，確認這個版本能獨立運作。'],
    traps: [['一次提交包含格式調整、重構與新功能', '審查者無法分辨哪些會影響行為，也不能單獨撤銷。先提交格式調整，再提交功能。'], ['對已推送的提交使用 --amend', '本機與遠端的歷史會分岔，其他人更新時會遇到重複提交。已分享的內容應另外建立修正提交。']],
    task: ['以訊息「docs: explain local setup」提交暫存內容，再用一行顯示最近一次提交。', c`git commit -m "docs: explain local setup"
git log -1 --oneline`, ['git commit -m "docs: explain local setup"', 'git log -1 --oneline'], '-m 後面接訊息；log 加上 -1 只顯示一筆。'],
    quiz: ['git commit --amend 實際做了什麼？', ['直接修改原本的 commit 物件', '建立新的 commit 取代分支上最近的一筆', '只修改 GitHub 上的顯示', '刪除整段歷史'], 1, 'commit 一旦建立就不會改變；amend 是建立新物件，再讓分支指向它。'],
    test: { cases: ['提交後，HEAD 應包含暫存內容與正確的訊息。', '修正最近一次提交後，提交總數不變，但雜湊必須不同。', '訊息為空白時應拒絕提交，並保留暫存內容。'], code: t`git init -q demo && cd demo
echo one > a.txt && git add a.txt
git commit -qm "feat: add a"
check '訊息正確' 'feat: add a' "$(git log -1 --format=%s)"
check '內容正確' 'one' "$(git show HEAD:a.txt)"

before=$(git rev-parse HEAD)
git commit -q --amend -m "feat: add file a"
check '提交數不變' 1 "$(git rev-list --count HEAD)"
check '訊息已更新' 'feat: add file a' "$(git log -1 --format=%s)"
check '雜湊已改變' 1 "$(status test "$before" = "$(git rev-parse HEAD)")"

echo two >> a.txt && git add a.txt
check '拒絕空白訊息' 1 "$(status git commit -m '')"
check '暫存內容仍在' 'M  a.txt' "$(git status --porcelain)"`, debug: '先看 git status：提交失敗時，暫存內容不會消失，可以修正後重試。若訊息顯示 hook 失敗，問題在檢查腳本，不在 commit 指令。\n\n想找回 amend 之前的版本，可用 git reflog 找到前一個位置。', quiz: ['為什麼測試要確認 amend 後的雜湊已改變？', ['確認網路正常', '證明它產生了新提交，因此已推送的提交不應使用', '雜湊必須是偶數', '避免檔案變大'], 1, '新的雜湊代表歷史被改寫，這正是不能用在共享提交的原因。'] }
  },
  'history-log': {
    why: '歷史是排查問題的重要資料：什麼時候改的、誰改的、為什麼改。git log 預設從目前位置往回列出，專案變大後必須加上條件才實用。--oneline 精簡顯示，--graph 畫出分支關係，--all 包含所有分支。\n\n常用的篩選有三類：依時間或作者（--since、--author）、依訊息（--grep），以及依檔案（在 -- 後面加上路徑）。範圍 A..B 代表「B 有而 A 沒有」的提交，很適合在合併前確認分支多了什麼。找到提交後，再用 git show 看完整差異。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }

commit cart.py 1 "feat: add cart"
commit README.md 1 "docs: add readme"
git switch -qc feature/coupon
commit cart.py 2 "feat: add coupon"
git switch -q main
commit checkout.py 1 "fix: handle empty cart"

echo '--- 所有分支的關係圖'
git log --graph --all --format='%s%d'

echo '--- 訊息以 feat 開頭'
git log --all --grep='^feat' --format='%s'

echo '--- 只看動過 cart.py 的提交'
git log --format='%s' -- cart.py

echo '--- feature 比 main 多了什麼'
git log main..feature/coupon --format='%s'

echo '--- 某次提交改了哪些檔案'
git show --stat --format='%s' feature/coupon`,
    out: '--- 所有分支的關係圖\n* feat: add coupon (feature/coupon)\n| * fix: handle empty cart (HEAD -> main)\n|/\n* docs: add readme\n* feat: add cart\n--- 訊息以 feat 開頭\nfeat: add coupon\nfeat: add cart\n--- 只看動過 cart.py 的提交\nfeat: add cart\n--- feature 比 main 多了什麼\nfeat: add coupon\n--- 某次提交改了哪些檔案\nfeat: add coupon\n\n cart.py | 1 +\n 1 file changed, 1 insertion(+)',
    walk: ['--graph 的 * 是提交，線條表示父子關係；括號中的文字是指向該提交的分支。', 'format 可以自訂輸出：%s 是標題、%h 是短雜湊、%an 是作者、%ad 是日期。', '-- 用來分隔選項與路徑，避免檔名與分支名稱混淆。', 'main..feature 的方向很重要，反過來會得到 main 獨有的提交。'],
    traps: [['重新命名後，log 只顯示改名之後的歷史', '對單一檔案加上 --follow，Git 才會追蹤到舊檔名。'], ['git log 進入畫面後不知道如何離開', '內容由分頁程式顯示，按 q 離開。只想直接輸出時使用 git --no-pager log。']],
    task: ['以一行一筆的格式，列出所有分支的提交關係圖。', c`git log --oneline --graph --all`, ['git log', '--oneline', '--graph', '--all'], '三個選項分別負責精簡、畫線與納入所有分支。'],
    quiz: ['git log main..feature 會列出什麼？', ['兩個分支共同的提交', 'feature 有而 main 沒有的提交', 'main 有而 feature 沒有的提交', '所有提交'], 1, '兩個點的範圍表示「右邊可到達，但左邊不可到達」的提交。'],
    test: { cases: ['依訊息與路徑篩選，應只回傳符合條件的提交。', '兩個分支指向同一個提交時，範圍查詢應沒有輸出。', '查詢不存在的分支時應回傳錯誤，而不是當成沒有提交。'], code: t`git init -q -b main demo && cd demo
commit a.txt 1 "feat: a"
commit b.txt 1 "docs: b"

check '依訊息篩選' 'feat: a' "$(git log --grep='^feat' --format=%s)"
check '依路徑篩選' 'docs: b' "$(git log --format=%s -- b.txt)"

git branch feature
check '相同位置沒有差異' '' "$(git log main..feature --format=%s)"

git switch -q feature && commit c.txt 1 "feat: c"
check '只列出分支獨有提交' 'feat: c' "$(git log main..feature --format=%s)"
check '反向沒有差異' 0 "$(git rev-list --count feature..main)"

check '不存在的分支' 128 "$(status git log missing --)"`, debug: '結果太少時，先移除所有條件，再逐一加回，找出是哪個條件排除了提交。確認目前在哪個分支，或加上 --all。\n\n結果太多時，檢查兩個點的左右順序；範圍寫反是最常見的原因。', quiz: ['想數出 feature 比 main 多幾個提交，最直接的指令是？', ['git log | wc', 'git rev-list --count main..feature', 'git status', 'git branch --count'], 1, 'rev-list --count 直接輸出數字，不受 log 格式影響，適合用在腳本。'] }
  },
  diff: {
    why: 'git diff 回答「兩個版本之間差了什麼」，關鍵是知道自己在比較哪兩邊。不加參數時比較工作樹與暫存區；--staged 比較暫存區與上次提交；git diff HEAD 則一次看完所有尚未提交的修改。\n\n比較分支時要分清兩個點與三個點。main..feature 直接比較兩端的內容，因此 main 後來新增的東西也會混進來；main...feature 從兩者的分岔點開始比較，只顯示 feature 自己的修改，GitHub 的 PR 頁面就是採用這種方式。差異很大時，先用 --stat 看整體範圍，再縮小到特定路徑。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }

commit cart.py 'base' "feat: add cart"
git switch -qc feature
commit coupon.py 'coupon' "feat: add coupon"
git switch -q main
commit fix.py 'fix' "fix: urgent"

echo '--- 兩個點：直接比較兩端'
git diff --name-status main..feature
echo '--- 三個點：feature 從分岔點開始的修改'
git diff --name-status main...feature

echo 'staged' >> cart.py && git add cart.py
echo 'unstaged' >> cart.py
echo '--- 尚未暫存'
git diff --unified=0 cart.py | tail -1
echo '--- 已暫存'
git diff --staged --unified=0 cart.py | tail -1
echo '--- 與上次提交的全部差異'
git diff --stat HEAD

echo '--- 逐字比較'
echo '價格 100 元' > a.txt; echo '價格 120 元' > b.txt
git diff --no-index --word-diff=plain a.txt b.txt | tail -1`,
    out: '--- 兩個點：直接比較兩端\nA	coupon.py\nD	fix.py\n--- 三個點：feature 從分岔點開始的修改\nA	coupon.py\n--- 尚未暫存\n+unstaged\n--- 已暫存\n+staged\n--- 與上次提交的全部差異\n cart.py | 2 ++\n 1 file changed, 2 insertions(+)\n--- 逐字比較\n價格 [-100-]{+120+} 元',
    walk: ['name-status 的 A 是新增、M 是修改、D 是刪除、R 是改名。', '兩個點的結果出現 D fix.py，只是因為 feature 還沒有它，並不是 feature 刪除了檔案。', 'diff 的減號是左邊的版本，加號是右邊的版本。', '--word-diff 只標出改變的詞，適合閱讀文件；--no-index 可比較不在專案內的檔案。'],
    traps: [['git diff 沒有輸出，以為修改消失了', '修改可能已經暫存。改用 git diff --staged，或以 git diff HEAD 一次查看。'], ['差異滿是空白變動，看不到真正的修改', '用 git diff -w 忽略空白先行審查，並把格式調整獨立成另一個提交。']],
    task: ['顯示 feature 分支從 main 分岔之後，修改了哪些檔案以及增減行數。', c`git diff --stat main...feature`, ['git diff', '--stat', 'main...feature'], '使用三個點，從共同祖先開始比較。'],
    quiz: ['main 在分岔後又新增了檔案，想看 feature 自己改了什麼，應使用？', ['git diff main..feature', 'git diff main...feature', 'git diff --staged', 'git diff HEAD'], 1, '三個點以共同祖先為起點，不會把 main 後來的變動算進來。'],
    test: { cases: ['三個點只應顯示分支本身的修改。', '全部暫存後，一般 diff 沒有輸出，--staged 仍要看得到。', '腳本以 --quiet 檢查時，有差異必須回傳代碼 1。'], code: t`git init -q -b main demo && cd demo
commit a.txt 1 "base"
git switch -qc feature && commit f.txt 1 "feature"
git switch -q main && commit m.txt main "main"

check '三個點只看分支修改' 'f.txt' "$(git diff --name-only main...feature)"
check '兩個點包含兩邊差異' 2 "$(git diff --name-only main..feature | wc -l | tr -d ' ')"

check '沒有修改時回傳 0' 0 "$(status git diff --quiet)"
echo 2 >> a.txt
check '有修改時回傳 1' 1 "$(status git diff --quiet)"

git add a.txt
check '暫存後一般 diff 為空' '' "$(git diff --name-only)"
check 'staged 看得到' 'a.txt' "$(git diff --staged --name-only)"
check 'HEAD 比較包含暫存內容' 1 "$(status git diff --quiet HEAD)"`, debug: '先寫下「左邊是哪個版本、右邊是哪個版本」，再檢查指令是否真的比較這兩邊。\n\n新檔案沒有出現時，它可能還是 untracked；git diff 只比較已追蹤的檔案，先執行 git add -N 路徑 即可顯示。', quiz: ['git diff --quiet 回傳 1 代表？', ['指令語法錯誤', '比較的兩邊有差異', '專案不存在', '沒有任何差異'], 1, '0 代表相同、1 代表不同，更大的代碼才是執行錯誤，適合讓腳本判斷。'] }
  },
  ignore: {
    why: '.gitignore 告訴 Git 哪些未追蹤的檔案不必顯示，例如套件目錄、編譯產物、紀錄檔與本機設定。判斷標準是：能從其他檔案重新產生，或只屬於自己電腦的檔案，都不該提交；鎖定檔（例如 package-lock.json）則應該提交，因為它讓所有人安裝相同版本。\n\n規則只影響尚未追蹤的檔案。已經提交過的檔案，加入規則後仍會繼續被追蹤，必須先用 git rm --cached 停止追蹤。個人編輯器產生的檔案應放在全域忽略檔，不要塞進每個專案。環境設定則提交一份沒有真實值的 .env.example 供他人參考。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
cat > .gitignore <<'EOF'
# 相依套件與產物
node_modules/
/dist
*.log
# 保留這一份紀錄
!important.log
# 本機設定，但保留範例
.env
.env.*
!.env.example
EOF

mkdir -p node_modules/pkg dist src/dist
touch node_modules/pkg/a.js dist/app.js src/dist/keep.js debug.log important.log
touch .env .env.local .env.example

echo '--- 會被 Git 看見的檔案'
git status --short --untracked-files=all

echo '--- 每個檔案由哪條規則決定'
git check-ignore -v debug.log dist/app.js .env.local

echo '--- 已追蹤的檔案不受規則影響'
echo 'old' > old.log && git add -f old.log && git commit -qm "track log"
echo 'new' >> old.log
git status --short old.log
git rm -q --cached old.log
git status --short old.log
ls old.log`,
    out: '--- 會被 Git 看見的檔案\n?? .env.example\n?? .gitignore\n?? important.log\n?? src/dist/keep.js\n--- 每個檔案由哪條規則決定\n.gitignore:4:*.log	debug.log\n.gitignore:3:/dist	dist/app.js\n.gitignore:9:.env.*	.env.local\n--- 已追蹤的檔案不受規則影響\n M old.log\nD  old.log\nold.log',
    walk: ['結尾的斜線只比對目錄；開頭的斜線只比對與 .gitignore 同層的項目，因此 src/dist 不受影響。', '! 用來重新納入，必須寫在排除規則之後，後面的規則優先。', 'check-ignore -v 會列出檔名、行號與規則，是查詢「為什麼被忽略」最快的方法。', 'git rm --cached 只移除追蹤，磁碟上的檔案仍然存在。'],
    traps: [['.env 已加入 .gitignore，修改仍出現在 status', '它之前已經被提交。執行 git rm --cached .env 後提交；若內容含有憑證，還要立即更換，因為舊歷史仍保留它。'], ['忽略整個目錄後，用 ! 無法保留其中的檔案', 'Git 不會進入已排除的目錄。改成排除 dir/* 再重新納入 !dir/keep.txt。']],
    task: ['查出 .env 是被哪一個檔案的哪一條規則忽略。', c`git check-ignore -v .env`, ['git check-ignore', '-v', '.env'], '加上 -v 才會顯示規則的來源。'],
    quiz: ['檔案已經提交過，之後才寫進 .gitignore，結果是？', ['立即停止追蹤', '仍會被追蹤，需要 git rm --cached', '檔案會被刪除', '歷史中的版本也會消失'], 1, '忽略規則只套用在未追蹤的檔案，已追蹤的檔案要另外移出。'],
    test: { cases: ['符合規則的檔案應被忽略，例外檔案應保留。', '開頭有斜線的規則只作用在根目錄。', '已追蹤的檔案不受規則影響，停止追蹤後才會被忽略，且磁碟檔案必須保留。'], code: t`git init -q demo && cd demo
printf '/build\n*.log\n!keep.log\n.env\n' > .gitignore
mkdir -p build src/build

check '忽略一般紀錄' 0 "$(status git check-ignore a.log)"
check '保留例外紀錄' 1 "$(status git check-ignore keep.log)"
check '忽略根目錄 build' 0 "$(status git check-ignore build/x)"
check '不影響子目錄 build' 1 "$(status git check-ignore src/build/x)"

echo 'KEY=1' > .env
git add -f .env && git commit -qm "oops"
echo 'KEY=2' > .env
check '已追蹤仍會顯示' ' M .env' "$(git status --porcelain .env)"

git rm -q --cached .env && git commit -qm "stop tracking env"
check '停止追蹤後被忽略' '' "$(git status --porcelain .env)"
check '磁碟檔案保留' 'KEY=2' "$(cat .env)"`, debug: '使用 git check-ignore -v 路徑 找出生效的規則。沒有輸出代表沒有規則符合，可能是檔案已被追蹤，或路徑寫錯。\n\n規則有效但結果相反時，檢查後面是否還有另一條 ! 規則，或上層目錄已被排除。', quiz: ['哪一個檔案通常應該提交？', ['node_modules', 'package-lock.json', '.env', 'debug.log'], 1, '鎖定檔讓每個人與 CI 安裝相同版本；其他三者可重新產生或含有本機資料。'] }
  },
  'move-remove': {
    why: 'Git 記錄的是每個版本的完整內容，並不會記錄「改名」這個動作。查看歷史時，它比較前後兩個版本：若消失的檔案與新增的檔案內容夠相似（預設 50%），就顯示為改名。因此改名與大幅改寫最好分成兩個提交，否則 Git 會視為刪除舊檔、新增新檔，後續的追查與合併都會變困難。\n\ngit mv 與 git rm 只是把檔案操作與 git add 合成一步。git rm --cached 則只停止追蹤、保留磁碟檔案，常用於誤提交的設定檔。刪除檔案後，舊版本仍存在歷史中，因此刪除不能用來清除秘密。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
printf 'line %s\n' 1 2 3 4 5 6 7 8 9 10 > cart.py
echo 'KEY=1' > .env
git add . && git commit -qm "feat: add cart"

git mv cart.py basket.py
echo '--- 暫存為改名'
git status --short
git commit -qm "refactor: rename cart to basket"

echo '--- 追蹤改名前的歷史'
git log --follow --format='%s' --name-status -- basket.py

echo '--- 停止追蹤，但保留檔案'
git rm -q --cached .env
git status --short
ls .env
echo '.env' > .gitignore
git add .gitignore && git commit -qm "chore: stop tracking env"

echo '--- 刪除的檔案仍可從歷史讀取'
git show HEAD~1:.env`,
    out: '--- 暫存為改名\nR  cart.py -> basket.py\n--- 追蹤改名前的歷史\nrefactor: rename cart to basket\n\nR100	cart.py	basket.py\nfeat: add cart\n\nA	cart.py\n--- 停止追蹤，但保留檔案\nD  .env\n?? .env\n.env\n--- 刪除的檔案仍可從歷史讀取\nKEY=1',
    walk: ['R 表示暫存區偵測到改名；後面的數字（例如 R100）是相似度百分比。', '--follow 讓單一檔案的歷史可以跨越改名。', 'rm --cached 後同一檔案顯示 D 與 ??：從暫存區移除，但磁碟上還在。', '最後一行說明刪除不會改變過去，外洩的憑證必須更換。'],
    traps: [['在不分大小寫的系統把 Cart.py 改成 cart.py，其他人卻沒看到改變', '檔案系統視為相同檔名。使用 git mv 分兩步改名，先改成暫時名稱，再改成最終名稱。'], ['改名同時重寫內容，歷史因此中斷', '先提交單純的改名，再提交內容修改。']],
    task: ['停止追蹤 .env，但保留磁碟上的檔案，並以精簡格式確認狀態。', c`git rm --cached .env
git status --short`, ['git rm --cached .env', 'git status --short'], '沒有 --cached 會連磁碟檔案一起刪除。'],
    quiz: ['Git 如何判斷檔案被重新命名？', ['在 commit 中記錄改名動作', '查看時比較刪除與新增檔案的內容相似度', '比較檔案修改時間', '詢問 GitHub'], 1, 'commit 只保存快照，改名是在顯示差異時推測出來的。'],
    test: { cases: ['單純改名後應辨識為改名，並能追溯舊歷史。', '改名同時大幅改寫，會被視為刪除與新增。', '移除不存在的檔案必須失敗，且不影響其他檔案。'], code: t`git init -q demo && cd demo
seq 1 20 > a.txt && git add a.txt && git commit -qm "add a"

git mv a.txt b.txt && git commit -qm "rename"
check '辨識為改名' 'R100 a.txt b.txt' "$(git show --format= --name-status HEAD | tr '\t' ' ')"
check '可追溯舊歷史' 2 "$(git log --follow --oneline -- b.txt | wc -l | tr -d ' ')"

git mv b.txt c.txt && seq 101 140 > c.txt && git add c.txt
git commit -qm "rename and rewrite"
check '大幅改寫不算改名' 'A D' "$(git show --format= --name-status HEAD | cut -c1 | sort | tr '\n' ' ' | sed 's/ $//')"

git rm -q --cached c.txt
check '磁碟檔案保留' 40 "$(wc -l < c.txt | tr -d ' ')"
check '移除不存在的檔案' 128 "$(status git rm missing.txt)"`, debug: '改名沒有被辨識時，用 git diff -M30% --name-status HEAD~1 降低相似度門檻，確認是否因為內容改太多。\n\n誤用 git rm 刪除檔案且尚未提交，執行 git restore --staged --worktree 路徑 即可復原。', quiz: ['為什麼改名與改寫應該分成兩個提交？', ['Git 一次只能處理一個檔案', '相似度太低時會被視為刪除與新增，追查歷史會中斷', '可以減少專案大小', 'GitHub 會拒絕推送'], 1, '單純改名的相似度是 100%，後續 log --follow、blame 與合併才能接續。'] }
  },
  restore: {
    why: 'git restore 用來撤銷尚未提交的修改，必須先分清要還原哪一區。git restore --staged 把檔案移出暫存區，工作樹內容不變，非常安全；git restore 檔案則會用暫存區的版本覆蓋工作樹，尚未暫存的修改會永久消失，而且 Git 沒有保存過它，無法找回。\n\n執行前先看 git diff，確定要丟棄的內容。只想丟棄部分修改時加上 -p；不確定時先用 git stash 保存。--source 可以從任何提交取回單一檔案，適合找回舊版本，而不必移動整個分支。舊教材常見的 git checkout -- 檔案 具有相同效果，但因為 checkout 也負責切換分支，容易誤用。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
echo 'v1' > price.txt && git add . && git commit -qm "price v1"
echo 'v2' > price.txt && git commit -qam "price v2"

echo '暫存的修改' >> price.txt && git add price.txt
echo '後來的修改' >> price.txt

echo '--- 1. 丟棄後來的修改，回到暫存的版本'
git restore price.txt
cat price.txt

echo '--- 2. 移出暫存區，內容仍在工作樹'
git restore --staged price.txt
git status --short
cat price.txt

echo '--- 3. 丟棄全部，回到上次提交'
git restore price.txt
cat price.txt

echo '--- 4. 從較早的提交取回單一檔案'
git restore --source=HEAD~1 price.txt
cat price.txt
git status --short`,
    out: '--- 1. 丟棄後來的修改，回到暫存的版本\nv2\n暫存的修改\n--- 2. 移出暫存區，內容仍在工作樹\n M price.txt\nv2\n暫存的修改\n--- 3. 丟棄全部，回到上次提交\nv2\n--- 4. 從較早的提交取回單一檔案\nv1\n M price.txt',
    walk: ['沒有 --staged 時，資料來源是暫存區，而不是上次提交。', '--staged 只更動暫存區，不會遺失內容。', '同時加上 --staged --worktree，會把兩區一起還原到 HEAD。', '取回舊版後，檔案顯示為已修改；要保留就提交，不保留就再次 restore。'],
    traps: [['執行 git restore . 後，發現還有需要的修改', '未暫存也未提交的內容無法由 Git 找回，只能試試編輯器的本機歷史。先 stash 再清理比較安全。'], ['想撤銷已提交的修改，卻使用 restore', 'restore 處理的是檔案內容。已分享的提交應使用 git revert 建立反向提交。']],
    task: ['把 notes.md 移出暫存區，但保留工作樹中的修改，並確認狀態。', c`git restore --staged notes.md
git status --short`, ['git restore --staged notes.md', 'git status --short'], '有 --staged 才只處理暫存區。'],
    quiz: ['檔案有尚未暫存的修改，執行 git restore 檔案 後會怎樣？', ['移到暫存區', '修改被丟棄，且 Git 無法找回', '自動存進 stash', '建立反向提交'], 1, '這些內容從未寫入 Git 的物件資料庫，因此沒有任何紀錄可以復原。'],
    test: { cases: ['移出暫存區後，工作樹內容不變。', '同時有暫存與未暫存的修改時，restore 應回到暫存版本。', '還原不存在的路徑時應失敗，且不影響其他修改。'], code: t`git init -q demo && cd demo
commit a.txt v1 "v1"
commit a.txt v2 "v2"

echo staged >> a.txt && git add a.txt
echo later >> a.txt
git restore a.txt
check '回到暫存版本' 'staged' "$(tail -1 a.txt)"

git restore --staged a.txt
check '移出暫存區' ' M a.txt' "$(git status --porcelain)"
check '內容不變' 'staged' "$(tail -1 a.txt)"

check '不存在的路徑' 1 "$(status git restore missing.txt)"
check '其他修改不受影響' 'staged' "$(tail -1 a.txt)"

git restore --source=HEAD~1 --staged --worktree a.txt
check '取回舊版本' 'v1' "$(cat a.txt)"
check '兩區一致' 'M  a.txt' "$(git status --porcelain)"`, debug: '還原前先執行 git diff 與 git diff --staged，把結果存成檔案就是最簡單的備份：git diff > backup.patch。\n\n若曾經執行過 git add，內容其實已寫入物件資料庫，可用 git fsck --lost-found 嘗試找回。', quiz: ['哪個指令絕對不會改變工作樹的檔案內容？', ['git restore a.txt', 'git restore --staged a.txt', 'git restore --source=HEAD~1 a.txt', 'git reset --hard'], 1, '只有 --staged 時僅更新暫存區，其他三個都會覆寫磁碟檔案。'] }
  },
  'foundation-project': {
    why: '這個專案把前九課串在一起：建立專案、寫好忽略規則、分三次提交，最後自行審查。目標不是寫很多程式，而是讓別人只看 git log 就能理解專案如何形成。\n\n第一個提交應先放入 .gitignore 與說明文件，從一開始就避免誤收產物。接著每完成一個可運作的步驟就提交一次；功能與測試若缺一不可，應放在同一個提交。完成後，在全新的資料夾重新 clone 並執行測試，可以驗證是否漏提交檔案，這也是 CI 每次所做的事。',
    code: c`cd "$(mktemp -d)"
root=$PWD
git init -q calculator && cd calculator

# 1. 說明文件與忽略規則
printf '# 計算機\n\n執行測試：sh test.sh\n' > README.md
printf '*.log\n.env\n' > .gitignore
git add README.md .gitignore
git commit -qm "docs: add overview and ignore rules"

# 2. 功能與測試放在同一個提交
cat > add.sh <<'EOF'
add() { echo $(($1 + $2)); }
EOF
cat > test.sh <<'EOF'
. ./add.sh
[ "$(add 2 3)" = 5 ] && echo '測試通過'
EOF
echo '執行紀錄' > run.log
git add add.sh test.sh
git diff --staged --stat
git commit -qm "feat: add addition with test"

# 3. 修正文件
echo '支援整數加法。' >> README.md
git commit -qam "docs: describe supported operation"

echo '--- 歷史（由舊到新）'
git log --reverse --format='%s' --name-only | grep .

echo '--- 在全新的複本驗證'
git clone -q "$root/calculator" "$root/fresh" && cd "$root/fresh"
sh test.sh
git status --short | wc -l | tr -d ' '
ls run.log 2>/dev/null || echo 'run.log 沒有被提交'`,
    out: ' add.sh  | 1 +\n test.sh | 2 ++\n 2 files changed, 3 insertions(+)\n--- 歷史（由舊到新）\ndocs: add overview and ignore rules\n.gitignore\nREADME.md\nfeat: add addition with test\nadd.sh\ntest.sh\ndocs: describe supported operation\nREADME.md\n--- 在全新的複本驗證\n測試通過\n0\nrun.log 沒有被提交',
    walk: ['每次提交前都用 git diff --staged 檢查，而不是直接使用 add .。', '訊息說明目的，因此只看標題就能知道專案的三個階段。', 'clone 只會得到已提交的內容，能立即發現遺漏的檔案。', 'commit -am 只包含已追蹤檔案的修改，不會加入新檔案。'],
    traps: [['在自己電腦可以執行，別人 clone 後卻失敗', '通常是檔案被忽略或忘記加入。定期在乾淨的複本執行一次測試。'], ['把所有工作放進一個「initial commit」', '之後無法分辨或撤銷個別修改。依可運作的步驟分開提交。']],
    task: ['把 README.md 加入暫存區，以「docs: add overview」提交，最後列出單行歷史。', c`git add README.md
git commit -m "docs: add overview"
git log --oneline`, ['git add README.md', 'git commit -m "docs: add overview"', 'git log --oneline'], '依序是挑選、提交與檢查。'],
    quiz: ['要確認專案沒有遺漏任何必要檔案，最可靠的方法是？', ['再次執行 git status', '在另一個資料夾 clone 後執行測試', '重新開啟編輯器', '查看檔案數量'], 1, 'clone 只含已提交的內容，等於其他人實際拿到的版本。'],
    test: { cases: ['每個提交都應該能獨立通過測試。', '忽略的檔案不應出現在任何一個提交中。', '複本若缺少必要檔案，驗證必須失敗。'], code: t`git init -q -b main demo && cd demo
printf '*.log\n' > .gitignore
git add .gitignore && git commit -qm "chore: ignore logs"
echo 'echo ok' > app.sh
echo 'test "$(sh app.sh)" = ok' > test.sh
echo log > run.log
git add app.sh test.sh && git commit -qm "feat: add app with test"
echo '# app' > README.md && git add README.md && git commit -qm "docs: add readme"

git clone -q . ../fresh
check '複本測試通過' 0 "$(cd ../fresh && status sh test.sh)"
check '產物從未提交' '' "$(git log --all --format=%h -- run.log)"
check '共有三個提交' 3 "$(git rev-list --count main)"

for id in $(git rev-list main -- app.sh README.md); do
  git -C ../fresh switch -q --detach "$id"
  check '每個版本都能通過' 0 "$(cd ../fresh && status sh test.sh)"
done

rm ../fresh/app.sh
check '缺少檔案時失敗' 1 "$(cd ../fresh && status sh test.sh)"`, debug: '在複本中失敗時，比較 git ls-files 與實際資料夾的檔案清單，找出沒有提交的檔案。\n\n接著用 git check-ignore -v 查看它是否被忽略規則排除；確定需要時，調整規則而不是每次都用 add -f。', quiz: ['功能與它的測試為什麼適合放在同一個提交？', ['可以減少檔案數量', '每個版本都能被驗證，撤銷時也會一起移除', 'Git 要求必須如此', '測試檔不能單獨提交'], 1, '原子提交要讓該版本自成完整的一步，程式與測試不應分離。'] }
  }
};
