import { code as c } from '../code.js';
import { shellTest as t } from './shell-test.js';

export default {
  workflows: {
    why: '工作流程決定「程式碼怎麼從想法走到正式環境」，應依發布方式選擇，不是分支越多越專業。GitHub Flow 只有 main 與短期分支，合併後就能發布，適合多數網站與內部系統。Trunk-based 更進一步，分支只存在數小時到一兩天，未完成的功能用 feature flag 關閉，需要可靠的自動測試。\n\nGit Flow 有 develop、release、hotfix 等長期分支，適合同時維護多個版本的安裝型軟體；用在持續部署的網站，往往只增加合併成本。只有確實需要維護舊版本時，才建立 release/x.y 分支，並規定修正先進 main，再移植到舊版。無論選哪一種，分支存在越久，與 main 的差異就越大，衝突與風險也越高。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit app.txt 1 "feat: v1"

# GitHub Flow：短期分支 → 合併 → 刪除
git switch -qc feature/search
cat > search.sh <<'EOF'
# 未完成的功能預設關閉，因此可以提早合併
if [ "§{SEARCH_ENABLED:-0}" = 1 ]; then echo '新搜尋'; else echo '舊搜尋'; fi
EOF
git add search.sh && git commit -qm "feat: add search behind flag"
git switch -q main && git merge -q --squash feature/search > /dev/null
git commit -qm "feat: add search behind flag (#12)"
git branch -q -D feature/search
echo '--- 已合併，但尚未開放'
sh search.sh
SEARCH_ENABLED=1 sh search.sh

# 需要維護舊版時才建立 release 分支
git branch release/1.0 HEAD~1
commit login.txt 'patched' "fix: login crash"
git switch -q release/1.0
git cherry-pick -x main > /dev/null
echo '--- 舊版只得到修正'
git log --format='%s'

echo '--- 找出落後 main 的分支'
git for-each-ref --format='%(refname:short) %(ahead-behind:main)' refs/heads`,
    out: '--- 已合併，但尚未開放\n舊搜尋\n新搜尋\n--- 舊版只得到修正\nfix: login crash\nfeat: v1\n--- 找出落後 main 的分支\nmain 0 0\nrelease/1.0 1 2',
    walk: ['squash 合併讓 main 的每筆提交對應一個 PR，歷史容易閱讀。', '功能開關把「合併程式碼」與「開放給使用者」分成兩件事。', '修正先進 main 再移植，避免新版本又出現相同的錯誤。', 'ahead-behind 會列出領先與落後的提交數，落後太多的分支應更新或關閉；需要 Git 2.41 以上。'],
    traps: [['小型團隊直接套用完整的 Git Flow', '每次發布要合併多個長期分支。先使用 GitHub Flow，出現多版本維護的需求時再增加分支。'], ['功能分支開發一個月才合併', '衝突與審查量都會失控。切成可獨立合併的小步驟，未完成的部分以功能開關隱藏。']],
    task: ['更新本機 main（只允許快轉），再從它建立短期分支 feature/small-change。', c`git switch main
git pull --ff-only
git switch -c feature/small-change`, ['git switch main', 'git pull --ff-only', 'git switch -c feature/small-change'], '每次都從最新的 main 開始，可以減少衝突。'],
    quiz: ['每天部署多次的網站，最適合的分支策略是？', ['每個環境一個長期分支', '短期分支搭配自動測試，合併到 main 後部署', '所有人直接推送 main，不做檢查', '每季才合併一次'], 1, '短期分支能讓整合問題及早出現，搭配測試與功能開關就能安全地頻繁部署。'],
    test: { cases: ['功能開關打開時使用新功能，預設則維持舊行為。', '移植到舊版分支時，只包含修正，不含新功能。', '開關的值不正確時，必須視為關閉。'], code: t`git init -q -b main demo && cd demo
echo 'case "§{NEW_UI:-}" in 1) echo new ;; *) echo old ;; esac' > app.sh
git add . && git commit -qm "feat: new ui behind flag"
check '預設關閉' 'old' "$(sh app.sh)"
check '打開後使用新功能' 'new' "$(NEW_UI=1 sh app.sh)"
check '錯誤的值視為關閉' 'old' "$(NEW_UI=yes-please sh app.sh)"
check '空值視為關閉' 'old' "$(NEW_UI= sh app.sh)"

git branch release/1.0
commit search.txt 1 "feat: search"
commit fix.txt 1 "fix: crash"
git switch -q release/1.0 && git cherry-pick main > /dev/null
check '舊版包含修正' 0 "$(status test -f fix.txt)"
check '舊版不含新功能' 1 "$(status test -f search.txt)"
check '修正已同步到兩邊' '' "$(git cherry main release/1.0 | grep '^+' || true)"`, debug: '正式環境與 main 不一致時，先確認部署的提交雜湊，再用 git log 部署雜湊..main 列出尚未上線的內容。\n\n修正在新版又出現時，用 git cherry -v main release/1.0 找出只存在舊版分支的提交。', quiz: ['修正要同時進入 main 與 release/1.0，建議的順序是？', ['只修 release/1.0', '先合併到 main，再 cherry-pick 到 release/1.0', '把 main 整個合併到 release/1.0', '各自重新寫一次'], 1, '先進 main 可確保未來版本一定包含修正，舊版再取得相同的變更。'] }
  },
  'commit-conventions': {
    why: 'Conventional Commits 規定訊息的第一行為「類型(範圍): 說明」。常見類型有 feat 新功能、fix 修正、docs 文件、refactor 重構、test 測試、chore 雜務。破壞相容性的變更在冒號前加上驚嘆號，或在訊息最後寫 BREAKING CHANGE。\n\n統一格式有兩個實際好處：搜尋歷史時可以依類型與範圍篩選；工具也能據此計算下一個版本號並產生更新紀錄。feat 對應次版號、fix 對應修訂號、破壞性變更對應主版號。格式只是工具，說明仍應寫出對使用者或開發者的影響；「fix: 修正 bug」符合格式，卻沒有任何資訊。使用 squash 合併的團隊，只需要檢查 PR 標題。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { git commit -q --allow-empty -m "$@"; }

valid() {
  echo "$1" | grep -Eq '^(feat|fix|docs|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9-]+\))?!?: .{3,}$'
}
for title in 'feat(cart): add coupon field' 'fix!: remove old login' 'update code' 'feat:no space'; do
  valid "$title" && echo "通過：$title" || echo "不符：$title"
done

# 依提交類型計算下一個版本
next_version() {
  range="$1..HEAD"; IFS=. read -r major minor patch <<< "§{1#v}"
  if git log --format='%s%n%b' "$range" | grep -Eq '^[a-z]+(\([^)]*\))?!:|^BREAKING CHANGE:'; then
    echo "v$((major + 1)).0.0"
  elif git log --format=%s "$range" | grep -Eq '^feat[(:]'; then echo "v$major.$((minor + 1)).0"
  elif git log --format=%s "$range" | grep -Eq '^fix[(:]'; then echo "v$major.$minor.$((patch + 1))"
  else echo "$1"; fi
}

echo '--- 版本計算'
commit "chore: init" && git tag v1.4.2
commit "docs: update readme";                      next_version v1.4.2
commit "fix(login): handle empty student id";      next_version v1.4.2
commit "feat(cart): add coupon";                   next_version v1.4.2
commit "refactor: drop v1 api" -m "BREAKING CHANGE: 移除 /v1 路徑"; next_version v1.4.2

echo '--- 只看 login 範圍'
git log --format='%s' --grep='(login)'`,
    out: '通過：feat(cart): add coupon field\n通過：fix!: remove old login\n不符：update code\n不符：feat:no space\n--- 版本計算\nv1.4.2\nv1.4.3\nv1.5.0\nv2.0.0\n--- 只看 login 範圍\nfix(login): handle empty student id',
    walk: ['驗證規則允許選填的範圍與驚嘆號，冒號後面必須有空格。', '判斷時先檢查破壞性變更，再看 feat，最後看 fix，因為影響最大的優先。', '只有文件修改時，版本不需要改變。', '實務上可使用 commitlint 檢查、release-please 或 semantic-release 產生版本，不必自行維護腳本。'],
    traps: [['一筆提交同時包含新功能與修正，不知道選哪個類型', '這表示提交內容太多。拆成兩筆，各自使用正確的類型。'], ['把破壞相容性的變更只寫成 feat', '使用者升級次版號就會出錯。加上驚嘆號，並在內文說明如何遷移。']],
    task: ['提交暫存內容：這是 login 範圍的修正，說明為「handle empty student id」。', c`git commit -m "fix(login): handle empty student id"`, ['git commit -m', 'fix(login): handle empty student id'], '格式是類型、括號內的範圍、冒號、空格與說明。'],
    quiz: ['依 Conventional Commits，哪一筆會使主版號增加？', ['feat: add export', 'fix: correct total', 'feat(api)!: remove v1 endpoint', 'docs: rewrite guide'], 2, '冒號前的驚嘆號表示破壞相容性，對應語意化版本的主版號。'],
    test: { cases: ['修正、新功能與破壞性變更，應分別增加正確的版號。', '沒有會影響使用者的提交時，版本維持不變。', '格式不正確的標題必須被拒絕。'], code: t`valid() { echo "$1" | grep -Eq '^(feat|fix|docs|chore)(\([a-z0-9-]+\))?!?: .{3,}$'; }
bump() {
  IFS=. read -r major minor patch <<< "$1"
  if grep -Eq '^[a-z]+(\([^)]*\))?!:' <<< "$2"; then echo "$((major + 1)).0.0"
  elif grep -Eq '^feat[(:]' <<< "$2"; then echo "$major.$((minor + 1)).0"
  elif grep -Eq '^fix[(:]' <<< "$2"; then echo "$major.$minor.$((patch + 1))"
  else echo "$1"; fi
}

check '修正' 1.4.3 "$(bump 1.4.2 'fix: total')"
check '新功能' 1.5.0 "$(bump 1.4.2 $'fix: total\nfeat(cart): coupon')"
check '破壞性變更' 2.0.0 "$(bump 1.4.2 $'feat: coupon\nfix(api)!: remove v1')"
check '只有文件' 1.4.2 "$(bump 1.4.2 'docs: readme')"
check '沒有提交' 1.4.2 "$(bump 1.4.2 '')"

check '接受範圍' 0 "$(status valid 'fix(login): empty id')"
for title in 'update' 'feat:no space' 'Feat: upper case' 'fix: a' 'wip: something'; do
  check "拒絕 $title" 1 "$(status valid "$title")"
done`, debug: '版本結果不符預期時，先印出範圍內的所有標題：git log --format=%s 上一版..HEAD，確認起點 tag 正確。\n\n若 PR 使用 squash 合併，實際進入 main 的是 PR 標題，應檢查標題，而不是分支內的每筆提交。', quiz: ['使用 squash 合併的團隊，最需要檢查哪裡的格式？', ['每個人的本機提交', 'PR 標題', '分支名稱', '檔案名稱'], 1, 'squash 會以 PR 標題作為 main 的提交標題，它才是產生版本與更新紀錄的依據。'] }
  },
  'protected-branches': {
    why: '規則寫在文件中仍可能被忘記，分支保護則由伺服器強制執行。GitHub 的 Ruleset 可以要求：必須透過 PR 合併、至少一人核准、指定的檢查通過、新提交後重新核准，並禁止強制推送與刪除。這些檢查在伺服器執行，因此無法像本機 hook 一樣略過。\n\nCODEOWNERS 依檔案路徑指定負責人，GitHub 會自動邀請審查；搭配「需要 Code Owner 審查」的規則才會成為強制條件。規則由上而下比對，最後符合的一條生效，所以一般規則放前面、特殊路徑放後面。檔案本身也要指定負責人，避免有人先修改規則再繞過審查。設定時給予的例外權限越少越好。',
    code: c`cd "$(mktemp -d)"
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
git init -q --bare server.git
git clone -q server.git work 2>/dev/null && cd work
commit app.txt 1 "base" && git push -q -u origin main

# 用伺服器端 hook 模擬分支保護：main 只接受來自 PR 的更新
cat > ../server.git/hooks/pre-receive <<'EOF'
#!/bin/sh
while read -r old new ref; do
  [ "$ref" = refs/heads/main ] || continue
  if [ "$MERGE_QUEUE" != 1 ]; then echo "main 受保護：請建立 PR"; exit 1; fi
done
EOF
chmod +x ../server.git/hooks/pre-receive

commit app.txt 2 "feat: direct"
echo '--- 直接推送 main'
git push origin main 2>&1 | grep -o 'main 受保護.*' | sed 's/ *$//'
echo '--- --no-verify 也無法略過伺服器規則'
git push --no-verify origin main > /dev/null 2>&1 || echo '仍被拒絕'
echo '--- 推送分支不受影響'
git push -q origin main:feature/direct && echo '成功，接著建立 PR'

mkdir -p .github && cat > .github/CODEOWNERS <<'EOF'
# 最後符合的規則生效
*                     @school/dev
/docs/                @school/docs
/supabase/migrations/ @school/dba
/.github/             @school/admin
EOF

# 簡化的比對，說明「最後符合者優先」
owner() {
  awk -v file="/$1" '!/^#/ && NF { p = $1; if (p == "*" || index(file, p) == 1) o = $2 } END { print o }' .github/CODEOWNERS
}
echo '--- 負責人'
for f in app.txt docs/guide.md supabase/migrations/1.sql .github/CODEOWNERS; do echo "$f → $(owner "$f")"; done`,
    out: '--- 直接推送 main\nmain 受保護：請建立 PR\n--- --no-verify 也無法略過伺服器規則\n仍被拒絕\n--- 推送分支不受影響\n成功，接著建立 PR\n--- 負責人\napp.txt → @school/dev\ndocs/guide.md → @school/docs\nsupabase/migrations/1.sql → @school/dba\n.github/CODEOWNERS → @school/admin',
    walk: ['pre-receive 在伺服器執行，回傳非 0 就拒絕整次推送；GitHub.com 以 Ruleset 提供同樣的效果。', '被拒絕後，本機提交仍在，推送到分支再建立 PR 即可。', 'docs 同時符合 * 與 /docs/，由後面的規則決定。', '真實的 CODEOWNERS 支援類似 .gitignore 的樣式；GitHub 頁面會標示語法錯誤的行。'],
    traps: [['已建立 CODEOWNERS，但仍可在沒有負責人核准時合併', '它只會邀請審查。還要在 Ruleset 啟用 Require review from Code Owners。'], ['把必要檢查改名後，PR 永遠停在等待', '規則仍在等待舊名稱。同步更新 Ruleset 中的檢查名稱。']],
    task: ['撰寫 CODEOWNERS：預設由 @team/dev 負責，docs 目錄由 @team/docs 負責。', c`* @team/dev
/docs/ @team/docs`, ['* @team/dev', '/docs/ @team/docs'], '特殊路徑必須放在一般規則之後。'],
    quiz: ['CODEOWNERS 中有兩條規則都符合同一個檔案時，採用哪一條？', ['第一條', '最後一條', '兩條都採用', '路徑最短的一條'], 1, '後面的規則會覆蓋前面的，因此通用規則要寫在最上方。'],
    test: { cases: ['由允許的流程更新 main 時應成功。', '推送其他分支不受保護規則影響。', '直接推送、強制推送與刪除 main 都必須失敗。'], code: t`git init -q --bare -b main server.git
git init -q -b main work && cd work && git remote add origin ../server.git
commit a.txt 1 "base" && git push -q origin main
cat > ../server.git/hooks/pre-receive <<'EOF'
#!/bin/sh
while read -r old new ref; do
  if [ "$ref" = refs/heads/main ] && [ "$VIA_PR" != 1 ]; then exit 1; fi
done
EOF
chmod +x ../server.git/hooks/pre-receive
server_main() { git ls-remote origin main | cut -f1; }
before=$(server_main)

commit a.txt 2 "direct"
check '直接推送失敗' 1 "$(status git push origin main)"
check '略過本機檢查仍失敗' 1 "$(status git push --no-verify origin main)"
check '不能刪除 main' 1 "$(status git push origin --delete main)"
check '伺服器內容不變' "$before" "$(server_main)"
check '可以推送分支' 0 "$(status git push origin main:feature)"

VIA_PR=1 git push -q origin main
check '合併流程可更新' "$(git rev-parse main)" "$(server_main)"`, debug: 'PR 無法合併時，先看頁面下方列出的未完成條件：核准數、必要檢查、尚未解決的討論，或負責人審查。\n\n規則沒有生效時，確認 Ruleset 狀態為 Active 而不是 Evaluate，且目標分支名稱符合；也要檢查操作者是否在例外名單。', quiz: ['為什麼本機的 pre-push hook 不能取代分支保護？', ['hook 只支援 Windows', '使用者可以略過或沒有安裝，只有伺服器規則能強制執行', 'hook 會拖慢 GitHub', 'hook 無法執行測試'], 1, '本機檢查用來提早發現問題，真正的防線必須在伺服器。'] }
  },
  hooks: {
    why: 'hook 是 Git 在特定時機自動執行的腳本。pre-commit 適合快速檢查格式與語法，commit-msg 檢查訊息，pre-push 執行較久的測試；腳本回傳非 0 就會中止動作。\n\n.git/hooks 不會隨專案分享，因此團隊應把腳本放進專案目錄，再以 core.hooksPath 指定；也可以使用 pre-commit、Husky 等工具管理。hook 應該快速，並且只檢查暫存的內容，否則大家會習慣用 --no-verify 略過。因為本機檢查可以跳過，CI 必須執行相同的檢查。hook 會在自己的電腦執行程式，啟用陌生專案的 hook 之前要先閱讀內容。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
mkdir .githooks
cat > .githooks/pre-commit <<'EOF'
#!/bin/sh
# 只檢查暫存區的內容，而不是工作樹
files=$(git diff --cached --name-only --diff-filter=ACM)
for file in $files; do
  if git show ":$file" | grep -nE '^(<<<<<<<|>>>>>>>) ' > /dev/null; then
    echo "$file 含有衝突標記"; exit 1
  fi
done
git diff --cached --check
EOF
cat > .githooks/commit-msg <<'EOF'
#!/bin/sh
head -1 "$1" | grep -Eq '^(feat|fix|docs|chore)(\([a-z-]+\))?: .+' && exit 0
echo '訊息格式應為「類型: 說明」'; exit 1
EOF
chmod +x .githooks/*
git config core.hooksPath .githooks

git add .githooks
echo '--- 訊息格式錯誤'
git commit -m "add hooks" || echo "已中止，代碼 $?"
git commit -qm "chore: add hooks" && echo '提交成功'

echo '--- 衝突標記'
printf '<<<<<<< HEAD\n內容\n' > app.txt && git add app.txt
git commit -m "feat: app" || echo '已中止'

echo '--- 行尾空白'
printf '內容  \n' > app.txt && git add app.txt
git commit -m "feat: app" | head -1

printf '內容\n' > app.txt && git add app.txt
git commit -qm "feat: app"
echo '--- 歷史'
git log --format='%s'`,
    out: '--- 訊息格式錯誤\n訊息格式應為「類型: 說明」\n已中止，代碼 1\n提交成功\n--- 衝突標記\napp.txt 含有衝突標記\n已中止\n--- 行尾空白\napp.txt:1: trailing whitespace.\n+內容\n--- 歷史\nfeat: app\nchore: add hooks',
    walk: ['git show ":檔案" 讀取暫存版本，避免工作樹的後續修改影響判斷。', 'diff --cached --check 會找出行尾空白與殘留標記，並回傳非 0。', 'commit-msg 會收到訊息檔案的路徑，也就是 $1。', '每位成員 clone 後要執行一次 git config core.hooksPath .githooks，可寫進安裝腳本。'],
    traps: [['hook 沒有執行', '檢查檔名沒有副檔名、具有執行權限（git update-index --chmod=+x），以及 git config core.hooksPath 是否正確。'], ['每次提交都要等兩分鐘的完整測試', '大家會略過檢查。pre-commit 只做幾秒內的檢查，完整測試交給 pre-push 或 CI。']],
    task: ['設定專案使用 .githooks 目錄中的 hook，並把 .githooks/pre-commit 設為可執行。', c`git config core.hooksPath .githooks
chmod +x .githooks/pre-commit`, ['git config core.hooksPath .githooks', 'chmod +x .githooks/pre-commit'], '設定路徑後，Git 就不再讀取 .git/hooks。'],
    quiz: ['為什麼已有 pre-commit hook，CI 還要執行相同檢查？', ['CI 比較快', 'hook 可被略過，也可能有人沒有安裝', 'hook 無法檢查檔案', 'GitHub 不允許 hook'], 1, 'CI 在受控制的環境執行，搭配必要檢查才能真正阻擋不合格的變更。'],
    test: { cases: ['符合規則的內容應能提交。', '工作樹有問題但暫存內容正確時，應允許提交。', '暫存內容不符時必須中止，且不產生提交。'], code: t`git init -q -b main demo && cd demo
mkdir hooks
cat > hooks/pre-commit <<'EOF'
#!/bin/sh
for file in $(git diff --cached --name-only --diff-filter=ACM); do
  if git show ":$file" | grep -q 'DO NOT COMMIT'; then exit 1; fi
done
EOF
chmod +x hooks/pre-commit
git config core.hooksPath "$PWD/hooks"
count() { git rev-list --count --all; }

echo ok > a.txt && git add a.txt
check '正常內容' 0 "$(status git commit -m ok)"

echo two >> a.txt && git add a.txt
echo 'DO NOT COMMIT' >> a.txt
check '只檢查暫存內容' 0 "$(status git commit -m two)"
check '目前兩筆' 2 "$(count)"

git add a.txt
check '暫存內容不符' 1 "$(status git commit -m bad)"
check '沒有新增提交' 2 "$(count)"

git rm -q --cached a.txt
check '刪除檔案不應出錯' 0 "$(status git commit -m remove)"
check '略過選項確實存在' 0 "$(git add a.txt; status git commit --no-verify -m skip)"`, debug: '直接執行腳本測試：sh -x .githooks/pre-commit，可看到每一步與失敗位置。\n\n在終端機正常、圖形介面卻失敗時，多半是 PATH 不同，找不到 node 等指令；在腳本中使用專案內的執行檔路徑。', quiz: ['pre-commit 為什麼要讀取暫存區，而不是直接讀取檔案？', ['讀取較快', '提交的是暫存內容，工作樹可能有不同的後續修改', '檔案可能是二進位', 'Git 不允許讀取檔案'], 1, '檢查對象必須與實際提交的內容一致，否則會漏判或誤判。'] }
  },
  bisect: {
    why: '發現功能壞掉，卻不知道從哪個提交開始時，bisect 用二分搜尋快速找出來。你指定一個正常的版本與一個有問題的版本，Git 每次切換到中間位置，由你或腳本判斷好壞，範圍每次減半；一千個提交大約只需要十次。\n\n最有效率的方式是準備一個能重現問題的腳本，交給 git bisect run 自動執行：回傳 0 代表正常，1 到 127 代表有問題，125 代表這個版本無法測試、請略過。腳本應只檢查目標問題，不要因其他原因失敗；並放在專案之外，避免切換版本時消失。原子提交在這裡特別有價值：每個版本都能執行，找到的提交也夠小，很快就能看出原因。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
for n in $(seq 1 20); do
  echo "# $n" >> notes.txt
  rate=5; [ "$n" -ge 14 ] && rate=50
  echo "tax() { echo \$(( \$1 * $rate / 100 )); }" > tax.sh
  # 第 10 版語法錯誤，無法測試
  [ "$n" = 10 ] && echo 'if' > tax.sh
  git add . && git commit -qm "change $n"
done

cat > ../check.sh <<'EOF'
#!/bin/sh
sh -n ./tax.sh 2>/dev/null || exit 125   # 無法測試：略過
. ./tax.sh
[ "$(tax 100)" = 5 ]                     # 0 正常，1 有問題
EOF
chmod +x ../check.sh

first=$(git rev-list --max-parents=0 HEAD)
git bisect start HEAD "$first" > /dev/null
git bisect run ../check.sh > ../bisect.log 2>&1

echo '--- 結果'
echo "第一個有問題的提交：$(git log -1 --format=%s refs/bisect/bad)"
echo "測試了 $(grep -c '^running' ../bisect.log) 個版本，共有 $(git rev-list --count main) 個"
git show --format= --unified=0 refs/bisect/bad -- tax.sh | grep '^[-+][a-z]'

git bisect reset > /dev/null 2>&1
echo "回到：$(git branch --show-current)"`,
    out: '--- 結果\n第一個有問題的提交：change 14\n測試了 6 個版本，共有 20 個\n-tax() { echo $(( $1 * 5 / 100 )); }\n+tax() { echo $(( $1 * 50 / 100 )); }\n回到：main',
    walk: ['start 之後先寫有問題的版本，再寫正常的版本，順序不能顛倒。', '125 讓 bisect 略過無法編譯的版本，不會誤判。', 'refs/bisect/bad 在結束時指向第一個有問題的提交。', '完成後一定要執行 reset，回到原本的分支。'],
    traps: [['bisect 找到明顯無關的提交', '測試不穩定或因其他原因失敗。先在已知的好、壞版本各執行數次，確認結果固定。'], ['測試腳本放在專案內，切換到舊版後找不到', '把腳本放在專案外，或使用不受版本影響的指令。']],
    task: ['已知 v1.0.0 正常、目前版本有問題，用 npm test 自動找出第一個有問題的提交，最後回到原本分支。', c`git bisect start HEAD v1.0.0
git bisect run npm test
git bisect reset`, ['git bisect start HEAD v1.0.0', 'git bisect run npm test', 'git bisect reset'], '先寫壞的，再寫好的。'],
    quiz: ['bisect run 的腳本回傳 125 表示？', ['這個版本正常', '這個版本有問題', '這個版本無法判斷，請略過', '立即結束並重設'], 2, '例如無法編譯的版本不能算好或壞，應以 125 略過。'],
    test: { cases: ['應找出真正引入問題的提交。', '問題出現在最後一個提交時也要能找到。', '好與壞的版本指定相反時必須回報錯誤，不可給出錯誤結論。'], code: t`git init -q -b main demo && cd demo
for n in 1 2 3 4 5 6 7 8; do
  [ "$n" -lt 6 ] && echo ok > state || echo broken > state
  echo "$n" >> log.txt && git add . && git commit -qm "c$n"
  git tag "c$n"
done
find_bad() {
  git bisect start "$1" "$2" > /dev/null 2>&1 || { git bisect reset > /dev/null 2>&1; echo error; return; }
  git bisect run grep -qx ok state > /dev/null 2>&1 || true
  git log -1 --format=%s refs/bisect/bad
  git bisect reset > /dev/null 2>&1
}

check '找出引入問題的提交' 'c6' "$(find_bad c8 c1)"
check '相鄰的兩個版本' 'c6' "$(find_bad c6 c5)"
check '好壞相反時回報錯誤' 'error' "$(find_bad c1 c8)"
check '結束後回到分支' 'main' "$(git branch --show-current)"
check '沒有殘留狀態' '' "$(git for-each-ref refs/bisect)"`, debug: '用 git bisect log 查看每一步的判斷；發現標錯時，將紀錄存檔、刪除錯誤那行，再以 git bisect replay 檔案 重新進行。\n\n開始前先手動切換到好與壞的版本，各執行一次腳本，確認回傳代碼真的不同。', quiz: ['約有 1000 個提交要搜尋，bisect 大約需要測試幾次？', ['10 次', '100 次', '500 次', '1000 次'], 0, '每次排除一半，2 的 10 次方約為 1000。'] }
  },
  'blame-search': {
    why: '看不懂一段程式時，歷史常能說明它為什麼存在。git blame 顯示每一行最後由哪個提交修改，但「最後修改」可能只是重新排版或搬移；加上 -w 忽略空白、-C 追查搬移，結果才接近真正的來源。大量格式調整的提交，可寫入 .git-blame-ignore-revs 讓 blame 跳過。\n\n若想知道某段文字何時出現或消失，使用 git log -S，它會列出該文字「數量改變」的提交，也能找到已刪除的程式；-G 則搜尋差異中符合規則的行。git log -L 可追蹤單一函式的演變。找到提交後，再讀它的訊息與對應的 PR，目的在了解意圖，而不是追究責任。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
printf 'def fee(total):\n    if total > 1000:\n        return 0\n    return 60\n' > cart.py
git add . && git commit -qm "feat: free shipping over 1000 (#21)"
sed -i.bak 's/> 1000/>= 1000/' cart.py && rm cart.py.bak
git commit -qam "fix: include exactly 1000 (#35)"
sed -i.bak 's/^    /  /; s/^      /    /' cart.py && rm cart.py.bak
git commit -qam "style: use two spaces"
style=$(git rev-parse HEAD)

show() { git blame -s "$@" cart.py | while read -r id rest; do echo "$(git log -1 --format=%s "§{id#^}" | cut -d: -f1) | §{rest#*) }"; done; }
echo '--- 一般 blame：被排版提交覆蓋'
show
echo '--- 忽略空白'
show -w

echo "$style" > .git-blame-ignore-revs
git config blame.ignoreRevsFile .git-blame-ignore-revs
echo '--- 設定略過後，不用加選項也正確'
show | sed -n 2p
git config --unset blame.ignoreRevsFile

echo '--- 這個條件何時加入或消失'
git log -S'>= 1000' --format='%s' -- cart.py

echo '--- 追蹤一個函式的歷史'
git log -L ':fee:cart.py' --no-patch --format='%s'

echo '--- 尋找已刪除的內容'
git rm -q cart.py && git commit -qm "refactor: remove cart"
git log -S'def fee' --format='%s' --all -- cart.py`,
    out: '--- 一般 blame：被排版提交覆蓋\nfeat | def fee(total):\nstyle |   if total >= 1000:\nstyle |     return 0\nstyle |   return 60\n--- 忽略空白\nfeat | def fee(total):\nfix |   if total >= 1000:\nfeat |     return 0\nfeat |   return 60\n--- 設定略過後，不用加選項也正確\nfix |   if total >= 1000:\n--- 這個條件何時加入或消失\nfix: include exactly 1000 (#35)\n--- 追蹤一個函式的歷史\nstyle: use two spaces\nfix: include exactly 1000 (#35)\nfeat: free shipping over 1000 (#21)\n--- 尋找已刪除的內容\nrefactor: remove cart\nfeat: free shipping over 1000 (#21)',
    walk: ['-w 讓單純的縮排調整不影響結果。', '-S 比較的是文字出現次數，因此同時找到加入與刪除的提交。', '-L 後面可以是函式名稱或行號範圍，例如 -L 10,20:cart.py。', 'GitHub 的 blame 頁面也會自動讀取根目錄的 .git-blame-ignore-revs。'],
    traps: [['用 git log --grep 找不到被刪除的程式碼', '--grep 搜尋的是提交訊息。要搜尋內容變化，使用 -S 或 -G。'], ['看到 blame 顯示某人，就認定問題由他造成', '他可能只是搬移或排版。用 -w -C 往前追查，並閱讀當時的 PR 與需求。']],
    task: ['在所有分支中，找出 legacyFlag 這段文字加入或消失的提交，並以單行顯示。', c`git log -S "legacyFlag" --oneline --all`, ['git log', '-S "legacyFlag"', '--all'], '-S 搜尋的是檔案內容的變化。'],
    quiz: ['想知道某個設定值是在哪個提交被刪除，應使用？', ['git blame 檔案', 'git log -S "設定值"', 'git status', 'git log --grep "設定值"'], 1, '已刪除的行不會出現在 blame；-S 會列出文字數量改變的提交。'],
    test: { cases: ['應找到文字加入與刪除的兩個提交。', '只調整縮排時，忽略空白後應仍指向原作者的提交。', '從未出現的文字不應回傳任何結果。'], code: t`git init -q -b main demo && cd demo
printf 'if ready:\n    start()\n' > a.py
git add . && git commit -qm "add"
printf 'if ready:\n  start()\n' > a.py
git commit -qam "style"
printf 'print(1)\n' > a.py
git commit -qam "remove"
titles() { git log --reverse --format=%s "$@" | xargs; }

check '加入與刪除' 'add remove' "$(titles -S'start()')"
check '從未出現' '' "$(titles -S'missing_name')"
check '訊息搜尋不含內容' '' "$(titles --grep='start()')"
check '差異規則搜尋' 'add style remove' "$(titles -G'start')"

line_author() { git log -1 --format=%s "$(git blame -l -s "$@" -L 2,2 HEAD~1 -- a.py | cut -d' ' -f1 | tr -d '^')"; }
check '一般 blame 指向排版' 'style' "$(line_author)"
check '忽略空白後指向來源' 'add' "$(line_author -w)"`, debug: '-S 找不到時，確認文字大小寫與引號完全相同，並加上 --all 搜尋其他分支；曾在 merge 中變動的內容可再加上 -m。\n\nblame 停在排版提交時，對那個提交的前一版繼續查詢：git blame 雜湊^ -- 檔案。', quiz: ['-S 與 -G 的差別是？', ['-S 找數量改變的提交，-G 找差異行符合規則的提交', '-S 只搜尋訊息', '-G 只支援 GitHub', '兩者完全相同'], 0, '只是搬移或重新縮排時，文字數量不變，-S 不會列出，-G 則會。'] }
  },
  'submodules-subtree': {
    why: '多個專案要共用程式碼時，先考慮套件管理工具，它有清楚的版本與相依資訊。不適合發布成套件時，才考慮以下方式。submodule 只在主專案記錄「子專案的網址與某個提交」，版本精確，但每個人都必須額外初始化，更新時也要提交兩次。subtree 把子專案的檔案直接複製進來，clone 後即可使用，但歷史較大，回傳修改也較麻煩。monorepo 則把相關專案放在同一個 repository，適合需要一起修改的程式。\n\n使用 submodule 時要記住：主專案記錄的是提交，不是分支。因此修改子專案後，必須先推送子專案，再於主專案提交新的指標，否則其他人會取得不存在的提交。',
    code: c`cd "$(mktemp -d)"
# 本機示範需要允許 file 協定；使用 GitHub 網址時不需要
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=protocol.file.allow GIT_CONFIG_VALUE_0=always
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
git init -q ui && ( cd ui; commit button.js v1 "ui: v1" )
git init -q shop && cd shop
commit app.js 1 "app"

git submodule add -q "$PWD/../ui" libs/ui
git commit -qm "chore: add ui submodule"
echo '--- 主專案只記錄提交（模式 160000）'
git ls-tree HEAD libs/ | sed 's/[0-9a-f]\{40\}/<提交雜湊>/'

echo '--- 一般 clone：子專案是空的'
git clone -q . ../fresh && ls ../fresh/libs/ui | wc -l | tr -d ' '
git -C ../fresh submodule update -q --init --recursive
ls ../fresh/libs/ui

echo '--- 更新子專案需要兩步'
( cd ../ui; commit button.js v2 "ui: v2" )
git submodule update -q --remote libs/ui 2> /dev/null
git diff --submodule=log | tail -1
git commit -qam "chore: bump ui to v2"

echo '--- 其他人更新'
cd ../fresh && git pull -q
git submodule status | cut -c1
git submodule update -q --init --recursive
git submodule status | cut -c1 | sed 's/ /(已同步)/'

echo '--- subtree：檔案直接進入專案'
cd .. && git init -q app2 && cd app2 && commit app.js 1 "app"
git subtree add -q --prefix=libs/ui ../ui main --squash > /dev/null 2>&1
git clone -q . ../fresh2 && ls ../fresh2/libs/ui`,
    out: '--- 主專案只記錄提交（模式 160000）\n160000 commit <提交雜湊>	libs/ui\n--- 一般 clone：子專案是空的\n0\nbutton.js\n--- 更新子專案需要兩步\n  > ui: v2\n--- 其他人更新\n+\n(已同步)\n--- subtree：檔案直接進入專案\nbutton.js',
    walk: ['子專案的網址寫在 .gitmodules，會一起提交。', 'status 前面的 + 表示目前取出的提交與主專案記錄的不同。', 'git clone --recurse-submodules 可一次完成下載與初始化。', '在 CI 中，actions/checkout 要設定 submodules: true。'],
    traps: [['其他人更新後顯示 reference is not a tree', '子專案的提交沒有推送。使用 git push --recurse-submodules=check，讓 Git 在推送前檢查。'], ['在 submodule 內提交後，修改不見了', 'submodule 預設是 detached HEAD。先切換到分支再修改；已遺失的提交可在該子專案用 reflog 找回。']],
    task: ['剛 clone 的專案含有 submodule，請初始化並取得所有層級的內容，再查看狀態。', c`git submodule update --init --recursive
git submodule status`, ['git submodule update --init --recursive', 'git submodule status'], '兩個選項分別負責初始化與處理巢狀的子專案。'],
    quiz: ['主專案的提交中，submodule 記錄了什麼？', ['子專案的所有檔案', '子專案的一個提交雜湊', '子專案的分支名稱與最新內容', '子專案的壓縮檔'], 1, '因此子專案有新提交時，主專案不會自動改變，必須提交新的指標。'],
    test: { cases: ['初始化後，應取得主專案指定的版本，而不是最新版本。', '沒有初始化時，子專案目錄應是空的。', '子專案的提交沒有推送時，檢查模式必須阻止推送主專案。'], code: t`export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=protocol.file.allow GIT_CONFIG_VALUE_0=always
git init -q --bare -b main ui.git; git init -q --bare -b main app.git
git init -q -b main ui && ( cd ui; commit u.txt v1 "v1"; git push -q ../ui.git main )
git init -q -b main app && cd app && git remote add origin "$PWD/../app.git"
commit a.txt 1 "app"
git submodule add -q "$PWD/../ui.git" ui && git commit -qm "add ui" && git push -q -u origin main
( cd ../ui; commit u.txt v2 "v2"; git push -q ../ui.git main )

git clone -q ../app.git ../fresh
check '未初始化時為空' '' "$(ls ../fresh/ui)"
git -C ../fresh submodule update -q --init
check '取得指定版本' 'v1' "$(cat ../fresh/ui/u.txt)"

git submodule update -q --remote 2> /dev/null && git commit -qam "bump"
check '更新後為新版本' 'v1 v2' "$(xargs < ui/u.txt)"

( cd ui; git switch -qC main; commit u.txt local "local" )
git commit -qam "bump to local"
check '子專案未推送時阻止' 128 "$(status git push --recurse-submodules=check)"
( cd ui; git push -q origin HEAD:main )
check '推送子專案後成功' 0 "$(status git push --recurse-submodules=check)"`, debug: '先執行 git submodule status：開頭的減號表示尚未初始化，加號表示取出的版本不同，U 表示有衝突。\n\n子專案的網址變更後，執行 git submodule sync --recursive，再重新 update。', quiz: ['讓大家更新到子專案的新版本，正確順序是？', ['只在子專案提交', '先推送子專案，再於主專案提交新的指標並推送', '先推送主專案，之後再處理子專案', '刪除 .gitmodules'], 1, '主專案指向的提交必須已存在於遠端，其他人才能取得。'] }
  },
  'git-lfs': {
    why: 'Git 會保存每個版本的完整內容。文字檔可以有效壓縮，但影片、模型與設計檔每次修改都幾乎增加一整份，專案會越來越大，而且之後刪除也不會縮小歷史。Git LFS 改為在 Git 中只保存約一百多位元組的指標檔，真正內容另外存放，取出時才下載需要的版本。\n\n使用前要全員安裝 git lfs，並把追蹤規則寫入 .gitattributes 且提交。規則只影響之後加入的檔案；歷史中的大檔要以 git lfs migrate 改寫，屬於需要全隊配合的操作。GitHub 對單一檔案有大小上限，LFS 也有儲存與流量配額，使用前先查看目前方案。可重新產生的檔案不應放進 LFS，直接忽略；發布用的安裝檔則適合放在 Release。',
    code: c`cd "$(mktemp -d)"
git init -q --bare server.git
git clone -q server.git game 2>/dev/null && cd game
git lfs install --local > /dev/null

git lfs track '*.psd'
cat .gitattributes
git add .gitattributes && git commit -qm "chore: track psd with lfs"

head -c 200000 /dev/zero > hero.psd
git add hero.psd && git commit -qm "feat: add hero art"

echo '--- Git 中保存的是指標'
git show HEAD:hero.psd
echo '--- 工作樹是真正的檔案'
wc -c < hero.psd | tr -d ' '
git lfs ls-files --name-only

git push -q -u origin main 2> /dev/null
echo '--- 只下載指標，需要時再取得內容'
GIT_LFS_SKIP_SMUDGE=1 git clone -q "file://$PWD/../server.git" ../light
cd ../light && git lfs install --local --skip-smudge > /dev/null
wc -c < hero.psd | tr -d ' '
git lfs pull 2> /dev/null
wc -c < hero.psd | tr -d ' '

echo '--- 找出歷史中最大的檔案'
cd ../game
git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectsize) %(rest)' |
  awk '$1 == "blob"' | sort -k2 -n -r | head -2 | cut -d' ' -f3`,
    out: 'Tracking "*.psd"\n*.psd filter=lfs diff=lfs merge=lfs -text\n--- Git 中保存的是指標\nversion https://git-lfs.github.com/spec/v1\noid sha256:4cbbd9be0cba685835755f827758705db5a413c5494c34262cd25946a73e7582\nsize 200000\n--- 工作樹是真正的檔案\n200000\nhero.psd\n--- 只下載指標，需要時再取得內容\n131\n200000\n--- 找出歷史中最大的檔案\nhero.psd\n.gitattributes',
    walk: ['track 的樣式要加引號，避免終端機先展開成檔名。', '指標檔記錄內容的 SHA-256 與大小，Git 只需要比較這幾行。', '.gitattributes 要先提交，否則其他人加入同類檔案時不會使用 LFS。', '最後的指令也適合在一般專案找出造成歷史過大的檔案。'],
    traps: [['先提交大檔，再執行 git lfs track', '舊提交仍含有完整內容。尚未推送時可用 git lfs migrate import 改寫；已分享則要先與團隊協調。'], ['clone 後圖片打不開，內容是幾行文字', '目前只有指標。安裝 git lfs 並執行 git lfs pull；CI 則在 checkout 設定 lfs: true。']],
    task: ['讓所有 psd 檔由 LFS 管理，並把規則檔加入暫存區。', c`git lfs track "*.psd"
git add .gitattributes`, ['git lfs track "*.psd"', 'git add .gitattributes'], '規則會寫在 .gitattributes。'],
    quiz: ['使用 LFS 後，Git 的提交中保存了什麼？', ['檔案的完整內容', '記錄雜湊與大小的指標檔', '壓縮後的圖片', '下載網址與密碼'], 1, '真正內容存放在 LFS 伺服器，依指標中的雜湊取得。'],
    test: { cases: ['符合規則的檔案應以指標保存，還原後內容一致。', '不符合規則的檔案應維持一般方式。', '規則加入之前提交的檔案不會自動轉換，必須能被檢查出來。'], code: t`git init -q -b main demo && cd demo
git lfs install --local > /dev/null
is_pointer() { git show "HEAD:$1" | head -1 | grep -c '^version https://git-lfs' || true; }

head -c 5000 /dev/zero > old.bin
git add old.bin && git commit -qm "before lfs"

git lfs track '*.bin' > /dev/null
git add .gitattributes && git commit -qm "track bin"
check '舊檔案仍是完整內容' 0 "$(is_pointer old.bin)"

head -c 5000 /dev/zero | tr '\0' 'a' > new.bin
echo text > note.txt
git add new.bin note.txt && git commit -qm "after lfs"
check '新檔案為指標' 1 "$(is_pointer new.bin)"
check '文字檔不受影響' 0 "$(is_pointer note.txt)"
check '指標記錄大小' 'size 5000' "$(git show HEAD:new.bin | tail -1)"

want=$(sha256sum < new.bin)
rm new.bin && git restore new.bin
check '還原後內容一致' "$want" "$(sha256sum < new.bin)"
check '清單只有新檔案' 'new.bin' "$(git lfs ls-files --name-only)"`, debug: '用 git lfs ls-files 查看哪些檔案由 LFS 管理，再用 git check-attr filter 路徑 確認規則是否符合。\n\npush 出現大小限制錯誤時，問題通常在較早的提交；只刪除目前的檔案沒有用，必須改寫尚未推送的歷史。', quiz: ['node_modules 很大，應該使用 LFS 嗎？', ['應該，可以加快 clone', '不應該，它能重新安裝，應寫入 .gitignore', '只在 Windows 使用', '只追蹤其中的 js 檔'], 1, '可重新產生的內容不需要版本控制；LFS 用於無法重建的大型原始檔案。'] }
  },
  'worktrees-sparse': {
    why: 'monorepo 可能有數十個專案，但每個人只需要其中幾個。sparse checkout 讓工作樹只出現指定目錄，減少檔案數量，也讓 status 與編輯器變快；Git 的歷史與提交內容仍然完整，未顯示的檔案不會被視為刪除。\n\ncone 模式以目錄為單位指定，是目前的預設，效能最好；它會保留根目錄的檔案，以及指定目錄的上層檔案。它只減少工作樹，若也想減少下載量，要搭配 --filter=blob:none。使用時要注意：搜尋與重構只會看到已展開的目錄，因此修改共用程式碼時，必須另外確認其他使用者。也可以替不同 worktree 設定不同的展開範圍。',
    code: c`cd "$(mktemp -d)"
git init -q source && cd source
mkdir -p apps/web apps/admin packages/shared docs
echo '{}' > package.json
echo web > apps/web/index.js; echo admin > apps/admin/index.js
echo shared > packages/shared/util.js; echo doc > docs/guide.md
git add . && git commit -qm "monorepo"
git config uploadpack.allowFilter true
cd ..

git clone -q --filter=blob:none --sparse "file://$PWD/source" work && cd work
echo '--- 一開始只有根目錄檔案'
git ls-files -t | grep -c '^S'
find . -path ./.git -prune -o -type f -print

git sparse-checkout set apps/web packages/shared
echo '--- 展開需要的目錄'
git sparse-checkout list
find . -path ./.git -prune -o -type f -print | sort

echo '--- 未顯示的檔案不算刪除，提交內容仍完整'
git status --short | wc -l | tr -d ' '
echo web2 > apps/web/index.js
git -c user.name=ming -c user.email=m@example.com commit -qam "feat: web"
git ls-tree -r --name-only HEAD | wc -l | tr -d ' '

echo '--- 搜尋時要包含未展開的內容'
echo "工作樹：$(git grep -l admin | wc -l | tr -d ' ')，整個提交：$(git grep -l admin HEAD | wc -l | tr -d ' ')"

git sparse-checkout add docs && ls
git sparse-checkout disable && ls apps`,
    out: '--- 一開始只有根目錄檔案\n4\n./package.json\n--- 展開需要的目錄\napps/web\npackages/shared\n./apps/web/index.js\n./package.json\n./packages/shared/util.js\n--- 未顯示的檔案不算刪除，提交內容仍完整\n0\n5\n--- 搜尋時要包含未展開的內容\n工作樹：0，整個提交：1\napps\ndocs\npackage.json\npackages\nadmin\nweb',
    walk: ['ls-files -t 的 S 表示已追蹤，但沒有展開到工作樹。', 'set 會取代整份清單，add 則是增加目錄。', 'git grep 後面加上 HEAD，才會搜尋整個提交。', 'disable 會恢復全部檔案，此時會下載缺少的內容。'],
    traps: [['重新命名共用函式後，其他專案編譯失敗', '工作樹看不到其他使用者。用 git grep 名稱 HEAD 搜尋全部，並讓 CI 測試受影響的專案。'], ['使用 set 後，先前展開的目錄不見了', 'set 會取代清單。要保留原本內容，改用 add。']],
    task: ['讓工作樹只展開 apps/web 與 packages/shared，並列出目前的設定。', c`git sparse-checkout set apps/web packages/shared
git sparse-checkout list`, ['git sparse-checkout set apps/web packages/shared', 'git sparse-checkout list'], 'set 後面可以一次列出多個目錄。'],
    quiz: ['使用 sparse checkout 後提交，未展開的檔案會怎樣？', ['從專案中刪除', '仍完整保留在提交中', '移到另一個分支', '必須重新加入'], 1, '它只影響工作樹的顯示範圍，index 與提交仍包含所有檔案。'],
    test: { cases: ['只有指定目錄與根目錄檔案應出現在工作樹。', '修改並提交後，未展開的檔案必須仍在提交中。', '關閉後，所有檔案都應恢復且沒有任何修改。'], code: t`git init -q -b main demo && cd demo
mkdir -p a b/deep c
echo root > root.txt; echo a > a/f; echo b > b/deep/f; echo c > c/f
git add . && git commit -qm "all"
shown() { find . -path ./.git -prune -o -type f -print | sort | xargs; }

git sparse-checkout set a
check '只顯示指定目錄' './a/f ./root.txt' "$(shown)"
check '不視為刪除' '' "$(git status --porcelain)"

git sparse-checkout add b/deep
check '增加目錄' './a/f ./b/deep/f ./root.txt' "$(shown)"

echo a2 > a/f && git commit -qam "edit a"
check '提交仍包含全部檔案' 4 "$(git ls-tree -r --name-only HEAD | wc -l | tr -d ' ')"
check '工作樹搜尋看不到' 1 "$(status git grep -q '^c$' -- c)"
check '提交中找得到' 0 "$(status git grep -q '^c$' HEAD -- c)"

git sparse-checkout disable
check '全部恢復' './a/f ./b/deep/f ./c/f ./root.txt' "$(shown)"
check '沒有修改' '' "$(git status --porcelain)"`, debug: '檔案意外不見時，先執行 git sparse-checkout list；若啟用中，用 git ls-files -t 路徑 查看是否標示為 S。\n\n切換分支後出現不在清單的目錄，通常是其中有未提交的修改；處理完再執行 git sparse-checkout reapply。', quiz: ['只使用 sparse checkout，不加 --filter，能減少什麼？', ['下載的歷史大小', '工作樹中的檔案數量', '伺服器的容量', '提交的大小'], 1, '物件仍會全部下載；要減少下載量，必須同時使用部分複本。'] }
  },
  'team-project': {
    why: '這個專案模擬一次完整的團隊協作：從需求建立分支、提交並通過本機檢查、推送、由伺服器驗證、審查後合併，最後清理。重點是每一道關卡各自負責什麼：hook 提供快速回饋，CI 在乾淨環境驗證，審查確認需求與設計，分支保護則確保前面的步驟沒有被略過。\n\n實際執行時，把規則寫在 CONTRIBUTING.md，包含分支命名、提交格式、測試指令與合併方式，再以 PR 範本提醒。流程應該讓正確的做法最容易：若一個小修正要花半天才能合併，大家就會尋找繞過的方式。定期檢視等待最久的步驟，並改善它。',
    code: c`cd "$(mktemp -d)"
base=$PWD
git init -q --bare server.git
# 伺服器規則：main 只能快轉，且版本必須通過測試
cat > server.git/hooks/pre-receive <<'EOF'
#!/bin/sh
while read -r old new ref; do
  [ "$ref" = refs/heads/main ] || continue
  dir=$(mktemp -d)
  git archive "$new" | tar x -C "$dir"
  ( cd "$dir" && sh test.sh ) > /dev/null 2>&1 || { echo '拒絕：測試未通過'; exit 1; }
done
EOF
chmod +x server.git/hooks/pre-receive

git clone -q server.git ming 2>/dev/null && cd ming
echo 'fee() { echo 60; }' > fee.sh
echo '. ./fee.sh; [ "$(fee 500)" = 60 ]' > test.sh
git add . && git commit -qm "feat: base fee" && git push -q -u origin main

echo '--- 1. 開發：分支名稱對應 Issue 12'
git switch -qc feature/12-free-shipping
echo 'fee() { [ "$1" -gt 1000 ] && echo 0 || echo 60; }' > fee.sh
echo '. ./fee.sh; [ "$(fee 500)" = 60 ] && [ "$(fee 1000)" = 0 ]' > test.sh
git commit -qam "feat: free shipping from 1000 (#12)"
git push -q -u origin feature/12-free-shipping

echo '--- 2. 合併前驗證'
git push origin HEAD:main 2>&1 | grep -o '拒絕：測試未通過'

echo '--- 3. 修正後重新送出'
sed -i.bak 's/-gt/-ge/' fee.sh && rm fee.sh.bak
sh test.sh && git commit -qam "fix: include exactly 1000" && git push -q

echo '--- 4. 審查者取得並合併（squash）'
git clone -q "$base/server.git" "$base/hua" && cd "$base/hua"
git merge --squash origin/feature/12-free-shipping > /dev/null 2>&1
git commit -qm "feat: free shipping from 1000 (#12)"
git push -q origin main && git push -q origin --delete feature/12-free-shipping
git log --format='%s'

echo '--- 5. 清理'
cd "$base/ming" && git switch -q main && git pull -q --ff-only --prune
git branch -q -D feature/12-free-shipping
git branch -a`,
    out: '--- 1. 開發：分支名稱對應 Issue 12\n--- 2. 合併前驗證\n拒絕：測試未通過\n--- 3. 修正後重新送出\n--- 4. 審查者取得並合併（squash）\nfeat: free shipping from 1000 (#12)\nfeat: base fee\n--- 5. 清理\n* main\n  remotes/origin/main',
    walk: ['分支名稱包含 Issue 編號，日後容易找到需求。', '伺服器在乾淨的資料夾執行測試，與 CI 的原理相同。', '第一次失敗的原因是邊界值 1000，測試在合併前就找到它。', 'squash 後兩筆開發提交在 main 上成為一筆，並保留 Issue 編號。'],
    traps: [['CI 通過後 main 又更新，合併後仍然壞掉', '檢查的是舊的組合。要求分支先更新，或使用 merge queue 測試實際合併的結果。'], ['沒有刪除已合併的分支，列表累積數百個', '在 GitHub 啟用自動刪除分支，成員以 git fetch --prune 清理。']],
    task: ['以 GitHub CLI 等待目前 PR 的檢查完成，再以 squash 合併並刪除分支。', c`gh pr checks --watch
gh pr merge --squash --delete-branch`, ['gh pr checks --watch', 'gh pr merge --squash', '--delete-branch'], '先確認檢查結果，再進行合併。'],
    quiz: ['分支各自通過測試，合併到 main 後仍失敗，最能預防的做法是？', ['增加審查人數', '在合併前測試與最新 main 整合後的結果', '延長分支時間', '關閉 CI'], 1, '兩個分支可能各自正確卻互相衝突，merge queue 正是用來測試整合後的版本。'],
    test: { cases: ['通過測試的版本應能更新 main。', '只推送功能分支時，不應受 main 的規則限制。', '測試失敗或使用強制推送時，main 必須保持不變。'], code: t`git init -q --bare -b main server.git
git -C server.git config receive.denyNonFastForwards true
cat > server.git/hooks/pre-receive <<'EOF'
#!/bin/sh
while read -r old new ref; do
  [ "$ref" = refs/heads/main ] || continue
  git show "$new:state" | grep -qx ok || exit 1
done
EOF
chmod +x server.git/hooks/pre-receive
git init -q -b main work && cd work && git remote add origin ../server.git
server_main() { git ls-remote origin main | cut -f1; }

echo ok > state && git add . && git commit -qm "good" && git push -q origin main
good=$(server_main)
check '通過後更新' "$(git rev-parse HEAD)" "$good"

git switch -qc feature && echo broken > state && git commit -qam "broken"
check '功能分支可推送' 0 "$(status git push origin feature)"
check '未通過不能進入 main' 1 "$(status git push origin feature:main)"
check 'main 不變' "$good" "$(server_main)"

echo ok > state && commit fix.txt 1 "x" && git commit -qam "fixed"
check '修正後可進入 main' 0 "$(status git push origin feature:main)"
latest=$(server_main)
git switch -q main && git commit -q --amend -m "rewritten"
check '拒絕改寫 main' 1 "$(status git push --force origin main)"
check '歷史保留' "$latest" "$(server_main)"`, debug: '合併卡住時，依序確認：檢查是否完成、是否有必要的核准、討論是否都已解決、分支是否需要更新。\n\n本機通過而 CI 失敗時，在新的 clone 中執行相同指令，通常能重現遺漏檔案、版本不同或環境變數造成的問題。', quiz: ['在這個流程中，哪一項負責保證檢查無法被略過？', ['本機 hook', '提交訊息格式', '伺服器端的分支保護與必要檢查', 'PR 範本'], 2, '其他三項都依賴成員配合，只有伺服器規則能強制執行。'] }
  }
};
