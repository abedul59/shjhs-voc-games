import { code as c } from '../code.js';

export default {
  classes: {
    why: '類別把資料與操作放在一起，並確保資料維持合理狀態。屬性預設應為 private，只開放必要的方法，外部就無法把物件改成不合法的樣子。建構子屬性提升（constructor promotion）可在參數前加上 public、private，省去重複宣告與指定。\n\nreadonly 屬性只能指定一次，適合建立後不變的資料。變數儲存的是物件的識別，把物件指定給另一個變數或傳入函式並不會複製，兩邊操作的是同一個物件；需要獨立副本時使用 clone，且預設只複製最外層。static 成員屬於類別本身，適合具名建構方法，不適合保存可變的共用狀態。沒有打算讓人繼承的類別應加上 final。',
    code: c`<?php

declare(strict_types=1);

final class Course
{
    /** @var list<string> */
    private array $students = [];

    public function __construct(
        public readonly int $id,
        private string $title,
        private readonly int $capacity = 2,
    ) {
        $this->rename($title);
        if ($capacity < 1) {
            throw new InvalidArgumentException('capacity must be positive');
        }
    }

    public static function fromArray(array $row): self
    {
        return new self((int) $row['id'], $row['title'], (int) ($row['capacity'] ?? 2));
    }

    public function rename(string $title): void
    {
        $title = trim($title);
        if ($title === '') {
            throw new InvalidArgumentException('title is required');
        }
        $this->title = $title;
    }

    public function title(): string
    {
        return $this->title;
    }

    public function enroll(string $name): bool
    {
        if (count($this->students) >= $this->capacity || in_array($name, $this->students, true)) {
            return false;
        }
        $this->students[] = $name;

        return true;
    }

    public function count(): int
    {
        return count($this->students);
    }
}

$course = Course::fromArray(['id' => '7', 'title' => ' PHP ']);
var_dump($course->enroll('Ada'), $course->enroll('Ada'), $course->enroll('Bo'), $course->enroll('Cat'));

$same = $course;
$copy = clone $course;
$same->rename('進階 PHP');
echo $course->title(), ' / ', $copy->title(), ' ', $course->count(), PHP_EOL;
var_dump($course === $same, $course == $copy, $course instanceof Course);

foreach ([fn () => $course->id = 9, fn () => $course->rename(' '), fn () => $course->students] as $action) {
    try {
        $action();
    } catch (Throwable $error) {
        echo $error::class, '：', $error->getMessage(), PHP_EOL;
    }
}`,
    out: 'bool(true)\nbool(false)\nbool(true)\nbool(false)\n進階 PHP / PHP 2\nbool(true)\nbool(false)\nbool(true)\nError：Cannot modify readonly property Course::$id\nInvalidArgumentException：title is required\nError：Cannot access private property Course::$students',
    walk: ['建構子呼叫 rename，建立與改名使用同一套檢查。', '名額與重複檢查寫在 enroll 內，外部無法繞過。', '$same 與 $course 是同一個物件，clone 則是獨立的。', '物件的 === 判斷是否為同一個，== 則比較類別與屬性值。', '讀取 private 屬性與修改 readonly 屬性都會拋出 Error。'],
    traps: [['為每個屬性都寫 getter 與 setter', '等於公開資料，規則無處安放。提供 enroll、rename 這類有意義的操作。'], ['clone 含有物件屬性的物件', '內層物件仍共用。在 __clone 中另外複製。']],
    task: ['寫 final class Counter：private int $value 從 0 開始；increment(): void 加 1，value(): int 回傳目前數值。', c`final class Counter
{
    private int $value = 0;

    public function increment(): void
    {
        $this->value++;
    }

    public function value(): int
    {
        return $this->value;
    }
}`, ['private int $value = 0;', 'public function increment(): void', '$this->value++', 'return $this->value;'], '屬性設為 private，只透過方法改變。'],
    quiz: ['$b = $a（$a 是物件）之後修改 $b 的屬性，$a 會如何？', ['不受影響', '也會看到改變，因為是同一個物件', '變成 null', '拋出錯誤'], 1, '需要獨立物件時使用 clone。'],
    test: { cases: ['名額內的新學生應報名成功。', '重複報名、剛好額滿、名額為 1。', '空白標題與不合法名額應拒絕，而且改名失敗後保留原標題。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class Course
{
    private array $students = [];

    public function __construct(private string $title, private readonly int $capacity)
    {
        $this->rename($title);
        if ($capacity < 1) {
            throw new InvalidArgumentException('capacity must be positive');
        }
    }

    public function rename(string $title): void
    {
        $this->title = trim($title) === '' ? throw new InvalidArgumentException('title is required') : trim($title);
    }

    public function title(): string
    {
        return $this->title;
    }

    public function enroll(string $name): bool
    {
        if (count($this->students) >= $this->capacity || in_array($name, $this->students, true)) {
            return false;
        }
        $this->students[] = $name;

        return true;
    }
}

final class CourseTest extends TestCase
{
    public function testEnrollmentRules(): void
    {
        $course = new Course('PHP', 2);
        $this->assertTrue($course->enroll('Ada'));
        $this->assertFalse($course->enroll('Ada'));
        $this->assertTrue($course->enroll('Bo'));
        $this->assertFalse($course->enroll('Cat'));
    }

    public function testFailedRenameKeepsTitle(): void
    {
        $course = new Course(' PHP ', 1);
        try {
            $course->rename('  ');
            $this->fail('expected an exception');
        } catch (InvalidArgumentException) {
            $this->assertSame('PHP', $course->title());
        }
    }

    #[TestWith(['', 1])]
    #[TestWith(['PHP', 0])]
    public function testCannotCreateInvalidCourse(string $title, int $capacity): void
    {
        $this->expectException(InvalidArgumentException::class);
        new Course($title, $capacity);
    }
}`, debug: '「must not be accessed before initialization」表示有型別的屬性尚未在建構子指定。物件被意外改變時，以 spl_object_id() 比較是否為同一個物件，再決定是否需要 clone。', quiz: ['改名失敗後為什麼還要檢查原標題？', ['測試 trim', '確認失敗的操作沒有留下改到一半的狀態', '增加斷言數量', '標題會自動清空'], 1, '操作應該完全成功，或完全沒有影響。'] }
  },
  'value-objects': {
    why: '以字串或整數代表電子郵件、金額，任何函式都可能收到不合法的值，因此到處都要重複檢查。Value Object 把規則集中在建構時：只要物件存在，內容就一定正確。它沒有自己的身分，內容相同就視為相等；而且不可變，修改時回傳新的物件。\n\nPHP 8.2 的 readonly class 讓所有屬性只能指定一次，很適合實作。相關運算也應放在裡面，例如 Money 負責檢查幣別是否相同再相加，避免把不同幣別混在一起。並不是每個字串都需要包裝，只有具備規則、單位或運算時才值得。注意 readonly 不會讓屬性中的物件也變成不可變，日期應使用 DateTimeImmutable。',
    code: c`<?php

declare(strict_types=1);

final readonly class Email implements Stringable
{
    public string $value;

    public function __construct(string $value)
    {
        $value = mb_strtolower(trim($value));
        if (filter_var($value, FILTER_VALIDATE_EMAIL) === false) {
            throw new InvalidArgumentException("invalid email: {$value}");
        }
        $this->value = $value;
    }

    public function __toString(): string
    {
        return $this->value;
    }
}

final readonly class Money
{
    public function __construct(public int $cents, public string $currency = 'TWD')
    {
        if (preg_match('/^[A-Z]{3}$/', $currency) !== 1) {
            throw new InvalidArgumentException('invalid currency');
        }
    }

    public function add(self $other): self
    {
        if ($other->currency !== $this->currency) {
            throw new DomainException("cannot add {$other->currency} to {$this->currency}");
        }

        return new self($this->cents + $other->cents, $this->currency);
    }

    public function percent(int $rate): self
    {
        return new self((int) round($this->cents * $rate / 100), $this->currency);
    }

    public function equals(self $other): bool
    {
        return $this->cents === $other->cents && $this->currency === $other->currency;
    }

    public function format(): string
    {
        return $this->currency . ' ' . number_format($this->cents / 100, 2);
    }
}

$email = new Email(' Ada@Example.com ');
echo $email, ' ', $email == new Email('ada@example.com') ? '相等' : '不同', PHP_EOL;

$price = new Money(199_900);
$total = $price->add($price->percent(5));
echo $price->format(), ' → ', $total->format(), PHP_EOL;
var_dump($total->equals(new Money(209_895)));

foreach ([fn () => $price->add(new Money(1, 'USD')), fn () => new Email('ada@'), fn () => $price->cents = 0] as $action) {
    try {
        $action();
    } catch (Throwable $error) {
        echo $error::class, '：', $error->getMessage(), PHP_EOL;
    }
}`,
    out: 'ada@example.com 相等\nTWD 1,999.00 → TWD 2,098.95\nbool(true)\nDomainException：cannot add USD to TWD\nInvalidArgumentException：invalid email: ada@\nError：Cannot modify readonly property Money::$cents',
    walk: ['Email 建立時就統一轉小寫並去除空白，比較結果才會一致。', 'add 回傳新的 Money，原本的 $price 不變。', '不同幣別相加會在發生當下被阻止。', '199_900 中的底線只是方便閱讀的分隔。', '電子郵件 @ 前的部分技術上可能區分大小寫，但多數系統都視為相同。'],
    traps: [['Value Object 提供 setter', '不可變的保證消失。改為回傳新物件的方法。'], ['以 === 比較兩個內容相同的物件', '判斷的是同一個物件。使用 equals 或 ==。']],
    task: ['寫 final readonly class Percentage：建構子接收 public int $value，不在 0 到 100 時拋出 InvalidArgumentException；方法 of(int $cents): int 以 intdiv 計算該百分比。', c`final readonly class Percentage
{
    public function __construct(public int $value)
    {
        if ($value < 0 || $value > 100) {
            throw new InvalidArgumentException('percentage must be between 0 and 100');
        }
    }

    public function of(int $cents): int
    {
        return intdiv($cents * $this->value, 100);
    }
}`, ['final readonly class Percentage', '$value < 0 || $value > 100', 'throw new InvalidArgumentException(', 'intdiv($cents * $this->value, 100)'], '檢查寫在建構子，物件存在就代表數值合法。'],
    quiz: ['兩個 Value Object 在什麼情況下視為相等？', ['記憶體位置相同', '內容相同', '建立時間相同', '變數名稱相同'], 1, '它們沒有身分，只看內容。'],
    test: { cases: ['相加與百分比計算應得到新的正確金額。', '0 元、負數折讓，以及四捨五入。', '不同幣別與錯誤格式應拒絕，運算不可改變原物件。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final readonly class Money
{
    public function __construct(public int $cents, public string $currency)
    {
        if (preg_match('/^[A-Z]{3}\z/', $currency) !== 1) {
            throw new InvalidArgumentException('invalid currency');
        }
    }

    public function add(self $other): self
    {
        if ($other->currency !== $this->currency) {
            throw new DomainException('currencies differ');
        }

        return new self($this->cents + $other->cents, $this->currency);
    }
}

final class MoneyTest extends TestCase
{
    #[TestWith([100, 50, 150])]
    #[TestWith([100, 0, 100])]
    #[TestWith([100, -30, 70])]
    public function testAdds(int $first, int $second, int $expected): void
    {
        $money = new Money($first, 'TWD');
        $result = $money->add(new Money($second, 'TWD'));
        $this->assertEquals(new Money($expected, 'TWD'), $result);
        $this->assertSame($first, $money->cents);
        $this->assertNotSame($money, $result);
    }

    public function testCannotMixCurrencies(): void
    {
        $this->expectException(DomainException::class);
        (new Money(1, 'TWD'))->add(new Money(1, 'USD'));
    }

    #[TestWith([''])]
    #[TestWith(['twd'])]
    #[TestWith(['TWDX'])]
    #[TestWith(["TWD\n"])]
    public function testRejectsInvalidCurrency(string $currency): void
    {
        $this->expectException(InvalidArgumentException::class);
        new Money(1, $currency);
    }
}`, debug: '「Cannot modify readonly property」表示程式仍想就地修改，應改為建立新物件。比較結果不如預期時，先確認建構子是否已統一格式，例如大小寫與前後空白。', quiz: ['樣式結尾為什麼用 \\z 而不是 $？', ['速度較快', '$ 會允許結尾多一個換行，"TWD\\n" 因此通過', '\\z 支援中文', '$ 已停用'], 1, '嚴格驗證時應使用 \\z，或加上 D 修飾符。'] }
  },
  composition: {
    why: '繼承讓子類別取得父類別的全部行為，同時也被它的實作細節綁住：父類別內部稍作修改，子類別就可能出錯。只有在「任何使用父類別的地方，都能安全換成子類別」時才適合繼承。\n\n大多數情況應使用組合：把不同能力拆成小物件，再由外層物件呼叫。需要增加記錄、快取或重試時，以裝飾器包住原物件，不必修改它，也能自由搭配。如此每一部分都能單獨測試與替換。抽象類別適合固定流程、只留少數步驟給子類別完成的情形。沒有明確設計成可繼承的類別應宣告 final，日後需要再開放，比事後收回容易。',
    code: c`<?php

declare(strict_types=1);

interface Notifier
{
    public function send(string $to, string $message): void;
}

final class ConsoleNotifier implements Notifier
{
    public function send(string $to, string $message): void
    {
        echo "→ {$to}：{$message}", PHP_EOL;
    }
}

final class FlakyNotifier implements Notifier
{
    private int $calls = 0;

    public function __construct(private readonly Notifier $inner)
    {
    }

    public function send(string $to, string $message): void
    {
        if (++$this->calls === 1) {
            throw new RuntimeException('連線中斷');
        }
        $this->inner->send($to, $message);
    }
}

final readonly class RetryingNotifier implements Notifier
{
    public function __construct(private Notifier $inner, private int $attempts = 3)
    {
    }

    public function send(string $to, string $message): void
    {
        for ($attempt = 1; ; $attempt++) {
            try {
                $this->inner->send($to, $message);

                return;
            } catch (RuntimeException $error) {
                if ($attempt >= $this->attempts) {
                    throw $error;
                }
                echo "第 {$attempt} 次失敗，重試", PHP_EOL;
            }
        }
    }
}

final readonly class Broadcast implements Notifier
{
    /** @var list<Notifier> */
    private array $notifiers;

    public function __construct(Notifier ...$notifiers)
    {
        $this->notifiers = array_values($notifiers);
    }

    public function send(string $to, string $message): void
    {
        foreach ($this->notifiers as $notifier) {
            $notifier->send($to, $message);
        }
    }
}

$console = new ConsoleNotifier();
$notifier = new Broadcast($console, new RetryingNotifier(new FlakyNotifier($console)));
$notifier->send('Ada', '課程開始');

try {
    (new RetryingNotifier(new FlakyNotifier($console), attempts: 1))->send('Bo', '不會送達');
} catch (RuntimeException $error) {
    echo '放棄：', $error->getMessage(), PHP_EOL;
}`,
    out: '→ Ada：課程開始\n第 1 次失敗，重試\n→ Ada：課程開始\n放棄：連線中斷',
    walk: ['每個類別只負責一件事：輸出、重試或廣播。', '所有類別都實作 Notifier，因此可以任意包裝與組合。', '若改用繼承，要同時支援重試與廣播就必須建立許多子類別。', '最後一次失敗時重新拋出，不會假裝成功。'],
    traps: [['為了共用一個方法而建立 BaseService', '不相關的類別被綁在一起。把方法抽成獨立物件後注入。'], ['子類別覆寫方法後拋出「不支援」', '表示它不能取代父類別。改用較小的介面。']],
    task: ['寫 final class RecordingNotifier implements Notifier：以 public array $messages 記錄每次的 [收件人, 訊息]，再交給注入的 Notifier 送出（介面已存在）。', c`final class RecordingNotifier implements Notifier
{
    public array $messages = [];

    public function __construct(private readonly Notifier $inner)
    {
    }

    public function send(string $to, string $message): void
    {
        $this->messages[] = [$to, $message];
        $this->inner->send($to, $message);
    }
}`, ['implements Notifier', 'private readonly Notifier $inner', '$this->messages[] = [$to, $message]', '$this->inner->send($to, $message)'], '先記錄，再把工作交給內層物件。'],
    taskPre: 'interface Notifier\n{\n    public function send(string $to, string $message): void;\n}\n',
    quiz: ['想替現有的通知類別加上重試，又不修改它，最適合的做法是什麼？', ['複製類別後修改', '以實作相同介面的物件包住它', '全部改成 static', '使用全域變數'], 1, '這就是裝飾器，仍符合原本的介面。'],
    test: { cases: ['前兩次失敗、第三次成功時，訊息只送達一次。', '第一次就成功；次數上限為 1。', '全部失敗時拋出最後的錯誤，非暫時性錯誤不應重試。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

interface Notifier
{
    public function send(string $message): void;
}

final readonly class RetryingNotifier implements Notifier
{
    public function __construct(private Notifier $inner, private int $attempts)
    {
    }

    public function send(string $message): void
    {
        for ($attempt = 1; ; $attempt++) {
            try {
                $this->inner->send($message);

                return;
            } catch (RuntimeException $error) {
                if ($attempt >= $this->attempts) {
                    throw $error;
                }
            }
        }
    }
}

final class FakeNotifier implements Notifier
{
    public int $calls = 0;
    public array $delivered = [];

    public function __construct(private readonly int $failures, private readonly Throwable $error)
    {
    }

    public function send(string $message): void
    {
        if (++$this->calls <= $this->failures) {
            throw $this->error;
        }
        $this->delivered[] = $message;
    }
}

final class RetryingNotifierTest extends TestCase
{
    #[TestWith([0, 1])]
    #[TestWith([2, 3])]
    public function testDeliversExactlyOnce(int $failures, int $calls): void
    {
        $fake = new FakeNotifier($failures, new RuntimeException('offline'));
        (new RetryingNotifier($fake, 3))->send('hi');
        $this->assertSame(['hi'], $fake->delivered);
        $this->assertSame($calls, $fake->calls);
    }

    #[TestWith([1])]
    #[TestWith([3])]
    public function testGivesUpAfterLimit(int $attempts): void
    {
        $fake = new FakeNotifier(99, new RuntimeException('offline'));
        try {
            (new RetryingNotifier($fake, $attempts))->send('hi');
            $this->fail('expected an exception');
        } catch (RuntimeException $error) {
            $this->assertSame('offline', $error->getMessage());
            $this->assertSame($attempts, $fake->calls);
        }
    }

    public function testDoesNotRetryOtherErrors(): void
    {
        $fake = new FakeNotifier(99, new LogicException('bug'));
        try {
            (new RetryingNotifier($fake, 3))->send('hi');
            $this->fail('expected an exception');
        } catch (LogicException) {
            $this->assertSame(1, $fake->calls);
        }
    }
}`, debug: '多層包裝後難以判斷問題位置時，從最內層開始單獨測試，再逐層加入。也可在每層記錄類別名稱，確認實際的包裝順序。', quiz: ['測試為何記錄呼叫次數？', ['計算費用', '只看結果無法得知是否多送或沒有重試', 'PHPUnit 要求', '加快執行'], 1, '重試行為的重點就是次數。'] }
  },
  'interfaces-di': {
    why: '介面定義「需要什麼能力」，不管由誰完成。類別透過建構子接收介面，而不是在內部 new 出具體類別，這就是依賴注入。好處是相依關係一看就知道，也能在測試中換成假的實作，不必連線或等待。\n\n介面應小而專一，由使用者的需求決定；時間、亂數、資料庫與外部服務最值得抽象，單純的計算則不需要。組合物件的程式集中在應用程式入口，稱為 composition root；類別多時可由容器依型別自動建立。不要把容器本身傳入類別再自行取用（service locator），因為那會重新隱藏相依。只有一種實作，而且不需替換時，不必為了形式建立介面。',
    code: c`<?php

declare(strict_types=1);

interface Clock
{
    public function now(): DateTimeImmutable;
}

interface CouponStore
{
    /** @return array{percent: int, expires: string}|null */
    public function find(string $code): ?array;
}

final class SystemClock implements Clock
{
    public function now(): DateTimeImmutable
    {
        return new DateTimeImmutable();
    }
}

final readonly class FixedClock implements Clock
{
    public function __construct(private string $time)
    {
    }

    public function now(): DateTimeImmutable
    {
        return new DateTimeImmutable($this->time);
    }
}

final readonly class MemoryCoupons implements CouponStore
{
    public function __construct(private array $rows)
    {
    }

    public function find(string $code): ?array
    {
        return $this->rows[$code] ?? null;
    }
}

final readonly class Checkout
{
    public function __construct(private CouponStore $coupons, private Clock $clock)
    {
    }

    public function total(int $cents, ?string $code = null): int
    {
        $coupon = $code === null ? null : $this->coupons->find($code);
        if ($coupon === null || $this->clock->now() >= new DateTimeImmutable($coupon['expires'])) {
            return $cents;
        }

        return $cents - intdiv($cents * $coupon['percent'], 100);
    }
}

/** 依建構子型別自動建立物件的最小容器 */
final class Container
{
    public function __construct(private array $factories)
    {
    }

    public function get(string $class): object
    {
        if (isset($this->factories[$class])) {
            return $this->factories[$class]();
        }
        $parameters = (new ReflectionClass($class))->getConstructor()?->getParameters() ?? [];

        return new $class(...array_map(fn (ReflectionParameter $p) => $this->get((string) $p->getType()), $parameters));
    }
}

$coupons = new MemoryCoupons(['FALL' => ['percent' => 20, 'expires' => '2026-10-01']]);
echo (new Checkout($coupons, new FixedClock('2026-09-30 23:59:59')))->total(1000, 'FALL'), PHP_EOL;
echo (new Checkout($coupons, new FixedClock('2026-10-01')))->total(1000, 'FALL'), PHP_EOL;

$container = new Container([Clock::class => fn () => new SystemClock(), CouponStore::class => fn () => $coupons]);
$checkout = $container->get(Checkout::class);
echo $checkout->total(1000), ' ', $checkout->total(1000, 'NONE'), PHP_EOL;`,
    out: '800\n1000\n1000 1000',
    walk: ['Checkout 不知道時間與折扣券來自哪裡，只知道介面。', 'FixedClock 讓到期前後一秒的行為都能驗證。', '容器透過反射讀取建構子的型別，遞迴建立需要的物件。', '實際專案使用 PHP-DI、Laravel 或 Symfony 的容器，不必自行撰寫。'],
    traps: [['在方法中直接寫 new DateTimeImmutable()', '測試結果會隨時間改變。注入 Clock。'], ['每個類別都配一個同名介面', '只有增加檔案，沒有帶來替換性。真正需要替換時再建立。']],
    task: ['寫 final readonly class Greeter：建構子注入 Clock，greet(): string 在 12 點前回傳 "早安"，否則 "午安"（Clock 已存在）。', c`final readonly class Greeter
{
    public function __construct(private Clock $clock)
    {
    }

    public function greet(): string
    {
        return (int) $this->clock->now()->format('G') < 12 ? '早安' : '午安';
    }
}`, ['private Clock $clock', '$this->clock->now()', "format('G')", '< 12'], 'format("G") 取得 0 到 23 的小時。'],
    taskPre: 'interface Clock\n{\n    public function now(): DateTimeImmutable;\n}\n',
    quiz: ['依賴注入最直接的好處是什麼？', ['程式執行較快', '相依清楚可見，測試時能替換成假的實作', '不需要類別', '自動產生資料庫'], 1, '物件不自行建立相依，就能由外部決定使用哪一種。'],
    test: { cases: ['有效期限內應套用折扣。', '到期前一秒有效，到期當下失效。', '不存在的折扣碼以原價計算，未提供代碼時不應查詢。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

interface Clock
{
    public function now(): DateTimeImmutable;
}

interface CouponStore
{
    public function find(string $code): ?array;
}

final readonly class Checkout
{
    public function __construct(private CouponStore $coupons, private Clock $clock)
    {
    }

    public function total(int $cents, ?string $code = null): int
    {
        $coupon = $code === null ? null : $this->coupons->find($code);
        if ($coupon === null || $this->clock->now() >= new DateTimeImmutable($coupon['expires'])) {
            return $cents;
        }

        return $cents - intdiv($cents * $coupon['percent'], 100);
    }
}

final class CheckoutTest extends TestCase
{
    private function clock(string $time): Clock
    {
        $clock = $this->createStub(Clock::class);
        $clock->method('now')->willReturn(new DateTimeImmutable($time));

        return $clock;
    }

    #[TestWith(['2026-09-01', 800])]
    #[TestWith(['2026-09-30 23:59:59', 800])]
    #[TestWith(['2026-10-01 00:00:00', 1000])]
    public function testCouponExpiry(string $now, int $expected): void
    {
        $coupons = $this->createStub(CouponStore::class);
        $coupons->method('find')->willReturn(['percent' => 20, 'expires' => '2026-10-01']);
        $this->assertSame($expected, (new Checkout($coupons, $this->clock($now)))->total(1000, 'FALL'));
    }

    public function testUnknownCouponIsIgnored(): void
    {
        $coupons = $this->createStub(CouponStore::class);
        $coupons->method('find')->willReturn(null);
        $this->assertSame(1000, (new Checkout($coupons, $this->clock('2026-09-01')))->total(1000, 'NONE'));
    }

    public function testDoesNotQueryWithoutCode(): void
    {
        $coupons = $this->createMock(CouponStore::class);
        $coupons->expects($this->never())->method('find');
        $this->assertSame(1000, (new Checkout($coupons, $this->clock('2026-09-01')))->total(1000));
    }
}`, debug: '容器無法建立物件時，依訊息找出是哪個建構子參數：介面需要手動綁定，string 或 int 這類純量也無法自動推斷。測試時若需要準備十幾個假物件，代表類別承擔太多工作。', quiz: ['createStub 與 createMock 的差別是什麼？', ['完全相同', 'stub 只提供固定回傳值，mock 還會驗證是否如預期被呼叫', 'mock 速度較快', 'stub 會連線資料庫'], 1, '大多數測試只需要 stub，互動本身是重點時才用 mock。'] }
  },
  traits: {
    why: 'Trait 是可放進多個類別的程式片段，編譯時相當於把方法複製進去。PHP 只允許繼承一個父類別，Trait 因此常用來共用少量、與業務無關的行為，例如記錄領域事件或軟刪除標記。\n\nTrait 不是型別，不能用來宣告參數；若需要保證具備某些方法，應搭配介面。它也能要求使用者提供方法（abstract）。兩個 Trait 有同名方法時，必須以 insteadof 選擇，並可用 as 取別名。Trait 的缺點是相依關係隱藏：它可能悄悄使用類別的屬性，也難以單獨替換。需要設定、外部資源或多種實作時，改成注入一個服務物件會更清楚。',
    code: c`<?php

declare(strict_types=1);

interface HasEvents
{
    /** @return list<string> */
    public function releaseEvents(): array;
}

trait RecordsEvents
{
    private array $events = [];

    protected function record(string $event): void
    {
        $this->events[] = $this->eventPrefix() . '.' . $event;
    }

    public function releaseEvents(): array
    {
        [$events, $this->events] = [$this->events, []];

        return $events;
    }

    abstract protected function eventPrefix(): string;
}

final class Order implements HasEvents
{
    use RecordsEvents;

    public function pay(): void
    {
        $this->record('paid');
    }

    protected function eventPrefix(): string
    {
        return 'order';
    }
}

$order = new Order();
$order->pay();
echo json_encode($order->releaseEvents()), ' ', json_encode($order->releaseEvents()), PHP_EOL;
var_dump($order instanceof HasEvents, in_array(RecordsEvents::class, class_uses($order), true));

trait Json
{
    public function export(): string
    {
        return json_encode(get_object_vars($this));
    }
}

trait Csv
{
    public function export(): string
    {
        return implode(',', get_object_vars($this));
    }
}

final class Report
{
    use Json, Csv {
        Json::export insteadof Csv;
        Csv::export as exportCsv;
    }

    public function __construct(public string $title = 'PHP', public int $hours = 40)
    {
    }
}

$report = new Report();
echo $report->export(), ' ', $report->exportCsv(), PHP_EOL;

trait CountsInstances
{
    public static int $count = 0;
}
final class A
{
    use CountsInstances;
}
final class B
{
    use CountsInstances;
}
A::$count++;
echo A::$count, ' ', B::$count, PHP_EOL;`,
    out: '["order.paid"] []\nbool(true)\nbool(true)\n{"title":"PHP","hours":40} PHP,40\n1 0',
    walk: ['HasEvents 介面讓其他程式能判斷並取用事件，Trait 只提供實作。', 'releaseEvents 取出後清空，避免同一事件被發送兩次。', 'abstract 方法明確寫出 Trait 需要類別提供什麼。', '同名方法不處理會產生致命錯誤，以 insteadof 選擇、以 as 保留另一個。', '每個使用 Trait 的類別各自擁有一份 static 屬性。'],
    traps: [['把資料庫存取、寄信等功能做成 Trait', '測試無法替換。改成服務物件並注入。'], ['Trait 直接使用 $this->id 卻沒有說明', '使用的類別缺少屬性時才出錯。以 abstract 方法宣告需求。']],
    task: ['寫 trait HasTags：private array $tags = []；addTag(string $tag): void 在尚未存在時加入，tags(): array 回傳全部。', c`trait HasTags
{
    private array $tags = [];

    public function addTag(string $tag): void
    {
        if (!in_array($tag, $this->tags, true)) {
            $this->tags[] = $tag;
        }
    }

    public function tags(): array
    {
        return $this->tags;
    }
}`, ['trait HasTags', 'in_array($tag, $this->tags, true)', '$this->tags[] = $tag', 'return $this->tags;'], 'in_array 的第三個參數設為 true 才是嚴格比較。'],
    quiz: ['函式參數可以宣告成某個 Trait 型別嗎？', ['可以', '不行，Trait 不是型別，應搭配介面', '只有 abstract Trait 可以', '只有 static 方法可以'], 1, '介面負責契約，Trait 只負責共用實作。'],
    test: { cases: ['記錄的事件應依順序取出。', '沒有事件時得到空陣列；取出後應清空。', '不同物件的事件不可互相混雜。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

trait RecordsEvents
{
    private array $events = [];

    public function record(string $event): void
    {
        $this->events[] = $event;
    }

    public function releaseEvents(): array
    {
        [$events, $this->events] = [$this->events, []];

        return $events;
    }
}

final class RecordsEventsTest extends TestCase
{
    private function recorder(): object
    {
        return new class {
            use RecordsEvents;
        };
    }

    public function testReleasesInOrder(): void
    {
        $recorder = $this->recorder();
        $recorder->record('created');
        $recorder->record('paid');
        $this->assertSame(['created', 'paid'], $recorder->releaseEvents());
    }

    public function testReleaseClearsEvents(): void
    {
        $recorder = $this->recorder();
        $this->assertSame([], $recorder->releaseEvents());
        $recorder->record('created');
        $recorder->releaseEvents();
        $this->assertSame([], $recorder->releaseEvents());
    }

    public function testObjectsAreIndependent(): void
    {
        [$first, $second] = [$this->recorder(), $this->recorder()];
        $first->record('created');
        $this->assertSame([], $second->releaseEvents());
        $this->assertCount(1, $first->releaseEvents());
    }
}`, debug: '找不到某個方法從哪裡來時，以 class_uses() 與 ReflectionMethod 的 getFileName() 查詢。出現 collision 錯誤，表示兩個 Trait 有同名方法，需以 insteadof 指定。', quiz: ['為什麼用匿名類別測試 Trait？', ['Trait 不能單獨建立物件，匿名類別可提供最小環境', '匿名類別較安全', 'PHPUnit 限制', '避免使用命名空間'], 0, '這樣測試只專注在 Trait 的行為。'] }
  },
  'namespaces-autoload': {
    why: '命名空間像資料夾一樣分隔類別名稱，讓不同套件都能有自己的 Client 或 Request。檔案開頭以 namespace 宣告，使用其他命名空間的類別時以 use 匯入，並可用 as 改名。Client::class 會得到完整名稱的字串，比手寫字串安全。\n\nPSR-4 規定命名空間與路徑的對應：設定 "App\\\\": "src/" 後，App\\Domain\\Course 必須放在 src/Domain/Course.php，一個檔案一個類別，大小寫完全一致。Composer 依此自動載入，程式入口只需 require vendor/autoload.php。macOS 與 Windows 通常不區分檔名大小寫，Linux 則會，這是「本機正常、上線找不到類別」最常見的原因。',
    code: c`// composer.json
{
    "name": "academy/demo",
    "autoload": {
        "psr-4": { "Academy\\": "src/" },
        "files": ["src/helpers.php"]
    }
}
// src/helpers.php
namespace Academy;

function label(string $text): string
{
    return "【{$text}】";
}
// src/Domain/Course.php
namespace Academy\Domain;

final readonly class Course
{
    public function __construct(public string $title)
    {
    }
}
// src/Http/Course.php
namespace Academy\Http;

use Academy\Domain\Course as DomainCourse;

use function Academy\label;

final readonly class Course
{
    public function __construct(private DomainCourse $course)
    {
    }

    public function render(): string
    {
        return label($this->course->title);
    }
}
// main.php
require __DIR__ . '/vendor/autoload.php';

use Academy\Domain;
use Academy\Http\Course;

var_dump(class_exists('Academy\Domain\course'), class_exists('Academy\Missing'));
echo Course::class, PHP_EOL;
echo (new Course(new Domain\Course('PHP')))->render(), PHP_EOL;
echo \strlen('PHP'), ' ', (new \DateTimeImmutable('2026-09-01'))->format('Y'), PHP_EOL;`,
    out: '$ php main.php\nbool(false)\nbool(false)\nAcademy\\Http\\Course\n【PHP】\n3 2026',
    walk: ['每個區塊是一個檔案，第一行註解是檔案路徑；PHP 檔案開頭要加上 <?php。修改 composer.json 後執行 composer dump-autoload。', '兩個 Course 名稱相同但命名空間不同，以別名區分。', '函式無法自動載入，因此以 files 明確列出。', '在 Linux 上，小寫的 course 找不到對應檔案；類別載入後 PHP 不分大小寫，因此這類錯誤可能時有時無。', '前面加上反斜線代表全域命名空間。'],
    traps: [['檔名 course.php 但類別叫 Course', '本機可能正常，Linux 上出現 Class not found。檔名與類別名稱必須完全相同。'], ['在命名空間中寫 new DateTimeImmutable() 卻沒有匯入', '會尋找 App\\DateTimeImmutable。加上 use 或前置反斜線。']],
    task: ['寫 composer.json：命名空間 "App\\\\" 對應 "src/"，開發用的 "Tests\\\\" 對應 "tests/"。', c`{
    "autoload": {
        "psr-4": { "App\\": "src/" }
    },
    "autoload-dev": {
        "psr-4": { "Tests\\": "tests/" }
    }
}`, ['"autoload":', '"App\\\\": "src/"', '"autoload-dev":', '"Tests\\\\": "tests/"'], 'JSON 中的反斜線要寫兩個，測試放在 autoload-dev。'],
    taskNoRun: true,
    starter: c`{
    // TODO：設定 autoload 與 autoload-dev（JSON 不支援註解，完成後請刪除這行）
}`,
    quiz: ['設定 "App\\\\": "src/" 後，App\\Http\\Router 應放在哪裡？', ['src/App/Http/Router.php', 'src/Http/Router.php', 'App/Http/router.php', 'src/router.php'], 1, 'App\\ 已對應到 src/，其餘部分依序對應資料夾。'],
    test: { alone: true, cases: ['完整類別名稱應對應到正確路徑。', '多個前綴同時符合時，應使用最長的；巢狀命名空間。', '不屬於任何前綴的類別應回傳 null，交給其他載入器。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

/** @param array<string, string> $prefixes */
function classToPath(string $class, array $prefixes): ?string
{
    uksort($prefixes, fn (string $a, string $b): int => strlen($b) <=> strlen($a));
    foreach ($prefixes as $prefix => $folder) {
        if (str_starts_with($class, $prefix)) {
            return $folder . str_replace('\\', '/', substr($class, strlen($prefix))) . '.php';
        }
    }

    return null;
}

final class ClassToPathTest extends TestCase
{
    private const array PREFIXES = ['App\\' => 'src/', 'App\\Tests\\' => 'tests/'];

    #[TestWith(['App\Course', 'src/Course.php'])]
    #[TestWith(['App\Http\Api\Router', 'src/Http/Api/Router.php'])]
    #[TestWith(['App\Tests\CourseTest', 'tests/CourseTest.php'])]
    public function testMapsClassToFile(string $class, string $expected): void
    {
        $this->assertSame($expected, classToPath($class, self::PREFIXES));
    }

    #[TestWith(['Vendor\Client'])]
    #[TestWith(['Application\Course'])]
    #[TestWith(['App'])]
    #[TestWith(['app\Course'])]
    public function testIgnoresOtherClasses(string $class): void
    {
        $this->assertNull(classToPath($class, self::PREFIXES));
    }
}`, debug: 'Class not found 時依序檢查：命名空間拼寫、檔案路徑與大小寫、是否執行過 composer dump-autoload、是否載入 vendor/autoload.php。composer dump-autoload --optimize 會指出不符合 PSR-4 的檔案。', quiz: ['為什麼前綴要包含結尾的反斜線？', ['語法規定', '避免 "App" 誤認 "Application" 開頭的類別', '加快載入', '支援 Windows'], 1, '測試中的 Application\\Course 就是在驗證這件事。'] }
  },
  composer: {
    why: 'Composer 管理套件：composer.json 記錄可接受的版本範圍，composer.lock 記錄實際安裝的確切版本。應用程式必須提交 lock 檔，部署時執行 composer install，每台機器才會得到相同結果；composer update 則會重新尋找較新版本並改寫 lock 檔，應在開發時執行並經過測試。\n\n版本採語意化規則：主版本改變代表不相容。^3.2 允許 3.2 以上但小於 4.0，是最常用的寫法；~3.2.1 只允許 3.2.x。測試工具放在 require-dev，正式環境以 --no-dev 略過。安裝套件等於執行他人的程式碼，因此要選擇持續維護的套件，並定期以 composer audit 檢查已知漏洞。vendor 資料夾不需提交到 Git。',
    code: c`<?php

declare(strict_types=1);

/** 教學用的版本判斷；實際專案使用 composer/semver */
function satisfies(string $version, string $constraint): bool
{
    [$major, $minor, $patch] = array_pad(array_map(intval(...), explode('.', ltrim($constraint, '^~'))), 3, 0);
    $minimum = "{$major}.{$minor}.{$patch}";
    $parts = substr_count($constraint, '.');

    $maximum = match (true) {
        str_starts_with($constraint, '^') && $major > 0 => ($major + 1) . '.0.0',
        str_starts_with($constraint, '^') => "0." . ($minor + 1) . '.0',
        str_starts_with($constraint, '~') && $parts >= 2 => "{$major}." . ($minor + 1) . '.0',
        str_starts_with($constraint, '~') => ($major + 1) . '.0.0',
        default => null,
    };

    return $maximum === null
        ? version_compare($version, $minimum, '=')
        : version_compare($version, $minimum, '>=') && version_compare($version, $maximum, '<');
}

/** @param list<string> $available */
function newest(array $available, string $constraint): ?string
{
    $matching = array_filter($available, fn (string $v): bool => satisfies($v, $constraint));
    usort($matching, version_compare(...));

    return $matching === [] ? null : end($matching);
}

$available = ['0.3.1', '0.4.0', '3.2.0', '3.2.9', '3.10.1', '4.0.0'];
foreach (['^3.2', '~3.2.0', '^0.3', '3.2.0', '^5.0'] as $constraint) {
    echo str_pad($constraint, 8), newest($available, $constraint) ?? '沒有符合的版本', PHP_EOL;
}

// 常用指令
// composer require monolog/monolog            加入套件並更新 lock
// composer require --dev phpunit/phpunit      只供開發使用
// composer install --no-dev --classmap-authoritative   正式部署
// composer outdated --direct                  查看可更新的套件
// composer update monolog/monolog             只更新指定套件
// composer why psr/log                        查看誰需要它
// composer validate --strict && composer audit`,
    out: '^3.2    3.10.1\n~3.2.0  3.2.9\n^0.3    0.3.1\n3.2.0   3.2.0\n^5.0    沒有符合的版本',
    walk: ['^3.2 選到 3.10.1，因為 10 比 2 新，不能當成小數比較。', '~3.2.0 只接受 3.2 系列的修正版。', '主版本為 0 時代表尚未穩定，^0.3 不會接受 0.4。', '正式部署的 --classmap-authoritative 會加快載入，但不再搜尋未登記的類別。'],
    traps: [['在正式環境執行 composer update', '可能裝入從未測試過的版本。部署只使用 composer install。'], ['衝突時刪除 composer.lock 重新安裝', '所有套件一起升級，風險難以掌握。用 composer why-not 找出原因。']],
    task: ['寫 composer.json 片段：正式相依 PHP "^8.3" 與 "monolog/monolog" "^3.0"，開發相依 "phpunit/phpunit" "^12.0"。', c`{
    "require": {
        "php": "^8.3",
        "monolog/monolog": "^3.0"
    },
    "require-dev": {
        "phpunit/phpunit": "^12.0"
    }
}`, ['"require":', '"php": "^8.3"', '"monolog/monolog": "^3.0"', '"require-dev":', '"phpunit/phpunit": "^12.0"'], '測試工具放在 require-dev。'],
    taskNoRun: true,
    starter: c`{
    // TODO：填入 require 與 require-dev（JSON 不支援註解，完成後請刪除這行）
}`,
    quiz: ['部署正式環境時應執行哪個指令？', ['composer update', 'composer install --no-dev', 'composer remove', 'composer init'], 1, 'install 依 lock 檔安裝已測試過的版本。'],
    test: { cases: ['符合範圍的版本應被接受。', '範圍的上下界、主版本為 0，以及 3.10 與 3.9 的比較。', '下一個主版本與過舊版本必須拒絕。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function allowedByCaret(string $version, string $minimum): bool
{
    [$major, $minor] = array_map(intval(...), explode('.', $minimum));
    $maximum = $major > 0 ? ($major + 1) . '.0.0' : '0.' . ($minor + 1) . '.0';

    return version_compare($version, $minimum, '>=') && version_compare($version, $maximum, '<');
}

final class CaretTest extends TestCase
{
    #[TestWith(['3.2.0', '3.2.0'])]
    #[TestWith(['3.10.0', '3.9.0'])]
    #[TestWith(['3.99.99', '3.2.0'])]
    #[TestWith(['0.3.9', '0.3.1'])]
    public function testAccepts(string $version, string $minimum): void
    {
        $this->assertTrue(allowedByCaret($version, $minimum));
    }

    #[TestWith(['3.1.9', '3.2.0'])]
    #[TestWith(['4.0.0', '3.2.0'])]
    #[TestWith(['0.4.0', '0.3.1'])]
    #[TestWith(['1.0.0', '0.3.1'])]
    public function testRejects(string $version, string $minimum): void
    {
        $this->assertFalse(allowedByCaret($version, $minimum));
    }
}`, debug: '安裝失敗時從訊息最後一段往上讀，找出互相衝突的兩個限制，再用 composer why-not 套件 版本 查看阻擋者。「Your requirements could not be resolved」常見原因是 PHP 版本或缺少擴充套件，不要用 --ignore-platform-reqs 掩蓋。', quiz: ['為什麼 ^0.3.1 不接受 0.4.0？', ['0.4.0 較舊', '主版本為 0 時，次版本改變就可能不相容', 'Composer 不支援 0 開頭', '數字太小'], 1, '尚未發布 1.0 的套件，介面仍可能大幅變動。'] }
  },
  enums: {
    why: '以字串代表狀態時，拼錯 "publised" 不會有任何提示。enum 把可用的值限制在固定清單，型別標註為 Status 的參數就只能收到合法狀態，編輯器與靜態分析也能檢查 match 是否遺漏。\n\n需要存入資料庫或傳給前端時，使用 backed enum 指定對應的字串或整數。外部資料以 tryFrom 轉換，找不到時得到 null；from 則會拋出 ValueError，適合資料理應正確的情況。enum 可以有方法、常數並實作介面，狀態轉換規則放在裡面最合適。enum 的每個成員都是唯一物件，可以直接用 === 比較。它不能有可變屬性，選項需由使用者新增時，應改用資料表。',
    code: c`<?php

declare(strict_types=1);

enum Status: string
{
    case Draft = 'draft';
    case Review = 'review';
    case Published = 'published';
    case Archived = 'archived';

    public const self DEFAULT = self::Draft;

    public function label(): string
    {
        return match ($this) {
            self::Draft => '草稿',
            self::Review => '審核中',
            self::Published => '已發布',
            self::Archived => '已封存',
        };
    }

    /** @return list<self> */
    public function next(): array
    {
        return match ($this) {
            self::Draft => [self::Review],
            self::Review => [self::Draft, self::Published],
            self::Published => [self::Archived],
            self::Archived => [],
        };
    }

    public function canBecome(self $status): bool
    {
        return in_array($status, $this->next(), true);
    }

    /** @return array<string, string> 供表單下拉選單使用 */
    public static function options(): array
    {
        return array_combine(array_column(self::cases(), 'value'), array_map(fn (self $s) => $s->label(), self::cases()));
    }
}

$status = Status::from('review');
echo $status->name, ' ', $status->value, ' ', $status->label(), PHP_EOL;
var_dump($status === Status::Review, Status::tryFrom('unknown'), $status->canBecome(Status::Published), $status->canBecome(Status::Archived));
echo json_encode(['status' => Status::DEFAULT, 'options' => Status::options()], JSON_UNESCAPED_UNICODE), PHP_EOL;

try {
    Status::from('publised');
} catch (ValueError $error) {
    echo $error->getMessage(), PHP_EOL;
}`,
    out: 'Review review 審核中\nbool(true)\nNULL\nbool(true)\nbool(false)\n{"status":"draft","options":{"draft":"草稿","review":"審核中","published":"已發布","archived":"已封存"}}\n"publised" is not a valid backing value for enum Status',
    walk: ['json_encode 會自動輸出 backed enum 的值。', 'tryFrom 用於使用者輸入，from 用於應該正確的資料。', '所有狀態都列在 match 中且不寫 default，新增狀態時遺漏的地方會被發現。', '允許的轉換集中在 next，不會散落在各個 Controller。'],
    traps: [['match 加上 default 來「避免錯誤」', '新增狀態時就不會提醒你補上。列出全部成員。'], ['把 enum 的 name 存進資料庫', '改名就會讀不到舊資料。儲存 value。']],
    task: ['寫 enum Role: string，成員 Student = "student"、Admin = "admin"；方法 canManage(): bool 只有 Admin 為 true。', c`enum Role: string
{
    case Student = 'student';
    case Admin = 'admin';

    public function canManage(): bool
    {
        return $this === self::Admin;
    }
}`, ['enum Role: string', "case Student = 'student';", "case Admin = 'admin';", '$this === self::Admin'], 'enum 成員是唯一物件，可直接用 === 比較。'],
    quiz: ['要把網址參數轉成 enum，而且不合法時不想拋出例外，應使用什麼？', ['from', 'tryFrom', 'cases', 'constant'], 1, 'tryFrom 找不到時回傳 null，可再決定如何回應。']
  },
  attributes: {
    why: 'Attribute 是附加在類別、方法、屬性或參數上的結構化說明，寫成 #[Route("/courses")]。它本身不會執行任何事，必須有程式透過 Reflection 讀取後才產生作用。框架用它定義路由、驗證規則、資料表欄位與測試資料，好處是設定與程式放在一起，並能使用型別與常數。\n\n自訂 Attribute 就是加上 #[Attribute] 的類別，建構子參數即為設定內容，並可限制使用位置與是否重複。newInstance() 才會真正建立物件，因此拼錯類別名稱要到那時才發現。反射有成本，應在啟動時讀取一次並快取。只適合描述性資料；會隨環境改變的設定放在設定檔，複雜流程則寫成一般程式。',
    code: c`<?php

declare(strict_types=1);

#[Attribute(Attribute::TARGET_METHOD | Attribute::IS_REPEATABLE)]
final readonly class Route
{
    public function __construct(public string $path, public string $method = 'GET')
    {
    }
}

#[Attribute(Attribute::TARGET_PROPERTY)]
final readonly class Length
{
    public function __construct(public int $min = 0, public int $max = PHP_INT_MAX)
    {
    }

    public function check(string $value): ?string
    {
        $length = mb_strlen($value);

        return $length >= $this->min && $length <= $this->max ? null : "長度須為 {$this->min} 到 {$this->max}";
    }
}

final class CourseController
{
    #[Route('/courses')]
    #[Route('/classes')]
    public function index(): string
    {
        return '課程列表';
    }

    #[Route('/courses', method: 'POST')]
    public function store(): string
    {
        return '已建立';
    }

    public function helper(): void
    {
    }
}

final class CourseForm
{
    public function __construct(
        #[Length(min: 2, max: 10)] public string $title,
        public string $note = '',
    ) {
    }
}

/** @return array<string, array{class-string, string}> */
function collectRoutes(string $class): array
{
    $routes = [];
    foreach ((new ReflectionClass($class))->getMethods(ReflectionMethod::IS_PUBLIC) as $method) {
        foreach ($method->getAttributes(Route::class) as $attribute) {
            $route = $attribute->newInstance();
            $routes["{$route->method} {$route->path}"] = [$class, $method->getName()];
        }
    }

    return $routes;
}

/** @return array<string, string> */
function validate(object $form): array
{
    $errors = [];
    foreach ((new ReflectionObject($form))->getProperties() as $property) {
        foreach ($property->getAttributes(Length::class) as $attribute) {
            $errors[$property->getName()] = $attribute->newInstance()->check($property->getValue($form));
        }
    }

    return array_filter($errors);
}

$routes = collectRoutes(CourseController::class);
foreach ($routes as $key => [$class, $method]) {
    echo "{$key} → {$method}：", (new $class())->$method(), PHP_EOL;
}
echo json_encode([validate(new CourseForm('PHP')), validate(new CourseForm('P'))], JSON_UNESCAPED_UNICODE), PHP_EOL;`,
    out: 'GET /courses → index：課程列表\nGET /classes → index：課程列表\nPOST /courses → store：已建立\n[[],{"title":"長度須為 2 到 10"}]',
    walk: ['IS_REPEATABLE 允許同一方法標示兩個路由。', 'helper 沒有標示，因此不會成為路由。', 'getAttributes 只取得描述，newInstance 才呼叫建構子並檢查參數。', '建構子提升的參數，其 Attribute 也會套用到屬性。'],
    traps: [['加上 #[Route] 就以為路由已生效', '沒有程式讀取就毫無作用。確認框架有掃描該類別。'], ['每個請求都重新反射所有類別', '浪費時間。啟動或部署時建立快取。']],
    task: ['定義只能用在類別上的 Attribute：final readonly class Table，建構子接收 public string $name。', c`#[Attribute(Attribute::TARGET_CLASS)]
final readonly class Table
{
    public function __construct(public string $name)
    {
    }
}`, ['#[Attribute(Attribute::TARGET_CLASS)]', 'final readonly class Table', 'public string $name'], '以 Attribute::TARGET_CLASS 限制使用位置。'],
    quiz: ['在方法上加了自訂 Attribute，卻沒有任何程式讀取它，會發生什麼？', ['拋出錯誤', '方法無法呼叫', '沒有任何效果', '自動執行建構子'], 2, 'Attribute 只是描述資料，需由反射讀取才有作用。']
  },
  generators: {
    why: '函式中使用 yield 就成為 Generator：每次取用時才執行到下一個 yield，然後暫停。處理數百萬列資料時，記憶體只需容納目前這一筆。它可放進 foreach，也能一層層組合成處理流程，例如讀取、解析、篩選、分批，每一筆資料依序通過，不必先完成整個階段。\n\nGenerator 只能往前走訪一次，重複使用需重新建立。呼叫函式時內容尚未執行，因此參數檢查也會延後，若希望立即檢查，要把檢查與 yield 分成兩個函式。yield from 可轉交另一個來源；要注意它會沿用原本的鍵，轉成陣列時可能互相覆蓋。開啟的檔案應放在 finally 關閉，提早離開 foreach 時也會執行。',
    code: c`<?php

declare(strict_types=1);

/** @return Generator<int, string> */
function readLines(string $path): Generator
{
    $file = fopen($path, 'r') ?: throw new RuntimeException("cannot open {$path}");
    try {
        while (($line = fgets($file)) !== false) {
            yield rtrim($line, "\r\n");
        }
    } finally {
        fclose($file);
        echo '[已關閉檔案]', PHP_EOL;
    }
}

function parse(iterable $lines): Generator
{
    foreach ($lines as $number => $line) {
        [$name, $score] = explode(',', $line);
        yield $number + 1 => ['name' => $name, 'score' => (int) $score];
    }
}

function where(iterable $items, callable $keep): Generator
{
    foreach ($items as $key => $item) {
        if ($keep($item)) {
            yield $key => $item;
        }
    }
}

function chunk(iterable $items, int $size): Generator
{
    $batch = [];
    foreach ($items as $item) {
        $batch[] = $item;
        if (count($batch) === $size) {
            yield $batch;
            $batch = [];
        }
    }
    if ($batch !== []) {
        yield $batch;
    }
}

$path = tempnam(sys_get_temp_dir(), 'csv');
file_put_contents($path, "Ada,92\nBo,58\nCat,75\nDan,88\n");

$passed = where(parse(readLines($path)), fn (array $row): bool => $row['score'] >= 60);
foreach (chunk($passed, 2) as $batch) {
    echo implode(', ', array_column($batch, 'name')), PHP_EOL;
}

foreach (parse(readLines($path)) as $number => $row) {
    echo "第 {$number} 行：{$row['name']}", PHP_EOL;
    break;
}
unlink($path);

$before = memory_get_usage();
$sum = 0;
foreach ((function () { for ($i = 1; $i <= 200_000; $i++) { yield $i; } })() as $n) {
    $sum += $n;
}
echo $sum, ' ', memory_get_usage() - $before < 10_000 ? '記憶體幾乎不變' : '記憶體增加', PHP_EOL;

$both = (function () { yield from [1, 2]; yield from [3]; })();
echo json_encode(iterator_to_array($both, preserve_keys: false)), PHP_EOL;`,
    out: 'Ada, Cat\n[已關閉檔案]\nDan\n第 1 行：Ada\n[已關閉檔案]\n20000100000 記憶體幾乎不變\n[1,2,3]',
    walk: ['四個小函式串成流程，資料一筆筆通過。', '迴圈提早 break 時，Generator 被釋放並執行 finally，檔案仍會關閉。', '最後不足一批的資料也要送出。', '兩個 yield from 都有鍵 0，若保留鍵，3 會蓋掉 1，因此設定 preserve_keys: false。'],
    traps: [['對同一個 Generator 使用兩次 foreach', '第二次會拋出例外。重新呼叫函式建立新的。'], ['一開始就 iterator_to_array', '全部載入記憶體，失去意義。直到真正需要時才轉成陣列。']],
    task: ['寫函式 take(iterable $items, int $limit): Generator，最多產生 $limit 個項目，達到上限後不可再向來源取值。', c`function take(iterable $items, int $limit): Generator
{
    if ($limit < 1) {
        return;
    }
    foreach ($items as $item) {
        yield $item;
        if (--$limit === 0) {
            return;
        }
    }
}`, ['yield $item;', '--$limit === 0', 'return;'], '產生後立即檢查是否已達上限，才不會多取一個。'],
    quiz: ['呼叫含有 yield 的函式時，會發生什麼？', ['立即執行到結束', '得到 Generator，內容尚未執行', '回傳第一個值', '拋出例外'], 1, '開始走訪後才會逐步執行。']
  }
};
