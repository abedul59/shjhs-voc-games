import { code as c } from '../code.js';
import { shellTest as t } from './shell-test.js';

export default {
  branches: {
    why: '分支只是一個指向某個 commit 的名稱，建立分支不會複製檔案，因此又快又省空間。HEAD 表示你目前的位置，通常指向一個分支；提交時，Git 建立新 commit，再讓 HEAD 所指的分支往前移動。理解「名稱指向提交」後，合併、重設與救援都會變得容易。\n\n每件工作使用一個短期分支，完成後合併並刪除，main 就能隨時保持可用。直接切換到某個 commit 或 tag 時，HEAD 不再指向任何分支，稱為 detached HEAD；此時可以自由查看或測試，但要保留新提交，就必須先建立分支。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit app.txt 1 "feat: first"

git switch -qc feature/search
echo "HEAD 指向：$(git symbolic-ref HEAD)"
commit search.txt 1 "feat: add search"

echo '--- 只有目前的分支往前移動'
git for-each-ref --format='%(refname:short) -> %(subject)' refs/heads

echo '--- 切回 main，檔案跟著改變'
git switch -q main
ls

echo '--- 刪除尚未合併的分支會被拒絕'
git branch -d feature/search 2>&1 | head -1
git merge -q feature/search
git branch -d feature/search > /dev/null && echo '合併後可以刪除'

echo '--- 直接切換到提交：detached HEAD'
git switch -q --detach HEAD~1
git symbolic-ref -q HEAD || echo '目前不在任何分支'
git switch -qc experiment
git branch --show-current`,
    out: 'HEAD 指向：refs/heads/feature/search\n--- 只有目前的分支往前移動\nfeature/search -> feat: add search\nmain -> feat: first\n--- 切回 main，檔案跟著改變\napp.txt\n--- 刪除尚未合併的分支會被拒絕\nerror: the branch \'feature/search\' is not fully merged.\n合併後可以刪除\n--- 直接切換到提交：detached HEAD\n目前不在任何分支\nexperiment',
    walk: ['switch -c 建立並切換分支；若要從其他位置開始，把起點寫在最後，例如 git switch -c fix/login main。', 'branch -d 會檢查是否已合併，-D 則強制刪除，使用前要確定內容不需要。', '刪除分支只移除名稱，提交仍可暫時由 reflog 找回。', '在 detached HEAD 用 switch -c 建立分支後，後續提交就有名稱可以保留。'],
    traps: [['切換分支時出現「local changes would be overwritten」', '未提交的修改與目標分支衝突。先提交或 git stash，再切換；不要使用強制選項丟棄修改。'], ['在 detached HEAD 提交後切走，提交好像不見了', '用 git reflog 找到雜湊，再執行 git branch rescue 雜湊 建立分支。']],
    task: ['從 main 建立並切換到 feature/search 分支，再顯示目前的分支名稱。', c`git switch -c feature/search main
git branch --show-current`, ['git switch -c feature/search', 'git branch --show-current'], '最後一個參數是新分支的起點。'],
    quiz: ['建立一個新分支時，Git 實際上做了什麼？', ['複製所有專案檔案', '新增一個指向目前提交的名稱', '在 GitHub 建立副本', '建立一個空的 commit'], 1, '分支是一個可移動的指標，因此建立與刪除都非常快。'],
    test: { cases: ['在分支提交後，只有該分支移動，main 保持不變。', '在 detached HEAD 提交後建立分支，提交應可保留。', '刪除未合併的分支必須失敗，分支仍要存在。'], code: t`git init -q -b main demo && cd demo
commit a.txt 1 "base"
base=$(git rev-parse main)

git switch -qc feature && commit b.txt 1 "work"
check 'main 沒有移動' "$base" "$(git rev-parse main)"
check 'feature 前進一筆' 1 "$(git rev-list --count main..feature)"

git switch -q main
check '拒絕刪除未合併分支' 1 "$(status git branch -d feature)"
check '分支仍存在' 0 "$(status git rev-parse --verify feature)"

git switch -q --detach main && commit c.txt 1 "detached"
check '不在任何分支' 1 "$(status git symbolic-ref -q HEAD)"
git switch -qc rescue
check '提交已保留' 'detached' "$(git log -1 --format=%s rescue)"
check '重複建立分支失敗' 128 "$(status git switch -c rescue)"`, debug: '先執行 git status 的第一行，確認目前在哪個分支；提交到錯誤分支是最常見的問題。\n\n若已提交到 main 但尚未推送，先用 git branch feature 保留提交，再依 reset 的課程把 main 移回原位。', quiz: ['為什麼測試要比較 main 提交前後的雜湊？', ['確認檔案大小', '證明在 feature 提交不會移動其他分支', '雜湊會顯示作者', '確保已推送'], 1, '只有 HEAD 所在的分支會前進，這是分支隔離工作的核心。'] }
  },
  'fast-forward-merge': {
    why: '合併的方式取決於歷史形狀。若 main 在分支建立後沒有新提交，Git 只要把 main 往前移到分支的位置，稱為 fast-forward，歷史保持一直線。若兩邊都有新提交，就必須建立有兩個父提交的 merge commit，把兩段歷史接起來。\n\n--ff-only 表示「只能快轉，否則停止」，適合更新本機的 main，避免無意間產生合併提交。--no-ff 則強制保留 merge commit，日後可以清楚看到一組提交屬於同一個功能，也能一次撤銷。--squash 會把整個分支壓成一筆提交，適合過程零碎的小功能。團隊應選定一種方式並保持一致。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit app.txt 1 "base"

git switch -qc docs && commit docs.txt 1 "docs: add guide"
git switch -q main
echo '--- main 沒有新提交：快轉'
git merge --ff-only docs | sed -n 2p
echo "merge commit 數量：$(git rev-list --merges --count main)"

git switch -qc search && commit search.txt 1 "feat: search"
git switch -q main && commit fix.txt 1 "fix: login"
echo '--- 兩邊都有新提交：不能快轉'
git merge --ff-only search 2>&1 | tail -1
git merge -q --no-edit search
git log --graph --format='%s'

echo '--- squash：整個分支變成一筆普通提交'
git switch -qc theme && commit t.txt 1 "wip" && commit t.txt 2 "wip 2"
git switch -q main
git merge --squash theme > /dev/null
git commit -qm "feat: add theme"
git log -1 --format='%s，父提交 %p' | sed 's/ [0-9a-f]*$/ 1 個/'`,
    out: '--- main 沒有新提交：快轉\nFast-forward\nmerge commit 數量：0\n--- 兩邊都有新提交：不能快轉\nfatal: Not possible to fast-forward, aborting.\n*   Merge branch \'search\'\n|\\\n| * feat: search\n* | fix: login\n|/\n* docs: add guide\n* base\n--- squash：整個分支變成一筆普通提交\nfeat: add theme，父提交 1 個',
    walk: ['合併前要先切換到「接收變更」的分支，再指定來源。', 'merge commit 有兩個父提交，^1 是接收方原本的位置，^2 是合併進來的分支。', 'squash 只準備暫存內容，仍要自己執行 commit；Git 不會記錄它來自哪個分支。', '合併後應再次執行測試，因為兩邊各自正確，不代表合在一起仍然正確。'],
    traps: [['squash 合併後，git branch -d 顯示分支尚未合併', 'squash 產生的是新提交。確認內容都在 main 後，再使用 -D 刪除；也不要繼續在舊分支上開發。'], ['每次更新 main 都多出一個 merge commit', '本機 main 有多餘的提交。用 --ff-only 更新，失敗時先檢查原因，不要直接合併。']],
    task: ['切換到 main，並且只在能快轉時才合併 feature/docs。', c`git switch main
git merge --ff-only feature/docs`, ['git switch main', 'git merge --ff-only feature/docs'], '先站到接收方，再指定只允許快轉。'],
    quiz: ['何時無法使用 fast-forward 合併？', ['分支只有一筆提交', '分岔後 main 與分支都有新的提交', '分支名稱含有斜線', '檔案超過 100 個'], 1, '兩邊都有獨立的歷史時，不可能只移動指標就包含全部提交。'],
    test: { cases: ['可以快轉時，兩個分支應指向同一個提交。', '沒有新內容的合併應成功，但不產生提交。', '歷史分岔時，--ff-only 必須失敗，且 main 不得移動。'], code: t`git init -q -b main demo && cd demo
commit a.txt 1 "base"
git switch -qc docs && commit d.txt 1 "docs"
git switch -q main && git merge -q --ff-only docs
check '快轉後位置相同' "$(git rev-parse docs)" "$(git rev-parse main)"

before=$(git rev-parse main)
check '重複合併仍成功' 0 "$(status git merge --ff-only docs)"
check '沒有新提交' "$before" "$(git rev-parse main)"

git switch -qc feature && commit f.txt 1 "feature"
git switch -q main && commit m.txt 1 "main"
before=$(git rev-parse main)
check '分岔時拒絕快轉' 128 "$(status git merge --ff-only feature)"
check 'main 沒有移動' "$before" "$(git rev-parse main)"

git merge -q --no-edit feature
check '合併提交有兩個父提交' "$before $(git rev-parse feature)" "$(git log -1 --format=%P)"`, debug: '先用 git log --oneline --graph main feature 畫出兩邊的關係，確認是否分岔。\n\ngit merge-base main feature 會顯示共同祖先；若它等於 main 的位置，就能快轉。', quiz: ['merge commit 與一般 commit 最大的差別是？', ['檔案較大', '它有兩個以上的父提交', '不能被撤銷', '沒有作者'], 1, '多個父提交記錄了兩段歷史在此會合，撤銷時也要指定保留哪一側。'] }
  },
  conflicts: {
    why: '合併時 Git 比較三個版本：共同祖先（base）、目前分支（ours）與要合併進來的分支（theirs）。只有一邊改過的地方會自動採用；兩邊在相同位置改成不同內容時，Git 無法判斷哪個正確，便停下來請你決定，這就是衝突。衝突不是錯誤，而是需要理解雙方意圖的地方。\n\n處理步驟固定：用 status 找出衝突檔案，閱讀三個版本，改成正確的最終內容並刪除所有標記，執行測試，再 add 與 commit。沒有把握時，git merge --abort 可以完全回到合併前。將 merge.conflictStyle 設為 zdiff3，會同時顯示 base，更容易看出雙方各自改了什麼。小型分支與經常同步，是減少衝突最有效的方法。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
git config merge.conflictStyle zdiff3
echo '運費 60 元' > shipping.txt
git add . && git commit -qm "base"

git switch -qc promo
echo '運費 60 元，滿千免運' > shipping.txt
git commit -qam "feat: free shipping"
git switch -q main
echo '運費 80 元' > shipping.txt
git commit -qam "feat: raise shipping fee"

git merge promo || echo "合併停止，結束代碼 $?"
echo '--- 狀態'
git status --short
echo '--- 衝突內容'
cat shipping.txt

echo '--- 三個版本'
echo "base  ：$(git show :1:shipping.txt)"
echo "ours  ：$(git show :2:shipping.txt)"
echo "theirs：$(git show :3:shipping.txt)"

# 兩邊的意圖都要保留
echo '運費 80 元，滿千免運' > shipping.txt
git diff --check && git add shipping.txt
git commit -q --no-edit
echo '--- 完成'
cat shipping.txt
git log -1 --format='%s'`,
    out: 'Auto-merging shipping.txt\nCONFLICT (content): Merge conflict in shipping.txt\nAutomatic merge failed; fix conflicts and then commit the result.\n合併停止，結束代碼 1\n--- 狀態\nUU shipping.txt\n--- 衝突內容\n<<<<<<< HEAD\n運費 80 元\n||||||| 2e6997e\n運費 60 元\n=======\n運費 60 元，滿千免運\n>>>>>>> promo\n--- 三個版本\nbase  ：運費 60 元\nours  ：運費 80 元\ntheirs：運費 60 元，滿千免運\n--- 完成\n運費 80 元，滿千免運\nMerge branch \'promo\'',
    walk: ['<<<<<<< 到 ||||||| 是目前分支，||||||| 到 ======= 是共同祖先，======= 到 >>>>>>> 是合併進來的版本。', 'UU 表示兩邊都修改過，尚未解決。', ':1:、:2:、:3: 可讀取暫存區保留的三個版本。', 'git diff --check 會找出殘留的衝突標記，確認沒有問題才加入。'],
    traps: [['直接選「全部採用我方」，結果同事的功能消失', '衝突常常需要同時保留雙方意圖。先用 git log --merge -p 查看造成衝突的提交，再決定內容。'], ['把 <<<<<<< 標記一起提交', '加入前執行 git diff --check 與測試，也可在 hook 或 CI 中自動檢查。']],
    task: ['app.txt 的衝突已編輯完成；檢查沒有殘留標記後加入暫存區，並以預設訊息完成合併。', c`git diff --check
git add app.txt
git commit --no-edit`, ['git diff --check', 'git add app.txt', 'git commit --no-edit'], 'git add 表示衝突已解決，最後以 commit 完成合併；也可使用 git merge --continue。'],
    quiz: ['在 main 執行 git merge feature 發生衝突，ours 指的是？', ['feature 的版本', 'main 的版本', '共同祖先', '最新修改的版本'], 1, 'ours 是目前所在的分支。注意 rebase 時方向相反，ours 是新的基底。'],
    test: { cases: ['兩邊修改不同檔案時，應自動合併。', '放棄合併後，內容與位置必須完全回復。', '兩邊修改同一行時必須停止，未解決前不能提交。'], code: t`git init -q -b main demo && cd demo
commit a.txt base "base"
git switch -qc feature && commit b.txt 1 "add b"
git switch -q main && commit c.txt 1 "add c"
check '不同檔案自動合併' 0 "$(status git merge --no-edit feature)"

git switch -qc left && echo left > a.txt && git commit -qam "left"
git switch -q main && echo right > a.txt && git commit -qam "right"
before=$(git rev-parse HEAD)

result=$(status git merge left)
check '同一行衝突' 1 "$result"
check '標示未解決' 'UU a.txt' "$(git status --porcelain)"
check '未解決不能提交' 128 "$(status git commit --no-edit)"

git merge --abort
check '位置回復' "$before" "$(git rev-parse HEAD)"
check '內容回復' 'right' "$(cat a.txt)"

git merge left > /dev/null || true
echo 'left right' > a.txt && git add a.txt && git commit -q --no-edit
check '解決後乾淨' '' "$(git status --porcelain)"`, debug: '測試期待衝突卻自動合併時，檢查兩邊是否真的修改同一行，以及是否從同一個祖先分岔。\n\n無法判斷目前處於哪個操作時，看 git status 開頭的說明；它會指出正在 merge、rebase 或 cherry-pick，並列出可用的下一步。', quiz: ['解決衝突的內容後，git add 的作用是？', ['建立新分支', '標示該檔案的衝突已解決', '重新開始合併', '刪除對方的提交'], 1, 'add 會以最終內容取代暫存區中的三個版本，之後才能完成提交。'] }
  },
  'rebase-basics': {
    why: 'rebase 會把你的提交逐一重播到新的基底上，讓分支看起來像是從最新的 main 開始。結果是一條直線的歷史，審查時只看到自己的變更。每個重播的提交都有新的父提交，因此雜湊全部改變；舊提交並沒有移動，只是不再被分支指到。\n\n這帶來一條重要規則：不要 rebase 別人已經在使用的提交。個人的功能分支在合併前可以自由整理；main 或多人共用的分支應使用 merge。發生衝突時，解決後執行 git rebase --continue，逐筆處理；git rebase --abort 可隨時回到開始之前。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit app.txt 1 "base"
git switch -qc feature
commit f.txt 1 "feat: step 1"
commit f.txt 2 "feat: step 2"
git switch -q main && commit fix.txt 1 "fix: login"
git switch -q feature

echo '--- 之前'
git log --graph --all --format='%s%d'
old=$(git rev-parse feature)

git rebase -q main
echo '--- 之後'
git log --graph --all --format='%s%d'

[ "$old" = "$(git rev-parse feature)" ] || echo '提交已重新建立，雜湊不同'
echo "舊提交仍可由 ORIG_HEAD 找到：$(git log -1 --format=%s ORIG_HEAD)"

echo '--- 內容完全相同，只多了 main 的修正'
git diff --name-status "$old" feature

git switch -q main && git merge -q --ff-only feature
echo "main 現在是：$(git log -1 --format=%s)"`,
    out: '--- 之前\n* feat: step 2 (HEAD -> feature)\n* feat: step 1\n| * fix: login (main)\n|/\n* base\n--- 之後\n* feat: step 2 (HEAD -> feature)\n* feat: step 1\n* fix: login (main)\n* base\n提交已重新建立，雜湊不同\n舊提交仍可由 ORIG_HEAD 找到：feat: step 2\n--- 內容完全相同，只多了 main 的修正\nA	fix.txt\nmain 現在是：feat: step 2',
    walk: ['先切換到要整理的分支，再指定新的基底；方向與 merge 相反。', '重播前的位置保存在 ORIG_HEAD 與 reflog，需要時可以復原。', '重播後 main 就能快轉，不會產生 merge commit。', '實務上通常先 git fetch，再 rebase origin/main，以取得真正最新的基底。'],
    traps: [['rebase 後 push 被拒絕', '本機與遠端的提交已不同。確認只有自己使用該分支後，用 git push --force-with-lease；不要先 pull，否則會重新混入舊提交。'], ['在 rebase 衝突時選錯 ours 與 theirs', 'rebase 期間 ours 是新的基底，theirs 才是自己正在重播的提交，與 merge 相反。閱讀內容再決定，不要只依名稱。']],
    task: ['取得遠端最新內容，再把目前分支的提交重播到 origin/main 之上。', c`git fetch origin
git rebase origin/main`, ['git fetch origin', 'git rebase origin/main'], '先下載，再指定新的基底。'],
    quiz: ['為什麼不該對多人共用的分支使用 rebase？', ['會使檔案變大', '提交會換成新的雜湊，與他人手上的歷史分岔', 'GitHub 禁止 rebase', '它會刪除 main'], 1, '其他人仍以舊提交為基礎工作，再次同步時就會出現重複提交與衝突。'],
    test: { cases: ['重播後應包含新基底，且提交數與順序不變。', '基底沒有更新時，rebase 不應改變任何提交。', '衝突時應停止，放棄後分支必須回到原位。'], code: t`git init -q -b main demo && cd demo
commit a.txt 1 "base"
git switch -qc feature && commit f.txt 1 "one" && commit f.txt 2 "two"

same=$(git rev-parse feature)
git rebase -q main
check '基底未變時不改寫' "$same" "$(git rev-parse feature)"

git switch -q main && commit m.txt 1 "main work"
git switch -q feature && git rebase -q main
check '包含新的基底' 0 "$(status git merge-base --is-ancestor main feature)"
check '順序不變' 'one two' "$(git log --reverse --format=%s main..feature | xargs)"

git switch -q main && echo main > f.txt && git add f.txt && git commit -qm "conflict"
git switch -q feature
before=$(git rev-parse feature)
result=$(status git rebase main)
check '衝突時停止' 1 "$result"
git rebase --abort
check '放棄後回到原位' "$before" "$(git rev-parse feature)"
check '回到原本分支' 'feature' "$(git branch --show-current)"`, debug: '提交數變少時，可能是內容已存在於新基底，Git 會自動略過；用 git range-diff ORIG_HEAD...HEAD 比較前後兩組提交。\n\n停在中途不知如何處理時，執行 git status 查看下一步，或用 git rebase --abort 安全退出。', quiz: ['git merge-base --is-ancestor main feature 回傳 0 代表什麼？', ['兩個分支完全相同', 'feature 已包含 main 的全部歷史', 'main 比 feature 新', '發生了衝突'], 1, 'main 是 feature 的祖先，因此可以直接快轉合併。'] }
  },
  'interactive-rebase': {
    why: '開發時常會留下「wip」「修正錯字」之類的零碎提交。互動式 rebase 讓你在分享前整理：Git 列出一份由舊到新的清單，每行是一個提交，你可以改變順序或前面的動作，存檔後 Git 依清單重播。\n\n常用動作有 pick 保留、reword 修改訊息、squash 與上一筆合併並保留訊息、fixup 合併但捨棄訊息、drop 刪除、edit 停下來修改。更省事的方式是提交時就使用 git commit --fixup 指定要修正的對象，之後以 --autosquash 自動排好位置。它與一般 rebase 相同，都會改寫歷史，因此只用在尚未分享的提交，開始前先建立備份分支。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit base.txt 1 "base"
commit cart.py 'cart' "feat: add cart"
commit coupon.py 'coupon' "feat: add coupon"

# 發現 cart 有漏掉的內容：標示它要修正哪一筆
echo 'cart fix' >> cart.py
git add cart.py
git commit -q --fixup=HEAD~1
commit debug.txt 'x' "wip debug"

echo '--- 整理前'
git log --reverse --format='%s'
git branch backup/before-rebase

# 平常會開啟編輯器；這裡用 sed 代替手動把 wip 那行改成 drop
GIT_SEQUENCE_EDITOR="sed -i.bak '/wip debug/s/^pick/drop/'" \
  git rebase -q -i --autosquash --root

echo '--- 整理後'
git log --reverse --format='%s'
echo '--- cart 提交的內容'
git show --format= --unified=0 HEAD~1 | grep '^+[a-z]'
echo '--- 與備份的差異'
git diff --name-status backup/before-rebase`,
    out: '--- 整理前\nbase\nfeat: add cart\nfeat: add coupon\nfixup! feat: add cart\nwip debug\n--- 整理後\nbase\nfeat: add cart\nfeat: add coupon\n--- cart 提交的內容\n+cart\n+cart fix\n--- 與備份的差異\nD	debug.txt',
    walk: ['清單由舊到新排列，與 git log 的順序相反。', 'fixup! 開頭的提交會被 --autosquash 移到目標之後並自動合併。', '一般使用時執行 git rebase -i HEAD~3，或以 git rebase -i main 整理整個分支。', '整理後比較備份分支，只有刻意刪除的 debug.txt 不同，證明沒有遺失內容。'],
    traps: [['把第一行改成 squash，出現錯誤', 'squash 與 fixup 需要合併到上一筆，清單第一行沒有上一筆。把範圍往前多取一筆。'], ['改變順序後，中間的提交無法執行', '每筆提交可能依賴前一筆。整理後以 git rebase -x "npm test" main 逐筆測試。']],
    task: ['先建立備份分支 backup/before-rebase，再以互動方式整理最近三筆提交。', c`git branch backup/before-rebase
git rebase -i HEAD~3`, ['git branch backup/before-rebase', 'git rebase -i HEAD~3'], '備份分支只是一個名稱，不會影響目前的分支。'],
    quiz: ['在互動式 rebase 中，fixup 與 squash 的差別是？', ['fixup 會刪除內容', 'fixup 合併內容但捨棄該筆訊息，squash 會保留訊息供編輯', 'squash 只能用一次', '沒有差別'], 1, '兩者都與上一筆合併；修正型的提交通常不需要保留訊息，因此使用 fixup。'],
    test: { cases: ['fixup 應併入指定的提交，最終內容不變。', '沒有需要整理的提交時，歷史應保持不變。', '清單無效時必須停止，放棄後能回到原位。'], code: t`git init -q -b main demo && cd demo
commit base.txt 1 "base"
commit a.txt 1 "add a"
commit b.txt 1 "add b"
export GIT_SEQUENCE_EDITOR=true

same=$(git rev-parse HEAD)
git rebase -q -i HEAD~2
check '沒有修改清單時不變' "$same" "$(git rev-parse HEAD)"

echo 2 >> a.txt && git add a.txt && git commit -q --fixup=HEAD~1
tree=$(git rev-parse 'HEAD^{tree}')
git rebase -q -i --autosquash HEAD~3
check '合併後的訊息' 'add a add b' "$(git log --reverse --format=%s HEAD~2..HEAD | xargs)"
check '最終內容相同' "$tree" "$(git rev-parse 'HEAD^{tree}')"
check 'a 的修正已併入' '1 2' "$(git show HEAD~1:a.txt | xargs)"

before=$(git rev-parse HEAD)
export GIT_SEQUENCE_EDITOR="sed -i.bak 's/^pick/unknown/'"
result=$(status git rebase -i HEAD~2)
check '無效清單會停止' 1 "$result"
git rebase --abort
check '放棄後回到原位' "$before" "$(git rev-parse HEAD)"`, debug: '比較整理前後的 tree：git diff backup/before-rebase HEAD 沒有輸出，代表內容沒有遺失。\n\n若已完成才發現錯誤，用 git reset --hard backup/before-rebase 回到備份；沒有備份時，從 git reflog 找到 rebase 開始前的位置。', quiz: ['測試為什麼比較 HEAD^{tree}，而不是比較 commit 雜湊？', ['tree 較短', 'commit 雜湊必定改變，tree 才能證明檔案內容相同', 'commit 雜湊無法讀取', 'tree 包含作者資訊'], 1, 'tree 只代表檔案快照；內容相同就會得到相同的 tree。'] }
  },
  'cherry-pick': {
    why: 'cherry-pick 會讀取某個提交「相對於父提交的變更」，再套用到目前分支並建立新提交。最典型的用途是把 main 上的修正移植到仍在維護的舊版本分支，而不帶入其他新功能。\n\n新提交的內容雖然相似，雜湊卻不同，因此同一個修正會在歷史出現兩次。加上 -x 會在訊息中記錄來源雜湊，日後容易追查。如果需要的提交很多，或彼此依賴，通常應該合併分支，而不是逐一挑選。挑選範圍時，A..B 不包含 A，要包含起點需寫成 A^..B。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit app.txt 1 "release 1.0"
git branch release/1.0
commit new.txt 1 "feat: new checkout"
commit login.txt 'patched' "fix: login crash"
fix=$(git rev-parse HEAD)

git switch -q release/1.0
git cherry-pick -x "$fix" > /dev/null
echo '--- 舊版分支只得到修正'
git log --format='%s'
ls

echo '--- 訊息記錄來源'
git log -1 --format=%b | sed 's/[0-9a-f]\{40\}/<來源雜湊>/'

echo '--- cherry 以內容比對：- 已移植，+ 尚未移植'
git cherry release/1.0 main | sed 's/ .*//' | paste -sd ' ' -
git log --cherry-pick --right-only --format='尚未移植：%s' release/1.0...main

echo '--- 再次挑選同一筆'
git cherry-pick "$fix" > /dev/null 2>&1 || echo '內容已存在，沒有可提交的變更'
git cherry-pick --skip`,
    out: '--- 舊版分支只得到修正\nfix: login crash\nrelease 1.0\napp.txt\nlogin.txt\n--- 訊息記錄來源\n(cherry picked from commit <來源雜湊>)\n\n--- cherry 以內容比對：- 已移植，+ 尚未移植\n+ -\n尚未移植：feat: new checkout\n--- 再次挑選同一筆\n內容已存在，沒有可提交的變更',
    walk: ['先切換到接收修正的分支，再指定來源提交。', '-x 只適合來源已公開的情況；記錄別人看不到的雜湊沒有意義。', 'git cherry 依變更內容比對，因此雜湊不同也能辨識已移植的修正。', '挑選結果為空時，用 --skip 略過，或用 --abort 放棄整個操作。'],
    traps: [['挑選後程式無法編譯', '該修正依賴之前的提交。用 git log -- 檔案 找出前置變更，一起移植，或為舊版另寫修正。'], ['挑選 merge commit 時出現錯誤', 'merge commit 有多個父提交，必須用 -m 1 指定以哪一側為基準；通常挑選原本的個別提交更清楚。']],
    task: ['切換到 release/1.0，把提交 abc1234 移植過來並記錄來源。', c`git switch release/1.0
git cherry-pick -x abc1234`, ['git switch release/1.0', 'git cherry-pick -x abc1234'], '-x 會在訊息最後加上來源雜湊。'],
    quiz: ['cherry-pick 產生的提交與原提交的關係是？', ['同一個物件', '變更相同，但父提交不同，所以是新的提交', '原提交會被移走', '只有訊息相同'], 1, '父提交與時間都會影響雜湊，因此移植後一定是另一個 commit。'],
    test: { cases: ['只應套用指定提交，其他新功能不得出現。', '同一修正再次移植時，不應產生重複的變更。', '發生衝突並放棄後，分支必須保持原狀。'], code: t`git init -q -b main demo && cd demo
commit a.txt 1 "base"
git branch release
commit feature.txt 1 "feature"
commit fix.txt 1 "fix"
fix=$(git rev-parse HEAD)

git switch -q release && git cherry-pick -x "$fix" > /dev/null
check '只有修正檔案' 'a.txt fix.txt' "$(git ls-files | xargs)"
check '記錄來源' 1 "$(git log -1 --format=%b | grep -c "$fix")"

result=$(status git cherry-pick "$fix")
check '重複挑選為空' 1 "$result"
git cherry-pick --skip
check '提交數不變' 2 "$(git rev-list --count release)"

git switch -q main && echo main > a.txt && git commit -qam "change a"
change=$(git rev-parse HEAD)
git switch -q release && echo release > a.txt && git commit -qam "release a"
before=$(git rev-parse HEAD)
result=$(status git cherry-pick "$change")
check '衝突時停止' 1 "$result"
git cherry-pick --abort
check '放棄後原狀' "$before release" "$(git rev-parse HEAD) $(cat a.txt)"`, debug: '先用 git show 雜湊 確認提交只包含預期的變更；一筆提交混合多件事，移植時就容易衝突。\n\n不確定修正是否已移植時，使用 git cherry -v release main，而不要只比對訊息文字。', quiz: ['要從 main 確認哪些修正尚未移植到 release，應使用？', ['git status', 'git cherry -v release main', 'git stash list', 'git tag'], 1, 'cherry 依變更內容比較兩邊，+ 號就是尚未移植的提交。'] }
  },
  stash: {
    why: 'stash 會把尚未提交的修改收起來，讓工作樹回到乾淨狀態，適合臨時切換分支處理急事。它可以同時保存多份，最新的一份是 stash@{0}。\n\n預設只包含已追蹤檔案，新檔案要加上 -u。apply 會套用並保留紀錄，pop 則在成功後刪除；若 pop 發生衝突，紀錄會保留，不會遺失。stash 沒有分支歸屬、不會推送到遠端，也容易被遺忘，因此只適合短期使用。超過一天的工作，提交到個人分支更安全；需要同時處理兩件事時，worktree 會更合適。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
echo 'v1' > app.txt && git add . && git commit -qm "base"

echo '開發中' >> app.txt
echo '新檔案' > new.txt
git stash push -q -u -m "搜尋功能做到一半"
echo "收起後的狀態：[$(git status --short)]"
git stash list

echo '--- 查看內容（含未追蹤檔案）'
git stash show --include-untracked --stat

echo '緊急修正' > hotfix.txt
git add hotfix.txt && git commit -qm "fix: urgent"

git stash pop -q
echo '--- 取回後'
git status --short
echo "剩餘份數：$(git stash list | wc -l | tr -d ' ')"

echo '--- 只收起指定檔案'
git add new.txt && git stash push -q -m "只收 app" -- app.txt
git status --short`,
    out: '收起後的狀態：[]\nstash@{0}: On main: 搜尋功能做到一半\n--- 查看內容（含未追蹤檔案）\n app.txt | 1 +\n new.txt | 1 +\n 2 files changed, 2 insertions(+)\n--- 取回後\n M app.txt\n?? new.txt\n剩餘份數：0\n--- 只收起指定檔案\nA  new.txt',
    walk: ['-m 加上說明，日後才知道每一份的用途。', 'stash 是一種特殊的提交，因此可用 git stash show -p 查看完整差異。', 'pop 成功後會自動刪除紀錄；想重複套用時改用 apply。', '-- 後面加上路徑，只收起指定檔案。'],
    traps: [['stash 後新檔案還留在工作樹', '預設不包含未追蹤檔案。加上 -u；被忽略的檔案則需要 -a，但通常不建議。'], ['誤用 git stash drop 刪除了需要的內容', '終端機若還留有刪除時顯示的雜湊，可立即執行 git stash apply 雜湊；否則用 git fsck --unreachable 尋找。']],
    task: ['把已追蹤與未追蹤的修改一起收起，說明為 wip，並列出清單。', c`git stash push -u -m "wip"
git stash list`, ['git stash push', '-u', '-m "wip"', 'git stash list'], '-u 包含尚未追蹤的檔案。'],
    quiz: ['git stash pop 發生衝突時，那份 stash 會怎樣？', ['立即刪除', '保留在清單中，解決後要自己刪除', '自動推送到遠端', '變成一個分支'], 1, '只有成功套用時才會刪除；衝突解決後，再執行 git stash drop。'],
    test: { cases: ['收起再取回後，追蹤與未追蹤的內容都應相同。', '工作樹乾淨時執行 stash，不應建立空紀錄。', '取回時發生衝突，紀錄必須保留。'], code: t`git init -q -b main demo && cd demo
commit a.txt base "base"
count() { git stash list | wc -l | tr -d ' '; }

git stash -q
check '乾淨時不建立紀錄' 0 "$(count)"

echo change >> a.txt; echo new > n.txt
git stash push -q -u -m wip
check '收起後乾淨' '' "$(git status --porcelain)"
git stash pop -q
check '取回修改' 'base change' "$(xargs < a.txt)"
check '取回新檔案' 'new' "$(cat n.txt)"
check '紀錄已刪除' 0 "$(count)"

git stash push -q
echo other > a.txt && git commit -qam "other"
result=$(status git stash pop)
check '衝突時失敗' 1 "$result"
check '紀錄仍保留' 1 "$(count)"`, debug: '取回的內容不完整時，用 git stash show --include-untracked --stat 確認當初是否包含新檔案。\n\n在新的提交上衝突太多時，執行 git stash branch 名稱，Git 會從當初收起的位置建立分支並套用，通常不會衝突。', quiz: ['哪種情況比較適合建立 WIP 提交，而不是 stash？', ['五分鐘內就會回來', '工作要保存好幾天，且可能換電腦繼續', '只想暫時測試乾淨狀態', '沒有任何修改'], 1, 'stash 只存在本機且容易遺忘；分支上的提交可以推送並清楚標示。'] }
  },
  tags: {
    why: 'tag 用固定名稱標示某一個提交，最常用來代表發布版本。與分支不同，tag 不會隨著新提交移動，因此任何人都能重新取得當時的程式碼。\n\ntag 分為兩種：lightweight 只是名稱；annotated 是完整的物件，包含建立者、時間與說明，也可以簽章，正式版本應使用 -a。一般的 git push 不會推送 tag，必須另外指定。已發布的 tag 不應移動，因為別人可能已經下載，套件管理工具也會快取；版本有錯時，發布新的修補版本。git describe 可用最近的 tag 產生目前版本的說明，適合寫入建置資訊。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit app.txt 1 "feat: first release"
git tag -a v1.0.0 -m "第一個正式版本"
git tag build-1
commit app.txt 2 "feat: search"
git tag -a v1.10.0 -m "加入搜尋"
git tag -a v1.9.0 -m "上一版" HEAD~1
commit app.txt 3 "fix: typo"

echo '--- 兩種 tag 的物件型別'
echo "v1.0.0：$(git cat-file -t v1.0.0)"
echo "build-1：$(git cat-file -t build-1)"

echo '--- 依版本號排序，而不是依文字'
git tag --list 'v*' --sort=version:refname

echo '--- 目前版本：最近的 tag 之後 1 筆'
git describe | sed 's/-g.*/-g<雜湊>/'

echo '--- tag 不會隨提交移動'
git log --format='%s%d'

echo '--- 推送指定的 tag'
git init -q --bare ../server.git && git remote add origin ../server.git
git push -q origin main
echo "一般 push 後：$(git ls-remote --tags origin | wc -l | tr -d ' ') 個"
git push -q origin v1.10.0
git ls-remote --tags --refs origin | cut -f2`,
    out: '--- 兩種 tag 的物件型別\nv1.0.0：tag\nbuild-1：commit\n--- 依版本號排序，而不是依文字\nv1.0.0\nv1.9.0\nv1.10.0\n--- 目前版本：最近的 tag 之後 1 筆\nv1.10.0-1-g<雜湊>\n--- tag 不會隨提交移動\nfix: typo (HEAD -> main)\nfeat: search (tag: v1.10.0)\nfeat: first release (tag: v1.9.0, tag: v1.0.0, tag: build-1)\n--- 推送指定的 tag\n一般 push 後：0 個\nrefs/tags/v1.10.0',
    walk: ['annotated tag 本身是 tag 物件，再指向 commit；需要提交雜湊時寫成 v1.0.0^{commit}。', 'version:refname 會正確把 1.10 排在 1.9 之後。', '在指令最後加上提交，可以為過去的版本補上 tag。', '也可以使用 git push --follow-tags，同時推送提交與可到達的 annotated tag。'],
    traps: [['移動已發布的 tag 來修正錯誤', '不同人會得到不同內容，也無法重現問題。保留原 tag，另外發布修補版本。'], ['推送後 CI 沒有執行發布', '一般 push 不包含 tag。確認已執行 git push origin v1.2.0，並以 git ls-remote --tags origin 檢查。']],
    task: ['建立附註說明為「Release v1.2.0」的 annotated tag v1.2.0，並只推送這個 tag。', c`git tag -a v1.2.0 -m "Release v1.2.0"
git push origin v1.2.0`, ['git tag -a v1.2.0', '-m "Release v1.2.0"', 'git push origin v1.2.0'], '-a 建立完整的 tag 物件；推送時指定名稱。'],
    quiz: ['正式版本為什麼建議使用 annotated tag？', ['檔案較小', '包含建立者、時間、說明，並可簽章', '會自動推送', '可以隨時移動'], 1, '這些資訊讓版本可以追溯與驗證，lightweight tag 則只是一個名稱。'],
    test: { cases: ['tag 應指向指定的提交，並在後續提交後保持不變。', '1.10.0 必須排在 1.9.0 之後。', '重複建立同名 tag 必須失敗，原本的位置不能改變。'], code: t`git init -q -b main demo && cd demo
commit a.txt 1 "one"
git tag -a v1.9.0 -m "1.9"
first=$(git rev-parse HEAD)
commit a.txt 2 "two"
git tag -a v1.10.0 -m "1.10"

check '型別為 tag' 'tag' "$(git cat-file -t v1.9.0)"
check '位置不變' "$first" "$(git rev-parse 'v1.9.0^{commit}')"
check '最新版本' 'v1.10.0' "$(git tag --sort=-version:refname | head -1)"
check '剛好在 tag 上' 'v1.10.0' "$(git describe --exact-match)"

check '拒絕重複名稱' 128 "$(status git tag -a v1.9.0 -m again)"
check '原位置仍不變' "$first" "$(git rev-parse 'v1.9.0^{commit}')"

commit a.txt 3 "three"
check '不在 tag 上時失敗' 128 "$(status git describe --exact-match)"`, debug: 'git show v1.2.0 可以同時看到 tag 的說明與它指向的提交。\n\n別人看不到 tag 時，用 git ls-remote --tags origin 確認遠端；git describe 失敗則多半是沒有 annotated tag，或 CI 只下載了部分歷史，沒有取得 tag。', quiz: ['依文字排序時，v1.10.0 會排在 v1.9.0 前面，正確的排序方式是？', ['依建立時間', '使用 --sort=version:refname', '改用大寫名稱', '刪除舊 tag'], 1, '版本號必須逐段以數字比較，version:refname 正是為此設計。'] }
  },
  reflog: {
    why: 'reflog 記錄本機的 HEAD 與分支曾經指向哪些位置。即使用 reset、rebase 或刪除分支讓提交從歷史中消失，提交物件通常仍在，只要從 reflog 找到雜湊，就能建立分支救回。\n\n它有幾個限制：只存在本機，不會推送，重新 clone 也不會有；預設約保留 90 天，已無法到達的提交約 30 天；從未提交或暫存的修改不在其中。因此發現誤操作時，先停止其他動作，用 reflog 找到位置，並建立 rescue 分支保存，再決定如何整理。不要急著執行 git gc 或重新 clone。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit app.txt 1 "feat: one"
commit app.txt 2 "feat: two"
commit app.txt 3 "feat: three"

git reset -q --hard HEAD~2
echo '--- 誤操作後的歷史'
git log --format='%s'

echo '--- HEAD 去過的位置'
git reflog --format='%gd %gs'

echo '--- 救援'
git branch rescue/lost-work 'HEAD@{1}'
git log --format='%s' rescue/lost-work

echo '--- 找回已刪除的分支'
git switch -qc feature && commit f.txt 1 "feat: search"
git switch -q main
git branch -D feature > /dev/null
lost=$(git reflog --format='%h %gs' | grep 'commit: feat: search' | head -1 | cut -d' ' -f1)
git branch feature "$lost"
git log -1 --format='%s' feature`,
    out: '--- 誤操作後的歷史\nfeat: one\n--- HEAD 去過的位置\nHEAD@{0} reset: moving to HEAD~2\nHEAD@{1} commit: feat: three\nHEAD@{2} commit: feat: two\nHEAD@{3} commit (initial): feat: one\n--- 救援\nfeat: three\nfeat: two\nfeat: one\n--- 找回已刪除的分支\nfeat: search',
    walk: ['HEAD@{1} 表示 HEAD 前一個位置，數字越大越早。', '%gs 說明每次移動的原因，例如 commit、reset 或 checkout。', '先建立分支再檢查內容，最安全；救援本身不會影響目前的分支。', '也可以查詢單一分支，例如 git reflog show main。'],
    traps: [['重新 clone 後想用 reflog 救援', 'reflog 不會跟著複製。回到原本發生問題的那一份專案操作，或請仍有該提交的同事推送。'], ['以為 reset --hard 刪除的未提交修改也找得到', 'reflog 只記錄提交的位置。只有曾經 git add 的內容，才可能由 git fsck --lost-found 找回。']],
    task: ['列出 HEAD 去過的位置，再從提交 abc1234 建立 rescue/lost-work 分支。', c`git reflog
git branch rescue/lost-work abc1234`, ['git reflog', 'git branch rescue/lost-work abc1234'], '只建立分支，不要立刻 reset 目前的分支。'],
    quiz: ['哪一項內容無法由 reflog 找回？', ['被 reset 移除的提交', '已刪除分支上的提交', '從未提交也未暫存的修改', 'rebase 前的提交'], 2, 'reflog 記錄的是提交位置；從未寫入 Git 的內容沒有任何紀錄。'],
    test: { cases: ['reset 之後，應能從 reflog 找回原本的提交。', '刪除分支後，同名重建應得到相同的提交。', '重新 clone 的專案不應含有原本遺失的提交。'], code: t`git init -q -b main demo && cd demo
commit a.txt 1 "one"
commit a.txt 2 "two"
lost=$(git rev-parse HEAD)

git reset -q --hard HEAD~1
check '分支上已看不到' 1 "$(git rev-list --count main)"
check 'reflog 找得到' "$lost" "$(git rev-parse 'HEAD@{1}')"

git clone -q --no-local . ../copy
check '複本沒有遺失提交' 1 "$(cd ../copy && status git cat-file -e "$lost")"

git branch rescue 'HEAD@{1}'
check '救回內容' '1 2' "$(git show rescue:a.txt | xargs)"

git branch -q -D rescue
git branch rescue "$lost"
check '重建分支' "$lost" "$(git rev-parse rescue)"
check '目前分支不受影響' 1 "$(git rev-list --count main)"`, debug: 'reflog 項目很多時，加上時間較容易辨識：git reflog --date=iso；也可以用 git show HEAD@{5} 逐一確認。\n\nHEAD 的 reflog 找不到時，改查 git reflog --all，最後才使用 git fsck --lost-found 列出沒有名稱的提交。', quiz: ['發現提交不見後，第一步應該做什麼？', ['執行 git gc 整理專案', '停止其他操作，用 reflog 找到雜湊並建立分支', '刪除資料夾重新 clone', '立即 force push'], 1, '建立分支後，提交就有名稱保護，不會被清理；其他三項都可能使救援失敗。'] }
  },
  'worktree-project': {
    why: '開發到一半時臨時要修正正式版本，切換分支會打斷工作，stash 又容易遺忘。worktree 讓同一個專案同時擁有多個工作資料夾，每個資料夾停在不同分支，並共用同一份歷史，因此比重新 clone 更快，提交後也立即互相可見。\n\n這個專案模擬一次完整的緊急修正：從正式分支建立修正資料夾、修改並測試、合併回 main、清除資料夾，再把修正帶入仍在開發的分支。過程中，原本未提交的內容完全不受影響。需要注意，同一分支不能同時在兩個資料夾使用；套件與環境設定檔不會共用，要在新資料夾重新準備。',
    code: c`cd "$(mktemp -d)"
git init -q shop && cd shop
commit() { echo "$2" >> "$1"; git add "$1"; git commit -qm "$3"; }
commit app.txt 'v1' "release"

git switch -qc feature/search
echo '寫到一半' > search.txt
echo '--- 開發中的狀態'
git status --short

# 不離開目前的工作，另開資料夾處理修正
git worktree add -q ../hotfix -b hotfix/login main
echo '--- 目前的工作資料夾'
git worktree list --porcelain | grep '^branch'

(
  cd ../hotfix
  echo 'login fixed' > login.txt
  git add login.txt && git commit -qm "fix: login"
)

echo '--- 同一分支不能重複使用'
git worktree add ../again hotfix/login > /dev/null 2>&1 || echo '拒絕：分支正在另一個資料夾使用'

# 用另一個 worktree 把修正合併到 main
git worktree add -q ../main main
git -C ../main merge -q --ff-only hotfix/login
git worktree remove ../main
git worktree remove ../hotfix
git branch -q -d hotfix/login 2>/dev/null || git branch -q -D hotfix/login

echo '--- 開發分支取得修正，未完成內容仍在'
git merge -q --ff-only main
git status --short
ls
git worktree list | wc -l | tr -d ' '`,
    out: '--- 開發中的狀態\n?? search.txt\n--- 目前的工作資料夾\nbranch refs/heads/feature/search\nbranch refs/heads/hotfix/login\n--- 同一分支不能重複使用\n拒絕：分支正在另一個資料夾使用\n--- 開發分支取得修正，未完成內容仍在\n?? search.txt\napp.txt\nlogin.txt\nsearch.txt\n1',
    walk: ['worktree add 的 -b 會建立新分支，最後的 main 是起點。', 'git -C 路徑 可在另一個資料夾執行 Git 指令，不必切換目錄。', 'remove 會檢查是否有未提交的修改，比直接刪除資料夾安全。', '如果資料夾已被手動刪除，用 git worktree prune 清除殘留的登記。'],
    traps: [['在 worktree 內執行程式，顯示找不到套件或環境變數', 'node_modules 與 .env 沒有被 Git 追蹤，不會出現在新資料夾。重新安裝套件並複製本機設定。'], ['把 worktree 建在專案資料夾裡面', '外層會把它視為未追蹤內容。建立在專案旁邊，例如 ../hotfix。']],
    task: ['在 ../hotfix 建立新的工作資料夾，並從 main 建立 hotfix/login 分支，最後列出所有工作資料夾。', c`git worktree add ../hotfix -b hotfix/login main
git worktree list`, ['git worktree add ../hotfix', '-b hotfix/login main', 'git worktree list'], '路徑、新分支名稱與起點缺一不可。'],
    quiz: ['worktree 與重新 clone 一份專案的主要差別是？', ['worktree 只能讀取', 'worktree 共用同一份歷史與分支，提交立即互相可見', 'clone 不能建立分支', 'worktree 會自動推送'], 1, '所有工作資料夾使用相同的物件與分支資料，不需要透過遠端同步。'],
    test: { cases: ['在修正資料夾提交後，主資料夾應能直接合併。', '進行修正時，未提交的開發內容必須保持不變。', '資料夾有未提交修改時，移除必須失敗。'], code: t`git init -q -b main demo && cd demo
commit a.txt 1 "base"
git switch -qc feature
echo draft > draft.txt

git worktree add -q ../hotfix -b hotfix main
echo fixed > ../hotfix/fix.txt
check '有未提交內容時拒絕移除' 128 "$(status git worktree remove ../hotfix)"

git -C ../hotfix add fix.txt
git -C ../hotfix commit -qm "fix"
check '主資料夾看得到提交' 'fix' "$(git log -1 --format=%s hotfix)"
check '同分支不能重複使用' 128 "$(status git worktree add ../again hotfix)"

git worktree remove ../hotfix
git merge -q --ff-only hotfix
check '取得修正' 'fixed' "$(cat fix.txt)"
check '草稿不變' 'draft' "$(cat draft.txt)"
check '草稿仍未提交' '?? draft.txt' "$(git status --porcelain)"
check '只剩主資料夾' 1 "$(git worktree list | wc -l | tr -d ' ')"`, debug: '顯示分支已被使用時，執行 git worktree list 找出位置。若資料夾已不存在，先執行 git worktree prune。\n\n移除被拒絕時，進入該資料夾查看 git status；確認內容不需要後才使用 --force。', quiz: ['手動刪除 worktree 資料夾後，應執行哪個指令清除登記？', ['git worktree prune', 'git clean -fd', 'git gc --aggressive', 'git branch -D main'], 0, 'prune 會移除路徑已不存在的登記，之後該分支就能再次使用。'] }
  }
};
