import { code as c } from '../code.js';
import { shellTest as t } from './shell-test.js';

export default {
  'recovery-project': {
    why: '這個專案刻意製造常見事故，再逐一救回。真正發生時容易慌張，事先演練能讓你依固定順序處理：先停止操作，保存現況（git branch 或複製整個資料夾），接著判斷遺失的是哪一種內容，最後選擇工具，並在確認之後才整理。\n\n判斷方式如下。提交遺失，用 reflog；刪除分支，從 reflog 找到最後位置重建；曾經 add 但沒有提交的內容，用 git fsck --lost-found 尋找 blob；錯誤的內容已推送，使用 revert；從未加入 Git 的檔案，只能依靠編輯器或系統備份。請在練習用的專案進行，不要在正式專案實驗破壞性指令。',
    code: c`cd "$(mktemp -d)"
commit() { echo "$2" > "$1"; git add "$1"; git commit -qm "$3"; }
git init -q lab && cd lab
commit app.txt v1 "v1"; commit app.txt v2 "v2"; commit app.txt v3 "v3"

echo '--- 事故 1：reset --hard 移除了兩筆提交'
git reset -q --hard HEAD~2
git branch rescue 'HEAD@{1}'
git merge -q --ff-only rescue && git branch -q -d rescue
echo "已恢復到 $(cat app.txt)"

echo '--- 事故 2：刪除了尚未合併的分支'
git switch -qc feature && commit f.txt work "feat: work"
git switch -q main && git branch -q -D feature
sha=$(git reflog --format='%H %gs' | awk '/feat: work/ { print $1; exit }')
git branch feature "$sha" && git log -1 --format='%s' feature

echo '--- 事故 3：add 過但尚未提交的內容被覆蓋'
echo '重要草稿' > draft.txt && git add draft.txt
git reset -q --hard
ls draft.txt 2>/dev/null || echo '檔案不見了'
for blob in $(git fsck --lost-found --no-reflogs 2>/dev/null | awk '/dangling blob/ { print $3 }'); do
  git cat-file -p "$blob" | grep -q '重要' && git cat-file -p "$blob" > draft.txt
done
cat draft.txt && rm draft.txt

echo '--- 事故 4：rebase 之後發現內容不對'
git switch -q feature && commit f.txt work2 "feat: work 2"
git switch -q main && commit app.txt v4 "v4"
git switch -q feature && before=$(git rev-parse HEAD)
git rebase -q main
git reset -q --hard ORIG_HEAD
[ "$before" = "$(git rev-parse HEAD)" ] && echo '已回到 rebase 之前'

echo '--- 事故 5：有問題的提交已經分享'
git switch -q main && git revert --no-edit HEAD > /dev/null
cat app.txt && git log -2 --format='%s'`,
    out: '--- 事故 1：reset --hard 移除了兩筆提交\n已恢復到 v3\n--- 事故 2：刪除了尚未合併的分支\nfeat: work\n--- 事故 3：add 過但尚未提交的內容被覆蓋\n檔案不見了\n重要草稿\n--- 事故 4：rebase 之後發現內容不對\n已回到 rebase 之前\n--- 事故 5：有問題的提交已經分享\nv3\nRevert "v4"\nv4',
    walk: ['事故 1 先建立 rescue 分支，確認後才移動 main。', '事故 3 能成功，是因為 git add 已把內容寫入物件資料庫。', 'fsck 只提供內容，檔名並沒有保存，因此要依文字辨識。', '事故 5 使用 revert，因為其他人可能已取得該提交。'],
    traps: [['救援途中執行 git gc --prune=now', '沒有名稱的物件會立即刪除。完成救援之前，不要執行任何清理指令。'], ['只在腦中記得雜湊，沒有建立分支', '關閉終端機後就難以找回。找到後立即以 git branch rescue/日期 雜湊 保存。']],
    task: ['分支 feature/search 被誤刪；先查看 HEAD 的移動紀錄，再從 abc1234 重建它，並確認最後一筆提交。', c`git reflog
git branch feature/search abc1234
git log -1 --oneline feature/search`, ['git reflog', 'git branch feature/search abc1234', 'git log -1'], '先找到最後位置，再建立同名分支。'],
    quiz: ['檔案曾經 git add，但在提交前被 reset --hard 清除，應如何尋找？', ['git reflog', 'git fsck --lost-found', 'git fetch', '無法尋找'], 1, 'reflog 只記錄提交；暫存內容以沒有名稱的 blob 保留在物件資料庫。'],
    test: { cases: ['被移除的提交與刪除的分支都應完整恢復。', '曾經暫存的內容應能以 blob 找回。', '從未暫存的內容不可能由 Git 找回，流程必須明確回報。'], code: t`git init -q -b main demo && cd demo
commit a.txt 1 "one" && commit a.txt 2 "two"
top=$(git rev-parse HEAD)
git reset -q --hard HEAD~1
git reset -q --hard 'HEAD@{1}'
check '恢復提交' "$top" "$(git rev-parse HEAD)"

git switch -qc feature && commit f.txt 1 "work"
tip=$(git rev-parse HEAD)
git switch -q main && git branch -q -D feature
git branch feature "$(git reflog --format='%H %gs' | awk '/commit: work/ { print $1; exit }')"
check '恢復分支' "$tip" "$(git rev-parse feature)"

find_blob() {
  for id in $(git fsck --lost-found --no-reflogs 2>/dev/null | awk '/dangling blob/ { print $3 }'); do
    if git cat-file -p "$id" | grep -qx "$1"; then echo found; return; fi
  done
  echo missing
}
echo staged-draft > d.txt && git add d.txt && git reset -q --hard
check '曾暫存的內容' found "$(find_blob staged-draft)"
echo never-added >> a.txt && git reset -q --hard
check '從未暫存的內容' missing "$(find_blob never-added)"
check '專案完整' 0 "$(status git fsck --strict)"`, debug: '先畫出事故前後的狀態：git log --oneline --graph --all --reflog 會把 reflog 中的提交一併顯示。\n\n找不到 blob 時，內容可能已被提交過，因此不算 dangling；改用 git log --all -S"文字" 搜尋。', quiz: ['開始救援之前，哪個動作最重要？', ['清理舊物件以減少干擾', '停止其他操作並保存現況', '立刻強制推送', '更新 Git 版本'], 1, '保存現況能確保救援失敗時還有重新嘗試的機會。'] }
  },
  'solo-project': {
    why: '一個人的專案沒有審查者，更需要用流程保護自己。這個專案建立一套輕量的做法：main 永遠可用、每項工作使用短期分支、合併前執行同一個檢查指令、發布時建立 tag 與更新紀錄，並確認遠端有完整備份。\n\n不需要照搬大型團隊的規則。值得投資的是能自動化的部分：把檢查寫成 check.sh，由 hook 與 CI 共用；把發布步驟寫成腳本，避免遺漏。Issue 可以當作待辦清單，讓幾個月後的自己知道為什麼這樣做。最後要定期驗證備份：從 GitHub 重新 clone 並執行檢查，比單純相信「應該有推送」可靠。',
    code: c`cd "$(mktemp -d)"
base=$PWD
git init -q --bare backup.git
git clone -q backup.git notes 2>/dev/null && cd notes

# 所有檢查集中在一個腳本，hook 與 CI 都呼叫它
cat > check.sh <<'EOF'
#!/bin/sh
set -e
sh -n notes.sh
[ "$(sh notes.sh count 'a b c')" = 3 ]
EOF
cat > notes.sh <<'EOF'
case "$1" in
  count) set -- $2; echo $# ;;
  *) echo "用法：notes.sh count 文字"; exit 1 ;;
esac
EOF
mkdir .githooks && printf '#!/bin/sh\nexec sh ./check.sh\n' > .githooks/pre-commit
chmod +x .githooks/pre-commit && git config core.hooksPath .githooks

cat > release.sh <<'EOF'
#!/bin/sh
set -e
version=$1
echo "$version" | grep -Eq '^v[0-9]+\.[0-9]+\.[0-9]+$' || { echo '版本格式錯誤'; exit 1; }
[ "$(git branch --show-current)" = main ] || { echo '請先切換到 main'; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo '有未提交的修改'; exit 1; }
sh ./check.sh
git tag -a "$version" -m "Release $version"
git push -q origin main "$version"
echo "已發布 $version"
EOF
git add . && git commit -qm "feat: count words" && git push -q -u origin main

echo '--- 功能分支：檢查會阻止有問題的提交'
git switch -qc feat/upper
echo 'if' >> notes.sh
git commit -qam "feat: broken" 2> /dev/null || echo '檢查未通過，沒有提交'
git restore notes.sh
sed -i.bak "s/^  \*)/  upper) echo \"\$2\" | tr a-z A-Z ;;\n  *)/" notes.sh && rm notes.sh.bak
git commit -qam "feat: add upper (#2)" && sh notes.sh upper git

echo '--- 發布前的防護'
sh release.sh v1.0.0 || true
git switch -q main && git merge -q --ff-only feat/upper && git branch -q -d feat/upper
sh release.sh 1.0 || true
sh release.sh v1.0.0

echo '--- 驗證備份'
git clone -q "$base/backup.git" "$base/restore" && cd "$base/restore"
sh check.sh && echo "備份可用，版本 $(git describe)"`,
    out: '--- 功能分支：檢查會阻止有問題的提交\n檢查未通過，沒有提交\nGIT\n--- 發布前的防護\n請先切換到 main\n版本格式錯誤\n已發布 v1.0.0\n--- 驗證備份\n備份可用，版本 v1.0.0',
    walk: ['check.sh 是唯一的檢查入口，修改規則時只需要改一個地方。', '發布腳本在建立 tag 之前完成所有檢查，失敗時不會留下半成品。', 'push 同時指定 main 與 tag，避免忘記推送其中一項。', '最後從備份重新取得並執行，確認它真的可以使用。'],
    traps: [['一個人開發就直接在 main 上修改，功能做到一半無法修正問題', '使用短期分支，main 保持隨時可發布，緊急修正才能立即處理。'], ['只在本機建立 tag，換電腦後消失', '發布流程中一併推送，並以 git ls-remote --tags origin 確認。']],
    task: ['在 main 上為目前版本建立 v1.0.0 附註 tag（說明「Release v1.0.0」），並同時推送 main 與 tag。', c`git switch main
git tag -a v1.0.0 -m "Release v1.0.0"
git push origin main v1.0.0`, ['git tag -a v1.0.0', '-m "Release v1.0.0"', 'git push origin main v1.0.0'], 'push 後面可以同時列出分支與 tag。'],
    quiz: ['個人專案最能證明備份有效的方法是？', ['看到 git push 沒有錯誤', '從遠端重新 clone 並通過檢查', '確認檔案大小', '保留 stash'], 1, '實際還原並執行，才能同時確認內容完整且沒有漏掉檔案。'],
    test: { cases: ['條件都符合時，應建立 tag 並推送。', '重複發布相同版本時必須失敗，原 tag 不變。', '不在 main、有未提交修改或檢查失敗時，都不得留下 tag。'], code: t`git init -q --bare -b main server.git
git init -q -b main app && cd app && git remote add origin ../server.git
echo ok > state && git add . && git commit -qm "init"
release() {
  [ "$(git branch --show-current)" = main ] || return 2
  [ -z "$(git status --porcelain)" ] || return 3
  grep -qx ok state || return 4
  git tag -a "$1" -m "$1" || return 5
  git push -q origin main "$1"
}
tags() { git ls-remote --tags --refs origin | wc -l | tr -d ' '; }

result=$(status release v1.0.0)
check '正常發布' 0 "$result"
check 'tag 已推送' 1 "$(tags)"
first=$(git rev-parse v1.0.0)

commit note.txt 1 "docs"
check '重複版本' 5 "$(status release v1.0.0)"
check '原 tag 不變' "$first" "$(git rev-parse v1.0.0)"

echo x > dirty.txt
check '有未提交內容' 3 "$(status release v1.1.0)"
rm dirty.txt && git switch -qc feature
check '不在 main' 2 "$(status release v1.1.0)"
git switch -q main && echo broken > state && git commit -qam "broken"
check '檢查失敗' 4 "$(status release v1.1.0)"
check '沒有留下 tag' 'v1.0.0' "$(git tag)"`, debug: '發布腳本失敗時，先看它停在哪個條件，再執行 git tag 與 git ls-remote --tags origin，確認本機與遠端是否一致。\n\n若 tag 已建立但推送失敗，修正連線後只需重新推送，不必刪除重建。', quiz: ['為什麼發布腳本要先完成所有檢查，才建立 tag？', ['可以減少指令數量', '避免失敗後留下指向錯誤版本的 tag', 'tag 必須最後才有名稱', 'Git 規定如此'], 1, '先驗證再變更，失敗時就不需要額外清理。'] }
  },
  'collaboration-project': {
    why: '這個專案模擬三個人同時開發：小明與小華修改同一個檔案，小美負責審查與合併。練習的重點不是避免所有衝突，而是讓衝突變小、及早出現，並且以理解雙方需求的方式解決。\n\n關鍵做法有三項。第一，分工時先討論會共同修改的介面，必要時先合併一個只有介面的小變更。第二，後合併的人負責更新自己的分支並解決衝突，因為他最清楚自己的修改；解決後必須重新執行兩邊的測試。第三，合併順序由風險與依賴決定，小而獨立的先進。啟用 rerere 後，Git 會記住解決方式，重複 rebase 時自動套用。',
    code: c`cd "$(mktemp -d)"
base=$PWD
git init -q --bare server.git
git clone -q server.git mei 2>/dev/null && cd mei
printf 'fee=60\ntotal() { echo $(( $1 + fee )); }\n' > cart.sh
echo '. ./cart.sh; [ "$(total 100)" = 160 ]' > test_base.sh
git add . && git commit -qm "feat: cart" && git push -q -u origin main
for name in ming hua; do git clone -q "$base/server.git" "$base/$name"; done

echo '--- 小明：滿千免運'
cd "$base/ming" && git switch -qc feat/free-shipping
printf 'fee=60\ntotal() { [ "$1" -ge 1000 ] && fee=0; echo $(( $1 + fee )); }\n' > cart.sh
echo '. ./cart.sh; [ "$(total 1000)" = 1000 ]' > test_shipping.sh
git add . && git commit -qm "feat: free shipping (#1)" && git push -q -u origin HEAD

echo '--- 小華：折扣 50 元'
cd "$base/hua" && git config rerere.enabled true && git switch -qc feat/coupon
printf 'fee=60\ntotal() { echo $(( $1 + fee - §{2:-0} )); }\n' > cart.sh
echo '. ./cart.sh; [ "$(total 100 50)" = 110 ]' > test_coupon.sh
git add . && git commit -qm "feat: coupon (#2)" && git push -q -u origin HEAD

echo '--- 小美：先合併小明，再檢查小華'
cd "$base/mei" && git fetch -q
git merge -q --ff-only origin/feat/free-shipping && git push -q
git merge-tree --write-tree main origin/feat/coupon > /dev/null || echo '#2 有衝突，請作者更新'

echo '--- 小華：更新分支並同時保留兩個需求'
cd "$base/hua" && git fetch -q
git rebase origin/main > /dev/null 2>&1 || git diff --name-only --diff-filter=U
printf 'fee=60\ntotal() { [ "$1" -ge 1000 ] && fee=0; echo $(( $1 + fee - §{2:-0} )); }\n' > cart.sh
git add cart.sh && git -c core.editor=true rebase --continue > /dev/null 2>&1
for file in test_*.sh; do sh "$file" && echo "通過 $file"; done
git push -q --force-with-lease

echo '--- 小美：合併並確認'
cd "$base/mei" && git fetch -q && git merge -q --ff-only origin/feat/coupon && git push -q
git log --format='%s'`,
    out: '--- 小明：滿千免運\n--- 小華：折扣 50 元\n--- 小美：先合併小明，再檢查小華\n#2 有衝突，請作者更新\n--- 小華：更新分支並同時保留兩個需求\ncart.sh\n通過 test_base.sh\n通過 test_coupon.sh\n通過 test_shipping.sh\n--- 小美：合併並確認\nfeat: coupon (#2)\nfeat: free shipping (#1)\nfeat: cart',
    walk: ['每個功能都附上自己的測試，因此解決衝突後能確認兩邊需求都存在。', 'merge-tree 可在不改變工作樹的情況下，預先發現衝突。', '小華的分支只有自己使用，所以可以 rebase 後以 --force-with-lease 更新。', 'diff-filter=U 只列出尚未解決的檔案。'],
    traps: [['由審查者直接在網頁解決複雜衝突', '審查者未必了解雙方細節，也沒有執行測試。由後合併的作者在本機處理，再重新審查。'], ['衝突解決後只測試自己的功能', '可能刪除了對方的邏輯。必須執行全部測試，並用 git range-diff 檢查更新前後的差異。']],
    task: ['在自己的功能分支上，取得最新內容並 rebase 到 origin/main，再安全地更新遠端分支。', c`git fetch origin
git rebase origin/main
git push --force-with-lease`, ['git fetch origin', 'git rebase origin/main', 'git push --force-with-lease'], 'rebase 會改變雜湊，因此需要有保護的強制推送。'],
    quiz: ['兩個 PR 互相衝突，應由誰解決？', ['管理員統一處理', '後合併的作者，並重新執行全部測試', '先合併的作者', '關閉兩個 PR'], 1, '後合併的人最了解自己的修改，也能依最新的 main 調整。'],
    test: { cases: ['依序合併後，兩個功能都應存在。', '啟用 rerere 後，相同衝突再次出現時應自動套用先前的解法。', '只保留其中一方的錯誤解法，必須被測試找出。'], code: t`git init -q -b main demo && cd demo
git config rerere.enabled true && git config rerere.autoUpdate true
echo 'base' > f.txt && git add . && git commit -qm "base"
git switch -qc ming && echo 'ming' > f.txt && git commit -qam "ming"
git switch -q main && git switch -qc hua && echo 'hua' > f.txt && git commit -qam "hua"
git switch -q main && git merge -q --ff-only ming
both() { grep -q ming f.txt && grep -q hua f.txt; }

git switch -q hua
result=$(status git rebase main)
check '第一次需要處理' 1 "$result"
echo 'ming' > f.txt
check '只保留一方是錯誤的' 1 "$(status both)"
echo 'ming hua' > f.txt && git add f.txt
git -c core.editor=true rebase --continue > /dev/null 2>&1
check '兩個需求都在' 0 "$(status both)"

git reset -q --hard ORIG_HEAD
check '回到更新之前' 'hua' "$(cat f.txt)"
git rebase main > /dev/null 2>&1 || true
check '自動套用先前解法' 'ming hua' "$(cat f.txt)"
git -c core.editor=true rebase --continue > /dev/null 2>&1
check '更新後可快轉' 0 "$(status git merge-base --is-ancestor main hua)"`, debug: '解決後功能消失時，用 git log -p main..HEAD -- 檔案 檢查自己的提交是否反而刪除了對方的內容。\n\nrerere 若記住了錯誤的解法，用 git rerere forget 路徑 移除該筆，再重新處理。', quiz: ['git rerere 的用途是？', ['自動選擇較新的版本', '記住衝突的解決方式，遇到相同衝突時再次套用', '撤銷上一次合併', '刪除重複的提交'], 1, '長期分支反覆更新時會遇到相同衝突，套用後仍應檢查並執行測試。'] }
  },
  'release-capstone': {
    why: '總整專案把前面的能力組成一條可追溯的發布流程，並演練發布後的事故。目標是能回答四個問題：正式環境執行的是哪一個提交？產物能否重新產生並驗證？誰批准了這次發布？出問題時多久能恢復？\n\n流程分成兩段。發布時，只接受 main 上通過檢查的提交，建立簽章 tag，由 tag 產生檔案、雜湊與清單。事故時，先恢復服務，重新部署上一個已驗證的版本；接著在 main 以 revert 或修正處理原因，再發布新的修訂版，而不是移動舊 tag。最後撰寫檢討，記錄時間、影響、原因與預防措施。資料庫變更通常無法隨程式一起退回，因此必須設計成新舊版本都能使用。',
    code: c`cd "$(mktemp -d)"
base=$PWD
ssh-keygen -q -t ed25519 -N '' -C release -f ./release_key   # 示範用途
echo "release@example.com $(cat release_key.pub)" > allowed_signers
git init -q app && cd app
git config user.name release && git config user.email release@example.com
git config gpg.format ssh && git config user.signingkey "$base/release_key.pub"
git config gpg.ssh.allowedSignersFile "$base/allowed_signers"

cat > "$base/release.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
version=$1 out=$2
[ -z "$(git status --porcelain)" ]
sh ./test.sh
git tag -s "$version" -m "Release $version"
git archive --format=tar --prefix="app-$version/" "$version" > "$out/app-$version.tar"
( cd "$out" && sha256sum "app-$version.tar" > "app-$version.sha256" )
echo "$version $(git rev-parse "$version^{commit}")" >> "$out/manifest.txt"
EOF
cat > "$base/deploy.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
version=$1 out=$2
git verify-tag "$version" 2> /dev/null || { echo "拒絕：$version 簽章無效"; exit 1; }
( cd "$out" && sha256sum --check --quiet "app-$version.sha256" ) || { echo '拒絕：檔案不符'; exit 1; }
mkdir -p "$out/live-$version" && tar xf "$out/app-$version.tar" -C "$out/live-$version" --strip-components=1
ln -sfn "live-$version" "$out/current"     # 最後才切換
echo "$version 上線：$(sh "$out/current/app.sh")"
EOF
mkdir "$base/out"; release() { bash "$base/release.sh" "$1" "$base/out"; }; deploy() { bash "$base/deploy.sh" "$1" "$base/out"; }

echo 'echo 正常' > app.sh && echo 'sh app.sh > /dev/null' > test.sh
git add . && git commit -qm "feat: app"
release v1.0.0 && deploy v1.0.0

echo '--- 新版本有測試沒發現的錯誤'
echo 'echo 金額錯誤' > app.sh && git commit -qam "feat: new price"
release v1.1.0 && deploy v1.1.0

echo '--- 先恢復服務'
deploy v1.0.0
echo '--- 再修正原因，發布新版本'
git revert --no-edit HEAD > /dev/null
echo '[ "$(sh app.sh)" = 正常 ]' > test.sh && git commit -qam "test: cover output"
release v1.1.1 && deploy v1.1.1

echo '--- 未經流程的版本無法部署'
git tag v9.9.9 && deploy v9.9.9 || true
echo '--- 遭替換的檔案無法部署'
echo x >> "$base/out/app-v1.0.0.tar"
deploy v1.0.0 2> /dev/null | tail -1

echo '--- 可追溯'
cut -d' ' -f1 "$base/out/manifest.txt" | xargs
live=$(readlink "$base/out/current"); git log -1 --format='目前版本來自：%s' "§{live#live-}"`,
    out: 'v1.0.0 上線：正常\n--- 新版本有測試沒發現的錯誤\nv1.1.0 上線：金額錯誤\n--- 先恢復服務\nv1.0.0 上線：正常\n--- 再修正原因，發布新版本\nv1.1.1 上線：正常\n--- 未經流程的版本無法部署\n拒絕：v9.9.9 簽章無效\n--- 遭替換的檔案無法部署\n拒絕：檔案不符\n--- 可追溯\nv1.0.0 v1.1.0 v1.1.1\n目前版本來自：test: cover output',
    walk: ['發布與部署分成兩個腳本，因此退回舊版時不需要重新建置。', '部署前先驗證簽章與雜湊，任何一項失敗都不會影響目前服務。', '以符號連結最後切換，避免使用者看到只複製一半的內容。', '修正時同時補上測試，避免相同問題再次通過檢查。'],
    traps: [['事故時直接在正式環境修改檔案', '修正沒有進入版本控制，下次部署就會消失。先退回已驗證的版本，再依正常流程修正。'], ['退回程式後，舊版無法讀取新的資料欄位', '資料庫變更要分階段：先新增並相容兩版，確認穩定後才移除舊欄位。']],
    task: ['為已存在的簽章 tag v2.0.0 建立 GitHub Release：先驗證簽章，再要求 tag 必須存在，並自動產生說明。', c`git verify-tag v2.0.0
gh release create v2.0.0 --verify-tag --generate-notes`, ['git verify-tag v2.0.0', 'gh release create v2.0.0', '--verify-tag', '--generate-notes'], '本機驗證簽章，遠端則確認 tag 已經推送。'],
    quiz: ['新版本上線後出現嚴重錯誤，第一個動作應是？', ['找出是誰寫的', '恢復到上一個已驗證的版本', '移動 tag 到修正後的提交', '在正式環境直接編輯檔案'], 1, '先停止影響，再分析原因；保留原 tag 才能追查與重現。'],
    test: { cases: ['已簽署且雜湊相符的版本應能部署，並能退回前一版。', '退回之後，原有 tag 與檔案都不應改變。', '沒有簽章、檔案遭修改或版本不存在時，目前服務必須保持不變。'], code: t`ssh-keygen -q -t ed25519 -N '' -f key
echo "me@example.com $(cat key.pub)" > allowed
mkdir out && git init -q -b main app && cd app
git config user.name me && git config user.email me@example.com
git config gpg.format ssh && git config user.signingkey "$PWD/../key.pub"
git config gpg.ssh.allowedSignersFile "$PWD/../allowed"

release() {
  git tag -s "$1" -m "$1" && git archive "$1" > "../out/$1.tar" &&
    ( cd ../out && sha256sum "$1.tar" > "$1.sum" )
}
deploy() {
  git verify-tag "$1" || return 1
  ( cd ../out && sha256sum --check "$1.sum" ) || return 2
  tar xOf "../out/$1.tar" app.txt > ../out/live
}
for v in v1 v2; do echo $v > app.txt; git add . && git commit -qm $v; release $v; done

deploy v2 > /dev/null 2>&1
check '部署新版' v2 "$(cat ../out/live)"
saved=$(git rev-parse v2)
deploy v1 > /dev/null 2>&1
check '退回舊版' v1 "$(cat ../out/live)"
check 'tag 沒有移動' "$saved" "$(git rev-parse v2)"

git tag v3
check '沒有簽章' 1 "$(status deploy v3)"
echo x >> ../out/v2.tar
check '檔案遭修改' 2 "$(status deploy v2)"
check '版本不存在' 1 "$(status deploy v9)"
check '服務保持不變' v1 "$(cat ../out/live)"`, debug: '部署被拒絕時，分別執行 git verify-tag 與 sha256sum --check，判斷是來源問題還是檔案問題；不要為了趕時間略過驗證。\n\n無法確定正式環境的版本時，從 manifest 或應用程式的版本頁面取得提交雜湊，再用 git log 比對。', quiz: ['事故檢討最應該產出的內容是？', ['犯錯人員名單', '時間經過、根本原因，以及有負責人與期限的改善項目', '新的分支名稱', '所有提交的列印檔'], 1, '目的在改善流程與系統，讓同類問題更早被發現，或不再發生。'] }
  }
};
