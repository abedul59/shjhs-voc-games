import { code as c } from '../code.js';

export default {
  'php-toolchain': {
    why: 'PHP 有兩種主要執行方式。CLI 在終端機執行一個檔案，適合指令工具、排程與背景工作；網站則由 Nginx 等伺服器把請求轉給 PHP-FPM，由一組工作程序處理。每個請求開始時狀態都是全新的，結束後變數全部釋放，因此資料要保存在資料庫、快取或 Session。\n\n兩種方式可能讀取不同的 php.ini，所以「終端機正常、網站卻出錯」時，要先比較 php --ini 與網頁端的設定。開發時將 display_errors 打開；正式環境必須關閉並改寫入紀錄，避免路徑與 SQL 外洩。專案應在 composer.json 寫明 PHP 版本與需要的擴充套件，讓安裝時就能發現環境不符。內建伺服器 php -S 只適合開發。',
    code: c`<?php

declare(strict_types=1);

/** @return list<string> 不符合需求的項目 */
function checkEnvironment(string $minimum, array $extensions): array
{
    $problems = [];
    if (version_compare(PHP_VERSION, $minimum, '<')) {
        $problems[] = "需要 PHP {$minimum}，目前是 " . PHP_VERSION;
    }
    foreach ($extensions as $extension) {
        if (!extension_loaded($extension)) {
            $problems[] = "缺少擴充套件 {$extension}";
        }
    }

    return $problems;
}

echo '執行方式：', PHP_SAPI, PHP_EOL;
echo '環境檢查：', checkEnvironment('8.3', ['json', 'mbstring', 'pdo']) === [] ? '通過' : '不通過', PHP_EOL;
print_r(checkEnvironment('8.3', ['not_installed']));

echo version_compare('8.10.0', '8.9.0', '>') ? '8.10 比 8.9 新' : '判斷錯誤', PHP_EOL;
echo '參數數量：', $argc, PHP_EOL;

ini_set('memory_limit', '64M');
echo '記憶體上限：', ini_get('memory_limit'), PHP_EOL;

// 常用指令
// php --version            查看版本
// php --ini                查看載入哪些設定檔
// php -m                   列出擴充套件
// php -l file.php          只檢查語法
// php -S localhost:8000 -t public`,
    out: '執行方式：cli\n環境檢查：通過\nArray\n(\n    [0] => 缺少擴充套件 not_installed\n)\n8.10 比 8.9 新\n參數數量：1\n記憶體上限：64M',
    walk: ['declare(strict_types=1) 必須是檔案的第一個敘述。', 'PHP_SAPI 在終端機是 cli，在內建伺服器是 cli-server，在 PHP-FPM 是 fpm-fcgi。', '版本不能用一般字串比較，version_compare 才知道 8.10 比 8.9 新。', '純 PHP 檔案不寫結尾的 ?>，避免後方空白被當成輸出。'],
    traps: [['終端機可用某個擴充套件，網站卻找不到', 'CLI 與 PHP-FPM 使用不同設定。在網頁端確認 php_ini_loaded_file()，修改後重新啟動 PHP-FPM。'], ['用 php -S 當正式伺服器', '它並非為正式流量設計，也缺少安全防護。使用 Nginx 搭配 PHP-FPM。']],
    task: ['寫函式 missingExtensions(array $names): array，回傳尚未載入的擴充套件名稱，索引從 0 重新排列。', c`function missingExtensions(array $names): array
{
    return array_values(array_filter($names, fn (string $name): bool => !extension_loaded($name)));
}`, ['array_filter($names', '!extension_loaded($name)', 'array_values('], 'array_filter 會保留原索引，最後用 array_values 重新編號。'],
    quiz: ['在 PHP-FPM 中，一個請求設定的一般變數，下一個請求能讀到嗎？', ['可以，永久保存', '不行，每個請求結束後變數就會釋放', '只有整數可以', '重新整理後才可以'], 1, '需要跨請求保存的資料，應放在資料庫、快取或 Session。'],
    test: { cases: ['版本與擴充套件都符合時，應回傳空陣列。', '版本剛好等於最低需求；8.10 應視為比 8.9 新。', '缺少套件時要指出名稱，多個問題要一次全部列出。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function problems(string $current, string $minimum, array $loaded, array $required): array
{
    $problems = version_compare($current, $minimum, '<') ? ["php {$minimum}"] : [];

    return [...$problems, ...array_values(array_diff($required, $loaded))];
}

final class EnvironmentTest extends TestCase
{
    #[TestWith(['8.3.0', '8.3.0'])]
    #[TestWith(['8.10.0', '8.9.0'])]
    #[TestWith(['9.0.0', '8.4.0'])]
    public function testAcceptsSupportedVersion(string $current, string $minimum): void
    {
        $this->assertSame([], problems($current, $minimum, ['json'], ['json']));
    }

    #[TestWith(['8.2.9', '8.3.0'])]
    #[TestWith(['8.9.0', '8.10.0'])]
    public function testRejectsOldVersion(string $current, string $minimum): void
    {
        $this->assertSame(["php {$minimum}"], problems($current, $minimum, [], []));
    }

    public function testReportsEveryProblem(): void
    {
        $this->assertSame(['php 8.3', 'intl', 'pdo'], problems('8.1.0', '8.3', ['json'], ['json', 'intl', 'pdo']));
    }
}`, debug: '「could not find driver」代表缺少資料庫擴充套件，例如 pdo_mysql。先以 php -m 檢查終端機環境，再於網頁端檢查 extension_loaded。修改 php.ini 後沒有效果，通常是改錯檔案或沒有重新啟動 PHP-FPM。', quiz: ['函式為什麼把目前版本當成參數傳入？', ['節省記憶體', '這樣才能測試各種版本，不受執行環境影響', 'PHP_VERSION 不能讀取', '避免使用 strict_types'], 1, '若直接讀取 PHP_VERSION，就無法驗證舊版本的情況。'] }
  },
  'syntax-output': {
    why: 'PHP 檔案可以混合 HTML 與程式，<?php 之後才是程式碼，每個敘述以分號結束。變數以 $ 開頭且區分大小寫。單引號字串原樣輸出；雙引號會解析變數與 \\n 這類跳脫字元，複雜內容用 {$user->name} 明確標示範圍。長文字使用 heredoc，結尾標記的縮排會自動從每一行移除。\n\n比較時使用 === 與 !==，它們同時比較型別；== 會先轉型，容易得到意外結果，例如 "1e3" == "1000" 為真。?? 在左側不存在或為 null 時改用右側的值，?-> 則在物件為 null 時直接得到 null。輸出到網頁的資料一律要跳脫，這點會在模板單元說明。',
    code: c`<?php

declare(strict_types=1);

$course = 'PHP';
$lessons = 50;
$user = ['name' => 'Ada', 'city' => null];

echo '單引號：$course\n', PHP_EOL;
echo "雙引號：$course 共 {$lessons} 堂", PHP_EOL;
echo "陣列：{$user['name']}，城市：", $user['city'] ?? '未填', '，電話：', $user['phone'] ?? '未填', PHP_EOL;

$mail = <<<TEXT
    您好 {$user['name']}：
      歡迎加入「{$course}」。
    TEXT;
echo $mail, PHP_EOL;

var_dump('1e3' == '1000', '1e3' === '1000', 0 == 'a', null == false);

const MAX_ITEMS = 100;
printf("%05.2f｜%'*8s｜%s\n", 3.14159, 'end', number_format(1234567.891, 2));
echo MAX_ITEMS <=> 50, ' ', 7 <=> 7, ' ', 1 <=> 2, PHP_EOL;

$a = 1;
$b = $a;
$c = &$a;
$c = 9;
echo "a={$a} b={$b}", PHP_EOL;`,
    out: '單引號：$course\\n\n雙引號：PHP 共 50 堂\n陣列：Ada，城市：未填，電話：未填\n您好 Ada：\n  歡迎加入「PHP」。\nbool(true)\nbool(false)\nbool(false)\nbool(true)\n03.14｜*****end｜1,234,567.89\n1 0 -1\na=9 b=1',
    walk: ['echo 可用逗號連續輸出多個值，不需要先串接成一個字串。', '結尾 TEXT 縮排 4 格，因此內容每行會移除 4 格，歡迎詞保留多出的 2 格。', '兩個字串都像數字時，== 會以數值比較，所以第一個結果為 true。', '<=> 回傳 1、0 或 -1，常用於排序。', '& 建立參照，$c 與 $a 是同一個變數；一般指定則是複製。'],
    traps: [['if ($a = 5) 誤寫成指定', '條件永遠成立且改變變數。比較使用 ===。'], ['在 <?php 前留下空白或 BOM', '會提早送出內容，之後設定 header 就失敗。確認檔案以 <?php 開頭。']],
    task: ['寫函式 greeting(?string $name): string：去除前後空白後回傳 "Hello, 名字!"；null 或空白時使用 "Guest"。', c`function greeting(?string $name): string
{
    $name = trim($name ?? '');

    return 'Hello, ' . ($name === '' ? 'Guest' : $name) . '!';
}`, ["trim($name ?? '')", "$name === ''", "'Guest'"], '先用 ?? 把 null 變成空字串，再統一判斷。'],
    quiz: ['哪一個運算子會同時比較值與型別？', ['==', '=', '===', '??'], 2, '=== 不會先轉型，結果較容易預期。'],
    test: { cases: ['有名字時應輸出完整問候語。', '名字為 "0"、前後有空白、為 null 或空字串。', '名稱含有 $ 或引號時應原樣保留，不可被當成程式。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function greeting(?string $name): string
{
    $name = trim($name ?? '');

    return 'Hello, ' . ($name === '' ? 'Guest' : $name) . '!';
}

final class GreetingTest extends TestCase
{
    #[TestWith(['Ada', 'Hello, Ada!'])]
    #[TestWith(["  小明\n", 'Hello, 小明!'])]
    #[TestWith(['0', 'Hello, 0!'])]
    public function testUsesName(string $name, string $expected): void
    {
        $this->assertSame($expected, greeting($name));
    }

    #[TestWith([null])]
    #[TestWith([''])]
    #[TestWith(['   '])]
    public function testUsesGuestWhenBlank(?string $name): void
    {
        $this->assertSame('Hello, Guest!', greeting($name));
    }

    public function testKeepsSpecialCharacters(): void
    {
        $this->assertSame('Hello, $name "x"!', greeting('$name "x"'));
    }
}`, debug: '「unexpected token」指出的是發現問題的位置，真正原因常在前一行，例如缺少分號或引號。輸出不如預期時用 var_dump，它會顯示型別與長度，echo 則看不出 null、false 與空字串的差別。', quiz: ['為什麼要特別測試名字 "0"？', ['0 是保留字', '若用 empty() 或 ?: 判斷，"0" 會被誤認為空值', '0 不能輸出', '避免除以零'], 1, 'PHP 把字串 "0" 視為 false，是常見的陷阱。'] }
  },
  'scalar-types': {
    why: '純量型別有 int、float、string 與 bool。在參數、回傳值與屬性標上型別後，錯誤會在進入函式時就出現，而不是在很遠的地方才發作。沒有 strict_types 時，PHP 會嘗試轉型，例如把 "5" 變成 5；加上 declare(strict_types=1) 後，型別不符直接拋出 TypeError。這個設定只影響該檔案內「發出」的呼叫。\n\n?int 表示可為 null，int|string 表示兩者皆可，never 表示不會返回。float 是近似值，不能用 === 比較計算結果；金額應以整數「分」儲存。int 超過範圍會自動變成 float 並失去精確度，因此大額計算要特別注意。外部資料都是字串，需先驗證再轉換。',
    code: c`<?php

declare(strict_types=1);

function subtotal(int $quantity, int $cents): int
{
    return $quantity * $cents;
}

function formatCents(int $cents): string
{
    return intdiv($cents, 100) . '.' . str_pad((string) ($cents % 100), 2, '0', STR_PAD_LEFT);
}

function findScore(string $name): ?int
{
    return ['Ada' => 0][$name] ?? null;
}

echo formatCents(subtotal(3, 1999)), PHP_EOL;

try {
    subtotal('3', 1999);
} catch (TypeError $error) {
    echo substr($error->getMessage(), 0, 65), PHP_EOL;
}

var_dump(0.1 + 0.2 === 0.3, abs(0.1 + 0.2 - 0.3) < PHP_FLOAT_EPSILON);
var_dump(PHP_INT_MAX + 1);
var_dump(intdiv(7, 2), 7 / 2, 7 % -3, (int) '12abc', (int) 3.99);
var_dump(findScore('Ada'), findScore('Bo'));

foreach (['', '0', '0.0', [], [0], null] as $value) {
    echo json_encode($value), '=', $value ? 'true' : 'false', ' ';
}
echo PHP_EOL, get_debug_type(1.5), ' ', get_debug_type(null), PHP_EOL;`,
    out: '59.97\nsubtotal(): Argument #1 ($quantity) must be of type int, string g\nbool(false)\nbool(true)\nfloat(9.223372036854776E+18)\nint(3)\nfloat(3.5)\nint(1)\nint(12)\nint(3)\nint(0)\nNULL\n""=false "0"=false "0.0"=true []=false [0]=true null=false \nfloat null',
    walk: ['strict_types 開啟後，字串 "3" 不會自動變成整數。', '分數 0 與找不到（null）是不同結果，判斷時要用 === null。', '(int) "12abc" 會得到 12 且沒有警告，不能拿來驗證輸入。', 'PHP_INT_MAX 加 1 變成 float，已不再精確。', '字串 "0.0" 是 true，"0" 卻是 false。'],
    traps: [['if (!$score) 用來判斷沒有成績', '0 分也會被當成沒有。改用 $score === null。'], ['以 float 累加金額', '會累積誤差。以分為單位的 int 儲存，顯示時再格式化。']],
    task: ['寫函式 splitCents(int $total, int $people): array，平均分配並由前面的人各多付 1 分；人數小於 1 時拋出 InvalidArgumentException。', c`function splitCents(int $total, int $people): array
{
    if ($people < 1) {
        throw new InvalidArgumentException('people must be positive');
    }
    $share = intdiv($total, $people);
    $extra = $total % $people;

    return array_map(fn (int $i): int => $share + ($i < $extra ? 1 : 0), range(0, $people - 1));
}`, ['throw new InvalidArgumentException(', 'intdiv($total, $people)', '$total % $people', 'range(0, $people - 1)'], '用 intdiv 取商、% 取餘數，前 $extra 個人多加 1。'],
    quiz: ['在 strict_types=1 的檔案中，把 "5" 傳給 int 參數會怎樣？', ['自動轉成 5', '變成 0', '拋出 TypeError', '忽略參數'], 2, '嚴格模式只允許 int 傳給 float 這類安全的放寬。'],
    test: { cases: ['1000 分給 3 人應為 334、333、333。', '整除、金額少於人數，以及金額為 0。', '不論如何分配，總和都不變；人數不合法與型別錯誤要拋出例外。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function splitCents(int $total, int $people): array
{
    if ($people < 1) {
        throw new InvalidArgumentException('people must be positive');
    }
    $share = intdiv($total, $people);
    $extra = $total % $people;

    return array_map(fn (int $i): int => $share + ($i < $extra ? 1 : 0), range(0, $people - 1));
}

final class SplitCentsTest extends TestCase
{
    #[TestWith([1000, 3, [334, 333, 333]])]
    #[TestWith([900, 3, [300, 300, 300]])]
    #[TestWith([2, 3, [1, 1, 0]])]
    #[TestWith([0, 2, [0, 0]])]
    public function testSplitsFairly(int $total, int $people, array $expected): void
    {
        $this->assertSame($expected, splitCents($total, $people));
    }

    public function testNeverLosesACent(): void
    {
        foreach (range(0, 100) as $total) {
            foreach (range(1, 7) as $people) {
                $this->assertSame($total, array_sum(splitCents($total, $people)));
            }
        }
    }

    public function testRejectsZeroPeople(): void
    {
        $this->expectException(InvalidArgumentException::class);
        splitCents(100, 0);
    }

    public function testRejectsNumericString(): void
    {
        $this->expectException(TypeError::class);
        splitCents('100', 2);
    }
}`, debug: 'TypeError 訊息會列出需要的型別、實際收到的型別與呼叫位置，應到呼叫端找原因。數值莫名變成 0，檢查是否把非數字字串轉成 int。用 get_debug_type() 查看變數真正的型別。', quiz: ['為什麼使用 assertSame 而不是 assertEquals？', ['速度較快', '前者以 === 比較，能發現 "5" 與 5 的差別', '後者已移除', '前者支援中文'], 1, 'assertEquals 會寬鬆比較，可能漏掉型別錯誤。'] }
  },
  'strings-unicode': {
    why: 'PHP 的字串是位元組序列，不記錄編碼。中文在 UTF-8 中每個字占 3 個位元組，因此 strlen("程式") 是 6，substr 可能把一個字切成兩半而產生亂碼。處理文字應使用 mb_ 開頭的函式，例如 mb_strlen、mb_substr、mb_strtoupper；使用 mb_trim 則需要 PHP 8.4 以上。表情符號可能由多個碼位組成，要依畫面上的字數計算時，使用 grapheme_strlen（intl 擴充套件）或正規表示式的 \\X。\n\nstr_contains、str_starts_with 只比對位元組，UTF-8 也能正確使用。輸出到 HTML 前要以 htmlspecialchars 跳脫。正規表示式處理中文時加上 u 修飾符，並檢查回傳值是否為 false。',
    code: c`<?php

declare(strict_types=1);

$text = '臺灣 PHP';
echo strlen($text), ' ', mb_strlen($text), ' ', mb_substr($text, 0, 2), PHP_EOL;
var_dump(mb_check_encoding(substr($text, 0, 2), 'UTF-8'));

$family = '👨‍👩‍👧';
echo strlen($family), ' ', mb_strlen($family), ' ', preg_match_all('/\X/u', $family), PHP_EOL;

function excerpt(string $text, int $length): string
{
    $text = trim(preg_replace('/\s+/u', ' ', $text) ?? '');

    return mb_strlen($text) <= $length ? $text : mb_substr($text, 0, $length - 1) . '…';
}

echo excerpt("這是一段  很長的\n課程說明文字", 8), PHP_EOL;
echo htmlspecialchars('<b>"Tom" & Jerry</b>'), PHP_EOL;

var_dump(str_contains($text, '灣'), str_starts_with($text, '臺'), str_contains($text, ''));
echo implode('|', explode(',', 'a,,b')), ' ', ucwords('hello world'), ' ', str_pad('7', 3, '0', STR_PAD_LEFT), PHP_EOL;

if (preg_match('/^(?<year>\d{4})-(?<month>\d{2})$/', '2026-09', $match) === 1) {
    echo $match['year'], ' 年 ', (int) $match['month'], ' 月', PHP_EOL;
}
echo implode('/', mb_str_split('程式設計')), ' ', mb_strimwidth('程式設計 PHP', 0, 9, '…'), PHP_EOL;
var_dump(@preg_match('/./u', "\xff"));`,
    out: '10 6 臺灣\nbool(false)\n18 5 1\n這是一段 很長…\n&lt;b&gt;&quot;Tom&quot; &amp; Jerry&lt;/b&gt;\nbool(true)\nbool(true)\nbool(true)\na||b Hello World 007\n2026 年 9 月\n程/式/設/計 程式設計…\nbool(false)',
    walk: ['"臺灣 PHP" 共 6 個字，但占 10 個位元組。', '以 substr 切中文得到不完整的位元組，mb_check_encoding 因此回傳 false。', '\\X 比對一個畫面上的字，家庭表情算 1 個。', 'preg_match 找到為 1、找不到為 0、樣式或編碼錯誤為 false，因此用 === 1 判斷。', 'str_contains 搜尋空字串一律為 true。'],
    traps: [['用 substr 截斷中文摘要', '出現亂碼，也可能讓 json_encode 失敗。使用 mb_substr。'], ['用 str_replace 移除 <script> 防範 XSS', '有許多繞過方法。輸出時使用 htmlspecialchars。']],
    task: ['寫函式 maskName(string $name): string：兩個字以上時保留第一個字，其餘每個字換成 "○"；一個字或空字串原樣回傳。', c`function maskName(string $name): string
{
    $length = mb_strlen($name);

    return $length < 2 ? $name : mb_substr($name, 0, 1) . str_repeat('○', $length - 1);
}`, ['mb_strlen($name)', 'mb_substr($name, 0, 1)', "str_repeat('○', $length - 1)"], '字數與切割都要使用 mb_ 函式。'],
    quiz: ['strlen("中文") 的結果是多少（UTF-8）？', ['2', '4', '6', '1'], 2, '每個中文字在 UTF-8 占 3 個位元組。'],
    test: { cases: ['一般標題超過長度應截斷並加上省略號。', '剛好等於長度、含換行與連續空白、空字串。', '結果必須永遠是合法的 UTF-8，而且不可超過指定字數。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function excerpt(string $text, int $length): string
{
    if ($length < 1) {
        throw new InvalidArgumentException('length must be positive');
    }
    $text = trim(preg_replace('/\s+/u', ' ', $text) ?? '');

    return mb_strlen($text) <= $length ? $text : mb_substr($text, 0, $length - 1) . '…';
}

final class ExcerptTest extends TestCase
{
    #[TestWith(['程式設計入門', 4, '程式設…'])]
    #[TestWith(['程式設計', 4, '程式設計'])]
    #[TestWith(["  a \n\t b ", 10, 'a b'])]
    #[TestWith(['', 5, ''])]
    #[TestWith(['abc', 1, '…'])]
    public function testExcerpt(string $text, int $length, string $expected): void
    {
        $this->assertSame($expected, excerpt($text, $length));
    }

    public function testResultIsAlwaysValid(): void
    {
        foreach (range(1, 12) as $length) {
            $result = excerpt('臺灣 PHP 課程 é 👍', $length);
            $this->assertTrue(mb_check_encoding($result, 'UTF-8'));
            $this->assertLessThanOrEqual($length, mb_strlen($result));
        }
    }

    public function testRejectsInvalidLength(): void
    {
        $this->expectException(InvalidArgumentException::class);
        excerpt('abc', 0);
    }
}`, debug: '出現亂碼時，以 bin2hex 查看實際位元組，並確認檔案、資料庫連線（utf8mb4）與網頁 Content-Type 都使用 UTF-8。json_encode 失敗則以 json_last_error_msg() 確認是否為 Malformed UTF-8。', quiz: ['測試為什麼檢查 mb_check_encoding？', ['確認是中文', '截斷可能切壞字元，產生不合法的 UTF-8', '計算長度', '提高效能'], 1, '這能抓到誤用 substr 所造成的錯誤。'] }
  },
  arrays: {
    why: 'PHP 的 array 同時扮演清單與字典：[1, 2] 的鍵是連續整數，["name" => "Ada"] 則以文字為鍵，而且會保留加入順序。陣列在指定與傳入函式時是「值」，修改副本不會影響原本的陣列；實際上會等到寫入時才複製，因此讀取大陣列並不浪費。\n\narray_map 轉換、array_filter 篩選、array_reduce 彙總，usort 則以自訂規則排序。要留意 array_filter 會保留原本的鍵，轉成 JSON 時可能從陣列變成物件，需要時以 array_values 重新編號。固定欄位的資料到處以陣列傳遞時，容易拼錯鍵名，應改用類別；大量資料則使用 Generator。',
    code: c`<?php

declare(strict_types=1);

$students = [
    ['name' => 'Ada', 'class' => 1, 'score' => 92],
    ['name' => 'Bo', 'class' => 2, 'score' => 58],
    ['name' => 'Cat', 'class' => 1, 'score' => 75],
];

$passed = array_filter($students, fn (array $s): bool => $s['score'] >= 60);
echo json_encode(array_keys($passed)), ' ', implode(', ', array_column($passed, 'name')), PHP_EOL;
echo json_encode(array_column($students, 'score', 'name')), PHP_EOL;

$byClass = [];
foreach ($students as ['name' => $name, 'class' => $class]) {
    $byClass[$class][] = $name;
}
echo json_encode($byClass), PHP_EOL;

usort($students, fn (array $a, array $b): int => [$b['score'], $a['name']] <=> [$a['score'], $b['name']]);
echo implode(' > ', array_column($students, 'name')), PHP_EOL;

$copy = $students;
$copy[0]['name'] = '改名';
echo $students[0]['name'], ' ', array_sum(array_column($students, 'score')) / count($students), PHP_EOL;

$options = [...['page' => 1, 'size' => 20], ...['size' => 50]];
[$first, , $third] = [10, 20, 30];
echo json_encode($options), " {$first} {$third}", PHP_EOL;

var_dump(in_array('1', [1, 2]), in_array('1', [1, 2], true), array_is_list([1 => 'a']));
var_dump(isset($options['none']), array_key_exists('x', ['x' => null]), isset(['x' => null]['x']));
echo json_encode(array_unique([3, 1, 3])), ' ', json_encode(array_slice([1, 2, 3, 4], 1, 2)), PHP_EOL;`,
    out: '[0,2] Ada, Cat\n{"Ada":92,"Bo":58,"Cat":75}\n{"1":["Ada","Cat"],"2":["Bo"]}\nAda > Cat > Bo\nAda 75\n{"page":1,"size":50} 10 30\nbool(true)\nbool(false)\nbool(false)\nbool(false)\nbool(true)\nbool(false)\n[3,1] [2,3]',
    walk: ['篩選後鍵是 0 與 2，並未重新編號。', 'foreach 中可直接拆解陣列，取得需要的欄位。', '以陣列比較可一次完成多個排序條件：分數高的在前，同分依名稱。', '修改 $copy 不影響 $students。', 'in_array 預設寬鬆比較，應加上第三個參數 true。', 'isset 對值為 null 的鍵回傳 false，要判斷鍵是否存在用 array_key_exists。'],
    traps: [['foreach ($items as &$item) 之後繼續使用 $item', '參照仍指向最後一個元素，會意外改到它。迴圈後 unset($item)，或改用 array_map。'], ['把篩選結果直接 json_encode', '鍵不連續時會變成 JSON 物件。先呼叫 array_values。']],
    task: ['寫函式 indexBy(array $rows, string $key): array，把資料列轉成以指定欄位的值為鍵的陣列；缺少該欄位的列略過。', c`function indexBy(array $rows, string $key): array
{
    $result = [];
    foreach ($rows as $row) {
        if (isset($row[$key])) {
            $result[$row[$key]] = $row;
        }
    }

    return $result;
}`, ['foreach ($rows as $row)', 'isset($row[$key])', '$result[$row[$key]] = $row'], '以欄位值當作鍵，存入整列資料。'],
    quiz: ['array_filter 之後想得到從 0 開始的連續索引，應呼叫什麼？', ['array_keys', 'array_values', 'array_flip', 'sort'], 1, 'array_filter 會保留原本的鍵。'],
    test: { cases: ['排名應依分數由高到低排列。', '同分依名稱排序；空清單得到空結果。', '結果必須是可輸出成 JSON 陣列的 list，且不可修改原資料。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

function ranking(array $students, int $minimum): array
{
    $passed = array_filter($students, fn (array $s): bool => $s['score'] >= $minimum);
    usort($passed, fn (array $a, array $b): int => [$b['score'], $a['name']] <=> [$a['score'], $b['name']]);

    return array_column($passed, 'name');
}

final class RankingTest extends TestCase
{
    private array $students = [
        ['name' => 'Bo', 'score' => 58],
        ['name' => 'Cat', 'score' => 80],
        ['name' => 'Ada', 'score' => 80],
        ['name' => 'Dan', 'score' => 95],
    ];

    public function testSortsByScoreThenName(): void
    {
        $this->assertSame(['Dan', 'Ada', 'Cat'], ranking($this->students, 60));
    }

    public function testBoundaryAndEmpty(): void
    {
        $this->assertContains('Bo', ranking($this->students, 58));
        $this->assertNotContains('Bo', ranking($this->students, 59));
        $this->assertSame([], ranking([], 60));
    }

    public function testReturnsListWithoutChangingInput(): void
    {
        $before = $this->students;
        $this->assertTrue(array_is_list(ranking($this->students, 60)));
        $this->assertSame($before, $this->students);
    }
}`, debug: '「Undefined array key」時，以 var_dump(array_keys($row)) 查看實際的鍵，注意大小寫與空白。排序結果不對，先確認比較函式回傳整數而不是 bool。前端收到物件而不是陣列，則檢查是否漏了 array_values。', quiz: ['array_is_list 檢查什麼？', ['是否為空', '鍵是否為從 0 開始的連續整數', '元素型別是否相同', '是否已排序'], 1, '只有這種陣列轉成 JSON 時才會是 [...]。'] }
  },
  'control-flow': {
    why: 'if 適合範圍與複雜條件；match 適合依一個值選擇結果，它使用嚴格比較、有回傳值、不會往下掉到其他分支，而且沒有符合的項目時會拋出 UnhandledMatchError，可避免遺漏。舊式 switch 使用寬鬆比較且需要 break，新程式優先使用 match。\n\nforeach 用於走訪資料，for 用於需要計數的情況，while 用於次數未知的情況。break 離開迴圈，continue 跳到下一輪。先用提早 return 處理例外情形，可避免層層巢狀的 if。&& 與 || 會短路，右側可能不執行；建議不要使用 and 與 or，它們的優先順序低於 =，容易得到意外結果。',
    code: c`<?php

declare(strict_types=1);

function grade(int $score): string
{
    if ($score < 0 || $score > 100) {
        throw new RangeException("score out of range: {$score}");
    }

    return match (true) {
        $score >= 90 => 'A',
        $score >= 60 => 'B',
        default => 'C',
    };
}

function price(string $plan, int $months): int
{
    $monthly = match ($plan) {
        'basic', 'student' => 100,
        'pro' => 250,
    };

    return $monthly * $months;
}

echo grade(90), grade(60), grade(59), ' ', price('student', 3), PHP_EOL;

foreach ([fn () => grade(101), fn () => price('vip', 1)] as $action) {
    try {
        $action();
    } catch (RangeException | UnhandledMatchError $error) {
        echo $error::class, PHP_EOL;
    }
}

for ($i = 1; $i <= 5; $i++) {
    if ($i === 2) {
        continue;
    }
    if ($i === 5) {
        break;
    }
    echo $i, ' ';
}
echo '結束時 i=', $i, PHP_EOL;

$number = 27;
$steps = 0;
while ($number !== 1) {
    $number = $number % 2 === 0 ? intdiv($number, 2) : $number * 3 + 1;
    $steps++;
}
echo $steps, PHP_EOL;

$result = false or true;
var_dump($result, false || true);`,
    out: 'ABC 300\nRangeException\nUnhandledMatchError\n1 3 4 結束時 i=5\n111\nbool(false)\nbool(true)',
    walk: ['match (true) 由上而下找第一個成立的條件，順序很重要。', '方案 vip 沒有對應項目，match 直接拋出錯誤，不會默默回傳 null。', 'catch 可用 | 同時處理多種類型。', '$result = false or true 會先完成指定，所以 $result 是 false。'],
    traps: [['match 沒有 default，又直接傳入使用者輸入', '未知值會產生 500 錯誤。先驗證輸入，或在邊界加上 default。'], ['switch 忘了 break', '會繼續執行下一個 case。改用 match。']],
    task: ['寫函式 shippingFee(int $total, string $region): int：滿 1000 免運回傳 0；否則 "local" 為 60、"island" 為 150，其他地區拋出 InvalidArgumentException。', c`function shippingFee(int $total, string $region): int
{
    $fee = match ($region) {
        'local' => 60,
        'island' => 150,
        default => throw new InvalidArgumentException("unknown region: {$region}"),
    };

    return $total >= 1000 ? 0 : $fee;
}`, ['match ($region)', "'local' => 60", 'default => throw new InvalidArgumentException(', '$total >= 1000 ? 0 : $fee'], 'throw 可以直接寫在 match 的分支中。'],
    quiz: ['match 沒有任何符合的分支，也沒有 default 時會怎樣？', ['回傳 null', '回傳 false', '拋出 UnhandledMatchError', '執行第一個分支'], 2, '遺漏的情況會立即被發現。'],
    test: { cases: ['各地區與免運門檻的一般計算。', '金額剛好 999、1000 與 0。', '未知地區即使金額達免運也要拒絕；大小寫不同視為未知。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function shippingFee(int $total, string $region): int
{
    $fee = match ($region) {
        'local' => 60,
        'island' => 150,
        default => throw new InvalidArgumentException("unknown region: {$region}"),
    };

    return $total >= 1000 ? 0 : $fee;
}

final class ShippingFeeTest extends TestCase
{
    #[TestWith([500, 'local', 60])]
    #[TestWith([500, 'island', 150])]
    #[TestWith([999, 'local', 60])]
    #[TestWith([1000, 'local', 0])]
    #[TestWith([1000, 'island', 0])]
    #[TestWith([0, 'local', 60])]
    public function testFee(int $total, string $region, int $expected): void
    {
        $this->assertSame($expected, shippingFee($total, $region));
    }

    #[TestWith([500, 'moon'])]
    #[TestWith([5000, 'moon'])]
    #[TestWith([500, 'Local'])]
    #[TestWith([500, ''])]
    public function testRejectsUnknownRegion(int $total, string $region): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->expectExceptionMessage('unknown region');
        shippingFee($total, $region);
    }
}`, debug: '走錯分支時，在判斷前以 var_dump 輸出變數，確認型別也相同：match 中的 1 與 "1" 不相等。迴圈不停止則輸出每輪的條件變數，確認它確實有改變。', quiz: ['為什麼測試金額 999 與 1000？', ['數字好記', '它們位於門檻兩側，可發現 > 與 >= 寫錯', '一定會免運', '避免負數'], 1, '條件判斷的錯誤最常出現在邊界。'] }
  },
  functions: {
    why: '函式把輸入轉成輸出，應標示參數與回傳型別。參數可有預設值，也能以名稱傳入，例如 paginate(size: 50)，當參數較多時更清楚；但參數名稱因此成為公開介面，改名會影響呼叫者。...$items 收集不定數量的參數。\n\n匿名函式以 use 捕捉外部變數，預設在建立時複製當時的值；箭頭函式 fn 自動捕捉，且只能是一個運算式。strlen(...) 可取得現有函式的參照，直接傳給 array_map。函式內讀不到外部的全域變數，需要的資料應由參數傳入，避免使用 global，因為隱藏的相依會讓測試困難。盡量回傳新值，而不是以 & 參照修改呼叫者的變數。',
    code: c`<?php

declare(strict_types=1);

function paginate(array $items, int $page = 1, int $size = 2): array
{
    return array_slice($items, ($page - 1) * $size, $size);
}

function total(int ...$numbers): int
{
    return array_sum($numbers);
}

function pipe(callable ...$steps): Closure
{
    return fn (mixed $value): mixed => array_reduce($steps, fn (mixed $carry, callable $step): mixed => $step($carry), $value);
}

echo json_encode(paginate(['a', 'b', 'c'], page: 2)), ' ', total(1, 2, 3), ' ', total(...[4, 5]), PHP_EOL;

$rate = 5;
$taxed = fn (int $price): int => $price + intdiv($price * $rate, 100);
$fixed = function (int $price) use ($rate): int {
    return $price + $rate;
};
$rate = 100;
echo $taxed(200), ' ', $fixed(200), PHP_EOL;

$count = 0;
$increase = function () use (&$count): int {
    return ++$count;
};
$increase();
$increase();
echo $count, PHP_EOL;

$slug = pipe(trim(...), strtolower(...), fn (string $s): string => str_replace(' ', '-', $s));
echo $slug('  Hello PHP World '), PHP_EOL;

function counter(): int
{
    static $calls = 0;

    return ++$calls;
}
counter();
echo counter(), PHP_EOL;

try {
    paginate(items: [], pages: 3);
} catch (Error $error) {
    echo $error->getMessage(), PHP_EOL;
}`,
    out: '["c"] 6 9\n210 205\n2\nhello-php-world\n2\nUnknown named parameter $pages',
    walk: ['page: 2 以名稱指定，不需要依照順序。', '箭頭函式在建立時就捕捉 $rate 的值，因此仍以 5% 計算。', 'use (&$count) 捕捉參照，內部修改會反映到外部。', 'trim(...) 產生可傳遞的函式物件，拼錯名稱會立即報錯。', 'static 變數在呼叫之間保留，會造成隱藏狀態，應少用。'],
    traps: [['在函式內使用外部變數卻得到 Undefined variable', '函式有自己的作用域。以參數傳入，或在匿名函式使用 use。'], ['參數預設值寫在必要參數之前', '呼叫者無法省略，新版 PHP 也會警告。必要參數放在前面。']],
    task: ['寫函式 multiplier(int $factor): Closure，回傳一個把整數乘上 $factor 的箭頭函式。', c`function multiplier(int $factor): Closure
{
    return fn (int $number): int => $number * $factor;
}`, ['return fn (int $number): int', '$number * $factor'], '箭頭函式會自動捕捉 $factor。'],
    quiz: ['匿名函式的 use ($rate) 會在什麼時候取得 $rate 的值？', ['每次執行時', '建立匿名函式時', '程式結束時', '從不取得'], 1, '要跟著外部變數改變，才使用 use (&$rate)。'],
    test: { cases: ['第二頁應回傳正確項目。', '最後一頁不足、超出範圍、剛好整除。', '頁碼或每頁數量不合法時拒絕，並限制每頁上限。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function paginate(array $items, int $page = 1, int $size = 20): array
{
    if ($page < 1 || $size < 1) {
        throw new InvalidArgumentException('page and size must be positive');
    }
    $size = min($size, 100);

    return array_slice($items, ($page - 1) * $size, $size);
}

final class PaginateTest extends TestCase
{
    #[TestWith([1, [1, 2]])]
    #[TestWith([3, [5]])]
    #[TestWith([4, []])]
    public function testReturnsRequestedPage(int $page, array $expected): void
    {
        $this->assertSame($expected, paginate([1, 2, 3, 4, 5], page: $page, size: 2));
    }

    public function testDefaultsAndLimit(): void
    {
        $items = range(1, 300);
        $this->assertCount(20, paginate($items));
        $this->assertCount(100, paginate($items, size: 5000));
    }

    #[TestWith([0, 10])]
    #[TestWith([-1, 10])]
    #[TestWith([1, 0])]
    public function testRejectsInvalidInput(int $page, int $size): void
    {
        $this->expectException(InvalidArgumentException::class);
        paginate([1], $page, $size);
    }
}`, debug: '回傳 null 而型別不符，通常是某條路徑忘了 return。閉包結果不如預期，檢查是捕捉值還是參照。以 debug_print_backtrace() 可查看函式由誰呼叫。', quiz: ['為什麼要限制每頁最多 100 筆？', ['陣列只能存 100 筆', '避免使用者要求過大的資料量拖慢系統', 'PHP 規定', '方便排序'], 1, '來自請求的數量都應設定合理上限。'] }
  },
  'input-validation': {
    why: '來自網址、表單、Cookie、上傳檔案與其他服務的資料都不可信任。驗證的目的是把外部字串轉成程式可以放心使用的值，而且只在邊界做一次，之後以型別保證。採用允許清單（列出可接受的值）比排除危險內容可靠。\n\nfilter_var 可驗證整數、電子郵件、網址與布林值，失敗時回傳 false。因為 0 也視為 false，必須用 === false 判斷。欄位可能不存在，也可能是陣列，例如 ?name[]=x，因此要先檢查 is_string。所有錯誤應一次收集並對應欄位名稱，方便使用者修正。驗證與跳脫是兩件事：驗證在輸入時做，跳脫則在輸出到 HTML 或 SQL 時依情境處理。',
    code: c`<?php

declare(strict_types=1);

final class ValidationFailed extends Exception
{
    /** @param array<string, string> $errors */
    public function __construct(public readonly array $errors)
    {
        parent::__construct('invalid input');
    }
}

final readonly class CourseInput
{
    private function __construct(public string $title, public int $hours, public string $level, public ?string $email)
    {
    }

    public static function from(array $input): self
    {
        $errors = [];
        $title = is_string($input['title'] ?? null) ? trim($input['title']) : '';
        if ($title === '' || mb_strlen($title) > 50) {
            $errors['title'] = '標題必填，最多 50 字';
        }
        $hours = filter_var($input['hours'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 200]]);
        if ($hours === false) {
            $errors['hours'] = '時數須為 0 到 200 的整數';
        }
        $level = $input['level'] ?? 'basic';
        if (!in_array($level, ['basic', 'advanced'], true)) {
            $errors['level'] = '難度不正確';
        }
        $email = ($input['email'] ?? '') === '' ? null : filter_var($input['email'], FILTER_VALIDATE_EMAIL);
        if ($email === false) {
            $errors['email'] = '電子郵件格式不正確';
        }

        return $errors === [] ? new self($title, $hours, $level, $email) : throw new ValidationFailed($errors);
    }
}

$samples = [
    ['title' => ' PHP ', 'hours' => '0', 'email' => 'ada@example.com'],
    ['title' => ['x'], 'hours' => '12abc', 'level' => 'expert', 'email' => 'nope'],
    [],
];
foreach ($samples as $sample) {
    try {
        echo json_encode(CourseInput::from($sample)), PHP_EOL;
    } catch (ValidationFailed $failed) {
        echo json_encode($failed->errors, JSON_UNESCAPED_UNICODE), PHP_EOL;
    }
}
var_dump(filter_var('yes', FILTER_VALIDATE_BOOL), filter_var('maybe', FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE));`,
    out: '{"title":"PHP","hours":0,"level":"basic","email":"ada@example.com"}\n{"title":"標題必填，最多 50 字","hours":"時數須為 0 到 200 的整數","level":"難度不正確","email":"電子郵件格式不正確"}\n{"title":"標題必填，最多 50 字","hours":"時數須為 0 到 200 的整數"}\nbool(true)\nNULL',
    walk: ['建構子設為 private，只能透過 from 建立，因此拿到 CourseInput 就代表已通過驗證。', 'hours 為 "0" 是合法值，以 === false 判斷才不會誤拒。', 'title 傳入陣列時不會產生錯誤，而是得到清楚的欄位訊息。', '一次收集所有錯誤，使用者不必反覆送出。', 'FILTER_NULL_ON_FAILURE 可區分「否」與「無法辨識」。'],
    traps: [['if (!filter_var($x, FILTER_VALIDATE_INT))', '輸入 "0" 會被誤判。改用 === false。'], ['驗證後仍繼續使用原始的 $_POST', '可能包含未驗證的欄位。只使用驗證後的物件。']],
    task: ['寫函式 parsePage(mixed $value): int：是 1 到 1000 的整數就回傳該值，否則回傳 1。', c`function parsePage(mixed $value): int
{
    $page = filter_var($value, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 1000]]);

    return $page === false ? 1 : $page;
}`, ['FILTER_VALIDATE_INT', "'min_range' => 1", '$page === false'], '驗證失敗時 filter_var 回傳 false。'],
    quiz: ['filter_var("0", FILTER_VALIDATE_INT) 成功時回傳什麼？', ['false', 'null', '整數 0', 'true'], 2, '因此不能用 ! 判斷失敗，要與 false 做嚴格比較。']
  },
  exceptions: {
    why: 'Throwable 有兩大類：Error 多半是程式錯誤（型別不符、除以零），Exception 則是執行時可能遇到的狀況。只捕捉能處理的類型，其他讓它往上傳，由程式入口統一記錄並回應。catch 之後什麼都不做會讓問題消失，之後極難追查。\n\n把底層錯誤轉成業務上的錯誤時，將原始例外放進 previous 參數，保留完整原因。finally 無論成功或失敗都會執行，適合釋放資源；避免在其中 return，否則會蓋掉例外。舊函式可能只發出警告並回傳 false，例如 file_get_contents，因此要檢查回傳值，或以 set_error_handler 統一轉成 ErrorException。給使用者的訊息要簡單，細節只寫入紀錄。',
    code: c`<?php

declare(strict_types=1);

final class CourseNotFound extends RuntimeException
{
    public static function withId(int $id): self
    {
        return new self("course {$id} not found");
    }
}

final class StorageFailed extends RuntimeException
{
}

function loadCourse(int $id): string
{
    try {
        return match ($id) {
            1 => 'PHP',
            2 => json_decode('{broken', flags: JSON_THROW_ON_ERROR),
            default => throw CourseNotFound::withId($id),
        };
    } catch (JsonException $error) {
        throw new StorageFailed("cannot read course {$id}", previous: $error);
    } finally {
        echo "[關閉 {$id}] ";
    }
}

/** @return array{int, string} 狀態碼與給使用者的訊息 */
function respond(callable $action): array
{
    try {
        return [200, $action()];
    } catch (CourseNotFound $error) {
        return [404, $error->getMessage()];
    } catch (Throwable $error) {
        $reason = $error->getPrevious() === null ? '無' : $error->getPrevious()::class;
        echo '紀錄：', $error::class, "，原因：{$reason} ";

        return [500, '系統發生錯誤，請稍後再試'];
    }
}

foreach ([1, 2, 9] as $id) {
    echo implode(' ', respond(fn () => loadCourse($id))), PHP_EOL;
}
echo implode(' ', respond(fn () => (string) intdiv(1, 0))), PHP_EOL;

set_error_handler(function (int $level, string $message, string $file, int $line): never {
    throw new ErrorException($message, 0, $level, $file, $line);
});
try {
    file_get_contents('/no/such/file');
} catch (ErrorException $error) {
    echo '警告變成例外：', $error::class, PHP_EOL;
}
restore_error_handler();`,
    out: '[關閉 1] 200 PHP\n[關閉 2] 紀錄：StorageFailed，原因：JsonException 500 系統發生錯誤，請稍後再試\n[關閉 9] 404 course 9 not found\n紀錄：DivisionByZeroError，原因：無 500 系統發生錯誤，請稍後再試\n警告變成例外：ErrorException',
    walk: ['CourseNotFound 屬於預期情況，可直接告訴使用者。', '未預期的錯誤只顯示通用訊息，真正原因寫入紀錄。', 'previous 讓 StorageFailed 仍能追溯到 JSON 錯誤。', 'finally 在回傳或拋出之前都會執行。', '使用 @ 抑制錯誤並不會解決問題，轉成例外才能處理。'],
    traps: [['catch (Exception $e) {} 空白處理', '問題完全隱藏，也抓不到 TypeError 這類 Error。至少記錄後重新拋出。'], ['把 $e->getMessage() 直接顯示給使用者', '可能洩漏 SQL 或路徑。只顯示自己定義的安全訊息。']],
    task: ['寫函式 decodeConfig(string $json): array：解析 JSON，失敗時拋出 RuntimeException("invalid config")，並保留原始 JsonException。', c`function decodeConfig(string $json): array
{
    try {
        return json_decode($json, true, flags: JSON_THROW_ON_ERROR);
    } catch (JsonException $error) {
        throw new RuntimeException('invalid config', previous: $error);
    }
}`, ['JSON_THROW_ON_ERROR', 'catch (JsonException $error)', "throw new RuntimeException('invalid config'", 'previous: $error'], '以具名參數 previous 傳入原始例外。'],
    quiz: ['轉換例外時為什麼要傳入 previous？', ['讓程式繼續執行', '保留原始錯誤，方便找出真正原因', '隱藏錯誤', '改變狀態碼'], 1, '紀錄中會同時顯示兩層錯誤與發生位置。']
  },
  'files-json': {
    why: '小檔案可用 file_get_contents 一次讀取，大檔案則以 fopen 搭配 fgets 逐行處理，避免用盡記憶體。這些函式失敗時回傳 false 並發出警告，必須檢查。寫入重要檔案時，先寫到同一資料夾的暫存檔再 rename，讀者就不會看到寫到一半的內容；LOCK_EX 則能避免兩個程序同時寫入。\n\nJSON 一律加上 JSON_THROW_ON_ERROR，否則失敗只會得到 null。解析後仍要驗證結構。路徑含有使用者輸入時，"../" 可能跳出指定資料夾，應以 realpath 取得真正位置並確認仍在允許的目錄內；更好的做法是不使用輸入的檔名，改以自己產生的識別碼對應。絕不可對不可信的資料使用 unserialize。',
    code: c`<?php

declare(strict_types=1);

function saveJson(string $path, array $data): void
{
    $json = json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    $temporary = tempnam(dirname($path), 'tmp');
    if ($temporary === false || file_put_contents($temporary, $json) !== strlen($json) || !rename($temporary, $path)) {
        throw new RuntimeException("cannot write {$path}");
    }
}

function loadJson(string $path): array
{
    if (!is_file($path)) {
        return [];
    }
    $data = json_decode((string) file_get_contents($path), true, flags: JSON_THROW_ON_ERROR);

    return is_array($data) ? $data : throw new UnexpectedValueException('expected an object or list');
}

function resolveInside(string $folder, string $name): string
{
    $root = realpath($folder);
    $path = realpath("{$folder}/{$name}");
    if ($root === false || $path === false || !str_starts_with($path, $root . DIRECTORY_SEPARATOR)) {
        throw new InvalidArgumentException('file is not available');
    }

    return $path;
}

$folder = sys_get_temp_dir() . '/php-lesson-' . bin2hex(random_bytes(4));
mkdir($folder);
try {
    saveJson("{$folder}/course.json", ['title' => '程式', 'hours' => 40]);
    echo loadJson("{$folder}/course.json")['title'], ' ', count(loadJson("{$folder}/none.json")), PHP_EOL;

    $file = fopen("{$folder}/scores.csv", 'w+');
    foreach ([['name', 'score'], ['Lin, Ada', '90'], ['Bo', '81']] as $row) {
        fputcsv($file, $row, escape: '');
    }
    rewind($file);
    $header = fgetcsv($file, escape: '');
    $total = 0;
    while (($row = fgetcsv($file, escape: '')) !== false) {
        $total += (int) array_combine($header, $row)['score'];
    }
    fclose($file);
    echo $total, ' ', basename(resolveInside($folder, 'scores.csv')), PHP_EOL;

    foreach (['../../etc/passwd', 'none.txt'] as $name) {
        try {
            resolveInside($folder, $name);
        } catch (InvalidArgumentException $error) {
            echo $name, '：', $error->getMessage(), PHP_EOL;
        }
    }
    file_put_contents("{$folder}/bad.json", '{"title":');
    loadJson("{$folder}/bad.json");
} catch (JsonException $error) {
    echo '檔案內容損壞：', $error::class, PHP_EOL;
} finally {
    array_map(unlink(...), glob("{$folder}/*"));
    rmdir($folder);
}`,
    out: '程式 0\n171 scores.csv\n../../etc/passwd：file is not available\nnone.txt：file is not available\n檔案內容損壞：JsonException',
    walk: ['rename 在同一個檔案系統內是一次完成的替換。', 'fputcsv 會為含有逗號的名字加上引號，不可自己用 explode 解析 CSV。', 'escape: "" 使用標準 CSV 格式，新版 PHP 要求明確指定。', 'realpath 會解析 ../ 與符號連結，檔案不存在時回傳 false。', '加上 DIRECTORY_SEPARATOR 再比對，避免 /data 誤認 /data-private。'],
    traps: [['json_decode 之後沒有檢查 null', '格式錯誤時會繼續用空資料執行。加上 JSON_THROW_ON_ERROR。'], ['include $_GET["page"] . ".php"', '可能執行任意檔案。以允許清單對應檔名。']],
    task: ['寫函式 countLines(string $path): int：逐行讀取並計算非空白行數，無法開啟時拋出 RuntimeException，最後必須關閉檔案。', c`function countLines(string $path): int
{
    $file = @fopen($path, 'r');
    if ($file === false) {
        throw new RuntimeException("cannot open {$path}");
    }
    try {
        $count = 0;
        while (($line = fgets($file)) !== false) {
            $count += trim($line) === '' ? 0 : 1;
        }

        return $count;
    } finally {
        fclose($file);
    }
}`, ['throw new RuntimeException(', 'fgets($file)) !== false', "trim($line) === ''", 'fclose($file)'], '關閉檔案寫在 finally，任何情況都會執行。'],
    quiz: ['先寫入暫存檔再 rename，好處是什麼？', ['檔案變小', '中途失敗不會破壞原檔案，讀者也看不到不完整內容', '自動加密', '不需要權限'], 1, '同一檔案系統內的 rename 是一次完成。']
  }
};
