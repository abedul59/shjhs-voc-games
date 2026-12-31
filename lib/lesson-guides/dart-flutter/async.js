import { code as c } from '../code.js';

export default {
  'event-loop': {
    why: 'Dart 的程式在 isolate 中執行，一個 isolate 同一時間只做一件事。它有兩個佇列：microtask 佇列與事件佇列。同步程式全部執行完後，先清空所有 microtask，再取出一個事件執行，如此反覆。\n\n計時器、點擊、網路與檔案完成的通知都是事件；await 之後的程式與 scheduleMicrotask 則以 microtask 執行。\n\nasync 不會讓工作移到背景。函式在第一個 await 之前仍是同步執行；大量計算即使寫成 async，仍會占住整個 isolate。Flutter 需要在約 16 毫秒內完成一格畫面（120Hz 裝置約 8 毫秒），過長的同步工作會造成卡頓。\n\n解決方式：等待類工作使用非同步 API；大量計算移到另一個 isolate；或分成小段，並在中間以 await Future<void>.delayed(Duration.zero) 讓出時間。不要不斷排入 microtask，否則事件永遠沒有機會執行。',
    code: c`import 'dart:async';

Future<void> load(String name) async {
  print('$name 開始'); // 第一個 await 之前是同步執行
  await null;
  print('$name 完成');
}

Future<int> sumInChunks(int total, void Function() onYield) async {
  var sum = 0;
  for (var i = 0; i < total; i++) {
    sum += i;
    if (i % 1000 == 999) {
      onYield();
      await Future<void>.delayed(Duration.zero); // 讓其他事件有機會執行
    }
  }
  return sum;
}

Future<void> main() async {
  Timer.run(() => print('事件 1'));
  Future(() => print('事件 2')).then((_) => print('事件 2 的後續'));
  scheduleMicrotask(() => print('microtask'));
  final loading = load('課程');
  print('同步結束');
  await loading;
  await Future<void>.delayed(const Duration(milliseconds: 5));

  // 計時器無法打斷同步工作
  final watch = Stopwatch()..start();
  final timer = Completer<int>();
  Timer(const Duration(milliseconds: 10), () => timer.complete(watch.elapsedMilliseconds));
  while (watch.elapsedMilliseconds < 60) {}
  print('10 毫秒的計時器延後到 60 毫秒之後：§{await timer.future >= 60}');

  var yields = 0;
  var ticks = 0;
  final ticker = Timer.periodic(Duration.zero, (_) => ticks++);
  print(await sumInChunks(5000, () => yields++));
  ticker.cancel();
  print('讓出 $yields 次，期間計時器有執行：§{ticks > 0}');
}`,
    out: '課程 開始\n同步結束\nmicrotask\n課程 完成\n事件 1\n事件 2\n事件 2 的後續\n10 毫秒的計時器延後到 60 毫秒之後：true\n12497500\n讓出 5 次，期間計時器有執行：true',
    walk: ['「課程 開始」在「同步結束」之前，因為呼叫 async 函式會立即執行到第一個 await。', '兩個 microtask 依排入順序執行，並早於所有事件。', '忙碌的 while 迴圈占住 isolate，計時器到期也無法執行。', '分段後，總時間略為增加，但畫面能保持回應。'],
    traps: [['在函式加上 async，以為計算會移到背景', '仍在同一個 isolate。使用 Isolate.run。'], ['依賴 microtask 與事件的先後順序撰寫邏輯', '以 await 明確表示先後，程式才容易維護。']],
    task: ['寫 Future<void> pause()，使用 async 並 await Future<void>.delayed(Duration.zero)，讓其他事件先執行。', c`Future<void> pause() async {
  await Future<void>.delayed(Duration.zero);
}`, ['Future<void> pause() async', 'await Future<void>.delayed(Duration.zero)'], '延遲 0 仍會排到事件佇列。'],
    starter: '// TODO：寫出 pause，讓出一次事件佇列\n',
    quiz: ['下列哪一項會最先執行？', ['同步程式的剩餘部分', 'microtask', 'Timer.run 的內容', '網路完成事件'], 0, '同步程式全部結束後，才處理 microtask 與事件。']
  },
  future: {
    why: 'Future 代表稍後才會得到的一個結果：可能成功，也可能失敗。在 async 函式中以 await 等待，寫法與同步程式相同，失敗時也用 try-catch 處理。\n\n依序 await 會一個接一個執行。彼此無關的工作應同時開始：型別不同時使用 record 的 .wait，型別相同時使用 Future.wait。同時執行不代表使用多個執行緒，只是等待時間重疊。\n\n.wait 會等全部結束，再把所有錯誤放入 ParallelWaitError；Future.wait 則回報第一個錯誤。若單一失敗不應影響其他項目，先把每個工作的錯誤轉成結果。\n\n沒有 await 的 Future，失敗時會成為未處理的錯誤。刻意不等待時寫 unawaited() 並自行處理錯誤，同時啟用 unawaited_futures 規則。不要在 forEach 中使用 async，因為外層不會等待，應改用 for 迴圈。',
    code: c`import 'dart:async';

Future<String> loadUser() => Future.delayed(const Duration(milliseconds: 200), () => '小安');
Future<List<String>> loadCourses() => Future.delayed(const Duration(milliseconds: 200), () => ['Dart', 'Flutter']);
Future<int> loadScore(int id) async {
  await Future<void>.delayed(const Duration(milliseconds: 5));
  if (id == 2) throw StateError('課程 2 讀取失敗');
  return id * 10;
}

Future<void> main() async {
  final watch = Stopwatch()..start();
  final (user, courses) = await (loadUser(), loadCourses()).wait; // 型別各自保留
  print('$user §{courses.length}，同時執行：§{watch.elapsedMilliseconds < 380}');

  print(await Future.wait([loadScore(1), loadScore(3)]));

  try {
    await (loadScore(1), loadScore(2)).wait;
  } on ParallelWaitError<(int?, int?), (AsyncError?, AsyncError?)> catch (error) {
    print('成功的部分 §{error.values.$1}，失敗：§{(error.errors.$2!.error as StateError).message}');
  }

  // 單一失敗不影響其他項目
  final results = await Future.wait([
    for (final id in [1, 2, 3]) loadScore(id).then<int?>((score) => score).onError<StateError>((_, _) => null),
  ]);
  print(results);

  try {
    await loadScore(2);
  } on StateError catch (error) {
    print('捕捉到 §{error.message}');
  } finally {
    print('清理');
  }

  unawaited(loadScore(2).then((_) {}, onError: (Object error) => print('背景工作失敗，已記錄')));
  await Future<void>.delayed(const Duration(milliseconds: 20));

  final order = <String>[];
  for (final id in [3, 1]) {
    order.add('§{await loadScore(id)}'); // 依序執行
  }
  print(order);
}`,
    out: '小安 2，同時執行：true\n[10, 30]\n成功的部分 10，失敗：課程 2 讀取失敗\n[10, null, 30]\n捕捉到 課程 2 讀取失敗\n清理\n背景工作失敗，已記錄\n[30, 10]',
    walk: ['兩個各需 30 毫秒的工作同時等待，總時間約 30 毫秒。', 'ParallelWaitError 保留成功的值與每個錯誤。', 'onError 把失敗轉成 null，讓 Future.wait 正常完成。', 'try 必須包住 await，沒有 await 的錯誤不會進入 catch。'],
    traps: [['以 items.forEach((item) async {...}) 儲存資料，還沒完成就往下執行', '改用 for 迴圈並 await。'], ['一次對 1000 個項目使用 Future.wait，伺服器拒絕連線', '分批處理，限制同時數量。']],
    task: ['寫 Future<int> total(Future<int> Function(int id) load)：以 Future.wait 同時執行 load(1) 與 load(2)，將結果 fold 加總後回傳。', c`Future<int> total(Future<int> Function(int id) load) async {
  final scores = await Future.wait([load(1), load(2)]);
  return scores.fold<int>(0, (sum, score) => sum + score);
}`, ['async', 'await Future.wait([load(1), load(2)])', '.fold<int>(0, (sum, score) => sum + score)'], '兩個 load 先開始，再一起等待。'],
    quiz: ['兩個互不相關的請求，如何減少總等待時間？', ['同時開始，再一起等待', '依序 await', '移除錯誤處理', '改用同步讀取'], 0, '等待時間重疊，總時間約等於較慢的一個。']
  },
  streams: {
    why: 'Future 得到一個結果，Stream 則陸續送出多個值，最後結束或送出錯誤，適合訊息、位置、下載進度與資料庫變更。\n\nawait for 逐一讀取，處理完目前的值才要下一個；listen 則註冊回呼，並回傳 StreamSubscription，可以暫停、繼續與取消。畫面關閉時一定要取消，否則會持續占用資源。\n\nStream 分為兩種：單一訂閱（檔案、HTTP 回應）只能聽一次，會等到有人訂閱才開始；broadcast 可多人同時訂閱，但不會保存之前的值，晚加入的人看不到過去內容。\n\n使用 map、where、transform 等方法轉換。資料產生得比處理快時就需要背壓：await for 與 pause 會通知來源放慢；無法放慢的來源要決定丟棄、合併或限制緩衝。錯誤不一定會結束 stream，但 await for 遇到錯誤就會停止。',
    code: c`import 'dart:async';
import 'dart:convert';

Stream<int> countdown(int from, List<String> log) async* {
  try {
    for (var value = from; value > 0; value--) {
      await Future<void>.delayed(const Duration(milliseconds: 2));
      log.add('產生 $value');
      yield value;
    }
  } finally {
    log.add('來源關閉'); // 完成或取消都會執行
  }
}

Future<void> main() async {
  final log = <String>[];
  await for (final value in countdown(5, log)) {
    log.add('處理 $value');
    if (value == 4) break; // 離開迴圈會自動取消訂閱
  }
  print(log);

  // 檔案或網路內容：分段送達，中文可能被切開
  final bytes = utf8.encode('第一行\n第二行\n');
  final chunks = Stream<List<int>>.fromIterable([bytes.sublist(0, 4), bytes.sublist(4)]);
  print(await chunks.transform(utf8.decoder).transform(const LineSplitter()).toList());

  final single = Stream.value(1);
  await single.first;
  try {
    single.listen((_) {});
  } on StateError {
    print('單一訂閱的 stream 只能聽一次');
  }

  final messages = StreamController<String>.broadcast(sync: true);
  final early = <String>[];
  final late = <String>[];
  final subscription = messages.stream.listen(early.add);
  messages.add('甲');
  messages.stream.listen(late.add);
  messages.add('乙');
  await subscription.cancel();
  messages.add('丙');
  await messages.close();
  print('先加入 $early，後加入 $late');

  final readings = Stream.fromIterable(['20', '20', 'x', '25']);
  await readings
      .distinct()
      .map(int.parse)
      .handleError((Object error) => print('略過錯誤資料'), test: (error) => error is FormatException)
      .forEach((value) => print('溫度 $value'));
}`,
    out: '[產生 5, 處理 5, 產生 4, 處理 4, 來源關閉]\n[第一行, 第二行]\n單一訂閱的 stream 只能聽一次\n先加入 [甲, 乙]，後加入 [乙, 丙]\n溫度 20\n略過錯誤資料\n溫度 25',
    walk: ['產生與處理交錯進行，來源會等待前一個值處理完。', 'break 之後來源的 finally 立即執行，資源不會遺漏。', 'utf8.decoder 會保留未完成的位元組，等下一段到達再解碼。', 'distinct 略過與前一個相同的值。'],
    traps: [['每次建立畫面都 listen，訊息重複顯示多次', '只訂閱一次，並在畫面關閉時 cancel。'], ['以 utf8.decode 逐段解碼網路內容，偶爾出現亂碼', '使用 stream.transform(utf8.decoder)。']],
    task: ['寫 Future<int> sum(Stream<int> numbers)：以 await for 逐一累加，並回傳 total。', c`Future<int> sum(Stream<int> numbers) async {
  var total = 0;
  await for (final number in numbers) {
    total += number;
  }
  return total;
}`, ['var total = 0', 'await for (final number in numbers)', 'total += number', 'return total'], 'await for 只能用在 async 函式中。'],
    quiz: ['晚加入 broadcast stream 的訂閱者會得到什麼？', ['只有訂閱之後的新內容', '全部歷史內容', '最後一個值', '一定發生錯誤'], 0, 'broadcast 不保存過去的值；需要目前狀態時要另外提供。']
  },
  'stream-controller': {
    why: 'StreamController 讓你自行送出事件，常用來把回呼式的來源（感測器、socket、按鈕）包裝成 stream。能以 async* 寫成的，就不需要 controller，因為後者必須自行管理開始、暫停與關閉。\n\n對外只提供 controller.stream，不公開 controller，否則任何人都能加入事件。onListen 在有人訂閱時才啟動來源，onCancel 在取消時停止，onPause 與 onResume 配合使用者的暫停。\n\n使用完一定要 close，訂閱者才知道已經結束；關閉後再 add 會拋出錯誤，因此非同步工作完成後先檢查 isClosed。\n\n沒有人訂閱時，單一訂閱的 controller 會把事件存放在記憶體，數量可能不斷增加。broadcast 則直接丟棄。預設以非同步方式送達；sync: true 會在 add 時立即執行，容易造成重複進入，只在確定需要時使用。',
    code: c`import 'dart:async';

// 模擬以回呼通知的感測器
class Sensor {
  void Function(int value)? onData;
  Timer? _timer;
  int _value = 0;
  bool get running => _timer != null;
  void start() => _timer = Timer.periodic(const Duration(milliseconds: 2), (_) => onData?.call(++_value));
  void stop() {
    _timer?.cancel();
    _timer = null;
  }
}

Stream<int> readings(Sensor sensor) {
  late final StreamController<int> controller;
  controller = StreamController<int>(
    onListen: () {
      sensor.onData = controller.add;
      sensor.start(); // 有人需要才啟動
    },
    onPause: sensor.stop,
    onResume: sensor.start,
    onCancel: sensor.stop,
  );
  return controller.stream; // 只提供讀取
}

// 保存目前狀態，晚加入的人也能得到最新值
class CourseStore {
  final _changes = StreamController<int>.broadcast();
  int _count = 0;

  Stream<int> watch() async* {
    yield _count;
    yield* _changes.stream;
  }

  void add() {
    if (_changes.isClosed) return;
    _changes.add(++_count);
  }

  Future<void> close() => _changes.close();
}

Future<void> main() async {
  final sensor = Sensor();
  final stream = readings(sensor);
  print('訂閱前啟動：§{sensor.running}');
  final values = <int>[];
  final done = Completer<void>();
  final subscription = stream.listen((value) {
    values.add(value);
    if (value == 3) done.complete();
  });
  print('訂閱後啟動：§{sensor.running}');
  await done.future;
  subscription.pause();
  print('暫停後啟動：§{sensor.running}');
  subscription.resume();
  await subscription.cancel();
  print('$values，取消後啟動：§{sensor.running}');

  final store = CourseStore()..add();
  final seen = <int>[];
  final finished = store.watch().forEach(seen.add);
  await Future<void>.delayed(Duration.zero);
  store.add();
  await store.close();
  await finished;
  store.add(); // 已關閉，安全忽略
  print(seen);
}`,
    out: '訂閱前啟動：false\n訂閱後啟動：true\n暫停後啟動：false\n[1, 2, 3]，取消後啟動：false\n[1, 2]',
    walk: ['感測器只在有人訂閱時運作，可節省電力。', '取消訂閱會呼叫 onCancel，計時器不會繼續執行。', 'watch 先送出目前數量，再接續後來的變更。', 'await store.close() 讓 watch 的迴圈正常結束。'],
    traps: [['建立 controller 卻沒有 close，測試與程式無法結束', '擁有 controller 的類別提供 close 或 dispose。'], ['畫面關閉後網路才完成，add 時出現 Bad state', '加入前檢查 isClosed，或取消未完成的工作。']],
    task: ['寫 class ScoreStore：private final _scores = StreamController<int>.broadcast()；getter Stream<int> get stream；void add(int score) 送出；Future<void> close() 關閉。', c`import 'dart:async';

class ScoreStore {
  final _scores = StreamController<int>.broadcast();

  Stream<int> get stream => _scores.stream;

  void add(int score) => _scores.add(score);

  Future<void> close() => _scores.close();
}`, ['StreamController<int>.broadcast()', 'Stream<int> get stream => _scores.stream', '_scores.add(score)', '_scores.close()'], 'controller 保持 private，只對外提供 stream。'],
    quiz: ['為什麼只公開 stream，而不公開 controller？', ['避免外部加入事件或任意關閉', 'controller 不能放在類別中', 'stream 比較快', '公開後無法測試'], 0, '只有擁有者能決定送出什麼。']
  },
  isolate: {
    why: 'Isolate 是獨立的執行單位，擁有自己的記憶體與事件迴圈，能真正使用多個 CPU 核心。它們不共用變數，只能傳遞訊息，因此沒有資料競爭，但資料通常需要複製。\n\nIsolate.run 啟動一個 isolate 執行函式，傳回結果後自動結束，適合解析大型 JSON、壓縮與影像計算。Flutter 的 compute 效果相同；在網頁上沒有 isolate，compute 會在原本的執行緒執行。\n\n啟動與複製都有成本，幾毫秒內的工作直接執行比較快。先以 DevTools 確認計算造成卡頓，再考慮移出。大量重複工作可保留一個長期 worker，以 SendPort 傳送請求。\n\n傳入的函式會帶著它使用到的外部變數，因此要避免捕捉整個 State 物件。檔案、socket 等無法傳送。大型位元組資料可使用 TransferableTypedData 減少複製。',
    code: c`import 'dart:convert';
import 'dart:isolate';

int countPrimes(int max) {
  var count = 0;
  for (var number = 2; number <= max; number++) {
    var prime = true;
    for (var divisor = 2; divisor * divisor <= number; divisor++) {
      if (number % divisor == 0) {
        prime = false;
        break;
      }
    }
    if (prime) count++;
  }
  return count;
}

List<String> parseTitles(String source) => [
  for (final item in jsonDecode(source) as List)
    if (item case {'title': String title}) title,
];

int counter = 0;

// 長期 worker：重複使用同一個 isolate
class PrimeWorker._(final Isolate _isolate, final SendPort _requests) {
  static Future<PrimeWorker> start() async {
    final ready = ReceivePort();
    final isolate = await Isolate.spawn(_main, ready.sendPort);
    return PrimeWorker._(isolate, await ready.first as SendPort);
  }

  static void _main(SendPort ready) {
    final requests = ReceivePort();
    ready.send(requests.sendPort);
    requests.listen((message) {
      final (int max, SendPort reply) = message as (int, SendPort);
      reply.send(countPrimes(max));
    });
  }

  Future<int> count(int max) async {
    final reply = ReceivePort();
    _requests.send((max, reply.sendPort));
    return await reply.first as int;
  }

  void close() => _isolate.kill();
}

Future<void> main() async {
  var ticks = 0;
  final work = Isolate.run(() => countPrimes(300000));
  var finished = false;
  work.whenComplete(() => finished = true).ignore();
  while (!finished) {
    await Future<void>.delayed(const Duration(milliseconds: 1));
    ticks++; // 主 isolate 仍可處理事件
  }
  print('質數 §{await work} 個，期間主程式仍有回應：§{ticks > 3}');

  final source = jsonEncode([{'title': 'Dart'}, {'id': 2}, {'title': 'Flutter'}]);
  print(await Isolate.run(() => parseTitles(source)));

  await Isolate.run(() => counter++); // 修改的是另一份記憶體
  print('counter = $counter');

  try {
    await Isolate.run(() => parseTitles('{錯誤'));
  } on FormatException {
    print('錯誤會傳回主程式');
  }

  final worker = await PrimeWorker.start();
  print(await Future.wait([worker.count(10), worker.count(100)]));
  worker.close();
}`,
    out: '質數 25997 個，期間主程式仍有回應：true\n[Dart, Flutter]\ncounter = 0\n錯誤會傳回主程式\n[4, 25]',
    walk: ['計算期間主 isolate 的迴圈持續執行，畫面就不會卡住。', '另一個 isolate 有自己的 counter，不影響主程式。', 'Isolate.run 會把例外與結果傳回來。', 'worker 使用完要關閉，否則程式不會結束。'],
    traps: [['在 State 內呼叫 Isolate.run(() => parse(data))，出現「object is unsendable」', '函式捕捉了 this。先把 data 存到區域變數，並使用最上層或 static 函式。'], ['對每一筆小資料都啟動 isolate，反而更慢', '合併成一次處理，或保留長期 worker。']],
    task: ['寫 Future<int> sumInBackground(List<int> numbers)：以 return Isolate.run(() => numbers.fold<int>(0, (a, b) => a + b)) 在背景加總。', c`import 'dart:isolate';

Future<int> sumInBackground(List<int> numbers) {
  return Isolate.run(() => numbers.fold<int>(0, (a, b) => a + b));
}`, ["import 'dart:isolate'", 'Isolate.run(', 'numbers.fold<int>(0, (a, b) => a + b)'], '清單會複製到新的 isolate。'],
    starter: "import 'dart:isolate';\n\nFuture<int> sumInBackground(List<int> numbers) async {\n  // TODO：在背景加總\n  return 0;\n}\n",
    quiz: ['在另一個 isolate 修改全域變數，主程式會看到什麼？', ['原本的值，因為記憶體各自獨立', '修改後的值', '兩者平均', '程式一定當機'], 0, 'isolate 之間只能以訊息交換資料。']
  },
  'cancellation-timeout': {
    why: '使用者離開頁面、輸入新的關鍵字或網路太慢時，都應停止不需要的工作。Dart 的 Future 本身不能取消，必須由執行工作的一方提供取消方式。\n\ntimeout 只是停止等待：時間到就拋出 TimeoutException，但原本的工作仍會繼續。需要真正停止時，要通知底層，例如 http 套件的 AbortableRequest、取消 StreamSubscription，或關閉 client。\n\n常見模式有三種：傳入取消信號，讓迴圈在每一步檢查；以編號記錄最新一次請求，較舊的結果回來時丟棄；debounce 等使用者停止輸入才開始查詢。\n\n資源的擁有者負責清理。計時器、訂閱與 controller 在 dispose 時全部取消；清理動作必須可以重複呼叫。測試時間相關程式使用 fake_async，不必真的等待。',
    code: c`import 'dart:async';
import 'dart:io';

import 'package:http/http.dart' as http;

class CancelToken {
  final _completer = Completer<void>();
  bool get isCancelled => _completer.isCompleted;
  Future<void> get whenCancelled => _completer.future;
  void cancel() {
    if (!isCancelled) _completer.complete(); // 重複呼叫也安全
  }
}

Future<String> importRows(int total, CancelToken token) async {
  for (var row = 1; row <= total; row++) {
    if (token.isCancelled) return '在第 $row 筆前停止';
    await Future<void>.delayed(const Duration(milliseconds: 2));
  }
  return '完成 $total 筆';
}

class Search(final Future<String> Function(String word) _load) {
  Timer? _timer;
  int _latest = 0;
  final results = <String>[];

  void type(String word) {
    _timer?.cancel();
    _timer = Timer(const Duration(milliseconds: 10), () async {
      final id = ++_latest;
      final result = await _load(word);
      if (id == _latest) results.add(result); // 較舊的結果不可覆蓋新的
    });
  }

  void dispose() {
    _timer?.cancel();
    _latest++;
  }
}

Future<void> wait(int milliseconds) => Future.delayed(Duration(milliseconds: milliseconds));

Future<void> main() async {
  var stopped = false;
  final slow = wait(30).then((_) => stopped = true);
  try {
    await slow.timeout(const Duration(milliseconds: 5));
  } on TimeoutException {
    print('不再等待');
  }
  await slow;
  print('但原本的工作仍執行完：$stopped');

  final token = CancelToken();
  final importing = importRows(1000, token);
  await wait(15);
  token.cancel();
  token.cancel();
  print((await importing).startsWith('在第'));

  // 真正中止網路請求
  final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
  final arrived = Completer<void>();
  server.listen((request) => arrived.complete()); // 故意不回應
  final client = http.Client();
  final abort = CancelToken();
  final response = client.send(http.AbortableRequest('GET', Uri.parse('http://127.0.0.1:§{server.port}/'), abortTrigger: abort.whenCancelled));
  unawaited(arrived.future.then((_) => abort.cancel()));
  try {
    await response;
  } on http.RequestAbortedException {
    print('請求已中止');
  }
  client.close();
  await server.close(force: true);

  final loads = <String>[];
  final search = Search((word) async {
    loads.add(word);
    await wait(word == 'dart' ? 60 : 5); // 第一次查詢比較慢
    return '$word 的結果';
  });
  search..type('d')..type('da')..type('dart');
  await wait(25);
  search.type('flutter');
  await wait(100);
  search.dispose();
  print('查詢 $loads，顯示 §{search.results}');
}`,
    out: '不再等待\n但原本的工作仍執行完：true\ntrue\n請求已中止\n查詢 [dart, flutter]，顯示 [flutter 的結果]',
    walk: ['連續輸入 d、da、dart 只查詢最後一次。', 'dart 的結果較晚回來，編號已過期而被丟棄。', 'abortTrigger 完成後，http 會關閉該連線。', '匯入工作在每筆之間檢查，停止時不會留下寫到一半的資料。'],
    traps: [['逾時後直接重送付款請求，結果付款兩次', '原請求可能已成功。使用 idempotency key，或先查詢狀態。'], ['離開頁面後計時器仍執行，出現 setState() called after dispose()', '在 dispose 取消計時器與訂閱。']],
    task: ['寫 Future<String> loadOrDefault(Future<String> Function() load)：回傳 await load().timeout(const Duration(seconds: 5))，並以 on TimeoutException 回傳「連線逾時」。', c`import 'dart:async';

Future<String> loadOrDefault(Future<String> Function() load) async {
  try {
    return await load().timeout(const Duration(seconds: 5));
  } on TimeoutException {
    return '連線逾時';
  }
}`, ['return await load().timeout(const Duration(seconds: 5))', 'on TimeoutException', "return '連線逾時'"], 'return 後要加 await，例外才會在 try 內被捕捉。'],
    quiz: ['Future.timeout 時間到之後，原本的工作會如何？', ['繼續執行，只是不再等待', '立即停止', '自動重試', '移到其他 isolate'], 0, '必須由底層提供的取消機制才能真正停止。']
  },
  'packages-pub': {
    why: 'pub.dev 是 Dart 套件的公開儲存庫。加入套件前先看：是否持續維護、支援哪些平台、授權、評分與相依套件數量。能以標準函式庫簡單完成的功能，不必增加依賴。\n\n版本使用 SemVer：主版本.次版本.修訂。^1.2.3 允許 1.2.3 以上、2.0.0 以下；^0.4.1 則只允許到 0.5.0 以下，因為 0.x 的次版本就可能有不相容變更。\n\ndart pub get 依 lock 安裝，dart pub upgrade 更新到範圍內最新版，加上 --major-versions 才會修改範圍並升到新的主版本。outdated 可查看落後情況。\n\n多個套件要求的範圍沒有交集時，解析會失敗。先閱讀訊息找出是誰限制，再升級該套件；dependency_overrides 只能暫時使用。同一個儲存庫有多個套件時，以 workspace 共用一份解析結果。私有內容加上 publish_to: none，避免不小心公開。',
    code: c`# 檔案：pubspec.yaml
name: academy_workspace
publish_to: none
environment:
  sdk: ^3.14.0
workspace: # 三個套件共用同一份 pubspec.lock
  - packages/scoring
  - apps/report
# 檔案：packages/scoring/pubspec.yaml
name: scoring
version: 1.2.0
publish_to: none
environment:
  sdk: ^3.14.0
resolution: workspace
dependencies:
  collection: ^1.19.0
// 檔案：packages/scoring/lib/scoring.dart
/// 計算成績統計。
library;

export 'src/average.dart'; // 只公開需要的內容
// 檔案：packages/scoring/lib/src/average.dart
import 'package:collection/collection.dart';

double averageOf(Iterable<int> scores) => scores.isEmpty ? 0 : scores.average;
# 檔案：apps/report/pubspec.yaml
name: report
publish_to: none
environment:
  sdk: ^3.14.0
resolution: workspace
dependencies:
  pub_semver: ^2.1.0
  scoring: ^1.0.0
// 檔案：apps/report/bin/report.dart
import 'package:pub_semver/pub_semver.dart';
import 'package:scoring/scoring.dart';

void main() {
  print('平均 §{averageOf([80, 90, 100])}');

  final checks = {
    '^1.2.3': ['1.2.2', '1.9.0', '2.0.0'],
    '^0.4.1': ['0.4.9', '0.5.0'],
    '^1.2.3-beta': ['1.2.3-beta.2', '1.2.3'],
  };
  checks.forEach((constraint, versions) {
    final range = VersionConstraint.parse(constraint);
    print('$constraint → §{[for (final version in versions) '$version §{range.allows(Version.parse(version))}']}');
  });

  final a = VersionConstraint.parse('^1.0.0');
  final b = VersionConstraint.parse('>=1.5.0 <3.0.0');
  final c = VersionConstraint.parse('^2.0.0');
  print('§{a.intersect(b)}；衝突：§{a.intersect(c).isEmpty}');
}`,
    out: '$ dart pub get\n$ dart analyze\nNo issues found!\n$ dart run apps/report/bin/report.dart\n平均 90.0\n^1.2.3 → [1.2.2 false, 1.9.0 true, 2.0.0 false]\n^0.4.1 → [0.4.9 true, 0.5.0 false]\n^1.2.3-beta → [1.2.3-beta.2 true, 1.2.3 true]\n>=1.5.0 <2.0.0；衝突：true\n$ find . -name pubspec.lock\n./pubspec.lock',
    walk: ['workspace 內的 report 直接使用本機的 scoring，不會從 pub.dev 下載。', '全部套件只有一份 pubspec.lock，不會各自得到不同版本。', 'lib/src 的內容由 lib/scoring.dart 選擇是否公開。', '沒有交集的兩個範圍，就是「version solving failed」的原因。'],
    traps: [['長期使用 dependency_overrides 解決衝突', '會略過相容性檢查。只在等待修正時使用，並記錄移除時間。'], ['匯入 package:其他套件/src/...', 'src 不屬於公開介面，小版本更新就可能改變。']],
    task: ['寫 shell 指令：dart pub add http、dart pub add dev:test、dart pub outdated、dart pub upgrade --major-versions --dry-run，各一行。', c`dart pub add http
dart pub add dev:test
dart pub outdated
dart pub upgrade --major-versions --dry-run`, ['dart pub add http', 'dart pub add dev:test', 'dart pub outdated', 'dart pub upgrade --major-versions --dry-run'], 'dev: 前綴表示加入開發依賴。'],
    starter: '# TODO：加入 http，再加入開發依賴 test，接著查看落後的套件，最後預覽主版本升級\n',
    quiz: ['^0.4.1 允許安裝哪個版本？', ['0.4.9', '0.5.0', '1.0.0', '0.4.0'], 0, '0.x 版本以次版本作為相容界線。']
  },
  'lint-docs': {
    why: 'dart analyze 除了型別錯誤，還能依 analysis_options.yaml 的規則找出可疑寫法。一般專案使用 lints 套件，Flutter 使用 flutter_lints，再視需要加入規則，例如 unawaited_futures 與 always_declare_return_types。\n\nlanguage 區段的 strict-casts、strict-inference 與 strict-raw-types 會找出隱藏的 dynamic。errors 可調整嚴重程度。確實需要例外時，以 // ignore: 規則名稱 標示單行並說明原因，不要關閉整個檔案。\n\ndart fix 能自動修正許多問題，先以 --dry-run 查看。dart format 統一排版，團隊不必討論風格。\n\n公開 API 以 /// 撰寫文件：第一句是單獨成立的摘要，之後說明參數、回傳與例外，以 [名稱] 連結其他項目。說明為什麼與限制，不要重複程式已經表達的內容。dart doc 可產生網頁，也能檢查錯誤的連結。',
    code: c`# 檔案：pubspec.yaml
name: lint_lab
publish_to: none
environment:
  sdk: ^3.14.0
dev_dependencies:
  lints: ^6.0.0
# 檔案：analysis_options.yaml
include: package:lints/recommended.yaml
analyzer:
  language:
    strict-casts: true
    strict-inference: true
    strict-raw-types: true
  errors:
    unawaited_futures: error
linter:
  rules:
    - unawaited_futures
    - prefer_final_locals
    - public_member_api_docs
// 檔案：lib/before.dart
// ignore_for_file: public_member_api_docs
Future<void> save(String name) async {}

Future<void> submit(Map json) async {
  String name = json['name'];
  save(name);
  if (name.length == 0) print('空白');
}
// 檔案：lib/schedule.dart
/// 計算下一次複習的間隔。
///
/// [level] 是目前熟練度，從 0 開始；答對後增加。間隔每級加倍，最長 60 天。
///
/// '''dart
/// nextInterval(3); // 8 天
/// '''
///
/// [level] 為負數時拋出 [RangeError]。
Duration nextInterval(int level) {
  RangeError.checkNotNegative(level, 'level');
  return Duration(days: level > 5 ? 60 : 1 << level);
}`.replaceAll("'''", '```'),
    out: '$ dart analyze\nerror - lib/before.dart:5:17 - invalid_assignment\nerror - lib/before.dart:6:3 - unawaited_futures\nwarning - lib/before.dart:4:21 - strict_raw_type\ninfo - lib/before.dart:5:3 - prefer_final_locals\ninfo - lib/before.dart:7:7 - prefer_is_empty\n$ dart fix --dry-run\nprefer_final_locals\nprefer_is_empty\n$ dart doc --dry-run\nFound 0 warnings and 0 errors.',
    walk: ['before.dart 可以執行，但五個問題都可能在日後造成錯誤。', '沒有 await 的 save 失敗時，呼叫者不會知道，因此設為 error。', 'dart fix 只處理有明確改法的項目，加上 --apply 才會修改檔案；其餘需自行判斷。', '結果已省略說明文字，只保留位置與規則名稱。'],
    traps: [['為了通過檢查，在檔案最上方加入大量 ignore_for_file', '逐項修正；例外只標在該行並寫明原因。'], ['文件寫成「設定名稱的方法」，沒有提供任何資訊', '說明限制、單位、例外與使用時機。']],
    task: ['寫 analysis_options.yaml：include package:lints/recommended.yaml；analyzer 的 language 設定 strict-casts: true；linter 的 rules 加入 - unawaited_futures。', c`include: package:lints/recommended.yaml
analyzer:
  language:
    strict-casts: true
linter:
  rules:
    - unawaited_futures`, ['include: package:lints/recommended.yaml', 'strict-casts: true', 'rules:', '- unawaited_futures'], '注意各層的縮排都是兩個空格。'],
    starter: '# TODO：完成 analysis_options.yaml\n',
    quiz: ['strict-casts: true 能找出什麼問題？', ['dynamic 自動轉成其他型別', '檔名太長', '沒有註解', '套件版本過舊'], 0, '例如把 JSON 的值直接指定給 String。']
  },
  'cli-io': {
    why: '命令列工具適合自動化、資料轉換與開發輔助。args 套件負責解析選項並產生說明，不要自己切割文字。\n\n標準輸入、輸出與錯誤是三個分開的通道：結果寫到 stdout，訊息與錯誤寫到 stderr，才能與其他工具串接。結束時設定 exitCode，0 表示成功。\n\n大型檔案以 openRead 分段讀取，不要一次載入。寫入重要檔案時，先寫到同一資料夾的暫存檔，再 rename 取代，中途失敗就不會留下損壞內容。路徑使用 path 套件組合，才能在 Windows 與其他系統運作。\n\n執行外部程式使用 Process.run 或 Process.start，參數以清單傳入，不要組成一整串 shell 指令，才不會有注入風險。需要支援 Ctrl+C 時監聽 ProcessSignal.sigint 並清理。發布時以 dart build cli 或 dart compile exe 產生執行檔，使用者不必安裝 Dart。',
    code: c`import 'dart:convert';
import 'dart:io';

import 'package:args/args.dart';
import 'package:path/path.dart' as p;

final parser = ArgParser()
  ..addOption('word', abbr: 'w', help: '要尋找的文字', mandatory: true)
  ..addFlag('ignore-case', abbr: 'i', negatable: false, help: '不分大小寫')
  ..addOption('output', abbr: 'o', help: '把結果寫入檔案');

Stream<String> search(File file, String word, {required bool ignoreCase}) async* {
  final target = ignoreCase ? word.toLowerCase() : word;
  var number = 0;
  // 分段讀取，檔案再大也只占用少量記憶體
  await for (final line in file.openRead().transform(utf8.decoder).transform(const LineSplitter())) {
    number++;
    if ((ignoreCase ? line.toLowerCase() : line).contains(target)) yield '§{p.basename(file.path)}:$number: $line';
  }
}

Future<void> writeAtomically(File file, String content) async {
  final temporary = File('§{file.path}.tmp');
  await temporary.writeAsString(content, flush: true);
  await temporary.rename(file.path); // 取代舊檔，不會出現寫到一半的內容
}

Future<int> run(List<String> arguments, StringSink output, StringSink errors) async {
  try {
    final options = parser.parse(arguments);
    final word = options.option('word')!;
    final matches = <String>[];
    for (final path in options.rest) {
      await search(File(path), word, ignoreCase: options.flag('ignore-case')).forEach(matches.add);
    }
    if (options.option('output') case final path?) {
      await writeAtomically(File(path), matches.join('\n'));
      output.writeln('已寫入 §{matches.length} 筆');
    } else {
      matches.forEach(output.writeln);
    }
    return matches.isEmpty ? 1 : 0;
  } on FormatException catch (error) {
    errors.writeln('§{error.message}\n§{parser.usage}');
    return 2;
  } on ArgumentError {
    errors.writeln('缺少必要選項\n§{parser.usage}');
    return 2;
  } on FileSystemException catch (error) {
    errors.writeln('無法讀取 §{p.basename(error.path ?? '')}');
    return 2;
  }
}

Future<void> main(List<String> arguments) async {
  if (arguments.isNotEmpty) {
    exitCode = await run(arguments, stdout, stderr);
    return;
  }
  final folder = await Directory.systemTemp.createTemp('cli-'); // 沒有參數時示範
  try {
    final notes = p.join(folder.path, 'notes.txt');
    await File(notes).writeAsString('Dart 入門\nFlutter\n學習 dart\n');
    for (final arguments in [
      ['-w', 'dart', '-i', notes],
      ['--word=dart', '-o', p.join(folder.path, 'result.txt'), notes],
      ['-w', 'dart', 'none.txt'],
      [notes],
    ]) {
      print('結束代碼 §{await run(arguments, stdout, stdout)}');
    }
    print(await File(p.join(folder.path, 'result.txt')).readAsString());

    // 參數以清單傳入，特殊字元不會被當成指令
    final child = File(p.join(folder.path, 'child.dart'));
    await child.writeAsString('void main(List<String> arguments) => print("子程序收到 \$arguments");');
    final result = await Process.run(Platform.resolvedExecutable, [child.path, 'a; echo 危險'], stdoutEncoding: utf8);
    print('§{(result.stdout as String).trim()}（§{result.exitCode}）');
  } finally {
    await folder.delete(recursive: true);
  }
}`,
    out: 'notes.txt:1: Dart 入門\nnotes.txt:3: 學習 dart\n結束代碼 0\n已寫入 1 筆\n結束代碼 0\n無法讀取 none.txt\n結束代碼 2\n缺少必要選項\n-w, --word (mandatory)    要尋找的文字\n-i, --ignore-case         不分大小寫\n-o, --output              把結果寫入檔案\n結束代碼 2\nnotes.txt:3: 學習 dart\n子程序收到 [a; echo 危險]（0）',
    walk: ['沒有找到時回傳 1，與 grep 相同，腳本可據此判斷。', 'parser.usage 依選項自動產生說明，不會與實際功能不一致。', 'rename 在同一個磁碟上會一次完成取代。', '最後一段的分號只是文字，沒有被 shell 當成第二個指令。'],
    traps: [['以 readAsStringSync 讀取數 GB 的日誌，記憶體不足', '使用 openRead 逐行處理。'], ['以 "folder/" + name 組合路徑，Windows 上出錯', '使用 p.join。']],
    task: ['寫 Future<int> countLines(File file)：以 file.openRead().transform(utf8.decoder).transform(const LineSplitter()).length 計算行數並回傳。', c`import 'dart:convert';
import 'dart:io';

Future<int> countLines(File file) {
  return file
      .openRead()
      .transform(utf8.decoder)
      .transform(const LineSplitter())
      .length;
}`, ['.openRead()', '.transform(utf8.decoder)', '.transform(const LineSplitter())', '.length'], 'Stream 的 length 會讀完全部內容，並回傳 Future<int>。'],
    quiz: ['錯誤訊息為什麼要寫到 stderr？', ['使用者把結果導向檔案時，不會混入錯誤', '會顯示成紅色', 'stdout 不能顯示中文', '執行較快'], 0, '兩個通道分開，結果才能交給其他工具。']
  },
  'async-project': {
    why: '這個專案製作資料同步工具，把本機修改送到伺服器，整合 Future、Stream、逾時、重試與取消。\n\n可靠的同步需要處理：同時數量有上限，避免壓垮伺服器；暫時性錯誤（連線中斷、503、429）以逐漸加長的間隔重試，並加入隨機延遲；永久錯誤（400、404）不重試；每筆請求附上固定的 idempotency key，重送不會產生重複資料。\n\n以 Stream 回報進度，使用者可隨時取消；已成功的項目立即記錄，下次只處理剩下的部分。\n\n把傳輸方式、延遲與亂數都由外部傳入，測試就能快速且固定。範例在本機啟動真正的 HTTP 伺服器，故意回傳失敗，驗證最後的結果是否正確。',
    code: c`import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:http/http.dart' as http;

class Item(final String id, final String title);

sealed class SyncEvent(final Item item);
final class Synced(super.item, final int attempts) extends SyncEvent;
final class Rejected(super.item, final String reason) extends SyncEvent;

class Uploader(final http.Client _client, final Uri _endpoint, {
  final Future<void> Function(Duration) _wait = Future<void>.delayed,
  final int maxAttempts = 4,
}) {
  final _random = Random();

  Future<SyncEvent> upload(Item item) async {
    for (var attempt = 1; ; attempt++) {
      String reason;
      try {
        final response = await _client
            .put(
              _endpoint.resolve(item.id),
              headers: {'content-type': 'application/json', 'idempotency-key': item.id},
              body: jsonEncode({'title': item.title}),
            )
            .timeout(const Duration(seconds: 2));
        if (response.statusCode < 300) return Synced(item, attempt);
        reason = 'HTTP §{response.statusCode}';
        final temporary = response.statusCode == 429 || response.statusCode >= 500;
        if (!temporary) return Rejected(item, reason); // 重試也不會成功
      } on TimeoutException {
        reason = '逾時';
      } on http.ClientException {
        reason = '連線中斷';
      }
      if (attempt == maxAttempts) return Rejected(item, '$reason，已嘗試 $attempt 次');
      final base = 100 * pow(2, attempt - 1).toInt();
      await _wait(Duration(milliseconds: base + _random.nextInt(base))); // 加入隨機，避免同時重試
    }
  }

  // 固定數量的 worker 共用同一個佇列
  Stream<SyncEvent> syncAll(List<Item> items, {int concurrency = 3}) {
    final queue = [...items];
    var cancelled = false;
    late final StreamController<SyncEvent> controller;
    Future<void> worker() async {
      while (queue.isNotEmpty && !cancelled) {
        final event = await upload(queue.removeAt(0));
        if (!cancelled) controller.add(event);
      }
    }

    controller = StreamController(
      onListen: () async {
        await Future.wait([for (var i = 0; i < concurrency; i++) worker()]);
        await controller.close();
      },
      onCancel: () => cancelled = true,
    );
    return controller.stream;
  }
}

Future<void> main() async {
  final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
  final saved = <String, String>{};
  final calls = <String, int>{};
  var active = 0;
  var peak = 0;
  server.listen((request) async {
    final id = request.uri.pathSegments.last;
    final call = calls.update(id, (value) => value + 1, ifAbsent: () => 1);
    peak = max(peak, ++active);
    final body = jsonDecode(await utf8.decodeStream(request)) as Map;
    await Future<void>.delayed(const Duration(milliseconds: 5));
    active--;
    if (id == 'bad') {
      request.response.statusCode = 400;
    } else if (id == 'down' || (id == 'b' && call < 3)) {
      request.response.statusCode = 503;
    } else {
      saved[request.headers.value('idempotency-key')!] = body['title'] as String;
    }
    await request.response.close();
  });

  final client = http.Client();
  final uploader = Uploader(client, Uri.parse('http://127.0.0.1:§{server.port}/items/'), wait: (_) async {});
  final items = [for (final id in ['a', 'b', 'bad', 'c', 'down', 'd']) Item(id, '筆記 $id')];

  final events = await uploader.syncAll(items).toList();
  events.sort((a, b) => a.item.id.compareTo(b.item.id));
  for (final event in events) {
    print(switch (event) {
      Synced(:final item, :final attempts) => '§{item.id} 完成，嘗試 $attempts 次',
      Rejected(:final item, :final reason) => '§{item.id} 失敗：$reason',
    });
  }
  print('伺服器保存 §{(saved.keys.toList()..sort())}，最多同時 $peak 個');

  final first = await uploader.syncAll([for (var i = 0; i < 100; i++) Item('n$i', '')]).take(2).toList();
  await Future<void>.delayed(const Duration(milliseconds: 40));
  print('取得 §{first.length} 筆後取消，伺服器沒有收到全部：§{calls.length < 20}');
  client.close();
  await server.close(force: true);
}`,
    out: 'a 完成，嘗試 1 次\nb 完成，嘗試 3 次\nbad 失敗：HTTP 400\nc 完成，嘗試 1 次\nd 完成，嘗試 1 次\ndown 失敗：HTTP 503，已嘗試 4 次\n伺服器保存 [a, b, c, d]，最多同時 3 個\n取得 2 筆後取消，伺服器沒有收到全部：true',
    walk: ['HTTP 400 立即放棄，503 才會重試。', '三個 worker 從同一個佇列取工作，因此同時數量固定。', 'take(2) 取得足夠結果後會取消訂閱，觸發 onCancel。', '正式伺服器回傳 429 時，應優先依 Retry-After 標頭決定等待時間。'],
    traps: [['所有裝置在固定 1 秒後同時重試，伺服器再次過載', '使用指數間隔並加入隨機延遲。'], ['同步失敗就刪除本機資料', '成功確認後才移除，失敗項目保留並讓使用者處理。']],
    task: ['寫 bool shouldRetry(int statusCode)：429 或大於等於 500 時回傳 true，其他回傳 false。', c`bool shouldRetry(int statusCode) {
  return statusCode == 429 || statusCode >= 500;
}`, ['statusCode == 429', 'statusCode >= 500'], '4xx 多半是請求本身有問題，重送也不會成功。'],
    quiz: ['為什麼每次重試要使用相同的 idempotency key？', ['伺服器能辨認是同一筆，不會重複建立', '讓請求變小', '可以略過登入', '避免使用 JSON'], 0, '前一次可能已成功，只是回應沒有送達。']
  }
};
