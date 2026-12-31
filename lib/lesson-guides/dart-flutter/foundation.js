import { code as c } from '../code.js';

export default {
  'sdk-project': {
    why: 'Dart 是程式語言，Flutter 是以 Dart 製作畫面的框架。安裝 Flutter SDK 時已經包含相同版本的 Dart，不要另外安裝一套，否則終端機可能執行到不同版本。\n\n每個專案都有 pubspec.yaml：name 是套件名稱，environment 限制可用的 SDK 版本，dependencies 是執行時需要的套件，dev_dependencies 只在開發時使用。pubspec.lock 記錄實際安裝的版本，應用程式要提交到 Git，團隊與 CI 才會相同。\n\n資料夾有固定用途：bin 放可執行程式，lib 放可重複使用的程式，test 放測試，lib/src 是不希望外部直接匯入的內容。\n\n日常會用到四個指令：dart format 統一排版、dart analyze 找出型別與寫法問題、dart test 執行測試、dart run 執行程式。提交前依序執行一次，就能避免多數問題。',
    code: c`# 檔案：pubspec.yaml
name: dart_lab
description: 第一個 Dart 專案
publish_to: none
environment:
  sdk: ^3.14.0
dev_dependencies:
  lints: ^6.0.0
  test: ^1.26.0
# 檔案：analysis_options.yaml
include: package:lints/recommended.yaml
// 檔案：lib/greeting.dart
/// 依名字產生問候語；沒有名字時使用「同學」。
String greeting(String name) {
  final trimmed = name.trim();
  return '你好，§{trimmed.isEmpty ? '同學' : trimmed}！';
}
// 檔案：bin/dart_lab.dart
import 'package:dart_lab/greeting.dart';

void main(List<String> arguments) {
  print(greeting(arguments.isEmpty ? '' : arguments.first));
}
// 檔案：test/greeting_test.dart
import 'package:dart_lab/greeting.dart';
import 'package:test/test.dart';

void main() {
  test('有名字時顯示名字', () => expect(greeting(' 小安 '), '你好，小安！'));
  test('沒有名字時使用同學', () => expect(greeting('  '), '你好，同學！'));
}`,
    out: '$ dart format --output=none --set-exit-if-changed .\nFormatted 3 files (0 changed)\n$ dart analyze\nNo issues found!\n$ dart test\nAll tests passed!\n$ dart run\n你好，同學！\n$ dart run dart_lab 小安\n你好，小安！',
    walk: ['先執行 dart create dart_lab 建立專案，再放入以上檔案，並以 dart pub get 安裝套件。', '^3.14.0 表示可使用 3.14.0 以上、4.0.0 以下的版本。', 'package:dart_lab/ 指向自己的 lib 資料夾，不需要計算相對路徑。', 'dart run 後面沒有名稱時，會執行與套件同名的檔案。', 'Flutter 專案改用 flutter create、flutter analyze、flutter test 與 flutter run。'],
    traps: [['另外安裝 Dart，出現「SDK version solving failed」', '執行 which dart 與 flutter --version 確認位置，並移除多餘的安裝。'], ['沒有提交 pubspec.lock，CI 得到不同版本而失敗', '應用程式一律提交；只有供他人使用的套件可以不提交。']],
    task: ['寫 pubspec.yaml：name 為 course_app，publish_to 為 none，environment 的 sdk 為 ^3.14.0，dependencies 加入 http: ^1.7.0，dev_dependencies 加入 test: ^1.26.0。', c`name: course_app
publish_to: none
environment:
  sdk: ^3.14.0
dependencies:
  http: ^1.7.0
dev_dependencies:
  test: ^1.26.0`, ['name: course_app', 'publish_to: none', 'sdk: ^3.14.0', 'dependencies:\n  http: ^1.7.0', 'dev_dependencies:\n  test: ^1.26.0'], 'YAML 以兩個空格表示階層。'],
    quiz: ['為什麼應用程式要提交 pubspec.lock？', ['讓所有人與 CI 安裝相同版本', '讓程式執行更快', 'Dart 沒有它就無法編譯', '保存使用者資料'], 0, 'pubspec.yaml 只有版本範圍，lock 才記錄確切版本。']
  },
  variables: {
    why: '變數是值的名稱。Dart 會從初始值推論型別，因此區域變數通常寫 var 或 final 就足夠；公開的欄位與函式則明確寫出型別，讓使用者容易閱讀。\n\nvar 可以重新指定，但型別固定。final 只能指定一次，值可以在執行時才決定，適合多數變數。const 是編譯時就已知的常數，例如固定上限；相同內容的 const 物件會共用同一份。\n\nfinal 只限制變數不能指向其他物件，不會讓清單內容變成不可變。const 清單則連內容也不能修改。\n\nlate 表示稍後才指定，或第一次讀取時才計算；太早讀取會拋出錯誤。dynamic 會關閉型別檢查，把錯誤延後到執行時，不確定型別時應使用 Object 並先檢查。',
    code: c`const maxStudents = 30; // 編譯時已知

void main() {
  var count = 1;
  count += 2;
  // count = '三'; // 編譯錯誤：型別已推論為 int

  final startedAt = DateTime(2026, 9, 1); // 執行時才建立，之後不能重新指定
  final names = ['小安'];
  names.add('小美'); // final 仍可修改內容
  print('$count/$maxStudents $names §{startedAt.year}');

  const levels = ['初級', '進階'];
  try {
    levels.add('專家');
  } on UnsupportedError {
    print('const 清單不能修改');
  }
  print(identical(const [1, 2], const [1, 2])); // 相同常數共用一份

  late final report = createReport(); // 第一次使用時才執行
  print('尚未建立報表');
  print(report);
  print(report);

  Object value = 42;
  if (value is int) print(value.isEven); // 檢查後自動視為 int
  dynamic unsafe = '文字';
  try {
    print(unsafe.isEven);
  } on NoSuchMethodError {
    print('dynamic 到執行時才發現錯誤');
  }
}

String createReport() {
  print('建立中');
  return '共 3 筆';
}`,
    out: '3/30 [小安, 小美] 2026\nconst 清單不能修改\ntrue\n尚未建立報表\n建立中\n共 3 筆\n共 3 筆\ntrue\ndynamic 到執行時才發現錯誤',
    walk: ['預設使用 final，確實需要改變時才使用 var。', 'late final 的內容只建立一次，第二次直接使用結果。', 'is 檢查成立後，在該範圍內不必再轉型。', '名稱使用小駝峰，常數也是 maxStudents，不使用全大寫。'],
    traps: [['以為 final 清單不能修改，資料被其他程式改變', '對外提供 List.unmodifiable 或 const 清單。'], ['大量使用 late 避開錯誤，執行時出現 LateInitializationError', '在宣告或建構子中初始化；可能沒有值時使用可空型別。']],
    task: ['寫 String summary(String course, int done)：以 const total = 10，並以 final 建立變數 percent 為 done * 100 ~/ total；回傳字串「$course：$percent%」。', c`String summary(String course, int done) {
  const total = 10;
  final percent = done * 100 ~/ total;
  return '$course：$percent%';
}`, ['const total = 10', 'final percent = done * 100 ~/ total', "return '$course：$percent%'"], '~/ 是整數除法，會捨去小數。'],
    quiz: ['final 與 const 最大的差別是什麼？', ['const 必須在編譯時就能確定', 'final 可以重複指定', 'const 只能用於文字', '兩者完全相同'], 0, 'final 的值可在執行時決定，例如目前時間。']
  },
  'numbers-strings': {
    why: 'Dart 的數字分為 int 與 double，共同的父型別是 num。/ 一定得到 double，~/ 是整數除法，% 取餘數。double 以二進位保存，0.1 + 0.2 不會剛好等於 0.3，因此金額以最小單位的整數保存，只有顯示時才換算。\n\n文字轉數字可能失敗：int.parse 會拋出例外，int.tryParse 則回傳 null，處理使用者輸入時使用後者。\n\n字串不可變，方法都會回傳新字串。插入單一變數使用 $name，運算式使用 ${...}。r 開頭的原始字串不處理跳脫字元，三引號可以跨行。\n\nlength 計算的是 UTF-16 單位，不是看到的字數：一個表情符號可能是 2 個以上。需要限制字數或擷取前幾個字時，使用 characters 套件；反覆串接大量文字則使用 StringBuffer。',
    code: c`import 'package:characters/characters.dart';

void main() {
  print('§{7 / 2} §{7 ~/ 2} §{7 % 2} §{-7 ~/ 2} §{-7 % 2}');
  print('§{0.1 + 0.2 == 0.3} §{(0.1 + 0.2 - 0.3).abs() < 1e-9}');

  const priceInCents = 1999; // 19.99 元
  final total = priceInCents * 3;
  print('§{total ~/ 100}.§{(total % 100).toString().padLeft(2, '0')} 元');
  print('§{3.14159.toStringAsFixed(2)} §{2.5.round()} §{12.clamp(0, 10)}');

  for (final text in ['42', ' 42 ', '4.2', '四']) {
    print('"$text" → §{int.tryParse(text)}');
  }

  const title = 'Dart 教學👨‍👩‍👧';
  print('length=§{title.length}，看到的字數=§{title.characters.length}');
  print(title.characters.skip(5).take(3).toString());
  print(r'原始字串 C:\new\$name');
  print('''
第一行
  第二行''');

  final csv = '小安, 90 ,,小美';
  print(csv.split(',').map((part) => part.trim()).where((part) => part.isNotEmpty).toList());
  print('第 7 課'.replaceAll(RegExp(r'\d+'), 'N'));
  final buffer = StringBuffer();
  for (var i = 1; i <= 3; i++) {
    buffer.write('$i.');
  }
  print(buffer.toString().compareTo('1.2.4.') < 0);
}`,
    out: '3.5 3 1 -3 1\nfalse true\n59.97 元\n3.14 3 10\n"42" → 42\n" 42 " → 42\n"4.2" → null\n"四" → null\nlength=15，看到的字數=8\n教學👨‍👩‍👧\n原始字串 C:\\new\\$name\n第一行\n  第二行\n[小安, 90, 小美]\n第 N 課\ntrue',
    walk: ['整數除法朝 0 捨去，% 的結果則一定不是負數。', '比較小數時檢查差距是否夠小，不要使用 ==。', '一家人的表情由多個字元組成，characters 才會視為一個字。', 'int.tryParse 會忽略前後空白，但不接受小數。'],
    traps: [['以 substring 擷取含表情符號的名稱，出現亂碼', '改用 name.characters.take(10).toString()。'], ['以 double 累加金額，結帳時差一分', '以分或元的整數計算，或使用 decimal 套件。']],
    task: ['寫 String formatCents(int cents)：回傳元與兩位小數，例如 1999 得到 "19.99"、5 得到 "0.05"。使用 ~/、% 與 padLeft(2, \'0\')。', c`String formatCents(int cents) {
  final yuan = cents ~/ 100;
  final rest = (cents % 100).toString().padLeft(2, '0');
  return '$yuan.$rest';
}`, ['cents ~/ 100', 'cents % 100', "padLeft(2, '0')"], '先分成整數與餘數，再補 0。'],
    quiz: ['為什麼 "👍".length 不是 1？', ['length 計算 UTF-16 單位，表情符號需要兩個以上', '表情符號是圖片', 'Dart 不支援表情符號', '字串前後有空白'], 0, '需要看到的字數時使用 characters。']
  },
  'booleans-flow': {
    why: '條件必須是 bool，Dart 不會把 0、空字串或 null 當成 false，因此要明確寫出 text.isEmpty 或 value == null。&& 與 || 會短路，左邊已能決定結果時不執行右邊。\n\nif 適合少量條件；依同一個值分支時使用 switch。switch 運算式會回傳結果，可搭配關係模式 >= 90、|| 合併、when 附加條件，以及 _ 表示其他情況。由上往下比對，第一個符合的生效。\n\n對 enum 與 sealed class，編譯器會檢查是否處理所有情況。這時不要寫 _，日後新增狀態才會得到提醒。\n\nfor-in 逐一讀取，for 需要索引時使用，while 適合次數未知的情況。break 離開迴圈，continue 跳到下一輪。遇到不合條件的情況先 return，可以減少巢狀。',
    code: c`enum Status { draft, published, archived }

String grade(int score) => switch (score) {
  < 0 || > 100 => '分數錯誤',
  >= 90 => '優等',
  >= 60 => '及格',
  _ => '再加油',
};

// 處理全部狀態時不寫 _，新增狀態時編譯器會提醒
String label(Status status) => switch (status) {
  .draft => '草稿',
  .published => '已發布',
  .archived => '已封存',
};

String access({required bool loggedIn, required int age}) {
  if (!loggedIn) return '請先登入'; // 先排除不符合的情況
  if (age < 13) return '需要家長同意';
  return '可以進入';
}

String route(List<String> parts) => switch (parts) {
  [] => '首頁',
  ['courses'] => '課程列表',
  ['courses', final id] when int.tryParse(id) != null => '課程 $id',
  ['search', ...final words] => '搜尋 §{words.join('+')}',
  _ => '找不到',
};

void main() {
  print([101, 90, 60, 59].map(grade).toList());
  print(Status.values.map(label).toList());
  print(access(loggedIn: true, age: 12));
  for (final path in ['', 'courses', 'courses/7', 'courses/x', 'search/dart/ui']) {
    print('/$path → §{route(path.split('/').where((part) => part.isNotEmpty).toList())}');
  }

  final found = <int>[];
  for (var number = 1; ; number++) {
    if (number.isOdd) continue;
    if (found.length == 3) break;
    found.add(number);
  }
  print(found);

  print([welcome(null), welcome(''), welcome('小安')]);
}

// 左邊不成立時，不會讀取右邊的 isNotEmpty
String welcome(String? name) => name != null && name.isNotEmpty ? '歡迎 $name' : '沒有名字';`,
    out: '[分數錯誤, 優等, 及格, 再加油]\n[草稿, 已發布, 已封存]\n需要家長同意\n/ → 首頁\n/courses → 課程列表\n/courses/7 → 課程 7\n/courses/x → 找不到\n/search/dart/ui → 搜尋 dart+ui\n[2, 4, 6]\n[沒有名字, 沒有名字, 歡迎 小安]',
    walk: ['分支順序很重要：>= 60 放在 >= 90 前面，90 分就會得到及格。', '.draft 是點縮寫，型別已知時可省略 Status。', '清單模式同時檢查長度與內容，並取出需要的部分。', 'when 不成立時會繼續比對下一個分支。'],
    traps: [['在 enum 的 switch 寫 _，新增狀態後顯示錯誤文字', '列出全部狀態，讓編譯器找出遺漏。'], ['寫 if (items.length) 而無法編譯', '條件必須是 bool，改寫 items.isNotEmpty。']],
    task: ['寫 String shipping(int total)，以 switch 運算式回傳：小於等於 0 為「無效」，大於等於 1000 為「免運」，其他為「運費 60」。', c`String shipping(int total) => switch (total) {
  <= 0 => '無效',
  >= 1000 => '免運',
  _ => '運費 60',
};`, ['switch (total)', "<= 0 => '無效'", ">= 1000 => '免運'", "_ => '運費 60'"], '分支之間使用逗號，最後以 }; 結束。'],
    starter: "String shipping(int total) {\n  // TODO：以 switch 運算式回傳結果\n  return '';\n}\n",
    quiz: ['對 enum 使用 switch 時，為什麼不要隨意加上 _？', ['新增狀態時，編譯器就不會提醒遺漏', '會變慢', 'enum 不支援 _', '會重複執行'], 0, '列出所有情況，才能得到完整性檢查。']
  },
  collections: {
    why: 'List 依順序保存且允許重複；Set 內容不重複，適合快速判斷是否存在；Map 以鍵找到值。先想清楚最常做的操作，再決定型別。\n\nDart 可在集合中直接使用 if、for 與展開 ...，這在 Flutter 組合畫面時非常常用。...? 會略過 null；?item 只在不是 null 時加入。\n\nmap[key] 找不到時回傳 null，因此型別一定可空；累計時可使用 update 搭配 ifAbsent。\n\n修改集合時要注意：巡覽途中新增或刪除會拋出 ConcurrentModificationError，應使用 removeWhere 或建立新清單。[...items] 只複製外層，裡面的物件仍是同一個。對外提供資料時使用 List.unmodifiable，避免被任意修改。兩個內容相同的 List 以 == 比較仍是 false，需使用 collection 套件的 ListEquality 等工具。',
    code: c`import 'package:collection/collection.dart';

void main() {
  final scores = <String, int>{'小安': 92, '小美': 58};
  scores['小傑'] = 75;
  scores.update('小美', (value) => value + 5);
  scores.update('小華', (value) => value + 1, ifAbsent: () => 40);
  print('$scores §{scores['不存在']}');

  final passed = [
    for (final MapEntry(:key, :value) in scores.entries)
      if (value >= 60) key,
  ];
  print(passed);

  const isTeacher = true;
  List<String>? extra;
  String? nickname;
  final menu = ['首頁', if (isTeacher) '成績管理', ...?extra, ?nickname, '設定'];
  print(menu);

  final visited = ['dart', 'flutter', 'dart'];
  final mine = {...visited}; // 去除重複
  final yours = {'flutter', 'web'};
  print('§{mine.length} §{mine.intersection(yours)} §{mine.union(yours)} §{mine.difference(yours)}');

  final numbers = [5, 3, 8, 1];
  final sorted = [...numbers]..sort((a, b) => b.compareTo(a)); // 複製後再排序，不改變原資料
  print('$numbers $sorted');
  numbers.removeWhere((number) => number < 4);
  print('$numbers §{numbers.firstWhereOrNull((number) => number > 100)}');

  final words = ['ui', 'app', 'web', 'state'];
  print(groupBy(words, (word) => word.length));

  print('§{[1, 2] == [1, 2]} §{const ListEquality<int>().equals([1, 2], [1, 2])}');
  final view = List<int>.unmodifiable(numbers);
  try {
    view.add(1);
  } on UnsupportedError {
    print('只能讀取');
  }
  try {
    for (final number in numbers) {
      numbers.add(number);
    }
  } on ConcurrentModificationError {
    print('巡覽時不可修改');
  }
}`,
    out: '{小安: 92, 小美: 63, 小傑: 75, 小華: 40} null\n[小安, 小美, 小傑]\n[首頁, 成績管理, 設定]\n2 {flutter} {dart, flutter, web} {dart}\n[5, 3, 8, 1] [8, 5, 3, 1]\n[5, 8] null\n{2: [ui], 3: [app, web], 5: [state]}\nfalse true\n只能讀取\n巡覽時不可修改',
    walk: ['Map 預設依加入順序保存，因此輸出順序固定。', '..sort 是串接語法，執行 sort 後仍回傳清單本身。', '空的 {} 會被視為 Map，建立空集合要寫 <String>{}。', 'firstWhereOrNull 來自 collection 套件，找不到時回傳 null。'],
    traps: [['使用 scores[name]! 取得成績，名字不存在時當機', '以 scores[name] ?? 0 提供預設值，或先檢查 null。'], ['以 List.contains 反覆檢查大量資料，速度很慢', '先轉成 Set，查詢時間就不會隨資料量增加。']],
    task: ['寫 Map<String, int> countWords(List<String> words)：建立空的 counts，逐一以 counts.update(word, (value) => value + 1, ifAbsent: () => 1) 累計後回傳。', c`Map<String, int> countWords(List<String> words) {
  final counts = <String, int>{};
  for (final word in words) {
    counts.update(word, (value) => value + 1, ifAbsent: () => 1);
  }
  return counts;
}`, ['<String, int>{}', 'for (final word in words)', 'counts.update(word', 'ifAbsent: () => 1', 'return counts'], '第一次出現時由 ifAbsent 提供初始值。'],
    quiz: ['需要經常判斷某個編號是否已選取，最適合使用什麼？', ['Set', 'List', 'String', 'double'], 0, 'Set 查詢速度快，也能避免重複。']
  },
  functions: {
    why: '函式把一段工作命名，方便重複使用與測試。名稱使用動詞，參數與回傳型別明確寫出；只有一個運算式時可用 => 簡寫。\n\n參數有兩種：位置參數依順序傳入，適合一兩個意義明顯的值；具名參數寫在 { }，呼叫時要寫名稱，適合數量較多或多個相同型別。具名參數預設可省略，必填時加上 required，選填時提供預設值或使用可空型別。Flutter 的 Widget 幾乎都使用具名參數。\n\n函式也是值，可以存入變數、當成參數或回傳。直接寫函式名稱而不加括號稱為 tear-off，例如 map(int.parse)。閉包會記住外層變數，每次呼叫外層函式都會得到獨立的變數。\n\n純函式只依輸入計算結果，不修改外部資料，最容易測試。typedef 可替複雜的函式型別命名。',
    code: c`typedef Discount = double Function(double price);

double total({required double price, int count = 1, Discount? discount}) {
  final subtotal = price * count;
  return discount?.call(subtotal) ?? subtotal;
}

double half(double price) => price / 2;

// 回傳函式；每次呼叫都有自己的 count
int Function() createCounter([int start = 0]) {
  var count = start;
  return () => ++count;
}

List<R> mapAll<T, R>(List<T> items, R Function(T item) convert) => [for (final item in items) convert(item)];

int factorial(int n) {
  if (n < 0) throw ArgumentError.value(n, 'n', '不可為負數');
  return n <= 1 ? 1 : n * factorial(n - 1);
}

void main() {
  print(total(price: 100));
  print(total(price: 100, count: 3, discount: half));
  print(total(count: 2, price: 100, discount: (price) => price - 20));

  final first = createCounter();
  final second = createCounter(10);
  print([first(), first(), second(), first()]);

  print(mapAll(['1', '2'], int.parse)); // 直接傳入函式
  final actions = [for (var i = 0; i < 3; i++) () => i * 10];
  print(actions.map((action) => action()).toList());

  String indent(String text) => '  $text'; // 區域函式
  print(indent('縮排'));

  print(factorial(5));
  try {
    factorial(-1);
  } on ArgumentError catch (error) {
    print(error.message);
  }
}`,
    out: '100.0\n150.0\n180.0\n[1, 2, 11, 3]\n[1, 2]\n[0, 10, 20]\n  縮排\n120\n不可為負數',
    walk: ['discount?.call(subtotal) 在沒有折扣時得到 null，再以 ?? 使用原價。', 'first 與 second 各自記住不同的 count。', 'Dart 的 for 每一輪都有新的 i，因此閉包不會全部得到最後一個值。', '具名參數可依任意順序傳入。'],
    traps: [['寫 onPressed: save()，畫面一建立就執行', '傳入函式本身 onPressed: save，或 () => save(id)。'], ['多個 bool 位置參數，例如 create(true, false)', '改為具名參數，呼叫處才看得懂。']],
    task: ['寫 String fullName({required String first, String? last})：last 為 null 時只回傳 first，否則回傳「$first $last」。', c`String fullName({required String first, String? last}) {
  if (last == null) return first;
  return '$first $last';
}`, ['{required String first, String? last}', 'if (last == null) return first', "return '$first $last'"], '選填且沒有預設值的參數要使用可空型別。'],
    quiz: ['items.map(int.parse) 中，為什麼 int.parse 沒有括號？', ['傳入函式本身，由 map 逐一呼叫', '忘記寫也能執行', 'int.parse 不是函式', '會先執行一次'], 0, '加上括號就會立即呼叫，而且缺少參數。']
  },
  iterables: {
    why: 'Iterable 是可以逐一讀取的序列，List 與 Set 都是 Iterable。map、where、take 等方法是惰性的：只描述步驟，直到 for、toList、first 等操作才開始計算，而且只計算需要的部分。\n\n惰性的好處是不建立中間清單，也能處理無限序列；代價是每次讀取都會重新計算。結果要重複使用時，以 toList 保存。\n\n常用方法：where 篩選、map 轉換、expand 攤平、fold 從初始值累計、any 與 every 檢查條件。reduce 不接受空序列，因此資料可能為空時使用 fold；first 也會在空序列時拋出錯誤。\n\nsync* 函式以 yield 逐一產生值，yield* 接續另一個序列，適合分頁、樹狀資料與產生規律數列。不要在 map 中執行有副作用的工作，因為可能沒有執行，也可能執行多次。',
    code: c`import 'dart:math';

Iterable<int> naturals() sync* {
  for (var number = 1; ; number++) {
    yield number; // 需要時才產生下一個
  }
}

Iterable<List<T>> chunk<T>(List<T> items, int size) sync* {
  for (var start = 0; start < items.length; start += size) {
    yield items.sublist(start, min(start + size, items.length));
  }
}

class Folder(final String name, [final List<Folder> children = const []]) {
  Iterable<String> walk() sync* {
    yield name;
    for (final child in children) {
      yield* child.walk();
    }
  }
}

void main() {
  var calls = 0;
  final doubled = [1, 2, 3, 4].map((number) {
    calls++;
    return number * 2;
  });
  print('建立後 $calls 次');
  print('§{doubled.first}，$calls 次');
  doubled.toList();
  doubled.toList();
  print('讀取兩次後 $calls 次');

  print(naturals().where((n) => n % 7 == 0).map((n) => n * n).take(3).toList());
  print(chunk(['a', 'b', 'c', 'd', 'e'], 2).toList());
  print(Folder('lib', [Folder('ui', [Folder('home')]), Folder('data')]).walk().join(' > '));

  final orders = [(name: '書', price: 300), (name: '筆', price: 20)];
  print(orders.fold<int>(0, (sum, order) => sum + order.price));
  print(orders.expand((order) => [order.name, '§{order.price}']).toList());
  print('§{orders.any((order) => order.price > 100)} §{orders.every((order) => order.price > 100)}');

  const empty = <int>[];
  print('§{empty.fold(0, max)} §{empty.firstOrNull}');
  try {
    empty.reduce(max);
  } on StateError catch (error) {
    print(error.message);
  }
  print(['a', 'b'].indexed.map((item) => '§{item.$1}:§{item.$2}').toList());
}`,
    out: '建立後 0 次\n2，1 次\n讀取兩次後 9 次\n[49, 196, 441]\n[[a, b], [c, d], [e]]\nlib > ui > home > data\n320\n[書, 300, 筆, 20]\ntrue false\n0 null\nNo element\n[0:a, 1:b]',
    walk: ['first 只計算第一個元素，之後兩次 toList 各計算四個。', 'naturals 沒有終點，take(3) 取得足夠結果就停止。', 'yield* 把子資料夾的內容接續輸出。', 'indexed 同時提供索引與內容。'],
    traps: [['寫 items.map((item) => save(item)); 卻沒有儲存', '沒有人讀取，因此沒有執行。改用 for 迴圈。'], ['對空清單使用 reduce 或 first', '使用 fold 或 firstOrNull，並處理沒有資料的情況。']],
    task: ['寫 int totalMinutes(List<int> minutes)：以 where 保留大於 0 的值，再以 fold 從 0 開始加總並回傳。', c`int totalMinutes(List<int> minutes) {
  return minutes
      .where((value) => value > 0)
      .fold(0, (sum, value) => sum + value);
}`, ['.where((value) => value > 0)', '.fold(0, (sum, value) => sum + value)'], 'fold 的第一個參數是初始值，空清單就會得到它。'],
    quiz: ['對同一個 map 結果呼叫兩次 toList，會發生什麼事？', ['轉換函式會重新執行一次', '第二次得到空清單', '第二次直接使用快取', '拋出例外'], 0, '惰性序列不保存結果，每次讀取都會重算。']
  },
  'records-patterns': {
    why: 'Record 把幾個值組成一組，不需要另外建立類別。位置欄位以 $1、$2 讀取，具名欄位以名稱讀取。內容相同的 record 相等，也能作為 Map 的鍵。\n\n最常見的用途是讓函式回傳多個值，再以解構取出：final (name, score) = load()。具名欄位可寫 final (:name, :score)，變數名稱與欄位相同。\n\nPattern 用來檢查結構並同時取出內容，可用於 switch、if-case、for 與變數宣告，也能比對 List、Map 與物件。處理 JSON 時特別有用：型別與必要欄位一次檢查，不符合就進入錯誤分支。\n\nRecord 適合範圍小、短期使用的資料。需要驗證、方法，或會在許多地方傳遞的概念，應建立 class，意義較清楚，日後修改也較容易。',
    code: c`(String, int) loadUser() => ('小安', 15);

({int min, int max}) range(List<int> values) {
  final sorted = [...values]..sort();
  return (min: sorted.first, max: sorted.last);
}

// 一次檢查 JSON 的結構與型別
String describe(Object? json) => switch (json) {
  {'type': 'course', 'title': String title, 'minutes': int minutes} when minutes > 0 => '$title（$minutes 分鐘）',
  {'type': 'quiz', 'questions': List(length: final count)} => '測驗 $count 題',
  {'type': final type} => '不支援或格式錯誤：$type',
  _ => '不是課程資料',
};

class Point(final int x, final int y);

String locate(Point point) => switch (point) {
  Point(x: 0, y: 0) => '原點',
  Point(x: 0) => 'Y 軸',
  Point(:final x, :final y) when x == y => '對角線 $x',
  Point(:final x, :final y) => '($x, $y)',
};

void main() {
  final (name, age) = loadUser();
  print('$name $age');
  final (:min, :max) = range([7, 3, 9]);
  print('$min–$max');

  var (left, right) = (1, 2);
  (left, right) = (right, left); // 交換
  print('$left $right');

  final seats = {(1, 2): '小安', (3, 4): '小美'};
  print('§{seats[(1, 2)]} §{(1, 'a') == (1, 'a')}');

  final [first, ..., last] = [10, 20, 30, 40];
  print('$first $last');

  print(describe({'type': 'course', 'title': 'Dart', 'minutes': 30}));
  print(describe({'type': 'course', 'title': 'Dart', 'minutes': '30'}));
  print(describe({'type': 'quiz', 'questions': [1, 2, 3]}));
  print(describe('文字'));

  if ({'user': {'email': 'amy@example.com'}} case {'user': {'email': String email}}) print(email);
  print([Point(0, 0), Point(0, 5), Point(2, 2), Point(1, 3)].map(locate).toList());
}`,
    out: '小安 15\n3–9\n2 1\n小安 true\n10 40\nDart（30 分鐘）\n不支援或格式錯誤：course\n測驗 3 題\n不是課程資料\namy@example.com\n[原點, Y 軸, 對角線 2, (1, 3)]',
    walk: ['Map 模式只檢查寫出的鍵，其他欄位不影響結果。', 'minutes 是文字時不符合 int，因此落到下一個分支。', ':final x 是 x: final x 的簡寫。', '解構宣告的形狀若不符合，會在執行時拋出 StateError；外部資料應使用 switch 或 if-case。'],
    traps: [['以 (String, String, String) 表示地址，順序放錯也能編譯', '使用具名欄位或 class。'], ['直接寫 final {"id": id} = json，資料缺少欄位時當機', '以 if-case 或 switch 處理不符合的情況。']],
    task: ['寫 String? readTitle(Object? json)：以 if (json case {\'title\': String title}) 成功時回傳 title，否則回傳 null。', c`String? readTitle(Object? json) {
  if (json case {'title': String title}) {
    return title;
  }
  return null;
}`, ["if (json case {'title': String title})", 'return title', 'return null'], '模式同時檢查是否為 Map、是否有 title，以及型別。'],
    quiz: ['什麼情況應該以 class 取代 record？', ['需要驗證規則、方法，或在許多地方使用', '只在一個函式內暫時使用', '想回傳兩個值', '想當成 Map 的鍵'], 0, 'class 的名稱與規則讓意義更清楚。']
  },
  exceptions: {
    why: '錯誤分為兩類。Exception 代表執行時可能發生、呼叫者可以處理的情況，例如網路中斷或格式不正確；Error 代表程式寫錯，例如索引超出範圍，應該修正程式，而不是捕捉後繼續。\n\n以 on 型別 catch 只捕捉能處理的種類，其他讓它往上傳遞。catch 的第二個參數是 stack trace，記錄問題時一併保存。需要記錄後再往上傳遞時使用 rethrow，它會保留原來的位置；throw error 則會遺失。\n\nfinally 無論成功或失敗都會執行，用來關閉檔案與連線。\n\n在邊界把底層錯誤轉換成對使用者有意義的錯誤，例如把 FormatException 轉成「第 3 行格式錯誤」。使用者看到簡短說明，詳細內容寫入日誌，並避免包含密碼與個資。',
    code: c`class ImportException(final int line, final String message, [final Object? cause]) implements Exception {
  @override
  String toString() => '第 $line 行：$message';
}

int parseScore(String text) {
  final score = int.parse(text); // 可能拋出 FormatException
  if (score < 0 || score > 100) throw RangeError.range(score, 0, 100, 'score');
  return score;
}

List<int> importScores(List<String> lines) {
  final scores = <int>[];
  for (final (index, line) in lines.indexed) {
    try {
      scores.add(parseScore(line));
    } on FormatException catch (error) {
      throw ImportException(index + 1, '「§{error.source}」不是數字', error); // 轉成有意義的錯誤
    }
  }
  return scores;
}

String run(List<String> lines) {
  print('開啟檔案');
  try {
    return '平均 §{importScores(lines).fold(0, (a, b) => a + b) / lines.length}';
  } on ImportException catch (error) {
    return '匯入失敗，$error（原因：§{error.cause.runtimeType}）';
  } finally {
    print('關閉檔案');
  }
}

void audit(void Function() action) {
  try {
    action();
  } catch (error, stack) {
    print('記錄 §{error.runtimeType}，有堆疊：§{stack.toString().isNotEmpty}');
    rethrow; // 保留原來發生的位置
  }
}

void main() {
  print(run(['80', '90']));
  print(run(['80', '九十']));

  try {
    audit(() => importScores(['150']));
  } on RangeError catch (error) {
    print('程式沒有先檢查範圍：§{error.invalidValue}');
  }
}`,
    out: '開啟檔案\n關閉檔案\n平均 85.0\n開啟檔案\n關閉檔案\n匯入失敗，第 2 行：「九十」不是數字（原因：FormatException）\n記錄 RangeError，有堆疊：true\n程式沒有先檢查範圍：150',
    walk: ['return 之前仍會先執行 finally。', 'ImportException 保留原始錯誤，方便記錄與除錯。', '只捕捉 FormatException，RangeError 不會被誤認為格式問題。', 'on 後面不寫型別而只寫 catch，會捕捉所有內容，只適合用在記錄後 rethrow 或程式最外層。'],
    traps: [['寫 catch (e) {}，資料沒有儲存卻沒有任何提示', '至少記錄並告訴使用者；無法處理就不要捕捉。'], ['在 finally 中使用 return', '會蓋掉原本的例外與回傳值。finally 只做清理。']],
    task: ['寫 int parseAge(String text)：以 try 回傳 int.parse(text)；on FormatException 時 throw ArgumentError.value(text, \'text\', \'請輸入整數\')。', c`int parseAge(String text) {
  try {
    return int.parse(text);
  } on FormatException {
    throw ArgumentError.value(text, 'text', '請輸入整數');
  }
}`, ['try {', 'return int.parse(text)', 'on FormatException', "throw ArgumentError.value(text, 'text', '請輸入整數')"], '不需要使用例外物件時，可以省略 catch。'],
    quiz: ['記錄錯誤後要往上傳遞，為什麼使用 rethrow？', ['保留原本的 stack trace', '執行較快', '可以隱藏錯誤', 'throw 不能放在 catch'], 0, 'throw error 會把目前位置當成新的來源。']
  },
  'foundation-project': {
    why: '這個專案製作命令列成績分析器，整合變數、集合、函式、模式與例外處理。輸入 CSV，輸出平均、最高分與各等第人數。\n\n先決定行為再寫程式：沒有提供檔案時顯示用法；格式錯誤時列出所有有問題的行，而不是遇到第一個就停止；正確時輸出報告。結束代碼 0 表示成功，1 表示資料錯誤，2 表示用法錯誤，其他程式才能判斷結果。\n\n把解析、計算與輸入輸出分開。parse 與 Report 只處理文字與數字，不讀取檔案，因此可以快速測試；main 只負責檔案與顯示。\n\n成功的輸出寫到 stdout，錯誤寫到 stderr，使用者才能把報告導向檔案。真正的 CSV 可能包含引號與換行，正式專案改用 csv 套件，不要自行切割。',
    code: c`import 'dart:io';

class Student(final String name, final int score);

typedef ParseResult = ({List<Student> students, List<String> errors});

ParseResult parse(List<String> lines) {
  final students = <Student>[];
  final errors = <String>[];
  for (final (index, line) in lines.indexed.skip(1)) {
    if (line.trim().isEmpty) continue;
    switch (line.split(',').map((cell) => cell.trim()).toList()) {
      case [final name, final text] when name.isNotEmpty:
        final score = int.tryParse(text);
        if (score != null && score >= 0 && score <= 100) {
          students.add(Student(name, score));
        } else {
          errors.add('第 §{index + 1} 行：分數「$text」必須是 0 到 100');
        }
      default:
        errors.add('第 §{index + 1} 行：需要姓名與分數兩欄');
    }
  }
  return (students: students, errors: errors);
}

class Report(final List<Student> students) {
  double get average => students.fold(0, (sum, student) => sum + student.score) / students.length;

  List<String> get best {
    final highest = students.map((student) => student.score).reduce((a, b) => a > b ? a : b);
    return [for (final student in students) if (student.score == highest) student.name];
  }

  Map<String, int> get grades {
    final counts = {'優等': 0, '及格': 0, '再加油': 0};
    for (final student in students) {
      final grade = switch (student.score) { >= 90 => '優等', >= 60 => '及格', _ => '再加油' };
      counts[grade] = counts[grade]! + 1;
    }
    return counts;
  }
}

Future<int> run(List<String> arguments, StringSink output, StringSink errors) async {
  if (arguments case [final path]) {
    final file = File(path);
    if (!await file.exists()) {
      errors.writeln('找不到檔案 §{file.uri.pathSegments.last}');
      return 2;
    }
    final result = parse(await file.readAsLines());
    if (result.errors.isNotEmpty) {
      result.errors.forEach(errors.writeln);
      return 1;
    }
    if (result.students.isEmpty) {
      errors.writeln('沒有成績資料');
      return 1;
    }
    final report = Report(result.students);
    output.writeln('§{result.students.length} 人，平均 §{report.average.toStringAsFixed(1)}，最高 §{report.best.join('、')}');
    report.grades.forEach((grade, count) => output.writeln('$grade §{'█' * count} $count'));
    return 0;
  }
  errors.writeln('用法：dart run bin/grade_report.dart <成績.csv>');
  return 2;
}

Future<void> main(List<String> arguments) async {
  if (arguments.isNotEmpty) {
    exitCode = await run(arguments, stdout, stderr);
    return;
  }
  final folder = await Directory.systemTemp.createTemp('grades-'); // 沒有參數時示範四種情況
  try {
    final good = File('§{folder.path}/good.csv')..writeAsStringSync('姓名,分數\n小安,92\n小美,58\n小傑,92\n');
    final wrong = File('§{folder.path}/wrong.csv')..writeAsStringSync('姓名,分數\n小安,九十\n小美\n小傑,120\n');
    for (final arguments in [[good.path], [wrong.path], ['none.csv'], <String>[]]) {
      print('結束代碼 §{await run(arguments, stdout, stdout)}');
    }
  } finally {
    await folder.delete(recursive: true);
  }
}`,
    out: '3 人，平均 80.7，最高 小安、小傑\n優等 ██ 2\n及格  0\n再加油 █ 1\n結束代碼 0\n第 2 行：分數「九十」必須是 0 到 100\n第 3 行：需要姓名與分數兩欄\n第 4 行：分數「120」必須是 0 到 100\n結束代碼 1\n找不到檔案 none.csv\n結束代碼 2\n用法：dart run bin/grade_report.dart <成績.csv>\n結束代碼 2',
    walk: ['一次列出三個錯誤，使用者不必反覆修正再執行。', '同分時列出所有最高分的學生。', 'run 接收輸出目標，測試時可傳入 StringBuffer。', '設定 exitCode 而不是呼叫 exit()，尚未完成的輸出才不會遺失。'],
    traps: [['略過錯誤的行並照常計算，平均值不正確卻沒有人發現', '停止並列出問題，或明確顯示略過的筆數。'], ['沒有檢查空資料，平均值出現 NaN', '計算前先確認至少有一筆。']],
    task: ['寫 double? average(List<int> scores)：清單為空時回傳 null；否則以 fold 加總後除以 scores.length。', c`double? average(List<int> scores) {
  if (scores.isEmpty) return null;
  return scores.fold(0, (sum, score) => sum + score) / scores.length;
}`, ['if (scores.isEmpty) return null', '.fold(0, (sum, score) => sum + score)', '/ scores.length'], '先處理空清單，避免除以 0。'],
    quiz: ['為什麼要把 parse 與讀取檔案分開？', ['不必準備檔案就能測試各種資料', '讓檔案變小', 'Dart 規定要分開', '避免使用集合'], 0, '純計算的函式最容易測試與重複使用。']
  }
};
