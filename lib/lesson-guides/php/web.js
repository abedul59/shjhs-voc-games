import { code as c } from '../code.js';

export default {
  http: {
    why: 'HTTP 由請求與回應組成。請求包含方法、路徑、標頭與內容；回應包含狀態碼、標頭與內容。GET 只能讀取資料，重複執行不應改變狀態；POST 用於建立或觸發動作；PUT 整筆取代、PATCH 部分更新、DELETE 刪除。瀏覽器、快取與搜尋引擎都依此行為運作，用 GET 刪除資料會被預先載入功能意外觸發。\n\n狀態碼是給程式看的結果：2xx 成功、3xx 轉址、4xx 為請求有問題、5xx 為伺服器出錯。錯誤時仍回傳 200，會讓監控與用戶端誤判。標頭必須在任何內容輸出之前送出。Content-Type 說明內容格式，Cache-Control 控制快取，含個人資料的回應應設為 no-store。',
    code: c`// public/index.php
declare(strict_types=1);

function json(array $data, int $status = 200, array $headers = []): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    foreach ($headers as $name => $value) {
        header("{$name}: {$value}");
    }
    echo json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

if ($path === '/courses' && $method === 'GET') {
    $keyword = is_string($_GET['q'] ?? null) ? $_GET['q'] : '';
    $courses = array_filter(['PHP', 'Python', 'Go'], fn (string $name): bool => $keyword === '' || stripos($name, $keyword) !== false);
    json(['data' => array_values($courses)], headers: ['Cache-Control' => 'public, max-age=60']);
}
if ($path === '/courses' && $method === 'POST') {
    if (!str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) {
        json(['error' => '只接受 JSON'], 415);
    }
    $body = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($body) || !is_string($body['title'] ?? null) || trim($body['title']) === '') {
        json(['error' => '標題必填'], 422);
    }
    json(['id' => 4, 'title' => trim($body['title'])], 201, ['Location' => '/courses/4']);
}
if ($path === '/courses') {
    json(['error' => '不支援此方法'], 405, ['Allow' => 'GET, POST']);
}
json(['error' => '找不到資源'], 404);`,
    out: 'GET /courses?q=p → 200 {"data":["PHP","Python"]}\nPOST /courses {"title":""} → 422 {"error":"標題必填"}\nPOST /courses title=PHP → 415 {"error":"只接受 JSON"}\nDELETE /courses → 405 {"error":"不支援此方法"}\nGET /none → 404 {"error":"找不到資源"}\n$ php -r "echo 201 >= 200 && 201 < 300 ? \'2xx 代表成功\' : \'失敗\';"\n2xx 代表成功',
    walk: ['將檔案存成 public/index.php（開頭加上 <?php），以 php -S localhost:8000 -t public public/index.php 啟動。執行結果列出「請求 → 狀態碼與內容」。', '$_POST 只解析表單格式，JSON 內容要從 php://input 讀取。', '建立成功回傳 201，並以 Location 標頭指出新資源的位置。', '405 必須附上 Allow 標頭，列出可用的方法。', 'never 回傳型別表示函式一定會結束程式。'],
    traps: [['出現「headers already sent」', '標頭之前已有輸出，例如 echo、空白或 BOM。先處理完邏輯再輸出。'], ['發生錯誤仍回傳 200 與 {"success": false}', '監控與用戶端以為成功。使用正確狀態碼。']],
    task: ['寫函式 statusFor(bool $found, bool $allowed, bool $valid): int：找不到為 404、沒有權限為 403、資料不合格為 422，否則 200，依此順序判斷。', c`function statusFor(bool $found, bool $allowed, bool $valid): int
{
    return match (false) {
        $found => 404,
        $allowed => 403,
        $valid => 422,
        default => 200,
    };
}`, ['match (false)', '$found => 404', '$allowed => 403', '$valid => 422', 'default => 200'], 'match (false) 會找出第一個不成立的條件。'],
    quiz: ['用戶端以 PATCH 請求只支援 GET 的網址，應回傳哪個狀態碼？', ['200', '404', '405', '500'], 2, '網址存在但方法不支援，並應附上 Allow 標頭。'],
    test: { alone: true, cases: ['GET 與 POST 應得到正確狀態碼與內容。', '標題前後空白應去除；沒有查詢條件時列出全部。', '錯誤方法、空標題與未知路徑分別為 405、422、404。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

/** @return array{int, array, array} 狀態碼、標頭、內容 */
function handle(string $method, string $path, array $body = []): array
{
    if ($path !== '/courses') {
        return [404, [], ['error' => 'not found']];
    }
    if ($method === 'GET') {
        return [200, [], ['data' => ['PHP']]];
    }
    if ($method !== 'POST') {
        return [405, ['Allow' => 'GET, POST'], ['error' => 'method not allowed']];
    }
    $title = is_string($body['title'] ?? null) ? trim($body['title']) : '';

    return $title === '' ? [422, [], ['error' => 'title is required']] : [201, ['Location' => '/courses/2'], ['title' => $title]];
}

final class HandleTest extends TestCase
{
    public function testListAndCreate(): void
    {
        $this->assertSame([200, [], ['data' => ['PHP']]], handle('GET', '/courses'));
        $this->assertSame([201, ['Location' => '/courses/2'], ['title' => 'Go']], handle('POST', '/courses', ['title' => ' Go ']));
    }

    #[TestWith([[]])]
    #[TestWith([['title' => ' ']])]
    #[TestWith([['title' => ['x']]])]
    public function testInvalidTitle(array $body): void
    {
        $this->assertSame(422, handle('POST', '/courses', $body)[0]);
    }

    public function testWrongMethodAndPath(): void
    {
        [$status, $headers] = handle('DELETE', '/courses');
        $this->assertSame([405, 'GET, POST'], [$status, $headers['Allow']]);
        $this->assertSame(404, handle('GET', '/none')[0]);
    }
}`, debug: '以 curl -i 網址 查看完整的狀態碼與標頭，排除瀏覽器快取與擴充功能的影響。瀏覽器開發者工具的 Network 分頁可查看實際送出的方法、標頭與內容。', quiz: ['把 HTTP 處理寫成回傳陣列的函式，有什麼好處？', ['可省略狀態碼', '不必啟動網站就能測試狀態碼與標頭', '自動快取', '支援 HTTPS'], 1, '真正送出標頭與內容的動作集中在最外層。'] }
  },
  routing: {
    why: '早期 PHP 一個網址對應一個檔案，共用邏輯難以管理。現代做法是 Front Controller：所有請求都交給 public/index.php，由路由器依方法與路徑找出處理程式。網站根目錄只放 public，設定檔、原始碼與 vendor 因此無法直接從網址下載。\n\n路由樣式中的 {id} 會轉成正規表示式並取出參數，應限制格式，例如只接受數字。比對時要區分「路徑不存在」（404）與「路徑存在但方法不符」（405）。解析路徑要先去除查詢字串並解碼。Controller 只負責取出輸入、呼叫核心邏輯與產生回應，不直接寫 SQL。實際專案使用 FastRoute 或框架提供的路由，它們會快取編譯結果。',
    code: c`// src/Router.php
declare(strict_types=1);

final class Router
{
    /** @var list<array{string, string, Closure}> */
    private array $routes = [];

    public function add(string $method, string $path, Closure $handler): self
    {
        $pattern = preg_replace_callback(
            '/\{(\w+)(?::(\w+))?\}/',
            fn (array $m): string => "(?<{$m[1]}>" . (($m[2] ?? '') === 'int' ? '[1-9]\d{0,9}' : '[^/]+') . ')',
            $path,
        );
        $this->routes[] = [$method, "#^{$pattern}\z#", $handler];

        return $this;
    }

    /** @return array{int, string} */
    public function dispatch(string $method, string $uri): array
    {
        $path = rawurldecode((string) parse_url($uri, PHP_URL_PATH));
        $allowed = [];
        foreach ($this->routes as [$routeMethod, $pattern, $handler]) {
            if (preg_match($pattern, $path, $matches) !== 1) {
                continue;
            }
            if ($routeMethod !== $method) {
                $allowed[] = $routeMethod;
                continue;
            }

            return [200, $handler(...array_filter($matches, is_string(...), ARRAY_FILTER_USE_KEY))];
        }

        return $allowed === [] ? [404, '找不到頁面'] : [405, '可用方法：' . implode(', ', array_unique($allowed))];
    }
}
// public/index.php
declare(strict_types=1);

require __DIR__ . '/../src/Router.php';

$router = (new Router())
    ->add('GET', '/', fn (): string => '首頁')
    ->add('GET', '/courses/new', fn (): string => '新增課程')
    ->add('GET', '/courses/{id:int}', fn (string $id): string => "課程 {$id}")
    ->add('DELETE', '/courses/{id:int}', fn (string $id): string => "刪除 {$id}")
    ->add('GET', '/tags/{name}', fn (string $name): string => '標籤 ' . htmlspecialchars($name));

[$status, $body] = $router->dispatch($_SERVER['REQUEST_METHOD'], $_SERVER['REQUEST_URI']);
http_response_code($status);
header('Content-Type: text/plain; charset=utf-8');
echo $body;`,
    out: 'GET / → 200 首頁\nGET /courses/7?page=2 → 200 課程 7\nGET /courses/new → 200 新增課程\nGET /courses/abc → 404 找不到頁面\nPOST /courses/7 → 405 可用方法：GET, DELETE\nGET /tags/%E7%A8%8B%E5%BC%8F → 200 標籤 程式\nGET /src/Router.php → 404 找不到頁面',
    walk: ['{id:int} 只比對正整數，/courses/abc 因此是 404，不會進入處理程式。', '具名群組 (?<id>...) 讓參數以名稱傳入函式。', '原始碼在 public 之外，請求 /src/Router.php 只會得到 404。', '網址中的中文會被編碼，需以 rawurldecode 還原。'],
    traps: [['Nginx 的 root 指向專案根目錄', '.env 與原始碼可能被下載。root 必須指向 public。'], ['依網址直接 include 對應檔案', '可能執行任意檔案。使用明確的路由表。']],
    task: ['寫函式 matchCourse(string $path): ?int：路徑為 /courses/正整數 時回傳編號，否則回傳 null，結尾不可有多餘內容。', c`function matchCourse(string $path): ?int
{
    return preg_match('#^/courses/([1-9]\d{0,9})\z#', $path, $match) === 1 ? (int) $match[1] : null;
}`, ['preg_match(', '^/courses/([1-9]\\d', '\\z', '(int) $match[1]'], '以 # 作為分隔符號，就不必跳脫斜線。'],
    quiz: ['網站伺服器的根目錄應指向哪裡？', ['專案根目錄', 'src', 'public', 'vendor'], 2, '其他資料夾因此無法從網址存取。'],
    test: { alone: true, cases: ['符合的路由應取出參數。', '查詢字串不影響比對；編碼過的文字應還原。', '方法不符為 405，格式不符與多餘路徑為 404。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

/** @param array<string, string> $routes 例如 ['GET /courses/{id}' => 'show'] */
function resolve(array $routes, string $method, string $uri): array
{
    $path = rawurldecode((string) parse_url($uri, PHP_URL_PATH));
    $status = 404;
    foreach ($routes as $route => $name) {
        [$routeMethod, $template] = explode(' ', $route, 2);
        $pattern = str_replace(['{id}', '{name}'], ['(?<id>[1-9]\d*)', '(?<name>[^/]+)'], $template);
        if (preg_match("#^{$pattern}\z#", $path, $matches) === 1) {
            if ($routeMethod === $method) {
                return [200, $name, array_filter($matches, is_string(...), ARRAY_FILTER_USE_KEY)];
            }
            $status = 405;
        }
    }

    return [$status, null, []];
}

final class RoutingTest extends TestCase
{
    private const array ROUTES = ['GET /courses/{id}' => 'show', 'DELETE /courses/{id}' => 'delete', 'GET /tags/{name}' => 'tag'];

    #[TestWith(['GET', '/courses/7', 'show', ['id' => '7']])]
    #[TestWith(['GET', '/courses/7?id=9', 'show', ['id' => '7']])]
    #[TestWith(['DELETE', '/courses/10', 'delete', ['id' => '10']])]
    #[TestWith(['GET', '/tags/a%20b', 'tag', ['name' => 'a b']])]
    public function testMatches(string $method, string $uri, string $name, array $params): void
    {
        $this->assertSame([200, $name, $params], resolve(self::ROUTES, $method, $uri));
    }

    #[TestWith(['POST', '/courses/7', 405])]
    #[TestWith(['GET', '/courses/0', 404])]
    #[TestWith(['GET', '/courses/abc', 404])]
    #[TestWith(['GET', '/courses/7/edit', 404])]
    #[TestWith(['GET', '/courses/7%0A', 404])]
    public function testRejects(string $method, string $uri, int $status): void
    {
        $this->assertSame([$status, null, []], resolve(self::ROUTES, $method, $uri));
    }
}`, debug: '全部頁面都是 404 時，通常是伺服器沒有把請求轉給 index.php：Nginx 需設定 try_files $uri /index.php?$query_string。路由走錯，則印出解析後的路徑，並檢查是否被較寬鬆的路由先比對到。', quiz: ['為什麼要測試 /courses/7%0A？', ['測試中文', '%0A 是換行，樣式若用 $ 結尾會誤判為符合', '測試長路徑', '測試小寫'], 1, '\\z 才代表真正的結尾。'] }
  },
  'request-response': {
    why: '直接在程式各處讀取 $_GET、$_POST 並使用 echo，會讓程式無法測試，也不清楚資料從何而來。做法是在入口把所有輸入包成不可變的 Request，處理程式回傳 Response，最後由入口統一送出。中間的程式只是「輸入 Request、輸出 Response」的函式。\n\n中介層（middleware）建立在這個介面上：它可在前後加入行為，例如記錄、驗證身分、處理例外、加上安全標頭，再呼叫下一層；也可直接回應而不往下傳。順序很重要，處理例外的放最外層。社群以 PSR-7 與 PSR-15 定義共同介面，實際專案使用現成套件即可。本課的精簡版用來理解框架內部如何運作。',
    code: c`<?php

declare(strict_types=1);

final readonly class Request
{
    public function __construct(
        public string $method,
        public string $path,
        public array $query = [],
        public array $body = [],
        private array $headers = [],
        public array $attributes = [],
    ) {
    }

    public static function capture(): self
    {
        $headers = [];
        foreach ($_SERVER as $key => $value) {
            if (str_starts_with($key, 'HTTP_')) {
                $headers[strtolower(str_replace('_', '-', substr($key, 5)))] = $value;
            }
        }

        return new self($_SERVER['REQUEST_METHOD'], (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), $_GET, $_POST, $headers);
    }

    public function header(string $name): ?string
    {
        return $this->headers[strtolower($name)] ?? null;
    }

    public function with(string $name, mixed $value): self
    {
        return new self($this->method, $this->path, $this->query, $this->body, $this->headers, [...$this->attributes, $name => $value]);
    }
}

final readonly class Response
{
    public function __construct(public string $body = '', public int $status = 200, public array $headers = [])
    {
    }

    public function withHeader(string $name, string $value): self
    {
        return new self($this->body, $this->status, [...$this->headers, $name => $value]);
    }

    public function send(): void
    {
        http_response_code($this->status);
        foreach ($this->headers as $name => $value) {
            header("{$name}: {$value}");
        }
        echo $this->body;
    }
}

/** @param list<callable(Request, callable): Response> $middleware */
function pipeline(array $middleware, callable $handler): callable
{
    return array_reduce(
        array_reverse($middleware),
        fn (callable $next, callable $layer): callable => fn (Request $request): Response => $layer($request, $next),
        $handler,
    );
}

$handleErrors = function (Request $request, callable $next): Response {
    try {
        return $next($request)->withHeader('X-Content-Type-Options', 'nosniff');
    } catch (Throwable $error) {
        echo '[紀錄] ', $error->getMessage(), PHP_EOL;

        return new Response('系統錯誤', 500);
    }
};
$authenticate = fn (Request $request, callable $next): Response => match ($request->header('Authorization')) {
    'Bearer ada-token' => $next($request->with('user', 'Ada')),
    default => new Response('請先登入', 401),
};
$handler = fn (Request $request): Response => match ($request->path) {
    '/me' => new Response("你好，{$request->attributes['user']}"),
    default => throw new LogicException("沒有處理 {$request->path}"),
};

$app = pipeline([$handleErrors, $authenticate], $handler);
$token = ['authorization' => 'Bearer ada-token'];
foreach ([new Request('GET', '/me', headers: $token), new Request('GET', '/me'), new Request('GET', '/bug', headers: $token)] as $request) {
    $response = $app($request);
    echo $response->status, ' ', $response->body, ' ', json_encode($response->headers), PHP_EOL;
}
// 正式入口：$app(Request::capture())->send();`,
    out: '200 你好，Ada {"X-Content-Type-Options":"nosniff"}\n401 請先登入 {"X-Content-Type-Options":"nosniff"}\n[紀錄] 沒有處理 /bug\n500 系統錯誤 []',
    walk: ['pipeline 由最後一層往外包，因此陣列第一項在最外層。', '沒有登入時 authenticate 直接回應，handler 完全不會執行。', 'with 回傳帶有使用者資訊的新 Request，原物件不變。', '例外由最外層處理，使用者只看到通用訊息。', '標頭名稱不分大小寫，因此統一轉成小寫儲存。'],
    traps: [['在 Controller 中 echo 後再回傳 Response', '內容重複，也可能提早送出標頭。只回傳 Response。'], ['把處理例外的中介層放在最內層', '外層的錯誤無法捕捉。放在陣列第一個。']],
    task: ['寫中介層函式 onlyJson(Request $request, callable $next): Response：header("Content-Type") 不是 "application/json" 時回傳狀態 415 的 Response，否則交給下一層。', c`function onlyJson(Request $request, callable $next): Response
{
    if ($request->header('Content-Type') !== 'application/json') {
        return new Response('只接受 JSON', 415);
    }

    return $next($request);
}`, ["$request->header('Content-Type')", '415', 'return $next($request);'], '不符合時直接回傳，不呼叫 $next。'],
    taskPre: 'final class Request {}\nfinal class Response {}\n',
    quiz: ['中介層不呼叫 $next($request) 會發生什麼？', ['自動略過', '後面的層與處理程式都不會執行，直接使用它的回應', '拋出錯誤', '重新執行一次'], 1, '身分驗證與限流正是利用這個特性提早回應。'],
    test: { cases: ['各層應依正確順序包住處理程式。', '沒有任何中介層時直接執行處理程式。', '提早回應時內層不可執行；內層例外應由外層處理。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\TestCase;

function pipeline(array $middleware, callable $handler): callable
{
    return array_reduce(
        array_reverse($middleware),
        fn (callable $next, callable $layer): callable => fn (string $request): string => $layer($request, $next),
        $handler,
    );
}

final class PipelineTest extends TestCase
{
    private function wrap(string $name): Closure
    {
        return fn (string $request, callable $next): string => "{$name}(" . $next($request) . ')';
    }

    public function testFirstLayerIsOutermost(): void
    {
        $app = pipeline([$this->wrap('a'), $this->wrap('b')], strtoupper(...));
        $this->assertSame('a(b(HI))', $app('hi'));
    }

    public function testWorksWithoutMiddleware(): void
    {
        $this->assertSame('HI', pipeline([], strtoupper(...))('hi'));
    }

    public function testCanStopEarly(): void
    {
        $called = false;
        $handler = function (string $request) use (&$called): string {
            $called = true;

            return $request;
        };
        $app = pipeline([$this->wrap('a'), fn (): string => 'denied', $this->wrap('c')], $handler);
        $this->assertSame('a(denied)', $app('hi'));
        $this->assertFalse($called);
    }

    public function testOuterLayerHandlesErrors(): void
    {
        $catch = function (string $request, callable $next): string {
            try {
                return $next($request);
            } catch (RuntimeException $error) {
                return 'error: ' . $error->getMessage();
            }
        };
        $app = pipeline([$catch], fn (): string => throw new RuntimeException('boom'));
        $this->assertSame('error: boom', $app('hi'));
    }
}`, debug: '在每層進入與離開時記錄名稱，即可看出順序與在哪裡提早回應。取不到 Authorization 標頭時，檢查 Apache 是否需設定才會轉交給 PHP。', quiz: ['為什麼用 $called 記錄處理程式是否執行？', ['計算效能', '回應內容正確，不代表內層真的沒有執行', '避免快取', 'PHP 需要'], 1, '未登入時若內層仍被執行，可能已造成資料變更。'] }
  },
  templates: {
    why: '模板負責把資料轉成 HTML。最大的風險是 XSS：使用者輸入若原樣輸出，其中的 <script> 會在其他人的瀏覽器執行，可冒用身分操作。因此所有動態內容都要在輸出當下跳脫，並依位置選擇方法：一般文字與屬性用 htmlspecialchars，屬性必須加引號；放進網址的值用 rawurlencode；要給 JavaScript 的資料用 json_encode 並加上 JSON_HEX_TAG 等選項。\n\n連結的 href 即使經過跳脫，javascript: 開頭仍會執行，必須限制為 http 或 https。模板應只做顯示，不查詢資料庫。CSP 標頭可限制能執行的程式來源，作為第二層防護。實務上建議使用 Twig 或 Blade，它們預設自動跳脫，較不易遺漏。',
    code: c`// src/view.php
declare(strict_types=1);

function e(string|int|null $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function safeUrl(string $url): string
{
    return in_array(strtolower((string) parse_url($url, PHP_URL_SCHEME)), ['http', 'https'], true) ? $url : '#';
}

function js(mixed $value): string
{
    return json_encode($value, JSON_THROW_ON_ERROR | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE);
}

function render(string $template, array $data): string
{
    return (static function (string $__file, array $__data): string {
        extract($__data, EXTR_SKIP);
        ob_start();
        try {
            require $__file;

            return (string) ob_get_contents();
        } finally {
            ob_end_clean();
        }
    })(dirname(__DIR__) . "/templates/{$template}.php", $data);
}
// templates/courses.php
<?php /** @var list<array{title: string, link: string}> $courses */ ?>
<ul>
<?php foreach ($courses as $course): ?>
  <li><a href="<?= e(safeUrl($course['link'])) ?>" title="<?= e($course['title']) ?>"><?= e($course['title']) ?></a></li>
<?php endforeach ?>
</ul>
<?php if ($courses === []): ?>
<p>目前沒有課程</p>
<?php endif ?>
<script nonce="<?= e($nonce) ?>">const courses = <?= js(array_column($courses, 'title')) ?>;</script>
// public/index.php
declare(strict_types=1);

require __DIR__ . '/../src/view.php';

$nonce = 'demo-nonce'; // 正式環境每次請求都以 base64_encode(random_bytes(16)) 產生
header('Content-Type: text/html; charset=utf-8');
header("Content-Security-Policy: default-src 'self'; script-src 'nonce-{$nonce}'; base-uri 'none'");

$courses = [
    ['title' => 'PHP & Web', 'link' => 'https://example.com/?a=1&b=2'],
    ['title' => '</script><script>alert("x")</script>', 'link' => 'javascript:alert(1)'],
];
echo render('courses', ['courses' => $courses, 'nonce' => $nonce]);`,
    out: 'GET / → 200 <ul>\n  <li><a href="https://example.com/?a=1&amp;b=2" title="PHP &amp; Web">PHP &amp; Web</a></li>\n  <li><a href="#" title="&lt;/script&gt;&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;">&lt;/script&gt;&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;</a></li>\n</ul>\n<script nonce="demo-nonce">const courses = ["PHP \\u0026 Web","\\u003C\\/script\\u003E\\u003Cscript\\u003Ealert(\\u0022x\\u0022)\\u003C\\/script\\u003E"];</script>',
    walk: ['<?= 是 <?php echo 的簡寫，適合用在模板。', '第二筆惡意標題只會顯示成文字，javascript: 連結被換成 #。', 'JSON_HEX_TAG 把 < 轉成 \\u003C，避免 </script> 提早結束區塊。', 'CSP 的 nonce 每次都不同，沒有相同 nonce 的程式不會執行。', 'finally 確保模板出錯時也會清除輸出緩衝。'],
    traps: [['存入資料庫前就先跳脫', '其他用途會看到 &lt;，也可能重複跳脫。原樣儲存，輸出時才處理。'], ['屬性沒有加引號，例如 value=<?= e($x) ?>', '空白後可插入 onclick。屬性值一定要加引號。']],
    task: ['寫函式 option(string $value, string $label, string $selected): string，產生 <option>；相等時加上 selected，內容必須跳脫（函式 e 已存在）。', c`function option(string $value, string $label, string $selected): string
{
    $attribute = $value === $selected ? ' selected' : '';

    return '<option value="' . e($value) . '"' . $attribute . '>' . e($label) . '</option>';
}`, ['$value === $selected', "' selected'", 'e($value)', 'e($label)'], 'value 屬性與顯示文字都需要跳脫。'],
    taskPre: 'function e(string $v): string { return htmlspecialchars($v); }',
    quiz: ['跳脫 HTML 最適合在什麼時候進行？', ['收到輸入時', '存入資料庫前', '輸出到 HTML 的當下', '使用者登入時'], 2, '只有輸出時才知道內容會放在哪一種位置。'],
    test: { alone: true, cases: ['一般文字應維持原樣顯示。', '空字串、已含有 &amp; 的文字，以及不合法的 UTF-8。', '標籤、引號、javascript: 連結與 </script> 都不可生效。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function e(?string $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function safeUrl(string $url): string
{
    return in_array(strtolower((string) parse_url($url, PHP_URL_SCHEME)), ['http', 'https'], true) ? $url : '#';
}

function js(mixed $value): string
{
    return json_encode($value, JSON_THROW_ON_ERROR | JSON_HEX_TAG | JSON_HEX_AMP);
}

final class ViewTest extends TestCase
{
    #[TestWith(['PHP 課程', 'PHP 課程'])]
    #[TestWith([null, ''])]
    #[TestWith(['&amp;', '&amp;amp;'])]
    #[TestWith(['<b>', '&lt;b&gt;'])]
    #[TestWith(['" onclick=\'x\'', '&quot; onclick=&#039;x&#039;'])]
    public function testEscapesHtml(?string $value, string $expected): void
    {
        $this->assertSame($expected, e($value));
    }

    public function testInvalidUtf8DoesNotDisappear(): void
    {
        $this->assertStringContainsString('ok', e("ok\xff"));
    }

    #[TestWith(['https://example.com', true])]
    #[TestWith(['HTTP://example.com', true])]
    #[TestWith(['javascript:alert(1)', false])]
    #[TestWith([' javascript:alert(1)', false])]
    #[TestWith(['data:text/html,x', false])]
    #[TestWith(['', false])]
    public function testAllowsOnlyWebLinks(string $url, bool $allowed): void
    {
        $this->assertSame($allowed ? $url : '#', safeUrl($url));
    }

    public function testScriptDataCannotCloseTag(): void
    {
        $json = js(['title' => '</script>']);
        $this->assertStringNotContainsString('</script>', $json);
        $this->assertSame(['title' => '</script>'], json_decode($json, true));
    }
}`, debug: '以 <b>"test"\'& 這類文字填入每個欄位，再以「檢視原始碼」確認輸出結果。畫面出現 &amp;lt; 表示重複跳脫。CSP 阻擋時，瀏覽器主控台會列出被拒絕的資源與規則。', quiz: ['測試 js() 時，為什麼還要 json_decode 回來比較？', ['檢查速度', '確認跳脫後資料內容仍完全正確', '移除標籤', '支援中文'], 1, '安全處理不應改變資料原意。'] }
  },
  'forms-csrf': {
    why: '瀏覽器會自動附上網站的 Cookie，因此惡意網站可以放置一個隱藏表單，誘使已登入的使用者送出請求，這就是 CSRF。防護方式是在表單放入只有本網站知道的隨機 token，存放於 Session，送出時比對。token 以 random_bytes 產生，並用 hash_equals 比較。SameSite Cookie 是額外防線，不應單獨依賴。\n\n表單處理成功後，應以 303 轉址到另一頁（POST/Redirect/GET），重新整理時才不會重複送出。驗證失敗則以 422 重新顯示表單，保留已填內容並標示錯誤，但不可回填密碼。所有會改變狀態的操作都必須使用 POST，不可用一般連結。以標頭攜帶 token 的 API 不依賴 Cookie，因此不需要 CSRF token。',
    code: c`// public/index.php
declare(strict_types=1);

session_start(['cookie_httponly' => true, 'cookie_samesite' => 'Lax', 'use_strict_mode' => true]);
$_SESSION['csrf'] ??= bin2hex(random_bytes(32));
$_SESSION['courses'] ??= [];

function e(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function form(string $title = '', string $error = ''): string
{
    $message = $error === '' ? '' : '<p role="alert">' . e($error) . '</p>';
    $token = e($_SESSION['csrf']);
    $title = e($title);

    return <<<HTML
        <form method="post" action="/courses">{$message}
          <input type="hidden" name="csrf" value="{$token}">
          <label>標題 <input name="title" value="{$title}" required maxlength="20"></label>
          <button>新增</button>
        </form>
        HTML;
}

function hasValidToken(): bool
{
    $token = $_POST['csrf'] ?? null;

    return is_string($token) && hash_equals($_SESSION['csrf'], $token);
}

header('Content-Type: text/html; charset=utf-8');
$route = $_SERVER['REQUEST_METHOD'] . ' ' . parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

if ($route === 'GET /courses') {
    $flash = $_SESSION['flash'] ?? '';
    unset($_SESSION['flash']);
    echo e($flash . '（共 ' . count($_SESSION['courses']) . ' 門課程）');
} elseif ($route === 'POST /courses' && !hasValidToken()) {
    http_response_code(403);
    echo '表單已過期，請重新整理後再試';
} elseif ($route === 'POST /courses') {
    $title = is_string($_POST['title'] ?? null) ? trim($_POST['title']) : '';
    if ($title === '' || mb_strlen($title) > 20) {
        http_response_code(422);
        echo form($title, '標題須為 1 到 20 個字');
    } else {
        $_SESSION['courses'][] = $title;
        $_SESSION['flash'] = "已新增「{$title}」";
        header('Location: /courses', response_code: 303);
    }
} elseif ($route === 'GET /token') {
    echo $_SESSION['csrf']; // 僅供本課示範自動化操作，正式網站不提供
} else {
    echo form();
}
// demo.sh
curl -s -c jar -o /dev/null localhost:8099/
token=$(curl -s -b jar localhost:8099/token)
send() { curl -s -b jar -o body -w '%{http_code} ' localhost:8099/courses --data-urlencode "title=$1" -d "csrf=$2"; }
send PHP wrong; cat body; echo
send PHP "$token"; echo '轉址'
curl -s -b jar localhost:8099/courses; echo
curl -s -b jar localhost:8099/courses; echo
send '' "$token"; grep -o '<p.*</p>' body`,
    out: '$ php -S localhost:8099 public/index.php >/dev/null 2>&1 & sleep 0.5; NO_PROXY=localhost bash demo.sh; kill %1\n403 表單已過期，請重新整理後再試\n303 轉址\n已新增「PHP」（共 1 門課程）\n（共 1 門課程）\n422 <p role="alert">標題須為 1 到 20 個字</p>',
    walk: ['先啟動網站，再於另一個終端機執行 demo.sh，它模擬瀏覽器保存 Cookie 並送出表單。', '沒有正確 token 的請求得到 403，資料不變。', '成功後以 303 轉址，重新整理只會重複 GET。', 'flash 訊息讀取一次就移除，第二次便不再出現。', 'use_strict_mode 拒絕不是由伺服器產生的 Session 編號。'],
    traps: [['以 <a href="/delete?id=1"> 刪除資料', '圖片或預先載入就能觸發。改用 POST 表單並附上 token。'], ['處理成功後直接輸出頁面', '重新整理會再送出一次。以 303 轉址。']],
    task: ['寫函式 isValidToken(string $expected, mixed $actual): bool：$expected 不可為空，$actual 必須是字串，並以固定時間比較。', c`function isValidToken(string $expected, mixed $actual): bool
{
    return $expected !== '' && is_string($actual) && hash_equals($expected, $actual);
}`, ["$expected !== ''", 'is_string($actual)', 'hash_equals($expected, $actual)'], 'hash_equals 的第一個參數是正確的值。'],
    quiz: ['表單處理成功後，為什麼要轉址？', ['加快顯示', '避免使用者重新整理時重複送出', '隱藏網址', '清除 Session'], 1, 'POST/Redirect/GET 讓最後一個請求是安全的 GET。'],
    test: { alone: true, cases: ['正確 token 與資料應新增成功並轉址。', '標題剛好 20 字、前後有空白。', 'token 缺少、錯誤、為陣列或空字串時都要拒絕，而且不可寫入資料。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class CourseForm
{
    public array $courses = [];

    public function __construct(private readonly string $token)
    {
    }

    /** @return array{int, string} */
    public function submit(array $post): array
    {
        $token = $post['csrf'] ?? null;
        if ($this->token === '' || !is_string($token) || !hash_equals($this->token, $token)) {
            return [403, 'expired'];
        }
        $title = is_string($post['title'] ?? null) ? trim($post['title']) : '';
        if ($title === '' || mb_strlen($title) > 20) {
            return [422, 'invalid title'];
        }
        $this->courses[] = $title;

        return [303, '/courses'];
    }
}

final class CourseFormTest extends TestCase
{
    public function testCreatesCourse(): void
    {
        $form = new CourseForm('secret');
        $title = str_repeat('課', 20);
        $this->assertSame([303, '/courses'], $form->submit(['csrf' => 'secret', 'title' => " {$title} "]));
        $this->assertSame([$title], $form->courses);
    }

    #[TestWith([[]])]
    #[TestWith([['csrf' => '']])]
    #[TestWith([['csrf' => 'Secret']])]
    #[TestWith([['csrf' => ['secret']]])]
    public function testRejectsBadToken(array $post): void
    {
        $form = new CourseForm('secret');
        $this->assertSame(403, $form->submit([...$post, 'title' => 'PHP'])[0]);
        $this->assertSame([], $form->courses);
    }

    public function testEmptySessionTokenNeverMatches(): void
    {
        $this->assertSame(403, (new CourseForm(''))->submit(['csrf' => '', 'title' => 'PHP'])[0]);
    }

    public function testInvalidTitle(): void
    {
        $form = new CourseForm('secret');
        $this->assertSame(422, $form->submit(['csrf' => 'secret', 'title' => ' '])[0]);
        $this->assertSame(422, $form->submit(['csrf' => 'secret', 'title' => str_repeat('x', 21)])[0]);
        $this->assertSame([], $form->courses);
    }
}`, debug: '一直收到 403 時，檢查 Cookie 是否有送出（網域、Secure 與 SameSite 設定），以及 Session 是否在兩次請求之間遺失。多台伺服器時，Session 必須存放在共用的 Redis 或資料庫。', quiz: ['為什麼要測試伺服器端 token 為空的情況？', ['空字串較短', 'Session 遺失時兩邊都是空值，若直接比較就會通過', '避免警告', '測試轉址'], 1, '安全檢查在資料缺失時應一律拒絕。'] }
  },
  sessions: {
    why: 'HTTP 不會記住使用者，Session 用來跨請求保存狀態：瀏覽器的 Cookie 只存放隨機編號，資料則放在伺服器。取得這個編號就等於取得登入身分，因此 Cookie 要設定 HttpOnly（JavaScript 讀不到）、Secure（只走 HTTPS）與 SameSite。\n\n登入成功與權限改變時，必須呼叫 session_regenerate_id(true) 更換編號，防止攻擊者事先植入已知編號（Session fixation）。登出時要清空資料、刪除 Cookie 並銷毀 Session。另外應設定閒置與絕對期限。預設的檔案儲存會鎖定 Session，同一使用者的多個請求會互相等待；寫入完成後可提早呼叫 session_write_close()。Session 只放少量識別資料，使用者詳細資料應每次由資料庫取得。',
    code: c`// src/Auth.php
declare(strict_types=1);

final class Auth
{
    private const int IDLE_SECONDS = 1800;
    private const int MAX_SECONDS = 28800;

    public static function start(bool $https): void
    {
        session_name('app_session');
        session_start([
            'use_strict_mode' => true,
            'cookie_httponly' => true,
            'cookie_secure' => $https,
            'cookie_samesite' => 'Lax',
        ]);
        if (self::isExpired($_SESSION, time())) {
            self::logout();
            session_start();
        }
        if (isset($_SESSION['user_id'])) {
            $_SESSION['last_seen'] = time();
        }
    }

    public static function isExpired(array $session, int $now): bool
    {
        return isset($session['user_id'])
            && ($now - $session['last_seen'] >= self::IDLE_SECONDS || $now - $session['started'] >= self::MAX_SECONDS);
    }

    public static function login(int $userId): void
    {
        session_regenerate_id(true);
        $_SESSION = ['user_id' => $userId, 'started' => time(), 'last_seen' => time()];
    }

    public static function logout(): void
    {
        $_SESSION = [];
        $cookie = session_get_cookie_params();
        unset($cookie['lifetime']);
        setcookie(session_name(), '', ['expires' => 1, ...$cookie]);
        session_destroy();
    }
}
// public/index.php
declare(strict_types=1);

require __DIR__ . '/../src/Auth.php';

Auth::start(https: ($_SERVER['HTTPS'] ?? '') === 'on');
$before = session_id();
header('Content-Type: text/plain; charset=utf-8');

switch (parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)) {
    case '/login': // 省略密碼驗證，請見下一課
        Auth::login(7);
        echo '已登入，編號', $before === session_id() ? '未更換' : '已更換';
        break;
    case '/logout':
        Auth::logout();
        echo '已登出';
        break;
    default:
        if (!isset($_SESSION['user_id'])) {
            http_response_code(401);
        }
        echo '使用者：', $_SESSION['user_id'] ?? '訪客';
}`,
    out: 'GET /me → 401 使用者：訪客\nPOST /login → 200 已登入，編號已更換\nGET /me → 200 使用者：7\nPOST /logout → 200 已登出\nGET /me → 401 使用者：訪客',
    walk: ['登入後編號更換，先前的編號立即失效。', 'started 控制絕對期限，last_seen 控制閒置期限。', '刪除 Cookie 時，路徑與網域必須和建立時相同。', '本機使用 HTTP，因此依連線決定 Secure；正式環境一律使用 HTTPS 並設為 true。', '本課省略 CSRF 檢查，實際的登入與登出表單仍需要。'],
    traps: [['登入後沒有更換 Session 編號', '攻擊者可預先讓受害者使用已知編號。呼叫 session_regenerate_id(true)。'], ['把角色存進 Session 後永不更新', '停權後仍可操作。只存使用者編號，權限每次重新查詢。']],
    task: ['寫函式 cookieOptions(bool $https): array，回傳 httponly 為 true、secure 依參數、samesite 為 "Lax"、path 為 "/" 的設定。', c`function cookieOptions(bool $https): array
{
    return ['httponly' => true, 'secure' => $https, 'samesite' => 'Lax', 'path' => '/'];
}`, ["'httponly' => true", "'secure' => $https", "'samesite' => 'Lax'", "'path' => '/'"], '這個陣列可直接傳給 setcookie 的第三個參數。'],
    quiz: ['HttpOnly Cookie 的作用是什麼？', ['只能透過 HTTP 傳送', 'JavaScript 無法讀取，降低 XSS 竊取的風險', '加密內容', '永久保存'], 1, '限制只走 HTTPS 的是 Secure。'],
    test: { cases: ['期限內的 Session 應有效。', '剛好 30 分鐘閒置與 8 小時上限時失效。', '持續活動也不能超過絕對期限；訪客不需檢查期限。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

function isExpired(array $session, int $now, int $idle = 1800, int $max = 28800): bool
{
    return isset($session['user_id'])
        && ($now - $session['last_seen'] >= $idle || $now - $session['started'] >= $max);
}

final class SessionExpiryTest extends TestCase
{
    #[TestWith([0, 0, 0, false])]
    #[TestWith([0, 0, 1799, false])]
    #[TestWith([0, 0, 1800, true])]
    #[TestWith([0, 28000, 28799, false])]
    #[TestWith([0, 28799, 28800, true])]
    public function testExpiry(int $started, int $lastSeen, int $now, bool $expired): void
    {
        $session = ['user_id' => 7, 'started' => $started, 'last_seen' => $lastSeen];
        $this->assertSame($expired, isExpired($session, $now));
    }

    public function testGuestNeverExpires(): void
    {
        $this->assertFalse(isExpired([], PHP_INT_MAX));
        $this->assertFalse(isExpired(['theme' => 'dark'], PHP_INT_MAX));
    }
}`, alone: true, debug: '登入後又變回訪客時，在開發者工具檢查 Set-Cookie 與下一個請求的 Cookie：HTTP 網站設定 Secure 就不會送回。多台伺服器輪流處理時，要改用共用的 Session 儲存。', quiz: ['為什麼需要絕對期限，而不只有閒置期限？', ['節省空間', '被竊取的 Session 若持續使用，閒置期限永遠不會到', '方便測試', 'Cookie 限制'], 1, '絕對期限能限制最大的影響時間。'] }
  },
  passwords: {
    why: '密碼絕不能以明文或可還原的方式保存。password_hash 會自動產生隨機鹽，並使用刻意緩慢的演算法，讓大量猜測的成本變高；結果字串已包含演算法、成本與鹽，直接存入 VARCHAR(255) 欄位即可。驗證使用 password_verify，不可自行比較字串，因為同一密碼每次雜湊結果都不同。MD5 與 SHA-256 設計得很快，不適合用來保存密碼。\n\n硬體進步後需提高成本，因此登入成功時以 password_needs_rehash 檢查並更新。帳號不存在時也要執行一次驗證，讓回應時間相近，錯誤訊息也應相同，避免洩漏帳號是否存在。登入要限制次數。bcrypt 只使用前 72 個位元組，允許很長的密碼時可改用 Argon2id。',
    code: c`<?php

declare(strict_types=1);

final class UserStore
{
    /** @param array<string, string> $hashes */
    public function __construct(public array $hashes)
    {
    }
}

final class LoginService
{
    private const string DUMMY_HASH = '$2y$04$abcdefghijklmnopqrstuuSH0Ip9o3MxZ7YcuXyFOKqs9aPcjAvhC';

    /** @var array<string, list<int>> */
    private array $failures = [];

    public function __construct(private readonly UserStore $users, private readonly int $cost)
    {
    }

    public function attempt(string $email, #[SensitiveParameter] string $password, int $now): string
    {
        $email = mb_strtolower(trim($email));
        $recent = array_filter($this->failures[$email] ?? [], fn (int $time): bool => $now - $time < 900);
        if (count($recent) >= 3) {
            return '嘗試次數過多，請稍後再試';
        }
        $hash = $this->users->hashes[$email] ?? null;
        if (!password_verify($password, $hash ?? self::DUMMY_HASH) || $hash === null) {
            $this->failures[$email] = [...$recent, $now];

            return '帳號或密碼錯誤';
        }
        unset($this->failures[$email]);
        if (password_needs_rehash($hash, PASSWORD_BCRYPT, ['cost' => $this->cost])) {
            $this->users->hashes[$email] = password_hash($password, PASSWORD_BCRYPT, ['cost' => $this->cost]);
        }

        return '登入成功';
    }
}

// 範例使用低成本以便快速執行；正式環境使用 PASSWORD_DEFAULT 的預設成本或更高
$hash = password_hash('correct horse', PASSWORD_BCRYPT, ['cost' => 4]);
echo strlen($hash), ' ', substr($hash, 0, 7), ' ', $hash === password_hash('correct horse', PASSWORD_BCRYPT, ['cost' => 4]) ? '相同' : '每次不同', PHP_EOL;

$users = new UserStore(['ada@example.com' => $hash]);
$login = new LoginService($users, cost: 5);
echo $login->attempt(' Ada@example.com', 'correct horse', 0), ' ', password_get_info($users->hashes['ada@example.com'])['options']['cost'], PHP_EOL;
echo $login->attempt('nobody@example.com', 'x', 0), PHP_EOL;

foreach ([1, 2, 3, 4] as $second) {
    echo $second, ' ', $login->attempt('ada@example.com', 'wrong', $second), PHP_EOL;
}
echo $login->attempt('ada@example.com', 'correct horse', 5), PHP_EOL;
echo $login->attempt('ada@example.com', 'correct horse', 901), PHP_EOL;
var_dump(password_verify(str_repeat('a', 72) . 'x', password_hash(str_repeat('a', 72), PASSWORD_BCRYPT, ['cost' => 4])));`,
    out: '60 $2y$04$ 每次不同\n登入成功 5\n帳號或密碼錯誤\n1 帳號或密碼錯誤\n2 帳號或密碼錯誤\n3 帳號或密碼錯誤\n4 嘗試次數過多，請稍後再試\n嘗試次數過多，請稍後再試\n登入成功\nbool(true)',
    walk: ['登入成功時順便把成本由 4 提高到 5，使用者不需重設密碼。', '帳號不存在與密碼錯誤的訊息完全相同。', '第 4 次起直接拒絕，15 分鐘後才恢復。', '最後一行為 true：bcrypt 忽略第 72 個位元組之後的內容，因此要限制長度或改用 Argon2id。', 'SensitiveParameter 讓密碼不會出現在錯誤的呼叫紀錄。'],
    traps: [['WHERE password = hash($input)', '每次鹽都不同，無法用查詢比對。先依帳號取出，再以 password_verify 驗證。'], ['只依帳號鎖定', '有人可惡意鎖住他人。同時依 IP 限制，並採用逐漸延長的等待。']],
    task: ['寫函式 verifyAndUpgrade(string $password, string $hash): ?string：密碼錯誤回傳 null；正確則回傳應儲存的雜湊，必要時以 PASSWORD_DEFAULT 重新產生。', c`function verifyAndUpgrade(string $password, string $hash): ?string
{
    if (!password_verify($password, $hash)) {
        return null;
    }

    return password_needs_rehash($hash, PASSWORD_DEFAULT) ? password_hash($password, PASSWORD_DEFAULT) : $hash;
}`, ['!password_verify($password, $hash)', 'return null;', 'password_needs_rehash($hash, PASSWORD_DEFAULT)', 'password_hash($password, PASSWORD_DEFAULT)'], '只有驗證成功時才有明文密碼可以重新雜湊。'],
    quiz: ['為什麼不使用 SHA-256 儲存密碼？', ['結果太長', '計算太快，攻擊者每秒可嘗試極大量密碼', 'PHP 不支援', '無法處理中文'], 1, '密碼雜湊必須刻意緩慢並加上隨機鹽。'],
    test: { cases: ['正確密碼應通過，錯誤密碼應被拒絕。', '成本不同時要更新雜湊，相同則不變。', '帳號不存在與密碼錯誤的結果相同；空密碼不可通過。'], code: c`<?php

declare(strict_types=1);

use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class Passwords
{
    public function __construct(private readonly int $cost)
    {
    }

    public function hash(string $password): string
    {
        return password_hash($password, PASSWORD_BCRYPT, ['cost' => $this->cost]);
    }

    /** @return array{bool, ?string} 是否通過、需要更新時的新雜湊 */
    public function check(string $password, ?string $hash): array
    {
        $valid = password_verify($password, $hash ?? $this->hash('dummy')) && $hash !== null;
        $upgrade = $valid && password_needs_rehash($hash, PASSWORD_BCRYPT, ['cost' => $this->cost]);

        return [$valid, $upgrade ? $this->hash($password) : null];
    }
}

final class PasswordsTest extends TestCase
{
    public function testAcceptsCorrectPassword(): void
    {
        $passwords = new Passwords(4);
        $hash = $passwords->hash('correct horse');
        $this->assertSame([true, null], $passwords->check('correct horse', $hash));
        $this->assertStringNotContainsString('horse', $hash);
        $this->assertNotSame($hash, $passwords->hash('correct horse'));
    }

    #[TestWith(['wrong'])]
    #[TestWith([''])]
    #[TestWith(['Correct horse'])]
    public function testUnknownUserLooksLikeWrongPassword(string $password): void
    {
        $passwords = new Passwords(4);
        $this->assertSame([false, null], $passwords->check($password, $passwords->hash('correct horse')));
        $this->assertSame([false, null], $passwords->check($password, null));
    }

    public function testDummyPasswordDoesNotLogIn(): void
    {
        $this->assertSame([false, null], (new Passwords(4))->check('dummy', null));
    }

    public function testUpgradesOldHash(): void
    {
        [$valid, $upgraded] = (new Passwords(5))->check('secret', (new Passwords(4))->hash('secret'));
        $this->assertTrue($valid);
        $this->assertTrue(password_verify('secret', (string) $upgraded));
        $this->assertSame(5, password_get_info((string) $upgraded)['options']['cost']);
    }
}`, debug: '正確密碼無法通過時，檢查資料庫欄位是否太短而截斷雜湊（strlen 應為 60 以上），以及註冊與登入是否對密碼做了不同的處理，例如其中一邊使用 trim。', quiz: ['為什麼測試密碼 "dummy" 搭配不存在的帳號？', ['確認替代雜湊不會讓人登入', '測試長度', '提高成本', '避免 Session'], 0, '替代雜湊只用來消耗相同時間，絕不能成為通行方法。'] }
  },
  authorization: {
    why: '驗證確認「你是誰」，授權決定「你能對這筆資料做什麼」。最常見的嚴重漏洞是只檢查有沒有登入：使用者把網址 /orders/10 改成 /orders/11，就看到別人的資料。因此每次讀取與修改單筆資源時，都要在伺服器端確認關係，例如是否為擁有者或同一班級。隱藏按鈕只是方便使用者，不是安全措施。\n\n把規則集中在 Policy，以「使用者、動作、資源」作為輸入，預設拒絕，只允許明確列出的情況。查詢清單時，條件應直接寫進 SQL，而不是取出全部再過濾。對沒有權限的資源可回傳 404，避免透露它是否存在。重要操作應留下稽核紀錄。',
    code: c`<?php

declare(strict_types=1);

enum Role: string
{
    case Student = 'student';
    case Teacher = 'teacher';
    case Admin = 'admin';
}

enum Action
{
    case View;
    case Update;
    case Delete;
}

final readonly class User
{
    public function __construct(public int $id, public Role $role, public int $schoolId)
    {
    }
}

final readonly class Course
{
    public function __construct(public int $id, public int $ownerId, public int $schoolId, public bool $published)
    {
    }
}

final class CoursePolicy
{
    public static function allows(User $user, Action $action, Course $course): bool
    {
        if ($user->schoolId !== $course->schoolId) {
            return false;
        }
        $isOwner = $user->role === Role::Teacher && $user->id === $course->ownerId;

        return match ($action) {
            Action::View => $course->published || $isOwner || $user->role === Role::Admin,
            Action::Update => $isOwner || $user->role === Role::Admin,
            Action::Delete => $user->role === Role::Admin && !$course->published,
        };
    }
}

final class CourseController
{
    /** @param array<int, Course> $courses */
    public function __construct(private readonly array $courses)
    {
    }

    public function handle(User $user, Action $action, int $id): int
    {
        $course = $this->courses[$id] ?? null;
        if ($course === null || !CoursePolicy::allows($user, Action::View, $course)) {
            return 404;
        }

        return CoursePolicy::allows($user, $action, $course) ? 200 : 403;
    }
}

$controller = new CourseController([
    10 => new Course(10, ownerId: 1, schoolId: 1, published: true),
    11 => new Course(11, ownerId: 1, schoolId: 1, published: false),
]);
$users = [
    '擁有者' => new User(1, Role::Teacher, 1),
    '其他老師' => new User(2, Role::Teacher, 1),
    '學生' => new User(3, Role::Student, 1),
    '管理員' => new User(4, Role::Admin, 1),
    '他校管理員' => new User(5, Role::Admin, 2),
];
foreach ($users as $name => $user) {
    $results = [];
    foreach ([10, 11] as $id) {
        foreach (Action::cases() as $action) {
            $results[] = $controller->handle($user, $action, $id);
        }
    }
    echo implode(' ', $results), ' ', $name, PHP_EOL;
}`,
    out: '200 200 403 200 200 403 擁有者\n200 403 403 404 404 404 其他老師\n200 403 403 404 404 404 學生\n200 200 403 200 200 200 管理員\n404 404 404 404 404 404 他校管理員',
    walk: ['每列依序是課程 10、11 的檢視、修改與刪除。', '學校不同時一開始就拒絕，連管理員也不例外。', '看不到的課程回傳 404；看得到但不能操作則是 403。', 'match 列出所有動作，新增動作時若遺漏規則會立即拋出錯誤。'],
    traps: [['前端隱藏刪除按鈕就認為安全', '任何人都能直接送出請求。伺服器端必須檢查。'], ['if ($role !== "guest") 即允許', '新增角色時會意外開放。只列出允許的情況。']],
    task: ['寫函式 canDownload(User $user, int $ownerId, array $sharedWith): bool：管理員、擁有者，或編號在 $sharedWith 中的人可以下載（嚴格比較）。', c`function canDownload(User $user, int $ownerId, array $sharedWith): bool
{
    return $user->role === Role::Admin
        || $user->id === $ownerId
        || in_array($user->id, $sharedWith, true);
}`, ['$user->role === Role::Admin', '$user->id === $ownerId', 'in_array($user->id, $sharedWith, true)'], '三個條件任一成立即可。'],
    taskPre: 'final class User {}\n',
    quiz: ['使用者把網址中的訂單編號改掉後看到別人的訂單，缺少的是什麼？', ['密碼雜湊', '對該筆資源的授權檢查', 'CSRF token', 'HTTPS'], 1, '有登入不代表可以存取每一筆資料。']
  },
  uploads: {
    why: '上傳的檔案完全由使用者控制：檔名、副檔名與瀏覽器回報的類型都可以偽造。若把 shell.php 存進網站目錄，攻擊者開啟網址就能執行程式。因此要由伺服器檢查真正的內容、限制大小、自行產生隨機檔名，並存放在網站目錄之外，由程式檢查權限後再輸出。\n\n檢查順序是：錯誤代碼、大小、內容類型，圖片則進一步嘗試解碼，並限制寬高，避免很小的檔案解壓後耗盡記憶體。重新編碼圖片可移除夾帶的內容與 GPS 位置。SVG 可能含有程式，不應當成一般圖片。輸出時要設定正確的 Content-Type 與 nosniff。大小限制同時受 upload_max_filesize、post_max_size 與 Nginx 設定影響。',
    code: c`<?php

declare(strict_types=1);

final class UploadRejected extends RuntimeException
{
}

final readonly class ImageStore
{
    private const array TYPES = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp'];

    public function __construct(private string $folder, private int $maxBytes = 2_000_000, private int $maxPixels = 20_000_000)
    {
    }

    /** @param array{error: int, tmp_name: string} $file $_FILES 中的一筆 */
    public function save(array $file, callable $move): string
    {
        if (!is_int($file['error'] ?? null)) {
            throw new UploadRejected('一次只能上傳一個檔案');
        }
        match ($file['error']) {
            UPLOAD_ERR_OK => null,
            UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => throw new UploadRejected('檔案太大'),
            UPLOAD_ERR_NO_FILE => throw new UploadRejected('請選擇檔案'),
            default => throw new UploadRejected('上傳未完成，請重試'),
        };
        $path = $file['tmp_name'];
        $size = filesize($path);
        if ($size === false || $size === 0 || $size > $this->maxBytes) {
            throw new UploadRejected('檔案大小不符');
        }
        $type = (new finfo(FILEINFO_MIME_TYPE))->file($path);
        $extension = self::TYPES[$type] ?? throw new UploadRejected("不接受 {$type}");
        $info = @getimagesize($path);
        if ($info === false || $info[0] * $info[1] > $this->maxPixels) {
            throw new UploadRejected('圖片無法讀取或尺寸過大');
        }
        $name = bin2hex(random_bytes(16)) . ".{$extension}";
        if (!$move($path, "{$this->folder}/{$name}")) {
            throw new RuntimeException('cannot store the file');
        }

        return $name;
    }
}

$folder = sys_get_temp_dir() . '/uploads-' . bin2hex(random_bytes(4));
mkdir($folder);
$png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');
$samples = [
    '正常圖片' => [$png, UPLOAD_ERR_OK],
    '偽裝成圖片的程式' => ['<?php echo "x";', UPLOAD_ERR_OK],
    '空檔案' => ['', UPLOAD_ERR_OK],
    '超過伺服器上限' => ['', UPLOAD_ERR_INI_SIZE],
    '損壞的圖片' => [substr($png, 0, 12), UPLOAD_ERR_OK],
];
$store = new ImageStore($folder);
foreach ($samples as $label => [$content, $error]) {
    $temporary = tempnam(sys_get_temp_dir(), 'up');
    file_put_contents($temporary, $content);
    try {
        // 正式環境的第二個參數使用 move_uploaded_file(...)
        $name = $store->save(['error' => $error, 'tmp_name' => $temporary], rename(...));
        echo $label, '：已儲存，檔名長度 ', strlen($name), '，類型 ', pathinfo($name, PATHINFO_EXTENSION), PHP_EOL;
    } catch (UploadRejected $rejected) {
        echo $label, '：', $rejected->getMessage(), PHP_EOL;
    }
    if (is_file($temporary)) {
        unlink($temporary);
    }
}
array_map(unlink(...), glob("{$folder}/*"));
rmdir($folder);`,
    out: '正常圖片：已儲存，檔名長度 36，類型 png\n偽裝成圖片的程式：不接受 text/x-php\n空檔案：檔案大小不符\n超過伺服器上限：檔案太大\n損壞的圖片：不接受 application/octet-stream',
    walk: ['finfo 依檔案內容判斷類型，不看副檔名。', '副檔名由允許清單決定，不使用使用者提供的檔名。', 'move_uploaded_file 會確認檔案確實來自這次上傳，正式環境必須使用。', '一個欄位上傳多個檔案時，$_FILES 的各欄位會變成陣列，需另外處理。', '表單必須設定 enctype="multipart/form-data"。'],
    traps: [['以 $_FILES["f"]["type"] 判斷類型', '該值由瀏覽器提供，可任意偽造。使用 finfo。'], ['存成 public/uploads/ 加上原始檔名', '可能覆蓋檔案或執行程式。放在 public 之外並使用隨機檔名。']],
    task: ['寫函式 detectImageExtension(string $path): ?string：依 finfo 判斷，PNG 回傳 "png"、JPEG 回傳 "jpg"，其他回傳 null。', c`function detectImageExtension(string $path): ?string
{
    $type = (new finfo(FILEINFO_MIME_TYPE))->file($path);

    return ['image/png' => 'png', 'image/jpeg' => 'jpg'][$type] ?? null;
}`, ['new finfo(FILEINFO_MIME_TYPE)', '->file($path)', "'image/png' => 'png'", '?? null'], '以陣列作為允許清單，沒有列出的類型得到 null。'],
    quiz: ['判斷上傳檔案類型最可靠的依據是什麼？', ['副檔名', '瀏覽器送出的 type', '伺服器檢查檔案內容', '檔案大小'], 2, '前兩者都由使用者控制。']
  },
  'rest-api': {
    why: 'REST API 以網址代表資源，以 HTTP 方法代表操作，例如 GET /courses、PATCH /courses/7。一致性比完美更重要：所有錯誤使用相同格式，包含固定代碼（給程式判斷）、訊息（給人閱讀）與欄位錯誤；時間一律使用 ISO 8601；欄位名稱風格統一。\n\n清單必須分頁並限制上限。以頁碼分頁簡單，但資料很多或持續新增時會變慢、重複或遺漏；游標分頁以最後一筆的編號接續，結果穩定。輸出時明確列出欄位，不可直接輸出整列資料，以免洩漏內部欄位。公開後新增欄位通常安全，移除或改變意義則需要新版本。POST 可能因網路問題重送，可支援 Idempotency-Key 避免重複建立。',
    code: c`// public/index.php
declare(strict_types=1);

final class ApiError extends Exception
{
    public function __construct(public readonly int $status, public readonly string $error, string $message, public readonly array $fields = [])
    {
        parent::__construct($message);
    }
}

const COURSES = [
    ['id' => 1, 'title' => 'PHP', 'created_at' => '2026-09-01 08:00:00', 'cost' => 900],
    ['id' => 2, 'title' => 'Go', 'created_at' => '2026-09-02 08:00:00', 'cost' => 800],
    ['id' => 3, 'title' => 'Rust', 'created_at' => '2026-09-03 08:00:00', 'cost' => 700],
];

function present(array $row): array
{
    return [
        'id' => $row['id'],
        'title' => $row['title'],
        'createdAt' => (new DateTimeImmutable($row['created_at'], new DateTimeZone('UTC')))->format(DATE_ATOM),
    ];
}

function integer(string $name, int $default, int $min, int $max): int
{
    $value = filter_var($_GET[$name] ?? $default, FILTER_VALIDATE_INT, ['options' => ['min_range' => $min, 'max_range' => $max]]);

    return $value === false ? throw new ApiError(422, 'invalid_input', '查詢條件不正確', [$name => "須為 {$min} 到 {$max} 的整數"]) : $value;
}

function listCourses(): array
{
    $limit = integer('limit', 2, 1, 100);
    $after = integer('after', 0, 0, PHP_INT_MAX);
    $rows = array_slice(array_values(array_filter(COURSES, fn (array $row): bool => $row['id'] > $after)), 0, $limit + 1);
    $page = array_slice($rows, 0, $limit);

    return ['data' => array_map(present(...), $page), 'next' => count($rows) > $limit ? end($page)['id'] : null];
}

function dispatch(string $method, string $path): array
{
    if ($path === '/courses') {
        return $method === 'GET' ? listCourses() : throw new ApiError(405, 'method_not_allowed', '不支援此方法');
    }
    foreach (COURSES as $row) {
        if ($path === "/courses/{$row['id']}") {
            return ['data' => present($row)];
        }
    }
    throw new ApiError(404, 'not_found', '找不到資源');
}

try {
    [$status, $body] = [200, dispatch($_SERVER['REQUEST_METHOD'], (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH))];
} catch (ApiError $error) {
    $status = $error->status;
    $body = ['error' => array_filter(['code' => $error->error, 'message' => $error->getMessage(), 'fields' => $error->fields])];
} catch (Throwable $error) {
    error_log((string) $error);
    [$status, $body] = [500, ['error' => ['code' => 'internal', 'message' => '系統發生錯誤']]];
}
http_response_code($status);
header('Content-Type: application/json; charset=utf-8');
echo json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);`,
    out: 'GET /courses → 200 {"data":[{"id":1,"title":"PHP","createdAt":"2026-09-01T08:00:00+00:00"},{"id":2,"title":"Go","createdAt":"2026-09-02T08:00:00+00:00"}],"next":2}\nGET /courses?after=2 → 200 {"data":[{"id":3,"title":"Rust","createdAt":"2026-09-03T08:00:00+00:00"}],"next":null}\nGET /courses?limit=999 → 422 {"error":{"code":"invalid_input","message":"查詢條件不正確","fields":{"limit":"須為 1 到 100 的整數"}}}\nGET /courses/9 → 404 {"error":{"code":"not_found","message":"找不到資源"}}',
    walk: ['多取一筆就能判斷是否還有下一頁，不需要另外計算總數。', 'present 明確列出欄位，內部的 cost 不會外洩。', '用戶端依 error.code 判斷錯誤種類，訊息文字可自由修改。', '未預期的錯誤只寫入紀錄，回應不含細節。', '實際資料以 SQL 的 WHERE id > ? ORDER BY id LIMIT ? 取得。'],
    traps: [['echo json_encode($row) 直接輸出資料表', '日後新增的敏感欄位會自動外洩。以轉換函式明確列出。'], ['每個端點使用不同的錯誤格式', '用戶端難以處理。集中在一個地方轉換。']],
    task: ['寫函式 pageOf(array $rows, int $limit): array：$rows 已多取一筆，回傳 ["data" => 最多 $limit 筆, "hasMore" => 是否還有]。', c`function pageOf(array $rows, int $limit): array
{
    return ['data' => array_slice($rows, 0, $limit), 'hasMore' => count($rows) > $limit];
}`, ['array_slice($rows, 0, $limit)', 'count($rows) > $limit', "'hasMore' =>"], '筆數超過 $limit 就代表還有下一頁。'],
    quiz: ['資料持續新增的清單，為什麼適合游標分頁？', ['網址較短', '以最後一筆編號接續，不會因新增資料而重複或遺漏', '可以跳到任意頁', '不需要排序'], 1, '頁碼分頁在資料插入前方時，會使內容整體位移。']
  }
};
