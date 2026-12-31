import { code as c } from '../code.js';

export default {
  devtools: {
    why: '流暢的畫面需要在期限內完成每一格：60 Hz 約 16.7 毫秒，120 Hz 約 8.3 毫秒。超過就會掉格，使用者感到卡頓。\n\n必須在真正的裝置以 flutter run --profile 測量。debug 模式包含額外檢查，模擬器的繪圖也不同，結果都不能代表使用者。\n\n先分辨瓶頸在哪一邊。Performance 圖表中，UI 執行緒過長代表 Dart 工作太多，例如在 build 排序大量資料；raster 執行緒過長則代表繪製成本高，例如大範圍模糊、過大的圖片或過多透明圖層。\n\n接著以 CPU Profiler 找出耗時函式，以 Rebuild Stats 查看重建次數，以 Memory 比較操作前後的物件數量。一次只改一項，再以相同流程測量。平均值會隱藏卡頓，因此要看 p90、p99 與超過期限的格數。',
    code: c`import 'package:flutter/scheduler.dart';
import 'package:material_ui/material_ui.dart';

typedef Frame = ({Duration build, Duration raster});

class FrameReport {
  FrameReport(this.frames, {required int hertz}) : budget = Duration(microseconds: 1000000 ~/ hertz);
  final List<Frame> frames;
  final Duration budget;

  double percentile(Duration Function(Frame) read, double fraction) {
    final values = [for (final frame in frames) read(frame).inMicroseconds]..sort();
    return values[(values.length * fraction).ceil() - 1] / 1000;
  }

  Iterable<Frame> get slow => frames.where((frame) => frame.build > budget || frame.raster > budget);

  String get bottleneck {
    final ui = frames.where((frame) => frame.build > budget).length;
    final raster = frames.where((frame) => frame.raster > budget).length;
    if (ui == 0 && raster == 0) return '沒有明顯瓶頸';
    return ui >= raster ? 'UI 執行緒：檢查 build 與 Dart 運算' : 'Raster 執行緒：檢查圖片與特效';
  }
}

// 在 profile 模式收集實際資料
List<Frame> collectFrames() {
  final frames = <Frame>[];
  SchedulerBinding.instance.addTimingsCallback((List<FrameTiming> timings) {
    frames.addAll([for (final timing in timings) (build: timing.buildDuration, raster: timing.rasterDuration)]);
  });
  return frames;
}

Frame sample(double build, double raster) =>
    (build: Duration(microseconds: (build * 1000).round()), raster: Duration(microseconds: (raster * 1000).round()));

void main() {
  // 示範資料：10 格中有 2 格建置過久
  final before = [for (var i = 0; i < 10; i++) i % 5 == 4 ? sample(28, 5) : sample(4, 5)];
  final after = [for (var i = 0; i < 10; i++) sample(4.5, 5)];
  runApp(
    MaterialApp(
      home: Column(
        children: [
          ReportView(title: '修正前', report: FrameReport(before, hertz: 60)),
          ReportView(title: '修正後', report: FrameReport(after, hertz: 60)),
        ],
      ),
    ),
  );
}

class ReportView extends StatelessWidget {
  const ReportView({super.key, required this.title, required this.report});
  final String title;
  final FrameReport report;

  @override
  Widget build(BuildContext context) {
    final average = report.frames.fold<int>(0, (sum, frame) => sum + frame.build.inMicroseconds) / report.frames.length / 1000;
    return Column(
      children: [
        Text('$title：平均 §{average.toStringAsFixed(1)} 毫秒'),
        Text('p90 §{report.percentile((frame) => frame.build, 0.9)} 毫秒，掉格 §{report.slow.length}/§{report.frames.length}'),
        Text(report.bottleneck),
      ],
    );
  }
}`,
    out: '修正前：平均 8.8 毫秒\np90 28.0 毫秒，掉格 2/10\nUI 執行緒：檢查 build 與 Dart 運算\n修正後：平均 4.5 毫秒\np90 4.5 毫秒，掉格 0/10\n沒有明顯瓶頸',
    walk: ['修正前平均不到 9 毫秒，看似正常，但 p90 為 28 毫秒，使用者確實感到卡頓。', 'build 與 raster 分別比較期限，因為它們在不同執行緒同時進行。', 'collectFrames 可用於 profile 模式，也可以抽樣回報正式環境的表現。', '數字是示範資料，實際結果需在裝置測量。'],
    traps: [['在模擬器的 debug 模式測量，得到卡頓的結論', '使用真正的裝置與 --profile，最好包含較慢的機型。'], ['同時修改五項，無法知道哪一項有效', '一次修改一項，以相同操作重新測量。']],
    task: ['寫 int slowFrames(List<Duration> frames, Duration budget)：以 where 找出大於 budget 的項目，回傳 length。', c`int slowFrames(List<Duration> frames, Duration budget) {
  return frames.where((frame) => frame > budget).length;
}`, ['frames.where((frame) => frame > budget).length'], 'Duration 可以直接比較。'],
    quiz: ['Raster 執行緒經常超過期限，應優先檢查什麼？', ['大型圖片、模糊與透明圖層', 'JSON 解析', '路由名稱', '測試數量'], 0, 'Raster 負責把畫面畫到螢幕；Dart 運算在 UI 執行緒。']
  },
  rebuilds: {
    why: '重建本身並不一定有問題，Flutter 設計成可以頻繁建立 widget。真正的問題是在 build 做昂貴工作，或因小變動重建整頁。\n\n減少範圍的方法依序是：把狀態移到使用它的最小元件；把不變的部分標成 const，相同的 const 物件會直接略過；以 child 參數傳入固定內容；使用 Riverpod 的 select 或 ValueListenableBuilder，只監看需要的欄位。\n\n昂貴計算應在資料改變時執行一次並保存，而不是在 build 中重複排序。\n\nselect 比較的是 ==，因此選取的結果若每次建立新的 List，仍會一直更新；選取數字、文字或值物件較合適。\n\n動畫中持續改變、而周圍靜止的內容，可用 RepaintBoundary 隔離繪製。但每個邊界都占用記憶體，測量有改善才加入。先測量，再最佳化。',
    code: c`import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

typedef Cart = ({int count, String note});

class CartNotifier extends Notifier<Cart> {
  @override
  Cart build() => (count: 0, note: '');
  void add() => state = (count: state.count + 1, note: state.note);
  void write(String note) => state = (count: state.count, note: note);
}

final cartProvider = NotifierProvider<CartNotifier, Cart>(CartNotifier.new);

// 排序只在來源改變時執行
final scoresProvider = Provider((ref) => [3, 1, 2]);
final sortedProvider = Provider((ref) {
  debugPrint('排序');
  return [...ref.watch(scoresProvider)]..sort();
});

void main() => runApp(const ProviderScope(child: MaterialApp(home: ShopPage())));

class ShopPage extends ConsumerWidget {
  const ShopPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    debugPrint('建置 整頁');
    return Scaffold(
      body: Column(
        children: [
          const WholeCart(),
          const CountBadge(),
          const Ranking(),
          TextButton(onPressed: ref.read(cartProvider.notifier).add, child: const Text('加入')),
          TextButton(onPressed: () => ref.read(cartProvider.notifier).write('請包裝'), child: const Text('填寫備註')),
        ],
      ),
    );
  }
}

class WholeCart extends ConsumerWidget {
  const WholeCart({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    debugPrint('建置 購物車內容');
    final cart = ref.watch(cartProvider); // 任何欄位改變都會重建
    return Text('共 §{cart.count} 件，備註：§{cart.note.isEmpty ? '無' : cart.note}');
  }
}

class CountBadge extends ConsumerWidget {
  const CountBadge({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    debugPrint('建置 數量');
    final count = ref.watch(cartProvider.select((cart) => cart.count)); // 只監看數量
    return Text('數量 $count');
  }
}

class Ranking extends ConsumerWidget {
  const Ranking({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    ref.watch(cartProvider); // 示範：即使重建，也不會重新排序
    return Text('排名 §{ref.watch(sortedProvider).join('、')}');
  }
}`,
    out: '› 建置 整頁\n› 建置 購物車內容\n› 建置 數量\n› 排序\n共 0 件，備註：無\n數量 0\n排名 1、2、3\n加入\n填寫備註\n▶ 按「加入」\n› 建置 購物車內容\n› 建置 數量\n共 1 件，備註：無\n數量 1\n排名 1、2、3\n加入\n填寫備註\n▶ 按「填寫備註」\n› 建置 購物車內容\n共 1 件，備註：請包裝\n數量 1\n排名 1、2、3\n加入\n填寫備註',
    walk: ['整頁只建置一次，因為它沒有監看購物車。', '填寫備註時，「數量」沒有重建。', '排名重建了兩次，但排序只執行一次。', 'DevTools 的 Rebuild Stats 可以找出重建次數異常的元件。'],
    traps: [['select((cart) => cart.items.where(...).toList()) 每次都更新', '另外建立計算用的 provider，或選取數量等簡單值。'], ['到處加入 RepaintBoundary', '每個都需要記憶體，測量後才使用。']],
    task: ['寫 class ScoreText extends ConsumerWidget：const 建構子；build 中以 ref.watch(gameProvider.select((game) => game.score)) 取得 score，回傳 Text(\'$score 分\')。', c`class ScoreText extends ConsumerWidget {
  const ScoreText({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final score = ref.watch(gameProvider.select((game) => game.score));
    return Text('$score 分');
  }
}`, ['class ScoreText extends ConsumerWidget', 'ref.watch(gameProvider.select((game) => game.score))', "Text('$score 分')"], '只有分數改變時才會重建。'],
    quiz: ['為什麼不應在 build 中排序大量資料？', ['每次重建都會重複執行', 'Dart 不能排序', '排序會改變主題', '會產生網路請求'], 0, '把結果放在資料改變時才計算的地方。']
  },
  'images-memory': {
    why: '圖片占用的記憶體由像素數決定：寬×高×4 位元組。4000×3000 的照片壓縮後可能只有 3 MB，解碼後卻需要約 46 MB，列表中同時顯示十張就可能使 App 被系統關閉。\n\n解決方式是只解碼需要的大小：顯示寬度乘上螢幕密度，設定 cacheWidth；更好的是由伺服器提供縮圖，同時節省流量。只設定 width 不會減少解碼大小。\n\n列表使用 builder，離開畫面的項目會釋放。不要以 AutomaticKeepAlive 保留所有項目。Flutter 的 ImageCache 預設最多 1000 張或 100 MB，可依需要調整。\n\n記憶體持續增加通常來自沒有釋放的 controller、Stream 訂閱、Timer，或沒有上限的靜態 Map。以 DevTools Memory 重複開關頁面，進行 GC 後比較同類型物件的數量，仍持續增加就是洩漏。',
    code: c`import 'dart:async';

import 'package:material_ui/material_ui.dart';

String megabytes(int width, int height) => '§{(width * height * 4 / 1024 / 1024).toStringAsFixed(1)} MB';

// 顯示大小 × 螢幕密度，且不超過原圖
int decodeWidth({required double logicalWidth, required double pixelRatio, required int originalWidth}) =>
    (logicalWidth * pixelRatio).ceil().clamp(1, originalWidth);

class Thumbnail extends StatelessWidget {
  const Thumbnail({super.key, required this.url, required this.label});
  final String url;
  final String label;

  @override
  Widget build(BuildContext context) => Image.network(
    url,
    width: 80,
    height: 80,
    fit: .cover,
    cacheWidth: decodeWidth(logicalWidth: 80, pixelRatio: MediaQuery.devicePixelRatioOf(context), originalWidth: 4000),
    semanticLabel: label,
    errorBuilder: (_, _, _) => const SizedBox.square(dimension: 80, child: Icon(Icons.broken_image)),
  );
}

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  PaintingBinding.instance.imageCache.maximumSizeBytes = 50 << 20; // 限制為 50 MB
  debugPrint('原圖 §{megabytes(4000, 3000)}');
  final width = decodeWidth(logicalWidth: 80, pixelRatio: 3, originalWidth: 4000);
  debugPrint('縮圖 $width×§{width * 3 ~/ 4}：§{megabytes(width, width * 3 ~/ 4)}');
  runApp(const MaterialApp(home: LeakDemo()));
}

class LeakDemo extends StatefulWidget {
  const LeakDemo({super.key});
  @override
  State<LeakDemo> createState() => _LeakDemoState();
}

class _LeakDemoState extends State<LeakDemo> {
  final _ticks = StreamController<int>.broadcast();
  bool _open = false;

  @override
  void dispose() {
    _ticks.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          TextButton(onPressed: () => setState(() => _open = !_open), child: Text(_open ? '關閉頁面' : '開啟頁面')),
          if (_open) LiveTicks(stream: _ticks.stream),
          TextButton(onPressed: () => debugPrint('仍有監聽者：§{_ticks.hasListener}'), child: const Text('檢查洩漏')),
        ],
      ),
    ),
  );
}

class LiveTicks extends StatefulWidget {
  const LiveTicks({super.key, required this.stream});
  final Stream<int> stream;
  @override
  State<LiveTicks> createState() => _LiveTicksState();
}

class _LiveTicksState extends State<LiveTicks> {
  late final StreamSubscription<int> _subscription;
  int _value = 0;

  @override
  void initState() {
    super.initState();
    _subscription = widget.stream.listen((value) => setState(() => _value = value));
  }

  @override
  void dispose() {
    _subscription.cancel(); // 移除這行就會洩漏整個 State
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Text('目前 $_value');
}`,
    out: '› 原圖 45.8 MB\n› 縮圖 240×180：0.2 MB\n開啟頁面\n檢查洩漏\n▶ 按「開啟頁面」\n關閉頁面\n目前 0\n檢查洩漏\n▶ 按「檢查洩漏」\n› 仍有監聽者：true\n（畫面不變）\n▶ 按「關閉頁面」\n開啟頁面\n檢查洩漏\n▶ 按「檢查洩漏」\n› 仍有監聽者：false\n（畫面不變）',
    walk: ['同一張照片以縮圖大小解碼，記憶體不到原來的百分之一。', '關閉頁面後沒有監聽者，表示訂閱已正確釋放。', 'cacheWidth 使用實體像素，因此要乘上螢幕密度。', '大量圖片可使用支援磁碟快取的套件，避免每次重新下載。'],
    traps: [['Image.network(url, width: 80) 就以為節省記憶體', 'width 只影響顯示大小，還要設定 cacheWidth。'], ['在 Stream 回呼中持有 context，頁面關閉後仍無法釋放', '於 dispose 取消訂閱。']],
    task: ['寫 int decodedBytes(int width, int height)：回傳 width * height * 4。', c`int decodedBytes(int width, int height) {
  return width * height * 4;
}`, ['width * height * 4'], '每個像素包含紅、綠、藍與透明度四個位元組。'],
    quiz: ['3 MB 的 JPEG，為什麼可能占用 46 MB 記憶體？', ['顯示前必須解壓縮成像素', 'JPEG 含有病毒', 'Flutter 保存十五份', '網路傳輸需要'], 0, '記憶體與像素數有關，而不是檔案大小。']
  },
  accessibility: {
    why: '無障礙讓看不見、看不清楚、無法使用觸控或聽不到的人也能完成工作，許多國家與採購也有明確要求。\n\nFlutter 把畫面轉成 semantics tree，提供 TalkBack、VoiceOver 等工具讀取。標準元件已包含名稱、角色與狀態；自訂繪製與手勢則必須以 Semantics 補上 label、value、button 與可執行的動作。\n\n只有圖示的按鈕要有 tooltip。相關文字以 MergeSemantics 合併，裝飾以 ExcludeSemantics 排除，避免朗讀雜訊。狀態改變以 liveRegion 通知。\n\n視覺上，一般文字對比至少 4.5:1，不可只以顏色表達狀態；字體放大到 200% 時內容仍要可讀，因此不要固定文字容器的高度。觸控目標至少 48×48，所有操作都能以鍵盤完成，且焦點清楚。\n\n自動檢查只能發現部分問題，最後仍要開啟螢幕閱讀器實際走一次流程。',
    code: c`// 檔案：lib/rating.dart
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

class RatingField extends StatelessWidget {
  const RatingField({super.key, required this.value, required this.onChanged});
  final int value;
  final ValueChanged<int> onChanged;

  void _change(int next) {
    if (next >= 1 && next <= 5 && next != value) onChanged(next);
  }

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      slider: true, // 螢幕閱讀器可上下滑動調整
      label: '課程評分',
      value: '$value 顆星',
      increasedValue: '§{(value + 1).clamp(1, 5)} 顆星',
      decreasedValue: '§{(value - 1).clamp(1, 5)} 顆星',
      onIncrease: value < 5 ? () => _change(value + 1) : null,
      onDecrease: value > 1 ? () => _change(value - 1) : null,
      excludeSemantics: true, // 子元件不重複朗讀
      child: CallbackShortcuts(
        bindings: {
          const SingleActivator(LogicalKeyboardKey.arrowRight): () => _change(value + 1),
          const SingleActivator(LogicalKeyboardKey.arrowLeft): () => _change(value - 1),
        },
        child: Focus(
          child: Builder(
            builder: (context) => DecoratedBox(
              decoration: BoxDecoration(
                border: .all(width: 2, color: Focus.of(context).hasFocus ? Theme.of(context).colorScheme.primary : Colors.transparent),
              ),
              child: Wrap( // 字體放大時可以換行
                children: [
                  for (var star = 1; star <= 5; star++)
                    IconButton(onPressed: () => _change(star), icon: Icon(star <= value ? Icons.star : Icons.star_border)),
                  Padding(padding: const .all(12), child: Text('$value/5')), // 不只依賴圖示
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
// 檔案：test/rating_test.dart
import 'package:academy/rating.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  Future<void> show(WidgetTester tester, {double textScale = 1}) {
    var value = 3;
    return tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: MediaQueryData(textScaler: TextScaler.linear(textScale)),
          child: Scaffold(
            body: StatefulBuilder(
              builder: (context, setState) => RatingField(value: value, onChanged: (next) => setState(() => value = next)),
            ),
          ),
        ),
      ),
    );
  }

  testWidgets('螢幕閱讀器取得名稱與數值，並能調整', (tester) async {
    final handle = tester.ensureSemantics();
    await show(tester);
    final field = find.bySemanticsLabel('課程評分');
    expect(tester.getSemantics(field), isSemantics(label: '課程評分', value: '3 顆星', isSlider: true, hasIncreaseAction: true));

    tester.semantics.increase(find.semantics.byLabel('課程評分'));
    await tester.pump();
    expect(tester.getSemantics(field), isSemantics(value: '4 顆星'));
    handle.dispose();
  });

  testWidgets('可以只用鍵盤操作', (tester) async {
    await show(tester);
    await tester.sendKeyEvent(LogicalKeyboardKey.tab);
    await tester.sendKeyEvent(LogicalKeyboardKey.arrowLeft);
    await tester.pump();
    expect(find.text('2/5'), findsOneWidget);
  });

  testWidgets('對比與觸控大小符合規範，放大字體不溢出', (tester) async {
    final handle = tester.ensureSemantics();
    tester.view.physicalSize = const Size(320, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await show(tester, textScale: 2);
    expect(tester.takeException(), isNull);
    await expectLater(tester, meetsGuideline(textContrastGuideline));
    await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
    handle.dispose();
  });
}`,
    out: '✓ 螢幕閱讀器取得名稱與數值，並能調整\n✓ 可以只用鍵盤操作\n✓ 對比與觸控大小符合規範，放大字體不溢出\n全部通過（3）',
    walk: ['朗讀內容為「課程評分，3 顆星，滑桿」，而不是五個沒有名稱的按鈕。', '左右方向鍵與螢幕閱讀器共用同一個 _change。', 'Wrap 讓窄螢幕與大字體時自動換行。', '通過測試後，仍要以 TalkBack 與 VoiceOver 確認朗讀順序。'],
    traps: [['以紅色與綠色圓點表示失敗與成功', '同時加入文字或圖示。'], ['為避免破版而固定 textScaler 為 1', '使用者放大字體有其需要，應調整版面。']],
    task: ['寫 Widget progressLabel(int percent, Widget child)：回傳 Semantics，label 為「學習進度」，value 為 \'$percent%\'，excludeSemantics 為 true，child 為 child。', c`Widget progressLabel(int percent, Widget child) {
  return Semantics(
    label: '學習進度',
    value: '$percent%',
    excludeSemantics: true,
    child: child,
  );
}`, ['Semantics(', "label: '學習進度'", "value: '$percent%'", 'excludeSemantics: true', 'child: child'], 'excludeSemantics 避免子元件重複朗讀。'],
    quiz: ['自訂繪製的評分元件，螢幕閱讀器為什麼讀不到？', ['沒有提供 Semantics 資訊', '圖片太大', '字體太小', '需要網路'], 0, '畫在 Canvas 上的內容沒有文字與角色，必須自行描述。']
  },
  localization: {
    why: '在地化不只是翻譯文字，還包括日期、數字、貨幣、複數形式與書寫方向。\n\nFlutter 以 ARB 檔保存每種語言，並由 gen-l10n 產生型別安全的 AppLocalizations；拼錯名稱或缺少參數會在編譯時發現。文字包含變數時使用完整句子與 placeholder，不要串接片段，因為各語言的順序不同。\n\n複數使用 ICU 格式：中文只需要 other，英文需要 one 與 other，其他語言可能更多，因此不能用 count == 1 判斷。日期與貨幣以 DateFormat 與 NumberFormat 處理。\n\n阿拉伯文與希伯來文由右至左。使用 EdgeInsetsDirectional、AlignmentDirectional.start 與 PositionedDirectional，版面會自動翻轉。\n\n繁體中文應以 zh_Hant 區分。翻譯文字可能長 30% 以上，因此要以長文字與 RTL 測試版面。使用者選擇的語言要保存，並可恢復為跟隨系統。',
    code: c`// 檔案：l10n.yaml
arb-dir: lib/l10n
template-arb-file: app_en.arb
output-localization-file: app_localizations.dart
nullable-getter: false
// 檔案：lib/l10n/app_en.arb
{
  "@@locale": "en",
  "lessonsLeft": "{count, plural, =0{All done!} one{1 lesson left} other{{count} lessons left}}",
  "@lessonsLeft": { "placeholders": { "count": { "type": "int" } } },
  "price": "Price: {amount}",
  "@price": { "placeholders": { "amount": { "type": "double", "format": "currency", "optionalParameters": { "symbol": "NT$", "decimalDigits": 0 } } } },
  "dueOn": "Due {date}",
  "@dueOn": { "placeholders": { "date": { "type": "DateTime", "format": "yMMMMd" } } }
}
// 檔案：lib/l10n/app_zh.arb
{
  "@@locale": "zh",
  "lessonsLeft": "{count, plural, =0{全部完成！} other{還有 {count} 課}}",
  "price": "價格：{amount}",
  "dueOn": "{date}截止"
}
// 檔案：lib/l10n/app_ar.arb
{
  "@@locale": "ar",
  "lessonsLeft": "{count, plural, =0{تم الانتهاء!} one{درس واحد متبقٍ} two{درسان متبقيان} few{{count} دروس متبقية} other{{count} درسًا متبقيًا}}",
  "price": "السعر: {amount}",
  "dueOn": "الموعد {date}"
}
// 檔案：lib/main.dart
import 'package:material_ui/material_ui.dart';

import 'l10n/app_localizations.dart';

void main() => runApp(const LocalizedApp());

class LocalizedApp extends StatefulWidget {
  const LocalizedApp({super.key});
  @override
  State<LocalizedApp> createState() => _LocalizedAppState();
}

class _LocalizedAppState extends State<LocalizedApp> {
  Locale? _locale = const Locale('zh'); // null 表示跟隨系統

  @override
  Widget build(BuildContext context) => MaterialApp(
    locale: _locale,
    supportedLocales: AppLocalizations.supportedLocales,
    localizationsDelegates: const [AppLocalizations.delegate, ...GlobalMaterialLocalizations.delegates],
    home: CoursePage(onLocale: (locale) => setState(() => _locale = locale)),
  );
}

class CoursePage extends StatelessWidget {
  const CoursePage({super.key, required this.onLocale});
  final ValueChanged<Locale?> onLocale;

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      body: Padding(
        padding: const EdgeInsetsDirectional.only(start: 24, top: 40), // RTL 時自動換邊
        child: Column(
          crossAxisAlignment: .start,
          children: [
            for (final count in [0, 1, 3]) Text(l10n.lessonsLeft(count)),
            Text(l10n.price(1200)),
            Text(l10n.dueOn(DateTime(2026, 9, 5))),
            Row(
              children: [
                const Icon(Icons.flag),
                Text(Directionality.of(context) == TextDirection.rtl ? 'RTL' : 'LTR'),
              ],
            ),
            TextButton(onPressed: () => onLocale(const Locale('en')), child: const Text('English')),
            TextButton(onPressed: () => onLocale(const Locale('ar')), child: const Text('العربية')),
          ],
        ),
      ),
    );
  }
}`,
    out: '全部完成！\n還有 1 課\n還有 3 課\n價格：NT$1,200\n2026年9月5日截止\nLTR\nEnglish\nالعربية\n▶ 按「English」\nAll done!\n1 lesson left\n3 lessons left\nPrice: NT$1,200\nDue September 5, 2026\nLTR\nEnglish\nالعربية\n▶ 按「العربية」\nتم الانتهاء!\nدرس واحد متبقٍ\n3 دروس متبقية\nالسعر: ‏1,200 NT$\nالموعد ٥ سبتمبر ٢٠٢٦\nRTL\nEnglish\nالعربية',
    walk: ['在 pubspec.yaml 設定 flutter: generate: true，並加入 flutter_localizations 與 intl。', '英文 1 使用單數，阿拉伯文的 3 使用 few 形式。', '貨幣與日期的順序由語言決定，不需要另外判斷。', '執行 flutter gen-l10n 可檢查缺少的翻譯。'],
    traps: [["寫 '還有 ' + count + ' 課'，翻譯後語序錯誤", '使用包含 placeholder 的完整句子。'], ['使用 EdgeInsets.only(left: 16)，阿拉伯文版面錯位', '改用 EdgeInsetsDirectional.only(start: 16)。']],
    task: ['完成 ARB 的英文複數訊息：鍵為 unread，one 為「1 message」，other 為「{count} messages」；並在 @unread 定義 count 的 type 為 int。', c`{
  "@@locale": "en",
  "unread": "{count, plural, one{1 message} other{{count} messages}}",
  "@unread": {
    "placeholders": { "count": { "type": "int" } }
  }
}`, ['"unread": "{count, plural, one{1 message} other{{count} messages}}"', '"@unread"', '"count": { "type": "int" }'], 'other 是每種語言都必須提供的形式。'],
    starter: '{\n  "@@locale": "en",\n  "TODO": "加入 unread 複數訊息與 @unread 設定"\n}\n',
    nosol: true,
    quiz: ['為什麼不能用 count == 1 ? 單數 : 複數？', ['各語言的複數規則不同', 'Dart 不支援條件判斷', '數字無法翻譯', '會影響效能'], 0, 'ICU plural 依語言選擇 one、few、many 等形式。']
  },
  'app-security': {
    why: '安裝檔在使用者手中，可以被解開、修改與監看流量。因此 App 內沒有真正的秘密，所有權限、金額與名額都必須由伺服器檢查。\n\n常見風險與做法：API 私密金鑰放在伺服器，由後端代為呼叫；token 存入 flutter_secure_storage；網路只使用 HTTPS，不可為了開發而略過憑證檢查；深層連結、推播與 WebView 的內容都視為不可信任。\n\n--obfuscate 只讓程式較難閱讀，不能保護金鑰，同時要保存 --split-debug-info 產生的符號，才能還原當機報告。\n\n紀錄與當機回報經常意外包含 token、信箱與網址參數，因此要在送出前統一遮蔽。使用者切換 App 時，系統會擷取畫面，敏感頁面應遮住內容。依賴套件要定期更新，並檢查來源與維護狀況。生物辨識只是解鎖本機資料，不能代替伺服器驗證。',
    code: c`import 'dart:convert';

// 紀錄送出前統一遮蔽
class SafeLogger {
  SafeLogger(this._write);
  final void Function(String line) _write;
  static const _secretKeys = {'password', 'token', 'access_token', 'refresh_token', 'authorization', 'pin'};

  void event(String name, [Map<String, Object?> data = const {}]) => _write('$name §{jsonEncode(redact(data))}');

  static Object? redact(Object? value, [String? key]) => switch (value) {
    _ when key != null && _secretKeys.contains(key.toLowerCase()) => '***',
    final Map<Object?, Object?> map => {for (final MapEntry(:key, :value) in map.entries) '$key': redact(value, '$key')},
    final Iterable<Object?> items => [for (final item in items) redact(item)],
    final String text => _redactText(text),
    _ => value,
  };

  static String _redactText(String text) => text
      .replaceAllMapped(RegExp(r'([?&](?:token|code|password)=)[^&\s]+', caseSensitive: false), (match) => '§{match[1]}***')
      .replaceAll(RegExp(r'[\w.+-]+@[\w-]+(?:\.[\w-]+)+'), '<信箱>')
      .replaceAll(RegExp(r'Bearer\s+[\w.~+/=-]+', caseSensitive: false), 'Bearer ***');
}

// WebView 與外部連結只允許明確列出的來源
class NavigationPolicy {
  const NavigationPolicy(this._allowedHosts);
  final Set<String> _allowedHosts;

  bool allows(String source) {
    final uri = Uri.tryParse(source);
    return uri != null && uri.scheme == 'https' && uri.userInfo.isEmpty && (!uri.hasPort || uri.port == 443) && _allowedHosts.contains(uri.host);
  }
}

void main() {
  final logger = SafeLogger(print);
  logger.event('登入', {'user': 'amy@example.com', 'Password': 'secret', 'device': {'token': 'abc'}});
  logger.event('請求失敗', {'url': 'https://api.test/me?token=abc123&page=2', 'header': 'Bearer eyJhbGciOi.abc'});

  const policy = NavigationPolicy({'academy.example.com'});
  for (final url in [
    'https://academy.example.com/help',
    'http://academy.example.com/help',
    'https://academy.example.com.evil.test/',
    'https://academy.example.com@evil.test/',
    'javascript:alert(1)',
  ]) {
    print('§{policy.allows(url) ? '允許' : '拒絕'} $url');
  }
}`,
    out: '登入 {"user":"<信箱>","Password":"***","device":{"token":"***"}}\n請求失敗 {"url":"https://api.test/me?token=***&page=2","header":"Bearer ***"}\n允許 https://academy.example.com/help\n拒絕 http://academy.example.com/help\n拒絕 https://academy.example.com.evil.test/\n拒絕 https://academy.example.com@evil.test/\n拒絕 javascript:alert(1)',
    walk: ['遮蔽同時處理欄位名稱與文字內容，巢狀資料也不會遺漏。', '帳號資訊寫法 host@evil.test 實際連往 evil.test，因此拒絕。', '正式版建置：flutter build appbundle --obfuscate --split-debug-info=build/symbols。', '最好的做法仍是不記錄敏感資料，遮蔽是最後一道保護。'],
    traps: [['把付款服務的 secret key 以 --dart-define 傳入', '它仍會存在安裝檔。由伺服器持有並呼叫。'], ['開發時設定 badCertificateCallback 回傳 true，忘記移除', '開發環境也使用有效憑證，並以測試禁止這段程式。']],
    task: ["寫 String maskEmail(String text)：以 RegExp(r'[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+') 將信箱全部取代為 '<信箱>'。", c`String maskEmail(String text) {
  return text.replaceAll(RegExp(r'[\w.+-]+@[\w-]+(?:\.[\w-]+)+'), '<信箱>');
}`, ['text.replaceAll(', "RegExp(r'[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+')", "'<信箱>'"], 'replaceAll 會處理文字中的每個信箱。'],
    starter: "String maskEmail(String text) {\n  // TODO：取代所有信箱\n  return text;\n}\n",
    quiz: ['使用 --obfuscate 後，可以把 API 私密金鑰放進 App 嗎？', ['不行，仍然可以被取出', '可以，已經加密', '只有 iOS 可以', '只要金鑰夠長就可以'], 0, '混淆只改變名稱，字串與網路流量仍可查看。']
  },
  'privacy-analytics': {
    why: '分析與當機回報能幫助改善產品，但也會收集使用者資料。原則是先定義要回答的問題，再收集最少的資料。\n\n先取得同意才啟用分析；拒絕不能影響主要功能，撤回後要立即停止並清除尚未送出的事件。iOS 跨 App 追蹤需顯示 ATT 請求；兩個商店也要求據實填寫資料收集內容，包含第三方 SDK。\n\n事件以型別定義，並只允許列出的欄位，避免有人不小心送出姓名或搜尋內容。使用隨機識別碼，不使用電話、信箱或裝置序號。數值可分組，例如 0–5 分鐘。\n\n當機回報應包含版本、平台、是否為致命錯誤與操作路徑，但移除個資。以無當機使用者比例觀察品質，並依版本比較。設定保存期限，提供匯出與刪除，未成年使用者還有額外的法律要求。',
    code: c`enum Consent { unknown, granted, denied }

sealed class AnalyticsEvent {
  const AnalyticsEvent();
  String get name;
  Map<String, Object> get data;
}

class LessonCompleted extends AnalyticsEvent {
  const LessonCompleted({required this.lessonId, required this.duration});
  final int lessonId;
  final Duration duration;
  @override
  String get name => 'lesson_completed';
  @override
  Map<String, Object> get data => {'lesson': lessonId, 'minutes': _bucket(duration.inMinutes)};

  // 分組後仍能回答問題，也較難識別個人
  static String _bucket(int minutes) => switch (minutes) { < 5 => '0-4', < 15 => '5-14', < 30 => '15-29', _ => '30+' };
}

class SearchUsed extends AnalyticsEvent {
  const SearchUsed({required this.keyword, required this.results});
  final String keyword;
  final int results;
  @override
  String get name => 'search_used';
  @override
  Map<String, Object> get data => {'length': keyword.length, 'found': results > 0}; // 不送出關鍵字
}

class Analytics {
  Analytics(this._send);
  final Future<void> Function(List<Map<String, Object>> events) _send;
  final List<Map<String, Object>> _queue = [];
  Consent _consent = .unknown;

  void track(AnalyticsEvent event) {
    if (_consent != .granted) return; // 尚未同意時不保存
    _queue.add({'name': event.name, ...event.data});
  }

  void setConsent(Consent consent) {
    _consent = consent;
    if (consent == .denied) _queue.clear(); // 撤回後不送出
  }

  Future<void> flush() async {
    if (_queue.isEmpty) return;
    final batch = [..._queue];
    await _send(batch); // 失敗時保留，下次再送
    _queue.removeRange(0, batch.length.clamp(0, _queue.length));
  }

  int get pending => _queue.length;
}

double crashFreeRate({required int users, required int crashedUsers}) => users == 0 ? 100 : (users - crashedUsers) * 100 / users;

Future<void> main() async {
  final analytics = Analytics((events) async => events.forEach(print));
  const completed = LessonCompleted(lessonId: 7, duration: Duration(minutes: 12));

  analytics.track(completed);
  print('同意前保存 §{analytics.pending} 筆');

  analytics.setConsent(.granted);
  analytics
    ..track(completed)
    ..track(const SearchUsed(keyword: '王小明的筆記', results: 0));
  await analytics.flush();

  analytics
    ..track(completed)
    ..setConsent(.denied);
  print('撤回後保存 §{analytics.pending} 筆');
  print('無當機使用者 §{crashFreeRate(users: 2000, crashedUsers: 6).toStringAsFixed(2)}%');
}`,
    out: '同意前保存 0 筆\n{name: lesson_completed, lesson: 7, minutes: 5-14}\n{name: search_used, length: 6, found: false}\n撤回後保存 0 筆\n無當機使用者 99.70%',
    walk: ['搜尋內容可能包含姓名，因此只記錄長度與是否有結果。', '同意前的事件直接丟棄，不會在同意後補送。', '所有事件集中定義，審查隱私時只需要看一處。', '更換分析服務時，只需要替換 _send。'],
    traps: [['加入第三方 SDK 後沒有更新商店的資料收集說明', '每次新增 SDK 都檢查它收集什麼。'], ['以信箱作為使用者識別碼', '使用隨機且可重設的識別碼。']],
    task: ["寫 String minutesBucket(int minutes)：以 switch，小於 5 為 '0-4'，小於 15 為 '5-14'，其餘為 '15+'。", c`String minutesBucket(int minutes) => switch (minutes) {
  < 5 => '0-4',
  < 15 => '5-14',
  _ => '15+',
};`, ["< 5 => '0-4'", "< 15 => '5-14'", "_ => '15+'"], '關係樣式由上往下比對。'],
    quiz: ['使用者拒絕分析時，App 應如何處理？', ['停止收集，主要功能照常使用', '限制登入', '每天再次詢問', '改為匿名繼續收集'], 0, '同意必須是自由的選擇。']
  },
  'flavors-config': {
    why: '開發、測試與正式環境應使用不同的後端、名稱與圖示，也能同時安裝在同一支手機，避免把測試資料寫入正式環境。\n\n分成兩部分：原生 flavor 決定 applicationId、名稱與圖示，在 Android 的 productFlavors 與 iOS 的 scheme 設定；Dart 設定以 --dart-define-from-file 讀取 JSON，於編譯時寫入程式。執行時以 flutter run --flavor staging --dart-define-from-file=config/staging.json 組合。\n\nString.fromEnvironment 必須以 const 使用，缺少時會得到預設值而不會報錯，因此啟動時要集中檢查，正式版不可指向測試網址。\n\n這些值都能從安裝檔取得，只能放公開設定，不可放私密金鑰。應在同一份程式碼以設定區分環境，不要維護不同分支；預發布版本也要使用與正式版相同的建置方式。',
    code: c`// 檔案：android/app/build.gradle.kts
android {
    flavorDimensions += "environment"
    productFlavors {
        create("staging") {
            dimension = "environment"
            applicationIdSuffix = ".staging" // 可與正式版同時安裝
            resValue("string", "app_name", "學院（測試）")
        }
        create("production") {
            dimension = "environment"
            resValue("string", "app_name", "學院")
        }
    }
}
// 檔案：config/staging.json
{ "ENVIRONMENT": "staging", "API_URL": "https://staging-api.example.com", "SHOW_LOGS": true }
// 檔案：config/production.json
{ "ENVIRONMENT": "production", "API_URL": "https://api.example.com" }
// 檔案：lib/config.dart
enum AppEnvironment { staging, production }

class AppConfig {
  const AppConfig._({required this.environment, required this.apiUrl, required this.showLogs});
  final AppEnvironment environment;
  final Uri apiUrl;
  final bool showLogs;

  static AppConfig load() => parse(
    environment: const String.fromEnvironment('ENVIRONMENT'),
    apiUrl: const String.fromEnvironment('API_URL'),
    showLogs: const bool.fromEnvironment('SHOW_LOGS'),
  );

  // 啟動時一次檢查，列出所有問題
  static AppConfig parse({required String environment, required String apiUrl, required bool showLogs}) {
    final parsed = AppEnvironment.values.asNameMap()[environment];
    final uri = Uri.tryParse(apiUrl);
    final problems = [
      if (parsed == null) 'ENVIRONMENT 必須是 §{AppEnvironment.values.map((value) => value.name).join('、')}',
      if (uri == null || uri.scheme != 'https' || uri.host.isEmpty) 'API_URL 必須是 https 網址',
      if (parsed == .production && apiUrl.contains('staging')) '正式版不可使用測試後端',
      if (parsed == .production && showLogs) '正式版不可開啟 SHOW_LOGS',
    ];
    if (problems.isNotEmpty) throw StateError('設定錯誤：§{problems.join('；')}');
    return AppConfig._(environment: parsed!, apiUrl: uri!, showLogs: showLogs);
  }
}
// 檔案：bin/check_config.dart
import '../lib/config.dart';

void main() {
  try {
    final config = AppConfig.load();
    print('§{config.environment.name} §{config.apiUrl.host} 紀錄：§{config.showLogs}');
  } on StateError catch (error) {
    print(error.message);
  }
}`,
    out: '使用 config/staging.json\nstaging staging-api.example.com 紀錄：true\n使用 config/production.json\nproduction api.example.com 紀錄：false\n沒有設定\n設定錯誤：ENVIRONMENT 必須是 staging、production；API_URL 必須是 https 網址\n正式版誤用測試後端\n設定錯誤：正式版不可使用測試後端',
    walk: ['缺少設定時立即說明所有問題，不會等到第一次呼叫 API 才失敗。', 'applicationIdSuffix 讓測試版與正式版同時安裝。', 'Android 的 AndroidManifest.xml 需改用 @string/app_name，iOS 則建立對應的 scheme 與 build configuration。', 'Flutter 以 --dart-define-from-file 讀取整份 JSON，不必逐項輸入。'],
    traps: [['String.fromEnvironment 沒有使用 const，得到空白或錯誤', '一律寫 const String.fromEnvironment(...)。'], ['以 kReleaseMode 判斷是否為正式環境', '測試版也會使用 release 建置，應使用明確的環境設定。']],
    task: ["定義兩個常數：const apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://localhost:8080')；const showLogs = bool.fromEnvironment('SHOW_LOGS')。", c`const apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://localhost:8080');
const showLogs = bool.fromEnvironment('SHOW_LOGS');`, ["const apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://localhost:8080')", "const showLogs = bool.fromEnvironment('SHOW_LOGS')"], '必須使用 const，才會在編譯時取得設定。'],
    starter: "// TODO：以編譯時設定取代固定值\nconst apiUrl = 'http://localhost:8080';\nconst showLogs = false;\n",
    quiz: ['--dart-define 適合放入哪一項？', ['公開的 API 網址', '付款服務私密金鑰', '資料庫密碼', '管理員密碼'], 0, '編譯進 App 的內容都能被取出。']
  },
  'release-signing': {
    why: '商店以簽章確認更新來自同一位開發者。Android 使用 Play App Signing：Google 保存正式簽章，你以 upload key 上傳；upload key 遺失可以申請重設，沒有啟用時遺失正式金鑰則無法更新。iOS 使用 Apple 的憑證與描述檔，建議由 Xcode 或 Fastlane 管理。\n\n金鑰與密碼不可提交到 Git，存放於密碼管理工具或 CI 的機密設定。\n\n版本格式為 1.2.0+42：前面顯示給使用者，加號後是建置編號，每次上傳都必須增加，不可重複。\n\nAndroid 上傳 App Bundle（flutter build appbundle），iOS 使用 flutter build ipa，需在 macOS 執行。\n\n先以內部測試或 TestFlight 確認正式建置，再分階段發布。商店不能退回舊版，只能停止發布並上傳更高的版本，因此資料庫變更要能與舊版相容。發布前也要準備隱私說明、截圖、測試帳號與審查備註。',
    code: c`// 檔案：android/app/build.gradle.kts
import java.util.Properties

val keystore = Properties().apply {
    val file = rootProject.file("key.properties") // 已加入 .gitignore
    if (file.exists()) file.inputStream().use(::load)
}

android {
    signingConfigs {
        create("release") {
            storeFile = keystore.getProperty("storeFile")?.let(::file)
            storePassword = keystore.getProperty("storePassword")
            keyAlias = keystore.getProperty("keyAlias")
            keyPassword = keystore.getProperty("keyPassword")
        }
    }
    buildTypes {
        release { signingConfig = signingConfigs.getByName("release") }
    }
}
// 檔案：tool/release_check.dart
// 發布前的自動檢查
typedef Version = ({List<int> name, int build});

Version parseVersion(String pubspec) {
  final match = RegExp(r'^version:\s*(\d+)\.(\d+)\.(\d+)\+(\d+)\s*$', multiLine: true).firstMatch(pubspec);
  if (match == null) throw const FormatException('version 必須是 1.2.3+45 的格式');
  return (name: [for (var i = 1; i <= 3; i++) int.parse(match[i]!)], build: int.parse(match[4]!));
}

int compareNames(List<int> a, List<int> b) {
  for (var i = 0; i < 3; i++) {
    if (a[i] != b[i]) return a[i].compareTo(b[i]);
  }
  return 0;
}

List<String> releaseProblems({
  required String pubspec,
  required Version published,
  required String changelog,
  required List<String> trackedFiles,
}) {
  final version = parseVersion(pubspec);
  return [
    if (version.build <= published.build) '建置編號必須大於 §{published.build}',
    if (compareNames(version.name, published.name) < 0) '版本不可低於 §{published.name.join('.')}',
    if (!changelog.contains('## §{version.name.join('.')}\n')) 'CHANGELOG 缺少 §{version.name.join('.')}',
    for (final file in trackedFiles)
      if (RegExp(r'(\.jks|\.keystore|\.p12|\.p8|key\.properties)$').hasMatch(file)) '$file 不可提交到 Git',
  ];
}

void main() {
  const published = (name: [1, 2, 0], build: 41);
  final first = releaseProblems(
    pubspec: 'name: academy\nversion: 1.3.0+41\n',
    published: published,
    changelog: '## 1.2.0\n- 首次發布\n',
    trackedFiles: ['lib/main.dart', 'android/key.properties', 'android/upload.jks'],
  );
  first.forEach(print);

  final fixed = releaseProblems(
    pubspec: 'name: academy\nversion: 1.3.0+42\n',
    published: published,
    changelog: '## 1.3.0\n- 加入離線筆記\n\n## 1.2.0\n',
    trackedFiles: ['lib/main.dart'],
  );
  print(fixed.isEmpty ? '可以上傳' : fixed);
}`,
    out: '建置編號必須大於 41\nCHANGELOG 缺少 1.3.0\nandroid/key.properties 不可提交到 Git\nandroid/upload.jks 不可提交到 Git\n可以上傳',
    walk: ['產生 upload key：keytool -genkey -v -keystore upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload。', '檢查工具放在 CI，有任何問題就停止上傳。', '金鑰一旦提交到 Git，刪除檔案仍留在歷史紀錄，必須更換。', '簽章與商店上傳需要自己的開發者帳號，本課提供設定與檢查方式。'],
    traps: [['使用 debug 簽章建置正式版', '設定 release signingConfig，並以 apksigner 或商店的檢查確認。'], ['只在 debug 模式測試就上傳', '以 release 建置安裝到裝置，檢查權限、混淆與網路。']],
    task: ['寫 bool canUpload(int newBuild, int publishedBuild)：newBuild 大於 publishedBuild 時回傳 true。', c`bool canUpload(int newBuild, int publishedBuild) {
  return newBuild > publishedBuild;
}`, ['newBuild > publishedBuild'], '相同的建置編號會被商店拒絕。'],
    quiz: ['正式版發現嚴重錯誤時，可以如何處理？', ['停止分階段發布，修正後上傳更高的建置編號', '把商店版本退回舊編號', '要求使用者刪除 App', '重新使用相同編號上傳'], 0, '商店只接受更高的編號，因此分階段發布能降低影響。']
  },
  'production-project': {
    why: '這個專案對一個可以運作、但品質不足的課程頁進行稽核。原本的問題包括：圖示按鈕沒有名稱、字體放大後溢出、每次輸入都重建整頁、載入失敗沒有重試，以及錯誤訊息直接顯示技術內容。\n\n稽核依序進行：列出關鍵流程，測量目前狀況，依使用者影響與發生機率排序，修正後加入測試避免再次發生。不要從最有趣的最佳化開始。\n\n先處理會造成資料遺失、無法使用與安全問題的項目，再處理效能與外觀。每一項都要有可以驗證的條件，例如「200% 字體沒有溢出」，而不是「改善無障礙」。\n\n最後整理成發布檢查表：自動測試、真正裝置、無障礙、效能、隱私與復原方式。沒有檢查的項目要明確寫出，不要假設已經通過。',
    code: c`// 檔案：lib/course_page.dart
import 'package:material_ui/material_ui.dart';

class CoursePage extends StatefulWidget {
  const CoursePage({super.key, required this.load});
  final Future<List<String>> Function() load;
  @override
  State<CoursePage> createState() => _CoursePageState();
}

class _CoursePageState extends State<CoursePage> {
  late Future<List<String>> _courses = widget.load();
  final _keyword = ValueNotifier('');

  @override
  void dispose() {
    _keyword.dispose();
    super.dispose();
  }

  void _reload() {
    setState(() {
      _courses = widget.load(); // 使用大括號，避免把 Future 回傳給 setState
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('課程'),
        actions: [IconButton(onPressed: _reload, tooltip: '重新整理', icon: const Icon(Icons.refresh))],
      ),
      body: Column(
        children: [
          Padding(
            padding: const .all(16),
            child: TextField(onChanged: (value) => _keyword.value = value.trim().toLowerCase(), decoration: const InputDecoration(labelText: '搜尋')),
          ),
          Expanded(
            child: FutureBuilder(
              future: _courses,
              builder: (context, snapshot) {
                if (snapshot.connectionState != .done) return const Center(child: CircularProgressIndicator(semanticsLabel: '載入中'));
                if (snapshot.hasError) return LoadError(onRetry: _reload);
                return ValueListenableBuilder(
                  valueListenable: _keyword, // 輸入時只更新清單
                  builder: (context, keyword, _) => CourseList(
                    courses: [for (final course in snapshot.data!) if (course.toLowerCase().contains(keyword)) course],
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class LoadError extends StatelessWidget {
  const LoadError({super.key, required this.onRetry});
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    child: Column(
      children: [
        Semantics(liveRegion: true, child: const Text('無法載入課程，請檢查網路後重試')),
        FilledButton(onPressed: onRetry, child: const Text('重試')),
      ],
    ),
  );
}

class CourseList extends StatelessWidget {
  const CourseList({super.key, required this.courses});
  final List<String> courses;
  @override
  Widget build(BuildContext context) {
    if (courses.isEmpty) return const Center(child: Text('沒有符合的課程'));
    return ListView.builder(
      itemCount: courses.length,
      itemBuilder: (context, index) => ListTile(title: Text(courses[index])), // 不固定高度
    );
  }
}
// 檔案：test/audit_test.dart
import 'package:academy/course_page.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  Future<void> show(WidgetTester tester, Future<List<String>> Function() load, {double textScale = 1}) => tester.pumpWidget(
    MaterialApp(
      builder: (context, child) => MediaQuery(data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(textScale)), child: child!),
      home: CoursePage(load: load),
    ),
  );

  testWidgets('失敗時不顯示技術內容，並能重試', (tester) async {
    var calls = 0;
    await show(tester, () async => ++calls == 1 ? throw Exception('SQL error at 10.0.0.5') : ['Dart']);
    await tester.pumpAndSettle();
    expect(find.textContaining('10.0.0.5'), findsNothing);
    await tester.tap(find.text('重試'));
    await tester.pumpAndSettle();
    expect(find.text('Dart'), findsOneWidget);
  });

  testWidgets('小螢幕與 200% 字體沒有溢出', (tester) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await show(tester, () async => ['從零開始學會 Flutter 版面配置與響應式設計'], textScale: 2);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('一千筆資料只建立可見項目', (tester) async {
    await show(tester, () async => [for (var i = 0; i < 1000; i++) '課程 $i']);
    await tester.pumpAndSettle();
    expect(find.byType(ListTile, skipOffstage: false).evaluate().length, lessThan(30));
  });

  testWidgets('按鈕都有名稱，大小與對比符合規範', (tester) async {
    final handle = tester.ensureSemantics();
    await show(tester, () async => ['Dart', 'Flutter']);
    await tester.pumpAndSettle();
    for (final guideline in [labeledTapTargetGuideline, androidTapTargetGuideline, textContrastGuideline]) {
      await expectLater(tester, meetsGuideline(guideline));
    }
    handle.dispose();
  });
}`,
    out: '✓ 失敗時不顯示技術內容，並能重試\n✓ 小螢幕與 200% 字體沒有溢出\n✓ 一千筆資料只建立可見項目\n✓ 按鈕都有名稱，大小與對比符合規範\n全部通過（4）',
    walk: ['每項稽核結果都有對應測試，之後的修改不會悄悄退步。', '搜尋時只重建清單，輸入框與標題保持不變。', '錯誤說明告訴使用者可以做什麼，技術內容另外回報。', '自動測試無法取代實機的效能、螢幕閱讀器與慢速網路檢查。'],
    traps: [['稽核報告只寫「效能不佳」', '寫明裝置、操作、測量值與目標。'], ['修正後沒有加入測試，下次又出現', '每個重要問題都留下回歸測試。'], ['寫 setState(() => _courses = load())，出現「setState() callback argument returned a Future」', '箭頭函式會回傳 Future，改用大括號。']],
    task: ['寫 int priority({required int impact, required int likelihood, required bool dataLoss})：dataLoss 為 true 時回傳 100，否則回傳 impact * likelihood。', c`int priority({required int impact, required int likelihood, required bool dataLoss}) {
  if (dataLoss) return 100;
  return impact * likelihood;
}`, ['required int impact, required int likelihood, required bool dataLoss', 'if (dataLoss) return 100', 'return impact * likelihood'], '資料遺失一律最優先。'],
    quiz: ['稽核發現多個問題時，應先處理哪一項？', ['會造成資料遺失或無法使用的問題', '最容易修改的顏色', '最有趣的動畫', '檔名格式'], 0, '依使用者影響與發生機率排序。']
  }
};
