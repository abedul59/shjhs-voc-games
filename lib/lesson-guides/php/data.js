import { code as c } from '../code.js';

export default {
  pdo: {
    why: 'PDO 以相同介面連接 MySQL、PostgreSQL、SQLite 等資料庫。值一律透過佔位符傳入：資料庫先解析 SQL 結構，再把值當成純資料，因此惡意輸入無法改變語法，這是防止 SQL injection 的正確方法。佔位符只能代表值，表名、欄位名與排序方向要以允許清單轉換。\n\n連線時設定三個選項：ERRMODE_EXCEPTION 讓錯誤拋出例外（PHP 8 起為預設）、FETCH_ASSOC 取得以欄位為鍵的陣列、EMULATE_PREPARES 設為 false 使用真正的預備語句。MySQL 的 DSN 要指定 charset=utf8mb4。fetch 逐筆取得，適合大量資料；fetchAll 則一次全部載入。IN 條件需依數量產生對應的問號，且空清單要另外處理。',
    code: c`<?php

declare(strict_types=1);

function connect(string $dsn, ?string $user = null, ?string $password = null): PDO
{
    return new PDO($dsn, $user, $password, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}

final readonly class CourseQuery
{
    private const array SORTS = ['title' => 'title ASC', 'newest' => 'id DESC'];

    public function __construct(private PDO $pdo)
    {
    }

    /** @return list<array{id: int, title: string}> */
    public function search(string $keyword, string $sort = 'title', int $limit = 20): array
    {
        $order = self::SORTS[$sort] ?? throw new InvalidArgumentException('unknown sort');
        $statement = $this->pdo->prepare(
            "SELECT id, title FROM courses WHERE title LIKE :keyword ESCAPE '!' ORDER BY {$order} LIMIT :limit",
        );
        $statement->bindValue('keyword', '%' . strtr($keyword, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%');
        $statement->bindValue('limit', $limit, PDO::PARAM_INT);
        $statement->execute();

        return $statement->fetchAll();
    }

    /** @param list<int> $ids */
    public function titles(array $ids): array
    {
        if ($ids === []) {
            return [];
        }
        $marks = implode(', ', array_fill(0, count($ids), '?'));
        $statement = $this->pdo->prepare("SELECT id, title FROM courses WHERE id IN ({$marks})");
        $statement->execute(array_values($ids));

        return $statement->fetchAll(PDO::FETCH_KEY_PAIR);
    }
}

// MySQL：connect('mysql:host=127.0.0.1;dbname=academy;charset=utf8mb4', $user, $password)
$pdo = connect('sqlite::memory:');
$pdo->exec('CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT NOT NULL UNIQUE)');
$insert = $pdo->prepare('INSERT INTO courses (title) VALUES (?)');
foreach (['PHP 入門', 'PHP 進階', '100% Go'] as $title) {
    $insert->execute([$title]);
}
echo '最後新增：', $pdo->lastInsertId(), PHP_EOL;

$query = new CourseQuery($pdo);
echo json_encode($query->search('PHP', 'newest'), JSON_UNESCAPED_UNICODE), PHP_EOL;
echo count($query->search('%')), ' ', count($query->search("' OR 1=1 --")), PHP_EOL;
echo json_encode([$query->titles([1, 3]), $query->titles([])], JSON_UNESCAPED_UNICODE), PHP_EOL;

try {
    $insert->execute(['PHP 入門']);
} catch (PDOException $error) {
    echo '重複，SQLSTATE ', $error->getCode(), PHP_EOL;
}
try {
    $query->search('PHP', 'id; DROP TABLE courses');
} catch (InvalidArgumentException $error) {
    echo $error->getMessage(), PHP_EOL;
}`,
    out: '最後新增：3\n[{"id":2,"title":"PHP 進階"},{"id":1,"title":"PHP 入門"}]\n1 0\n[{"1":"PHP 入門","3":"100% Go"},[]]\n重複，SQLSTATE 23000\nunknown sort',
    walk: ['注入字串只被當成搜尋文字，因此找到 0 筆。', '% 與 _ 在 LIKE 中是萬用字元，需另外跳脫，搜尋 % 才會只找到含有百分比符號的課程。', '同一個預備語句可重複執行，不必每次重新解析。', 'SQLSTATE 23 開頭代表違反限制，可轉成「名稱重複」的提示。'],
    traps: [['"... WHERE id = {$_GET[\'id\']}"', '造成 SQL injection。改用佔位符。'], ['ORDER BY :sort 並綁定欄位名稱', '會被當成固定文字，排序無效。以允許清單對應。']],
    task: ['寫函式 findCourse(PDO $pdo, int $id): ?array：以預備語句查詢 courses 的 id 與 title，找不到回傳 null。', c`function findCourse(PDO $pdo, int $id): ?array
{
    $statement = $pdo->prepare('SELECT id, title FROM courses WHERE id = ?');
    $statement->execute([$id]);

    return $statement->fetch(PDO::FETCH_ASSOC) ?: null;
}`, ['$pdo->prepare(', 'WHERE id = ?', '$statement->execute([$id])', '?: null'], 'fetch 找不到資料時回傳 false，用 ?: 轉成 null。'],
    quiz: ['哪一項不能用佔位符傳入？', ['使用者編號', '搜尋關鍵字', '排序的欄位名稱', '日期'], 2, '識別字屬於 SQL 結構，必須使用允許清單。'],
    test: { cases: ['搜尋應回傳符合且排序正確的資料。', '空清單、萬用字元、上限為 1。', '注入字串與未知排序不可影響資料。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function searchCourses(PDO $pdo, string $keyword, string $sort): array
{
    $order = ['title' => 'title', 'newest' => 'id DESC'][$sort] ?? throw new InvalidArgumentException('unknown sort');
    $statement = $pdo->prepare("SELECT title FROM courses WHERE title LIKE ? ESCAPE '!' ORDER BY {$order}");
    $statement->execute(['%' . strtr($keyword, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%']);

    return $statement->fetchAll(PDO::FETCH_COLUMN);
}

final class SearchCoursesTest extends TestCase
{
    private PDO $pdo;

    protected function setUp(): void
    {
        $this->pdo = new PDO('sqlite::memory:');
        $this->pdo->exec("CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT); INSERT INTO courses (title) VALUES ('PHP b'), ('PHP a'), ('100%'), ('a_b')");
    }

    #[TestWith(['PHP', 'title', ['PHP a', 'PHP b']])]
    #[TestWith(['PHP', 'newest', ['PHP a', 'PHP b']])]
    #[TestWith(['%', 'title', ['100%']])]
    #[TestWith(['_', 'title', ['a_b']])]
    #[TestWith(['!', 'title', []])]
    #[TestWith(["' OR 1=1 --", 'title', []])]
    public function testSearch(string $keyword, string $sort, array $expected): void
    {
        $this->assertSame($expected, searchCourses($this->pdo, $keyword, $sort));
    }

    public function testInjectedSortIsRejected(): void
    {
        try {
            searchCourses($this->pdo, 'PHP', 'title; DROP TABLE courses');
            $this->fail('expected an exception');
        } catch (InvalidArgumentException) {
            $this->assertCount(4, searchCourses($this->pdo, '', 'title'));
        }
    }
}`, debug: '先記錄 SQL 與參數（遮蔽個資），再於資料庫工具直接執行。「Invalid parameter number」表示佔位符與參數數量不符，或混用了 ? 與 :name。中文變成問號則檢查連線是否使用 utf8mb4。', quiz: ['測試為什麼搜尋 "%" 與 "_"？', ['它們是中文', '它們是 LIKE 的萬用字元，未處理就會找到所有資料', 'SQLite 不支援', '測試排序'], 1, '這不是注入，但會讓搜尋結果不正確。'] }
  },
  transactions: {
    why: '轉帳需要扣款與入帳兩個動作，若中途失敗就會出現錢憑空消失。交易讓一組操作全部成功或全部取消：beginTransaction 開始，commit 確認，任何例外都執行 rollBack。\n\n交易本身無法解決所有並行問題。兩個請求同時讀到餘額 100，各自扣 80，最後可能變成負數或只扣一次。處理方法有三種：把條件寫進單一 UPDATE，例如 WHERE balance >= 80，再檢查影響筆數；以 SELECT ... FOR UPDATE 鎖定資料列；或加上 version 欄位，更新時確認版本沒有改變（樂觀鎖），適合表單編輯。交易要短，不可在其中呼叫外部 API 或寄信。以固定順序鎖定資料可降低死結，發生死結時整個交易重試即可。',
    code: c`<?php

declare(strict_types=1);

final class InsufficientFunds extends DomainException
{
}

function transaction(PDO $pdo, callable $work): mixed
{
    $pdo->beginTransaction();
    try {
        $result = $work($pdo);
        $pdo->commit();

        return $result;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $error;
    }
}

function transfer(PDO $pdo, int $from, int $to, int $cents): void
{
    if ($cents <= 0 || $from === $to) {
        throw new InvalidArgumentException('invalid transfer');
    }
    transaction($pdo, function (PDO $pdo) use ($from, $to, $cents): void {
        $deposit = $pdo->prepare('UPDATE accounts SET balance = balance + ? WHERE id = ?');
        $deposit->execute([$cents, $to]);
        if ($deposit->rowCount() !== 1) {
            throw new OutOfBoundsException("account {$to} not found");
        }
        $withdraw = $pdo->prepare('UPDATE accounts SET balance = balance - ? WHERE id = ? AND balance >= ?');
        $withdraw->execute([$cents, $from, $cents]);
        if ($withdraw->rowCount() !== 1) {
            throw new InsufficientFunds('餘額不足');
        }
    });
}

function updateTitle(PDO $pdo, int $id, string $title, int $version): bool
{
    $statement = $pdo->prepare('UPDATE courses SET title = ?, version = version + 1 WHERE id = ? AND version = ?');
    $statement->execute([$title, $id, $version]);

    return $statement->rowCount() === 1;
}

$pdo = new PDO('sqlite::memory:');
$pdo->exec('CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INTEGER NOT NULL); INSERT INTO accounts VALUES (1, 100), (2, 0)');
$balances = fn (): string => json_encode($pdo->query('SELECT id, balance FROM accounts')->fetchAll(PDO::FETCH_KEY_PAIR));

transfer($pdo, 1, 2, 80);
echo $balances(), PHP_EOL;
foreach ([[1, 2, 80], [1, 9, 5]] as [$from, $to, $cents]) {
    try {
        transfer($pdo, $from, $to, $cents);
    } catch (InsufficientFunds | OutOfBoundsException $error) {
        echo $error->getMessage(), ' ', $balances(), PHP_EOL;
    }
}

$pdo->exec("CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT, version INTEGER); INSERT INTO courses VALUES (1, 'PHP', 1)");
var_dump(updateTitle($pdo, 1, 'Ada 的修改', 1), updateTitle($pdo, 1, 'Bo 的修改', 1));
echo $pdo->query('SELECT title FROM courses')->fetchColumn(), PHP_EOL;`,
    out: '{"1":20,"2":80}\n餘額不足 {"1":20,"2":80}\naccount 9 not found {"1":20,"2":80}\nbool(true)\nbool(false)\nAda 的修改',
    walk: ['餘額不足時，已先增加的對方金額也會一併還原。', '扣款條件寫在 UPDATE 中，同時發生的請求不會讓餘額變負。', 'rowCount 判斷是否真的更新到資料。', 'Bo 依據的是舊版本，更新失敗，應提示重新載入，而不是覆蓋 Ada 的修改。'],
    traps: [['先 SELECT 餘額，在 PHP 判斷後再 UPDATE', '兩個請求可能同時通過。把條件放進 UPDATE，或使用 FOR UPDATE。'], ['在交易中寄送電子郵件', '還原後信件已寄出。提交後再處理，或寫入待寄資料表。']],
    task: ['寫函式 reserveSeat(PDO $pdo, int $courseId): bool：以單一 UPDATE 讓 seats 減 1，僅在 seats > 0 時成功，回傳是否成功。', c`function reserveSeat(PDO $pdo, int $courseId): bool
{
    $statement = $pdo->prepare('UPDATE courses SET seats = seats - 1 WHERE id = ? AND seats > 0');
    $statement->execute([$courseId]);

    return $statement->rowCount() === 1;
}`, ['seats = seats - 1', 'seats > 0', '->execute([$courseId])', 'rowCount() === 1'], '條件與更新放在同一句 SQL，資料庫會確保不超賣。'],
    quiz: ['樂觀鎖更新 0 筆資料，代表什麼？', ['資料庫故障', '資料在讀取後已被其他人修改', '交易太長', '權限不足'], 1, '應重新讀取最新內容，再由使用者決定如何處理。'],
    test: { cases: ['轉帳後總額應保持不變。', '剛好轉出全部餘額可以成功，多 1 就失敗。', '餘額不足、帳號不存在與不合法金額都不可改變任何餘額。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function transfer(PDO $pdo, int $from, int $to, int $cents): void
{
    if ($cents <= 0) {
        throw new InvalidArgumentException('invalid amount');
    }
    $pdo->beginTransaction();
    try {
        foreach ([[$cents, $to], [-$cents, $from]] as [$change, $id]) {
            $statement = $pdo->prepare('UPDATE accounts SET balance = balance + :change WHERE id = :id AND balance + :change >= 0');
            $statement->execute(['change' => $change, 'id' => $id]);
            if ($statement->rowCount() !== 1) {
                throw new DomainException('transfer failed');
            }
        }
        $pdo->commit();
    } catch (Throwable $error) {
        $pdo->rollBack();
        throw $error;
    }
}

final class TransferTest extends TestCase
{
    private PDO $pdo;

    protected function setUp(): void
    {
        $this->pdo = new PDO('sqlite::memory:');
        $this->pdo->exec('CREATE TABLE accounts (id INTEGER PRIMARY KEY, balance INTEGER); INSERT INTO accounts VALUES (1, 100), (2, 50)');
    }

    private function balances(): array
    {
        return $this->pdo->query('SELECT balance FROM accounts ORDER BY id')->fetchAll(PDO::FETCH_COLUMN);
    }

    #[TestWith([1, [99, 51]])]
    #[TestWith([100, [0, 150]])]
    public function testMovesMoney(int $cents, array $expected): void
    {
        transfer($this->pdo, 1, 2, $cents);
        $this->assertEquals($expected, $this->balances());
    }

    #[TestWith([1, 2, 101])]
    #[TestWith([1, 9, 10])]
    #[TestWith([9, 2, 10])]
    #[TestWith([1, 2, 0])]
    #[TestWith([1, 2, -5])]
    public function testFailureChangesNothing(int $from, int $to, int $cents): void
    {
        try {
            transfer($this->pdo, $from, $to, $cents);
            $this->fail('expected an exception');
        } catch (DomainException | InvalidArgumentException) {
            $this->assertEquals([100, 50], $this->balances());
            $this->assertFalse($this->pdo->inTransaction());
        }
    }
}`, debug: '資料沒有寫入時，確認是否漏了 commit，或 MySQL 資料表使用不支援交易的 MyISAM。發生 deadlock 時查看資料庫的鎖定報告，確認各交易是否以相同順序更新資料列。', quiz: ['失敗後為什麼還檢查 inTransaction()？', ['計算時間', '確認交易已結束，不會影響後續操作', '驗證餘額', 'SQLite 要求'], 1, '未結束的交易會讓之後的寫入全部落在其中。'] }
  },
  migrations: {
    why: 'Migration 把資料庫結構的變更寫成有順序的檔案，與程式一起存入 Git，讓每個環境能重現相同結構。資料庫會記錄已執行過哪些，因此重複執行是安全的。已在正式環境執行過的檔案不可再修改，需要調整時新增一個。\n\n結構本身就是最後一道防線：NOT NULL、UNIQUE、外鍵與 CHECK 能擋下程式漏掉的錯誤。常用於 WHERE、JOIN 與排序的欄位要建立索引；複合索引的欄位順序應由等值條件開始。部署期間新舊程式會同時運作，因此要分階段變更：先新增可為空的欄位、程式開始雙寫、補齊舊資料、切換讀取，最後才刪除舊欄位。大型資料表的變更可能長時間鎖定，應先在相近資料量測試。',
    code: c`<?php

declare(strict_types=1);

final readonly class Migrator
{
    /** @param array<string, string> $migrations 名稱 => SQL，依名稱排序執行 */
    public function __construct(private PDO $pdo, private array $migrations)
    {
        $pdo->exec('CREATE TABLE IF NOT EXISTS migrations (name VARCHAR(100) PRIMARY KEY, checksum CHAR(64) NOT NULL)');
    }

    /** @return list<string> 本次執行的項目 */
    public function run(): array
    {
        $done = $this->pdo->query('SELECT name, checksum FROM migrations')->fetchAll(PDO::FETCH_KEY_PAIR);
        $migrations = $this->migrations;
        ksort($migrations);
        $executed = [];
        foreach ($migrations as $name => $sql) {
            $checksum = hash('sha256', $sql);
            if (isset($done[$name])) {
                if ($done[$name] !== $checksum) {
                    throw new LogicException("{$name} 已執行過，不可修改");
                }
                continue;
            }
            $this->pdo->beginTransaction();
            try {
                $this->pdo->exec($sql);
                $this->pdo->prepare('INSERT INTO migrations VALUES (?, ?)')->execute([$name, $checksum]);
                $this->pdo->commit();
            } catch (Throwable $error) {
                $this->pdo->rollBack();
                throw $error;
            }
            $executed[] = $name;
        }

        return $executed;
    }
}

$migrations = [
    '001_create_users' => 'CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE)',
    '002_create_courses' => "CREATE TABLE courses (
        id INTEGER PRIMARY KEY,
        owner_id INTEGER NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
        title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 50),
        status TEXT NOT NULL DEFAULT 'draft'
    );
    CREATE INDEX courses_owner_status ON courses (owner_id, status)",
];
$pdo = new PDO('sqlite::memory:');
$pdo->exec('PRAGMA foreign_keys = ON');
echo json_encode((new Migrator($pdo, $migrations))->run()), PHP_EOL;

$migrations['003_add_level'] = "ALTER TABLE courses ADD COLUMN level TEXT; UPDATE courses SET level = 'basic' WHERE level IS NULL";
echo json_encode((new Migrator($pdo, $migrations))->run()), json_encode((new Migrator($pdo, $migrations))->run()), PHP_EOL;

$pdo->exec("INSERT INTO users VALUES (1, 'ada@example.com')");
foreach (["(1, 'PHP')", "(9, 'PHP')", "(1, '')"] as $values) {
    try {
        $pdo->exec("INSERT INTO courses (owner_id, title) VALUES {$values}");
        echo '新增成功', PHP_EOL;
    } catch (PDOException $error) {
        echo str_contains($error->getMessage(), 'FOREIGN KEY') ? '外鍵限制' : 'CHECK 限制', '：資料未寫入', PHP_EOL;
    }
}
$plan = $pdo->query("EXPLAIN QUERY PLAN SELECT * FROM courses WHERE owner_id = 1 AND status = 'draft'")->fetch(PDO::FETCH_ASSOC);
echo str_contains($plan['detail'], 'courses_owner_status') ? '有使用索引' : '全表掃描', PHP_EOL;

try {
    (new Migrator($pdo, ['001_create_users' => 'CREATE TABLE users (id INTEGER)']))->run();
} catch (LogicException $error) {
    echo $error->getMessage(), PHP_EOL;
}`,
    out: '["001_create_users","002_create_courses"]\n["003_add_level"][]\n新增成功\n外鍵限制：資料未寫入\nCHECK 限制：資料未寫入\n有使用索引\n001_create_users 已執行過，不可修改',
    walk: ['第二次執行只處理新增的 003，第三次則什麼都不做。', '不存在的擁有者與空標題由資料庫直接拒絕。', '以雜湊值偵測已執行的檔案被修改。', 'EXPLAIN 用來確認查詢是否使用索引。', 'SQLite 與 PostgreSQL 可在交易中變更結構；MySQL 的結構變更會自動提交，失敗時無法整批還原。', '實際專案使用 Laravel Migration、Doctrine Migrations 或 Phinx。'],
    traps: [['在一次部署中直接重新命名欄位', '仍在執行的舊程式立即出錯。分階段新增、搬移再刪除。'], ['為每個欄位都建立索引', '寫入變慢且占用空間。依實際查詢建立，並以 EXPLAIN 確認。']],
    task: ['寫 SQL：建立 lessons 資料表，id 為主鍵、course_id 必填並參照 courses (id)、title 必填，再為 course_id 建立名為 lessons_course 的索引。', c`CREATE TABLE lessons (
    id INTEGER PRIMARY KEY,
    course_id INTEGER NOT NULL REFERENCES courses (id),
    title TEXT NOT NULL
);
CREATE INDEX lessons_course ON lessons (course_id);`, ['CREATE TABLE lessons', 'id INTEGER PRIMARY KEY', 'course_id INTEGER NOT NULL REFERENCES courses (id)', 'title TEXT NOT NULL', 'CREATE INDEX lessons_course ON lessons (course_id)'], '外鍵不一定會自動建立索引，需自行加上。'],
    taskNoRun: true,
    starter: c`-- TODO：建立 lessons 資料表與 lessons_course 索引
`,
    quiz: ['已在正式環境執行的 migration 內容有誤，應如何處理？', ['直接修改該檔案', '新增一個 migration 修正', '刪除資料庫', '手動修改後不記錄'], 1, '修改舊檔案不會重新執行，各環境也會不一致。'],
    test: { cases: ['全新資料庫應依序建立所有結構。', '重複執行沒有影響；只補上尚未執行的項目。', '中途失敗時，失敗的項目不可留下紀錄，修正後能繼續。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

function migrate(PDO $pdo, array $migrations): array
{
    $pdo->exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)');
    $done = $pdo->query('SELECT name FROM migrations')->fetchAll(PDO::FETCH_COLUMN);
    ksort($migrations);
    $executed = [];
    foreach (array_diff_key($migrations, array_flip($done)) as $name => $sql) {
        $pdo->beginTransaction();
        try {
            $pdo->exec($sql);
            $pdo->prepare('INSERT INTO migrations VALUES (?)')->execute([$name]);
            $pdo->commit();
        } catch (Throwable $error) {
            $pdo->rollBack();
            throw $error;
        }
        $executed[] = $name;
    }

    return $executed;
}

final class MigrateTest extends TestCase
{
    private const array MIGRATIONS = [
        '002' => 'CREATE TABLE courses (user_id INTEGER REFERENCES users (id))',
        '001' => 'CREATE TABLE users (id INTEGER PRIMARY KEY)',
    ];

    public function testRunsInOrderOnlyOnce(): void
    {
        $pdo = new PDO('sqlite::memory:');
        $this->assertSame(['001', '002'], migrate($pdo, self::MIGRATIONS));
        $this->assertSame([], migrate($pdo, self::MIGRATIONS));
        $this->assertSame(['003'], migrate($pdo, [...self::MIGRATIONS, '003' => 'ALTER TABLE users ADD COLUMN name TEXT']));
    }

    public function testFailureCanBeFixedAndResumed(): void
    {
        $pdo = new PDO('sqlite::memory:');
        $broken = [...self::MIGRATIONS, '002' => 'CREATE TABLE tags (id INTEGER); INSERT INTO missing VALUES (1)'];
        try {
            migrate($pdo, $broken);
            $this->fail('expected an exception');
        } catch (PDOException) {
            $tables = $pdo->query("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")->fetchAll(PDO::FETCH_COLUMN);
            $this->assertSame(['migrations', 'users'], $tables);
        }
        $this->assertSame(['002'], migrate($pdo, self::MIGRATIONS));
    }
}`, debug: '執行失敗時先查看 migrations 表，確認停在哪一個。MySQL 可能已套用部分變更，需檢查實際結構再決定如何修正。正式執行前，先在還原自備份的資料庫完整演練。', quiz: ['為什麼要測試「失敗後修正再執行」？', ['增加資料表', '正式環境的 migration 可能中斷，必須能安全繼續', '檢查排序', '測試刪除'], 1, '紀錄與結構若不一致，之後就難以自動部署。'] }
  },
  repository: {
    why: 'Repository 對核心程式提供類似集合的介面，例如 find、save，把 SQL 與資料列轉換藏在後面。核心只處理 Course 這類物件，不知道欄位名稱，也能在測試中換成記憶體版本。Data Mapper 指的就是在資料列與物件間轉換的部分；相對地，Active Record（如 Eloquent）讓物件自己負責存取，寫起來較快，但與資料庫結構綁得較緊。\n\n介面方法應以用途命名，例如 publishedBy(int $teacherId)，不要開放任意查詢條件，否則只是換個地方寫 SQL。報表與列表這類讀取，可直接以專用查詢回傳需要的欄位，不必組成完整物件。簡單的 CRUD 直接使用 ORM 即可；規則複雜、需要獨立測試時才值得加入這一層。',
    code: c`<?php

declare(strict_types=1);

final class Course
{
    public function __construct(public readonly string $id, private string $title, private bool $published = false)
    {
    }

    public function publish(): void
    {
        $this->published = trim($this->title) === '' ? throw new DomainException('標題不可空白') : true;
    }

    public function title(): string
    {
        return $this->title;
    }

    public function isPublished(): bool
    {
        return $this->published;
    }
}

interface CourseRepository
{
    public function find(string $id): ?Course;

    public function save(Course $course): void;
}

final class PdoCourseRepository implements CourseRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function find(string $id): ?Course
    {
        $statement = $this->pdo->prepare('SELECT id, title, published_at FROM courses WHERE id = ?');
        $statement->execute([$id]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : new Course($row['id'], $row['title'], $row['published_at'] !== null);
    }

    public function save(Course $course): void
    {
        $this->pdo->prepare(
            'INSERT INTO courses (id, title, published_at) VALUES (:id, :title, :published)
             ON CONFLICT (id) DO UPDATE SET title = excluded.title, published_at = COALESCE(courses.published_at, excluded.published_at)',
        )->execute([
            'id' => $course->id,
            'title' => $course->title(),
            'published' => $course->isPublished() ? gmdate('c') : null,
        ]);
    }
}

final class MemoryCourseRepository implements CourseRepository
{
    /** @var array<string, Course> */
    private array $courses = [];

    public function find(string $id): ?Course
    {
        return isset($this->courses[$id]) ? clone $this->courses[$id] : null;
    }

    public function save(Course $course): void
    {
        $this->courses[$course->id] = clone $course;
    }
}

final readonly class PublishCourse
{
    public function __construct(private CourseRepository $courses)
    {
    }

    public function __invoke(string $id): void
    {
        $course = $this->courses->find($id) ?? throw new OutOfBoundsException("找不到課程 {$id}");
        $course->publish();
        $this->courses->save($course);
    }
}

$pdo = new PDO('sqlite::memory:');
$pdo->exec('CREATE TABLE courses (id TEXT PRIMARY KEY, title TEXT NOT NULL, published_at TEXT)');
foreach ([new PdoCourseRepository($pdo), new MemoryCourseRepository()] as $courses) {
    $courses->save(new Course('c1', 'PHP'));
    (new PublishCourse($courses))('c1');
    echo $courses::class, ' ', $courses->find('c1')->isPublished() ? '已發布' : '草稿', PHP_EOL;
    try {
        (new PublishCourse($courses))('none');
    } catch (OutOfBoundsException $error) {
        echo $error->getMessage(), PHP_EOL;
    }
}`,
    out: 'PdoCourseRepository 已發布\n找不到課程 none\nMemoryCourseRepository 已發布\n找不到課程 none',
    walk: ['PublishCourse 使用介面，兩種實作都能運作。', '資料表以 published_at 記錄時間，物件只關心是否已發布，轉換集中在 Repository。', 'COALESCE 保留第一次發布的時間，重複儲存不會改變。', '記憶體版本以 clone 隔離，行為才會與資料庫相同：未呼叫 save 就不應保留變更。'],
    traps: [['Repository 提供 findBy(array $conditions)', '呼叫端仍要知道欄位名稱。改為具名用途的方法。'], ['在迴圈中逐筆呼叫 find', '產生 N+1 查詢。提供 findMany(array $ids) 一次取得。']],
    task: ['在介面 CourseRepository 中宣告方法：publishedBy 接收 int $teacherId 與 int $limit（預設 20），回傳 array；只需寫出含該方法的介面。', c`interface CourseRepository
{
    /** @return list<Course> */
    public function publishedBy(int $teacherId, int $limit = 20): array;
}`, ['interface CourseRepository', 'public function publishedBy(', 'int $teacherId, int $limit = 20', '): array;'], '介面方法只有簽名，以分號結尾。'],
    quiz: ['核心邏輯依賴 Repository 介面的主要好處是什麼？', ['查詢自動變快', '不受資料庫細節影響，並可用記憶體版本測試', '不需要 SQL', '自動建立索引'], 1, '資料存取細節集中在實作中。'],
    test: { cases: ['儲存後應能取回相同內容。', '重複儲存為更新，不會新增；找不到時為 null。', '修改物件但沒有儲存時，不可影響已存資料。兩種實作跑同一組測試。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class Course
{
    public function __construct(public readonly string $id, public string $title)
    {
    }
}

interface CourseRepository
{
    public function find(string $id): ?Course;

    public function save(Course $course): void;
}

final class MemoryCourses implements CourseRepository
{
    private array $rows = [];

    public function find(string $id): ?Course
    {
        return isset($this->rows[$id]) ? clone $this->rows[$id] : null;
    }

    public function save(Course $course): void
    {
        $this->rows[$course->id] = clone $course;
    }
}

final class PdoCourses implements CourseRepository
{
    private readonly PDO $pdo;

    public function __construct()
    {
        $this->pdo = new PDO('sqlite::memory:');
        $this->pdo->exec('CREATE TABLE courses (id TEXT PRIMARY KEY, title TEXT)');
    }

    public function find(string $id): ?Course
    {
        $statement = $this->pdo->prepare('SELECT id, title FROM courses WHERE id = ?');
        $statement->execute([$id]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : new Course(...$row);
    }

    public function save(Course $course): void
    {
        $this->pdo->prepare('REPLACE INTO courses VALUES (?, ?)')->execute([$course->id, $course->title]);
    }
}

final class CourseRepositoryTest extends TestCase
{
    public static function repositories(): array
    {
        return ['memory' => [new MemoryCourses()], 'database' => [new PdoCourses()]];
    }

    #[DataProvider('repositories')]
    public function testContract(CourseRepository $courses): void
    {
        $this->assertNull($courses->find('c1'));
        $courses->save(new Course('c1', 'PHP'));
        $this->assertSame('PHP', $courses->find('c1')?->title);

        $course = $courses->find('c1');
        $course->title = 'PHP 8';
        $this->assertSame('PHP', $courses->find('c1')?->title);
        $courses->save($course);
        $this->assertSame('PHP 8', $courses->find('c1')?->title);
    }
}`, debug: '取回的內容不完整時，逐一比對 SELECT 的欄位與建構子參數。記憶體版本測試通過但資料庫失敗，表示兩者行為不同，應把該情況加入共用測試。', quiz: ['兩種實作為什麼使用同一組測試？', ['減少檔案', '確保記憶體版本的行為與真正資料庫一致', 'PHPUnit 限制', '加快連線'], 1, '否則以記憶體版本得到的測試結果沒有意義。'] }
  },
  laravel: {
    why: 'Laravel 提供路由、資料庫、驗證、佇列等完整功能。請求進入 public/index.php 後，依 routes/ 中的設定找到 Controller，Controller 的相依物件由服務容器自動建立。設定集中在 config/，會隨環境改變的值與機密放在 .env，並且只能在 config 檔案中使用 env()：執行 config:cache 後，其他地方的 env() 會得到 null。\n\nArtisan 是命令列工具，可產生檔案、執行 migration、查看路由，也能自訂指令。artisan tinker 提供互動環境。資料夾各有用途：app 放程式、database 放結構與測試資料、resources 放模板、storage 放執行時產生的檔案。.env 不可提交到 Git，並應維護 .env.example 說明需要哪些設定。',
    kind: 'laravel',
    code: c`// config/academy.php
return [
    'name' => env('ACADEMY_NAME', 'PHP 學院'),
    'page_size' => (int) env('ACADEMY_PAGE_SIZE', 20),
];
// app/Services/CourseCatalog.php
namespace App\Services;

final readonly class CourseCatalog
{
    /** @return list<string> */
    public function search(string $keyword): array
    {
        return array_values(array_filter(
            ['PHP', 'Python', 'Go'],
            fn (string $title): bool => stripos($title, $keyword) !== false,
        ));
    }
}
// app/Http/Controllers/CourseController.php
namespace App\Http\Controllers;

use App\Services\CourseCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

final class CourseController extends Controller
{
    public function __construct(private readonly CourseCatalog $catalog)
    {
    }

    public function index(Request $request): JsonResponse
    {
        return response()->json([
            'academy' => config('academy.name'),
            'data' => $this->catalog->search($request->string('q')->toString()),
        ], options: JSON_UNESCAPED_UNICODE);
    }
}
// routes/api.php
use App\Http\Controllers\CourseController;
use Illuminate\Support\Facades\Route;

Route::get('/courses', [CourseController::class, 'index'])->name('courses.index');
// routes/console.php
use App\Services\CourseCatalog;
use Illuminate\Support\Facades\Artisan;

Artisan::command('courses:search {keyword} {--count : 只顯示數量}', function (CourseCatalog $catalog): int {
    $found = $catalog->search($this->argument('keyword'));
    $this->line($this->option('count') ? (string) count($found) : implode(', ', $found));

    return $found === [] ? 1 : 0;
})->purpose('搜尋課程');`,
    out: 'GET /api/courses?q=p → 200 {"academy":"PHP 學院","data":["PHP","Python"]}\n$ php artisan courses:search go\nGo\n$ php artisan courses:search p --count\n2\n$ php artisan courses:search java; echo "離開碼 $?"\n\n離開碼 1\n$ php artisan tinker --execute="echo config(\'academy.page_size\');"\n20',
    walk: ['先以 php artisan install:api 建立 routes/api.php；其中的路由會自動加上 /api。範例中每個 PHP 檔案開頭都要有 <?php。', 'CourseCatalog 沒有綁定，容器仍能依建構子型別自動建立。', '指令的閉包也能以型別取得服務，網頁與指令因此共用同一套邏輯。', '離開碼 1 讓排程或 CI 得知沒有結果。', 'php artisan route:list 可查看所有路由，php artisan serve 啟動開發伺服器。'],
    traps: [['在 Controller 中使用 env()', '執行 config:cache 後變成 null。改讀 config()。'], ['修改 .env 後沒有生效', '設定已被快取。執行 php artisan config:clear，或重新部署時重建。']],
    task: ['寫路由：GET /health 回傳 JSON {"status": "ok"}，名稱為 health（Route 已匯入）。', c`Route::get('/health', fn () => ['status' => 'ok'])->name('health');`, ["Route::get('/health'", "['status' => 'ok']", "->name('health')"], '路由回傳陣列時，Laravel 會自動轉成 JSON。'],
    taskNoRun: true,
    quiz: ['為什麼只應在 config 檔案中使用 env()？', ['語法限制', '設定快取後，其他地方的 env() 會讀不到值', 'env() 較慢', '避免中文亂碼'], 1, '程式其他地方一律使用 config()。'],
    test: { cases: ['搜尋應回傳符合的課程與設定中的名稱。', '沒有關鍵字時列出全部；沒有結果時為空陣列。', '指令找不到資料時離開碼為 1；未知網址為 404 JSON。'], code: c`<?php

namespace Tests\Feature;

use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

final class CourseSearchTest extends TestCase
{
    #[TestWith(['p', ['PHP', 'Python']])]
    #[TestWith(['PYTHON', ['Python']])]
    #[TestWith(['', ['PHP', 'Python', 'Go']])]
    #[TestWith(['java', []])]
    public function test_api_search(string $keyword, array $expected): void
    {
        config(['academy.name' => '測試學院']);
        $response = $this->getJson("/api/courses?q={$keyword}");
        $response->assertOk();
        $response->assertExactJson(['academy' => '測試學院', 'data' => $expected]);
    }

    public function test_command_reports_missing_course(): void
    {
        $this->artisan('courses:search', ['keyword' => 'go'])->expectsOutput('Go')->assertExitCode(0);
        $this->artisan('courses:search', ['keyword' => 'java'])->assertExitCode(1);
    }

    public function test_unknown_api_path_returns_json(): void
    {
        $response = $this->get('/api/none');
        $response->assertNotFound();
        $response->assertHeader('Content-Type', 'application/json');
    }
}`, debug: '錯誤細節寫在 storage/logs/laravel.log，可用 php artisan pail 即時查看。找不到路由時執行 php artisan route:list；類別找不到則確認命名空間與檔案路徑。開發時 APP_DEBUG=true，正式環境必須為 false。', quiz: ['測試中以 config([...]) 改變設定有什麼好處？', ['永久修改 .env', '只影響目前測試，不依賴執行環境的設定', '加快查詢', '清除快取'], 1, '每個測試都會重新建立應用程式。'] }
  },
  eloquent: {
    why: 'Eloquent 讓一個 Model 對應一個資料表，並以方法描述關聯，例如課程 hasMany 單元。查詢建構器會自動使用參數綁定。最常見的效能問題是 N+1：列出 50 門課程並在迴圈中讀取 $course->lessons，會送出 51 次查詢；以 with("lessons") 預先載入則只需 2 次。開發時開啟 Model::preventLazyLoading()，遺漏就會拋出例外。\n\n大量指定時，使用者可能多傳 is_admin=1，因此要以 Fillable 列出可填欄位，並只傳入驗證後的資料。casts 把欄位轉成日期、enum 或布林值。只需要數量時使用 withCount，不要載入全部關聯再計算。常用條件可寫成 scope 重複使用。',
    code: c`// database/migrations/2026_01_01_000000_create_course_tables.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('courses', function (Blueprint $table): void {
            $table->id();
            $table->string('title', 50);
            $table->boolean('is_featured')->default(false);
            $table->timestamp('published_at')->nullable()->index();
            $table->timestamps();
        });
        Schema::create('lessons', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->unsignedInteger('minutes');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('lessons');
        Schema::dropIfExists('courses');
    }
};
// app/Models/Course.php
namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['title', 'published_at'])]
class Course extends Model
{
    public function lessons(): HasMany
    {
        return $this->hasMany(Lesson::class);
    }

    #[Scope]
    protected function published(Builder $query): void
    {
        $query->whereNotNull('published_at')->where('published_at', '<=', now());
    }

    protected function casts(): array
    {
        return ['published_at' => 'datetime', 'is_featured' => 'boolean'];
    }
}
// app/Models/Lesson.php
namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['title', 'minutes'])]
class Lesson extends Model
{
    public $timestamps = false;
}
// app/Providers/AppServiceProvider.php
namespace App\Providers;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Model::shouldBeStrict(!$this->app->isProduction());
    }
}
// routes/console.php
use App\Models\Course;
use Illuminate\Database\LazyLoadingViolationException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

Artisan::command('demo', function (): void {
    foreach (['PHP', 'Go', 'Rust'] as $index => $title) {
        $course = Course::create(['title' => $title, 'published_at' => $index < 2 ? '2026-01-01' : null]);
        $course->lessons()->createMany([['title' => '入門', 'minutes' => 30], ['title' => '實作', 'minutes' => 50]]);
    }

    DB::enableQueryLog();
    $courses = Course::published()->with('lessons:id,course_id,title')->orderBy('title')->get();
    $this->line($courses->map(fn (Course $c) => $c->title . '：' . $c->lessons->pluck('title')->join('、'))->join(' / '));
    $this->line('查詢次數 ' . count(DB::getQueryLog()));

    $summary = Course::query()->withCount('lessons')->withSum('lessons', 'minutes')->findOrFail(1);
    $this->line("{$summary->lessons_count} 個單元，共 {$summary->lessons_sum_minutes} 分鐘");

    try {
        Course::all()->first()->lessons->count();
    } catch (LazyLoadingViolationException $error) {
        $this->line('阻止延遲載入：' . $error->relation);
    }
    try {
        Course::create(['title' => 'Java', 'is_featured' => true]);
    } catch (Illuminate\Database\Eloquent\MassAssignmentException) {
        $this->line('is_featured 不可大量指定');
    }
});`,
    out: '$ php artisan demo\nGo：入門、實作 / PHP：入門、實作\n查詢次數 2\n2 個單元，共 80 分鐘\n阻止延遲載入：lessons\nis_featured 不可大量指定',
    walk: ['先執行 php artisan migrate 建立資料表，再執行 php artisan demo。', '兩門課程與全部單元只用 2 次查詢；預載時必須選取外鍵 course_id。', 'shouldBeStrict 在開發時阻止延遲載入、未列出的欄位與讀取不存在的屬性。', 'withCount 與 withSum 由資料庫計算，不需載入單元。', '#[Scope] 標示的方法以 Course::published() 呼叫。'],
    traps: [['Course::create($request->all())', '使用者可寫入未預期的欄位。只傳入 $request->validated()。'], ['count($course->lessons) 只為了取得數量', '載入全部單元。使用 withCount 或 $course->lessons()->count()。']],
    task: ['寫查詢：取得已發布（published scope）的 Course，附上單元數量，依 id 由大到小，每頁 20 筆。', c`Course::query()
    ->published()
    ->withCount('lessons')
    ->orderByDesc('id')
    ->paginate(20);`, ['->published()', "->withCount('lessons')", "->orderByDesc('id')", '->paginate(20)'], '只需要數量時，用 withCount 而不是 with。'],
    taskNoRun: true,
    quiz: ['列出 50 門課程並顯示各自的單元，卻送出 51 次查詢，應如何修正？', ['增加記憶體', '查詢時加上 with("lessons")', '改用 all()', '移除關聯'], 1, '預先載入後固定只需 2 次查詢。'],
    test: { cases: ['已發布課程應連同單元一起取得。', '發布時間剛好為現在、尚未到時間、未設定。', '查詢次數不隨課程數量增加；不可大量指定受保護欄位。'], code: c`<?php

namespace Tests\Feature;

use App\Models\Course;
use Illuminate\Database\Eloquent\MassAssignmentException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

final class CourseModelTest extends TestCase
{
    use RefreshDatabase;

    public function test_published_scope_uses_current_time(): void
    {
        $this->freezeTime();
        Course::create(['title' => 'now', 'published_at' => now()]);
        Course::create(['title' => 'later', 'published_at' => now()->addSecond()]);
        Course::create(['title' => 'draft']);
        $this->assertSame(['now'], Course::published()->pluck('title')->all());
    }

    public function test_query_count_does_not_grow(): void
    {
        $count = function (): int {
            DB::flushQueryLog();
            DB::enableQueryLog();
            Course::with('lessons')->get()->sum(fn (Course $course) => $course->lessons->count());

            return count(DB::getQueryLog());
        };
        Course::create(['title' => 'a'])->lessons()->create(['title' => 'x', 'minutes' => 1]);
        $before = $count();
        foreach (range(1, 10) as $number) {
            Course::create(['title' => "c{$number}"])->lessons()->create(['title' => 'x', 'minutes' => 1]);
        }
        $this->assertSame(2, $before);
        $this->assertSame($before, $count());
    }

    public function test_featured_cannot_be_mass_assigned(): void
    {
        $this->expectException(MassAssignmentException::class);
        Course::create(['title' => 'PHP', 'is_featured' => true]);
    }
}`, debug: '以 ->toRawSql() 查看產生的 SQL，或以 DB::listen 記錄每次查詢與耗時。關聯為空時，檢查外鍵欄位名稱與 select 是否包含外鍵。開發時可安裝 Laravel Debugbar 或 Telescope 查看每個請求的查詢。', quiz: ['為什麼測試要比較 1 筆與 11 筆時的查詢次數？', ['驗證排序', '次數不隨資料增加，才能證明沒有 N+1', '測試新增功能', '檢查索引'], 1, '資料少時 N+1 很難察覺。'] }
  },
  'laravel-security': {
    why: 'Laravel 內建多項防護，但前提是使用正確的寫法。Form Request 在進入 Controller 前完成授權與驗證，不通過時自動回傳 403 或 422。Policy 把對某個 Model 的權限規則集中管理，Controller 以 Gate::authorize 或 $user->can 呼叫。查詢資料時應從使用者的關聯出發，例如 $request->user()->courses()，從源頭限制範圍。\n\nweb 路由自動檢查 CSRF token；Sanctum 為 SPA 提供 Cookie 登入，也能發放可撤銷、可限制能力的 API token。Blade 的 {{ }} 會自動跳脫。登入與寄信等端點應加上 throttle 限流。正式環境務必設定 APP_DEBUG=false，並保護 APP_KEY，因為它用於加密 Cookie 與資料。',
    code: c`// database/migrations/2026_01_01_000000_create_courses_table.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('courses', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained();
            $table->string('title', 50);
            $table->timestamps();
            $table->unique(['user_id', 'title']);
        });
    }
};
// app/Models/Course.php
namespace App\Models;

use App\Policies\CoursePolicy;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\UsePolicy;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['title'])]
#[UsePolicy(CoursePolicy::class)]
class Course extends Model
{
}
// app/Policies/CoursePolicy.php
namespace App\Policies;

use App\Models\Course;
use App\Models\User;
use Illuminate\Auth\Access\Response;

final class CoursePolicy
{
    public function update(User $user, Course $course): Response
    {
        return $course->user_id === $user->id ? Response::allow() : Response::denyAsNotFound();
    }
}
// app/Http/Requests/UpdateCourseRequest.php
namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

final class UpdateCourseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return \Illuminate\Support\Facades\Gate::authorize('update', $this->route('course'))->allowed();
    }

    public function rules(): array
    {
        return ['title' => [
            'required', 'string', 'max:50',
            Rule::unique('courses')->where('user_id', $this->user()->id)->ignore($this->route('course')),
        ]];
    }
}
// app/Http/Controllers/CourseController.php
namespace App\Http\Controllers;

use App\Http\Requests\UpdateCourseRequest;
use App\Models\Course;

final class CourseController extends Controller
{
    public function update(UpdateCourseRequest $request, Course $course): array
    {
        $course->update($request->validated());

        return ['title' => $course->title];
    }
}
// app/Providers/AppServiceProvider.php
namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        RateLimiter::for('api', fn (Request $request) => Limit::perMinute(3)->by($request->user()?->id ?: $request->ip()));
    }
}
// routes/api.php
use App\Http\Controllers\CourseController;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth:sanctum', 'throttle:api'])->group(function (): void {
    Route::patch('/courses/{course}', [CourseController::class, 'update']);
});`,
    out: 'PATCH /api/courses/1 {"title":"PHP"} → 401 {"message":"Unauthenticated."}\n$ php artisan route:list --path=api/courses | tr -s " ." | grep PATCH\n PATCH api/courses/{course} . CourseController@update',
    walk: ['先執行 php artisan install:api，並依提示在 User 加上 HasApiTokens。', '未登入時在 auth:sanctum 就回傳 401，不會執行後續程式。', 'denyAsNotFound 讓他人的課程看起來不存在。', '唯一性以同一位老師為範圍，並排除正在編輯的課程。', 'validated() 只包含規則列出的欄位，多傳的 user_id 會被忽略。'],
    traps: [['Course::find($id)->update(...) 沒有授權', '任何登入者都能修改。加上 Policy，或從使用者關聯查詢。'], ['以 {!! $comment !!} 顯示使用者內容', '造成 XSS。使用 {{ $comment }}。']],
    task: ['寫 Policy 方法 delete(User $user, Course $course): bool：只有擁有者（user_id）可以刪除。', c`public function delete(User $user, Course $course): bool
{
    return $course->user_id === $user->id;
}`, ['public function delete(User $user, Course $course): bool', '$course->user_id === $user->id'], '比較課程的 user_id 與目前使用者的 id。'],
    taskNoRun: true,
    quiz: ['Form Request 的 validated() 會回傳什麼？', ['全部請求資料', '只有通過規則列出的欄位', '錯誤訊息', '目前使用者'], 1, '因此可安全地交給 update 使用。'],
    test: { cases: ['擁有者應能更新自己的課程。', '標題沿用原本名稱、剛好 50 字，以及第 4 次請求觸發限流。', '未登入 401、他人 404、重複標題 422，而且資料不變；不可竄改擁有者。'], code: c`<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

final class UpdateCourseTest extends TestCase
{
    use RefreshDatabase;

    private function course(User $owner, string $title = 'PHP'): Course
    {
        return Course::unguarded(fn () => Course::create(['user_id' => $owner->id, 'title' => $title]));
    }

    public function test_owner_updates_only_allowed_fields(): void
    {
        [$owner, $other] = User::factory()->count(2)->create()->all();
        $course = $this->course($owner);
        Sanctum::actingAs($owner);
        $response = $this->patchJson("/api/courses/{$course->id}", ['title' => 'PHP 8', 'user_id' => $other->id]);
        $response->assertOk();
        $this->assertDatabaseHas('courses', ['id' => $course->id, 'title' => 'PHP 8', 'user_id' => $owner->id]);
    }

    public function test_guest_and_other_users_are_rejected(): void
    {
        $course = $this->course(User::factory()->create());
        $response = $this->patchJson("/api/courses/{$course->id}", ['title' => 'x']);
        $response->assertUnauthorized();
        Sanctum::actingAs(User::factory()->create());
        $response = $this->patchJson("/api/courses/{$course->id}", ['title' => 'x']);
        $response->assertNotFound();
        $this->assertSame('PHP', $course->refresh()->title);
    }

    #[TestWith(['PHP', 200])]
    #[TestWith(['', 422])]
    #[TestWith(['Go', 422])]
    public function test_title_rules(string $title, int $status): void
    {
        $owner = User::factory()->create();
        $course = $this->course($owner);
        $this->course($owner, 'Go');
        Sanctum::actingAs($owner);
        $response = $this->patchJson("/api/courses/{$course->id}", ['title' => $title]);
        $response->assertStatus($status);
    }

    public function test_requests_are_limited(): void
    {
        $owner = User::factory()->create();
        $course = $this->course($owner);
        Sanctum::actingAs($owner);
        foreach ([200, 200, 200, 429] as $status) {
            $response = $this->patchJson("/api/courses/{$course->id}", ['title' => 'PHP']);
            $response->assertStatus($status);
        }
    }
}`, debug: '收到 403 或 404 時，先以 Gate::inspect("update", $course) 查看 Policy 的結果。419 代表 CSRF token 不符，常見原因是 Session 過期或 Cookie 網域設定。401 則確認是否附上 token 與 Accept: application/json。', quiz: ['測試為什麼故意多傳 user_id？', ['讓驗證失敗', '確認使用者無法透過額外欄位變更擁有者', '增加資料', '測試外鍵'], 1, '這就是大量指定漏洞的典型攻擊方式。'] }
  },
  symfony: {
    why: 'Symfony 由可獨立使用的元件組成，Laravel 也使用其中多個。核心流程是 HttpKernel：接收 Request，依路由找到 Controller，把參數解析好後呼叫，最後得到 Response；過程中會觸發事件，讓其他程式介入。\n\n服務容器在部署時就編譯成 PHP 程式，因此設定錯誤能提早發現，執行時也快。autowiring 依建構子型別自動注入；介面有多種實作時，需以設定或 #[Autowire] 指定。#[MapRequestPayload] 可把 JSON 直接轉成 DTO 並驗證，不合格自動回傳 422。服務在同一程序中會重複使用，不應保存與請求相關的狀態。資料庫通常搭配 Doctrine。新專案以 symfony new 建立，bin/console debug:router 與 debug:container 可查看設定。',
    code: c`// public/index.php
declare(strict_types=1);

namespace App;

use Symfony\Bundle\FrameworkBundle\FrameworkBundle;
use Symfony\Bundle\FrameworkBundle\Kernel\MicroKernelTrait;
use Symfony\Component\DependencyInjection\Loader\Configurator\ContainerConfigurator;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\MapRequestPayload;
use Symfony\Component\HttpKernel\Event\ResponseEvent;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Kernel as BaseKernel;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Loader\Configurator\RoutingConfigurator;
use Symfony\Component\Validator\Constraints as Assert;

require_once dirname(__DIR__) . '/vendor/autoload.php';

final readonly class CourseInput
{
    public function __construct(
        #[Assert\NotBlank] #[Assert\Length(max: 50)] public string $title = '',
        #[Assert\Range(min: 1, max: 200)] public int $hours = 0,
    ) {
    }
}

interface CourseCatalog
{
    public function find(int $id): ?string;
}

final readonly class MemoryCatalog implements CourseCatalog
{
    public function find(int $id): ?string
    {
        return [1 => 'PHP', 2 => 'Go'][$id] ?? null;
    }
}

final readonly class CourseController
{
    public function __construct(private CourseCatalog $catalog)
    {
    }

    #[Route('/courses/{id<\d+>}', methods: ['GET'])]
    public function show(int $id): JsonResponse
    {
        return new JsonResponse(['title' => $this->catalog->find($id) ?? throw new NotFoundHttpException('course not found')]);
    }

    #[Route('/courses', methods: ['POST'])]
    public function create(#[MapRequestPayload] CourseInput $input): JsonResponse
    {
        return new JsonResponse($input, 201);
    }
}

#[AsEventListener]
final readonly class SecurityHeaders
{
    public function __invoke(ResponseEvent $event): void
    {
        $event->getResponse()->headers->set('X-Content-Type-Options', 'nosniff');
    }
}

final class Kernel extends BaseKernel
{
    use MicroKernelTrait;

    public function registerBundles(): iterable
    {
        yield new FrameworkBundle();
    }

    protected function configureContainer(ContainerConfigurator $container): void
    {
        $container->extension('framework', ['secret' => 'demo-only', 'validation' => true, 'serializer' => true, 'php_errors' => ['log' => false]]);
        $services = $container->services()->defaults()->autowire()->autoconfigure();
        $services->set(MemoryCatalog::class)->alias(CourseCatalog::class, MemoryCatalog::class);
        $services->set(SecurityHeaders::class);
        $services->set(CourseController::class)->public()->tag('controller.service_arguments');
    }

    protected function configureRoutes(RoutingConfigurator $routes): void
    {
        $routes->import(CourseController::class, 'attribute');
    }

    public function getProjectDir(): string
    {
        return dirname(__DIR__);
    }
}

$kernel = new Kernel('prod', false);
$request = Request::createFromGlobals();
$response = $kernel->handle($request);
if ($response->isClientError()) {
    $response = new JsonResponse(['status' => $response->getStatusCode()], $response->getStatusCode());
}
$response->send();
$kernel->terminate($request, $response);`,
    out: 'GET /courses/1 → 200 {"title":"PHP"}\nGET /courses/9 → 404 {"status":404}\nGET /courses/abc → 404 {"status":404}\nPOST /courses {"title":"Rust","hours":30} → 201 {"title":"Rust","hours":30}\nPOST /courses {"title":"","hours":30} → 422 {"status":422}',
    walk: ['為了方便執行，範例將所有類別放在同一個檔案；實際專案各自放在 src/，設定放在 config/。', 'CourseController 只依賴介面，容器設定決定使用 MemoryCatalog。', '{id<\\d+>} 限制參數為數字，不符合就是 404。', 'CourseInput 未通過驗證時自動回傳 422，不會進入 Controller。', '執行前安裝 symfony/framework-bundle、symfony/validator 與 symfony/serializer。'],
    traps: [['在服務中以屬性保存目前使用者', '長時間執行的程序會把資料帶到下一個請求。需要時再由請求取得。'], ['注入整個容器再自行取用服務', '相依關係隱藏。在建構子宣告需要的介面。']],
    task: ['寫 Controller 方法 health(): JsonResponse：路由為 GET /health，回傳 ["status" => "ok"]。', c`#[Route('/health', methods: ['GET'])]
public function health(): JsonResponse
{
    return new JsonResponse(['status' => 'ok']);
}`, ["#[Route('/health', methods: ['GET'])]", 'public function health(): JsonResponse', "new JsonResponse(['status' => 'ok'])"], '以 Attribute 標示路由，回傳 JsonResponse。'],
    taskNoRun: true,
    quiz: ['Symfony 的 autowiring 依據什麼決定要注入哪個服務？', ['變數名稱的長度', '建構子參數的型別', '檔案順序', '資料庫設定'], 1, '介面有多種實作時，需另外指定使用哪一個。']
  },
  'queues-cache': {
    why: '佇列把寄信、轉檔、匯出等耗時工作移到背景，使用者不必等待。工作可能因程序中斷而再次執行，因此處理程式必須冪等：重複執行不會重複寄信或扣款。失敗時以逐次延長的間隔重試，超過上限則保留供人檢查。\n\n快取把計算或查詢結果暫存，以空間換取時間。困難在於失效：資料更新後要刪除快取，並設定合理期限作為保險。快取鍵必須包含所有會影響結果的條件，例如使用者、語言與版本；遺漏時可能把甲的資料顯示給乙。熱門項目同時失效時，大量請求會一起查詢資料庫，可用鎖讓一個程序重建，其他先使用舊資料。快取故障時系統應仍能運作。',
    code: c`<?php

declare(strict_types=1);

final class Cache
{
    /** @var array<string, array{mixed, int}> */
    private array $items = [];

    public function __construct(public int $now = 0)
    {
    }

    public function remember(string $key, int $seconds, callable $load): mixed
    {
        if (isset($this->items[$key]) && $this->items[$key][1] > $this->now) {
            return $this->items[$key][0];
        }
        $value = $load();
        $this->items[$key] = [$value, $this->now + $seconds];

        return $value;
    }

    public function forget(string $key): void
    {
        unset($this->items[$key]);
    }
}

final class Queue
{
    /** @var list<array{id: string, attempts: int, runAt: int}> */
    private array $jobs = [];
    /** @var list<string> */
    public array $failed = [];

    public function push(string $id): void
    {
        $this->jobs[] = ['id' => $id, 'attempts' => 0, 'runAt' => 0];
    }

    public function work(callable $handler, int $maxAttempts = 3): void
    {
        while ($this->jobs !== []) {
            usort($this->jobs, fn (array $a, array $b): int => $a['runAt'] <=> $b['runAt']);
            $job = array_shift($this->jobs);
            $job['attempts']++;
            try {
                $handler($job['id'], $job['attempts']);
            } catch (RuntimeException $error) {
                if ($job['attempts'] >= $maxAttempts) {
                    $this->failed[] = "{$job['id']}: {$error->getMessage()}";
                    continue;
                }
                $job['runAt'] += 10 ** $job['attempts'];
                $this->jobs[] = $job;
            }
        }
    }
}

$cache = new Cache();
$title = 'PHP';
$queries = 0;
$read = function (int $schoolId) use ($cache, &$title, &$queries): string {
    return $cache->remember("school:{$schoolId}:course:1:v1", 60, function () use (&$title, &$queries): string {
        $queries++;

        return $title;
    });
};
$read(1);
$read(1);
$title = 'PHP 8';
echo $read(1), '（舊資料） ';
$cache->forget('school:1:course:1:v1');
echo $read(1), ' ';
$cache->now = 60;
$read(1);
$read(2);
echo "查詢 {$queries} 次", PHP_EOL;

$sent = [];
$queue = new Queue();
foreach (['mail-1', 'mail-2', 'mail-1', 'mail-3'] as $id) {
    $queue->push($id);
}
$queue->work(function (string $id, int $attempt) use (&$sent): void {
    if (isset($sent[$id])) {
        echo "略過重複的 {$id}", PHP_EOL;

        return;
    }
    if ($id === 'mail-3' || ($id === 'mail-2' && $attempt === 1)) {
        throw new RuntimeException('連線失敗');
    }
    $sent[$id] = $attempt;
});
echo json_encode($sent), ' ', json_encode($queue->failed, JSON_UNESCAPED_UNICODE), PHP_EOL;`,
    out: 'PHP（舊資料） PHP 8 查詢 4 次\n略過重複的 mail-1\n{"mail-1":1,"mail-2":2} ["mail-3: 連線失敗"]',
    walk: ['更新資料後沒有清除快取，就會看到舊內容。', '期限剛好到達（60 秒）時視為過期並重新查詢。', '鍵包含學校編號，不同學校不會共用結果。', 'mail-1 投遞兩次只寄送一次；mail-2 第二次成功；mail-3 三次後移入失敗清單。', '正式環境以 Redis 保存快取與佇列，已寄送的紀錄則存在資料庫。'],
    traps: [['快取鍵只有 "dashboard"', '所有人看到同一份資料。加入使用者或租戶編號。'], ['更新資料庫前就清除快取', '其他請求可能立刻把舊資料寫回。交易提交後再清除。']],
    task: ['寫函式 cacheKey(int $schoolId, string $locale, int $courseId): string，格式為 "school:1:zh-TW:course:7:v1"。', c`function cacheKey(int $schoolId, string $locale, int $courseId): string
{
    return "school:{$schoolId}:{$locale}:course:{$courseId}:v1";
}`, ['school:{$schoolId}', '{$locale}', 'course:{$courseId}', ':v1'], '結尾的版本在資料格式改變時遞增，即可避開舊快取。'],
    quiz: ['為什麼佇列工作必須設計成可重複執行？', ['加快速度', '程序可能在完成後、確認前中斷，工作會再次投遞', '減少記憶體', '避免使用資料庫'], 1, '多數佇列只保證「至少執行一次」。']
  },
  architecture: {
    why: '分層的目的是讓業務規則不受框架與資料庫影響。Domain 放核心規則與物件；Application 以 use case 表達系統能做的事，例如「報名課程」，並定義需要的介面；Infrastructure 以資料庫、郵件服務實作這些介面；最外層的 HTTP 與 CLI 只負責轉換輸入輸出。相依方向一律朝內：核心不可引用 Laravel 或 PDO。\n\n如此規則可在毫秒內測試，同一個 use case 也能由網頁、指令與佇列共用。預期內的失敗（額滿、重複報名）以明確的例外或結果表示，由外層決定 HTTP 狀態碼。分層有成本：簡單的 CRUD 不需要。先從 Controller 搬出複雜規則開始，等到規則多、團隊大時再細分。',
    code: c`<?php

declare(strict_types=1);

// Domain：只有規則，不依賴任何框架
enum EnrollmentError: string
{
    case Full = '課程已額滿';
    case Duplicate = '已經報名過';
    case Closed = '報名已截止';
}

final class EnrollmentRejected extends DomainException
{
    public function __construct(public readonly EnrollmentError $reason)
    {
        parent::__construct($reason->value);
    }
}

final class Course
{
    /** @param list<int> $students */
    public function __construct(
        public readonly int $id,
        private readonly int $capacity,
        private readonly DateTimeImmutable $closesAt,
        private array $students = [],
    ) {
    }

    public function enroll(int $studentId, DateTimeImmutable $now): void
    {
        $error = match (true) {
            $now >= $this->closesAt => EnrollmentError::Closed,
            in_array($studentId, $this->students, true) => EnrollmentError::Duplicate,
            count($this->students) >= $this->capacity => EnrollmentError::Full,
            default => null,
        };
        if ($error !== null) {
            throw new EnrollmentRejected($error);
        }
        $this->students[] = $studentId;
    }

    public function remaining(): int
    {
        return $this->capacity - count($this->students);
    }
}

// Application：流程與需要的介面
interface CourseRepository
{
    public function get(int $id): Course;

    public function save(Course $course): void;
}

interface Notifier
{
    public function enrolled(int $studentId, int $courseId): void;
}

final readonly class EnrollStudent
{
    public function __construct(private CourseRepository $courses, private Notifier $notifier, private Closure $now)
    {
    }

    public function __invoke(int $courseId, int $studentId): int
    {
        $course = $this->courses->get($courseId);
        $course->enroll($studentId, ($this->now)());
        $this->courses->save($course);
        $this->notifier->enrolled($studentId, $courseId);

        return $course->remaining();
    }
}

// Infrastructure：可替換的實作
final class MemoryCourses implements CourseRepository
{
    private array $courses = [];

    public function get(int $id): Course
    {
        return clone ($this->courses[$id] ?? throw new OutOfBoundsException('找不到課程'));
    }

    public function save(Course $course): void
    {
        $this->courses[$course->id] = $course;
    }
}

final class EchoNotifier implements Notifier
{
    public function enrolled(int $studentId, int $courseId): void
    {
        echo "[通知學生 {$studentId}] ";
    }
}

// Delivery：轉換成 HTTP 狀態碼
function respond(EnrollStudent $enroll, int $courseId, int $studentId): string
{
    try {
        return '201 剩餘 ' . $enroll($courseId, $studentId);
    } catch (EnrollmentRejected $error) {
        return "409 {$error->reason->name}：{$error->getMessage()}";
    } catch (OutOfBoundsException $error) {
        return '404 ' . $error->getMessage();
    }
}

$courses = new MemoryCourses();
$courses->save(new Course(1, 2, new DateTimeImmutable('2026-09-01')));
$courses->save(new Course(2, 2, new DateTimeImmutable('2026-08-01')));
$enroll = new EnrollStudent($courses, new EchoNotifier(), fn () => new DateTimeImmutable('2026-08-15'));
foreach ([[1, 7], [1, 7], [1, 8], [1, 9], [2, 7], [3, 7]] as [$courseId, $studentId]) {
    echo respond($enroll, $courseId, $studentId), PHP_EOL;
}`,
    out: '[通知學生 7] 201 剩餘 1\n409 Duplicate：已經報名過\n[通知學生 8] 201 剩餘 0\n409 Full：課程已額滿\n409 Closed：報名已截止\n404 找不到課程',
    walk: ['Course 自己維護報名規則，外部無法跳過檢查。', 'EnrollStudent 只協調流程，不含規則，也不知道 HTTP。', '時間由外部傳入，截止前後的情況都能測試。', '同一個 use case 也能由指令或佇列呼叫。', '正式環境的 Repository 要以交易或版本欄位處理同時報名。'],
    traps: [['把所有規則寫在 Controller', '指令與佇列無法重用，測試也必須經過 HTTP。搬到 use case 與領域物件。'], ['Domain 類別引用 Eloquent Model 或 Request', '相依方向反了。由外層轉換成單純的值。']],
    task: ['寫 final readonly class CancelEnrollment：建構子注入 CourseRepository $courses；__invoke(int $courseId, int $studentId): void 取得課程、呼叫 $course->cancel($studentId)，再儲存。', c`final readonly class CancelEnrollment
{
    public function __construct(private CourseRepository $courses)
    {
    }

    public function __invoke(int $courseId, int $studentId): void
    {
        $course = $this->courses->get($courseId);
        $course->cancel($studentId);
        $this->courses->save($course);
    }
}`, ['private CourseRepository $courses', '$this->courses->get($courseId)', '$course->cancel($studentId)', '$this->courses->save($course)'], '流程為：取得、執行規則、儲存。'],
    taskPre: 'interface CourseRepository\n{\n}\n',
    quiz: ['在分層架構中，哪一層不應引用 PDO 或 Laravel？', ['Infrastructure', 'HTTP Controller', 'Domain', '設定檔'], 2, '核心規則應獨立於框架，才容易測試與長期維護。']
  }
};
