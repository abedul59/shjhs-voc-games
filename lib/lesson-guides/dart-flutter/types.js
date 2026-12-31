import { code as c } from '../code.js';

export default {
  'null-safety': {
    why: 'String 一定有值，String? 才可能是 null。編譯器會阻止你直接使用可能為 null 的值，因此多數空值錯誤在執行前就會發現。\n\n處理可空值的工具：?. 在 null 時略過、?? 提供預設值、??= 只在 null 時指定、if (value != null) 檢查後自動視為有值。\n\n自動提升只適用於編譯器能確定不會改變的變數。一般欄位可能在檢查後被修改，因此要先存到區域變數，或以 if (field case final value?) 取出；private 的 final 欄位則可以直接提升。\n\n! 表示保證不是 null，錯了就當機，應該很少使用。late 適合保證先指定再讀取的欄位。外部資料一律視為可空，在邊界檢查並轉成不可空的模型，內部就不必反覆判斷。',
    code: c`class Profile {
  Profile({this.name, this._email});
  String? name; // 可能隨時改變
  final String? _email;

  String get greeting {
    if (name case final value? when value.trim().isNotEmpty) return '你好，$value';
    return '你好，訪客';
  }

  // private 且 final，檢查後可直接使用
  String get domain => _email != null && _email.contains('@') ? _email.split('@').last : '無信箱';
}

int length(String? text) {
  if (text == null) return 0;
  return text.length; // 這裡已視為 String
}

class Settings {
  String? _theme;
  String get theme => _theme ??= load(); // 第一次才載入
  String load() {
    print('載入設定');
    return '深色';
  }
}

void main() {
  print('§{length(null)} §{length('Dart')}');
  print('§{Profile().greeting} / §{Profile(name: ' ').greeting} / §{Profile(name: '小安').greeting}');
  print('§{Profile(email: 'amy@school.tw').domain} §{Profile().domain}');

  final settings = Settings();
  print('§{settings.theme} §{settings.theme}');

  final Map<String, Map<String, int>> scores = {'小安': {'數學': 90}};
  print('§{scores['小安']?['數學']} §{scores['小美']?['數學'] ?? '沒有成績'}');

  final List<String?> raw = ['a', null, 'b'];
  final List<String> clean = raw.nonNulls.toList();
  print(clean);

  final String? missing = scores.isEmpty ? '' : null;
  try {
    print(missing!.length);
  } on TypeError {
    print('! 的保證不成立，因此當機');
  }
}`,
    out: '0 4\n你好，訪客 / 你好，訪客 / 你好，小安\nschool.tw 無信箱\n載入設定\n深色 深色\n90 沒有成績\n[a, b]\n! 的保證不成立，因此當機',
    walk: ['value? 模式表示不是 null 才符合，並取出內容。', 'this._email 讓呼叫者使用 email: 這個公開名稱。', 'nonNulls 移除 null，型別也變成不可空。', '空白名稱不是 null，仍要另外檢查。'],
    traps: [['以 ! 消除編譯錯誤，使用者資料缺少欄位時當機', '以 ??、if-case 或提早 return 處理。'], ['把所有欄位都設為可空', '必要資料使用 required，並在輸入時檢查。']],
    task: ['寫 String displayName(String? name)：以 name?.trim() 取得 final trimmed；trimmed 為 null 或 isEmpty 時回傳「訪客」，否則回傳 trimmed。', c`String displayName(String? name) {
  final trimmed = name?.trim();
  if (trimmed == null || trimmed.isEmpty) return '訪客';
  return trimmed;
}`, ['name?.trim()', 'trimmed == null || trimmed.isEmpty', "return '訪客'", 'return trimmed'], '先檢查 null，右邊的 isEmpty 才能安全使用。'],
    quiz: ['為什麼檢查 if (user.name != null) 後，user.name.length 仍可能無法編譯？', ['一般欄位可能在檢查後被改變', 'name 不是文字', 'length 只能用於 List', '必須重新啟動'], 0, '先存到區域變數，編譯器才能確定它不會改變。']
  },
  classes: {
    why: '類別把資料與操作放在一起，並負責維持正確狀態。建構子完成後，物件就應該可以使用，不需要呼叫者再補上資料。\n\nDart 3.13 起可使用主要建構子：class Course(final String title) 同時宣告欄位與建構子，適合單純的資料。需要多個具名參數時寫在大括號中。\n\n傳統寫法仍然常見：this.title 直接指定欄位；初始化清單（冒號後方）在本體執行前設定 final 欄位；具名建構子提供不同建立方式；factory 可以回傳既有物件或子類別，也適合驗證後再建立。\n\n名稱以底線開頭表示只在同一個檔案（library）內可見。getter 用來提供計算結果，看起來像欄位；setter 應少用，改以有意義的方法修改狀態。assert 只在開發時執行，外部輸入仍需真正檢查。',
    code: c`// 主要建構子：欄位與建構子一次宣告
class Lesson(final String title, {final int minutes = 30}) {
  String get label => '$title（$minutes 分）';
}

class Course {
  Course({required this.id, required String title, List<Lesson> lessons = const []})
    : title = title.trim(),
      _lessons = [...lessons] {
    if (this.title.isEmpty) throw ArgumentError.value(title, 'title', '不可空白');
  }

  Course.draft(int id) : this(id: id, title: '未命名課程'); // 轉呼叫另一個建構子

  factory Course.fromJson(Map<String, Object?> json) => switch (json) {
    {'id': int id, 'title': String title} => Course(id: id, title: title),
    _ => throw FormatException('課程資料不完整', json),
  };

  final int id;
  final String title;
  final List<Lesson> _lessons;

  List<Lesson> get lessons => List.unmodifiable(_lessons);
  int get totalMinutes => _lessons.fold(0, (sum, lesson) => sum + lesson.minutes);

  void addLesson(Lesson lesson) {
    if (_lessons.any((item) => item.title == lesson.title)) throw StateError('課程已有「§{lesson.title}」');
    _lessons.add(lesson);
  }

  @override
  String toString() => 'Course($id, $title, §{_lessons.length} 課)';
}

class Log._(final String name) {
  static final Map<String, Log> _cache = {};
  factory Log(String name) => _cache.putIfAbsent(name, () => Log._(name)); // 相同名稱共用
}

void main() {
  final course = Course(id: 1, title: ' Dart ')
    ..addLesson(Lesson('變數'))
    ..addLesson(Lesson('類別', minutes: 45));
  print('$course §{course.totalMinutes} 分鐘 §{course.lessons.last.label}');
  print(Course.draft(2));
  print(Course.fromJson({'id': 3, 'title': 'Flutter'}));
  print(identical(Log('app'), Log('app')));

  for (final action in <void Function()>[
    () => course.addLesson(Lesson('變數')),
    () => course.lessons.clear(),
    () => Course(id: 4, title: ' '),
    () => Course.fromJson({'id': '5'}),
  ]) {
    try {
      action();
    } catch (error) {
      print(error.runtimeType);
    }
  }
}`,
    out: 'Course(1, Dart, 2 課) 75 分鐘 類別（45 分）\nCourse(2, 未命名課程, 0 課)\nCourse(3, Flutter, 0 課)\ntrue\nStateError\nUnsupportedError\nArgumentError\nFormatException',
    walk: ['addLesson 檢查重複，外部又不能直接修改 lessons，因此規則不會被繞過。', '初始化清單先整理資料，本體再檢查。', '.. 對同一個物件連續操作，並回傳該物件。', 'Log 的一般建構子是 private，只能透過 factory 取得。'],
    traps: [['只使用 assert 檢查使用者輸入，正式版接受錯誤資料', 'assert 在正式版不執行，需以 if 檢查並拋出例外。'], ['直接回傳內部清單，外部呼叫 clear() 清空資料', '回傳 List.unmodifiable 或唯讀檢視。']],
    task: ['寫 class Rectangle：final double width 與 height；建構子 Rectangle(this.width, this.height)；具名建構子 Rectangle.square(double size) 以 this(size, size) 轉呼叫；getter area 回傳面積。', c`class Rectangle {
  Rectangle(this.width, this.height);
  Rectangle.square(double size) : this(size, size);

  final double width;
  final double height;

  double get area => width * height;
}`, ['Rectangle(this.width, this.height)', 'Rectangle.square(double size) : this(size, size)', 'final double width', 'double get area => width * height'], '冒號後的 this(...) 會呼叫主要的建構子。'],
    quiz: ['factory 建構子和一般建構子有什麼不同？', ['可以回傳既有物件或子類別', '一定會建立新物件', '只能用於數字', '不能有參數'], 0, '因此適合快取與依資料選擇型別。']
  },
  immutability: {
    why: '不可變物件建立後就不再改變，需要修改時建立新物件。好處是可以放心共用、容易比較前後差異，也不會有某處偷偷修改資料。Flutter 的狀態管理大多以新物件表示狀態已更新。\n\n做法是所有欄位使用 final，並以 copyWith 建立只改變部分欄位的副本。欄位若是 List 或 Map，final 並不能防止內容被改，建構時要轉成 unmodifiable。\n\n預設的 == 比較是否為同一個物件。資料型別通常希望內容相同就相等，因此要同時覆寫 == 與 hashCode，兩者使用相同欄位，否則放入 Set 或 Map 會出錯。\n\ncopyWith 的可空欄位有個陷阱：傳入 null 無法區分「不變」與「清除」，可用函式包住新值。欄位很多時，使用 freezed 套件自動產生這些程式。',
    code: c`import 'package:collection/collection.dart';
import 'package:meta/meta.dart';

@immutable
class CourseState {
  CourseState({required this.title, List<String> lessons = const [], this.selected}) : lessons = List.unmodifiable(lessons);

  final String title;
  final List<String> lessons;
  final String? selected;

  // selected 使用函式，才能區分「沒有傳入」與「設為 null」
  CourseState copyWith({String? title, List<String>? lessons, String? Function()? selected}) => CourseState(
    title: title ?? this.title,
    lessons: lessons ?? this.lessons,
    selected: selected == null ? this.selected : selected(),
  );

  static const _lists = ListEquality<String>();

  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      other is CourseState && other.title == title && other.selected == selected && _lists.equals(other.lessons, lessons);

  @override
  int get hashCode => Object.hash(title, selected, _lists.hash(lessons));

  @override
  String toString() => '$title $lessons 選取=$selected';
}

void main() {
  final source = ['變數'];
  final first = CourseState(title: 'Dart', lessons: source, selected: '變數');
  source.add('外部修改'); // 不影響已建立的物件
  print(first);

  final second = first.copyWith(lessons: [...first.lessons, '類別']);
  print(second);
  print('§{first.lessons.length} → §{second.lessons.length}，相等：§{first == second}');

  print(first.copyWith(title: 'Dart 3').selected);
  print(first.copyWith(selected: () => null).selected);

  final same = CourseState(title: 'Dart', lessons: ['變數'], selected: '變數');
  print('§{same == first} §{identical(same, first)} §{{first, same}.length}');

  final history = [first, second]; // 保留舊狀態就能復原
  print(history.first);
  try {
    second.lessons.add('x');
  } on UnsupportedError {
    print('不可修改');
  }
}`,
    out: 'Dart [變數] 選取=變數\nDart [變數, 類別] 選取=變數\n1 → 2，相等：false\n變數\nnull\ntrue false 1\nDart [變數] 選取=變數\n不可修改',
    walk: ['first 在建立 second 之後完全沒有改變。', '內容相同的兩個物件放入 Set，只會保留一個。', 'Object.hash 把多個欄位合併成 hashCode。', 'freezed 套件能產生 copyWith、== 與 hashCode，也已處理設為 null 的問題。'],
    traps: [['直接修改 state.items.add(...)，畫面沒有更新', '狀態仍是同一個物件，框架認為沒有變化。建立新清單。'], ['只覆寫 == 而沒有覆寫 hashCode', 'Set 與 Map 會找不到相同內容，兩者必須一起實作。']],
    task: ['寫 class CounterState：final int value；const 建構子 CounterState(this.value)；CounterState copyWith({int? value}) 回傳 CounterState(value ?? this.value)；覆寫 == 與 hashCode（使用 value.hashCode）。', c`class CounterState {
  const CounterState(this.value);
  final int value;

  CounterState copyWith({int? value}) => CounterState(value ?? this.value);

  @override
  bool operator ==(Object other) => other is CounterState && other.value == value;

  @override
  int get hashCode => value.hashCode;
}`, ['const CounterState(this.value)', 'copyWith({int? value}) => CounterState(value ?? this.value)', 'bool operator ==(Object other)', 'other is CounterState && other.value == value', 'int get hashCode => value.hashCode'], '== 的參數型別是 Object，先以 is 檢查。'],
    quiz: ['兩個物件 == 為 true，hashCode 必須如何？', ['相同', '不同', '都是 0', '沒有關係'], 0, 'Set 與 Map 先以 hashCode 尋找位置，再以 == 比較。']
  },
  inheritance: {
    why: '繼承（extends）取得父類別的實作並可覆寫；實作（implements）只承諾提供相同方法，不取得程式。Dart 的每個類別都能當成介面使用。\n\n只希望定義能力時，使用 abstract interface class；要提供部分共用實作時，使用 abstract class。業務程式依賴介面，測試時就能換成記憶體版本。\n\n類別修飾詞能限制其他檔案如何使用：final 不可繼承與實作，適合大多數模型；base 只能繼承；interface 只能實作；sealed 表示子類別都在同一個檔案，switch 可檢查是否完整。\n\n優先使用組合：讓類別擁有其他物件並轉交工作，而不是為了共用幾行程式就繼承。繼承適合真正的「是一種」關係，且子類別能完全取代父類別，不能丟出「不支援」或縮小功能。',
    code: c`abstract interface class CourseRepository {
  Future<String?> findTitle(int id);
}

final class MemoryCourseRepository implements CourseRepository {
  MemoryCourseRepository(this._titles);
  final Map<int, String> _titles;
  @override
  Future<String?> findTitle(int id) async => _titles[id];
}

// 組合：包住另一個 repository，加上快取功能
final class CachedCourseRepository(final CourseRepository _inner) implements CourseRepository {
  final Map<int, String?> _cache = {};
  int hits = 0;
  @override
  Future<String?> findTitle(int id) async {
    if (_cache.containsKey(id)) {
      hits++;
      return _cache[id];
    }
    return _cache[id] = await _inner.findTitle(id);
  }
}

abstract class Exporter {
  // 固定流程由父類別決定，細節交給子類別
  String export(List<String> rows) => [header(), for (final row in rows) format(row)].join('\n');
  String header() => '';
  String format(String row);
}

class MarkdownExporter extends Exporter {
  @override
  String header() => '# 課程';
  @override
  String format(String row) => '- $row';
}

class NumberedExporter extends MarkdownExporter {
  int _next = 1;
  @override
  String format(String row) => super.format('§{_next++}. $row');
}

Future<String> describe(CourseRepository repository, int id) async => await repository.findTitle(id) ?? '找不到課程';

Future<void> main() async {
  final memory = MemoryCourseRepository({1: 'Dart'});
  print('§{await describe(memory, 1)} §{await describe(memory, 9)}');

  final cached = CachedCourseRepository(memory);
  await describe(cached, 1);
  await describe(cached, 1);
  print('快取命中 §{cached.hits} 次');

  print(MarkdownExporter().export(['變數', '類別']));
  print(NumberedExporter().export(['變數', '類別']));
}`,
    out: 'Dart 找不到課程\n快取命中 1 次\n# 課程\n- 變數\n- 類別\n# 課程\n- 1. 變數\n- 2. 類別',
    walk: ['describe 只認得介面，因此記憶體、快取或網路版本都能使用。', '快取以組合加入，不需要修改原本的類別。', 'super.format 呼叫父類別的版本。', '@override 讓編譯器確認真的覆寫了存在的方法。'],
    traps: [['為每個類別都建立介面，但永遠只有一種實作', '只在外部邊界或確實需要替換時建立。'], ['繼承 List 來製作購物車，外部可直接 clear()', '在類別內部擁有一個 List，只提供需要的操作。']],
    task: ['寫 abstract interface class Notifier，含 Future<void> send(String message)；再寫 final class MemoryNotifier implements Notifier，以 final List<String> messages = [] 保存，send 使用 async 並加入訊息。', c`abstract interface class Notifier {
  Future<void> send(String message);
}

final class MemoryNotifier implements Notifier {
  final List<String> messages = [];

  @override
  Future<void> send(String message) async {
    messages.add(message);
  }
}`, ['abstract interface class Notifier', 'Future<void> send(String message);', 'final class MemoryNotifier implements Notifier', '@override', 'messages.add(message)'], '介面只寫方法簽名，不寫內容。'],
    quiz: ['extends 與 implements 的差別是什麼？', ['extends 取得實作，implements 必須自己實作全部', '兩者相同', 'implements 執行較慢', 'extends 只能用於抽象類別'], 0, 'implements 只承諾相同的公開介面。']
  },
  'mixins-extensions': {
    why: 'Mixin 是可以加到多個類別的一組欄位與方法，以 with 使用，適合彼此沒有父子關係卻需要相同能力的情況。on 限制只能用在某種類別上，並可呼叫它的方法。\n\nExtension 為既有型別增加方法，例如替 String 加上 isBlank，不需要修改或繼承。它在編譯時依變數的型別決定，因此對 dynamic 無效，也不能覆寫原有方法。\n\nExtension type 以既有型別為基礎建立新的型別，編譯後沒有額外物件。例如把課程編號與學生編號都包成不同型別，就不會傳錯。它只在編譯期存在，執行時仍是原本的值，因此不能當成安全防護。\n\n三者都不要過度使用：共用邏輯若需要自己的狀態與測試，獨立的類別通常更清楚；只有一處使用的工具，寫成一般函式即可。',
    code: c`mixin Timestamped {
  DateTime? _updatedAt;
  DateTime? get updatedAt => _updatedAt;
  void touch(DateTime now) => _updatedAt = now;
}

abstract class Document {
  String get title;
  String describe() => '文件《$title》';
}

// 只能用於 Document，因此可以使用 title 與 super.describe
mixin Shareable on Document {
  String get link => 'https://example.com/§{Uri.encodeComponent(title)}';
  @override
  String describe() => '§{super.describe()}（可分享）';
}

class Note(@override final String title) extends Document with Timestamped, Shareable;

extension TextTools on String {
  bool get isBlank => trim().isEmpty;
  String truncate(int max) => length <= max ? this : '§{substring(0, max)}…';
}

extension NullableText on String? {
  String orElse(String fallback) => this == null || this!.isBlank ? fallback : this!;
}

extension type const CourseId(int value) {
  factory CourseId.parse(String text) {
    final value = int.tryParse(text);
    if (value == null || value <= 0) throw FormatException('課程編號錯誤', text);
    return CourseId(value);
  }
}
extension type const StudentId(int value) {}

String enroll(StudentId student, CourseId course) => '學生 §{student.value} 加入課程 §{course.value}';

void main() {
  final note = Note('Dart 筆記')..touch(DateTime(2026, 9, 1));
  print('§{note.describe()} §{note.updatedAt?.month} 月');
  print(note.link);
  final Object item = note;
  if (item is Shareable) print('可以分享');

  print('§{'  '.isBlank} §{'Flutter 開發'.truncate(7)} §{null.orElse('未命名')}');

  print(enroll(StudentId(7), CourseId.parse('3')));
  // enroll(CourseId(3), StudentId(7)); // 編譯錯誤：順序錯了
  print(CourseId(3) == CourseId(3));
  try {
    CourseId.parse('-1');
  } on FormatException catch (error) {
    print('§{error.message} §{error.source}');
  }
}`,
    out: '文件《Dart 筆記》（可分享） 9 月\nhttps://example.com/Dart%20%E7%AD%86%E8%A8%98\n可以分享\ntrue Flutter… 未命名\n學生 7 加入課程 3\ntrue\n課程編號錯誤 -1',
    walk: ['Note 同時擁有兩個 mixin 的能力。', 'super.describe() 依 with 的順序由右往左尋找。', 'NullableText 可以直接對 null 呼叫。', '兩種編號都是 int，但型別不同，編譯器會阻止傳錯。'],
    traps: [['為 String 加入數十個 extension，難以知道來源', '集中在相關檔案，只在需要的地方匯入。'], ['以為 extension type 能阻止別人直接傳入無效值', '主要建構子仍可被呼叫；需要保證時使用 class 與 private 建構子。']],
    task: ['寫 extension IntList on List<int>，加入 getter int get total，以 fold(0, (sum, value) => sum + value) 回傳加總。', c`extension IntList on List<int> {
  int get total => fold(0, (sum, value) => sum + value);
}`, ['extension IntList on List<int>', 'int get total', 'fold(0, (sum, value) => sum + value)'], 'extension 內可直接呼叫原型別的方法。'],
    starter: 'extension IntList on List<int> {\n  // TODO：加入 total\n}\n',
    quiz: ['mixin 的 on Document 是什麼意思？', ['只能加到 Document 或其子類別', '會建立 Document 物件', '覆寫整個 Document', '只能使用一次'], 0, '因此 mixin 內可以使用 Document 的成員。']
  },
  generics: {
    why: '泛型讓同一份程式處理不同型別，又保留型別檢查。List<String> 讀出來就是 String，不需要轉型，放入數字會無法編譯。\n\n<T extends Comparable<T>> 稱為界限，表示 T 必須具備比較能力，函式內才能呼叫 compareTo。沒有寫界限時，T 可能是任何型別，也可能可空；要求不可空時寫 <T extends Object>。\n\n設計泛型類別的常見例子是 Result<T>、Repository<T>、快取與分頁結果。只有一種型別時不要提早泛化。\n\nDart 的泛型是協變的：List<int> 可以當成 List<num> 使用，但若透過後者加入 double，執行時會拋出錯誤。另外，List<dynamic> 不能直接轉成 List<String>，JSON 清單要逐一檢查，或以 cast<String>() 在讀取時檢查。',
    code: c`T maxOf<T extends Comparable<T>>(T first, T second) => first.compareTo(second) >= 0 ? first : second;

class Cache<K extends Object, V extends Object>(final int capacity) {
  final Map<K, V> _items = {};

  V getOrCreate(K key, V Function() create) {
    final existing = _items.remove(key);
    final value = existing ?? create();
    _items[key] = value; // 重新放到最後，代表最近使用
    if (_items.length > capacity) _items.remove(_items.keys.first);
    return value;
  }

  Iterable<K> get keys => _items.keys;
}

class PageResult<T>(final List<T> items, final int total) {
  PageResult<R> map<R>(R Function(T item) convert) => PageResult([for (final item in items) convert(item)], total);
}

List<T> parseList<T>(Object? json, T Function(Object? item) parse) => switch (json) {
  List<Object?> items => [for (final item in items) parse(item)],
  _ => throw const FormatException('需要清單'),
};

class Version(final int major) implements Comparable<Version> {
  @override
  int compareTo(Version other) => major.compareTo(other.major);
}

void main() {
  print('§{maxOf('apple', 'banana')} §{maxOf(Version(3), Version(2)).major}');

  final cache = Cache<String, int>(2);
  print(cache.getOrCreate('a', () => 1));
  cache.getOrCreate('b', () => 2);
  print(cache.getOrCreate('a', () => 99)); // 使用已保存的值
  cache.getOrCreate('c', () => 3);
  print(cache.keys.toList());

  final PageResult<String> page = PageResult([1, 2], 50).map((id) => '課程 $id');
  print('§{page.items} / §{page.total}');

  print(parseList(['1', '2'], (item) => int.parse(item as String)));

  final List<num> numbers = <int>[1, 2];
  try {
    numbers.add(1.5);
  } on TypeError {
    print('實際是 List<int>，不能加入小數');
  }

  final List<dynamic> raw = ['a', 'b'];
  print('§{raw is List<String>} §{raw.cast<String>().first.toUpperCase()}');
}`,
    out: 'banana 3\n1\n1\n[a, c]\n[課程 1, 課程 2] / 50\n[1, 2]\n實際是 List<int>，不能加入小數\nfalse A',
    walk: ['型別參數通常可由引數推論，不必寫出 maxOf<String>。', '容量為 2，最久沒有使用的 b 被移除。', 'map<R> 讓轉換後的型別正確傳遞到結果。', 'List<String>.from 會建立並檢查新清單；cast 則在讀取每一項時才檢查。'],
    traps: [['直接寫 json["tags"] as List<String> 而當機', 'JSON 得到 List<dynamic>，使用 List<String>.from 或逐一檢查。'], ['以 dynamic 代替泛型，拼錯方法名稱也能編譯', '使用 T 保留型別，需要能力時加上 extends。']],
    task: ['寫 T firstOr<T>(List<T> items, T fallback)：items.isEmpty 時回傳 fallback，否則回傳 items.first。', c`T firstOr<T>(List<T> items, T fallback) {
  if (items.isEmpty) return fallback;
  return items.first;
}`, ['T firstOr<T>(List<T> items, T fallback)', 'items.isEmpty', 'return fallback', 'return items.first'], '回傳型別與清單內容使用相同的 T。'],
    starter: '// TODO：寫出泛型函式 firstOr\n',
    quiz: ['<T extends Comparable<T>> 的用途是什麼？', ['限制 T 必須能互相比較', '讓 T 只能是數字', '讓程式執行更快', '允許 T 為 null'], 0, '有了界限，函式內才能呼叫 compareTo。']
  },
  'enums-sealed': {
    why: 'Enum 表示固定的幾個選項，例如狀態與角色，比使用文字安全：拼錯會無法編譯，也能列出全部選項。Dart 的 enum 可有欄位、方法與介面。儲存時使用 name 或自訂代碼，不要使用 index，因為調整順序後意義就會改變。\n\n當每種情況帶有不同資料時，enum 就不夠用。sealed class 表示一組固定的子類別，例如載入中沒有資料、成功有內容、失敗有訊息。switch 會檢查是否處理所有子類別，並能直接取出欄位。\n\n這能避免矛盾狀態。若使用 isLoading、data、error 三個欄位，可能同時出現載入中又有錯誤；sealed class 保證同一時間只有一種。\n\nsealed 的子類別必須與它在同一個檔案。讀取外部資料的代碼時，要處理未知的值，因為伺服器可能先新增了選項。',
    code: c`enum Role {
  student('S', '學生'),
  teacher('T', '教師'),
  admin('A', '管理員');

  const Role(this.code, this.label);
  final String code; // 儲存用的代碼，不受順序影響
  final String label;

  bool get canEdit => this != student;
  static Role? tryParse(String code) => values.where((role) => role.code == code).firstOrNull;
}

sealed class LoadState<T> {
  const LoadState();
}
final class Loading<T> extends LoadState<T> {
  const Loading();
}
final class Loaded<T>(final T data) extends LoadState<T>;
final class Failed<T>(final String message, {final bool canRetry = true}) extends LoadState<T>;

String render(LoadState<List<String>> state) => switch (state) {
  Loading() => '載入中…',
  Loaded(data: []) => '目前沒有課程',
  Loaded(:final data) => data.join('、'),
  Failed(:final message, canRetry: true) => '$message［重試］',
  Failed(:final message) => message,
};

sealed class Payment {}
final class Cash(final int amount) extends Payment;
final class Card(final int amount, final String lastDigits) extends Payment;

int fee(Payment payment) => switch (payment) {
  Cash() => 0,
  Card(:final amount) => (amount * 0.02).ceil(),
};

void main() {
  for (final role in Role.values) {
    print('§{role.name} §{role.label} §{role.canEdit}');
  }
  print('§{Role.tryParse('T')} §{Role.tryParse('X')?.label ?? '未知角色'} §{Role.values.byName('admin').code}');

  final states = <LoadState<List<String>>>[
    const Loading(),
    Loaded(['Dart', 'Flutter']),
    Loaded([]),
    Failed('連線中斷'),
    Failed('沒有權限', canRetry: false),
  ];
  states.map(render).forEach(print);
  print([Cash(100), Card(1010, '1234')].map(fee).toList());
}`,
    out: 'student 學生 false\nteacher 教師 true\nadmin 管理員 true\nRole.teacher 未知角色 A\n載入中…\nDart、Flutter\n目前沒有課程\n連線中斷［重試］\n沒有權限\n[0, 21]',
    walk: ['空清單的分支放在一般 Loaded 之前，才會先比對到。', '日後新增 Refreshing 子類別，render 會無法編譯，提醒你補上畫面。', '失敗狀態可再分為能否重試，仍保持完整檢查。', 'byName 找不到時會拋出 ArgumentError，外部資料使用自己的 tryParse。'],
    traps: [['以 role.index 存入資料庫，調整順序後權限錯亂', '儲存固定代碼或名稱。'], ['以多個 bool 表示狀態，出現載入中又失敗的畫面', '改用 sealed class，讓矛盾狀態無法建立。']],
    task: ['寫 sealed class Shape {}，以及 final class Circle extends Shape（建構子 Circle(this.radius)，final double radius）與 final class Square extends Shape（Square(this.size)，final double size）；double area(Shape shape) 以 switch 運算式計算，圓周率使用 3.14。', c`sealed class Shape {}

final class Circle extends Shape {
  Circle(this.radius);
  final double radius;
}

final class Square extends Shape {
  Square(this.size);
  final double size;
}

double area(Shape shape) => switch (shape) {
  Circle(:final radius) => 3.14 * radius * radius,
  Square(:final size) => size * size,
};`, ['sealed class Shape', 'final class Circle extends Shape', 'final class Square extends Shape', 'switch (shape)', 'Circle(:final radius)', 'Square(:final size)'], '不需要寫 _，因為兩種子類別都已處理。'],
    quiz: ['什麼時候應該使用 sealed class 而不是 enum？', ['每種狀態帶有不同的資料', '只有三個固定選項', '需要列出全部選項', '想要儲存代碼'], 0, 'enum 的每個值都有相同欄位；sealed 子類別可各自不同。']
  },
  'operators-call': {
    why: 'Dart 可以為自己的類別定義運算子，例如金額相加、版本比較、以 [] 讀取表格。目的是讓程式更容易閱讀，因此只在意義明確時使用；讀者必須猜測的運算，寫成有名稱的方法比較好。\n\n運算子應該回傳新物件，不修改兩邊。比較時同時實作 Comparable，就能直接排序。覆寫 == 時一定要覆寫 hashCode。\n\n不同單位不能相加，例如台幣與美元，應該立即拋出錯誤，而不是得到錯誤數字。\n\n定義 call 方法後，物件就能像函式一樣呼叫。相較於一般函式，它可以保存設定，適合驗證規則、格式化工具與可替換的策略。只有一個方法且沒有設定時，直接使用函式即可。',
    code: c`class Money(final int cents, final String currency) implements Comparable<Money> {
  Money operator +(Money other) {
    _check(other);
    return Money(cents + other.cents, currency);
  }

  Money operator *(int count) => Money(cents * count, currency);
  Money operator -() => Money(-cents, currency);
  bool operator <(Money other) => compareTo(other) < 0;

  @override
  int compareTo(Money other) {
    _check(other);
    return cents.compareTo(other.cents);
  }

  void _check(Money other) {
    if (other.currency != currency) throw ArgumentError('不能混用 $currency 與 §{other.currency}');
  }

  @override
  bool operator ==(Object other) => other is Money && other.cents == cents && other.currency == currency;
  @override
  int get hashCode => Object.hash(cents, currency);
  @override
  String toString() => '$currency §{(cents / 100).toStringAsFixed(2)}';
}

class Grid<T>(final int width, final int height, T initial) {
  final List<T> _cells = List.filled(width * height, initial);

  T operator []((int, int) position) => _cells[_index(position)];
  void operator []=((int, int) position, T value) => _cells[_index(position)] = value;

  int _index((int, int) position) {
    final (x, y) = position;
    RangeError.checkValueInInterval(x, 0, width - 1, 'x');
    RangeError.checkValueInInterval(y, 0, height - 1, 'y');
    return y * width + x;
  }
}

// 可以呼叫的物件，並保存設定
class LengthRule(final int min, final int max) {
  String? call(String value) => value.length < min || value.length > max ? '長度需為 $min 到 $max' : null;
}

String? validate(String value, List<String? Function(String)> rules) => rules.map((rule) => rule(value)).nonNulls.firstOrNull;

void main() {
  final price = Money(1050, 'TWD');
  print('§{price + Money(950, 'TWD')} §{price * 3} §{-price}');
  print('§{price == Money(1050, 'TWD')} §{price < Money(2000, 'TWD')}');
  print([Money(300, 'TWD'), Money(100, 'TWD')]..sort());
  try {
    print(price + Money(100, 'USD'));
  } on ArgumentError catch (error) {
    print(error.message);
  }

  final board = Grid(3, 2, '.');
  board[(2, 1)] = 'X';
  print('§{board[(2, 1)]} §{board[(0, 0)]}');
  try {
    board[(3, 0)] = 'O';
  } on RangeError catch (error) {
    print('§{error.name} 超出範圍');
  }

  final rules = [LengthRule(3, 5).call, (String value) => value.contains(' ') ? '不可有空白' : null];
  print([for (final value in ['ab', 'a b c', 'dart']) validate(value, rules)]);
}`,
    out: 'TWD 20.00 TWD 31.50 TWD -10.50\ntrue true\n[TWD 1.00, TWD 3.00]\n不能混用 TWD 與 USD\nX .\nx 超出範圍\n[長度需為 3 到 5, 不可有空白, null]',
    walk: ['price 在運算後沒有改變，每次都得到新物件。', '沒有檢查 x 的話，(3, 0) 會默默寫到下一列的位置。', 'LengthRule(3, 5).call 是方法的 tear-off，可放入函式清單。', '實作 Comparable 後，sort() 不需要另外提供比較方式。'],
    traps: [['以 + 表示把課程加入清單並寫入資料庫', '有副作用的動作使用明確的方法名稱，例如 addCourse。'], ['== 比較了三個欄位，hashCode 只使用不同的欄位', '兩者使用同一組欄位，否則 Set 會出現重複。']],
    task: ['寫 class Vector，欄位 final int x、y，建構子 Vector(this.x, this.y)；Vector operator +(Vector other) 回傳兩者相加的新 Vector。', c`class Vector {
  Vector(this.x, this.y);
  final int x;
  final int y;

  Vector operator +(Vector other) => Vector(x + other.x, y + other.y);
}`, ['Vector(this.x, this.y)', 'Vector operator +(Vector other)', 'Vector(x + other.x, y + other.y)'], '回傳新的物件，不要修改原本的欄位。'],
    quiz: ['什麼情況不適合定義運算子？', ['讀者無法直接看出意義，或有副作用', '兩個金額相加', '兩個座標相加', '版本比較大小'], 0, '有名稱的方法更能說明實際動作。']
  },
  'metadata-reflection': {
    why: 'Metadata 以 @ 開頭，附加說明給工具讀取，例如 @override 請編譯器檢查、@Deprecated 提醒改用新方法、@immutable 讓分析器確認欄位都是 final。自訂 annotation 只是具有 const 建構子的類別，本身不會執行任何動作。\n\n其他語言常在執行時以反射讀取類別內容，但 Dart 的 dart:mirrors 已停用，Flutter 也不支援，因為它會妨礙移除未使用的程式。Dart 改用程式碼產生：build_runner 在開發時讀取 annotation，產生 .g.dart 檔案，編譯後與手寫程式相同。\n\n常見用途是 JSON 轉換（json_serializable）、不可變模型（freezed）、資料庫（drift）。產生的檔案以 part 連結，不要手動修改。\n\n團隊要統一決定是否提交產生的檔案。若提交，CI 要重新產生並確認沒有差異；若不提交，每次建置前都要先執行 build_runner。',
    code: c`# 檔案：pubspec.yaml
name: codegen_lab
publish_to: none
environment:
  sdk: ^3.14.0
dependencies:
  json_annotation: ^4.9.0
dev_dependencies:
  build_runner: ^2.4.0
  json_serializable: ^6.9.0
// 檔案：lib/course.dart
import 'package:json_annotation/json_annotation.dart';

part 'course.g.dart'; // 由 build_runner 產生

enum Level {
  @JsonValue('B')
  beginner,
  @JsonValue('A')
  advanced,
}

@JsonSerializable(checked: true, disallowUnrecognizedKeys: false)
class Course {
  Course({required this.id, required this.title, this.level = Level.beginner, this.startsAt});

  factory Course.fromJson(Map<String, dynamic> json) => _$CourseFromJson(json);
  Map<String, dynamic> toJson() => _$CourseToJson(this);

  final int id;
  @JsonKey(name: 'course_title')
  final String title;
  @JsonKey(unknownEnumValue: Level.beginner)
  final Level level;
  @JsonKey(includeIfNull: false)
  final DateTime? startsAt;

  @Deprecated('請改用 title')
  String get name => title;
}
// 檔案：bin/codegen_lab.dart
import 'dart:convert';

import 'package:codegen_lab/course.dart';
import 'package:json_annotation/json_annotation.dart';

void main() {
  final course = Course.fromJson({'id': 1, 'course_title': 'Dart', 'level': 'A'});
  print('§{course.title} §{course.level.name}');
  print(jsonEncode(course));
  print(Course.fromJson({'id': 2, 'course_title': 'Flutter', 'level': '未來新增的等級'}).level.name);
  try {
    Course.fromJson({'id': '一', 'course_title': 'Web'});
  } on CheckedFromJsonException catch (error) {
    print('欄位 §{error.key} 錯誤');
  }
}`,
    out: '$ dart run build_runner build\n$ ls lib\ncourse.dart\ncourse.g.dart\n$ dart run\nDart advanced\n{"id":1,"course_title":"Dart","level":"A"}\nbeginner\n欄位 id 錯誤',
    walk: ['第一次執行產生指令前，part 那一行會顯示錯誤，屬於正常情況。', 'JsonValue 決定 JSON 內容，因此 enum 可以自由改名。', 'unknownEnumValue 讓舊版程式遇到新選項時不會當機。', '開發期間執行 dart run build_runner watch，儲存檔案後會自動重新產生。'],
    traps: [['手動修改 .g.dart，下次產生後消失', '修改來源類別或 annotation。'], ['改了欄位卻忘記重新產生，JSON 少了新欄位', '以 watch 執行，並在 CI 產生後以 git diff --exit-code 檢查。']],
    task: ['寫一個 annotation：class RequiresRole，final String role，const 建構子 RequiresRole(this.role)；再以 @RequiresRole(\'teacher\') 標示函式 void deleteCourse() {}。', c`class RequiresRole {
  const RequiresRole(this.role);
  final String role;
}

@RequiresRole('teacher')
void deleteCourse() {}`, ['class RequiresRole', 'const RequiresRole(this.role)', 'final String role', "@RequiresRole('teacher')", 'void deleteCourse()'], 'annotation 的建構子必須是 const；它本身不會真的檢查權限。'],
    starter: '// TODO：建立 RequiresRole，並標示 deleteCourse\n',
    quiz: ['為什麼 Flutter 使用程式碼產生，而不是執行時反射？', ['反射會妨礙移除未使用的程式，讓 App 變大', '反射比較簡單', '產生的程式不需要編譯', 'annotation 會自動執行'], 0, '產生的是一般 Dart 程式，可正常最佳化與檢查。']
  },
  'type-project': {
    why: '這個專案以型別設計報名系統的核心，目標是「讓錯誤狀態無法建立」。例如空白的課程名稱、超過上限的名額、已取消卻又完成的報名，都不應該存在。\n\n使用的方法：value object 在建立時驗證，之後任何地方拿到都保證有效；extension type 區分不同編號；sealed class 表示結果的所有可能；集合對外唯讀；狀態變更一律透過方法並檢查規則。\n\n外部 JSON 與內部模型分開。DTO 負責解析與說明哪個欄位錯誤，成功後才轉成領域物件，因此核心程式不需要處理 null 與型別轉換。\n\n預期內的失敗（額滿、重複報名）以 sealed class 回傳，呼叫者必須處理；例外留給程式錯誤與外部故障。analysis_options.yaml 開啟 strict-casts、strict-inference 與 strict-raw-types，讓分析器找出隱藏的 dynamic。',
    code: c`extension type const CourseId(String value) {}
extension type const StudentId(String value) {}

final class CourseTitle._(final String value) {
  factory CourseTitle(String input) {
    final value = input.trim();
    if (value.isEmpty || value.length > 40) throw const FormatException('課程名稱需為 1 到 40 字');
    return CourseTitle._(value);
  }
}

sealed class EnrollResult {}
final class Enrolled(final int remaining) extends EnrollResult;
final class AlreadyEnrolled extends EnrollResult {}
final class CourseFull(final int capacity) extends EnrollResult;

final class Course {
  Course({required this.id, required this.title, required this.capacity}) {
    if (capacity < 1) throw const FormatException('名額至少為 1');
  }

  // 外部資料只在這裡檢查
  factory Course.fromJson(Object? json) => switch (json) {
    {'id': String id, 'title': String title, 'capacity': int capacity} when id.isNotEmpty =>
      Course(id: CourseId(id), title: CourseTitle(title), capacity: capacity),
    {'id': _, 'title': _, 'capacity': _} => throw const FormatException('課程欄位型別錯誤'),
    _ => throw const FormatException('課程缺少必要欄位'),
  };

  final CourseId id;
  final CourseTitle title;
  final int capacity;
  final Set<StudentId> _students = {};
  Set<StudentId> get students => Set.unmodifiable(_students);

  EnrollResult enroll(StudentId student) {
    if (_students.contains(student)) return AlreadyEnrolled();
    if (_students.length >= capacity) return CourseFull(capacity);
    _students.add(student);
    return Enrolled(capacity - _students.length);
  }
}

String message(EnrollResult result) => switch (result) {
  Enrolled(remaining: 0) => '報名成功，這是最後一個名額',
  Enrolled(:final remaining) => '報名成功，剩餘 $remaining 名',
  AlreadyEnrolled() => '你已經報名',
  CourseFull(:final capacity) => '名額 $capacity 人已滿',
};

void main() {
  final course = Course.fromJson({'id': 'dart', 'title': ' Dart 入門 ', 'capacity': 2});
  print(course.title.value);
  for (final name in ['amy', 'amy', 'bob', 'cat']) {
    print('$name：§{message(course.enroll(StudentId(name)))}');
  }
  print(course.students.length);

  for (final json in <Object?>[
    {'id': 'x', 'title': 'Web'},
    {'id': 'x', 'title': 'Web', 'capacity': '20'},
    {'id': 'x', 'title': '  ', 'capacity': 20},
    {'id': 'x', 'title': 'Web', 'capacity': 0},
  ]) {
    try {
      Course.fromJson(json);
    } on FormatException catch (error) {
      print(error.message);
    }
  }
}`,
    out: 'Dart 入門\namy：報名成功，剩餘 1 名\namy：你已經報名\nbob：報名成功，這是最後一個名額\ncat：名額 2 人已滿\n2\n課程缺少必要欄位\n課程欄位型別錯誤\n課程名稱需為 1 到 40 字\n名額至少為 1',
    walk: ['CourseTitle 只能透過會檢查的 factory 建立。', '先檢查重複再檢查額滿，已報名的人才會得到正確訊息。', '每種結果都有對應文字，新增結果時編譯器會提醒。', '多人同時報名時，最後仍需由資料庫的限制保證名額。'],
    traps: [['在每個畫面重複檢查名稱長度，規則逐漸不一致', '集中在 value object，其他地方直接信任。'], ['把資料庫模型、JSON 與領域物件寫成同一個類別', 'API 改名就影響全部。在邊界轉換。']],
    task: ['寫 final class Email：private 建構子 Email._(this.value)、final String value；factory Email(String input) 先 trim 並轉小寫，若不包含 \'@\' 則 throw const FormatException(\'信箱格式錯誤\')，否則回傳 Email._(text)。', c`final class Email {
  Email._(this.value);

  factory Email(String input) {
    final text = input.trim().toLowerCase();
    if (!text.contains('@')) throw const FormatException('信箱格式錯誤');
    return Email._(text);
  }

  final String value;
}`, ['Email._(this.value)', 'factory Email(String input)', '.trim().toLowerCase()', "text.contains('@')", "throw const FormatException('信箱格式錯誤')", 'return Email._(text)'], 'private 建構子讓外部只能透過 factory 建立。'],
    quiz: ['為什麼「額滿」以回傳值表示，而不是拋出例外？', ['它是預期內的結果，編譯器可要求呼叫者處理', '例外不能包含文字', '回傳值比較短', 'Dart 禁止自訂例外'], 0, 'sealed 結果會出現在型別中，不會被忽略。']
  }
};
