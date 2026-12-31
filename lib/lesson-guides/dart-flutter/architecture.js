import { code as c } from '../code.js';

export default {
  'clean-architecture': {
    why: '分層的目的，是讓規則不受畫面、資料庫與伺服器變化影響。Domain 放模型、規則與 repository 介面；Data 實作介面，處理 API 與資料庫格式；Presentation 顯示狀態並把操作交給 use case。\n\n依賴方向一律朝內：畫面與資料層認得 domain，domain 不匯入 Flutter、http 或 SQLite。因此規則可以用一般 Dart 測試，不需要啟動畫面。\n\n轉換放在邊界：伺服器的 DTO 在 data 轉成 domain 模型，不要讓 JSON 欄位名稱出現在畫面。\n\n分層要符合規模。只有轉呼叫 repository 的 use case 沒有價值，可以讓畫面狀態直接使用 repository；當動作包含多個步驟或規則時，再建立 use case。小型 App 從資料與畫面兩層開始即可，等出現重複或難以測試時再拆分。',
    code: c`// 檔案：domain/enrollment.dart
// 只有規則與介面，不匯入 Flutter、http 或 SQLite
class Course {
  const Course({required this.id, required this.title, required this.capacity, required this.enrolled});
  final int id;
  final String title;
  final int capacity;
  final int enrolled;
  bool get isFull => enrolled >= capacity;
}

abstract interface class CourseRepository {
  Future<Course?> find(int id);
  Future<int> enrolledCount(String student);
  Future<void> enroll(int courseId, String student);
}

enum EnrollProblem { notFound, full, tooMany }

class EnrollInCourse {
  const EnrollInCourse(this._courses);
  final CourseRepository _courses;
  static const maxCourses = 2;

  // null 表示成功
  Future<EnrollProblem?> call(int courseId, String student) async {
    final course = await _courses.find(courseId);
    if (course == null) return .notFound;
    if (course.isFull) return .full;
    if (await _courses.enrolledCount(student) >= maxCourses) return .tooMany;
    await _courses.enroll(courseId, student);
    return null;
  }
}
// 檔案：data/api_course_repository.dart
import '../domain/enrollment.dart';

typedef Json = Map<String, Object?>;

class FakeApi {
  final Map<int, Json> courses = {
    1: {'course_id': 1, 'name': 'Dart', 'max_seats': 1, 'members': <String>[]},
    2: {'course_id': 2, 'name': 'Flutter', 'max_seats': 30, 'members': <String>[]},
  };
}

class ApiCourseRepository implements CourseRepository {
  ApiCourseRepository(this._api);
  final FakeApi _api;

  @override
  Future<Course?> find(int id) async => switch (_api.courses[id]) {
    final json? => _toCourse(json),
    null => null,
  };

  // 伺服器欄位名稱只出現在這裡
  Course _toCourse(Json json) => Course(
    id: json['course_id']! as int,
    title: json['name']! as String,
    capacity: json['max_seats']! as int,
    enrolled: (json['members']! as List).length,
  );

  @override
  Future<int> enrolledCount(String student) async => _api.courses.values.where((json) => (json['members']! as List).contains(student)).length;

  @override
  Future<void> enroll(int courseId, String student) async => (_api.courses[courseId]!['members']! as List).add(student);
}
// 檔案：presentation/messages.dart
import '../domain/enrollment.dart';

String message(EnrollProblem? problem) => switch (problem) {
  null => '選課成功',
  .notFound => '找不到課程',
  .full => '名額已滿',
  .tooMany => '最多選 §{EnrollInCourse.maxCourses} 門',
};
// 檔案：main.dart
import 'data/api_course_repository.dart';
import 'domain/enrollment.dart';
import 'presentation/messages.dart';

Future<void> main() async {
  final enroll = EnrollInCourse(ApiCourseRepository(FakeApi()));
  print(message(await enroll(1, 'amy')));
  print(message(await enroll(1, 'ben')));
  print(message(await enroll(9, 'ben')));
}`,
    out: '選課成功\n名額已滿\n找不到課程',
    walk: ['伺服器把 max_seats 改名時，只需要修改 data 層。', 'Domain 回傳問題種類，文字由 presentation 決定，方便翻譯。', '名額仍要由伺服器在交易中檢查，App 的規則只能提早提醒。', '測試 EnrollInCourse 時，以記憶體中的假 repository 取代。'],
    traps: [['每個 repository 方法都建立一個只轉呼叫的 use case', '有規則或多個步驟時才建立。'], ['Domain 模型加入 fromJson 與資料庫標註', '把格式轉換放在 data 層。']],
    task: ['定義 abstract interface class NoteRepository，方法為 Future<List<String>> all() 與 Future<void> add(String content)。', c`abstract interface class NoteRepository {
  Future<List<String>> all();
  Future<void> add(String content);
}`, ['abstract interface class NoteRepository', 'Future<List<String>> all();', 'Future<void> add(String content);'], '介面放在 domain，實作放在 data。'],
    quiz: ['Domain 層可以依賴哪一項？', ['Dart 本身與自己的模型', 'Flutter widget', 'http 套件', 'SQLite'], 0, '不依賴外部工具，規則才能獨立測試與保留。']
  },
  'feature-first': {
    why: '依類型分資料夾（models、pages、services）在小專案容易理解，功能變多後，修改一個功能卻要在各資料夾之間跳動。Feature-first 改以功能分類，例如 features/courses 內含自己的 domain、data 與 presentation，修改與刪除都集中一處。\n\n關鍵是邊界：每個功能只有一個對外檔案，例如 courses.dart，其他功能只能匯入它，不可匯入內部檔案。共用程式放在 core，core 不可反過來依賴功能。\n\n兩個功能互相依賴時，通常代表共同概念放錯位置，可把共同部分移到較底層，或由上層的 app 負責組合。\n\n規則要自動檢查，否則很快就會被破壞。團隊較大時，可以把功能拆成 workspace 中的獨立 package，由 pubspec 限制依賴，但也會增加設定與建置成本，應在邊界穩定後才進行。',
    code: c`import 'package:path/path.dart' as p;

// 檢查功能之間的匯入規則；正式專案由 CI 讀取 lib 資料夾
typedef Violation = ({String file, String import, String reason});

class BoundaryChecker {
  BoundaryChecker(this.sources);
  final Map<String, String> sources;
  static final _import = RegExp(r"^\s*(?:import|export)\s+'([^']+)'", multiLine: true);

  List<Violation> check() => [
    for (final MapEntry(key: file, value: source) in sources.entries)
      for (final match in _import.allMatches(source))
        if (_problem(file, match[1]!) case final reason?) (file: file, import: match[1]!, reason: reason),
  ];

  String? _problem(String file, String import) {
    if (p.posix.split(file).contains('domain') && RegExp('^package:(flutter|material_ui|http)/').hasMatch(import)) return 'domain 不可依賴框架';
    final target = _resolve(file, import);
    if (target == null) return null; // 外部套件
    final (from, to) = (_feature(file), _feature(target));
    if (file.startsWith('core/') && to != null) return 'core 不可依賴功能';
    if (from != null && to != null && from != to && target != 'features/$to/$to.dart') return '只能匯入 $to 的公開檔案';
    return null;
  }

  String? _resolve(String file, String import) {
    if (import.startsWith('package:academy/')) return import.substring('package:academy/'.length);
    if (import.contains(':')) return null;
    return p.posix.normalize(p.posix.join(p.posix.dirname(file), import));
  }

  static String? _feature(String path) => switch (p.posix.split(path)) {
    ['features', final name, ...] => name,
    _ => null,
  };

  // 找出互相依賴的功能
  List<String> cycles() {
    final graph = <String, Set<String>>{};
    for (final MapEntry(key: file, value: source) in sources.entries) {
      final from = _feature(file);
      if (from == null) continue;
      for (final match in _import.allMatches(source)) {
        final to = _feature(_resolve(file, match[1]!) ?? '');
        if (to != null && to != from) (graph[from] ??= {}).add(to);
      }
    }
    return [
      for (final MapEntry(key: from, value: targets) in graph.entries)
        for (final to in targets)
          if (from.compareTo(to) < 0 && (graph[to]?.contains(from) ?? false)) '$from ↔ $to',
    ];
  }
}

void main() {
  final checker = BoundaryChecker({
    'features/courses/courses.dart': "export 'domain/course.dart';",
    'features/courses/domain/course.dart': "import 'package:http/http.dart';",
    'features/courses/presentation/page.dart': "import 'package:academy/features/quiz/quiz.dart';",
    'features/quiz/quiz.dart': "export 'domain/quiz.dart';",
    'features/quiz/domain/quiz.dart': "import '../../courses/courses.dart';",
    'features/quiz/data/repository.dart': "import '../../courses/data/course_dto.dart';",
    'core/network.dart': "import '../features/courses/courses.dart';",
  });
  for (final (:file, :import, :reason) in checker.check()) {
    print('$file\n  $reason（$import）');
  }
  print('循環：§{checker.cycles().join('、')}');
}`,
    out: 'features/courses/domain/course.dart\n  domain 不可依賴框架（package:http/http.dart）\nfeatures/quiz/data/repository.dart\n  只能匯入 courses 的公開檔案（../../courses/data/course_dto.dart）\ncore/network.dart\n  core 不可依賴功能（../features/courses/courses.dart）\n循環：courses ↔ quiz',
    walk: ['courses.dart 只匯出其他功能需要的型別。', 'quiz 匯入 courses 的 DTO，將來 courses 改變內部格式時就會跟著損壞。', '兩個功能互相依賴時，由 app 層組合，或把共同模型移到較底層。', '正式專案以 Directory(\'lib\').list(recursive: true) 讀取檔案，並在 CI 執行。'],
    traps: [['把所有不知道放哪裡的程式都放入 core', 'Core 只放真正共用且穩定的基礎，例如網路與主題。'], ['一開始就拆成二十個 package', '先以資料夾與自動檢查維持邊界。']],
    task: ["寫 String? featureOf(String path)：以 path.split('/') 比對 ['features', final name, ...] 時回傳 name，其餘回傳 null。", c`String? featureOf(String path) => switch (path.split('/')) {
  ['features', final name, ...] => name,
  _ => null,
};`, ["switch (path.split('/'))", "['features', final name, ...] => name", '_ => null'], '清單樣式中的 ... 代表其餘內容。'],
    quiz: ['其他功能需要 Course 型別時，應匯入什麼？', ['courses 功能的公開檔案', 'courses/data 內的檔案', '複製一份 Course', '伺服器的 JSON'], 0, '內部檔案可以隨時調整，公開檔案才是約定。']
  },
  'dependency-injection': {
    why: '依賴注入就是由外部傳入需要的物件，而不是在類別內自行建立。這樣能在測試傳入假的時間與 repository，也能從建構子看出它依賴什麼。\n\n所有物件在一個地方組合，稱為 composition root，通常在 main 或 bootstrap。這裡決定正式與測試使用哪些實作，其他程式只認得介面。\n\nFlutter 專案可以只用建構子傳遞，也可使用 Riverpod：provider 負責建立與釋放，ProviderScope 的 overrides 負責替換。GetIt 等 service locator 可以在任何地方取得物件，但依賴會被隱藏，錯誤也到執行時才出現。\n\n注意生命週期：資料庫連線與 HTTP client 整個 App 共用並在最後關閉，頁面狀態隨頁面建立與釋放。釋放順序應與建立相反。不是所有類別都需要介面，只有外部系統或需要替換時才建立。',
    code: c`abstract interface class NoteRepository {
  Future<List<String>> all();
  Future<void> add(String note);
}

class SqliteNoteRepository implements NoteRepository {
  SqliteNoteRepository(this._database);
  final Database _database;
  @override
  Future<List<String>> all() async => _database.rows;
  @override
  Future<void> add(String note) async => _database.rows.add(note);
}

class Database {
  Database.open(this.path) {
    print('開啟 $path');
  }
  final String path;
  final List<String> rows = [];
  Future<void> close() async => print('關閉 $path');
}

class DailyNotes {
  DailyNotes({required this._notes, required this._now}); // 需要什麼，一看就知道
  final NoteRepository _notes;
  final DateTime Function() _now;

  Future<String> add(String text) async {
    final now = _now();
    final entry = '§{now.month}/§{now.day} $text';
    await _notes.add(entry);
    return entry;
  }
}

// Composition root：唯一知道具體實作的地方
class AppServices {
  AppServices._(this.dailyNotes, this._disposers);
  final DailyNotes dailyNotes;
  final List<Future<void> Function()> _disposers;

  factory AppServices.production({required String databasePath}) {
    final disposers = <Future<void> Function()>[];
    final database = Database.open(databasePath);
    disposers.add(database.close);
    return AppServices._(DailyNotes(notes: SqliteNoteRepository(database), now: DateTime.now), disposers);
  }

  Future<void> dispose() async {
    for (final dispose in _disposers.reversed) {
      await dispose(); // 與建立順序相反
    }
  }
}

class FakeNoteRepository implements NoteRepository {
  final saved = <String>[];
  @override
  Future<List<String>> all() async => saved;
  @override
  Future<void> add(String note) async => saved.add(note);
}

Future<void> main() async {
  final app = AppServices.production(databasePath: 'app.sqlite');
  await app.dailyNotes.add('學習注入');
  await app.dispose();

  // 測試：不開啟資料庫，時間固定
  final fake = FakeNoteRepository();
  final service = DailyNotes(notes: fake, now: () => DateTime(2026, 9, 5));
  print(await service.add('複習'));
  print(fake.saved);
}`,
    out: '開啟 app.sqlite\n關閉 app.sqlite\n9/5 複習\n[9/5 複習]',
    walk: ['{required this._notes} 是 private 具名參數，呼叫時使用 notes:。', '注入時間函式後，測試結果不會隨日期改變。', '使用 Riverpod 時，這些建立與釋放的工作改由 provider 與 ref.onDispose 處理。', 'DailyNotes 不知道資料來自 SQLite。'],
    traps: [['在類別內直接呼叫 GetIt.I<NoteRepository>()，測試時才發現忘記註冊', '以建構子列出依賴。'], ['為每個小型純函式建立介面與實作', '沒有外部依賴就直接使用。']],
    task: ['寫 class Greeter：建構子 Greeter({required this._now})，final DateTime Function() _now；String greet() 在 _now().hour < 12 時回傳「早安」，否則回傳「你好」。', c`class Greeter {
  Greeter({required this._now});

  final DateTime Function() _now;

  String greet() => _now().hour < 12 ? '早安' : '你好';
}`, ['Greeter({required this._now})', 'final DateTime Function() _now', "_now().hour < 12 ? '早安' : '你好'"], '測試可傳入 now: () => DateTime(2026, 1, 1, 8)。'],
    quiz: ['Composition root 的工作是什麼？', ['集中建立並組合具體實作', '儲存所有畫面狀態', '處理每個 HTTP 錯誤', '取代測試'], 0, '其他程式因此只需要認識介面。']
  },
  'error-modeling': {
    why: '錯誤分成兩類。預期中的失敗，例如斷線、名額已滿與輸入錯誤，是流程的一部分，應以型別表示，讓呼叫者必須處理；程式錯誤，例如 null 或索引超出範圍，則應讓它浮現並回報，不要隱藏。\n\n以 sealed class 定義 Failure，並以 Result 回傳成功或失敗，switch 就會檢查是否處理所有情況。各層只轉換自己了解的錯誤：data 把 SocketException 轉成 Offline，presentation 再轉成文字與操作。\n\n錯誤畫面要說明發生什麼、資料是否安全，以及可以做什麼。\n\n未處理的錯誤以全域處理器接收：FlutterError.onError 接收建置與版面錯誤，PlatformDispatcher.instance.onError 接收非同步錯誤，再送到錯誤回報服務，並移除個資。ErrorWidget.builder 可在正式版以友善訊息取代灰色區塊。',
    code: c`import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';

sealed class Failure {}

class Offline extends Failure {}

class CourseFull extends Failure {
  CourseFull(this.waitlist);
  final int waitlist;
}

class Unexpected extends Failure {
  Unexpected(this.reference);
  final String reference; // 提供客服查詢，不顯示技術細節
}

sealed class Result<T> {
  const Result();
}

class Ok<T> extends Result<T> {
  const Ok(this.value);
  final T value;
}

class Err<T> extends Result<T> {
  const Err(this.failure);
  final Failure failure;
}

// 只在資料層轉換底層例外
Future<Result<T>> guard<T>(Future<T> Function() action, {required String Function(Object, StackTrace) report}) async {
  try {
    return Ok(await action());
  } on SocketException {
    return Err(Offline());
  } on TimeoutException {
    return Err(Offline());
  } on Exception catch (error, stack) {
    return Err(Unexpected(report(error, stack))); // Error（程式錯誤）不在這裡攔截
  }
}

({String text, String? action}) describe(Failure failure) => switch (failure) {
  Offline() => (text: '沒有網路，資料尚未送出', action: '重試'),
  CourseFull(:final waitlist) => (text: '名額已滿，目前候補 $waitlist 人', action: '加入候補'),
  Unexpected(:final reference) => (text: '發生問題，請提供代碼 $reference', action: null),
};

class CourseRepository {
  int _calls = 0;

  Future<Result<String>> enroll() async {
    final result = await guard(() async {
      return switch (++_calls) {
        1 => throw const SocketException('Connection refused 10.0.0.5'),
        2 => (accepted: false, waitlist: 3),
        3 => throw const FormatException('Unexpected token <'),
        _ => (accepted: true, waitlist: 0),
      };
    }, report: report);
    return switch (result) {
      Ok(value: (accepted: true, waitlist: _)) => const Ok('選課成功'),
      Ok(value: (accepted: false, :final waitlist)) => Err(CourseFull(waitlist)),
      Err(:final failure) => Err(failure),
    };
  }
}

String report(Object error, StackTrace? stack) {
  debugPrint('回報：§{error.runtimeType}'); // 正式專案送到錯誤回報服務，並移除個資
  return 'E-1042';
}

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  installErrorHandlers();
  runApp(MaterialApp(home: EnrollPage(repository: CourseRepository())));
}

void installErrorHandlers() {
  final previous = FlutterError.onError;
  FlutterError.onError = (details) {
    previous?.call(details); // 保留開發時的紅色錯誤畫面
    report(details.exception, details.stack);
  };
  WidgetsBinding.instance.platformDispatcher.onError = (error, stack) {
    report(error, stack);
    return true; // 已處理
  };
}

class EnrollPage extends StatefulWidget {
  const EnrollPage({super.key, required this.repository});
  final CourseRepository repository;
  @override
  State<EnrollPage> createState() => _EnrollPageState();
}

class _EnrollPageState extends State<EnrollPage> {
  Result<String>? _result;

  Future<void> _enroll() async {
    final result = await widget.repository.enroll();
    if (mounted) setState(() => _result = result);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: switch (_result) {
          null => [TextButton(onPressed: _enroll, child: const Text('選課'))],
          Ok(:final value) => [Text(value)],
          Err(:final failure) => [
            Text(describe(failure).text),
            TextButton(onPressed: _enroll, child: Text(describe(failure).action ?? '再試一次')),
          ],
        },
      ),
    ),
  );
}`,
    out: '選課\n▶ 按「選課」\n沒有網路，資料尚未送出\n重試\n▶ 按「重試」\n名額已滿，目前候補 3 人\n加入候補\n▶ 按「加入候補」\n› 回報：FormatException\n發生問題，請提供代碼 E-1042\n再試一次\n▶ 按「再試一次」\n選課成功',
    walk: ['範例依序模擬斷線、額滿、格式錯誤與成功；「加入候補」只是示範，仍呼叫相同方法。', '伺服器位址與格式錯誤細節沒有顯示給使用者。', '新增一種 Failure 時，describe 會無法編譯，提醒你補上說明。', '只有未預期的錯誤需要回報，斷線不必。'],
    traps: [['catch (e) { print(e); } 之後繼續執行，畫面卻顯示成功', '轉成 Failure 並回傳，或重新拋出。'], ['以 catch (_) 攔截所有錯誤，隱藏程式問題', '只攔截預期的 Exception。']],
    task: ['寫 sealed class LoginFailure，子類別 WrongPassword 與 Locked（final int minutes，建構子 Locked(this.minutes)）；String text(LoginFailure failure) 以 switch 回傳「密碼錯誤」與「請在 $minutes 分鐘後再試」。', c`sealed class LoginFailure {}

class WrongPassword extends LoginFailure {}

class Locked extends LoginFailure {
  Locked(this.minutes);
  final int minutes;
}

String text(LoginFailure failure) => switch (failure) {
  WrongPassword() => '密碼錯誤',
  Locked(:final minutes) => '請在 $minutes 分鐘後再試',
};`, ['sealed class LoginFailure', 'class WrongPassword extends LoginFailure', 'final int minutes', "WrongPassword() => '密碼錯誤'", "Locked(:final minutes) => '請在 $minutes 分鐘後再試'"], 'sealed 讓 switch 檢查所有子類別。'],
    quiz: ['斷線應如何處理？', ['以 Failure 表示，提供重試', '當成程式錯誤讓 App 當機', '隱藏並顯示成功', '每次都回報為重大錯誤'], 0, '斷線是預期情況，應有對應的畫面。']
  },
  'unit-tests': {
    why: '單元測試檢查規則，執行只需毫秒，應涵蓋正常情況、邊界與錯誤。測試名稱描述行為，例如「連續三天獲得徽章」，失敗時不看程式也知道問題。\n\n每個測試依序準備、執行、檢查，並且彼此獨立。時間、亂數與網路由外部傳入，才不會有時成功、有時失敗。\n\n測試替身分兩種：fake 是可運作的簡化實作，例如記憶體 repository，適合多數情況；mock 以 mocktail 設定回傳並檢查呼叫，適合確認「有沒有寄出」。過度檢查呼叫細節，會讓重構困難。\n\nDart 的非同步測試使用 async 與 await；例外以 throwsA 檢查；Stream 以 expectLater 搭配 emitsInOrder。需要等待的邏輯以 fake_async 推進時間，不必真的等待。修正錯誤前，先寫一個會失敗的測試重現它。',
    code: c`// 檔案：lib/streak.dart
import 'dart:async';

abstract interface class Notifier {
  Future<void> send(String message);
}

int currentStreak(Iterable<DateTime> days, {required DateTime today}) {
  final dates = {for (final day in days) DateTime.utc(day.year, day.month, day.day)};
  var date = DateTime.utc(today.year, today.month, today.day);
  if (!dates.contains(date)) date = date.subtract(const Duration(days: 1)); // 今天尚未學習仍可延續
  var count = 0;
  while (dates.contains(date)) {
    count++;
    date = date.subtract(const Duration(days: 1));
  }
  return count;
}

class StreakService {
  StreakService(this._notifier);
  final Notifier _notifier;

  Future<void> celebrate(int streak) async {
    if (streak < 0) throw ArgumentError.value(streak, 'streak');
    if (streak > 0 && streak % 7 == 0) await _notifier.send('連續 $streak 天！');
  }
}

class Debouncer {
  Debouncer(this.duration);
  final Duration duration;
  Timer? _timer;

  void run(void Function() action) {
    _timer?.cancel();
    _timer = Timer(duration, action);
  }
}
// 檔案：test/streak_test.dart
import 'package:academy/streak.dart';
import 'package:fake_async/fake_async.dart';
import 'package:mocktail/mocktail.dart';
import 'package:test/test.dart';

class MockNotifier extends Mock implements Notifier {}

void main() {
  final today = DateTime(2026, 3, 1);

  group('連續天數', () {
    for (final (name, days, expected) in [
      ('沒有紀錄為 0', <DateTime>[], 0),
      ('跨越月底', [DateTime(2026, 2, 27), DateTime(2026, 2, 28), today], 3),
      ('今天尚未學習仍可延續', [DateTime(2026, 2, 28)], 1),
      ('同一天多次只算一天', [today, today.add(const Duration(hours: 5))], 1),
      ('中斷後重新計算', [DateTime(2026, 2, 26), today], 1),
    ]) {
      test(name, () => expect(currentStreak(days, today: today), expected));
    }
  });

  group('慶祝通知', () {
    late MockNotifier notifier;
    late StreakService service;

    setUp(() {
      notifier = MockNotifier(); // 每個測試都重新建立
      service = StreakService(notifier);
      when(() => notifier.send(any())).thenAnswer((_) async {});
    });

    test('第 7 天寄出通知', () async {
      await service.celebrate(7);
      verify(() => notifier.send('連續 7 天！')).called(1);
    });

    test('其他天數不通知', () async {
      await service.celebrate(6);
      await service.celebrate(0);
      verifyNever(() => notifier.send(any()));
    });

    test('負數是錯誤', () => expect(service.celebrate(-1), throwsArgumentError));
  });

  test('連續輸入只執行最後一次', () {
    fakeAsync((async) {
      final calls = <String>[];
      final debouncer = Debouncer(const Duration(milliseconds: 300));
      debouncer.run(() => calls.add('D'));
      async.elapse(const Duration(milliseconds: 200));
      debouncer.run(() => calls.add('Dart'));
      async.elapse(const Duration(milliseconds: 299));
      expect(calls, isEmpty);
      async.elapse(const Duration(milliseconds: 1));
      expect(calls, ['Dart']);
    });
  });
}`,
    out: '✓ 連續天數 沒有紀錄為 0\n✓ 連續天數 跨越月底\n✓ 連續天數 今天尚未學習仍可延續\n✓ 連續天數 同一天多次只算一天\n✓ 連續天數 中斷後重新計算\n✓ 慶祝通知 第 7 天寄出通知\n✓ 慶祝通知 其他天數不通知\n✓ 慶祝通知 負數是錯誤\n✓ 連續輸入只執行最後一次\n全部通過（9）',
    walk: ['以清單列出情況，新增邊界只需要一行。', 'UTC 日期避免日光節約時間造成相差一小時。', 'fakeAsync 直接推進 300 毫秒，測試不需要等待。', '執行 dart test；加上 --name 可只執行部分測試。'],
    traps: [['測試使用 DateTime.now()，月底才失敗', '由參數傳入固定日期。'], ['忘記 await，測試在檢查前就結束並顯示成功', '等待 Future，或直接交給 expect 與 expectLater。']],
    task: ["寫 test('滿 60 分及格', ...)：檢查 isPassing(60) 為 isTrue，isPassing(59) 為 isFalse。", c`void main() {
  test('滿 60 分及格', () {
    expect(isPassing(60), isTrue);
    expect(isPassing(59), isFalse);
  });
}`, ["test('滿 60 分及格'", 'expect(isPassing(60), isTrue)', 'expect(isPassing(59), isFalse)'], '邊界的兩側都要檢查。'],
    starter: "void main() {\n  // TODO：檢查 60 與 59 分\n}\n",
    nosol: true,
    quiz: ['測試需要等待 300 毫秒的計時器時，較好的方法是什麼？', ['以 fakeAsync 推進時間', '真的等待 10 秒', '刪除測試', '重複執行直到成功'], 0, '時間由測試控制，快速又穩定。']
  },
  'widget-tests': {
    why: 'Widget 測試在沒有裝置的情況下建立真正的元件，模擬點擊與輸入，並檢查畫面。它比單元測試慢，但能確認狀態、回呼與畫面是否正確連接，適合表單、載入與錯誤狀態。\n\npumpWidget 建立畫面，pump 前進一格，pumpAndSettle 執行到沒有動畫；若畫面有持續轉動的進度圈，pumpAndSettle 會逾時，應改用 pump(時間)。\n\n尋找元件時優先使用使用者看得到的內容：find.text、find.byTooltip、find.bySemanticsLabel，最後才使用 Key。這樣也能順便檢查無障礙名稱。\n\n測試應檢查結果，而不是內部 State。Repository 換成 fake，並以 Completer 控制何時完成，才能確認載入中的畫面。測試環境的時間是假的，真正的網路與檔案操作不會完成，需要時使用 runAsync。',
    code: c`// 檔案：lib/login_form.dart
import 'package:material_ui/material_ui.dart';

class LoginForm extends StatefulWidget {
  const LoginForm({super.key, required this.login});
  final Future<bool> Function(String password) login;
  @override
  State<LoginForm> createState() => _LoginFormState();
}

class _LoginFormState extends State<LoginForm> {
  final _password = TextEditingController();
  bool _hidden = true;
  bool _sending = false;
  String? _message;

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_password.text.isEmpty) return setState(() => _message = '請輸入密碼');
    setState(() {
      _sending = true;
      _message = null;
    });
    final success = await widget.login(_password.text);
    if (!mounted) return;
    setState(() {
      _sending = false;
      _message = success ? '歡迎回來' : '密碼錯誤';
    });
  }

  @override
  Widget build(BuildContext context) => Column(
    children: [
      TextField(
        controller: _password,
        obscureText: _hidden,
        decoration: InputDecoration(
          labelText: '密碼',
          suffixIcon: IconButton(
            onPressed: () => setState(() => _hidden = !_hidden),
            tooltip: _hidden ? '顯示密碼' : '隱藏密碼',
            icon: const Icon(Icons.visibility),
          ),
        ),
      ),
      if (_sending) const CircularProgressIndicator(semanticsLabel: '登入中'),
      if (_message case final message?) Semantics(liveRegion: true, child: Text(message)),
      FilledButton(onPressed: _sending ? null : _submit, child: const Text('登入')),
    ],
  );
}
// 檔案：test/login_form_test.dart
import 'dart:async';

import 'package:academy/login_form.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  Future<void> show(WidgetTester tester, Future<bool> Function(String) login) =>
      tester.pumpWidget(MaterialApp(home: Scaffold(body: LoginForm(login: login))));

  testWidgets('沒有輸入時提示，不送出', (tester) async {
    var calls = 0;
    await show(tester, (_) async => ++calls > 0);
    await tester.tap(find.text('登入'));
    await tester.pump();
    expect(find.text('請輸入密碼'), findsOneWidget);
    expect(calls, 0);
  });

  testWidgets('送出中停用按鈕，完成後顯示結果', (tester) async {
    final response = Completer<bool>(); // 由測試決定何時完成
    final received = <String>[];
    await show(tester, (password) {
      received.add(password);
      return response.future;
    });

    await tester.enterText(find.byType(TextField), 'secret');
    await tester.tap(find.text('登入'));
    await tester.pump();
    expect(find.bySemanticsLabel('登入中'), findsOneWidget);

    await tester.tap(find.text('登入')); // 再次點擊
    expect(received, ['secret']);

    response.complete(false);
    await tester.pumpAndSettle();
    expect(find.text('密碼錯誤'), findsOneWidget);
    expect(find.bySemanticsLabel('登入中'), findsNothing);
  });

  testWidgets('可以切換密碼顯示', (tester) async {
    await show(tester, (_) async => true);
    expect(tester.widget<TextField>(find.byType(TextField)).obscureText, isTrue);
    await tester.tap(find.byTooltip('顯示密碼'));
    await tester.pump();
    expect(tester.widget<TextField>(find.byType(TextField)).obscureText, isFalse);
  });

  testWidgets('符合觸控大小與名稱的無障礙規範', (tester) async {
    final handle = tester.ensureSemantics();
    await show(tester, (_) async => true);
    await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
    handle.dispose();
  });
}`,
    out: '✓ 沒有輸入時提示，不送出\n✓ 送出中停用按鈕，完成後顯示結果\n✓ 可以切換密碼顯示\n✓ 符合觸控大小與名稱的無障礙規範\n全部通過（4）',
    walk: ['Completer 讓測試停在載入中，確認進度與停用狀態。', '停用的按鈕被點擊時沒有反應，因此只送出一次。', 'meetsGuideline 自動檢查觸控大小與是否有名稱。', '執行 flutter test test/login_form_test.dart。'],
    traps: [['pumpAndSettle timed out', '畫面有持續動畫。改用 pump(const Duration(...))。'], ['點擊後立即檢查，畫面仍是舊的', 'setState 之後需要 await tester.pump()。']],
    task: ["寫 testWidgets('點擊後加一', ...)：await tester.pumpWidget(const MaterialApp(home: CounterPage()))；await tester.tap(find.byTooltip('增加'))；await tester.pump()；檢查 find.text('1') 為 findsOneWidget。", c`void main() {
  testWidgets('點擊後加一', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: CounterPage()));
    await tester.tap(find.byTooltip('增加'));
    await tester.pump();
    expect(find.text('1'), findsOneWidget);
  });
}`, ["testWidgets('點擊後加一'", 'await tester.pumpWidget(const MaterialApp(home: CounterPage()))', "await tester.tap(find.byTooltip('增加'))", 'await tester.pump()', "expect(find.text('1'), findsOneWidget)"], 'tap 之後需要 pump 才會更新畫面。'],
    starter: "void main() {\n  testWidgets('點擊後加一', (tester) async {\n    // TODO：建立畫面、點擊並檢查\n  });\n}\n",
    nosol: true,
    quiz: ['畫面有轉動中的進度圈，應如何前進？', ['tester.pump(指定時間)', 'tester.pumpAndSettle()', '真的等待五秒', '移除進度圈'], 0, '持續動畫不會結束，pumpAndSettle 會逾時。']
  },
  'golden-tests': {
    why: 'Golden 測試把元件畫成圖片，與保存的基準圖比較，能發現顏色、間距與溢出等一般測試不會檢查的變化。適合設計系統元件、圖表與不同主題的組合，不適合經常改變的整個頁面。\n\n第一次執行 flutter test --update-goldens 產生基準圖，之後一般執行會比較。差異不一定是錯誤：確認設計確實改變後，才更新基準圖，並在程式碼審查中查看圖片。\n\n穩定性是最大挑戰。不同作業系統的文字繪製略有差異，因此固定在同一環境（通常是 Linux CI）產生；測試預設使用方塊字型，需要看到真正文字時要載入字型；螢幕大小、像素比例與時間也要固定，動畫則停在確定的時刻。\n\n同一張圖同時放入淺色、深色、大字體與長文字，可用較少檔案涵蓋更多狀態。',
    code: c`// 檔案：lib/course_card.dart
import 'package:material_ui/material_ui.dart';

class CourseCard extends StatelessWidget {
  const CourseCard({super.key, required this.title, required this.progress});
  final String title;
  final double progress;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Card(
      color: colors.surfaceContainer,
      child: Padding(
        padding: const .all(12),
        child: Column(
          mainAxisSize: .min,
          crossAxisAlignment: .start,
          spacing: 8,
          children: [
            Text(title, maxLines: 1, overflow: .ellipsis),
            LinearProgressIndicator(value: progress, color: progress >= 1 ? colors.tertiary : colors.primary),
          ],
        ),
      ),
    );
  }
}
// 檔案：test/course_card_golden_test.dart
@Tags(['golden'])
library;

import 'package:academy/course_card.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

// 一張圖同時檢查主題、長文字與放大字體
class Gallery extends StatelessWidget {
  const Gallery({super.key});

  @override
  Widget build(BuildContext context) => Row(
    children: [
      for (final brightness in Brightness.values)
        Expanded(
          child: Theme(
            data: ThemeData(colorSchemeSeed: Colors.indigo, brightness: brightness),
            child: const Material(
              child: Column(
                children: [
                  CourseCard(title: 'Dart', progress: 0.4),
                  CourseCard(title: 'Flutter 完整版面與動畫設計課程', progress: 1),
                  MediaQuery(data: MediaQueryData(textScaler: TextScaler.linear(2)), child: CourseCard(title: 'Large', progress: 0)),
                ],
              ),
            ),
          ),
        ),
    ],
  );
}

void main() {
  testWidgets('課程卡片外觀', (tester) async {
    tester.view.physicalSize = const Size(400, 260); // 固定大小與比例
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(const MaterialApp(debugShowCheckedModeBanner: false, home: Gallery()));
    await expectLater(find.byType(Gallery), matchesGoldenFile('goldens/course_card.png'));
  });
}`,
    out: '$ flutter test --update-goldens\n✓ 課程卡片外觀\n全部通過（1）\ncourse_card.png\n$ flutter test\n✓ 課程卡片外觀\n全部通過（1）\n$ flutter test（修改內距後）\n✗ 課程卡片外觀\n失敗 1 項\nPixel test failed, 45.60%, 47422px diff detected',
    walk: ['先產生基準圖，再執行一次即通過。', '第三次把內距從 12 改成 16，測試立即失敗並指出差異比例。', '失敗時，test/failures 會產生原圖、新圖與差異圖。', '以標籤分開執行：flutter test --tags golden，並固定在 CI 的同一種系統。'],
    traps: [['Mac 產生的基準圖在 Linux CI 失敗', '固定由同一環境產生與更新。'], ['測試失敗就直接執行 --update-goldens', '先查看差異圖，確認是預期的設計變更。']],
    task: ["寫 testWidgets('徽章外觀', ...)：pumpWidget(const MaterialApp(home: Center(child: LevelBadge())))，再以 expectLater 比較 find.byType(LevelBadge) 與 matchesGoldenFile('goldens/badge.png')。", c`void main() {
  testWidgets('徽章外觀', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Center(child: LevelBadge())));
    await expectLater(
      find.byType(LevelBadge),
      matchesGoldenFile('goldens/badge.png'),
    );
  });
}`, ["testWidgets('徽章外觀'", 'tester.pumpWidget(const MaterialApp(home: Center(child: LevelBadge())))', 'await expectLater(', "matchesGoldenFile('goldens/badge.png')"], '比較圖片需要時間，因此使用 await expectLater。'],
    starter: "void main() {\n  testWidgets('徽章外觀', (tester) async {\n    // TODO：建立元件並比較圖片\n  });\n}\n",
    nosol: true,
    quiz: ['Golden 測試失敗時，第一步應該做什麼？', ['查看差異圖，判斷是否為預期變更', '立即更新基準圖', '刪除測試', '改用較小的圖片'], 0, '直接更新會讓測試失去意義。']
  },
  'integration-tests': {
    why: '整合測試在真正的裝置或模擬器執行整個 App，能確認套件、原生設定、資料庫與導覽一起運作。它最接近使用者，也最慢、最容易不穩定，因此只涵蓋少數關鍵流程，例如登入、完成一課與付款；其餘情況由單元與 widget 測試處理。\n\n測試放在 integration_test 資料夾，使用 IntegrationTestWidgetsFlutterBinding，語法與 widget 測試相同，以 flutter test integration_test 執行。\n\n資料必須可控制：啟動時注入測試後端或固定資料，並在每次測試前清除本機儲存。不要使用正式帳號與正式資料。\n\n等待條件而不是固定時間，例如反覆 pump 直到文字出現。把操作包成 robot 類別，畫面改變時只修改一處。系統權限視窗不屬於 Flutter 畫面，需要 Patrol 等工具，或事先授權。失敗時保存截圖與紀錄。',
    code: c`// 檔案：lib/app.dart
import 'package:material_ui/material_ui.dart';

abstract interface class LessonApi {
  Future<List<String>> lessons();
  Future<void> complete(String lesson);
}

class AcademyApp extends StatefulWidget {
  const AcademyApp({super.key, required this.api});
  final LessonApi api;
  @override
  State<AcademyApp> createState() => _AcademyAppState();
}

class _AcademyAppState extends State<AcademyApp> {
  late final Future<List<String>> _lessons = widget.api.lessons();
  final _done = <String>{};

  @override
  Widget build(BuildContext context) => MaterialApp(
    home: Scaffold(
      appBar: AppBar(title: Text('完成 §{_done.length} 課')),
      body: FutureBuilder(
        future: _lessons,
        builder: (context, snapshot) => ListView(
          children: [
            for (final lesson in snapshot.data ?? const <String>[])
              ListTile(
                title: Text(lesson),
                trailing: _done.contains(lesson) ? const Icon(Icons.check, semanticLabel: '已完成') : null,
                onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (context) => LessonPage(lesson: lesson, onDone: () => _complete(context, lesson)))),
              ),
          ],
        ),
      ),
    ),
  );

  Future<void> _complete(BuildContext context, String lesson) async {
    await widget.api.complete(lesson);
    setState(() => _done.add(lesson));
    if (context.mounted) Navigator.pop(context);
  }
}

class LessonPage extends StatelessWidget {
  const LessonPage({super.key, required this.lesson, required this.onDone});
  final String lesson;
  final VoidCallback onDone;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(lesson)),
    body: Center(child: FilledButton(onPressed: onDone, child: const Text('完成本課'))),
  );
}
// 檔案：integration_test/robots.dart
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

// 集中操作方式，畫面調整時只改這裡
class AcademyRobot {
  AcademyRobot(this.tester);
  final WidgetTester tester;

  // 等待條件成立，而不是固定秒數
  Future<void> waitFor(Finder finder, {Duration timeout = const Duration(seconds: 10)}) async {
    final deadline = tester.binding.clock.fromNowBy(timeout);
    while (finder.evaluate().isEmpty) {
      if (tester.binding.clock.now().isAfter(deadline)) fail('等待逾時：$finder');
      await tester.pump(const Duration(milliseconds: 100));
    }
  }

  Future<void> completeLesson(String title) async {
    await waitFor(find.text(title));
    await tester.tap(find.text(title));
    await waitFor(find.text('完成本課'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('完成本課'));
    await waitFor(find.byIcon(Icons.check));
    await tester.pumpAndSettle();
  }
}
// 檔案：integration_test/learning_test.dart
import 'package:academy/app.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

import 'robots.dart';

class FakeLessonApi implements LessonApi {
  final completed = <String>[];
  @override
  Future<List<String>> lessons() async {
    await Future<void>.delayed(const Duration(milliseconds: 300));
    return ['Dart 基礎', 'Flutter 版面'];
  }

  @override
  Future<void> complete(String lesson) async => completed.add(lesson);
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('學生可以完成一課並看到進度', (tester) async {
    final api = FakeLessonApi(); // 不連接正式後端
    await tester.pumpWidget(AcademyApp(api: api));
    await AcademyRobot(tester).completeLesson('Dart 基礎');
    expect(find.text('完成 1 課'), findsOneWidget);
    expect(api.completed, ['Dart 基礎']);
  });
}`,
    out: '✓ 學生可以完成一課並看到進度\n全部通過（1）',
    walk: ['在裝置上執行 flutter test integration_test -d <裝置>；下方結果是在桌面測試環境執行相同內容。', 'waitFor 在資料一出現就繼續，慢速裝置也有足夠時間。', '測試透過介面傳入假的 API，不會影響正式資料。', '網頁版使用 flutter drive 搭配 ChromeDriver 執行。'],
    traps: [['以 Future.delayed 等待五秒，快的裝置浪費時間，慢的裝置仍失敗', '等待畫面條件，並設定時間上限。'], ['每個欄位驗證都寫整合測試，CI 需要一小時', '細節交給 widget 測試，整合測試只保留關鍵流程。']],
    task: ['寫 Future<void> login(WidgetTester tester)：enterText(find.bySemanticsLabel(\'帳號\'), \'test-user\')；tap(find.text(\'登入\'))；pumpAndSettle()；expect(find.text(\'首頁\'), findsOneWidget)。', c`Future<void> login(WidgetTester tester) async {
  await tester.enterText(find.bySemanticsLabel('帳號'), 'test-user');
  await tester.tap(find.text('登入'));
  await tester.pumpAndSettle();
  expect(find.text('首頁'), findsOneWidget);
}`, ["await tester.enterText(find.bySemanticsLabel('帳號'), 'test-user')", "await tester.tap(find.text('登入'))", 'await tester.pumpAndSettle()', "expect(find.text('首頁'), findsOneWidget)"], '每個 tester 動作都需要 await。'],
    nosol: true,
    quiz: ['哪個情況最適合整合測試？', ['登入後完成一課的關鍵流程', '每一種 email 格式', '計算平均的公式', '按鈕顏色'], 0, '其他情況以更快的測試處理。']
  },
  'ci-quality': {
    why: 'CI 在每次推送時以乾淨環境執行相同檢查，避免只在某台電腦正常。順序由快到慢：格式、靜態分析、測試，最後才建置，錯誤就能盡早出現。\n\n固定 Flutter 版本，並在應用程式專案提交 pubspec.lock，結果才能重現。產生的程式碼要在 CI 重新產生並確認沒有差異，避免忘記更新。\n\nCoverage 顯示哪些程式沒有被執行，不代表測試有效。以門檻防止下降，排除自動產生的檔案，但不要為了數字撰寫沒有檢查的測試。\n\n安全方面，只給 workflow 需要的權限；來自 fork 的 pull request 不可取得簽章與發布金鑰；第三方 action 固定到完整的提交編號。測試偶爾失敗時，應追查原因，不要只重新執行。',
    code: c`// 檔案：.github/workflows/quality.yml
name: quality
on:
  pull_request:
  push:
    branches: [main]
permissions:
  contents: read
concurrency:
  group: quality-§{{ github.ref }}
  cancel-in-progress: true
jobs:
  test:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v6
      - uses: subosito/flutter-action@v2 # 正式專案固定到完整提交編號
        with:
          flutter-version-file: pubspec.yaml
          cache: true
      - run: flutter pub get --enforce-lockfile
      - run: dart format --output=none --set-exit-if-changed .
      - run: flutter analyze
      - name: 確認產生的程式碼為最新
        run: |
          dart run build_runner build
          git diff --exit-code
      - run: flutter test --coverage
      - run: dart run tool/coverage.dart coverage/lcov.info 80
// 檔案：tool/coverage.dart
import 'dart:io';

typedef FileCoverage = ({String path, int hit, int total});

List<FileCoverage> parseLcov(String source) => [
  for (final record in source.split('end_of_record'))
    if (RegExp(r'^SF:(.+)$', multiLine: true).firstMatch(record)?[1] case final path? when !_generated(path))
      (path: path, hit: _count(record, 'LH'), total: _count(record, 'LF')),
];

bool _generated(String path) => path.endsWith('.g.dart') || path.endsWith('.freezed.dart');

int _count(String record, String key) => int.parse(RegExp('^$key:(\\d+)', multiLine: true).firstMatch(record)?[1] ?? '0');

void main(List<String> arguments) {
  final [path, threshold] = arguments;
  final files = parseLcov(File(path).readAsStringSync());
  final hit = files.fold<int>(0, (sum, file) => sum + file.hit);
  final total = files.fold<int>(0, (sum, file) => sum + file.total);
  final percent = total == 0 ? 0 : hit * 100 / total;

  for (final file in [...files]..sort((a, b) => (a.hit * b.total).compareTo(b.hit * a.total))) {
    print('§{(file.hit * 100 / file.total).toStringAsFixed(0).padLeft(3)}% §{file.path}');
  }
  print('總計 §{percent.toStringAsFixed(1)}%（門檻 $threshold%）');
  if (percent < num.parse(threshold)) {
    stderr.writeln('涵蓋率不足');
    exitCode = 1; // 讓 CI 失敗
  }
}`,
    out: '$ dart run tool/coverage.dart coverage/lcov.info 80\n 60% lib/sync.dart\n 95% lib/task.dart\n總計 74.0%（門檻 80%）\n涵蓋率不足\n結束代碼 1',
    walk: ['最低的檔案排在最前面，方便決定下一步補哪些測試。', '.g.dart 是自動產生的檔案，因此不計入。', 'pubspec.yaml 的 environment 需寫明 flutter 版本，CI 才能讀取。', 'concurrency 會取消同一分支較舊的執行，節省時間。'],
    traps: [['CI 使用最新版本，某天突然全部失敗', '固定 Flutter 版本，再以獨立的 PR 升級。'], ['為了達到 100% 撰寫沒有 expect 的測試', '以重要規則與錯誤情況為主。']],
    task: ['寫 double coverage(int hit, int total)：total 為 0 時回傳 0，否則回傳 hit * 100 / total。', c`double coverage(int hit, int total) {
  if (total == 0) return 0;
  return hit * 100 / total;
}`, ['if (total == 0) return 0', 'hit * 100 / total'], '避免除以零。'],
    quiz: ['涵蓋率 95% 代表什麼？', ['95% 的程式在測試中被執行過', '95% 沒有錯誤', '測試品質為 95 分', '不需要人工檢查'], 0, '執行過不等於結果有被檢查。']
  },
  'architecture-project': {
    why: '這個專案把架構階段整合成多人可維護的任務 App。目標不是增加檔案，而是讓新成員知道程式該放哪裡、修改會影響什麼，並由自動檢查守住規則。\n\n結構分為 app（路由與組合）、core（共用基礎）與 features。每個功能有公開檔案與內部分層；跨功能的合作由 app 組合。\n\n每次修改的完成條件：規則有單元測試，主要畫面有 widget 測試，錯誤有對應說明，邊界與格式檢查通過。\n\n重要決定寫成簡短的 ADR，記錄背景、選擇與代價，例如為何使用 Riverpod。README 說明如何啟動、測試與新增功能。以同一種模式完成第一個功能，之後就能複製流程，而不必每次重新討論。',
    code: c`// 檔案：lib/core/result.dart
sealed class Result<T> {
  const Result();
}

class Ok<T> extends Result<T> {
  const Ok(this.value);
  final T value;
}

class Err<T> extends Result<T> {
  const Err(this.message);
  final String message;
}
// 檔案：lib/features/tasks/domain/task.dart
import '../../../core/result.dart';

class Task {
  const Task({required this.id, required this.title, this.assignee, this.done = false});
  final int id;
  final String title;
  final String? assignee;
  final bool done;

  Result<Task> complete(String user) {
    if (done) return const Err('任務已經完成');
    if (assignee != user) return const Err('只有負責人可以完成任務');
    return Ok(Task(id: id, title: title, assignee: assignee, done: true));
  }
}

abstract interface class TaskRepository {
  Future<List<Task>> all();
  Future<void> save(Task task);
}
// 檔案：lib/features/tasks/data/memory_task_repository.dart
import '../domain/task.dart';

class MemoryTaskRepository implements TaskRepository {
  final Map<int, Task> _tasks = {
    1: const Task(id: 1, title: '撰寫規格', assignee: 'amy'),
    2: const Task(id: 2, title: '設計畫面', assignee: 'ben'),
  };
  @override
  Future<List<Task>> all() async => [..._tasks.values];
  @override
  Future<void> save(Task task) async => _tasks[task.id] = task;
}
// 檔案：lib/features/tasks/presentation/task_page.dart
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/result.dart';
import '../domain/task.dart';

// 由 app 層提供實作
final taskRepositoryProvider = Provider<TaskRepository>((ref) => throw UnimplementedError('請在 app 設定'));
final currentUserProvider = Provider<String>((ref) => throw UnimplementedError('請在 app 設定'));

class TaskList extends AsyncNotifier<List<Task>> {
  @override
  Future<List<Task>> build() => ref.watch(taskRepositoryProvider).all();

  // 回傳錯誤說明；null 表示成功
  Future<String?> complete(Task task) async {
    switch (task.complete(ref.read(currentUserProvider))) {
      case Err(:final message):
        return message;
      case Ok(:final value):
        await ref.read(taskRepositoryProvider).save(value);
        if (ref.mounted) ref.invalidateSelf();
        return null;
    }
  }
}

final taskListProvider = AsyncNotifierProvider<TaskList, List<Task>>(TaskList.new);

class TaskPage extends ConsumerWidget {
  const TaskPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tasks = ref.watch(taskListProvider);
    return Scaffold(
      appBar: AppBar(title: Text('§{ref.watch(currentUserProvider)} 的團隊任務')),
      body: switch (tasks) {
        AsyncValue(:final value?) => ListView(
          children: [
            for (final task in value)
              ListTile(
                key: ValueKey(task.id),
                title: Text('§{task.done ? '☑' : '☐'} §{task.title}'),
                subtitle: Text('負責人 §{task.assignee ?? '未指定'}'),
                onTap: () async {
                  final messenger = ScaffoldMessenger.of(context);
                  final error = await ref.read(taskListProvider.notifier).complete(task);
                  if (error != null) messenger.showSnackBar(SnackBar(content: Text(error)));
                },
              ),
          ],
        ),
        AsyncValue(hasError: true) => const Center(child: Text('無法載入任務')),
        _ => const Center(child: CircularProgressIndicator()),
      },
    );
  }
}
// 檔案：lib/features/tasks/tasks.dart
// 其他功能只能匯入這個檔案
export 'data/memory_task_repository.dart' show MemoryTaskRepository;
export 'domain/task.dart' show Task, TaskRepository;
export 'presentation/task_page.dart' show TaskPage, currentUserProvider, taskRepositoryProvider;
// 檔案：lib/main.dart
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'features/tasks/tasks.dart';

void main() => runApp(
  ProviderScope(
    overrides: [
      taskRepositoryProvider.overrideWithValue(MemoryTaskRepository()),
      currentUserProvider.overrideWithValue('amy'),
    ],
    child: const MaterialApp(home: TaskPage()),
  ),
);`,
    out: 'amy 的團隊任務\n☐ 撰寫規格\n負責人 amy\n☐ 設計畫面\n負責人 ben\n▶ 按「撰寫規格」\namy 的團隊任務\n☑ 撰寫規格\n負責人 amy\n☐ 設計畫面\n負責人 ben\n▶ 按「設計畫面」\namy 的團隊任務\n☑ 撰寫規格\n負責人 amy\n☐ 設計畫面\n負責人 ben\n只有負責人可以完成任務',
    walk: ['規則在 Task.complete，不需要 Flutter 就能測試。', 'main.dart 決定使用哪個 repository，換成 API 時不必修改功能內部。', '畫面限制只改善體驗，伺服器仍要檢查是否為負責人。', '沒有設定 provider 會立即拋出說明，不會默默使用錯誤實作。'],
    traps: [['每個人建立自己的狀態管理與錯誤格式', '以一個完整功能作為範本，並寫入 ADR。'], ['架構文件與程式不一致', '把可以檢查的規則放進 CI。']],
    task: ["寫 Result<int> parseScore(String text)：int.tryParse 為 null 或不在 0 到 100 時回傳 const Err('分數不正確')，否則回傳 Ok(value)。", c`Result<int> parseScore(String text) {
  final value = int.tryParse(text);
  if (value == null || value < 0 || value > 100) return const Err('分數不正確');
  return Ok(value);
}`, ['int.tryParse(text)', 'value == null || value < 0 || value > 100', "return const Err('分數不正確')", 'return Ok(value)'], '檢查 null 後，value 會自動視為 int。'],
    quiz: ['跨功能的合作應放在哪一層？', ['app 層負責組合', 'core 匯入所有功能', '功能互相匯入內部檔案', '全部放在 main 的全域變數'], 0, '這樣各功能保持獨立，依賴方向也清楚。']
  }
};
