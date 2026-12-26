import { code as c } from '../code.js';

export default {
  'laravel-install': {
    why: '建立專案前要先備妥 PHP、Composer，以及需要編譯前端時的 Node.js。以 composer create-project laravel/laravel academy 建立專案後，會產生 .env 與 APP_KEY，並預設使用 SQLite，因此不必先安裝資料庫就能開始。APP_KEY 用於加密 Cookie 與資料，每個環境應各自產生；遺失或更換後，既有的加密內容就無法解開。\n\n新成員加入時的流程應該固定：取得程式、composer install、複製 .env.example、php artisan key:generate、執行 migration。把環境需求寫成可執行的檢查指令，比寫在文件中可靠，因為缺少設定時會直接指出是哪一項。正式環境的網站根目錄必須指向 public，並確保 storage 與 bootstrap/cache 可寫入。',
    code: c`// config/academy.php
return [
    'support_email' => env('SUPPORT_EMAIL', 'help@example.com'),
    'timezone' => env('ACADEMY_TIMEZONE', 'Asia/Taipei'),
];
// app/Console/Commands/CheckSetup.php
namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Throwable;

final class CheckSetup extends Command
{
    protected $signature = 'app:check';
    protected $description = '檢查執行環境與設定';

    public function handle(): int
    {
        $checks = [
            'PHP 8.3 以上' => PHP_VERSION_ID >= 80300,
            'APP_KEY 已設定' => filled(config('app.key')),
            '支援信箱格式' => filter_var(config('academy.support_email'), FILTER_VALIDATE_EMAIL) !== false,
            '時區名稱' => in_array(config('academy.timezone'), timezone_identifiers_list(), true),
            'storage 可寫入' => is_writable(storage_path()),
            '資料表已建立' => $this->hasTables(),
        ];
        foreach ($checks as $name => $passed) {
            $this->line(($passed ? '通過' : '失敗') . '  ' . $name);
        }

        return in_array(false, $checks, true) ? self::FAILURE : self::SUCCESS;
    }

    private function hasTables(): bool
    {
        try {
            DB::connection()->getPdo();

            return Schema::hasTable('users');
        } catch (Throwable) {
            return false;
        }
    }
}`,
    out: '$ php artisan app:check; echo "離開碼 $?"\n通過  PHP 8.3 以上\n通過  APP_KEY 已設定\n通過  支援信箱格式\n通過  時區名稱\n通過  storage 可寫入\n通過  資料表已建立\n離開碼 0\n$ SUPPORT_EMAIL=wrong php artisan app:check | grep 失敗\n失敗  支援信箱格式',
    walk: ['建立專案：composer create-project laravel/laravel academy，再執行 php artisan serve 開啟網站。', '範例各段是不同檔案，PHP 檔案開頭都要加上 <?php；指令類別也可用 php artisan make:command CheckSetup 產生。', '放在 app/Console/Commands 的指令會自動註冊。', '離開碼讓部署流程能在環境不正確時停止。', '真正的環境變數優先於 .env，因此第二次執行可直接改變設定。'],
    traps: [['把 .env 提交到 Git', '金鑰與密碼外洩。只提交沒有真實值的 .env.example，已外洩的金鑰要立即更換。'], ['出現 "No application encryption key has been specified"', '缺少 APP_KEY。執行 php artisan key:generate。']],
    task: ['寫 config/academy.php 的回傳陣列：name 讀取 ACADEMY_NAME，預設為「PHP 學院」；page_size 讀取 ACADEMY_PAGE_SIZE，轉為整數，預設 20。', c`return [
    'name' => env('ACADEMY_NAME', 'PHP 學院'),
    'page_size' => (int) env('ACADEMY_PAGE_SIZE', 20),
];`, ["env('ACADEMY_NAME', 'PHP 學院')", "(int) env('ACADEMY_PAGE_SIZE', 20)"], '環境變數讀出來是字串，數字需自行轉型。'],
    taskNoRun: true,
    quiz: ['新成員取得 Laravel 專案後，為什麼還要自己建立 .env？', ['檔案太大', '其中含有各環境不同的設定與機密，不會存入 Git', '它是編譯結果', 'Composer 會刪除它'], 1, '依 .env.example 建立並填入自己的值。'],
    test: { cases: ['環境正確時指令成功，並列出所有項目。', '只有一項不正確時，其餘仍應顯示通過。', '缺少金鑰、信箱或時區錯誤時，離開碼不可為 0。'], code: c`<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

final class CheckSetupTest extends TestCase
{
    use RefreshDatabase;

    public function test_passes_with_valid_settings(): void
    {
        $this->artisan('app:check')->expectsOutput('通過  資料表已建立')->assertExitCode(0);
    }

    #[TestWith(['app.key', '', '失敗  APP_KEY 已設定'])]
    #[TestWith(['academy.support_email', 'wrong', '失敗  支援信箱格式'])]
    #[TestWith(['academy.timezone', 'Taipei', '失敗  時區名稱'])]
    public function test_reports_invalid_setting(string $key, string $value, string $line): void
    {
        config([$key => $value]);
        $this->artisan('app:check')->expectsOutput($line)->expectsOutput('通過  storage 可寫入')->assertExitCode(1);
    }

    public function test_reports_missing_tables(): void
    {
        Schema::drop('users');
        $this->artisan('app:check')->expectsOutput('失敗  資料表已建立')->assertExitCode(1);
    }
}`, debug: '出現 500 時先看 storage/logs/laravel.log；若連紀錄檔都沒有，通常是 storage 沒有寫入權限。執行 php artisan about 可查看 PHP、Laravel、快取與驅動程式等資訊。', quiz: ['檢查指令失敗時，為什麼要回傳非 0 的離開碼？', ['顯示紅色', '讓部署腳本能判斷並停止', '避免寫入紀錄', '加快執行'], 1, '腳本無法依畫面文字可靠地判斷結果。'] }
  },
  'laravel-lifecycle': {
    why: '每個請求都從 public/index.php 開始：載入自動載入器，由 bootstrap/app.php 建立應用程式，依序執行所有 Service Provider 的 register 與 boot，再通過全域中介層、路由比對、路由中介層，最後到達 Controller。回應沿原路返回，因此中介層可在 $next 之前處理請求、之後處理回應。\n\nterminate 方法在回應送出後執行，適合記錄耗時。沒有被處理的例外會交給統一的例外處理器，在 bootstrap/app.php 的 withExceptions 設定轉換成什麼回應、是否回報。領域例外在此轉成 409 之類的狀態碼，Controller 就不必到處 try/catch。使用 Octane 時應用程式會常駐記憶體，provider 只執行一次，因此不可把請求資料存進共用物件。',
    code: c`// app/Http/Middleware/AssignRequestId.php
namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Response;

final class AssignRequestId
{
    public function handle(Request $request, Closure $next): Response
    {
        $given = (string) $request->header('X-Request-Id');
        $id = preg_match('/^[\w-]{8,64}\z/', $given) === 1 ? $given : (string) Str::uuid();
        Context::add('request_id', $id);

        $response = $next($request);
        $response->headers->set('X-Request-Id', $id);

        return $response;
    }

    public function terminate(Request $request, Response $response): void
    {
        Log::info('request finished', ['path' => $request->path(), 'status' => $response->getStatusCode()]);
    }
}
// app/Exceptions/CourseFull.php
namespace App\Exceptions;

use DomainException;

final class CourseFull extends DomainException
{
}
// bootstrap/app.php
use App\Exceptions\CourseFull;
use App\Http\Middleware\AssignRequestId;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__ . '/../routes/web.php',
        api: __DIR__ . '/../routes/api.php',
        commands: __DIR__ . '/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->prepend(AssignRequestId::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn (Request $request) => $request->is('api/*') || $request->expectsJson());
        $exceptions->dontReport(CourseFull::class);
        $exceptions->render(fn (CourseFull $error) => response()->json(['code' => 'course_full', 'message' => $error->getMessage()], 409));
    })
    ->create();
// routes/api.php
use App\Exceptions\CourseFull;
use Illuminate\Support\Facades\Context;
use Illuminate\Support\Facades\Route;

Route::get('/ping', fn () => ['request_id' => Context::get('request_id')]);
Route::post('/enroll', fn () => throw new CourseFull('course is full'));
Route::get('/bug', fn () => throw new LogicException('secret detail'));`,
    out: 'GET /api/ping [X-Request-Id: order-12345] → 200 {"request_id":"order-12345"}\nPOST /api/enroll → 409 {"code":"course_full","message":"course is full"}\nGET /api/bug → 500 {\n    "message": "Server Error"\n}\nGET /api/none → 404 {\n    "message": "The route api/none could not be found."\n}\n$ php artisan route:list --path=api --except-vendor | grep -c api/\n3',
    walk: ['執行結果中，中括號內是請求標頭。自訂編號只接受安全的字元與長度，避免惡意內容寫入紀錄。', 'Context 的資料會自動附加到之後的每筆紀錄，也會傳到佇列工作。', 'CourseFull 是預期內的情況，轉成 409 且不回報為錯誤。', 'LogicException 屬於程式錯誤：使用者只看到通用訊息，細節寫入紀錄。', '全域中介層用 prepend 加入；只想套用到 API 時使用 $middleware->api(...)。'],
    traps: [['在 Service Provider 的 register 中讀取其他服務', '該服務可能尚未註冊。register 只做綁定，使用服務放在 boot。'], ['正式環境設定 APP_DEBUG=true', '錯誤頁會顯示程式內容與設定。務必設為 false。']],
    task: ['寫中介層的 handle 方法：先取得下一層的回應，再加上標頭 X-App，值為 academy，最後回傳。', c`public function handle(Request $request, Closure $next): Response
{
    $response = $next($request);
    $response->headers->set('X-App', 'academy');

    return $response;
}`, ['$response = $next($request);', "$response->headers->set('X-App', 'academy')", 'return $response;'], '在 $next 之後的程式處理的是回應。'],
    taskNoRun: true,
    quiz: ['中介層的 terminate 方法何時執行？', ['請求進入時', '回應送出之後', '發生例外時', '應用程式安裝時'], 1, '適合做不影響使用者等待時間的紀錄。'],
    test: { cases: ['合法的編號應原樣傳回，並可在處理程式中取得。', '沒有編號、剛好 8 字與過短的編號。', '領域例外為 409；程式錯誤為 500，且不可洩漏細節。'], code: c`<?php

namespace Tests\Feature;

use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

final class LifecycleTest extends TestCase
{
    #[TestWith(['order-12345', true])]
    #[TestWith(['12345678', true])]
    #[TestWith(['1234567', false])]
    #[TestWith(["bad\tvalue-1", false])]
    #[TestWith(['', false])]
    public function test_request_id(string $given, bool $kept): void
    {
        $response = $this->getJson('/api/ping', ['X-Request-Id' => $given]);
        $response->assertOk();
        $id = $response->headers->get('X-Request-Id');
        $this->assertSame($kept, $id === $given);
        $response->assertExactJson(['request_id' => $id]);
    }

    public function test_expected_failure_is_409(): void
    {
        $response = $this->postJson('/api/enroll');
        $response->assertConflict();
        $response->assertJsonPath('code', 'course_full');
    }

    public function test_bug_does_not_leak_details(): void
    {
        config(['app.debug' => false]);
        $response = $this->getJson('/api/bug');
        $response->assertInternalServerError();
        $response->assertExactJson(['message' => 'Server Error']);
    }
}`, debug: '中介層沒有作用時，以 php artisan route:list -v 查看路由實際套用的中介層與順序。發生例外時，測試中可加入 $this->withoutExceptionHandling()，直接看到原始錯誤。', quiz: ['測試為什麼要把 app.debug 設為 false？', ['加快速度', '確認正式環境不會洩漏內部訊息', '關閉中介層', '啟用快取'], 1, 'debug 開啟時會附上完整錯誤內容。'] }
  },
  'laravel-routing': {
    why: 'Route Model Binding 讓路由參數直接變成 Model：/courses/{course} 會依值查詢，找不到自動回傳 404，Controller 不必重複撰寫查詢。可用 {course:slug} 指定查詢欄位。巢狀路由 /courses/{course}/lessons/{lesson} 要加上 scopeBindings()，否則任何課程網址都能取得其他課程的單元。\n\nRoute::apiResource 一次註冊 index、store、show、update、destroy 五個標準動作，網址與名稱一致。Controller 只保留這些標準方法，出現額外動作時，通常代表應拆出新的 Controller。連結一律以 route("名稱") 產生，日後改變網址時就不必到處修改。enum 型別的參數會自動驗證，不合法的值回傳 404。',
    code: c`// database/migrations/2026_01_01_000000_create_course_tables.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('courses', function (Blueprint $table): void {
            $table->id();
            $table->string('slug')->unique();
            $table->string('title');
            $table->string('level');
        });
        Schema::create('lessons', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->string('title');
        });
    }
};
// app/Enums/Level.php
namespace App\Enums;

enum Level: string
{
    case Basic = 'basic';
    case Advanced = 'advanced';
}
// app/Models/Course.php
namespace App\Models;

use App\Enums\Level;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['slug', 'title', 'level'])]
class Course extends Model
{
    public $timestamps = false;
    protected $casts = ['level' => Level::class];

    public function lessons(): HasMany
    {
        return $this->hasMany(Lesson::class);
    }

    public function getRouteKeyName(): string
    {
        return 'slug';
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
// app/Http/Controllers/CourseController.php
namespace App\Http\Controllers;

use App\Enums\Level;
use App\Models\Course;
use App\Models\Lesson;
use Illuminate\Http\Response;

final class CourseController extends Controller
{
    public function show(Course $course): array
    {
        return ['title' => $course->title, 'url' => route('courses.show', $course, absolute: false)];
    }

    public function destroy(Course $course): Response
    {
        $course->delete();

        return response()->noContent();
    }

    public function byLevel(Level $level): array
    {
        return Course::where('level', $level)->orderBy('id')->pluck('title')->all();
    }

    public function lesson(Course $course, Lesson $lesson): array
    {
        return ['course' => $course->slug, 'lesson' => $lesson->title];
    }
}
// routes/api.php
use App\Http\Controllers\CourseController;
use Illuminate\Support\Facades\Route;

Route::controller(CourseController::class)->group(function (): void {
    Route::get('/levels/{level}/courses', 'byLevel');
    Route::get('/courses/{course}/lessons/{lesson}', 'lesson')->scopeBindings();
});
Route::apiResource('courses', CourseController::class)->only(['show', 'destroy']);
// database/seeders/DatabaseSeeder.php
namespace Database\Seeders;

use App\Models\Course;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        foreach ([['php', 'PHP', 'basic'], ['go', 'Go', 'advanced']] as [$slug, $title, $level]) {
            Course::create(compact('slug', 'title', 'level'))->lessons()->create(['title' => "{$title} 入門"]);
        }
    }
}`,
    out: '$ php artisan db:seed --quiet\nGET /api/courses/php → 200 {"title":"PHP","url":"\\/api\\/courses\\/php"}\nGET /api/courses/none → 404 {\n    "message": "No query results for model [App\\\\Models\\\\Course] none"\n}\nGET /api/levels/basic/courses → 200 ["PHP"]\nGET /api/levels/expert/courses → 404 {\n    "message": "Case [expert] not found on Backed Enum [App\\\\Enums\\\\Level]."\n}\nGET /api/courses/php/lessons/1 → 200 {"course":"php","lesson":"PHP 入門"}\nGET /api/courses/php/lessons/2 → 404 {\n    "message": "No query results for model [App\\\\Models\\\\Lesson] 2"\n}\nDELETE /api/courses/go → 204\nGET /api/courses/go → 404 {\n    "message": "No query results for model [App\\\\Models\\\\Course] go"\n}',
    walk: ['getRouteKeyName 讓所有 {course} 都以 slug 查詢，產生網址時也使用 slug。', '單元 2 屬於 go，因 scopeBindings 而在 php 底下找不到。', 'expert 不是 Level 的成員，自動回傳 404。', 'DELETE 成功回傳 204，沒有內容。JSON 中的中文實際會以 \\uXXXX 表示，此處已還原方便閱讀。', '真正的刪除路由必須加上登入與授權檢查，見後續課程。'],
    traps: [['Route::get("/courses/{course}") 寫在 /courses/new 之前', 'new 會被當成課程代碼。固定網址要先註冊，或限制參數格式。'], ['巢狀資源沒有使用 scopeBindings', '可透過任意課程網址讀到其他課程的單元。']],
    task: ['為 lessons 註冊巢狀 API 資源 courses.lessons，使用 LessonController，只開放 index 與 show，並限制單元屬於該課程。', c`Route::apiResource('courses.lessons', LessonController::class)
    ->only(['index', 'show'])
    ->scoped();`, ["Route::apiResource('courses.lessons', LessonController::class)", "->only(['index', 'show'])", '->scoped()'], '資源路由使用 scoped() 限制上下層關係。'],
    taskNoRun: true,
    quiz: ['路由參數以 Course $course 接收，但資料不存在時會怎樣？', ['傳入 null', '自動回傳 404', '建立新資料', '回傳 500'], 1, '因此 Controller 不需要自行檢查。'],
    test: { cases: ['以代碼應取得正確課程與單元。', '刪除後再次讀取為 404，單元也一併刪除。', '其他課程的單元、不存在的等級與不支援的方法都應被拒絕。'], code: c`<?php

namespace Tests\Feature;

use App\Models\Course;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

final class CourseRoutingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_shows_course_by_slug(): void
    {
        $response = $this->getJson('/api/courses/php');
        $response->assertExactJson(['title' => 'PHP', 'url' => '/api/courses/php']);
    }

    public function test_lesson_must_belong_to_course(): void
    {
        $lesson = Course::firstWhere('slug', 'go')->lessons()->first();
        $response = $this->getJson("/api/courses/go/lessons/{$lesson->id}");
        $response->assertOk();
        $response = $this->getJson("/api/courses/php/lessons/{$lesson->id}");
        $response->assertNotFound();
    }

    public function test_delete_also_removes_lessons(): void
    {
        $response = $this->deleteJson('/api/courses/go');
        $response->assertNoContent();
        $this->assertDatabaseCount('lessons', 1);
        $response = $this->deleteJson('/api/courses/go');
        $response->assertNotFound();
    }

    #[TestWith(['GET', '/api/levels/expert/courses', 404])]
    #[TestWith(['GET', '/api/courses/1', 404])]
    #[TestWith(['PUT', '/api/courses/php', 405])]
    public function test_rejects(string $method, string $uri, int $status): void
    {
        $response = $this->json($method, $uri);
        $response->assertStatus($status);
    }
}`, debug: '以 php artisan route:list 確認網址、方法與名稱。綁定沒有作用時，檢查路由參數名稱是否與方法的變數名稱相同：{course} 必須對應 $course。', quiz: ['為什麼要測試以 /api/courses/php 讀取 go 的單元？', ['測試中文', '確認巢狀資源不會越界存取', '檢查排序', '增加覆蓋率'], 1, '只測正常網址無法發現缺少範圍限制。'] }
  },
  'laravel-blade': {
    why: 'Blade 模板會編譯成一般 PHP 並快取。{{ }} 自動跳脫，{!! !!} 則原樣輸出，只能用在自己產生且確定安全的內容。版面與重複的區塊應做成元件：放在 resources/views/components 的檔案，以 <x-名稱> 使用，@props 宣告參數，$slot 代表包在其中的內容，$attributes 收集其餘的 HTML 屬性。\n\n表單必須加上 @csrf；PUT、PATCH、DELETE 則以 @method 補足，因為 HTML 表單只支援 GET 與 POST。驗證失敗時 Laravel 會轉回原頁，用 old() 取回輸入，用 @error 顯示訊息，並以 aria-describedby 讓輔助工具讀到錯誤。CSS 與 JavaScript 由 Vite 編譯，以 @vite 引入，檔名帶有雜湊值，因此可長期快取。',
    code: c`{{-- resources/views/components/layout.blade.php --}}
@props(['title'])
<!doctype html>
<html lang="zh-Hant">
<head><title>{{ $title }}｜學院</title></head>
<body>{{ $slot }}</body>
</html>
{{-- resources/views/components/field.blade.php --}}
@props(['name', 'label'])
<label for="{{ $name }}">{{ $label }}</label>
<input id="{{ $name }}" name="{{ $name }}" value="{{ old($name) }}" @error($name) aria-invalid="true" aria-describedby="{{ $name }}-error" @enderror {{ $attributes }}>
@error($name)<p id="{{ $name }}-error">{{ $message }}</p>@enderror
{{-- resources/views/courses/index.blade.php --}}
<x-layout title="課程">
@forelse ($courses as $course)
<p @class(['course', 'featured' => $course['featured']])>{{ $loop->iteration }}. {{ $course['title'] }}</p>
@empty
<p>目前沒有課程</p>
@endforelse
</x-layout>
{{-- resources/views/courses/create.blade.php --}}
<x-layout title="新增課程">
<form method="post" action="{{ route('courses.store') }}">
@csrf
<x-field name="title" label="標題" maxlength="50" required />
<button>新增</button>
</form>
</x-layout>
// routes/web.php
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/courses', fn (Request $request) => view('courses.index', [
    'courses' => $request->boolean('empty') ? [] : [
        ['title' => 'PHP & Laravel', 'featured' => true],
        ['title' => '<script>alert(1)</script>', 'featured' => false],
    ],
]));
Route::view('/courses/create', 'courses.create');
Route::post('/courses', function (Request $request) {
    $request->validate(['title' => ['required', 'max:50']], attributes: ['title' => '標題']);

    return to_route('courses.store')->with('status', '已新增');
})->name('courses.store');`,
    out: 'GET /courses → 200 <!doctype html>\n<html lang="zh-Hant">\n<head><title>課程｜學院</title></head>\n<body><p class="course featured">1. PHP &amp; Laravel</p>\n<p class="course">2. &lt;script&gt;alert(1)&lt;/script&gt;</p></body>\n</html>\nGET /courses?empty=1 → 200 <!doctype html>\n<html lang="zh-Hant">\n<head><title>課程｜學院</title></head>\n<body><p>目前沒有課程</p></body>\n</html>\n$ php artisan view:cache --quiet && echo 模板編譯成功\n模板編譯成功',
    walk: ['惡意標題被跳脫，只會顯示成文字。', '@forelse 同時處理有資料與沒有資料的情況。', '@class 只加入條件成立的類別。', 'field 元件把標籤、舊輸入、錯誤與無障礙屬性集中在一處。', '前端資產在 layout 的 head 加上 @vite(["resources/css/app.css", "resources/js/app.js"])，並先執行 npm run build；本例未使用，因此不需要 Node.js。'],
    traps: [['以 {!! !!} 顯示使用者輸入', '造成 XSS。改用 {{ }}；需要 HTML 時先以淨化套件處理。'], ['在模板中呼叫 Course::all()', '查詢散落各處，也容易產生 N+1。由 Controller 準備好資料。']],
    task: ['寫 Blade：以 @forelse 逐一顯示 $lessons 的 title（自動跳脫），沒有資料時顯示「尚無單元」。', c`@forelse ($lessons as $lesson)
<li>{{ $lesson->title }}</li>
@empty
<li>尚無單元</li>
@endforelse`, ['@forelse ($lessons as $lesson)', '{{ $lesson->title }}', '@empty', '尚無單元', '@endforelse'], '@empty 之後的內容只在沒有資料時顯示。'],
    taskNoRun: true,
    starter: c`{{-- TODO：以 @forelse 顯示單元，沒有資料時顯示「尚無單元」 --}}
`,
    quiz: ['Blade 的 {{ $title }} 與 {!! $title !!} 差在哪裡？', ['前者較慢', '前者會跳脫 HTML，後者原樣輸出', '後者只能顯示數字', '沒有差別'], 1, '一般內容一律使用 {{ }}。'],
    test: { cases: ['頁面應顯示標題與所有課程。', '沒有課程時顯示提示文字。', '惡意內容必須跳脫；驗證失敗要保留輸入並顯示錯誤。'], code: c`<?php

namespace Tests\Feature;

use Tests\TestCase;

final class CoursePageTest extends TestCase
{
    public function test_lists_courses_and_escapes_html(): void
    {
        $response = $this->get('/courses');
        $response->assertOk();
        $response->assertSee('PHP & Laravel');
        $response->assertSee('&lt;script&gt;', escape: false);
        $response->assertDontSee('<script>', escape: false);
    }

    public function test_empty_state(): void
    {
        $response = $this->get('/courses?empty=1');
        $response->assertSeeText('目前沒有課程');
        $response->assertDontSee('PHP');
    }

    public function test_invalid_form_keeps_input_and_shows_error(): void
    {
        $title = str_repeat('x', 51);
        $response = $this->from('/courses/create')->post('/courses', ['title' => $title]);
        $response->assertRedirect('/courses/create');

        $response = $this->get('/courses/create');
        $response->assertSee($title);
        $response->assertSee('aria-invalid="true"', escape: false);
    }

    public function test_component_renders_label(): void
    {
        $view = $this->withViewErrors([])->blade('<x-field name="title" label="A & B" required />');
        $this->assertStringContainsString('A &amp; B</label>', (string) $view);
        $this->assertStringNotContainsString('aria-invalid', (string) $view);
    }
}`, debug: '修改模板後沒有變化，可執行 php artisan view:clear。出現 419 代表表單缺少 @csrf 或 Session 過期。Vite manifest not found 表示尚未執行 npm run build，開發時則需執行 npm run dev。', quiz: ['assertSee 的 escape: false 用於什麼情況？', ['比對原始 HTML 內容', '忽略大小寫', '停用 CSRF', '檢查圖片'], 0, '預設會先跳脫要尋找的文字，適合比對一般內容。'] }
  },
  'laravel-validation': {
    why: 'Form Request 把授權與驗證規則移出 Controller，不通過時網頁自動轉回表單，API 則回傳 422 與各欄位錯誤。規則要同時限制型別、長度與範圍；字串一定要設上限。sometimes 表示有送才檢查，適合 PATCH；nullable 允許 null。陣列要驗證每個元素，例如 lessons.*.title，並限制數量。\n\n驗證後以 validated() 取得資料，再轉成 readonly DTO 交給核心邏輯：型別明確，核心也不依賴 HTTP。跨欄位的規則寫在 after()。資料庫唯一性除了 unique 規則，還必須有唯一索引，因為兩個請求可能同時通過檢查。驗證不等於授權，格式正確不代表這個人可以操作。',
    code: c`// app/Data/NewCourse.php
namespace App\Data;

use Carbon\CarbonImmutable;

final readonly class NewCourse
{
    /** @param list<string> $lessons */
    public function __construct(
        public string $title,
        public CarbonImmutable $startsAt,
        public CarbonImmutable $endsAt,
        public array $lessons,
        public ?string $note = null,
    ) {
    }
}
// app/Http/Requests/StoreCourseRequest.php
namespace App\Http\Requests;

use App\Data\NewCourse;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

final class StoreCourseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // 本課只示範驗證；實際應檢查 $this->user()->can('create', Course::class)
    }

    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:50'],
            'starts_at' => ['required', 'date_format:Y-m-d'],
            'ends_at' => ['required', 'date_format:Y-m-d', 'after:starts_at'],
            'lessons' => ['required', 'array', 'list', 'max:3'],
            'lessons.*.title' => ['required', 'string', 'max:50', 'distinct'],
            'note' => ['nullable', 'string', 'max:200'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->isEmpty() && $this->toData()->startsAt->diffInDays($this->toData()->endsAt) > 365) {
                $validator->errors()->add('ends_at', '課程不可超過一年');
            }
        }];
    }

    public function messages(): array
    {
        return ['title.required' => '請填寫標題', 'ends_at.after' => '結束日期須晚於開始日期', 'lessons.*.title.distinct' => '單元名稱重複'];
    }

    public function toData(): NewCourse
    {
        $data = $this->validator->validated();

        return new NewCourse(
            $data['title'],
            CarbonImmutable::parse($data['starts_at']),
            CarbonImmutable::parse($data['ends_at']),
            array_column($data['lessons'], 'title'),
            $data['note'] ?? null,
        );
    }
}
// routes/api.php
use App\Http\Requests\StoreCourseRequest;
use Illuminate\Support\Facades\Route;

Route::post('/courses', function (StoreCourseRequest $request) {
    $course = $request->toData();

    return response()->json(['title' => $course->title, 'days' => $course->startsAt->diffInDays($course->endsAt), 'lessons' => $course->lessons], 201);
});`,
    out: 'POST /api/courses {"title":" PHP ","starts_at":"2026-09-01","ends_at":"2026-09-11","lessons":[{"title":"HTTP"}],"admin":true} → 201 {"title":"PHP","days":10,"lessons":["HTTP"]}\nPOST /api/courses {"title":" ","starts_at":"2026-09-01","ends_at":"2026-09-01","lessons":[{"title":"A"},{"title":"A"}]} → 422 {"message":"請填寫標題 (and 3 more errors)","errors":{"title":["請填寫標題"],"ends_at":["結束日期須晚於開始日期"],"lessons.0.title":["單元名稱重複"],"lessons.1.title":["單元名稱重複"]}}\nPOST /api/courses {"title":"PHP","starts_at":"2026-01-01","ends_at":"2028-01-01","lessons":[{"title":"A"}]} → 422 {"message":"課程不可超過一年","errors":{"ends_at":["課程不可超過一年"]}}',
    walk: ['Laravel 預設會去除前後空白，並把空字串轉成 null，因此只有空白的標題視為未填。', '多傳的 admin 沒有對應規則，不會出現在 validated() 中。', '陣列元素的錯誤以 lessons.1.title 指出是第幾筆。', 'after 只在基本規則都通過後才檢查一年上限。', '核心邏輯收到 NewCourse，不需要知道資料來自 HTTP。JSON 中的中文實際會以 \\uXXXX 表示，此處已還原方便閱讀。'],
    traps: [['使用 $request->all() 建立資料', '包含未驗證的欄位。改用 validated() 或 DTO。'], ['只寫 unique 規則，沒有資料庫唯一索引', '同時送出時仍可能重複。兩者都要有，並處理重複錯誤。']],
    task: ['寫 rules() 方法：email 必填、格式為 email、最多 255 字；age 可為 null，否則為 0 到 120 的整數。', c`public function rules(): array
{
    return [
        'email' => ['required', 'string', 'email', 'max:255'],
        'age' => ['nullable', 'integer', 'between:0,120'],
    ];
}`, ["'required', 'string', 'email', 'max:255'", "'nullable', 'integer', 'between:0,120'"], '每個欄位以陣列列出規則。'],
    taskNoRun: true,
    quiz: ['API 請求未通過 Form Request 驗證時，預設回應是什麼？', ['200 與錯誤訊息', '422 與各欄位錯誤', '500', '轉址到首頁'], 1, 'Controller 的程式不會執行。'],
    test: { cases: ['合法資料應轉成正確型別的內容。', '標題 50 字、剛好 365 天、單元 3 筆都應通過。', '每種不合格資料都要指出正確欄位。'], code: c`<?php

namespace Tests\Feature;

use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

final class StoreCourseTest extends TestCase
{
    private const array VALID = ['title' => 'PHP', 'starts_at' => '2026-01-01', 'ends_at' => '2026-01-11', 'lessons' => [['title' => 'A']]];

    public function test_creates_course(): void
    {
        $response = $this->postJson('/api/courses', [...self::VALID, 'admin' => true]);
        $response->assertCreated();
        $response->assertExactJson(['title' => 'PHP', 'days' => 10, 'lessons' => ['A']]);
    }

    #[TestWith([['ends_at' => '2027-01-01']])]
    #[TestWith([['lessons' => [['title' => 'A'], ['title' => 'B'], ['title' => 'C']]]])]
    #[TestWith([['note' => null]])]
    public function test_accepts_limits(array $changes): void
    {
        $response = $this->postJson('/api/courses', [...self::VALID, 'title' => str_repeat('課', 50), ...$changes]);
        $response->assertCreated();
    }

    #[TestWith([['title' => ' '], 'title'])]
    #[TestWith([['title' => ['x']], 'title'])]
    #[TestWith([['starts_at' => '2026-02-30'], 'starts_at'])]
    #[TestWith([['ends_at' => '2026-01-01'], 'ends_at'])]
    #[TestWith([['ends_at' => '2027-01-02'], 'ends_at'])]
    #[TestWith([['lessons' => []], 'lessons'])]
    #[TestWith([['lessons' => [['title' => 'A'], ['title' => 'A']]], 'lessons.1.title'])]
    public function test_rejects_invalid_input(array $changes, string $field): void
    {
        $response = $this->postJson('/api/courses', [...self::VALID, ...$changes]);
        $response->assertUnprocessable();
        $response->assertJsonValidationErrors($field);
    }
}`, debug: '以 $response->dump() 查看完整錯誤內容。API 收到 302 而不是 422，代表請求沒有 Accept: application/json。規則沒有觸發時，確認欄位名稱與實際送出的結構一致。', quiz: ['測試為什麼以一組合法資料為基礎，每次只改變一個欄位？', ['減少輸入', '確保錯誤確實由該欄位造成', 'Laravel 要求', '加快速度'], 1, '同時有多個錯誤時，無法證明每條規則都有效。'] }
  },
  'laravel-eloquent-advanced': {
    why: '資料變多後，寫法的差異會造成數十倍的速度落差。原則是讓資料庫完成篩選、計數與排序，只取回需要的欄位。whereHas 依關聯篩選、withExists 判斷是否存在、withCount 計數，都不必載入關聯。多對多關係的額外資料放在中介表，以 withPivot 取用。\n\n處理大量資料不可用 all()：chunkById 分批取得，且以編號接續，適合邊處理邊更新；lazyById 則能像迴圈一樣逐筆處理。大量寫入使用 upsert，一次處理多筆，並依唯一鍵決定新增或更新，但不會觸發 Model 事件。firstOrCreate 在同時請求時仍需依靠唯一索引。最後要依實際查詢建立複合索引，並以 explain 確認是否使用。',
    code: c`// database/migrations/2026_01_01_000000_create_enrollment_tables.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('students', function (Blueprint $table): void {
            $table->id();
            $table->string('name')->unique();
        });
        Schema::create('courses', function (Blueprint $table): void {
            $table->id();
            $table->string('code')->unique();
            $table->string('title');
        });
        Schema::create('course_student', function (Blueprint $table): void {
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->foreignId('student_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('score')->nullable();
            $table->primary(['course_id', 'student_id']);
            $table->index(['student_id', 'score']);
        });
    }
};
// app/Models/Course.php
namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

#[Fillable(['code', 'title'])]
class Course extends Model
{
    public $timestamps = false;

    public function students(): BelongsToMany
    {
        return $this->belongsToMany(Student::class)->withPivot('score');
    }
}
// app/Models/Student.php
namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

#[Fillable(['name'])]
class Student extends Model
{
    public $timestamps = false;

    public function courses(): BelongsToMany
    {
        return $this->belongsToMany(Course::class)->withPivot('score');
    }

    /** @param Builder<Student> $query */
    #[Scope]
    protected function failed(Builder $query): void
    {
        $query->whereHas('courses', fn (Builder $courses) => $courses->where('course_student.score', '<', 60));
    }

    protected function name(): Attribute
    {
        return Attribute::make(set: fn (string $value): string => trim($value));
    }
}
// routes/console.php
use App\Models\Course;
use App\Models\Student;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

Artisan::command('demo', function (): void {
    $rows = [['code' => 'php', 'title' => 'PHP'], ['code' => 'go', 'title' => 'Go']];
    Course::upsert($rows, uniqueBy: ['code'], update: ['title']);
    Course::upsert([['code' => 'php', 'title' => 'PHP 8']], ['code'], ['title']);
    [$ada, $bo] = [Student::create(['name' => ' Ada ']), Student::firstOrCreate(['name' => 'Bo'])];
    $ada->courses()->attach([1 => ['score' => 92], 2 => ['score' => 55]]);
    $bo->courses()->syncWithoutDetaching([1 => ['score' => 70]]);

    DB::enableQueryLog();
    $courses = Course::withCount('students')->withAvg('students as average', 'course_student.score')->orderBy('id')->get();
    foreach ($courses as $course) {
        $this->line("{$course->title}：{$course->students_count} 人，平均 {$course->average}");
    }
    $this->line('不及格：' . Student::query()->failed()->pluck('name')->join(', '));
    $ada->load('courses');
    $this->line($ada->courses->map(fn (Course $c) => "{$c->code}={$c->pivot->score}")->join(', '));
    $this->line('查詢次數 ' . count(DB::getQueryLog()));

    Student::upsert(array_map(fn (int $n) => ['name' => "s{$n}"], range(1, 1000)), ['name']);
    DB::flushQueryLog();
    $total = Student::select('id')->lazyById(400)->count();
    $this->line("逐批處理 {$total} 筆，分 " . count(DB::getQueryLog()) . ' 次取得');

    $plan = Student::whereHas('courses', fn ($q) => $q->where('score', '<', 60))->explain()->pluck('detail')->join(' ');
    $this->line(str_contains($plan, 'course_student_student_id_score_index') ? '使用複合索引' : $plan);
});`,
    out: '$ php artisan demo\nPHP 8：2 人，平均 81\nGo：1 人，平均 55\n不及格：Ada\ngo=55, php=92\n查詢次數 3\n逐批處理 1002 筆，分 3 次取得',
    walk: ['第二次 upsert 依 code 更新標題，不會新增第三門課程。', '計數與平均由資料庫完成，沒有載入任何學生。', '中介表的分數以 pivot->score 取得。', 'lazyById 每批 400 筆，記憶體用量不隨總筆數增加。', '索引由等值條件（student_id）開始，範圍條件（score）放後面。'],
    traps: [['Student::all()->where("score", "<", 60)', '載入全部後才在 PHP 篩選。改用查詢條件。'], ['一邊以 chunk 分頁，一邊更新篩選條件的欄位', '每批位移改變，會漏掉資料。使用 chunkById。']],
    task: ['寫查詢：取得至少有一位學生的 Course，附上 students 數量，依數量由多到少，只取前 5 筆。', c`Course::query()
    ->has('students')
    ->withCount('students')
    ->orderByDesc('students_count')
    ->limit(5)
    ->get();`, ["->has('students')", "->withCount('students')", "->orderByDesc('students_count')", '->limit(5)'], 'withCount 會產生名為 students_count 的欄位。'],
    taskNoRun: true,
    quiz: ['為什麼一邊處理一邊更新資料時，要用 chunkById 而不是 chunk？', ['語法較短', '它以編號接續，不會因資料變動而跳過', '會自動建立索引', '只查詢一次'], 1, 'chunk 使用 OFFSET，篩選結果改變時位置就會錯開。'],
    test: { cases: ['人數與平均應依中介表計算。', '沒有學生的課程人數為 0、平均為 null；剛好 60 分不算不及格。', '重複選課應被資料庫拒絕；upsert 不可產生重複。'], code: c`<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Student;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

final class EnrollmentQueryTest extends TestCase
{
    use RefreshDatabase;

    private function enroll(string $student, string $course, ?int $score): void
    {
        Student::firstOrCreate(['name' => $student])->courses()
            ->attach(Course::firstOrCreate(['code' => $course], ['title' => $course]), ['score' => $score]);
    }

    public function test_aggregates_scores(): void
    {
        $this->enroll('Ada', 'php', 90);
        $this->enroll('Bo', 'php', 70);
        Course::create(['code' => 'empty', 'title' => 'empty']);
        $courses = Course::withCount('students')->withAvg('students as average', 'course_student.score')->orderBy('id')->get();
        $this->assertSame([2, 0], $courses->pluck('students_count')->all());
        $this->assertEquals([80, null], $courses->pluck('average')->all());
    }

    public function test_failed_scope_excludes_sixty_and_missing(): void
    {
        $this->enroll('Ada', 'php', 59);
        $this->enroll('Ada', 'go', 10);
        $this->enroll('Bo', 'php', 60);
        $this->enroll('Cat', 'php', null);
        $this->assertSame(['Ada'], Student::query()->failed()->pluck('name')->all());
    }

    public function test_upsert_updates_existing_row(): void
    {
        foreach (['PHP', 'PHP 8'] as $title) {
            Course::upsert([['code' => 'php', 'title' => $title]], ['code'], ['title']);
        }
        $this->assertSame(['PHP 8'], Course::pluck('title')->all());
    }

    public function test_student_cannot_enroll_twice(): void
    {
        $this->enroll('Ada', 'php', 90);
        $this->expectException(UniqueConstraintViolationException::class);
        $this->enroll('Ada', 'php', 80);
    }
}`, debug: '以 toRawSql() 取得 SQL，再用 explain() 查看是否有全表掃描。數字不正確時先檢查 JOIN 是否讓資料重複，並確認 null 是否應計入平均。', quiz: ['為什麼要包含「剛好 60 分」與「尚無成績」？', ['增加人數', '它們最容易因 < 與 <= 或 null 處理錯誤而出錯', '符合外鍵', '測試排序'], 1, '邊界值與缺值應各自驗證。'] }
  },
  'laravel-container-actions': {
    why: '服務容器依型別自動建立物件。介面沒有唯一實作，因此要在 Service Provider 綁定，日後更換實作只改一處，測試時也能替換。生命週期有三種：bind 每次建立新物件；singleton 整個程序共用；scoped 在同一個請求或佇列工作內共用，結束後清除。\n\n常駐程序（Octane、佇列 worker）會連續處理多個請求，singleton 若保存目前使用者或租戶，資料就會洩漏給下一個人，因此這類狀態要用 scoped。Action 是只做一件事的類別，例如 EnrollStudent，Controller、指令與佇列共用同一份邏輯。不要濫用 app() 四處取得物件，那會隱藏相依關係；請寫在建構子或方法參數。',
    code: c`// app/Contracts/PaymentGateway.php
namespace App\Contracts;

interface PaymentGateway
{
    public function charge(int $cents): string;
}
// app/Services/FakeGateway.php
namespace App\Services;

use App\Contracts\PaymentGateway;

final class FakeGateway implements PaymentGateway
{
    public function __construct(private readonly string $merchant)
    {
    }

    public function charge(int $cents): string
    {
        return "{$this->merchant}-{$cents}";
    }
}
// app/Services/CurrentTenant.php
namespace App\Services;

final class CurrentTenant
{
    public ?int $id = null;
}
// app/Actions/BuyCourse.php
namespace App\Actions;

use App\Contracts\PaymentGateway;
use App\Services\CurrentTenant;
use InvalidArgumentException;

final readonly class BuyCourse
{
    public function __construct(private PaymentGateway $gateway, private CurrentTenant $tenant)
    {
    }

    /** @return array{tenant: ?int, receipt: string} */
    public function handle(int $cents): array
    {
        if ($cents <= 0) {
            throw new InvalidArgumentException('金額必須大於 0');
        }

        return ['tenant' => $this->tenant->id, 'receipt' => $this->gateway->charge($cents)];
    }
}
// app/Providers/AppServiceProvider.php
namespace App\Providers;

use App\Contracts\PaymentGateway;
use App\Services\CurrentTenant;
use App\Services\FakeGateway;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        $this->app->singleton(PaymentGateway::class, fn () => new FakeGateway(config('app.name')));
        $this->app->scoped(CurrentTenant::class);
    }
}
// routes/api.php
use App\Actions\BuyCourse;
use App\Services\CurrentTenant;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::post('/purchases', function (Request $request, CurrentTenant $tenant, BuyCourse $buy) {
    $tenant->id = 7; // 實際由登入身分決定，不可採用請求傳入的值

    return response()->json($buy->handle($request->integer('cents')), 201);
});
// routes/console.php
use App\Actions\BuyCourse;
use App\Contracts\PaymentGateway;
use App\Services\CurrentTenant;
use Illuminate\Support\Facades\Artisan;

Artisan::command('buy {cents}', function (BuyCourse $buy): void {
    $this->line(json_encode($buy->handle((int) $this->argument('cents'))));
});
Artisan::command('lifetimes', function (): void {
    $same = fn (string $class): string => app($class) === app($class) ? '共用' : '各自建立';
    $this->line('singleton ' . $same(PaymentGateway::class) . '，未綁定 ' . $same(BuyCourse::class));
    app(CurrentTenant::class)->id = 7;
    app()->forgetScopedInstances(); // 框架在每個請求與工作結束時自動執行
    $this->line('下一個請求的租戶：' . json_encode(app(CurrentTenant::class)->id));
});`,
    out: 'POST /api/purchases {"cents":900} → 201 {"tenant":7,"receipt":"Laravel-900"}\n$ php artisan buy 500\n{"tenant":null,"receipt":"Laravel-500"}\n$ php artisan lifetimes\nsingleton 共用，未綁定 各自建立\n下一個請求的租戶：null',
    walk: ['BuyCourse 沒有綁定，容器仍能依建構子建立，並注入介面的實作。', '網頁與指令使用同一個 Action。', 'Controller 設定的 CurrentTenant 與 Action 取得的是同一個物件，因為 scoped 在請求內共用。', '請求結束後 scoped 物件被清除，租戶資料不會帶到下一個請求。', '測試中以 $this->mock(PaymentGateway::class) 或 $this->app->instance 替換真正的付款服務。'],
    traps: [['以 singleton 保存目前登入者', 'Octane 或 worker 會把資料帶給下一個請求。使用 scoped。'], ['出現 "Target [介面] is not instantiable"', '沒有綁定實作。在 provider 的 register 中加入 bind。']],
    task: ['在 register 方法中：把介面 Clock 以 singleton 綁定到 SystemClock；CurrentUser 使用 scoped。', c`public function register(): void
{
    $this->app->singleton(Clock::class, SystemClock::class);
    $this->app->scoped(CurrentUser::class);
}`, ['$this->app->singleton(Clock::class, SystemClock::class)', '$this->app->scoped(CurrentUser::class)'], '沒有狀態的服務可共用，與請求有關的使用 scoped。'],
    taskNoRun: true,
    quiz: ['哪一種生命週期適合保存「目前請求的租戶」？', ['singleton', 'scoped', '靜態屬性', '全域變數'], 1, 'scoped 會在請求或工作結束後清除。']
  },
  'laravel-auth': {
    why: 'Laravel 以 guard 決定如何辨識使用者：瀏覽器使用 Session，行動裝置與外部系統使用 Sanctum 發放的個人 token。token 只在建立時顯示一次，資料庫僅保存雜湊值；可限制能力（abilities）與到期時間，遺失時可單獨撤銷。同網域的前端 SPA 應使用 Sanctum 的 Cookie 模式，不要把 token 放進 localStorage。\n\n授權分兩層：token 能力限制「這個憑證能做什麼」，Policy 限制「這個人能操作哪些資料」，兩者都要通過。查詢範圍要由登入身分決定，絕不採用請求傳入的 user_id。登入失敗的訊息應一致，並限制次數。變更密碼後要撤銷其他 Session 與 token。完整的註冊、忘記密碼流程可使用官方 starter kit 或 Fortify。',
    code: c`// database/migrations/2026_01_01_000000_create_notes_table.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('notes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('body');
        });
    }
};
// app/Models/Note.php
namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['body'])]
class Note extends Model
{
    public $timestamps = false;
}
// app/Policies/NotePolicy.php
namespace App\Policies;

use App\Models\Note;
use App\Models\User;
use Illuminate\Auth\Access\Response;

final class NotePolicy
{
    public function delete(User $user, Note $note): Response
    {
        return $note->user_id === $user->id ? Response::allow() : Response::denyAsNotFound();
    }
}
// app/Http/Controllers/TokenController.php
namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

final class TokenController extends Controller
{
    public function store(Request $request): JsonResponse
    {
        $credentials = $request->validate(['email' => ['required', 'email'], 'password' => ['required', 'string', 'max:72']]);
        if (!Auth::guard('web')->validate($credentials)) {
            throw ValidationException::withMessages(['email' => '帳號或密碼錯誤']);
        }
        $user = User::firstWhere('email', $credentials['email']);
        $token = $user->createToken('mobile', ['notes:read'], now()->addDays(30));

        return response()->json(['length_ok' => strlen($token->plainTextToken) > 40], 201);
    }

    public function destroy(Request $request): Response
    {
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }
}
// routes/api.php
use App\Http\Controllers\TokenController;
use App\Models\Note;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\CheckAbilities;

Route::post('/tokens', [TokenController::class, 'store'])->middleware('throttle:5,1');
Route::middleware('auth:sanctum')->group(function (): void {
    Route::delete('/tokens/current', [TokenController::class, 'destroy']);
    Route::get('/notes', fn (Request $request) => Note::where('user_id', $request->user()->id)->pluck('body'))
        ->middleware(CheckAbilities::class . ':notes:read');
    Route::delete('/notes/{note}', function (Note $note) {
        Gate::authorize('delete', $note);
        $note->delete();

        return response()->noContent();
    })->middleware(CheckAbilities::class . ':notes:write');
});
// database/seeders/DatabaseSeeder.php
namespace Database\Seeders;

use App\Models\Note;
use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        foreach (['ada' => ['notes:read'], 'bo' => ['notes:read', 'notes:write']] as $name => $abilities) {
            $user = User::create(['name' => $name, 'email' => "{$name}@example.com", 'password' => 'correct horse']);
            Note::unguarded(fn () => Note::create(['user_id' => $user->id, 'body' => "{$name} 的筆記"]));
            // 固定 token 只供本課示範，正式環境一律使用 createToken 產生
            $user->tokens()->create(['name' => 'demo', 'token' => hash('sha256', "{$name}-demo"), 'abilities' => $abilities]);
        }
    }
}`,
    out: '$ php artisan db:seed --quiet\nPOST /api/tokens {"email":"ada@example.com","password":"correct horse"} → 201 {"length_ok":true}\nPOST /api/tokens {"email":"nobody@example.com","password":"x"} → 422 {"message":"帳號或密碼錯誤","errors":{"email":["帳號或密碼錯誤"]}}\nGET /api/notes?user_id=2 [Authorization: Bearer ada-demo] → 200 ["ada 的筆記"]\nDELETE /api/notes/1 [Authorization: Bearer ada-demo] → 403 {\n    "message": "Invalid ability provided."\n}\nDELETE /api/notes/1 [Authorization: Bearer bo-demo] → 404 {\n    "message": "Not Found"\n}\nDELETE /api/notes/2 [Authorization: Bearer bo-demo] → 204\nDELETE /api/tokens/current [Authorization: Bearer ada-demo] → 204\nGET /api/notes [Authorization: Bearer ada-demo] → 401 {"message":"Unauthenticated."}',
    walk: ['先執行 php artisan install:api，並依提示在 User 加上 HasApiTokens。執行結果中，中括號內是請求標頭。', '實際應把 plainTextToken 回傳給使用者一次；為避免範例輸出出現 token，這裡只回傳檢查結果。', '網址中的 user_id=2 沒有作用，查詢範圍只依登入者決定。', 'ada 的 token 沒有 notes:write，因此是 403；bo 有能力但不是擁有者，得到 404。', '撤銷後同一個 token 立即變成 401。JSON 中的中文實際會以 \\uXXXX 表示，此處已還原方便閱讀。'],
    traps: [['以 $request->input("user_id") 決定資料範圍', '任何人都能讀取他人資料。使用 $request->user()。'], ['發放沒有期限且擁有全部能力的 token', '外洩後影響極大。限制能力與期限，並提供撤銷功能。']],
    task: ['寫路由：DELETE /tokens/current，需通過 auth:sanctum，刪除目前使用的 token 並回傳 204。', c`Route::delete('/tokens/current', function (Request $request) {
    $request->user()->currentAccessToken()->delete();

    return response()->noContent();
})->middleware('auth:sanctum');`, ["Route::delete('/tokens/current'", 'currentAccessToken()->delete()', 'response()->noContent()', "->middleware('auth:sanctum')"], '只撤銷目前裝置，其他裝置不受影響。'],
    taskNoRun: true,
    quiz: ['token 具備 notes:write 能力，但筆記屬於別人，應該如何處理？', ['允許，因為 token 有能力', '拒絕，還必須通過 Policy 的擁有者檢查', '自動轉移擁有者', '回傳 500'], 1, '能力限制憑證，Policy 限制資料，兩者都要通過。']
  },
  'laravel-async': {
    why: '使用者完成課程後，要產生證書、寄信、更新統計。若全部在請求中完成，任何一項變慢都會拖累使用者。做法是發出事件，由各監聽器在佇列中各自處理，主流程不必知道有哪些後續工作。\n\n事件必須在交易提交後才送出，否則 worker 可能讀不到資料，或交易還原後仍寄出信件；實作 ShouldDispatchAfterCommit 即可。工作可能重複執行，因此要以唯一索引或 firstOrCreate 確保冪等。設定 tries、逐次延長的 backoff 與 timeout，並在 failed 中通知人員。排程器只需要一筆每分鐘執行的 cron，工作定義寫在 routes/console.php；多台主機要加上 onOneServer。部署後執行 queue:restart，worker 才會載入新程式。',
    code: c`// database/migrations/2026_01_01_000000_create_certificates_table.php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('certificates', function (Blueprint $table): void {
            $table->id();
            $table->unsignedBigInteger('student_id');
            $table->string('course');
            $table->unsignedInteger('attempts');
            $table->unique(['student_id', 'course']);
        });
    }
};
// app/Events/CourseCompleted.php
namespace App\Events;

use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;

final readonly class CourseCompleted implements ShouldDispatchAfterCommit
{
    use Dispatchable;

    public function __construct(public int $studentId, public string $course)
    {
    }
}
// app/Listeners/IssueCertificate.php
namespace App\Listeners;

use App\Events\CourseCompleted;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

final class IssueCertificate implements ShouldQueue
{
    use InteractsWithQueue;

    public int $tries = 3;
    public int $timeout = 30;

    public function backoff(): array
    {
        return app()->isProduction() ? [10, 60] : [0, 0];
    }

    public function handle(CourseCompleted $event): void
    {
        if ($event->course === 'broken' || ($event->course === 'flaky' && $this->attempts() === 1)) {
            throw new RuntimeException('PDF service unavailable');
        }
        DB::table('certificates')->insertOrIgnore([
            'student_id' => $event->studentId, 'course' => $event->course, 'attempts' => $this->attempts(),
        ]);
    }

    public function failed(CourseCompleted $event, Throwable $error): void
    {
        Log::critical('certificate failed', ['student' => $event->studentId, 'reason' => $error->getMessage()]);
    }
}
// routes/console.php
use App\Events\CourseCompleted;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

Artisan::command('demo:complete', function (): void {
    DB::transaction(function (): void {
        CourseCompleted::dispatch(1, 'php');
        $this->line('交易中的工作數 ' . DB::table('jobs')->count());
    });
    foreach (['php', 'flaky', 'broken'] as $course) {
        CourseCompleted::dispatch(1, $course);
    }
    try {
        DB::transaction(function (): void {
            CourseCompleted::dispatch(2, 'php');
            throw new RuntimeException('payment failed');
        });
    } catch (RuntimeException) {
        $this->line('交易還原，沒有送出事件');
    }
    $this->line('等待中的工作數 ' . DB::table('jobs')->count());
});
Artisan::command('demo:result', function (): void {
    $this->line(DB::table('certificates')->get(['student_id', 'course', 'attempts'])->toJson());
    $this->line('失敗 ' . DB::table('failed_jobs')->count() . '，等待 ' . DB::table('jobs')->count());
});
Schedule::command('queue:prune-failed --hours=168')->dailyAt('03:15')->timezone('Asia/Taipei')->withoutOverlapping()->onOneServer();`,
    out: '$ php artisan demo:complete\n交易中的工作數 0\n交易還原，沒有送出事件\n等待中的工作數 4\n$ php artisan queue:work --stop-when-empty --quiet\n$ php artisan demo:result\n[{"student_id":1,"course":"php","attempts":1},{"student_id":1,"course":"flaky","attempts":2}]\n失敗 1，等待 0\n$ php artisan schedule:list | grep -o "queue:prune-failed.*168"\nqueue:prune-failed --hours=168',
    walk: ['app/Listeners 中的監聽器會依 handle 的參數型別自動註冊。', '交易提交前沒有任何工作進入佇列；還原時事件直接捨棄。', '重複的 php 事件只產生一張證書；flaky 第二次成功。', 'broken 重試 3 次後移到 failed_jobs，修正後可用 php artisan queue:retry all 重新執行。', '正式環境以 Supervisor 等工具保持 queue:work 執行，並設定 cron 每分鐘執行 php artisan schedule:run。'],
    traps: [['在交易中直接派送工作', 'worker 可能在提交前就執行。使用 afterCommit 或 ShouldDispatchAfterCommit。'], ['把整個 Model 集合或密碼放進工作', '內容過大也會外洩。只傳編號，執行時再查詢。']],
    task: ['寫排程：指令 reports:daily 每天 06:10（Asia/Taipei）執行，不可重疊，且多台主機只執行一次。', c`Schedule::command('reports:daily')
    ->dailyAt('06:10')
    ->timezone('Asia/Taipei')
    ->withoutOverlapping()
    ->onOneServer();`, ["Schedule::command('reports:daily')", "->dailyAt('06:10')", "->timezone('Asia/Taipei')", '->withoutOverlapping()', '->onOneServer()'], '依序設定時間、時區、避免重疊與單一主機。'],
    taskNoRun: true,
    quiz: ['部署新版本後，為什麼要執行 queue:restart？', ['清空佇列', 'worker 是常駐程序，仍使用舊程式', '建立資料表', '重設排程'], 1, 'worker 會完成目前工作後結束，再由管理程式重新啟動。']
  },
  'laravel-testing-deploy': {
    why: '部署的目標是可重複、可驗證、可退回。CI 在每次提交時執行格式檢查、靜態分析與測試，通過後產生唯一的一份成品，各環境使用同一份，只有設定不同。成品以 composer install --no-dev --optimize-autoloader 建立，前端資產也事先編譯，不在正式主機上建置。\n\n上線順序是：備份、執行向下相容的 migration、快取設定與路由、切換版本、重啟 worker，最後檢查健康狀態。/up 只確認程式能啟動；另外應檢查資料庫、佇列等相依服務。新舊版本會短暫同時運作，因此刪除欄位要留到下一次部署。退回程式很快，但退回資料庫很困難，所以 migration 必須讓舊版程式也能運作。測試中以 Queue::fake、Http::fake 隔離外部服務，並禁止未預期的連線。',
    kind: 'laravel',
    code: c`// app/Console/Commands/CheckReady.php
namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Throwable;

final class CheckReady extends Command
{
    protected $signature = 'app:ready';

    public function handle(): int
    {
        $checks = [
            'debug 已關閉' => fn (): bool => config('app.debug') === false,
            '資料庫連線' => fn (): bool => DB::scalar('select 1') === 1,
            'migration 已完成' => fn (): bool => Artisan::call('migrate:status', ['--pending' => 1]) === 0,
            '快取讀寫' => fn (): bool => Cache::put('ready', 'ok', 10) && Cache::get('ready') === 'ok',
        ];
        $failed = 0;
        foreach ($checks as $name => $check) {
            try {
                $passed = $check();
            } catch (Throwable $error) {
                report($error);
                $passed = false;
            }
            $failed += $passed ? 0 : 1;
            $this->line(($passed ? '通過 ' : '失敗 ') . $name);
        }

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }
}
// app/Services/ExchangeRate.php
namespace App\Services;

use Illuminate\Support\Facades\Http;

final class ExchangeRate
{
    public function usd(): float
    {
        return (float) Http::baseUrl('https://rates.example.com')->timeout(3)->retry(2, 0)->get('/usd')->throw()->json('rate');
    }
}
// tests/Feature/ReleaseTest.php
namespace Tests\Feature;

use App\Services\ExchangeRate;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

final class ReleaseTest extends TestCase
{
    use RefreshDatabase;

    public function test_health_endpoint(): void
    {
        $this->get('/up')->assertOk();
    }

    public function test_ready_command_rejects_debug_mode(): void
    {
        config(['app.debug' => true]);
        $this->artisan('app:ready')->expectsOutput('失敗 debug 已關閉')->assertExitCode(1);
    }

    public function test_exchange_rate_retries_once(): void
    {
        Http::preventStrayRequests();
        Http::fake(['rates.example.com/*' => Http::sequence()->pushStatus(503)->push(['rate' => 32.5])]);
        $this->assertSame(32.5, app(ExchangeRate::class)->usd());
        Http::assertSentCount(2);
    }
}
# deploy.sh
set -euo pipefail
echo '1. 更新資料庫'; php artisan migrate --force --quiet
echo '2. 建立快取'; php artisan optimize --quiet
echo '3. 檢查狀態'; php artisan app:ready
echo '4. 重啟 worker'; php artisan queue:restart --quiet
echo '完成，可切換流量'
# .github/workflows/ci.yml
on: [push, pull_request]
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: shivammathur/setup-php@v2
        with: { php-version: '8.4', coverage: none }
      - run: composer install --no-interaction --prefer-dist
      - run: cp .env.example .env && php artisan key:generate
      - run: vendor/bin/pint --test
      - run: php artisan test`,
    out: '$ vendor/bin/phpunit --colors=never --testdox tests/Feature/ReleaseTest.php | grep -E "✔|✘|^OK"\n ✔ Health endpoint\n ✔ Ready command rejects debug mode\n ✔ Exchange rate retries once\nOK (3 tests, 5 assertions)\n$ bash deploy.sh\n1. 更新資料庫\n2. 建立快取\n3. 檢查狀態\n通過 debug 已關閉\n通過 資料庫連線\n通過 migration 已完成\n通過 快取讀寫\n4. 重啟 worker\n完成，可切換流量\n$ APP_CONFIG_CACHE=/tmp/none.php APP_DEBUG=true php artisan app:ready; echo "離開碼 $?"\n失敗 debug 已關閉\n通過 資料庫連線\n通過 migration 已完成\n通過 快取讀寫\n離開碼 1',
    walk: ['Http::fake 依序回傳 503 與成功結果，確認重試有效，而且沒有真的連線。', 'set -e 讓任何一步失敗就停止，不會切換到有問題的版本。', 'app:ready 檢查相依服務，網站的 /up 則供負載平衡器快速確認。', 'debug 開啟時檢查失敗，離開碼 1 會中斷部署；最後一個指令略過設定快取以示範此情況。', 'CI 設定檔需放在 GitHub 上才會執行；正式使用時建議把 action 固定到完整的 commit SHA。'],
    traps: [['在正式主機執行 composer update', '安裝到未測試的版本。提交 composer.lock，並使用 composer install --no-dev。'], ['同一次部署就刪除舊欄位', '仍在執行的舊版本與退回都會失敗。先停止使用，下一次再刪除。']],
    task: ['寫測試方法 test_health_endpoint：GET /up 應回傳 200。', c`public function test_health_endpoint(): void
{
    $this->get('/up')->assertOk();
}`, ['public function test_health_endpoint(): void', "$this->get('/up')->assertOk()"], 'assertOk 檢查狀態碼為 200。'],
    taskNoRun: true,
    quiz: ['為什麼 migration 必須讓舊版程式也能運作？', ['節省空間', '部署期間新舊版本會同時執行，也可能需要退回', 'Laravel 規定', '加快測試'], 1, '破壞性的變更應拆成多次部署。']
  }
};
