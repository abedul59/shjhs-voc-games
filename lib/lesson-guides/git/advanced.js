import { code as c } from '../code.js';
import { shellTest as t } from './shell-test.js';

export default {
  objects: {
    why: 'Git 底層是一個「以內容計算名稱」的資料庫，只有四種物件。blob 保存檔案內容，不含檔名；tree 記錄目錄中的名稱、權限與對應物件；commit 指向一個 tree，並記錄父提交、作者與訊息；annotated tag 則指向其他物件並附上說明。分支只是 .git/refs 中的一個名稱，內容是某個 commit 的雜湊。\n\n這個設計解釋了許多行為：相同內容只存一份；任何內容改變都會產生新雜湊，並一路影響 tree 與 commit，因此可以檢查完整性；改寫歷史其實是建立新物件，舊物件仍在，所以可以救援。概念上每個 commit 都是完整快照；為了節省空間，Git 會在打包時才以差異方式壓縮。',
    code: c`cd "$(mktemp -d)"
git init -q demo && cd demo
export GIT_AUTHOR_NAME=ming GIT_AUTHOR_EMAIL=m@example.com GIT_AUTHOR_DATE='2026-01-01T00:00:00Z'
export GIT_COMMITTER_NAME=ming GIT_COMMITTER_EMAIL=m@example.com GIT_COMMITTER_DATE='2026-01-01T00:00:00Z'

echo '--- 雜湊只由內容決定'
echo 'hello' | git hash-object --stdin
mkdir docs && echo 'hello' > a.txt && cp a.txt docs/b.txt
git add . && git commit -qm "first"

echo '--- commit 物件'
git cat-file -p HEAD
echo '--- tree 物件'
git ls-tree -r -t HEAD | sed 's/\([0-9a-f]\{7\}\)[0-9a-f]\{33\}/\1/'
echo '--- 分支只是名稱'
[ "$(cat .git/refs/heads/main)" = "$(git rev-parse HEAD)" ] && echo 'refs/heads/main 的內容就是提交雜湊'

echo '--- 不使用 git commit，手動建立提交'
blob=$(echo 'hello git' | git hash-object -w --stdin)
tree=$(printf '100644 blob %s\ta.txt\n' "$blob" | git mktree)
commit=$(git commit-tree "$tree" -p HEAD -m "handmade")
git update-ref refs/heads/handmade "$commit"
git log --format='%s' handmade
git show handmade:a.txt

echo '--- 物件數量'
git count-objects | cut -d, -f1
git fsck --strict 2>&1 | grep -v dangling || echo '完整性檢查通過'`,
    out: '--- 雜湊只由內容決定\nce013625030ba8dba906f756967f9e9ca394464a\n--- commit 物件\ntree 84d85106d017ff1dfda7293f8060bd778f111c94\nauthor ming <m@example.com> 1767225600 +0000\ncommitter ming <m@example.com> 1767225600 +0000\n\nfirst\n--- tree 物件\n100644 blob ce01362	a.txt\n040000 tree dd5a362	docs\n100644 blob ce01362	docs/b.txt\n--- 分支只是名稱\nrefs/heads/main 的內容就是提交雜湊\n--- 不使用 git commit，手動建立提交\nhandmade\nfirst\nhello git\n--- 物件數量\n7 objects\n完整性檢查通過',
    walk: ['a.txt 與 docs/b.txt 指向同一個 blob，因為內容相同。', 'cat-file -t 查看型別，-p 以易讀格式顯示內容，-s 顯示大小。', '手動步驟就是 git commit 所做的事：寫入內容、建立目錄、建立提交、移動分支。', '雜湊以 SHA-1 為預設；git init --object-format=sha256 可使用 SHA-256，但各平台支援程度不同。'],
    traps: [['以為 commit 只保存差異，因此刪除舊提交會破壞新版本', '每個提交都指向完整的 tree。差異是比較兩個快照時才計算的。'], ['手動修改 .git/objects 內的檔案', '內容與名稱不再相符，Git 會回報損壞。物件不可修改；修復方式是從其他複本取得，或重新 clone。']],
    task: ['查看目前提交的型別與內容，再列出該版本的所有檔案。', c`git cat-file -t HEAD
git cat-file -p HEAD
git ls-tree -r --name-only HEAD`, ['git cat-file -t HEAD', 'git cat-file -p HEAD', 'git ls-tree -r'], '小寫 t 是型別，小寫 p 是內容。'],
    quiz: ['兩個檔名不同、內容相同的檔案，Git 會保存幾個 blob？', ['0 個', '1 個', '2 個', '依檔名長度決定'], 1, 'blob 的名稱由內容計算，檔名則記錄在 tree，因此內容只保存一份。'],
    test: { cases: ['相同內容應得到相同的 blob，並可完整讀回。', '空檔案也有固定的雜湊。', '讀取不存在的物件，或把不正確的型別寫入 tree，都必須失敗。'], code: t`git init -q -b main demo && cd demo
hash() { printf '%s' "$1" | git hash-object -w --stdin; }

check '相同內容' "$(hash abc)" "$(hash abc)"
check '不同內容' 1 "$(status test "$(hash abc)" = "$(hash abd)")"
check '讀回內容' 'abc' "$(git cat-file -p "$(hash abc)")"
check '空檔案的固定雜湊' 'e69de29bb2d1d6434b8b29ae775ad8c2e48c5391' "$(hash '')"

commit a.txt same "one"
cp a.txt b.txt && git add b.txt && git commit -qm "two"
check '共用同一個 blob' "$(git rev-parse HEAD:a.txt)" "$(git rev-parse HEAD:b.txt)"
check '未變更檔案沿用舊物件' "$(git rev-parse HEAD~1:a.txt)" "$(git rev-parse HEAD:a.txt)"
check '提交型別' 'commit' "$(git cat-file -t HEAD)"
check '目錄型別' 'tree' "$(git cat-file -t 'HEAD^{tree}')"

check '不存在的物件' 128 "$(status git cat-file -p 1234567890123456789012345678901234567890)"
bad() { printf '040000 tree %s\tdir\n' "$(git rev-parse HEAD:a.txt)" | git mktree; }
check '型別不符' 128 "$(status bad)"`, debug: '雜湊與預期不同時，先檢查結尾是否多了換行：echo 會加上換行，printf 則不會。Windows 的行尾轉換也會改變內容。\n\n懷疑專案損壞時執行 git fsck --full；單純的 dangling 訊息表示沒有名稱指向該物件，並不是錯誤。', quiz: ['修改一個檔案後提交，未修改的檔案會怎樣？', ['重新保存一份', '新的 tree 直接指向原本的 blob', '從提交中移除', '轉成差異檔'], 1, '內容相同就使用同一個物件，因此完整快照不會浪費空間。'] }
  },
  'reset-revert': {
    why: '三個指令都能「回到之前」，但對象不同。restore 處理檔案內容；reset 移動目前的分支，等於改寫歷史；revert 建立一個內容相反的新提交，歷史持續往前。判斷原則是：提交已經分享就用 revert，只在自己電腦才用 reset。\n\nreset 有三種程度：--soft 只移動分支，修改保留在暫存區；--mixed 是預設，也清空暫存區，修改留在工作樹；--hard 則連工作樹一起覆蓋，未提交的修改會遺失。若想在目標提交之後保留未提交修改，可用 --keep，遇到衝突時會拒絕執行。撤銷 merge commit 時要用 -m 1 指定保留哪一側；日後想再次合併同一分支，必須先撤銷那次 revert。',
    code: c`cd "$(mktemp -d)"
commit() { echo "$2" > "$1"; git add "$1"; git commit -qm "$3"; }
git init -q demo && cd demo
commit app.txt v1 "v1" && commit app.txt v2 "v2" && commit app.txt v3 "v3"

state() {
  echo "$1：分支=$(git show HEAD:app.txt) 暫存=$(git show :app.txt) 工作樹=$(cat app.txt)"
  git reset -q --hard ORIG_HEAD
}
echo '--- 三種 reset（都回到上一筆）'
git reset -q --soft  HEAD~1; state 'soft '
git reset -q --mixed HEAD~1; state 'mixed'
git reset -q --hard  HEAD~1; state 'hard '

echo '--- revert：新增反向提交'
git revert --no-edit HEAD > /dev/null
git log --format='%s'
cat app.txt

echo '--- 撤銷合併'
git switch -qc feature && commit f.txt 1 "feat: f"
git switch -q main && commit m.txt 1 "main work"
git merge -q --no-edit feature
git revert --no-edit HEAD > /dev/null 2>&1 || echo '合併提交必須指定主線'
git revert -m 1 --no-edit HEAD > /dev/null
ls | xargs
echo '--- 直接再次合併沒有效果'
git merge feature
git revert --no-edit HEAD > /dev/null && ls | xargs`,
    out: '--- 三種 reset（都回到上一筆）\nsoft ：分支=v2 暫存=v3 工作樹=v3\nmixed：分支=v2 暫存=v2 工作樹=v3\nhard ：分支=v2 暫存=v2 工作樹=v2\n--- revert：新增反向提交\nRevert "v3"\nv3\nv2\nv1\nv2\n--- 撤銷合併\n合併提交必須指定主線\napp.txt m.txt\n--- 直接再次合併沒有效果\nAlready up to date.\napp.txt f.txt m.txt',
    walk: ['每次 reset 前的位置會存入 ORIG_HEAD，因此可以立即復原。', 'soft 適合把最近幾筆合成一筆：git reset --soft HEAD~3 後重新提交。', '-m 1 表示保留第一個父提交，也就是執行合併時所在的分支。', 'Git 認為 feature 已經合併過，因此要撤銷 revert 才能恢復內容。'],
    traps: [['對已推送的 main 使用 reset 再強制推送', '同事的歷史會分岔，舊提交也可能再次被推回。改用 git revert。'], ['執行 reset --hard 前沒有查看狀態', '未提交的修改會直接消失。先執行 git status，必要時 stash，或改用 --keep。']],
    task: ['提交 abc1234 已推送到共用分支；以預設訊息撤銷它，並推送結果。', c`git revert --no-edit abc1234
git push`, ['git revert', 'abc1234', 'git push'], '共用歷史要新增反向提交，不要移動分支。'],
    quiz: ['已合併並推送到 main 的提交造成錯誤，應如何撤銷？', ['git reset --hard 後強制推送', 'git revert 並推送', 'git clean -fd', '刪除 main 重新建立'], 1, 'revert 保留完整歷史，其他人正常更新就能取得修正。'],
    test: { cases: ['revert 後內容應回到之前，且歷史增加一筆。', '三種 reset 對暫存區與工作樹的影響必須正確。', '撤銷會造成衝突時應停止，放棄後保持原狀；--keep 不得覆蓋未提交的修改。'], code: t`git init -q -b main demo && cd demo
for v in v1 v2 v3; do echo $v > a.txt; git add a.txt; git commit -qm $v; done
top=$(git rev-parse HEAD)
show() { echo "$(git show HEAD:a.txt) $(git show :a.txt) $(cat a.txt)"; git reset -q --hard "$top"; }

git reset -q --soft HEAD~1
result=$(show)
check 'soft' 'v2 v3 v3' "$result"
git reset -q --mixed HEAD~1
result=$(show)
check 'mixed' 'v2 v2 v3' "$result"
git reset -q --hard HEAD~1
result=$(show)
check 'hard' 'v2 v2 v2' "$result"

git revert --no-edit HEAD > /dev/null
check '內容回到 v2' 'v2' "$(cat a.txt)"
check '歷史增加' 4 "$(git rev-list --count HEAD)"
check '原提交仍在歷史' 0 "$(status git merge-base --is-ancestor "$top" HEAD)"

git reset -q --hard "$top"
before=$top
result=$(status git revert --no-edit HEAD~1)
check '撤銷舊提交會衝突' 1 "$result"
git revert --abort
check '放棄後不變' "$before" "$(git rev-parse HEAD)"

echo draft > a.txt
check 'keep 拒絕覆蓋' 128 "$(status git reset --keep HEAD~1)"
check '草稿保留' 'draft' "$(cat a.txt)"`, debug: '不確定 reset 影響了什麼時，分別查看 git log -1、git diff --staged 與 git diff，對應分支、暫存區與工作樹。\n\nrevert 之後內容仍不正確，可能是後續提交也修改了相同位置；先用 git log -p -- 檔案 查看完整經過。', quiz: ['想把最近三筆尚未推送的提交合成一筆，並保留全部修改，可使用？', ['git reset --hard HEAD~3', 'git reset --soft HEAD~3 後重新提交', 'git revert HEAD~3', 'git clean -fd'], 1, 'soft 只移動分支，所有修改仍在暫存區，可直接建立新的提交。'] }
  },
  'clean-safety': {
    why: 'git clean 會刪除未追蹤的檔案。這些檔案從未進入 Git，因此刪除後無法由 reflog 或其他 Git 指令找回，也不會進入資源回收筒。正確習慣是先以 -n 預覽，確認清單後，再以完全相同的選項改用 -f 執行。\n\n選項的範圍逐步擴大：-f 只刪檔案，-d 包含目錄，-x 也包含被忽略的檔案，-X 則只刪除被忽略的檔案。-x 特別危險，因為 .env 等本機設定通常就在忽略清單中；想清除建置產物時，指定目錄或使用 -X 並排除設定檔。路徑請寫在 -- 之後，並加上引號，避免由終端機先展開。破壞性操作前，最簡單的備份是 git stash -u。',
    code: c`cd "$(mktemp -d)"
git init -q demo && cd demo
printf 'dist/\n.env\n*.log\n' > .gitignore
echo app > app.js && git add . && git commit -qm "init"
mkdir -p dist tmp && echo built > dist/app.js && echo x > tmp/a.txt
echo note > note.txt && echo KEY=1 > .env && echo log > run.log

echo '--- -n：只處理檔案'
git clean -n
echo '--- -nd：包含目錄'
git clean -nd
echo '--- -ndx：連 .env 都會刪除，危險'
git clean -ndx
echo '--- -ndX：只刪除被忽略的項目，並保留 .env'
git clean -ndX -e '!.env'

echo '--- 確認清單後，才以相同選項執行'
git clean -qfdX -e '!.env'
ls -A | grep -v '^.git$' | xargs

echo '--- 需要保險時，先收進 stash'
git stash push -q -u -m "清理前備份"
git status --short | wc -l | tr -d ' '
git stash pop -q > /dev/null && cat note.txt

echo '--- 沒有 -f 時，Git 會拒絕'
git clean > /dev/null 2>&1 || echo '拒絕執行'`,
    out: '--- -n：只處理檔案\nWould remove note.txt\n--- -nd：包含目錄\nWould remove note.txt\nWould remove tmp/\n--- -ndx：連 .env 都會刪除，危險\nWould remove .env\nWould remove dist/\nWould remove note.txt\nWould remove run.log\nWould remove tmp/\n--- -ndX：只刪除被忽略的項目，並保留 .env\nWould remove dist/\nWould remove run.log\n--- 確認清單後，才以相同選項執行\n.env .gitignore app.js note.txt tmp\n--- 需要保險時，先收進 stash\n0\nnote\n--- 沒有 -f 時，Git 會拒絕\n拒絕執行',
    walk: ['從 -n 改為 -f 時，其他選項必須保持相同，預覽才有意義。', '-e \'!.env\' 在忽略規則中加入例外，使 .env 不會被 -X 選中。', '互動模式 git clean -i 可以逐項選擇。', '內含其他 .git 的目錄預設不會刪除，除非連續使用兩個 -f。'],
    traps: [['用 git clean -fdx 解決建置問題，結果 .env 消失', '沒有任何 Git 方法能找回。平時保留 .env.example，憑證存放在密碼管理工具；清理時改用 -X 並排除設定檔。'], ['在錯誤的目錄執行', 'clean 從目前目錄開始處理。先用 git rev-parse --show-toplevel 與 pwd 確認位置。']],
    task: ['預覽將被刪除的未追蹤檔案與目錄，但不要真的刪除。', c`git clean -nd`, ['git clean -nd'], 'n 是預覽，d 包含目錄。'],
    quiz: ['哪一個指令可能刪除被忽略的 .env？', ['git clean -n', 'git clean -fd', 'git clean -fdx', 'git restore .'], 2, 'x 會連同被忽略的檔案一起刪除，本機設定往往就在其中。'],
    test: { cases: ['預覽不得刪除任何檔案，實際執行應與預覽一致。', '清除產物時，本機設定必須保留。', '沒有指定 -f 時必須拒絕，已追蹤的檔案永遠不受影響。'], code: t`git init -q -b main demo && cd demo
printf 'dist/\n.env\n' > .gitignore
echo code > a.js && git add . && git commit -qm "init"
mkdir dist tmp && touch dist/x tmp/y note.txt && echo KEY=1 > .env
files() { find . -path ./.git -prune -o -type f -print | sort | xargs; }
all=$(files)

preview=$(git clean -nd | sed 's/^Would remove //' | xargs)
check '預覽不刪除' "$all" "$(files)"
check '拒絕沒有 -f 的執行' 128 "$(status git clean)"

removed=$(git clean -fd | sed 's/^Removing //' | xargs)
check '執行與預覽一致' "$preview" "$removed"
check '保留忽略的檔案' './.env ./.gitignore ./a.js ./dist/x' "$(files)"

git clean -qfdX -e '!.env'
check '清除產物但保留設定' './.env ./.gitignore ./a.js' "$(files)"

git clean -qfdx
check 'x 會刪除設定' 1 "$(status test -f .env)"
check '已追蹤檔案不受影響' 'code' "$(cat a.js)"`, debug: '預覽沒有列出預期的檔案時，用 git status --ignored 查看它是未追蹤、被忽略，還是已追蹤。\n\n已經誤刪時，立即停止寫入磁碟，先查看編輯器的本機歷史、雲端同步或系統備份；Git 沒有保存過這些內容。', quiz: ['從預覽改為執行時，最安全的做法是？', ['另外加上 -x 以求徹底', '只把 -n 換成 -f，其餘選項完全相同', '改用 rm -rf', '移到上層目錄執行'], 1, '選項不同，影響範圍就不同，預覽結果便失去參考價值。'] }
  },
  signing: {
    why: 'commit 的姓名與 Email 可以任意填寫，因此不能證明身分。簽章使用私鑰對提交或 tag 產生簽名，其他人以公鑰驗證，確認內容沒有被改動，並且來自持有金鑰的人。Git 支援 GPG、SSH 與 S/MIME；已使用 SSH 金鑰的人，選擇 SSH 簽章最簡單，需要 Git 2.34 以上。\n\n在 GitHub 上，要把公鑰另外登記為 Signing Key，提交才會顯示 Verified。本機驗證則需要 allowed signers 檔案，列出哪個 Email 對應哪把公鑰。簽章只證明來源，不代表程式碼安全或經過審查。發布流程最值得簽署的是 tag；改寫歷史（rebase、amend）會產生新提交，因此必須重新簽署。',
    code: c`cd "$(mktemp -d)"
ssh-keygen -q -t ed25519 -N '' -C ming -f ./sign_key   # 示範用途，沒有密語
ssh-keygen -q -t ed25519 -N '' -C other -f ./other_key
git init -q demo && cd demo
git config user.name ming && git config user.email ming@example.com

git config gpg.format ssh
git config user.signingkey "$PWD/../sign_key.pub"
echo "ming@example.com $(cat ../sign_key.pub)" > ../allowed_signers
git config gpg.ssh.allowedSignersFile "$PWD/../allowed_signers"

echo 1 > a.txt && git add . && git commit -q -S -m "signed"
echo 2 > a.txt && git commit -qam "unsigned"
git -c user.signingkey="$PWD/../other_key.pub" commit -q --allow-empty -S -m "unknown key"

echo '--- G 有效、N 沒有簽章、U 金鑰不在名單'
git log --format='%G? %s'
echo '--- 驗證單一提交'
git verify-commit HEAD~2 2>&1 | cut -d' ' -f1-5
git verify-commit HEAD~1 2>/dev/null || echo 'HEAD~1 驗證失敗'

git tag -s v1.0.0 -m "v1.0.0" HEAD~2
git verify-tag v1.0.0 > /dev/null 2>&1 && echo 'tag 驗證通過'

echo '--- 修改內容後，原簽章失效'
git cat-file commit HEAD~2 | sed 's/^signed$/forged/' > ../forged
forged=$(git hash-object -t commit -w ../forged)
git verify-commit "$forged" > /dev/null 2>&1 || echo '偵測到竄改'

# 長期使用：git config --global commit.gpgsign true 與 tag.gpgsign true`,
    out: '--- G 有效、N 沒有簽章、U 金鑰不在名單\nU unknown key\nN unsigned\nG signed\n--- 驗證單一提交\nGood "git" signature for ming@example.com\nHEAD~1 驗證失敗\ntag 驗證通過\n--- 修改內容後，原簽章失效\n偵測到竄改',
    walk: ['signingkey 指定公鑰路徑，Git 會找到對應的私鑰或透過 ssh-agent 簽署。', '%G? 以單一字母顯示驗證結果，適合在 CI 使用。', 'allowed_signers 應由團隊維護，並經過審查才能修改。', '竄改提交會得到新的雜湊，而且原簽章不再相符。'],
    traps: [['提交已簽署，GitHub 仍顯示 Unverified', '公鑰只登記為 Authentication Key，或提交的 Email 沒有驗證。將公鑰另外新增為 Signing Key，並檢查 user.email。'], ['認為有 Verified 標示就不必審查', '它只證明由誰的金鑰簽署。帳號或金鑰遭盜用時仍會顯示有效，審查與 CI 不可省略。']],
    task: ['以簽章建立 v1.0.0 tag（說明為「v1.0.0」），並驗證它。', c`git tag -s v1.0.0 -m "v1.0.0"
git verify-tag v1.0.0`, ['git tag -s v1.0.0', 'git verify-tag v1.0.0'], '小寫 s 表示使用設定的金鑰簽署。'],
    quiz: ['提交的作者欄位顯示主管的姓名，代表什麼？', ['一定是主管提交的', '不能證明，因為姓名可以任意設定', '已經過 GitHub 驗證', '該提交受到保護'], 1, '只有簽章驗證通過，才能確認由持有特定金鑰的人簽署。'],
    test: { cases: ['名單內的金鑰簽署後，驗證應通過。', '沒有簽章與金鑰不在名單，兩種情況都不可視為有效。', '內容遭修改，或 Email 與金鑰不符時，驗證必須失敗。'], code: t`ssh-keygen -q -t ed25519 -N '' -f good; ssh-keygen -q -t ed25519 -N '' -f bad
echo "me@example.com $(cat good.pub)" > allowed
git init -q -b main demo && cd demo
git config gpg.format ssh
git config gpg.ssh.allowedSignersFile "$PWD/../allowed"
sign() { git -c user.name=me -c "user.email=$2" -c "user.signingkey=$PWD/../$1.pub" commit -q --allow-empty -S -m x; }

sign good me@example.com
check '有效簽章' 0 "$(status git verify-commit HEAD)"
check '狀態為 G' 'G' "$(git log -1 --format=%G?)"

raw=$(git cat-file commit HEAD | sed 's/^x$/changed/')
forged=$(echo "$raw" | git hash-object -t commit -w --stdin)
check '內容遭修改' 1 "$(status git verify-commit "$forged")"

git commit -q --allow-empty --no-gpg-sign -m plain
check '沒有簽章' 1 "$(status git verify-commit HEAD)"
sign bad me@example.com
check '金鑰不在名單' 1 "$(status git verify-commit HEAD)"
check '不可判定為有效' 1 "$(status test "$(git log -1 --format=%G?)" = G)"`, debug: '簽署失敗時，先直接測試金鑰：ssh-keygen -Y sign -f 私鑰 -n git 檔案。有密語的金鑰要先以 ssh-add 加入 agent。\n\n驗證顯示 allowedSignersFile needs to be configured 時，代表本機沒有設定名單；這不表示簽章無效。', quiz: ['rebase 後，原本已簽署的提交會怎樣？', ['簽章自動保留且有效', '成為新的提交，必須重新簽署', 'GitHub 會代為簽署', '只有訊息改變'], 1, '簽章涵蓋父提交等全部內容；重播後物件不同，舊簽章無法沿用。'] }
  },
  'secrets-history': {
    why: '憑證一旦推送，就應視為已經外洩：自動程式會持續掃描公開專案，別人的 clone、fork 與 CI 紀錄也可能留有副本。因此處理順序是：先撤銷並更換憑證，再檢查是否遭到使用，最後才清理歷史。只刪除檔案或改寫歷史，都不能讓已外洩的憑證恢復安全。\n\n清理歷史使用 git filter-repo，它會改寫所有相關提交，雜湊全部改變，必須通知所有成員重新 clone，並請平台清除快取。更好的做法是預防：把設定檔加入忽略、在 pre-commit 與 CI 執行 gitleaks、啟用 GitHub 的 push protection，並把憑證放在部署平台的秘密管理功能。掃描工具只能辨識已知格式，不能保證找到全部。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
echo 'print("app")' > app.py && git add . && git commit -qm "feat: app"
# 示範用的假值，不是有效的憑證
fake='demo-''secret-123456'
echo "PAYMENT_KEY=$fake" > .env && git add . && git commit -qm "chore: config"
echo 'print("v2")' > app.py && git commit -qam "feat: v2"
git rm -q .env && git commit -qm "chore: remove env"

echo '--- 檔案已刪除，歷史中仍找得到'
ls -A | grep -c '^.env$' || true
git log --all --format='%s' -S"$fake"
git show HEAD~1:.env | cut -c1-18

echo '--- 第一步永遠是撤銷並更換憑證，接著才清理'
git clone -q --no-local . ../clean && cd ../clean
git filter-repo --invert-paths --path .env > /dev/null 2>&1   # 需另外安裝：pip install git-filter-repo

echo '--- 清理後'
git log --format='%s'
git log --all --format='%s' -S"$fake" | wc -l | tr -d ' '
echo "舊雜湊是否存在：$(git cat-file -e "$(git -C ../shop rev-parse HEAD)" 2>/dev/null && echo 是 || echo 否)"

echo '--- 預防：提交前檢查暫存內容'
echo '.env' > .gitignore
echo "KEY = '$fake'" > config.py && git add .
git diff --cached -U0 | grep -Eq "^\+.*(KEY|SECRET|TOKEN) *= *'?[A-Za-z0-9-]{12,}" && echo '疑似秘密，停止提交'

# 實務工具
# gitleaks git .                    掃描整段歷史
# gitleaks git --pre-commit --staged  只掃描暫存內容`,
    out: '--- 檔案已刪除，歷史中仍找得到\n0\nchore: remove env\nchore: config\nPAYMENT_KEY=demo-s\n--- 第一步永遠是撤銷並更換憑證，接著才清理\n--- 清理後\nfeat: v2\nfeat: app\n0\n舊雜湊是否存在：否\n--- 預防：提交前檢查暫存內容\n疑似秘密，停止提交',
    walk: ['刪除檔案只影響最新版本，-S 可以找到加入與移除的提交。', '在新的 clone 執行 filter-repo，保留原始專案以便核對。', '只含 .env 的提交會被移除，後續提交的雜湊也全部改變。', '簡單的樣式比對容易漏判，正式專案應使用維護中的掃描工具。'],
    traps: [['立即改寫歷史，卻沒有更換憑證', '取得副本的人仍可使用。撤銷必須是第一步，再查看使用紀錄。'], ['清理後，同事把舊歷史重新推回', '他們的本機仍有舊提交。通知所有人重新 clone，並暫時限制推送，直到確認完成。']],
    task: ['在所有分支的歷史中，找出曾經變動 .env 檔案的提交，以單行顯示。', c`git log --all --oneline -- .env`, ['git log', '--all', '-- .env'], '路徑寫在 -- 之後，即使檔案現在已不存在也能查詢。'],
    quiz: ['發現 API 金鑰已推送到公開專案，第一步是？', ['刪除檔案後提交', '用 filter-repo 改寫歷史', '撤銷並更換金鑰', '把專案改為私人'], 2, '其他做法都無法讓已被複製的金鑰失效，只有撤銷能停止濫用。'],
    test: { cases: ['清理後，所有分支與 tag 都不應再找到該檔案。', '其他檔案的最終內容必須保持不變。', '只刪除檔案的歷史必須仍被判定為外洩。'], code: t`git init -q -b main src && cd src
commit app.txt 1 "app"
echo 'KEY=demo' > .env && git add .env && git commit -qm "leak"
git tag v1.0.0
git branch old
commit app.txt 2 "more"
git rm -q .env && git commit -qm "remove env"
leaked() { git -C "$1" log --all --format=%h -- .env | wc -l | tr -d ' '; }

check '刪除後仍算外洩' 2 "$(leaked .)"
check '仍可讀取內容' 'KEY=demo' "$(git show v1.0.0:.env)"

git clone -q --no-local . ../clean
git -C ../clean branch -q old origin/old
( cd ../clean && git filter-repo --invert-paths --path .env > /dev/null 2>&1 )   # 需另外安裝 git-filter-repo
check '全部歷史已清除' 0 "$(leaked ../clean)"
check 'tag 中也不存在' 128 "$(status git -C ../clean show v1.0.0:.env)"
check '其他內容不變' "$(git rev-parse HEAD:app.txt)" "$(git -C ../clean rev-parse HEAD:app.txt)"
check '雜湊已改變' 1 "$(status test "$(git rev-parse HEAD)" = "$(git -C ../clean rev-parse HEAD)")"`, debug: '清理後仍掃描到秘密時，檢查是否有其他檔名、舊路徑、tag 或 stash 含有相同內容；可用 filter-repo --replace-text 依文字處理。\n\nGitHub 的 PR 頁面與快取可能仍保留舊提交，需要依官方文件申請清除。', quiz: ['改寫公開歷史之後，成員應如何更新？', ['執行一般的 git pull', '重新 clone，或在專人指引下重設到新歷史', '把自己的 main 強制推送', '不需要任何動作'], 1, '一般 pull 會把新舊歷史合併，使已清除的內容再次進入專案。'] }
  },
  'ci-automation': {
    why: 'GitHub Actions 會在 push、PR 或排程時，於乾淨的環境執行指定步驟。它的價值在於每次都用相同方式驗證，並可設為合併的必要條件。工作流程檔放在 .github/workflows，修改它等於修改會自動執行的程式碼，因此也要審查。\n\n安全設定有幾個重點。permissions 預設只給 contents: read，需要更多權限的工作另外宣告。第三方 action 以完整的提交雜湊固定，因為 tag 可以被移動。不要把 PR 標題等外部輸入直接放進 run，因為內容會被當成指令；應先放入環境變數。pull_request_target 會在具有秘密的環境執行，絕對不要在其中取出並執行外部 PR 的程式碼。最後，設定 timeout 與 concurrency，避免浪費資源。',
    code: c`cd "$(mktemp -d)"
mkdir -p .github/workflows
cat > .github/workflows/ci.yml <<'EOF'
name: ci
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

concurrency:
  group: ci-§{{ github.ref }}
  cancel-in-progress: true

jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      # 正式專案請改為完整的提交雜湊
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm test
      - name: 檢查 PR 標題
        if: github.event_name == 'pull_request'
        env:
          TITLE: §{{ github.event.pull_request.title }}
        run: |
          echo "$TITLE" | grep -Eq '^(feat|fix|docs|chore)(\(.+\))?: '
EOF

# 為什麼不能把外部輸入直接寫進 run：模擬兩種寫法
title='x"; echo 已執行惡意指令; echo "'
echo '--- 直接取代文字（危險）'
sh -c "echo \"$title\""
echo '--- 經由環境變數（安全）'
TITLE="$title" sh -c 'echo "$TITLE"'

echo '--- 簡易檢查'
f=.github/workflows/ci.yml
grep -A1 '^permissions:' $f | tail -1 | xargs
grep -q 'timeout-minutes' $f && echo '有逾時限制'
echo "以 tag 指定的 action：$(grep -Ec 'uses: [^@]+@v[0-9]' $f) 個，應改為提交雜湊"`,
    out: '--- 直接取代文字（危險）\nx\n已執行惡意指令\n\n--- 經由環境變數（安全）\nx"; echo 已執行惡意指令; echo "\n--- 簡易檢查\ncontents: read\n有逾時限制\n以 tag 指定的 action：2 個，應改為提交雜湊',
    walk: ['npm ci 依鎖定檔安裝，與本機的 npm install 不同，版本不會改變。', 'concurrency 讓同一分支只保留最新一次執行，舊的會取消。', '環境變數加上雙引號後，標題只會被當成資料。', 'persist-credentials: false 避免後續步驟取得 checkout 使用的權杖。'],
    traps: [['把整個工作流程設為 permissions: write-all', '任何一個套件或 action 遭入侵，都能修改專案。預設唯讀，只在發布工作提高需要的權限。'], ['來自 fork 的 PR 取不到秘密，便改用 pull_request_target', '這會讓外部程式碼接觸到秘密。把需要秘密的步驟移到合併之後，或由獨立、受審查的流程執行。']],
    task: ['撰寫工作流程的權限區塊：只允許讀取專案內容。', c`permissions:
  contents: read`, ['permissions:', 'contents: read'], '未列出的權限會自動視為 none。'],
    quiz: ['哪一種寫法可以安全地使用 PR 標題？', ['直接把表示式寫進 run 的指令', '先存入 env，再於指令中以加引號的變數讀取', '用 pull_request_target 執行', '把權限設為 write-all'], 1, '經由環境變數時，內容不會被當成指令的一部分解析。'],
    test: { cases: ['符合規範的工作流程應通過檢查。', '以完整雜湊固定的 action 應被接受。', '權限過大、未固定版本或直接使用外部輸入，都必須被找出來。'], code: t`# 簡化的規則檢查；正式專案可使用 actionlint 與 zizmor
lint() {
  local bad=0
  grep -Eq '^permissions:' "$1" || { echo 缺少權限; bad=1; }
  if grep -q 'write-all' "$1"; then echo 權限過大; bad=1; fi
  if grep -E 'uses: ' "$1" | grep -Evq '@[0-9a-f]{40}( |$)'; then echo 未固定版本; bad=1; fi
  if grep -Eq 'run:.*\{\{ *github\.event\.' "$1"; then echo 直接使用外部輸入; bad=1; fi
  return $bad
}
sha=1234567890123456789012345678901234567890

printf 'permissions:\n  contents: read\nsteps:\n  - uses: actions/checkout@%s # v4\n  - run: npm test\n' "$sha" > good.yml
check '符合規範' 0 "$(status lint good.yml)"
check '沒有任何問題' '' "$(lint good.yml)"

sed 's/  contents: read/  write-all/' good.yml > a.yml
check '權限過大' '權限過大' "$(lint a.yml || true)"
sed '/permissions/,+1d' good.yml > b.yml
check '缺少權限' '缺少權限' "$(lint b.yml || true)"
sed "s/@$sha/@v4/" good.yml > c.yml
check '未固定版本' '未固定版本' "$(lint c.yml || true)"
sed 's/npm test/echo ${'$'}{{ github.event.issue.title }}/' good.yml > d.yml
check '外部輸入' '直接使用外部輸入' "$(lint d.yml || true)"
check '有問題時回傳失敗' 1 "$(status lint d.yml)"`, debug: '工作沒有觸發時，檢查檔案位置、on 的事件與分支名稱；第一次加入的工作流程必須存在於相應的分支。\n\n本機成功但 CI 失敗時，比較執行環境版本、是否使用 npm ci，以及檔名大小寫；Linux 會區分大小寫。', quiz: ['為什麼第三方 action 應固定為完整的提交雜湊？', ['執行較快', 'tag 可以被移動到不同內容，雜湊則不會改變', 'GitHub 不支援 tag', '可以略過審查'], 1, '固定雜湊可避免上游遭入侵後，自動執行被替換的程式碼。'] }
  }
};
