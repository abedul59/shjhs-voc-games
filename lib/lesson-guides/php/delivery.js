import { code as c } from '../code.js';

export default {
  'unit-testing': {
    why: '單元測試快速驗證一小段邏輯，讓你能放心修改程式。每個測試包含準備、執行、檢查三步，只驗證一種行為，名稱說明預期結果。優先測試規則、邊界值與錯誤情況，不要測試框架或私有方法：測試應透過公開介面，內部重構時才不必跟著修改。\n\n以 #[DataProvider] 或 #[TestWith] 用多組資料執行同一個測試。外部相依以替身取代：stub 只提供固定回傳值，mock 另外驗證是否被正確呼叫；優先使用簡單的 stub 或自寫的記憶體版本，過多 mock 會把測試綁死在實作細節上。時間與亂數要由外部傳入。涵蓋率能找出沒測到的地方，但不代表測得好。Pest 建立在 PHPUnit 之上，提供較精簡的寫法。',
    code: c`// src/LateFee.php
declare(strict_types=1);

interface HolidayCalendar
{
    public function isHoliday(DateTimeImmutable $day): bool;
}

final readonly class LateFee
{
    public function __construct(private HolidayCalendar $calendar)
    {
    }

    /** 每個工作天 10 元，上限 50 元。 */
    public function calculate(DateTimeImmutable $due, DateTimeImmutable $returned): int
    {
        $fee = 0;
        for ($day = $due->modify('+1 day'); $day <= $returned; $day = $day->modify('+1 day')) {
            $fee += $this->calendar->isHoliday($day) ? 0 : 10;
        }

        return min($fee, 50);
    }
}
// tests/LateFeeTest.php
declare(strict_types=1);

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../src/LateFee.php';

final class LateFeeTest extends TestCase
{
    public static function returnDates(): array
    {
        return [
            '提早歸還' => ['2026-09-01', 0],
            '當天歸還' => ['2026-09-10', 0],
            '遲一天' => ['2026-09-11', 10],
            '剛好到上限' => ['2026-09-15', 50],
            '超過上限' => ['2026-09-30', 50],
        ];
    }

    #[DataProvider('returnDates')]
    public function testFeeByReturnDate(string $returned, int $expected): void
    {
        $calendar = $this->createStub(HolidayCalendar::class);
        $calendar->method('isHoliday')->willReturn(false);

        $fee = (new LateFee($calendar))->calculate(new DateTimeImmutable('2026-09-10'), new DateTimeImmutable($returned));

        $this->assertSame($expected, $fee);
    }

    public function testHolidaysAreFree(): void
    {
        $calendar = $this->createMock(HolidayCalendar::class);
        $calendar->expects($this->exactly(3))->method('isHoliday')
            ->willReturnCallback(fn (DateTimeImmutable $day): bool => $day->format('N') >= 6);

        $fee = (new LateFee($calendar))->calculate(new DateTimeImmutable('2026-09-10'), new DateTimeImmutable('2026-09-13'));

        $this->assertSame(10, $fee);
    }
}`,
    out: '$ vendor/bin/phpunit --testdox tests | grep -E "✔|✘|^OK"\n ✔ Fee by return date with data set "提早歸還"\n ✔ Fee by return date with data set "當天歸還"\n ✔ Fee by return date with data set "遲一天"\n ✔ Fee by return date with data set "剛好到上限"\n ✔ Fee by return date with data set "超過上限"\n ✔ Holidays are free\nOK (6 tests, 7 assertions)',
    walk: ['先執行 composer require --dev phpunit/phpunit；範例的兩段分別存成對應檔案，開頭加上 <?php。', '五組資料涵蓋提早、當天、遲還與上限前後，失敗時會顯示是哪一組。', '第一個測試只需要固定答案，因此使用 stub。', '第二個測試用 mock 確認剛好檢查 3 天。', '--testdox 把測試名稱整理成可閱讀的規格。'],
    traps: [['一個測試檢查十種行為', '第一個失敗後就看不到其他結果。拆成多個，名稱說明各自的預期。'], ['在測試中重寫一次相同公式來計算預期值', '錯誤會一起重複。直接寫出已知的正確答案。']],
    task: ['寫測試方法 testCalendarIsNotNeeded：建立 HolidayCalendar 的 mock，預期 isHoliday 從未被呼叫；同一天歸還時費用應為 0。', c`public function testCalendarIsNotNeeded(): void
{
    $calendar = $this->createMock(HolidayCalendar::class);
    $calendar->expects($this->never())->method('isHoliday');
    $day = new DateTimeImmutable('2026-09-10');

    $this->assertSame(0, (new LateFee($calendar))->calculate($day, $day));
}`, ['$this->createMock(HolidayCalendar::class)', "$this->never())->method('isHoliday')", '$this->assertSame(0,'], 'expects($this->never()) 表示不應被呼叫。'],
    taskNoRun: true,
    quiz: ['stub 與 mock 的主要差別是什麼？', ['stub 較慢', 'stub 只提供回傳值，mock 還會驗證呼叫情況', 'mock 只能用於資料庫', '沒有差別'], 1, '只需要固定答案時，使用 stub 即可。'],
    test: { alone: true, cases: ['一般分數應得到正確等第。', '每個等第的上下界：59、60、79、80、100。', '超出範圍應拋出例外，並指出錯誤的值。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function grade(int $score): string
{
    return match (true) {
        $score < 0, $score > 100 => throw new OutOfRangeException("invalid score: {$score}"),
        $score >= 80 => 'A',
        $score >= 60 => 'B',
        default => 'F',
    };
}

final class GradeTest extends TestCase
{
    #[TestWith([0, 'F'])]
    #[TestWith([59, 'F'])]
    #[TestWith([60, 'B'])]
    #[TestWith([79, 'B'])]
    #[TestWith([80, 'A'])]
    #[TestWith([100, 'A'])]
    public function testBoundaries(int $score, string $expected): void
    {
        $this->assertSame($expected, grade($score));
    }

    #[TestWith([-1])]
    #[TestWith([101])]
    public function testRejectsOutOfRange(int $score): void
    {
        $this->expectException(OutOfRangeException::class);
        $this->expectExceptionMessage("invalid score: {$score}");
        grade($score);
    }
}`, debug: '以 --filter 測試名稱 只執行一項。測試單獨通過、一起執行卻失敗，代表共用了狀態，可用 --order-by=random 找出來。時好時壞則多半與時間、亂數或外部服務有關。', quiz: ['測試隨機順序執行時才失敗，最可能的原因是什麼？', ['PHPUnit 版本', '測試之間共用了狀態', '斷言太多', '檔案太大'], 1, '每個測試都應自行準備資料。'] }
  },
  'integration-testing': {
    why: '單元測試使用替身，無法發現 SQL 語法錯誤、欄位名稱不符、交易遺漏或路由設定錯誤。整合測試使用真正的資料庫與 HTTP 處理流程，確認各部分能一起運作。數量不必多，涵蓋主要流程、權限與資料限制即可。\n\n每個測試要從已知狀態開始：在 setUp 開始交易、tearDown 還原，速度比重建資料表快很多。若被測程式自己會提交交易，則改為清空資料表或每次建立新的資料庫。測試資料庫應與正式環境使用相同種類，因為 SQLite 與 MySQL 在型別、鎖定與語法上有差異；CI 可用容器啟動。外部服務以本機假伺服器或錄製的回應取代，並另外以少量測試確認真正的介面沒有改變。測試絕不能連到正式資料庫。',
    code: c`// src/app.php
declare(strict_types=1);

/** @return array{int, array} */
function app(PDO $pdo, string $method, string $path, array $body = [], ?int $userId = null): array
{
    if ($path !== '/enrollments' || $method !== 'POST') {
        return [404, ['error' => 'not found']];
    }
    if ($userId === null) {
        return [401, ['error' => 'login required']];
    }
    $courseId = filter_var($body['course_id'] ?? null, FILTER_VALIDATE_INT);
    if ($courseId === false) {
        return [422, ['error' => 'course_id is required']];
    }
    try {
        $pdo->prepare('INSERT INTO enrollments (user_id, course_id) VALUES (?, ?)')->execute([$userId, $courseId]);
    } catch (PDOException $error) {
        return match (true) {
            str_contains($error->getMessage(), 'UNIQUE') => [409, ['error' => 'already enrolled']],
            str_contains($error->getMessage(), 'FOREIGN KEY') => [404, ['error' => 'course not found']],
            default => throw $error,
        };
    }

    return [201, ['id' => (int) $pdo->lastInsertId()]];
}
// tests/DatabaseTestCase.php
declare(strict_types=1);

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/../src/app.php';

abstract class DatabaseTestCase extends TestCase
{
    private static ?PDO $shared = null;
    protected PDO $pdo;

    protected function setUp(): void
    {
        self::$shared ??= self::connect();
        $this->pdo = self::$shared;
        $this->pdo->beginTransaction();
    }

    protected function tearDown(): void
    {
        $this->pdo->rollBack();
    }

    private static function connect(): PDO
    {
        $pdo = new PDO(getenv('TEST_DSN') ?: 'sqlite::memory:');
        $pdo->exec('PRAGMA foreign_keys = ON;
            CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT NOT NULL);
            CREATE TABLE enrollments (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL,
                course_id INTEGER NOT NULL REFERENCES courses (id), UNIQUE (user_id, course_id))');

        return $pdo;
    }
}
// tests/EnrollmentTest.php
declare(strict_types=1);

require_once __DIR__ . '/DatabaseTestCase.php';

final class EnrollmentTest extends DatabaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->pdo->exec("INSERT INTO courses VALUES (1, 'PHP')");
    }

    public function testEnrollsOnce(): void
    {
        $this->assertSame(201, app($this->pdo, 'POST', '/enrollments', ['course_id' => 1], 7)[0]);
        $this->assertSame(409, app($this->pdo, 'POST', '/enrollments', ['course_id' => 1], 7)[0]);
        $this->assertEquals(1, $this->pdo->query('SELECT COUNT(*) FROM enrollments')->fetchColumn());
    }

    public function testEachTestStartsEmpty(): void
    {
        $this->assertEquals(0, $this->pdo->query('SELECT COUNT(*) FROM enrollments')->fetchColumn());
    }

    public function testRejectsGuestAndUnknownCourse(): void
    {
        $this->assertSame(401, app($this->pdo, 'POST', '/enrollments', ['course_id' => 1])[0]);
        $this->assertSame(404, app($this->pdo, 'POST', '/enrollments', ['course_id' => 9], 7)[0]);
        $this->assertSame(422, app($this->pdo, 'POST', '/enrollments', [], 7)[0]);
    }
}`,
    out: '$ vendor/bin/phpunit --testdox tests/EnrollmentTest.php | grep -E "✔|✘|^OK"\n ✔ Enrolls once\n ✔ Each test starts empty\n ✔ Rejects guest and unknown course\nOK (3 tests, 7 assertions)',
    walk: ['409 與 404 來自真正的資料庫限制，使用替身無法驗證這些行為。', '交易在 tearDown 還原，因此第二個測試看不到第一個的資料。', '資料庫結構只建立一次，測試越多越省時。', 'TEST_DSN 讓 CI 改用真正的測試資料庫；換成 MySQL 時，建表語法與錯誤判斷也要對應調整。', '實際專案應直接執行 migration 建立結構，避免兩份定義不同。'],
    traps: [['測試使用 .env 中的一般資料庫', '可能清空開發或正式資料。使用獨立設定，並在啟動時檢查資料庫名稱。'], ['測試依賴前一個測試建立的資料', '單獨執行就會失敗。每個測試自行準備。']],
    task: ['寫 tearDown(): void：如果 $this->pdo 仍在交易中就還原，最後呼叫 parent::tearDown()。', c`protected function tearDown(): void
{
    if ($this->pdo->inTransaction()) {
        $this->pdo->rollBack();
    }
    parent::tearDown();
}`, ['$this->pdo->inTransaction()', '$this->pdo->rollBack()', 'parent::tearDown()'], '沒有交易時呼叫 rollBack 會拋出例外。'],
    taskNoRun: true,
    quiz: ['哪一種問題只有整合測試才容易發現？', ['加法公式錯誤', 'SQL 欄位名稱與資料表不符', '字串格式錯誤', '邊界值判斷錯誤'], 1, '使用替身時不會真正執行 SQL。'],
    test: { alone: true, cases: ['新增後應能從資料庫讀回相同內容。', '沒有資料時為空清單，並依指定順序排列。', '違反唯一限制時應拒絕，且原資料不變。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

final readonly class TagStore
{
    public function __construct(private PDO $pdo)
    {
    }

    public function add(string $name): bool
    {
        $statement = $this->pdo->prepare('INSERT INTO tags (name) VALUES (?) ON CONFLICT (name) DO NOTHING');
        $statement->execute([$name]);

        return $statement->rowCount() === 1;
    }

    /** @return list<string> */
    public function all(): array
    {
        return $this->pdo->query('SELECT name FROM tags ORDER BY name')->fetchAll(PDO::FETCH_COLUMN);
    }
}

final class TagStoreTest extends TestCase
{
    private static PDO $pdo;

    public static function setUpBeforeClass(): void
    {
        self::$pdo = new PDO('sqlite::memory:');
        self::$pdo->exec('CREATE TABLE tags (name TEXT PRIMARY KEY COLLATE NOCASE)');
    }

    protected function setUp(): void
    {
        self::$pdo->beginTransaction();
    }

    protected function tearDown(): void
    {
        self::$pdo->rollBack();
    }

    public function testStoresAndSorts(): void
    {
        $store = new TagStore(self::$pdo);
        $this->assertTrue($store->add('web'));
        $this->assertTrue($store->add('程式'));
        $this->assertTrue($store->add('api'));
        $this->assertSame(['api', 'web', '程式'], $store->all());
    }

    public function testStartsEmpty(): void
    {
        $this->assertSame([], (new TagStore(self::$pdo))->all());
    }

    public function testDuplicateIsIgnored(): void
    {
        $store = new TagStore(self::$pdo);
        $store->add('PHP');
        $this->assertFalse($store->add('php'));
        $this->assertSame(['PHP'], $store->all());
    }
}`, debug: '在 CI 失敗但本機成功時，比對資料庫種類、版本、時區與字元排序設定。資料殘留代表有程式自行提交了交易；失敗時先保留資料庫內容，再直接執行相同 SQL。', quiz: ['為什麼特別測試「一開始是空的」？', ['提高數量', '確認每個測試都已還原，互不影響', '測試速度', '檢查欄位型別'], 1, '隔離失效時，其他測試的結果都不可信。'] }
  },
  'static-analysis': {
    why: '靜態分析不執行程式就能找出問題：呼叫不存在的方法、可能為 null 的值、型別不符與永遠不會執行的程式。PHPStan 分為 0 到 10 級，由低而高逐步提升；舊專案可先產生 baseline 記錄既有問題，只要求新程式通過，再逐步清除。Psalm 是另一個常用選擇，擅長追蹤不可信資料的流向。\n\nPHP 的 array 型別無法說明內容，要以 PHPDoc 補充：list<int> 是連續清單、array<string, int> 是鍵值對應、array{id: int, name: string} 描述固定欄位；@template 可讓函式保留傳入的型別。遇到警告應修正型別或補上檢查，不要用 @var 強行宣告或忽略。格式則交給 PHP-CS-Fixer 或 Pint 自動處理，審查時不必討論縮排。這些檢查都應放進 CI。',
    code: c`# phpstan.neon
parameters:
    level: 10
    paths:
        - src
// src/before.php
declare(strict_types=1);

function findUser(int $id): ?array
{
    return $id === 1 ? ['name' => 'Ada'] : null;
}

function greeting(int $id): string
{
    $user = findUser($id);

    return 'Hi ' . $user['name'];
}

function total(array $prices): int
{
    return array_sum($prices);
}
// fixed/after.php
declare(strict_types=1);

namespace Fixed;

/** @return array{name: string}|null */
function findUser(int $id): ?array
{
    return $id === 1 ? ['name' => 'Ada'] : null;
}

function greeting(int $id): string
{
    $user = findUser($id);

    return $user === null ? 'Hi guest' : 'Hi ' . $user['name'];
}

/** @param list<int> $prices */
function total(array $prices): int
{
    return array_sum($prices);
}

/**
 * @template T
 * @param list<T> $items
 * @param callable(T): bool $matches
 * @return T|null
 */
function first(array $items, callable $matches): mixed
{
    foreach ($items as $item) {
        if ($matches($item)) {
            return $item;
        }
    }

    return null;
}

echo greeting(2), ' ', total([1, 2]), ' ', first([3, 8, 9], fn (int $n): bool => $n > 5) ?? 0, PHP_EOL;`,
    out: '$ vendor/bin/phpstan analyse --no-progress --error-format=raw 2>/dev/null | sed "s#$PWD/##"\nsrc/before.php:5:Function findUser() return type has no value type specified in iterable type array.\nsrc/before.php:14:Binary operation "." between \'Hi \' and mixed results in an error.\nsrc/before.php:14:Offset \'name\' might not exist on array|null.\nsrc/before.php:17:Function total() has parameter $prices with no value type specified in iterable type array.\n$ vendor/bin/phpstan analyse fixed --no-progress --error-format=raw 2>/dev/null && echo 沒有問題\n沒有問題\n$ php fixed/after.php\nHi guest 3 8',
    walk: ['安裝：composer require --dev phpstan/phpstan；設定檔 phpstan.neon 放在專案根目錄。', 'greeting 對找不到的使用者會出錯，PHPStan 在執行前就指出 null 的可能。', '單純的 array 不知道內容，因此加總結果可能不是 int；補上 list<int> 即可確定。', '@template 讓 first 傳入 list<int> 時，回傳型別就是 int 或 null。', '格式檢查：vendor/bin/php-cs-fixer check src --rules=@PER-CS，改用 fix 會直接修正。'],
    traps: [['為了消除警告加上 /** @var User $user */', '只是欺騙工具，null 仍會出錯。改為實際檢查。'], ['第一天就把舊專案設為最高級', '數千個錯誤難以處理。由低級別與 baseline 開始。']],
    task: ['為函式 names(array $users): array 補上 PHPDoc：參數是清單，元素為 array{name: string}，回傳字串清單；內容以 array_column 取得 name。', c`/**
 * @param list<array{name: string}> $users
 * @return list<string>
 */
function names(array $users): array
{
    return array_column($users, 'name');
}`, ['@param list<array{name: string}> $users', '@return list<string>', "array_column($users, 'name')"], 'list 表示索引由 0 開始的連續陣列。'],
    quiz: ['array{id: int, name: string} 描述的是什麼？', ['任意長度的清單', '具有固定欄位與型別的陣列', '一個類別', '兩個參數'], 1, '工具會檢查欄位是否存在以及型別是否正確。'],
    test: { alone: true, cases: ['型別正確的資料應轉換成功。', '空清單、沒有符合的項目。', '外部資料型別錯誤時，執行期也必須拒絕，因為註解不會在執行時檢查。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

/** @return list<int> */
function integerList(mixed $value): array
{
    if (!is_array($value) || !array_is_list($value)) {
        throw new UnexpectedValueException('expected a list');
    }
    foreach ($value as $index => $item) {
        if (!is_int($item)) {
            throw new UnexpectedValueException("item {$index} is not an integer");
        }
    }

    return $value;
}

final class IntegerListTest extends TestCase
{
    #[TestWith([[]])]
    #[TestWith([[1, 2, 3]])]
    #[TestWith([[PHP_INT_MAX, 0, -1]])]
    public function testAcceptsIntegers(array $value): void
    {
        $this->assertSame($value, integerList($value));
    }

    #[TestWith([null, 'expected a list'])]
    #[TestWith([['a' => 1], 'expected a list'])]
    #[TestWith([[1 => 1], 'expected a list'])]
    #[TestWith([[1, '2'], 'item 1 is not an integer'])]
    #[TestWith([[1.0], 'item 0 is not an integer'])]
    public function testRejectsOtherData(mixed $value, string $message): void
    {
        $this->expectException(UnexpectedValueException::class);
        $this->expectExceptionMessage($message);
        integerList($value);
    }
}`, debug: '以 \\PHPStan\\dumpType($value) 查看工具推斷的型別，找出從哪裡開始變成 mixed。結果與預期不同時，先執行 vendor/bin/phpstan clear-result-cache，並確認分析使用的 PHP 版本。', quiz: ['已通過靜態分析，為什麼仍需檢查外部 JSON 的型別？', ['PHPStan 太慢', 'PHPDoc 不會在執行時檢查，外部資料可能是任何內容', 'JSON 沒有數字', '為了排版'], 1, '在系統邊界驗證後，內部才能信任這些型別。'] }
  },
  security: {
    why: '安全的核心是：不信任任何外部資料，並在使用的地方採取對應防護。SQL 使用佔位符、HTML 輸出跳脫、檔案路徑限制在固定資料夾、每筆資料檢查權限。除此之外，還有幾項容易忽略：\n\nSSRF 是讓伺服器代為連線到使用者提供的網址，攻擊者可藉此讀取內部服務，因此要限制 HTTPS、檢查解析後的 IP，並把連線固定在已檢查的 IP。開放式轉址會被用來製作釣魚連結，只允許站內路徑。unserialize 處理外部資料可能執行任意程式，改用 JSON。執行外部指令時以陣列傳遞參數，不經過 shell。\n\n機密由環境或密鑰服務提供，不寫進程式與紀錄；外洩時應立即更換。CI 執行 composer audit 檢查已知漏洞。',
    code: c`<?php

declare(strict_types=1);

final readonly class OutboundUrl
{
    /** @param Closure(string): list<string> $resolve 主機名稱 => IP 清單 */
    public function __construct(private Closure $resolve)
    {
    }

    /** @return array{url: string, pin: string} 供 CURLOPT_RESOLVE 固定連線位址 */
    public function check(string $url): array
    {
        $parts = parse_url($url);
        $host = $parts['host'] ?? '';
        if (($parts['scheme'] ?? '') !== 'https' || $host === '' || isset($parts['user']) || ($parts['port'] ?? 443) !== 443) {
            throw new InvalidArgumentException('網址格式不允許');
        }
        $addresses = ($this->resolve)($host);
        foreach ($addresses as $ip) {
            if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE) === false) {
                throw new InvalidArgumentException('不可連線到內部位址');
            }
        }

        return $addresses === []
            ? throw new InvalidArgumentException('找不到主機')
            : ['url' => $url, 'pin' => "{$host}:443:{$addresses[0]}"];
    }
}

function safeRedirect(string $target, string $fallback = '/'): string
{
    return preg_match('#^/(?![/\\\\])[\w\-./?=&%]*\z#', $target) === 1 ? $target : $fallback;
}

/** @return array{int, string} */
function run(string ...$command): array
{
    $process = proc_open($command, [1 => ['pipe', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
    $output = (string) stream_get_contents($pipes[1]);

    return [proc_close($process), trim($output)];
}

$dns = ['api.example.com' => ['93.184.215.14'], 'evil.example.com' => ['169.254.169.254'], 'mixed.example.com' => ['93.184.215.14', '10.0.0.5']];
$checker = new OutboundUrl(fn (string $host): array => $dns[$host] ?? []);
foreach (['https://api.example.com/v1', 'http://api.example.com', 'https://evil.example.com', 'https://mixed.example.com', 'https://a@api.example.com', 'file:///etc/passwd'] as $url) {
    try {
        $pin = $checker->check($url)['pin'];
        echo '允許，固定為 ', $pin, PHP_EOL;
    } catch (InvalidArgumentException $error) {
        echo $error->getMessage(), '：', $url, PHP_EOL;
    }
}
foreach (['/courses?page=2', 'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)'] as $target) {
    echo safeRedirect($target), ' ';
}
echo PHP_EOL, run('echo', 'a; rm -rf /')[1], PHP_EOL;`,
    out: '允許，固定為 api.example.com:443:93.184.215.14\n網址格式不允許：http://api.example.com\n不可連線到內部位址：https://evil.example.com\n不可連線到內部位址：https://mixed.example.com\n網址格式不允許：https://a@api.example.com\n網址格式不允許：file:///etc/passwd\n/courses?page=2 / / / / \na; rm -rf /',
    walk: ['169.254.169.254 是雲端主機的內部資訊服務，常是 SSRF 的目標。', '只要有任何一個 IP 屬於內部位址就拒絕。', 'pin 傳給 CURLOPT_RESOLVE，避免檢查後 DNS 改變；同時要關閉自動轉址，或對每次轉址重新檢查。', '// 與 /\\ 開頭在瀏覽器中會被當成其他網站。', 'proc_open 以陣列傳入參數時不經過 shell，分號只是普通文字。'],
    traps: [['shell_exec("convert $file")', '檔名可夾帶其他指令。使用 proc_open 陣列或 Symfony Process。'], ['以 md5(uniqid()) 產生重設密碼的 token', '可以預測。使用 bin2hex(random_bytes(32))，並設定期限。']],
    task: ['寫函式 isPublicHttps(string $url, string $ip): bool：網址協定必須是 https，且 IP 必須是公開位址（FILTER_FLAG_GLOBAL_RANGE）。', c`function isPublicHttps(string $url, string $ip): bool
{
    return parse_url($url, PHP_URL_SCHEME) === 'https'
        && filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE) !== false;
}`, ["parse_url($url, PHP_URL_SCHEME) === 'https'", 'FILTER_VALIDATE_IP', 'FILTER_FLAG_GLOBAL_RANGE', '!== false'], 'filter_var 失敗時回傳 false。'],
    quiz: ['系統允許使用者輸入網址來抓取預覽圖，最需要防範什麼？', ['CSRF', 'SSRF：讓伺服器連到內部服務', 'Session fixation', '時區錯誤'], 1, '必須檢查解析後的 IP，而不只是網址文字。'],
    test: { cases: ['公開的 HTTPS 網址應允許。', '明確寫出 443 連接埠；有多個 IP 時每個都要檢查。', '內部 IPv4、IPv6、其他協定、帳號資訊與查無主機都要拒絕。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function isAllowed(string $url, array $addresses): bool
{
    $parts = parse_url($url);
    if (!is_array($parts) || ($parts['scheme'] ?? '') !== 'https' || isset($parts['user']) || ($parts['port'] ?? 443) !== 443) {
        return false;
    }

    return $addresses !== [] && array_all(
        $addresses,
        fn (string $ip): bool => filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE) !== false,
    );
}

if (!function_exists('array_all')) { // PHP 8.4 起內建
    function array_all(array $array, callable $callback): bool
    {
        return count(array_filter($array, $callback)) === count($array);
    }
}

final class OutboundUrlTest extends TestCase
{
    #[TestWith(['https://example.com/a', ['93.184.215.14'], true])]
    #[TestWith(['https://example.com:443/', ['93.184.215.14', '2606:4700::1111'], true])]
    #[TestWith(['https://example.com:8080/', ['93.184.215.14'], false])]
    #[TestWith(['http://example.com', ['93.184.215.14'], false])]
    #[TestWith(['ftp://example.com', ['93.184.215.14'], false])]
    #[TestWith(['https://a:b@example.com', ['93.184.215.14'], false])]
    #[TestWith(['https://example.com', [], false])]
    #[TestWith(['not a url', ['93.184.215.14'], false])]
    public function testUrlRules(string $url, array $addresses, bool $allowed): void
    {
        $this->assertSame($allowed, isAllowed($url, $addresses));
    }

    #[TestWith(['127.0.0.1'])]
    #[TestWith(['10.0.0.1'])]
    #[TestWith(['172.16.0.1'])]
    #[TestWith(['192.168.1.1'])]
    #[TestWith(['169.254.169.254'])]
    #[TestWith(['0.0.0.0'])]
    #[TestWith(['::1'])]
    #[TestWith(['fd00::1'])]
    #[TestWith(['::ffff:127.0.0.1'])]
    public function testInternalAddressIsNeverAllowed(string $ip): void
    {
        $this->assertFalse(isAllowed('https://example.com', [$ip]));
        $this->assertFalse(isAllowed('https://example.com', ['93.184.215.14', $ip]));
    }
}`, debug: '發現漏洞時，先寫出能重現的測試再修正，並搜尋相同寫法。已外洩的金鑰即使從 Git 刪除也必須更換。以 composer audit 查看套件漏洞，再用 composer why 找出是誰引入。', quiz: ['為什麼測試要混合公開與內部 IP？', ['測試速度', '一個主機可能解析出多個位址，只檢查第一個會被繞過', '測試 IPv6', '避免快取'], 1, '所有位址都必須通過檢查。'] }
  },
  performance: {
    why: '最佳化要先測量：找出真正耗時的地方，改一項，再次測量。多數網站的瓶頸是資料庫查詢與外部服務，而不是 PHP 運算，因此先檢查 N+1、缺少索引與可合併的呼叫。使用 hrtime(true) 計時，用 Excimer、Xdebug 或 Blackfire 產生火焰圖；看 p95 與 p99，而不只是平均值。\n\nOPcache 把編譯結果保存在記憶體，正式環境一定要啟用；設定 validate_timestamps=0 可省去檢查檔案，但部署後必須重新載入 PHP-FPM。JIT 對運算密集的程式有幫助，對一般網站效果有限。PHP-FPM 的程序數以可用記憶體除以單一程序用量估算，過多會耗盡記憶體。程式層面則以雜湊查找取代重複搜尋，以 generator 處理大量資料。',
    code: c`<?php

declare(strict_types=1);

final class CountingPdo
{
    public int $queries = 0;

    public function __construct(private readonly PDO $pdo)
    {
    }

    public function all(string $sql, array $parameters = []): array
    {
        $this->queries++;
        $statement = $this->pdo->prepare($sql);
        $statement->execute($parameters);

        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }
}

function percentile(array $values, int $percent): int
{
    sort($values);

    return $values[max(0, (int) ceil(count($values) * $percent / 100) - 1)];
}

$pdo = new PDO('sqlite::memory:');
$pdo->exec('CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT); CREATE TABLE lessons (id INTEGER PRIMARY KEY, course_id INTEGER, title TEXT)');
for ($id = 1; $id <= 50; $id++) {
    $pdo->exec("INSERT INTO courses VALUES ({$id}, 'c{$id}'); INSERT INTO lessons (course_id, title) VALUES ({$id}, 'a'), ({$id}, 'b')");
}

$slow = new CountingPdo($pdo);
$first = [];
foreach ($slow->all('SELECT id FROM courses') as $course) {
    $first[$course['id']] = array_column($slow->all('SELECT title FROM lessons WHERE course_id = ? ORDER BY id', [$course['id']]), 'title');
}
$fast = new CountingPdo($pdo);
$second = [];
foreach ($fast->all('SELECT c.id, l.title FROM courses c JOIN lessons l ON l.course_id = c.id ORDER BY c.id, l.id') as $row) {
    $second[$row['id']][] = $row['title'];
}
echo "N+1 {$slow->queries} 次，合併後 {$fast->queries} 次，結果", $first === $second ? '相同' : '不同', PHP_EOL;

$plan = fn (): string => $pdo->query('EXPLAIN QUERY PLAN SELECT * FROM lessons WHERE course_id = 7')->fetchColumn(3);
echo $plan();
$pdo->exec('CREATE INDEX lessons_course ON lessons (course_id)');
echo ' → ', $plan(), PHP_EOL;

$ids = range(1, 20_000);
$start = hrtime(true);
for ($n = 0; $n < 500; $n++) {
    in_array(20_000, $ids, true);
}
$search = hrtime(true) - $start;
$lookup = array_flip($ids);
$start = hrtime(true);
for ($n = 0; $n < 500; $n++) {
    isset($lookup[20_000]);
}
echo '雜湊查找快 10 倍以上：', $search > 10 * (hrtime(true) - $start) ? '是' : '否', PHP_EOL;

$milliseconds = [...array_fill(0, 94, 20), ...array_fill(0, 6, 900)];
echo '平均 ', array_sum($milliseconds) / 100, '，p50 ', percentile($milliseconds, 50), '，p95 ', percentile($milliseconds, 95), PHP_EOL;`,
    out: 'N+1 51 次，合併後 1 次，結果相同\nSCAN lessons → SEARCH lessons USING INDEX lessons_course (course_id=?)\n雜湊查找快 10 倍以上：是\n平均 72.8，p50 20，p95 900',
    walk: ['兩種寫法結果相同，查詢由 51 次降為 1 次。', '建立索引後，查詢計畫由 SCAN（全表掃描）變成 SEARCH。', 'in_array 每次由頭找起，isset 直接定位。', '平均只有數十毫秒，但 p95 顯示有一部分使用者等了 900 毫秒。', '最佳化後要確認結果不變，並以接近正式環境的資料量測試。'],
    traps: [['沒有測量就改寫成較難讀的程式', '可能毫無改善。先以 profiler 找出瓶頸。'], ['validate_timestamps=0 但部署後未重新載入', '仍執行舊程式。部署流程要 reload php-fpm。']],
    task: ['寫函式 indexById(array $rows): array，回傳以每列 id 為鍵的陣列，之後可用 isset 快速查找。', c`function indexById(array $rows): array
{
    return array_column($rows, null, 'id');
}`, ['array_column($rows, null, ', "'id')"], 'array_column 第二個參數為 null 時會保留整列。'],
    quiz: ['平均回應時間很低，使用者仍抱怨很慢，應查看什麼？', ['程式行數', 'p95 與 p99', '檔案大小', 'PHP 版本號'], 1, '少數很慢的請求會被平均值掩蓋。']
  },
  observability: {
    why: '系統上線後，要能從外部資料判斷內部發生什麼事。紀錄（log）說明單一事件的細節；指標（metric）是可加總的數字，適合圖表與警示；追蹤（trace）顯示一個請求在各服務花費的時間。三者以相同的編號串連，才能從警示一路找到原因。\n\n紀錄使用一行一筆的 JSON，訊息固定，變動的資料放在 context，方便搜尋與統計。等級要有意義：error 代表需要處理，warning 需留意，info 記錄重要事件。密碼、token、Cookie 與個資必須在寫入前遮蔽。指標的標籤只使用種類有限的值，例如路由樣式，不可放使用者編號，否則數量會爆增。警示以使用者感受到的症狀為主，例如錯誤率與延遲。PHP 一般使用 Monolog 與 OpenTelemetry。',
    code: c`<?php

declare(strict_types=1);

final readonly class JsonLogger
{
    private const array SECRETS = ['password', 'token', 'authorization', 'cookie'];

    /** @param array<string, scalar> $context 每筆都附加的資料 */
    public function __construct(private Closure $write, private Closure $now, private array $context = [])
    {
    }

    public function with(array $context): self
    {
        return new self($this->write, $this->now, [...$this->context, ...$context]);
    }

    public function log(string $level, string $message, array $context = []): void
    {
        ($this->write)(json_encode([
            'time' => ($this->now)(), 'level' => $level, 'message' => $message, ...$this->context, ...self::redact($context),
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE));
    }

    private static function redact(array $values): array
    {
        foreach ($values as $key => $value) {
            $values[$key] = match (true) {
                in_array(strtolower((string) $key), self::SECRETS, true) => '[已遮蔽]',
                is_array($value) => self::redact($value),
                $value instanceof Throwable => ['type' => $value::class, 'message' => $value->getMessage(), 'line' => $value->getLine()],
                default => $value,
            };
        }

        return $values;
    }
}

final class Metrics
{
    /** @var array<string, int> */
    private array $counters = [];
    /** @var array<string, list<int>> */
    private array $durations = [];

    public function record(string $route, int $status, int $milliseconds): void
    {
        $group = intdiv($status, 100) . 'xx';
        $this->counters["requests{route=\"{$route}\",status=\"{$group}\"}"] = ($this->counters["requests{route=\"{$route}\",status=\"{$group}\"}"] ?? 0) + 1;
        $this->durations[$route][] = $milliseconds;
    }

    public function report(): string
    {
        $lines = [];
        foreach ($this->counters as $name => $count) {
            $lines[] = "{$name} {$count}";
        }
        foreach ($this->durations as $route => $values) {
            $lines[] = "duration_max{route=\"{$route}\"} " . max($values);
        }

        return implode(PHP_EOL, $lines);
    }
}

$logger = new JsonLogger(fn (string $line) => print($line . PHP_EOL), fn (): string => '2026-09-01T08:00:00Z');
$metrics = new Metrics();
foreach ([[7, 201, 35], [8, 500, 900]] as $index => [$studentId, $status, $milliseconds]) {
    $request = $logger->with(['trace_id' => 'trace-' . ($index + 1)]);
    $request->log('info', 'enrollment requested', ['student_id' => $studentId, 'headers' => ['Authorization' => 'Bearer abc']]);
    if ($status === 500) {
        $request->log('error', 'enrollment failed', ['error' => new RuntimeException('database timeout')]);
    }
    $metrics->record('/courses/{id}/enroll', $status, $milliseconds);
}
echo $metrics->report(), PHP_EOL;`,
    out: '{"time":"2026-09-01T08:00:00Z","level":"info","message":"enrollment requested","trace_id":"trace-1","student_id":7,"headers":{"Authorization":"[已遮蔽]"}}\n{"time":"2026-09-01T08:00:00Z","level":"info","message":"enrollment requested","trace_id":"trace-2","student_id":8,"headers":{"Authorization":"[已遮蔽]"}}\n{"time":"2026-09-01T08:00:00Z","level":"error","message":"enrollment failed","trace_id":"trace-2","error":{"type":"RuntimeException","message":"database timeout","line":75}}\nrequests{route="/courses/{id}/enroll",status="2xx"} 1\nrequests{route="/courses/{id}/enroll",status="5xx"} 1\nduration_max{route="/courses/{id}/enroll"} 900',
    walk: ['with 建立帶有 trace_id 的紀錄器，之後每筆都會附上。', '巢狀陣列中的 Authorization 也會遮蔽。', '訊息固定為 enrollment failed，便於統計次數。', '指標標籤使用路由樣式 /courses/{id}/enroll，而不是實際網址。', '實際專案以 Monolog 的 JsonFormatter 與 Processor 達成相同效果，指標則由監控系統收集。'],
    traps: [['$logger->error("使用者 $id 付款失敗")', '每筆訊息都不同，無法統計。訊息固定，編號放進 context。'], ['記錄完整請求內容', '會留下密碼與個資。只記錄需要的欄位並遮蔽。']],
    task: ['寫函式 redact(array $data): array：把鍵為 password 或 token（不分大小寫）的值換成 "***"，只處理第一層。', c`function redact(array $data): array
{
    foreach ($data as $key => $value) {
        if (in_array(strtolower((string) $key), ['password', 'token'], true)) {
            $data[$key] = '***';
        }
    }

    return $data;
}`, ['strtolower((string) $key)', "['password', 'token'], true)", "'***'"], '鍵可能是整數，因此先轉成字串。'],
    quiz: ['為什麼不可用使用者編號作為指標標籤？', ['編號太長', '每個值都會產生一組新的時間序列，數量失控', '會洩漏密碼', '指標不支援數字'], 1, '個別使用者的資訊應放在紀錄或追蹤中。']
  },
  'cli-project': {
    why: '這個專案完成一個可安裝的命令列任務管理器，練習 Composer 自動載入、清楚分層與可靠的檔案處理。核心類別 TaskList 只處理規則；TaskStore 負責讀寫 JSON；App 解析參數並決定輸出與離開碼；bin/tasks 是最薄的進入點。因此除了進入點，其餘都能在測試中直接執行。\n\n命令列程式的約定是：正常結果寫到標準輸出，錯誤寫到標準錯誤，成功離開碼為 0，使用方式錯誤常用 2，其他失敗為 1，這樣才能與其他指令組合。寫檔採用「先寫暫存檔再改名」，中途中斷時不會留下損壞的檔案；同時執行時以檔案鎖避免互相覆蓋。發布套件時，在 composer.json 的 bin 欄位列出指令。',
    code: c`// composer.json
{
    "name": "academy/tasks",
    "type": "project",
    "require": { "php": "^8.3" },
    "autoload": { "psr-4": { "Tasks\\": "src/" } },
    "bin": ["bin/tasks"]
}
// src/TaskList.php
declare(strict_types=1);

namespace Tasks;

use InvalidArgumentException;

final class TaskList
{
    /** @param array<int, array{title: string, done: bool}> $tasks */
    public function __construct(private array $tasks = [])
    {
    }

    public function add(string $title): int
    {
        $title = trim($title);
        if ($title === '' || mb_strlen($title) > 100) {
            throw new InvalidArgumentException('標題須為 1 到 100 個字');
        }
        $id = $this->tasks === [] ? 1 : max(array_keys($this->tasks)) + 1;
        $this->tasks[$id] = ['title' => $title, 'done' => false];

        return $id;
    }

    public function complete(int $id): void
    {
        if (!isset($this->tasks[$id])) {
            throw new InvalidArgumentException("找不到任務 {$id}");
        }
        $this->tasks[$id]['done'] = true;
    }

    /** @return array<int, array{title: string, done: bool}> */
    public function all(bool $pendingOnly = false): array
    {
        return $pendingOnly ? array_filter($this->tasks, fn (array $task): bool => !$task['done']) : $this->tasks;
    }
}
// src/TaskStore.php
declare(strict_types=1);

namespace Tasks;

use RuntimeException;

final readonly class TaskStore
{
    public function __construct(private string $path)
    {
    }

    /** 在鎖定期間讀取、執行並寫回；發生例外時不寫入。 */
    public function update(callable $change): mixed
    {
        $lock = fopen($this->path . '.lock', 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            throw new RuntimeException('無法鎖定資料檔');
        }
        try {
            $tasks = $this->load();
            $result = $change($tasks);
            $temporary = $this->path . '.tmp';
            $json = json_encode($tasks->all(), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_FORCE_OBJECT);
            if (file_put_contents($temporary, $json) !== strlen($json) || !rename($temporary, $this->path)) {
                throw new RuntimeException('無法寫入資料檔');
            }

            return $result;
        } finally {
            fclose($lock);
        }
    }

    public function load(): TaskList
    {
        if (!is_file($this->path)) {
            return new TaskList();
        }
        $data = json_decode((string) file_get_contents($this->path), true);

        return is_array($data) ? new TaskList($data) : throw new RuntimeException('資料檔已損壞，請由備份還原');
    }
}
// src/App.php
declare(strict_types=1);

namespace Tasks;

use Closure;
use InvalidArgumentException;
use RuntimeException;

final readonly class App
{
    private const string HELP = '用法：tasks add 標題 | done 編號 | list [--pending]';

    public function __construct(private TaskStore $store, private Closure $out, private Closure $err)
    {
    }

    /** @param list<string> $arguments */
    public function run(array $arguments): int
    {
        try {
            return match ([$arguments[0] ?? '', count($arguments)]) {
                ['add', 2] => $this->add($arguments[1]),
                ['done', 2] => $this->done($arguments[1]),
                ['list', 1] => $this->list(false),
                ['list', 2] => $arguments[1] === '--pending' ? $this->list(true) : $this->usage(),
                default => $this->usage(),
            };
        } catch (InvalidArgumentException | RuntimeException $error) {
            ($this->err)('錯誤：' . $error->getMessage());

            return 1;
        }
    }

    private function add(string $title): int
    {
        $id = $this->store->update(fn (TaskList $tasks): int => $tasks->add($title));
        ($this->out)("已新增 {$id}");

        return 0;
    }

    private function done(string $id): int
    {
        if (!ctype_digit($id)) {
            return $this->usage();
        }
        $this->store->update(fn (TaskList $tasks) => $tasks->complete((int) $id));
        ($this->out)("已完成 {$id}");

        return 0;
    }

    private function list(bool $pendingOnly): int
    {
        foreach ($this->store->load()->all($pendingOnly) as $id => $task) {
            ($this->out)(sprintf('%d [%s] %s', $id, $task['done'] ? 'x' : ' ', $task['title']));
        }

        return 0;
    }

    private function usage(): int
    {
        ($this->err)(self::HELP);

        return 2;
    }
}
// bin/tasks
declare(strict_types=1);

use Tasks\App;
use Tasks\TaskStore;

require $_composer_autoload_path ?? __DIR__ . '/../vendor/autoload.php';

$app = new App(
    new TaskStore(getenv('TASKS_FILE') ?: 'tasks.json'),
    fn (string $line) => fwrite(STDOUT, $line . PHP_EOL),
    fn (string $line) => fwrite(STDERR, $line . PHP_EOL),
);
exit($app->run(array_slice($argv, 1)));`,
    out: '$ php bin/tasks add "寫測試"\n已新增 1\n$ php bin/tasks add "部署"\n已新增 2\n$ php bin/tasks done 1\n已完成 1\n$ php bin/tasks list\n1 [x] 寫測試\n2 [ ] 部署\n$ php bin/tasks list --pending\n2 [ ] 部署\n$ php bin/tasks done 9; echo "離開碼 $?"\n錯誤：找不到任務 9\n離開碼 1\n$ php bin/tasks; echo "離開碼 $?"\n用法：tasks add 標題 | done 編號 | list [--pending]\n離開碼 2\n$ echo "{bad" > tasks.json; php bin/tasks list\n錯誤：資料檔已損壞，請由備份還原',
    walk: ['建立檔案後執行 composer dump-autoload 產生自動載入檔。', '想直接輸入 bin/tasks 執行，可在檔案第一行加上 #!/usr/bin/env php，並執行 chmod +x bin/tasks。', 'match 同時比對指令名稱與參數數量，多餘或缺少參數都顯示用法。', '損壞的檔案不會被當成空清單，因此不會覆蓋原資料。', '輸出方式由外部傳入，測試時可收集到陣列。'],
    traps: [['錯誤訊息用 echo 且離開碼為 0', '其他程式無法得知失敗。寫到 STDERR 並回傳非 0。'], ['讀取與寫入分開鎖定', '兩個程序仍可能互相覆蓋。整個讀改寫過程使用同一個鎖。']],
    task: ['為 TaskList 新增方法 remove(int $id): void：不存在時拋出 InvalidArgumentException，否則移除。', c`public function remove(int $id): void
{
    if (!isset($this->tasks[$id])) {
        throw new InvalidArgumentException("找不到任務 {$id}");
    }
    unset($this->tasks[$id]);
}`, ['!isset($this->tasks[$id])', 'throw new InvalidArgumentException(', 'unset($this->tasks[$id])'], '先檢查是否存在，再使用 unset。'],
    taskNoRun: true,
    quiz: ['為什麼先寫入暫存檔，再改名成正式檔案？', ['檔案較小', '寫入中途中斷時，原本的檔案仍然完整', '自動加密', '避免使用鎖'], 1, '同一個檔案系統內的改名是一次完成的動作。'],
    test: { cases: ['新增、完成與列出應正確運作，並能重新讀取。', '標題 100 字、移除空白，以及只列出未完成。', '用法錯誤為 2、找不到任務為 1；檔案損壞時不可覆蓋。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;
use Tasks\App;
use Tasks\TaskStore;

final class AppTest extends TestCase
{
    private string $path;
    /** @var list<string> */
    private array $out = [];
    /** @var list<string> */
    private array $err = [];

    protected function setUp(): void
    {
        $this->path = sys_get_temp_dir() . '/tasks-' . bin2hex(random_bytes(6)) . '.json';
    }

    protected function tearDown(): void
    {
        array_map(unlink(...), glob($this->path . '*'));
    }

    private function run_(string ...$arguments): int
    {
        $app = new App(
            new TaskStore($this->path),
            function (string $line): void {
                $this->out[] = $line;
            },
            function (string $line): void {
                $this->err[] = $line;
            },
        );

        return $app->run(array_values($arguments));
    }

    public function testAddCompleteAndList(): void
    {
        $this->run_('add', ' 寫測試 ');
        $this->run_('add', '部署');
        $this->assertSame(0, $this->run_('done', '1'));
        $this->out = [];
        $this->run_('list');
        $this->run_('list', '--pending');
        $this->assertSame(['1 [x] 寫測試', '2 [ ] 部署', '2 [ ] 部署'], $this->out);
    }

    #[TestWith([1, 0])]
    #[TestWith([100, 0])]
    #[TestWith([0, 1])]
    #[TestWith([101, 1])]
    public function testTitleLength(int $length, int $exitCode): void
    {
        $this->assertSame($exitCode, $this->run_('add', str_repeat('課', $length)));
    }

    #[TestWith([[], 2])]
    #[TestWith([['add'], 2])]
    #[TestWith([['done', 'x'], 2])]
    #[TestWith([['list', '--all'], 2])]
    #[TestWith([['done', '9'], 1])]
    public function testFailuresGoToErrorOutput(array $arguments, int $exitCode): void
    {
        $this->assertSame($exitCode, $this->run_(...$arguments));
        $this->assertSame([], $this->out);
        $this->assertCount(1, $this->err);
    }

    public function testDamagedFileIsKept(): void
    {
        file_put_contents($this->path, '{bad');
        $this->assertSame(1, $this->run_('add', '新任務'));
        $this->assertSame('{bad', file_get_contents($this->path));
    }
}`, debug: '以 echo $? 查看離開碼，以 2>/dev/null 確認錯誤是否真的寫到標準錯誤。找不到類別時重新執行 composer dump-autoload，並檢查命名空間與資料夾大小寫。', quiz: ['為什麼要測試損壞的資料檔？', ['確認能自動修復', '若被當成空清單，下一次儲存就會清除所有資料', '測試讀取速度', '檢查檔名'], 1, '無法讀取時應停止，而不是以空資料繼續。'] }
  },
  'native-api-project': {
    why: '這個專案不使用框架，完成一個具有驗證、分頁、授權與一致錯誤格式的課程 API，藉此了解框架替你處理了哪些事。請求流程是：public/index.php 建立相依物件並送出回應；Api 負責路由、身分與輸入驗證；CourseRepository 只處理 SQL。Api 是「輸入陣列、輸出狀態碼與資料」的物件，因此不需要啟動網站就能測試。\n\n設計重點包括：token 只儲存雜湊值、寫入者由 token 決定而非請求內容、分頁使用游標並限制筆數、名稱重複由唯一索引把關、未預期的錯誤只回傳通用訊息並附上編號供查詢。正式環境要由 Nginx 與 PHP-FPM 提供服務、使用 HTTPS、設定請求大小與次數限制。需求持續增加時，應改用成熟框架。',
    code: c`// composer.json
{
    "autoload": { "psr-4": { "Api\\": "src/" } }
}
// src/HttpError.php
declare(strict_types=1);

namespace Api;

final class HttpError extends \Exception
{
    /** @param array<string, string> $fields */
    public function __construct(public readonly int $status, string $message, public readonly array $fields = [])
    {
        parent::__construct($message);
    }
}
// src/CourseRepository.php
declare(strict_types=1);

namespace Api;

use PDO;
use PDOException;

final readonly class CourseRepository
{
    public function __construct(private PDO $pdo)
    {
    }

    public static function migrate(PDO $pdo): void
    {
        $pdo->exec('CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE);
            CREATE TABLE IF NOT EXISTS courses (id INTEGER PRIMARY KEY, owner_id INTEGER NOT NULL REFERENCES users (id), title TEXT NOT NULL UNIQUE)');
    }

    public function userIdByToken(string $token): ?int
    {
        $statement = $this->pdo->prepare('SELECT id FROM users WHERE token_hash = ?');
        $statement->execute([hash('sha256', $token)]);
        $id = $statement->fetchColumn();

        return $id === false ? null : (int) $id;
    }

    /** @return list<array{id: int, title: string}> */
    public function page(int $after, int $limit): array
    {
        $statement = $this->pdo->prepare('SELECT id, title FROM courses WHERE id > :after ORDER BY id LIMIT :limit');
        $statement->bindValue('after', $after, PDO::PARAM_INT);
        $statement->bindValue('limit', $limit, PDO::PARAM_INT);
        $statement->execute();

        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }

    public function create(int $ownerId, string $title): int
    {
        try {
            $this->pdo->prepare('INSERT INTO courses (owner_id, title) VALUES (?, ?)')->execute([$ownerId, $title]);
        } catch (PDOException $error) {
            throw $error->getCode() === '23000' ? new HttpError(409, '課程名稱已存在') : $error;
        }

        return (int) $this->pdo->lastInsertId();
    }

    public function deleteOwned(int $id, int $ownerId): bool
    {
        $statement = $this->pdo->prepare('DELETE FROM courses WHERE id = ? AND owner_id = ?');
        $statement->execute([$id, $ownerId]);

        return $statement->rowCount() === 1;
    }
}
// src/Api.php
declare(strict_types=1);

namespace Api;

use Closure;
use Throwable;

final readonly class Api
{
    public function __construct(private CourseRepository $courses, private Closure $report)
    {
    }

    /** @return array{int, ?array} */
    public function handle(string $method, string $path, array $query = [], string $body = '', string $authorization = ''): array
    {
        try {
            if ($path === '/courses') {
                return match ($method) {
                    'GET' => $this->list($query),
                    'POST' => $this->create($this->userId($authorization), $body),
                    default => throw new HttpError(405, '不支援此方法'),
                };
            }
            if (preg_match('#^/courses/([1-9]\d{0,9})\z#', $path, $match) === 1 && $method === 'DELETE') {
                return $this->courses->deleteOwned((int) $match[1], $this->userId($authorization))
                    ? [204, null] : throw new HttpError(404, '找不到課程');
            }
            throw new HttpError(404, '找不到資源');
        } catch (HttpError $error) {
            return [$error->status, array_filter(['error' => $error->getMessage(), 'fields' => $error->fields])];
        } catch (Throwable $error) {
            return [500, ['error' => '系統發生錯誤', 'reference' => ($this->report)($error)]];
        }
    }

    private function userId(string $authorization): int
    {
        $token = str_starts_with($authorization, 'Bearer ') ? substr($authorization, 7) : '';

        return ($token === '' ? null : $this->courses->userIdByToken($token)) ?? throw new HttpError(401, '請先登入');
    }

    private function list(array $query): array
    {
        $limit = filter_var($query['limit'] ?? 20, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 100]]);
        $after = filter_var($query['after'] ?? 0, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0]]);
        if ($limit === false || $after === false) {
            throw new HttpError(422, '分頁條件不正確');
        }
        $rows = $this->courses->page($after, $limit + 1);
        $page = array_slice($rows, 0, $limit);

        return [200, ['data' => $page, 'next' => count($rows) > $limit ? $page[$limit - 1]['id'] : null]];
    }

    private function create(int $userId, string $body): array
    {
        $data = json_decode($body, true);
        $title = is_array($data) && is_string($data['title'] ?? null) ? trim($data['title']) : '';
        if ($title === '' || mb_strlen($title) > 50) {
            throw new HttpError(422, '資料不正確', ['title' => '須為 1 到 50 個字']);
        }

        return [201, ['id' => $this->courses->create($userId, $title), 'title' => $title]];
    }
}
// bin/setup.php
declare(strict_types=1);

require __DIR__ . '/../vendor/autoload.php';

$pdo = new PDO('sqlite:' . (getenv('DB_PATH') ?: __DIR__ . '/../app.sqlite'));
Api\CourseRepository::migrate($pdo);
$insert = $pdo->prepare('INSERT INTO users (name, token_hash) VALUES (?, ?)');
foreach (['Ada' => 'ada-demo', 'Bo' => 'bo-demo'] as $name => $token) { // 示範用；正式 token 以 random_bytes 產生
    $insert->execute([$name, hash('sha256', $token)]);
}
echo '已建立資料庫', PHP_EOL;
// public/index.php
declare(strict_types=1);

require __DIR__ . '/../vendor/autoload.php';

ini_set('display_errors', '0');
$pdo = new PDO('sqlite:' . (getenv('DB_PATH') ?: __DIR__ . '/../app.sqlite'));
$pdo->exec('PRAGMA foreign_keys = ON');
$api = new Api\Api(new Api\CourseRepository($pdo), function (Throwable $error): string {
    $reference = bin2hex(random_bytes(4));
    error_log("[{$reference}] {$error}");

    return $reference;
});
[$status, $data] = $api->handle(
    $_SERVER['REQUEST_METHOD'],
    (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH),
    $_GET,
    (string) file_get_contents('php://input', length: 100_000),
    $_SERVER['HTTP_AUTHORIZATION'] ?? '',
);
http_response_code($status);
header('X-Content-Type-Options: nosniff');
if ($data !== null) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
}`,
    out: '$ php bin/setup.php\n已建立資料庫\nPOST /courses {"title":"PHP"} → 401 {"error":"請先登入"}\nPOST /courses [Authorization: Bearer ada-demo] {"title":" PHP ","owner_id":2} → 201 {"id":1,"title":"PHP"}\nPOST /courses [Authorization: Bearer bo-demo] {"title":"PHP"} → 409 {"error":"課程名稱已存在"}\nPOST /courses [Authorization: Bearer bo-demo] {"title":""} → 422 {"error":"資料不正確","fields":{"title":"須為 1 到 50 個字"}}\nPOST /courses [Authorization: Bearer bo-demo] {"title":"Go"} → 201 {"id":2,"title":"Go"}\nGET /courses?limit=1 → 200 {"data":[{"id":1,"title":"PHP"}],"next":1}\nGET /courses?limit=1&after=1 → 200 {"data":[{"id":2,"title":"Go"}],"next":null}\nDELETE /courses/1 [Authorization: Bearer bo-demo] → 404 {"error":"找不到課程"}\nDELETE /courses/1 [Authorization: Bearer ada-demo] → 204',
    walk: ['執行結果中，中括號內是請求標頭。執行順序：composer dump-autoload、php bin/setup.php，再以 php -S localhost:8000 -t public public/index.php 啟動。', '請求中的 owner_id 被忽略，擁有者只由 token 決定。', '資料庫只有 token 的 SHA-256；token 是高強度亂數，因此可用快速雜湊，密碼則必須用 password_hash。', '刪除把擁有者寫進 WHERE，他人的課程因此顯示找不到。', '未預期的錯誤附上 reference，使用者回報後可在紀錄中搜尋。'],
    traps: [['在 Repository 中讀取 $_POST 或輸出 JSON', '無法重用與測試。HTTP 的細節只留在 Api 與入口。'], ['先查詢名稱是否存在再新增', '同時送出仍會重複。由唯一索引把關，並轉成 409。']],
    task: ['寫方法 rename(int $id, int $ownerId, string $title): bool：只更新屬於該擁有者的課程，回傳是否成功。', c`public function rename(int $id, int $ownerId, string $title): bool
{
    $statement = $this->pdo->prepare('UPDATE courses SET title = ? WHERE id = ? AND owner_id = ?');
    $statement->execute([$title, $id, $ownerId]);

    return $statement->rowCount() === 1;
}`, ['UPDATE courses SET title = ? WHERE id = ? AND owner_id = ?', 'execute([$title, $id, $ownerId])', 'rowCount() === 1'], '參數順序要與問號順序一致。MySQL 內容相同時 rowCount 可能為 0，需另外處理。'],
    taskNoRun: true,
    quiz: ['為什麼 API 的 token 可用 SHA-256 儲存，密碼卻不行？', ['token 較短', 'token 是高強度亂數，無法靠猜測破解；密碼通常容易被猜中', 'SHA-256 可還原', '密碼含有中文'], 1, '密碼需要刻意緩慢並加鹽的演算法。'],
    test: { cases: ['建立後應能列出，並可由擁有者刪除。', '標題 50 字、最後一頁沒有 next、筆數上限 100。', '未登入、重複、他人課程與損壞的 JSON 都要拒絕；內部錯誤不可洩漏。'], code: c`<?php

declare(strict_types=1);

use Api\Api;
use Api\CourseRepository;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class ApiTest extends TestCase
{
    private PDO $pdo;
    private Api $api;
    /** @var list<Throwable> */
    private array $reported = [];

    protected function setUp(): void
    {
        $this->pdo = new PDO('sqlite::memory:');
        CourseRepository::migrate($this->pdo);
        foreach (['ada', 'bo'] as $name) {
            $this->pdo->prepare('INSERT INTO users (name, token_hash) VALUES (?, ?)')->execute([$name, hash('sha256', $name)]);
        }
        $this->api = new Api(new CourseRepository($this->pdo), function (Throwable $error): string {
            $this->reported[] = $error;

            return 'ref-1';
        });
    }

    private function create(string $title, string $token = 'ada'): array
    {
        return $this->api->handle('POST', '/courses', body: json_encode(['title' => $title]), authorization: "Bearer {$token}");
    }

    public function testCreateListAndPaginate(): void
    {
        $this->assertSame([201, ['id' => 1, 'title' => 'PHP']], $this->create(' PHP '));
        $this->assertSame(201, $this->create(str_repeat('課', 50))[0]);
        [$status, $first] = $this->api->handle('GET', '/courses', ['limit' => '1']);
        $this->assertSame([200, 1], [$status, $first['next']]);
        $last = $this->api->handle('GET', '/courses', ['limit' => '1', 'after' => '1'])[1];
        $this->assertNull($last['next']);
        $this->assertCount(1, $last['data']);
    }

    public function testOnlyOwnerCanDelete(): void
    {
        $this->create('PHP');
        $this->assertSame(404, $this->api->handle('DELETE', '/courses/1', authorization: 'Bearer bo')[0]);
        $this->assertSame([204, null], $this->api->handle('DELETE', '/courses/1', authorization: 'Bearer ada'));
    }

    #[TestWith(['', '{"title":"PHP"}', 401])]
    #[TestWith(['Bearer wrong', '{"title":"PHP"}', 401])]
    #[TestWith(['Basic ada', '{"title":"PHP"}', 401])]
    #[TestWith(['Bearer ada', '{bad', 422])]
    #[TestWith(['Bearer ada', '{"title":["PHP"]}', 422])]
    #[TestWith(['Bearer ada', '{"title":"Go"}', 409])]
    public function testRejectedRequestsChangeNothing(string $authorization, string $body, int $status): void
    {
        $this->create('Go');
        $this->assertSame($status, $this->api->handle('POST', '/courses', body: $body, authorization: $authorization)[0]);
        $this->assertCount(1, $this->api->handle('GET', '/courses')[1]['data']);
    }

    #[TestWith([['limit' => '101']])]
    #[TestWith([['limit' => '0']])]
    #[TestWith([['after' => ['1']]])]
    public function testInvalidPagination(array $query): void
    {
        $this->assertSame(422, $this->api->handle('GET', '/courses', $query)[0]);
    }

    public function testInternalErrorIsHidden(): void
    {
        $this->pdo->exec('DROP TABLE courses');
        $this->assertSame([500, ['error' => '系統發生錯誤', 'reference' => 'ref-1']], $this->api->handle('GET', '/courses'));
        $this->assertCount(1, $this->reported);
    }
}`, debug: '先以測試直接呼叫 Api，確認問題在核心或入口。一直得到 401 時，檢查伺服器是否把 Authorization 標頭傳給 PHP。發生 500 則以 reference 搜尋錯誤紀錄。', quiz: ['為什麼要在失敗後檢查課程數量沒有增加？', ['確認排序', '狀態碼正確，不代表資料沒有被寫入', '測試分頁', '減少查詢'], 1, '拒絕的請求不應留下任何影響。'] }
  },
  'laravel-project': {
    why: '這個專案以 Laravel 完成學習進度平台：學生標記單元完成，系統計算課程進度，並以網頁與 API 呈現。它整合路由綁定、授權、Eloquent、交易、Blade 與測試，重點是如何把功能放在適當的位置。\n\n設計決策如下。進度不另外儲存百分比，而是由完成紀錄即時計算，避免兩份資料不一致；資料量大到需要快取時再加入。完成紀錄以 (user_id, lesson_id) 作為唯一鍵，使用 insertOrIgnore，重複點擊不會出錯。只有已選課的學生能標記，由 Policy 判斷。計算邏輯放在 Action，網頁與 API 共用。清單以一次彙總查詢取得，不受課程數量影響。沒有單元的課程進度為 0，不可除以零。',
    code: c`// database/migrations/2026_01_01_000000_create_learning_tables.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('courses', function (Blueprint $table): void {
            $table->id();
            $table->string('title', 50);
        });
        Schema::create('lessons', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->string('title', 50);
        });
        Schema::create('course_user', function (Blueprint $table): void {
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->primary(['user_id', 'course_id']);
        });
        Schema::create('completions', function (Blueprint $table): void {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('lesson_id')->constrained()->cascadeOnDelete();
            $table->timestamp('completed_at');
            $table->primary(['user_id', 'lesson_id']);
        });
    }
};
// app/Models/Course.php
namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['title'])]
class Course extends Model
{
    public $timestamps = false;

    public function lessons(): HasMany
    {
        return $this->hasMany(Lesson::class);
    }

    public function students(): BelongsToMany
    {
        return $this->belongsToMany(User::class);
    }
}
// app/Models/Lesson.php
namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['title'])]
class Lesson extends Model
{
    public $timestamps = false;
}
// app/Policies/LessonPolicy.php
namespace App\Policies;

use App\Models\Lesson;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class LessonPolicy
{
    public function complete(User $user, Lesson $lesson): bool
    {
        return DB::table('course_user')->where(['user_id' => $user->id, 'course_id' => $lesson->course_id])->exists();
    }
}
// app/Actions/CourseProgress.php
namespace App\Actions;

use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

final class CourseProgress
{
    /** @return Collection<int, object{id: int, title: string, done: int, total: int, percent: int}> */
    public function for(User $user): Collection
    {
        return DB::table('courses')
            ->join('course_user', 'course_user.course_id', '=', 'courses.id')
            ->leftJoin('lessons', 'lessons.course_id', '=', 'courses.id')
            ->leftJoin('completions', fn ($join) => $join->on('completions.lesson_id', '=', 'lessons.id')->where('completions.user_id', $user->id))
            ->where('course_user.user_id', $user->id)
            ->groupBy('courses.id', 'courses.title')
            ->orderBy('courses.id')
            ->selectRaw('courses.id, courses.title, COUNT(completions.lesson_id) AS done, COUNT(lessons.id) AS total')
            ->get()
            ->each(fn (object $row) => $row->percent = $row->total === 0 ? 0 : intdiv($row->done * 100, $row->total));
    }
}
// app/Http/Controllers/ProgressController.php
namespace App\Http\Controllers;

use App\Actions\CourseProgress;
use App\Models\Lesson;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

final class ProgressController extends Controller
{
    public function __construct(private readonly CourseProgress $progress)
    {
    }

    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->progress->for($request->user())]);
    }

    public function store(Request $request, Lesson $lesson): JsonResponse
    {
        Gate::authorize('complete', $lesson);
        $added = DB::table('completions')->insertOrIgnore([
            'user_id' => $request->user()->id, 'lesson_id' => $lesson->id, 'completed_at' => now(),
        ]);

        return response()->json($this->progress->for($request->user())->firstWhere('id', $lesson->course_id), $added === 1 ? 201 : 200);
    }
}
{{-- resources/views/progress.blade.php --}}
<h1>{{ $name }} 的學習進度</h1>
@forelse ($courses as $course)
<p><label>{{ $course->title }} <progress max="100" value="{{ $course->percent }}"></progress></label> {{ $course->done }}/{{ $course->total }}（{{ $course->percent }}%）</p>
@empty
<p>尚未選課</p>
@endforelse
// routes/api.php
use App\Http\Controllers\ProgressController;
use Illuminate\Support\Facades\Route;

Route::middleware('auth:sanctum')->group(function (): void {
    Route::get('/progress', [ProgressController::class, 'index']);
    Route::put('/lessons/{lesson}/completion', [ProgressController::class, 'store']);
});
// routes/console.php
use App\Actions\CourseProgress;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;

Artisan::command('progress:render {user}', function (CourseProgress $progress): void {
    $user = User::findOrFail($this->argument('user'));
    $this->line(view('progress', ['name' => $user->name, 'courses' => $progress->for($user)])->render());
});
// database/seeders/DatabaseSeeder.php
namespace Database\Seeders;

use App\Models\Course;
use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $ada = User::create(['name' => 'Ada', 'email' => 'ada@example.com', 'password' => 'correct horse']);
        $ada->tokens()->create(['name' => 'demo', 'token' => hash('sha256', 'ada-demo'), 'abilities' => ['*']]); // 僅供示範
        foreach (['PHP <8>' => 3, 'Empty' => 0, 'Go' => 1] as $title => $lessons) {
            $course = Course::create(['title' => $title]);
            for ($number = 1; $number <= $lessons; $number++) {
                $course->lessons()->create(['title' => "單元 {$number}"]);
            }
            if ($title !== 'Go') {
                $course->students()->attach($ada);
            }
        }
    }
}
// tests/Feature/ProgressTest.php
namespace Tests\Feature;

use App\Models\Course;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

final class ProgressTest extends TestCase
{
    use RefreshDatabase;

    public function test_progress_belongs_to_each_student(): void
    {
        $course = Course::create(['title' => 'PHP']);
        $lessons = $course->lessons()->createMany([['title' => 'a'], ['title' => 'b']]);
        [$ada, $bo] = User::factory()->count(2)->create()->all();
        $course->students()->attach([$ada->id, $bo->id]);

        Sanctum::actingAs($ada);
        $this->putJson("/api/lessons/{$lessons[0]->id}/completion")->assertCreated()->assertJsonPath('percent', 50);
        $this->putJson("/api/lessons/{$lessons[0]->id}/completion")->assertOk()->assertJsonPath('percent', 50);
        Sanctum::actingAs($bo);
        $this->getJson('/api/progress')->assertJsonPath('data.0.done', 0);
    }

    public function test_student_must_be_enrolled(): void
    {
        $lesson = Course::create(['title' => 'PHP'])->lessons()->create(['title' => 'a']);
        $this->putJson("/api/lessons/{$lesson->id}/completion")->assertUnauthorized();
        Sanctum::actingAs(User::factory()->create());
        $this->putJson("/api/lessons/{$lesson->id}/completion")->assertForbidden();
        $this->assertDatabaseEmpty('completions');
    }
}`,
    out: '$ php artisan db:seed --quiet\nPUT /api/lessons/1/completion [Authorization: Bearer ada-demo] → 201 {"id":1,"title":"PHP <8>","done":1,"total":3,"percent":33}\nPUT /api/lessons/1/completion [Authorization: Bearer ada-demo] → 200 {"id":1,"title":"PHP <8>","done":1,"total":3,"percent":33}\nPUT /api/lessons/4/completion [Authorization: Bearer ada-demo] → 403 {\n    "message": "This action is unauthorized."\n}\nGET /api/progress [Authorization: Bearer ada-demo] → 200 {"data":[{"id":1,"title":"PHP <8>","done":1,"total":3,"percent":33},{"id":2,"title":"Empty","done":0,"total":0,"percent":0}]}\n$ php artisan progress:render 1\n<h1>Ada 的學習進度</h1>\n<p><label>PHP &lt;8&gt; <progress max="100" value="33"></progress></label> 1/3（33%）</p>\n<p><label>Empty <progress max="100" value="0"></progress></label> 0/0（0%）</p>\n$ vendor/bin/phpunit --colors=never --testdox tests/Feature/ProgressTest.php | grep -E "✔|✘|^OK"\n ✔ Progress belongs to each student\n ✔ Student must be enrolled\nOK (2 tests, 8 assertions)',
    walk: ['執行結果中，中括號內是請求標頭。第一次完成回傳 201，再按一次回傳 200，進度不變。', '單元 4 屬於未選的 Go 課程，因此為 403。', '一次彙總查詢取得所有課程，沒有單元的課程顯示 0%。', '標題中的 <8> 在 Blade 中自動跳脫。', '範例用指令輸出 Blade 內容；正式網站把同一個 view 放在 web 路由，並套用 auth 中介層。', '下一步可加入 API Resource、分頁、課程管理與完成通知。'],
    traps: [['在 courses 資料表儲存完成百分比', '每位學生不同，也容易與紀錄不一致。由完成紀錄計算。'], ['先查詢是否完成再新增', '快速點兩下可能出錯。以唯一鍵加上 insertOrIgnore 處理。']],
    task: ['寫函式 progressPercent(int $done, int $total): int：總數為 0 時回傳 0，否則回傳無條件捨去的整數百分比。', c`function progressPercent(int $done, int $total): int
{
    return $total === 0 ? 0 : intdiv($done * 100, $total);
}`, ['$total === 0 ? 0', 'intdiv($done * 100, $total)'], '捨去可避免尚未完成就顯示 100%。'],
    quiz: ['為什麼進度百分比不直接存進資料庫？', ['數字太大', '它可由完成紀錄算出，另外儲存可能不一致', 'Laravel 不支援', '無法排序'], 1, '新增或刪除單元時，已儲存的百分比就會過時。']
  },
  'production-capstone': {
    why: '總整專案是一個可正式營運的報名服務，重點不再是功能多寡，而是發生意外時仍然正確。名額有限，同時報名不可超額；使用者網路不穩會重送請求，不可重複報名；確認信寄送失敗時，不可影響報名結果。\n\n對應做法是：以交易與單一條件式 UPDATE 扣除名額；用戶端附上 Idempotency-Key，伺服器保存第一次的結果，重送時回傳相同內容；在同一個交易中寫入 outbox 資料表，再由排程送出通知，因此資料與通知不會不一致。另外提供健康檢查與指標、以容器建立不可變的成品、由 CI 把關。上線前還要完成備份還原演練、警示、退回步驟與資料保存規定。每項防護都應有測試證明。',
    kind: 'laravel',
    code: c`// database/migrations/2026_01_01_000000_create_enrollment_tables.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('courses', function (Blueprint $table): void {
            $table->id();
            $table->string('title', 50);
            $table->unsignedInteger('seats');
        });
        Schema::create('enrollments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('course_id')->constrained();
            $table->foreignId('user_id')->constrained();
            $table->string('idempotency_key', 64);
            $table->timestamp('created_at');
            $table->unique(['course_id', 'user_id']);
            $table->unique(['user_id', 'idempotency_key']);
        });
        Schema::create('outbox', function (Blueprint $table): void {
            $table->id();
            $table->string('type', 50);
            $table->json('payload');
            $table->unsignedInteger('attempts')->default(0);
            $table->timestamp('sent_at')->nullable()->index();
        });
    }
};
// app/Exceptions/EnrollmentRejected.php
namespace App\Exceptions;

use DomainException;
use Illuminate\Contracts\Debug\ShouldntReport;
use Illuminate\Http\JsonResponse;

final class EnrollmentRejected extends DomainException implements ShouldntReport
{
    public function __construct(private readonly string $reason, string $message)
    {
        parent::__construct($message);
    }

    public function render(): JsonResponse
    {
        return response()->json(['code' => $this->reason, 'message' => $this->getMessage()], 409);
    }
}
// app/Actions/EnrollStudent.php
namespace App\Actions;

use App\Exceptions\EnrollmentRejected;
use Illuminate\Support\Facades\DB;

final class EnrollStudent
{
    /** @return array{id: int, course_id: int, created: bool} */
    public function handle(int $courseId, int $userId, string $key): array
    {
        return DB::transaction(function () use ($courseId, $userId, $key): array {
            // 先扣名額：UPDATE 會鎖定課程資料列，同一課程的報名因此依序處理
            $reserved = DB::table('courses')->where('id', $courseId)->where('seats', '>', 0)->decrement('seats');
            $previous = DB::table('enrollments')->where('user_id', $userId)
                ->where(fn ($query) => $query->where('course_id', $courseId)->orWhere('idempotency_key', $key))->first();
            if ($previous !== null) {
                DB::table('courses')->where('id', $courseId)->increment('seats', $reserved);
                if ($previous->idempotency_key !== $key) {
                    throw new EnrollmentRejected('already_enrolled', 'already enrolled');
                }
                if ($previous->course_id !== $courseId) {
                    throw new EnrollmentRejected('key_reused', 'the key was used for another course');
                }

                return ['id' => $previous->id, 'course_id' => $courseId, 'created' => false];
            }
            if ($reserved === 0) {
                throw new EnrollmentRejected('course_full', 'no seats available');
            }
            $id = DB::table('enrollments')->insertGetId([
                'course_id' => $courseId, 'user_id' => $userId, 'idempotency_key' => $key, 'created_at' => now(),
            ]);
            DB::table('outbox')->insert(['type' => 'enrollment.created', 'payload' => json_encode(['enrollment_id' => $id])]);

            return ['id' => $id, 'course_id' => $courseId, 'created' => true];
        }, attempts: 3);
    }
}
// app/Services/Notifier.php
namespace App\Services;

use RuntimeException;

class Notifier
{
    /** 接收端以 messageId 去除重複，因此可安全重送。 */
    public function send(int $messageId, string $type, array $payload): void
    {
        // 示範用：建立這個檔案即可模擬服務中斷；實際改為呼叫郵件或訊息服務
        if (file_exists(storage_path('notifier.down'))) {
            throw new RuntimeException('notifier unavailable');
        }
    }
}
// routes/api.php
use App\Actions\EnrollStudent;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::post('/courses/{course}/enrollments', function (Request $request, int $course, EnrollStudent $enroll) {
    $key = (string) $request->header('Idempotency-Key');
    abort_unless(preg_match('/^[\w-]{8,64}\z/', $key) === 1, 400, 'Idempotency-Key is required');
    abort_unless(DB::table('courses')->where('id', $course)->exists(), 404);
    $result = $enroll->handle($course, $request->user()->id, $key);

    return response()->json(['id' => $result['id'], 'course_id' => $course], $result['created'] ? 201 : 200);
})->whereNumber('course')->middleware(['auth:sanctum', 'throttle:30,1']);
// routes/console.php
use App\Services\Notifier;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

Artisan::command('outbox:send', function (Notifier $notifier): int {
    $failed = 0;
    foreach (DB::table('outbox')->whereNull('sent_at')->where('attempts', '<', 10)->orderBy('id')->limit(100)->get() as $message) {
        try {
            $notifier->send($message->id, $message->type, json_decode($message->payload, true));
            DB::table('outbox')->where('id', $message->id)->update(['sent_at' => now()]);
        } catch (RuntimeException $error) {
            report($error);
            $failed++;
            DB::table('outbox')->where('id', $message->id)->increment('attempts');
        }
    }
    $this->line('待送 ' . DB::table('outbox')->whereNull('sent_at')->count());

    return $failed === 0 ? 0 : 1;
});
Artisan::command('app:metrics', function (): void {
    $this->line('enrollments_total ' . DB::table('enrollments')->count());
    $this->line('seats_available ' . DB::table('courses')->sum('seats'));
    $this->line('outbox_pending ' . DB::table('outbox')->whereNull('sent_at')->count());
});
Schedule::command('outbox:send')->everyMinute()->withoutOverlapping()->onOneServer();
// database/seeders/DatabaseSeeder.php
namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        DB::table('courses')->insert(['title' => 'PHP', 'seats' => 1]);
        foreach (['ada', 'bo'] as $name) {
            $user = User::create(['name' => $name, 'email' => "{$name}@example.com", 'password' => 'correct horse']);
            $user->tokens()->create(['name' => 'demo', 'token' => hash('sha256', $name), 'abilities' => ['*']]); // 僅供示範
        }
    }
}
// tests/Feature/EnrollmentTest.php
namespace Tests\Feature;

use App\Models\User;
use App\Services\Notifier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use RuntimeException;
use Tests\TestCase;

final class EnrollmentTest extends TestCase
{
    use RefreshDatabase;

    private function enroll(User $user, int $course, string $key): \Illuminate\Testing\TestResponse
    {
        Sanctum::actingAs($user);

        return $this->postJson("/api/courses/{$course}/enrollments", [], ['Idempotency-Key' => $key]);
    }

    public function test_last_seat_is_sold_once(): void
    {
        $course = DB::table('courses')->insertGetId(['title' => 'PHP', 'seats' => 1]);
        [$ada, $bo] = User::factory()->count(2)->create()->all();
        $id = $this->enroll($ada, $course, 'ada-key-1')->assertCreated()->json('id');
        $this->enroll($ada, $course, 'ada-key-1')->assertOk()->assertJsonPath('id', $id);
        $this->enroll($ada, $course, 'ada-key-2')->assertConflict()->assertJsonPath('code', 'already_enrolled');
        $this->enroll($bo, $course, 'bo-key-01')->assertConflict()->assertJsonPath('code', 'course_full');
        $this->assertDatabaseCount('enrollments', 1);
        $this->assertDatabaseCount('outbox', 1);
        $this->assertDatabaseHas('courses', ['id' => $course, 'seats' => 0]);
    }

    public function test_duplicate_does_not_use_a_seat(): void
    {
        $course = DB::table('courses')->insertGetId(['title' => 'PHP', 'seats' => 5]);
        $other = DB::table('courses')->insertGetId(['title' => 'Go', 'seats' => 5]);
        $ada = User::factory()->create();
        $this->enroll($ada, $course, 'ada-key-1')->assertCreated();
        $this->enroll($ada, $course, 'ada-key-2')->assertConflict();
        $this->enroll($ada, $other, 'ada-key-1')->assertConflict()->assertJsonPath('code', 'key_reused');
        $this->assertSame([4, 5], DB::table('courses')->orderBy('id')->pluck('seats')->all());
    }

    public function test_notification_failure_is_retried(): void
    {
        $course = DB::table('courses')->insertGetId(['title' => 'PHP', 'seats' => 5]);
        $this->enroll(User::factory()->create(), $course, 'ada-key-1')->assertCreated();
        $this->mock(Notifier::class)->shouldReceive('send')->twice()
            ->andReturnUsing(fn () => throw new RuntimeException('down'), fn () => null);
        $this->artisan('outbox:send')->expectsOutput('待送 1')->assertExitCode(1);
        $this->artisan('outbox:send')->expectsOutput('待送 0')->assertExitCode(0);
    }
}
# Dockerfile
FROM composer:2 AS vendor
WORKDIR /app
COPY composer.json composer.lock ./
RUN composer install --no-dev --no-scripts --prefer-dist --no-interaction --ignore-platform-reqs
COPY . .
RUN composer dump-autoload --optimize --no-dev --no-scripts

FROM php:8.4-fpm-alpine
RUN docker-php-ext-install pdo_mysql && mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
WORKDIR /app
COPY --from=vendor --chown=root:root /app /app
RUN chown -R www-data:www-data storage bootstrap/cache
USER www-data
EXPOSE 9000`,
    out: '$ php artisan db:seed --quiet\nPOST /api/courses/1/enrollments [Authorization: Bearer ada; Idempotency-Key: ada-key-1] → 201 {"id":1,"course_id":1}\nPOST /api/courses/1/enrollments [Authorization: Bearer ada; Idempotency-Key: ada-key-1] → 200 {"id":1,"course_id":1}\nPOST /api/courses/1/enrollments [Authorization: Bearer bo; Idempotency-Key: bo-key-01] → 409 {"code":"course_full","message":"no seats available"}\nPOST /api/courses/1/enrollments [Authorization: Bearer bo] → 400 {\n    "message": "Idempotency-Key is required"\n}\n$ touch storage/notifier.down; php artisan outbox:send; echo "離開碼 $?"\n待送 1\n離開碼 1\n$ rm storage/notifier.down; php artisan outbox:send\n待送 0\n$ php artisan app:metrics\nenrollments_total 1\nseats_available 0\noutbox_pending 0\n$ vendor/bin/phpunit --colors=never --testdox tests/Feature/EnrollmentTest.php | grep -E "✔|✘|^OK"\n ✔ Last seat is sold once\n ✔ Duplicate does not use a seat\n ✔ Notification failure is retried\nOK (3 tests, 21 assertions)',
    walk: ['先扣名額再檢查重複：同一課程的請求依序處理；已報名時把名額加回，失敗則由交易整批還原。', '執行結果中，中括號內是請求標頭。ada 重送相同請求得到相同編號；bo 因額滿被拒絕；沒有附上 Idempotency-Key 則為 400。', 'outbox 與報名在同一個交易寫入。通知服務故障時訊息會保留，恢復後再送出。', '通知可能重送，接收端必須以 messageId 去除重複。', 'SQLite 無法驗證多個程序同時報名，正式上線前要以 MySQL 或 PostgreSQL 進行並行測試。', 'Dockerfile 以多階段建置，執行時使用非 root 帳號；.dockerignore 要排除 .env、vendor 與 .git。映像需在安裝 Docker 的環境建置。'],
    traps: [['在交易中直接呼叫郵件服務', '交易時間變長，還原後信件已寄出。寫入 outbox 後另行處理。'], ['有備份但從未測試還原', '真正需要時才發現無法使用。定期演練，並記錄所需時間。']],
    task: ['寫函式 canRelease(array $checks): bool：$checks 為「名稱 => 是否通過」，不可為空，而且必須包含 tests、backup、rollback 三項，所有值都嚴格等於 true 才能發布。', c`function canRelease(array $checks): bool
{
    foreach (['tests', 'backup', 'rollback'] as $name) {
        if (!array_key_exists($name, $checks)) {
            return false;
        }
    }
    foreach ($checks as $passed) {
        if ($passed !== true) {
            return false;
        }
    }

    return true;
}`, ["['tests', 'backup', 'rollback']", '!array_key_exists($name, $checks)', '$passed !== true', 'return true;'], '先確認必要項目存在，再逐一檢查結果。'],
    quiz: ['outbox 模式解決什麼問題？', ['查詢太慢', '資料已提交但通知遺失，或資料還原卻已送出通知', '密碼外洩', '檔案太大'], 1, '業務資料與待送訊息在同一個交易寫入，再由背景程序送出。']
  }
};
