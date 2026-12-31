import { code as c } from '../code.js';

export default {
  'flutter-project': {
    why: 'Flutter 以同一份 Dart 程式建立 Android、iOS、網頁與桌面應用。畫面不是使用系統元件，而是由 Flutter 自行繪製，因此各平台外觀一致。\n\nflutter create 會建立 lib（程式）、test（測試）、pubspec.yaml，以及 android、ios、web 等平台資料夾。只有需要權限、圖示、簽章或原生功能時，才修改平台資料夾。\n\n從 Flutter 3.47 起，Material 元件移到獨立的 material_ui 套件，匯入 package:material_ui/material_ui.dart；舊文章常見的 package:flutter/material.dart 已停用，但用法大致相同。\n\nflutter run 之後按 r 進行 hot reload：更新程式並保留目前狀態；按 R 為 hot restart：重新開始。修改 main、全域變數初始值或 enum 時需要 restart，修改原生程式則要重新建置。debug 模式有額外檢查，速度較慢；評估效能使用 --profile，發布使用 --release。',
    code: c`// 檔案：lib/main.dart
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

void main() => runApp(const AcademyApp());

class AcademyApp extends StatelessWidget {
  const AcademyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: '學習筆記',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(colorSchemeSeed: Colors.indigo),
      home: const HomePage(),
    );
  }
}

class HomePage extends StatefulWidget {
  const HomePage({super.key});

  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  int _done = 0; // hot reload 會保留這個值

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('學習筆記')),
      body: Center(
        child: Column(
          mainAxisSize: .min,
          children: [
            Text('已完成 $_done 課', style: Theme.of(context).textTheme.headlineMedium),
            Text(switch (defaultTargetPlatform) {
              .iOS || .android => '手機版',
              _ => '桌面版',
            }),
            if (kDebugMode) const Text('開發模式'),
          ],
        ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => setState(() => _done++),
        icon: const Icon(Icons.check),
        label: const Text('完成一課'),
      ),
    );
  }
}`,
    out: '學習筆記\n已完成 0 課\n手機版\n開發模式\n完成一課\n▶ 按「完成一課」\n學習筆記\n已完成 1 課\n手機版\n開發模式\n完成一課',
    walk: ['執行 flutter create academy，取代 lib/main.dart，再以 flutter run 選擇裝置；新專案已內建 material_ui。', 'const 表示內容不會改變，Flutter 可略過重建。', '把「已完成」改成其他文字並儲存，數字不會歸零。', 'flutter doctor 可檢查各平台的開發環境，flutter devices 列出可用裝置。', '▶ 表示使用者的操作，之後是操作完成的畫面。'],
    traps: [['沿用舊文章的 flutter/material.dart，並與 material_ui 混用，出現型別不符', '全部改為 material_ui，並更新仍使用舊版的套件。'], ['在 debug 模式看到卡頓就開始最佳化', '以 flutter run --profile 在真正的裝置測量。']],
    task: ['寫 class HelloPage extends StatelessWidget，const 建構子含 super.key；build 回傳 const Scaffold(body: Center(child: Text(\'Hello Flutter\')))。', c`class HelloPage extends StatelessWidget {
  const HelloPage({super.key});

  @override
  Widget build(BuildContext context) {
    return const Scaffold(body: Center(child: Text('Hello Flutter')));
  }
}`, ['class HelloPage extends StatelessWidget', 'const HelloPage({super.key})', 'Widget build(BuildContext context)', "const Scaffold(body: Center(child: Text('Hello Flutter')))"], '沒有會改變的資料，使用 StatelessWidget。'],
    quiz: ['修改文字後按 r 進行 hot reload，State 中的計數會如何？', ['保留目前的值', '歸零', '變成 null', '必須重新安裝 App'], 0, 'hot reload 更新程式但保留 State；hot restart 才會重來。']
  },
  'widget-tree': {
    why: 'Flutter 畫面由三棵樹合作。Widget 是不可變的設定說明，每次更新都會重新建立，成本很低；Element 是它在畫面上的實際位置，負責比對新舊 widget 並保存 State；RenderObject 負責計算大小、位置與繪製，建立成本較高，因此會盡量重複使用。\n\n更新時，若同一位置的新舊 widget 型別與 key 相同，Element 與 State 會保留，只更新設定；不同就會移除舊的並重新建立，State 也隨之消失。\n\nBuildContext 其實就是 Element，代表目前位置，因此 Theme.of(context) 能往上尋找最近的祖先。若在同一個 build 內建立 Theme，再以同一個 context 尋找，會找不到，需要以 Builder 或拆成新的 widget 取得較下層的 context。\n\n由上層提供資料給許多下層時，使用 InheritedWidget；資料改變時，只有曾經讀取它的 widget 會重建。Provider、Riverpod 等工具都建立在相近的概念上。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: TreeDemo()));

// 提供資料給所有下層
class CourseScope extends InheritedWidget {
  const CourseScope({super.key, required this.title, required super.child});
  final String title;

  static String of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<CourseScope>()!.title;

  @override
  bool updateShouldNotify(CourseScope oldWidget) => title != oldWidget.title;
}

class TreeDemo extends StatefulWidget {
  const TreeDemo({super.key});
  @override
  State<TreeDemo> createState() => _TreeDemoState();
}

class _TreeDemoState extends State<TreeDemo> {
  bool _framed = false;
  String _title = 'Dart';

  @override
  Widget build(BuildContext context) {
    const counter = Counter();
    return Scaffold(
      body: CourseScope(
        title: _title,
        child: Column(
          children: [
            const SizedBox(height: 40),
            _framed ? const Card(child: counter) : counter, // 位置的型別改變，State 會重新建立
            const TitleText(), // const 不會因上層重建而重建，但資料改變時會更新
            const Unrelated(),
            TextButton(onPressed: () => setState(() => _framed = !_framed), child: const Text('切換外框')),
            TextButton(onPressed: () => setState(() => _title = 'Flutter'), child: const Text('改變課程')),
          ],
        ),
      ),
    );
  }
}

class TitleText extends StatelessWidget {
  const TitleText({super.key});
  @override
  Widget build(BuildContext context) {
    debugPrint('重建 TitleText');
    return Text('課程 §{CourseScope.of(context)}');
  }
}

class Unrelated extends StatelessWidget {
  const Unrelated({super.key});
  @override
  Widget build(BuildContext context) {
    debugPrint('重建 Unrelated');
    return const Text('固定內容');
  }
}

class Counter extends StatefulWidget {
  const Counter({super.key});
  @override
  State<Counter> createState() => _CounterState();
}

class _CounterState extends State<Counter> {
  int _count = 0;
  @override
  Widget build(BuildContext context) => TextButton(onPressed: () => setState(() => _count++), child: Text('計數 $_count'));
}`,
    out: '› 重建 TitleText\n› 重建 Unrelated\n計數 0\n課程 Dart\n固定內容\n切換外框\n改變課程\n▶ 按「計數 0」\n計數 1\n課程 Dart\n固定內容\n切換外框\n改變課程\n▶ 按「改變課程」\n› 重建 TitleText\n計數 1\n課程 Flutter\n固定內容\n切換外框\n改變課程\n▶ 按「切換外框」\n計數 0\n課程 Flutter\n固定內容\n切換外框\n改變課程',
    walk: ['› 開頭是主控台的輸出。', '改變課程時，只有讀取 CourseScope 的 TitleText 重建。', '加上外框後，原位置從 Counter 變成 Card，計數因此歸零。', '需要在切換時保留狀態，可把資料提升到上層，或讓結構保持固定。'],
    traps: [['把畫面拆成 Widget buildHeader() 方法，每次都全部重建', '拆成獨立的 StatelessWidget 並使用 const。'], ['出現「Scaffold.of() called with a context that does not contain a Scaffold」', 'context 位於 Scaffold 上方，改用 Builder 或子 widget。']],
    task: ['寫 class ScoreScope extends InheritedWidget：const 建構子有 super.key、required this.score、required super.child；final int score；updateShouldNotify 比較 score 是否不同。', c`class ScoreScope extends InheritedWidget {
  const ScoreScope({super.key, required this.score, required super.child});

  final int score;

  @override
  bool updateShouldNotify(ScoreScope oldWidget) => score != oldWidget.score;
}`, ['class ScoreScope extends InheritedWidget', 'required this.score', 'required super.child', 'bool updateShouldNotify(ScoreScope oldWidget)', 'score != oldWidget.score'], 'updateShouldNotify 決定讀取者是否需要重建。'],
    quiz: ['更新畫面時，什麼情況會保留 State？', ['同一位置的 widget 型別與 key 都相同', '只要文字相同', '每次都會保留', '只有使用 const 時'], 0, 'Element 以型別與 key 判斷是否為同一個。']
  },
  constraints: {
    why: 'Flutter 版面有一條規則：限制往下傳，大小往上回報，位置由父元件決定。父元件告訴子元件最小與最大寬高，子元件在範圍內選擇大小，再由父元件放到適當位置。\n\n因此子元件設定的寬度不一定生效。螢幕給的是緊限制（最小等於最大），直接放一個 Container(width: 100) 會被撐滿；外面加上 Center，限制變寬鬆，才會是 100。\n\n無界限制（最大為無限）出現在可捲動區域與 Column 的主軸方向。需要盡量擴張的元件遇到無界限制，就會出現「unbounded height」錯誤，例如 Column 內直接放 ListView，要以 Expanded 提供剩餘空間。\n\nLayoutBuilder 可以取得父元件給的限制，依可用寬度選擇版面，比查看整個螢幕寬度更準確。遇到問題先問：父元件給了什麼限制？可使用 DevTools 的 Layout Explorer 查看。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: Scaffold(body: ConstraintDemo())));

// 顯示父元件給的限制
class Probe extends StatelessWidget {
  const Probe(this.name, {super.key, this.child});
  final String name;
  final Widget? child;

  static String _format(double value) => value.isInfinite ? '無限' : value.toStringAsFixed(0);

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      final BoxConstraints(:minWidth, :maxWidth, :maxHeight) = constraints;
      debugPrint('$name：寬 §{_format(minWidth)}–§{_format(maxWidth)}，高最多 §{_format(maxHeight)}');
      return child ?? const SizedBox();
    },
  );
}

class ConstraintDemo extends StatelessWidget {
  const ConstraintDemo({super.key});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        const SizedBox(width: 300, height: 40, child: Probe('SizedBox 內')),
        const SizedBox(width: 300, height: 40, child: Center(child: Probe('Center 內'))),
        const SizedBox(width: 300, height: 40, child: Padding(padding: .all(10), child: Probe('Padding 內'))),
        ConstrainedBox(constraints: const BoxConstraints(maxWidth: 200), child: const Probe('最大寬度 200')),
        const Row(children: [Probe('Row 內'), Expanded(child: Probe('Expanded 內'))]),
        const Expanded(child: ResponsiveCourses()),
      ],
    );
  }
}

class ResponsiveCourses extends StatelessWidget {
  const ResponsiveCourses({super.key});

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      const list = Center(child: Text('課程清單'));
      const detail = Center(child: Text('課程內容'));
      if (constraints.maxWidth < 600) return list;
      return const Row(children: [SizedBox(width: 240, child: list), Expanded(child: detail)]);
    },
  );
}`,
    out: '› SizedBox 內：寬 300–300，高最多 40\n› Center 內：寬 0–300，高最多 40\n› Padding 內：寬 280–280，高最多 20\n› 最大寬度 200：寬 0–200，高最多 無限\n› Row 內：寬 0–無限，高最多 無限\n› Expanded 內：寬 400–400，高最多 無限\n課程清單\n▶ 寬度改為 800\n› Expanded 內：寬 800–800，高最多 無限\n課程清單　課程內容',
    walk: ['SizedBox 給緊限制，最小與最大都是 300；Center 則把最小改為 0。', 'Padding 先扣除兩側的空間，再把剩餘範圍傳給子元件。', 'Row 內沒有 Expanded 的子元件，寬度沒有上限。', '寬度改為 800 時，同一個元件自動改為左右兩欄。'],
    traps: [['Column 內放 ListView，出現 Vertical viewport was given unbounded height', '以 Expanded 包住 ListView，讓它使用剩餘空間。'], ['以 MediaQuery 的螢幕寬度決定版面，放到側邊欄後錯誤', '使用 LayoutBuilder 依實際可用寬度判斷。']],
    task: ['寫 Widget adaptive(Widget narrow, Widget wide)：回傳 LayoutBuilder，builder 在 constraints.maxWidth < 600 時回傳 narrow，否則回傳 wide。', c`Widget adaptive(Widget narrow, Widget wide) {
  return LayoutBuilder(
    builder: (context, constraints) {
      if (constraints.maxWidth < 600) return narrow;
      return wide;
    },
  );
}`, ['LayoutBuilder(', 'builder: (context, constraints)', 'constraints.maxWidth < 600', 'return narrow', 'return wide'], 'constraints 是父元件給的範圍。'],
    quiz: ['Container(width: 100) 直接放在螢幕最外層，為什麼會占滿整個畫面？', ['父元件給的是緊限制，不能自行選擇大小', 'width 的單位是百分比', 'Container 不支援 width', '需要加上 const'], 0, '以 Center 或 Align 包住後，才會有選擇大小的空間。']
  },
  'row-column-flex': {
    why: 'Row 水平排列，Column 垂直排列。主軸是排列方向，以 mainAxisAlignment 決定分布；交叉軸是另一個方向，以 crossAxisAlignment 決定對齊。spacing 設定元件之間的距離。\n\n排列分兩步：先讓沒有彈性的元件決定大小，再把剩餘空間依比例分給 Expanded 與 Flexible。Expanded 必須填滿分到的空間，Flexible 可以比較小。\n\n子元件總寬超過可用空間時，會出現黃黑條紋的 overflow。文字通常以 Expanded 包住，再設定 overflow: TextOverflow.ellipsis；多個標籤改用 Wrap 自動換行；內容可能超過螢幕時使用可捲動元件。\n\nStack 讓元件重疊，Positioned 指定邊距，適合徽章與圖片上的文字。Stack 的大小由沒有定位的子元件決定。一般版面優先使用 Row 與 Column，不要以固定座標排列，否則不同螢幕會錯位。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(
  const MaterialApp(
    home: Scaffold(
      body: SafeArea(
        child: Padding(
          padding: .all(16),
          child: Column(
            crossAxisAlignment: .stretch,
            spacing: 12,
            children: [
              CourseRow(title: '從零開始學會 Flutter 版面配置與響應式設計的完整課程', minutes: 45, unread: 3),
              CourseRow(title: 'Dart', minutes: 5, unread: 0),
              TagList(tags: ['Dart', 'Flutter', 'Widget', 'Material 3', 'Riverpod', 'SQLite']),
              Spacer(), // 占用剩餘空間，把按鈕推到底部
              ActionBar(),
            ],
          ),
        ),
      ),
    ),
  ),
);

class CourseRow extends StatelessWidget {
  const CourseRow({super.key, required this.title, required this.minutes, required this.unread});
  final String title;
  final int minutes;
  final int unread;

  @override
  Widget build(BuildContext context) {
    return Row(
      spacing: 12,
      children: [
        Stack(
          clipBehavior: .none,
          children: [
            const CircleAvatar(child: Icon(Icons.book)),
            if (unread > 0) PositionedDirectional(top: -4, end: -4, child: Badge(label: Text('$unread'))),
          ],
        ),
        Expanded(child: Text(title, maxLines: 1, overflow: .ellipsis)), // 剩餘寬度給標題
        Text('$minutes 分'),
      ],
    );
  }
}

class TagList extends StatelessWidget {
  const TagList({super.key, required this.tags});
  final List<String> tags;

  @override
  Widget build(BuildContext context) => Wrap(spacing: 8, runSpacing: 4, children: [for (final tag in tags) Chip(label: Text(tag))]);
}

class ActionBar extends StatelessWidget {
  const ActionBar({super.key});

  @override
  Widget build(BuildContext context) {
    return Row(
      spacing: 8,
      children: [
        Expanded(child: OutlinedButton(onPressed: () {}, child: const Text('略過'))),
        Expanded(flex: 2, child: FilledButton(onPressed: () {}, child: const Text('開始學習'))), // 兩倍寬
      ],
    );
  }
}`,
    out: '3\n從零開始學會 Flutter 版面配置與響應式設計的完整課程　45 分\nDart　5 分\nDart　Flutter　Widget　Material 3\nRiverpod　SQLite\n略過　開始學習\n▶ 寬度改為 800\n3\n從零開始學會 Flutter 版面配置與響應式設計的完整課程　45 分\nDart　5 分\nDart　Flutter　Widget　Material 3　Riverpod　SQLite\n略過　開始學習',
    walk: ['標題使用 Expanded，因此時間一定完整顯示，過長的標題以省略號結尾。', 'Wrap 依寬度換行，寬度改變時自動重新排列。', 'PositionedDirectional 的 end 在阿拉伯文等由右至左的語言會自動換邊。', 'flex: 2 讓主要按鈕的寬度約為另一個的兩倍。'],
    traps: [['Row 內放長文字而出現 overflow', '以 Expanded 包住文字。'], ['在可捲動的 Column 內使用 Expanded 或 Spacer', '捲動方向沒有上限，無法計算剩餘空間。改用固定間距。']],
    task: ['寫 Widget courseTile(String title)：回傳 Row，children 依序為 const Icon(Icons.book)、以 Expanded 包住的 Text(title, overflow: TextOverflow.ellipsis)、const Icon(Icons.chevron_right)。', c`Widget courseTile(String title) {
  return Row(
    children: [
      const Icon(Icons.book),
      Expanded(child: Text(title, overflow: TextOverflow.ellipsis)),
      const Icon(Icons.chevron_right),
    ],
  );
}`, ['Row(', 'const Icon(Icons.book)', 'Expanded(child: Text(title, overflow: TextOverflow.ellipsis))', 'const Icon(Icons.chevron_right)'], '圖示先取得固定大小，文字使用剩餘空間。'],
    quiz: ['Expanded 與 Flexible 的差別是什麼？', ['Expanded 必須填滿分到的空間，Flexible 可以較小', 'Expanded 只能用於 Column', 'Flexible 不參與分配', '兩者完全相同'], 0, 'Expanded 等同 Flexible(fit: FlexFit.tight)。']
  },
  'scrolling-lists': {
    why: '少量固定內容可用 SingleChildScrollView 或 ListView(children)；項目很多或數量未知時使用 ListView.builder，只建立畫面附近的項目，一萬筆也能保持流暢。\n\nListView.separated 加入分隔線；GridView.builder 排成格狀，以 maxCrossAxisExtent 指定每格最大寬度，欄數便會依螢幕調整。項目高度固定時設定 itemExtent 或 prototypeItem，捲動計算更快。\n\n需要在同一個捲動範圍混合標題、清單與格狀內容時，使用 CustomScrollView 搭配 sliver：SliverAppBar 可收合，SliverList 與 SliverGrid 仍按需要建立項目。不要把 ListView 放進另一個可捲動元件並設定 shrinkWrap: true，這會一次建立所有項目。\n\nRefreshIndicator 提供下拉更新。載入更多時，接近底部才請求，並防止重複送出。清單同時要處理載入中、沒有資料與失敗。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(MaterialApp(home: CourseListPage(load: loadPage)));

Future<List<String>> loadPage(int page) async {
  await Future<void>.delayed(const Duration(milliseconds: 300));
  return page > 3 ? [] : [for (var i = 1; i <= 20; i++) '課程 §{(page - 1) * 20 + i}'];
}

class CourseListPage extends StatefulWidget {
  const CourseListPage({super.key, required this.load});
  final Future<List<String>> Function(int page) load;
  @override
  State<CourseListPage> createState() => _CourseListPageState();
}

class _CourseListPageState extends State<CourseListPage> {
  final _controller = ScrollController();
  final _items = <String>[];
  int _page = 0;
  bool _loading = false;
  bool _finished = false;
  final _built = <int>{};

  @override
  void initState() {
    super.initState();
    _controller.addListener(() {
      if (_controller.position.extentAfter < 300) _loadMore(); // 接近底部
    });
    _loadMore();
  }

  Future<void> _loadMore() async {
    if (_loading || _finished) return; // 避免重複請求
    setState(() => _loading = true);
    final next = await widget.load(_page + 1);
    if (!mounted) return;
    setState(() {
      _page++;
      _items.addAll(next);
      _finished = next.isEmpty;
      _loading = false;
    });
    debugPrint('載入第 $_page 頁，共 §{_items.length} 筆，已建立 §{_built.length} 個項目');
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: CustomScrollView(
        controller: _controller,
        slivers: [
          const SliverAppBar(title: Text('全部課程'), pinned: true),
          SliverGrid.extent(
            maxCrossAxisExtent: 200,
            childAspectRatio: 3,
            children: const [Center(child: Text('推薦 A')), Center(child: Text('推薦 B'))],
          ),
          SliverFixedExtentList.builder(
            itemExtent: 100,
            itemCount: _items.length,
            itemBuilder: (context, index) {
              _built.add(index);
              return ListTile(title: Text(_items[index]));
            },
          ),
          SliverToBoxAdapter(
            child: Padding(
              padding: const .all(24),
              child: Center(child: Text(_loading ? '載入中…' : _finished ? '沒有更多課程' : '')),
            ),
          ),
        ],
      ),
    );
  }
}`,
    out: '全部課程\n推薦 A　推薦 B\n載入中…\n▶ 等待 0.4 秒\n› 載入第 1 頁，共 20 筆，已建立 0 個項目\n全部課程\n推薦 A　推薦 B\n課程 1\n課程 2\n課程 3\n課程 4\n課程 5\n課程 6\n課程 7\n▶ 捲動到「課程 12」\n全部課程\n課程 12\n課程 13\n課程 14\n課程 15\n課程 16\n課程 17\n課程 18\n課程 19\n▶ 等待 0.4 秒\n› 載入第 2 頁，共 40 筆，已建立 20 個項目\n（畫面不變）',
    walk: ['捲動後仍只建立看過與附近的項目，而不是全部。', 'pinned 讓標題在捲動時保留在上方。', '推薦區塊與清單共用同一個捲動範圍。', 'extentAfter 是下方剩餘距離，小於 300 就先載入，使用者不必等待。'],
    traps: [['ListView 放進 Column，再加 shrinkWrap: true，資料多時嚴重卡頓', '改用 CustomScrollView 與 sliver。'], ['在 itemBuilder 中發送請求', '捲動時會重複執行。移到 controller 或狀態管理。']],
    task: ['寫 Widget courseList(List<String> titles)：回傳 ListView.builder，itemCount 為 titles.length，itemBuilder 回傳 ListTile(title: Text(titles[index]))。', c`Widget courseList(List<String> titles) {
  return ListView.builder(
    itemCount: titles.length,
    itemBuilder: (context, index) => ListTile(title: Text(titles[index])),
  );
}`, ['ListView.builder(', 'itemCount: titles.length', 'itemBuilder: (context, index)', 'ListTile(title: Text(titles[index]))'], 'itemBuilder 只會為需要顯示的項目執行。'],
    quiz: ['顯示 10,000 筆資料時，為什麼使用 ListView.builder？', ['只建立畫面附近的項目', '可以自動下載資料', '會自動排序', '不需要捲動'], 0, 'ListView(children) 會先建立全部項目。']
  },
  'stateful-lifecycle': {
    why: 'StatefulWidget 把會改變的資料放在 State。Widget 可能一直重新建立，State 則在同一位置持續存在，直到被移除。\n\n生命週期依序是：initState 執行一次，適合建立 controller 與開始載入；didChangeDependencies 在 initState 之後，以及依賴的 InheritedWidget 改變時執行；build 可能執行很多次，必須快速且沒有副作用；didUpdateWidget 在上層傳入新設定時執行，若資料來源改變就要重新載入；dispose 釋放 controller、計時器與訂閱。\n\nsetState 通知框架狀態已改變，需要重建。只在回呼中做同步指定，不要放入 async 函式。\n\nawait 之後畫面可能已被移除，因此在使用 setState 或 context 前檢查 mounted。App 進入背景與回到前景則以 AppLifecycleListener 監聽，可用來暫停影片或儲存草稿。',
    code: c`import 'dart:async';

import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: LessonPage()));

class LessonPage extends StatefulWidget {
  const LessonPage({super.key});
  @override
  State<LessonPage> createState() => _LessonPageState();
}

class _LessonPageState extends State<LessonPage> {
  int _id = 1;
  bool _visible = true;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          if (_visible) LessonTimer(lessonId: _id),
          TextButton(onPressed: () => setState(() => _id++), child: const Text('下一課')),
          TextButton(onPressed: () => setState(() => _visible = false), child: const Text('關閉')),
        ],
      ),
    ),
  );
}

class LessonTimer extends StatefulWidget {
  const LessonTimer({super.key, required this.lessonId});
  final int lessonId;
  @override
  State<LessonTimer> createState() => _LessonTimerState();
}

class _LessonTimerState extends State<LessonTimer> {
  late final Timer _timer;
  late final AppLifecycleListener _lifecycle;
  int _seconds = 0;
  bool _paused = false;
  String _title = '載入中…';

  @override
  void initState() {
    super.initState();
    debugPrint('initState');
    _timer = Timer.periodic(const Duration(seconds: 1), (_) {
      if (!_paused) setState(() => _seconds++);
    });
    _lifecycle = AppLifecycleListener(onHide: () => _paused = true, onShow: () => _paused = false);
    _load();
  }

  @override
  void didUpdateWidget(LessonTimer oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.lessonId != widget.lessonId) {
      debugPrint('didUpdateWidget §{oldWidget.lessonId} → §{widget.lessonId}');
      _seconds = 0; // 之後一定會 build，不需要 setState
      _title = '載入中…';
      _load();
    }
  }

  Future<void> _load() async {
    final id = widget.lessonId;
    await Future<void>.delayed(const Duration(milliseconds: 500));
    if (!mounted || id != widget.lessonId) return; // 已關閉，或已換到其他課
    setState(() => _title = '第 $id 課');
  }

  @override
  void dispose() {
    debugPrint('dispose');
    _timer.cancel();
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Text('$_title：$_seconds 秒');
}`,
    out: '› initState\n載入中…：0 秒\n下一課\n關閉\n▶ 等待 1.5 秒\n第 1 課：1 秒\n下一課\n關閉\n▶ 按「下一課」\n› didUpdateWidget 1 → 2\n第 2 課：1 秒\n下一課\n關閉\n▶ App 進入背景\n（畫面不變）\n▶ 等待 3 秒\n（畫面不變）\n▶ App 進入前景\n（畫面不變）\n▶ 等待 1 秒\n第 2 課：2 秒\n下一課\n關閉\n▶ 按「關閉」\n› dispose\n下一課\n關閉',
    walk: ['換到第 2 課時 State 沒有重建，因此要在 didUpdateWidget 重新載入。', '進入背景的時間不計入學習時間。', '關閉後計時器已取消，不會再呼叫 setState。', '載入途中若又切換課程，比對 id 可避免顯示舊資料。'],
    traps: [['在 build 中呼叫 API，每次重建都送出請求', '移到 initState 或狀態管理。'], ['await 之後直接使用 context，畫面已關閉而出錯', '先檢查 if (!mounted) return。']],
    task: ['完成 State：late final TextEditingController _controller；initState 中先呼叫 super.initState()，再建立 TextEditingController(text: \'Dart\')；dispose 中先 _controller.dispose()，再 super.dispose()。', c`class NoteField extends StatefulWidget {
  const NoteField({super.key});

  @override
  State<NoteField> createState() => _NoteFieldState();
}

class _NoteFieldState extends State<NoteField> {
  late final TextEditingController _controller;

  @override
  void initState() {
    super.initState();
    _controller = TextEditingController(text: 'Dart');
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => TextField(controller: _controller);
}`, ['late final TextEditingController _controller', 'super.initState();\n    _controller = TextEditingController(text: \'Dart\')', '_controller.dispose();\n    super.dispose()'], 'initState 先呼叫 super，dispose 最後才呼叫 super。'],
    starter: c`class NoteField extends StatefulWidget {
  const NoteField({super.key});

  @override
  State<NoteField> createState() => _NoteFieldState();
}

class _NoteFieldState extends State<NoteField> {
  // TODO：宣告 controller，並完成 initState 與 dispose

  @override
  Widget build(BuildContext context) => const TextField();
}`,
    quiz: ['上層傳入新的 lessonId 時，State 會呼叫哪個方法？', ['didUpdateWidget', 'initState', 'dispose', 'createState'], 0, 'State 會保留，因此 initState 不會再執行。']
  },
  keys: {
    why: 'Flutter 以位置與型別比對新舊 widget。同一層有多個相同型別、又會重新排序或刪除的項目時，只靠位置無法辨認，State 可能跑到錯誤的項目上，例如勾選狀態留在原位置。Key 用來說明誰是誰。\n\nValueKey 使用固定編號，最常用；ObjectKey 以物件本身識別；UniqueKey 每次都不同，會強迫重建，不應在 build 中建立。使用索引當作 key 等於沒有 key，因為順序改變後索引也跟著改變。\n\nKey 要放在同一層清單的最外層元件，而不是裡面的 Text。\n\n改變 key 可以刻意重設 State，例如切換使用者時清空整個表單。GlobalKey 能在整棵樹中找到元件並保留 State，常見於 Form；它的成本較高，不要用來從外部操作子元件，應改由上層保存狀態。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: TodoPage()));

class TodoPage extends StatefulWidget {
  const TodoPage({super.key});
  @override
  State<TodoPage> createState() => _TodoPageState();
}

class _TodoPageState extends State<TodoPage> {
  final _items = [(id: 1, title: '讀 Dart'), (id: 2, title: '寫作業'), (id: 3, title: '複習')];
  int _formVersion = 0;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            const Text('沒有 key'),
            for (final item in _items) TodoTile(title: item.title),
            const Text('使用 ValueKey'),
            for (final item in _items) TodoTile(key: ValueKey(item.id), title: item.title),
            TextButton(onPressed: () => setState(() => _items.removeAt(0)), child: const Text('刪除第一項')),
            Memo(key: ValueKey('memo-$_formVersion')), // 改變 key 會重設內容
            TextButton(onPressed: () => setState(() => _formVersion++), child: const Text('清空備忘')),
          ],
        ),
      ),
    );
  }
}

class TodoTile extends StatefulWidget {
  const TodoTile({super.key, required this.title});
  final String title;
  @override
  State<TodoTile> createState() => _TodoTileState();
}

class _TodoTileState extends State<TodoTile> {
  late final String _created = widget.title; // 示範 State 屬於哪個項目

  @override
  Widget build(BuildContext context) => Text('§{widget.title}（狀態來自 $_created）');
}

class Memo extends StatefulWidget {
  const Memo({super.key});
  @override
  State<Memo> createState() => _MemoState();
}

class _MemoState extends State<Memo> {
  int _lines = 0;
  @override
  Widget build(BuildContext context) => TextButton(onPressed: () => setState(() => _lines++), child: Text('備忘 $_lines 行'));
}`,
    out: '沒有 key\n讀 Dart（狀態來自 讀 Dart）\n寫作業（狀態來自 寫作業）\n複習（狀態來自 複習）\n使用 ValueKey\n讀 Dart（狀態來自 讀 Dart）\n寫作業（狀態來自 寫作業）\n複習（狀態來自 複習）\n刪除第一項\n備忘 0 行\n清空備忘\n▶ 按「備忘 0 行」\n沒有 key\n讀 Dart（狀態來自 讀 Dart）\n寫作業（狀態來自 寫作業）\n複習（狀態來自 複習）\n使用 ValueKey\n讀 Dart（狀態來自 讀 Dart）\n寫作業（狀態來自 寫作業）\n複習（狀態來自 複習）\n刪除第一項\n備忘 1 行\n清空備忘\n▶ 按「刪除第一項」\n沒有 key\n寫作業（狀態來自 讀 Dart）\n複習（狀態來自 寫作業）\n使用 ValueKey\n寫作業（狀態來自 寫作業）\n複習（狀態來自 複習）\n刪除第一項\n備忘 1 行\n清空備忘\n▶ 按「清空備忘」\n沒有 key\n寫作業（狀態來自 讀 Dart）\n複習（狀態來自 寫作業）\n使用 ValueKey\n寫作業（狀態來自 寫作業）\n複習（狀態來自 複習）\n刪除第一項\n備忘 0 行\n清空備忘',
    walk: ['沒有 key 時，刪除第一項後狀態錯位：「寫作業」使用了「讀 Dart」的狀態。', '有 ValueKey 時，每個狀態跟著自己的項目。', '真正的專案中，錯位的可能是勾選、輸入內容或展開狀態。', 'Memo 換成新的 key 後建立全新的 State。'],
    traps: [['使用 ValueKey(index)', '刪除後索引重新編號，問題依舊。使用資料的固定編號。'], ['在 build 中寫 key: UniqueKey()，輸入框每打一個字就失去焦點', '每次都被視為新元件。改用固定的 key。']],
    task: ['寫 Widget todoList(List<(int, String)> items)：回傳 ListView，children 以 for (final (id, title) in items) 建立 ListTile(key: ValueKey(id), title: Text(title))。', c`Widget todoList(List<(int, String)> items) {
  return ListView(
    children: [
      for (final (id, title) in items) ListTile(key: ValueKey(id), title: Text(title)),
    ],
  );
}`, ['ListView(', 'for (final (id, title) in items)', 'ListTile(key: ValueKey(id), title: Text(title))'], 'key 使用資料本身的編號。'],
    quiz: ['清單可以拖曳排序時，每個項目應使用什麼 key？', ['ValueKey(項目編號)', 'ValueKey(索引)', 'UniqueKey()', '不需要 key'], 0, '編號不會因順序改變，State 才能跟著項目。']
  },
  'theme-material': {
    why: 'ThemeData 集中管理顏色、文字與元件樣式，修改一處就能更新整個 App。畫面中不要直接寫固定色碼，而是取用 Theme.of(context).colorScheme。\n\nColorScheme.fromSeed 由一個主色產生整組協調的顏色，並分別提供淺色與深色版本。顏色以用途命名：primary 是主要動作，onPrimary 是放在它上面的文字；surface 是背景，onSurface 是上面的文字。成對使用就能維持足夠對比。\n\n文字使用 textTheme，例如 titleLarge 與 bodyMedium，會跟隨系統字體大小。元件的統一樣式寫在 filledButtonTheme、inputDecorationTheme 等設定。\n\n自訂的設計 token，例如間距與「已完成」顏色，以 ThemeExtension 加入，深淺主題各自提供，切換時也能平滑過渡。themeMode 為 system 時跟隨裝置設定。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(const ThemeDemo());

// 自訂的設計 token
@immutable
class StatusColors extends ThemeExtension<StatusColors> {
  const StatusColors({required this.done, required this.onDone});
  final Color done;
  final Color onDone;

  @override
  StatusColors copyWith({Color? done, Color? onDone}) => StatusColors(done: done ?? this.done, onDone: onDone ?? this.onDone);

  @override
  StatusColors lerp(StatusColors? other, double t) =>
      other == null ? this : StatusColors(done: Color.lerp(done, other.done, t)!, onDone: Color.lerp(onDone, other.onDone, t)!);
}

ThemeData buildTheme(Brightness brightness) {
  final dark = brightness == .dark;
  return ThemeData(
    colorScheme: .fromSeed(seedColor: const Color(0xFF3F51B5), brightness: brightness),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(minimumSize: const Size(120, 48), shape: RoundedRectangleBorder(borderRadius: .circular(12))),
    ),
    extensions: [
      dark
          ? const StatusColors(done: Color(0xFF8FD694), onDone: Color(0xFF00390B))
          : const StatusColors(done: Color(0xFF1B6E2D), onDone: Colors.white),
    ],
  );
}

class ThemeDemo extends StatefulWidget {
  const ThemeDemo({super.key});
  @override
  State<ThemeDemo> createState() => _ThemeDemoState();
}

class _ThemeDemoState extends State<ThemeDemo> {
  ThemeMode _mode = .light;

  @override
  Widget build(BuildContext context) => MaterialApp(
    theme: buildTheme(.light),
    darkTheme: buildTheme(.dark),
    themeMode: _mode,
    home: Scaffold(
      appBar: AppBar(title: const Text('主題')),
      body: Column(
        children: [
          const StatusCard(),
          FilledButton(onPressed: () => setState(() => _mode = _mode == .light ? .dark : .light), child: const Text('切換主題')),
        ],
      ),
    ),
  );
}

class StatusCard extends StatelessWidget {
  const StatusCard({super.key});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final status = theme.extension<StatusColors>()!;
    return Container(
      color: status.done,
      padding: const .all(16),
      child: Column(
        children: [
          Text('已完成', style: theme.textTheme.titleLarge?.copyWith(color: status.onDone)),
          Text('對比 §{contrast(status.done, status.onDone).toStringAsFixed(1)}，§{theme.brightness.name}', style: TextStyle(color: status.onDone)),
        ],
      ),
    );
  }
}

// WCAG 一般文字至少需要 4.5
double contrast(Color a, Color b) {
  final (first, second) = (a.computeLuminance() + 0.05, b.computeLuminance() + 0.05);
  return first > second ? first / second : second / first;
}`,
    out: '主題\n已完成\n對比 6.3，light\n切換主題\n▶ 按「切換主題」\n主題\n已完成\n對比 7.7，dark\n切換主題',
    walk: ['淺色與深色主題使用相同元件，只有顏色不同。', 'StatusCard 不知道目前是哪個主題，只取用語意名稱。', '兩組顏色的對比都超過 4.5，文字容易閱讀。', '切換後 MaterialApp 以動畫過渡，lerp 負責計算中間顏色。'],
    traps: [['寫死 Colors.black 的文字，深色模式看不見', '使用 colorScheme.onSurface。'], ['為每個按鈕個別設定樣式，逐漸不一致', '集中在 ThemeData 的元件主題。']],
    task: ['寫 Widget badge(BuildContext context, String label)：取得 final colors = Theme.of(context).colorScheme；回傳 Container，color 為 colors.primary，child 為 Text，樣式為 TextStyle(color: colors.onPrimary)。', c`Widget badge(BuildContext context, String label) {
  final colors = Theme.of(context).colorScheme;
  return Container(
    color: colors.primary,
    child: Text(label, style: TextStyle(color: colors.onPrimary)),
  );
}`, ['Theme.of(context).colorScheme', 'color: colors.primary', 'TextStyle(color: colors.onPrimary)'], 'primary 與 onPrimary 成對使用，才能保證對比。'],
    quiz: ['放在 primary 背景上的文字，應使用哪個顏色？', ['onPrimary', 'primary', 'surface', '固定的黑色'], 0, 'on 開頭的顏色專門放在對應背景上。']
  },
  'assets-fonts': {
    why: '隨 App 提供的檔案稱為 assets，需要在 pubspec.yaml 列出；列出資料夾並以斜線結尾，只包含該層檔案，子資料夾要另外列出。\n\n圖片應提供多種解析度：放在 2.0x 與 3.0x 資料夾，Flutter 依螢幕密度選擇。網路圖片使用 Image.network，一定要處理載入中與失敗，並以 cacheWidth 限制解碼大小，避免為小圖示載入數千像素的照片。\n\n自訂字型在 fonts 區段列出，指定 family 與 weight。中文字型檔案很大，應只納入需要的字重，並確認授權；沒有自訂時會使用系統字型。\n\n圖示優先使用 Icons；發布時會移除沒有使用的圖示。讀取文字或 JSON 使用 rootBundle 或 DefaultAssetBundle，後者可在測試中替換。有意義的圖片加上 semanticLabel，純裝飾則設定 excludeFromSemantics。',
    code: c`# 檔案：pubspec.yaml
name: asset_lab
publish_to: none
environment:
  sdk: ^3.14.0
dependencies:
  flutter:
    sdk: flutter
  material_ui: ^1.1.0
dev_dependencies:
  flutter_test:
    sdk: flutter
flutter:
  uses-material-design: true
  assets:
    - assets/courses.json
    - assets/images/
// 檔案：assets/courses.json
[{"title": "Dart", "image": "assets/images/dart.png"}, {"title": "Flutter", "image": "assets/images/missing.png"}]
// 檔案：lib/main.dart
import 'dart:convert';

import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: Scaffold(body: CourseGallery())));

typedef Course = ({String title, String image});

Future<List<Course>> loadCourses(AssetBundle bundle) async {
  final json = jsonDecode(await bundle.loadString('assets/courses.json')) as List;
  return [
    for (final item in json)
      if (item case {'title': String title, 'image': String image}) (title: title, image: image),
  ];
}

class CourseGallery extends StatefulWidget {
  const CourseGallery({super.key});
  @override
  State<CourseGallery> createState() => _CourseGalleryState();
}

class _CourseGalleryState extends State<CourseGallery> {
  Future<List<Course>>? _courses;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _courses ??= loadCourses(DefaultAssetBundle.of(context)); // 只載入一次
  }

  @override
  Widget build(BuildContext context) => FutureBuilder(
    future: _courses,
    builder: (context, snapshot) => switch (snapshot) {
      AsyncSnapshot(hasError: true) => const Text('無法載入課程'),
      AsyncSnapshot(:final data?) => Column(children: [for (final course in data) CourseImage(course: course)]),
      _ => const Center(child: CircularProgressIndicator()),
    },
  );
}

class CourseImage extends StatelessWidget {
  const CourseImage({super.key, required this.course});
  final Course course;

  @override
  Widget build(BuildContext context) => Row(
    spacing: 12,
    children: [
      Image.asset(
        course.image,
        width: 48,
        height: 48,
        cacheWidth: (48 * MediaQuery.devicePixelRatioOf(context)).round(), // 只解碼需要的大小
        semanticLabel: '§{course.title} 課程圖示',
        errorBuilder: (context, error, stack) => const Text('［沒有圖片］'),
      ),
      Text(course.title),
      const Icon(Icons.chevron_right, semanticLabel: '查看課程'),
    ],
  );
}`,
    out: 'Dart\n［沒有圖片］　Flutter',
    walk: ['在 assets/images 放入 dart.png；故意缺少 missing.png，示範錯誤處理。', 'Dart 的圖片正常顯示，因此沒有替代文字。', '高解析度版本放在 assets/images/2.0x/dart.png，程式仍使用原路徑。', '修改 pubspec.yaml 後要重新執行，hot reload 不會加入新的 assets。'],
    traps: [['出現 Unable to load asset', '檢查 pubspec.yaml 縮排、路徑大小寫，以及子資料夾是否另外列出。'], ['把 API 金鑰放在 assets', '安裝檔可以解開取得內容，機密只能放在伺服器。']],
    task: ['寫 Widget avatar(String url)：回傳 Image.network(url)，width 為 48，cacheWidth 為 96，semanticLabel 為「使用者頭像」，errorBuilder 回傳 const Icon(Icons.person)。', c`Widget avatar(String url) {
  return Image.network(
    url,
    width: 48,
    cacheWidth: 96,
    semanticLabel: '使用者頭像',
    errorBuilder: (context, error, stack) => const Icon(Icons.person),
  );
}`, ['Image.network(', 'cacheWidth: 96', "semanticLabel: '使用者頭像'", 'errorBuilder: (context, error, stack)', 'const Icon(Icons.person)'], 'cacheWidth 以實體像素計算，通常是顯示寬度乘上螢幕密度。'],
    quiz: ['pubspec.yaml 列出 assets/images/，會包含哪些檔案？', ['該資料夾這一層的檔案，不含子資料夾', '所有子資料夾', '整個專案', '只有 PNG'], 0, '子資料夾需要另外列出；2.0x、3.0x 解析度資料夾例外，會自動辨識。']
  },
  'ui-project': {
    why: '這個專案製作響應式課程目錄：手機使用底部導覽與單欄，平板與桌面使用側邊導覽與多欄。整合版面限制、清單、主題、key 與本機狀態。\n\n先決定斷點：小於 600 為手機，其餘為寬螢幕。依可用寬度選擇，不要依裝置種類判斷，因為視窗可以縮放，折疊手機也會改變大小。\n\n切換版面時要保留選取的分類與搜尋內容，因此狀態放在兩種版面共同的上層。內容最大寬度設定上限，避免大螢幕上一行文字太長。\n\n完整畫面還包括：沒有符合結果的說明、字體放大後不會溢出、鍵盤可以操作，以及觸控目標至少 48×48。資料與畫面分開，篩選寫成純函式，方便測試。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(MaterialApp(theme: ThemeData(colorSchemeSeed: Colors.teal), home: const CatalogPage()));

enum Category {
  all('全部', Icons.apps),
  language('語言', Icons.code),
  design('設計', Icons.palette);

  const Category(this.label, this.icon);
  final String label;
  final IconData icon;
}

typedef Course = ({int id, String title, Category category, int minutes});

const courses = <Course>[
  (id: 1, title: 'Dart 基礎', category: Category.language, minutes: 60),
  (id: 2, title: '版面設計', category: Category.design, minutes: 45),
  (id: 3, title: 'Dart 非同步', category: Category.language, minutes: 50),
];

List<Course> filterCourses(List<Course> courses, Category category, String keyword) => [
  for (final course in courses)
    if ((category == .all || course.category == category) && course.title.toLowerCase().contains(keyword.trim().toLowerCase())) course,
];

class CatalogPage extends StatefulWidget {
  const CatalogPage({super.key});
  @override
  State<CatalogPage> createState() => _CatalogPageState();
}

class _CatalogPageState extends State<CatalogPage> {
  final _search = TextEditingController();
  Category _category = .all; // 兩種版面共用，縮放視窗時保留

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _select(int index) => setState(() => _category = Category.values[index]);

  @override
  Widget build(BuildContext context) {
    final results = filterCourses(courses, _category, _search.text);
    final content = Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 960), // 避免大螢幕內容過寬
        child: Column(
          children: [
            Padding(
              padding: const .all(16),
              child: TextField(controller: _search, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: '搜尋課程')),
            ),
            Expanded(child: results.isEmpty ? const Center(child: Text('沒有符合的課程')) : CourseGrid(courses: results)),
          ],
        ),
      ),
    );

    return LayoutBuilder(
      builder: (context, constraints) {
        final wide = constraints.maxWidth >= 600;
        return Scaffold(
          appBar: AppBar(title: const Text('課程目錄')),
          body: Row(
            children: [
              if (wide)
                NavigationRail(
                  selectedIndex: _category.index,
                  onDestinationSelected: _select,
                  labelType: .all,
                  destinations: [for (final item in Category.values) NavigationRailDestination(icon: Icon(item.icon), label: Text(item.label))],
                ),
              Expanded(key: const ValueKey('content'), child: content), // 切換版面時保留內容
            ],
          ),
          bottomNavigationBar: wide
              ? null
              : NavigationBar(
                  selectedIndex: _category.index,
                  onDestinationSelected: _select,
                  destinations: [for (final item in Category.values) NavigationDestination(icon: Icon(item.icon), label: item.label)],
                ),
        );
      },
    );
  }
}

class CourseGrid extends StatelessWidget {
  const CourseGrid({super.key, required this.courses});
  final List<Course> courses;

  @override
  Widget build(BuildContext context) => GridView.builder(
    padding: const .all(16),
    gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 360, mainAxisExtent: 88, mainAxisSpacing: 8, crossAxisSpacing: 8),
    itemCount: courses.length,
    itemBuilder: (context, index) {
      final course = courses[index];
      return Card(
        key: ValueKey(course.id),
        child: ListTile(title: Text(course.title, maxLines: 1, overflow: .ellipsis), subtitle: Text('§{course.minutes} 分鐘')),
      );
    },
  );
}`,
    out: '課程目錄\n搜尋課程\nDart 基礎\n60 分鐘\n版面設計\n45 分鐘\nDart 非同步\n50 分鐘\n全部　語言　設計\n▶ 按「語言」\n課程目錄\n搜尋課程\nDart 基礎\n60 分鐘\nDart 非同步\n50 分鐘\n全部　語言　設計\n▶ 在「搜尋課程」輸入「非」\n課程目錄\n搜尋課程\n非\nDart 非同步\n50 分鐘\n全部　語言　設計\n▶ 寬度改為 1000\n課程目錄\n搜尋課程\n全部　非\n語言\nDart 非同步\n50 分鐘\n設計\n▶ 在「搜尋課程」輸入「xyz」\n課程目錄\n搜尋課程\n全部　xyz\n語言\n設計\n沒有符合的課程',
    walk: ['手機為單欄，寬度增加時自動變成多欄。', '寬度改變後，選取的分類與搜尋文字都還在。', 'filterCourses 是純函式，不需要建立畫面就能測試。', '內容固定使用相同的 key，Row 前面增加側邊欄時，輸入框的焦點不會遺失。'],
    traps: [['以 Platform.isAndroid 判斷手機版面', '平板與可調整視窗會得到錯誤版面。依可用寬度判斷。'], ['手機與桌面各寫一個完整頁面，狀態與修改都要兩份', '共用內容，只替換外框。']],
    task: ['寫 int columnsFor(double width)：小於 600 回傳 1，小於 1024 回傳 2，其餘回傳 3。', c`int columnsFor(double width) {
  if (width < 600) return 1;
  if (width < 1024) return 2;
  return 3;
}`, ['if (width < 600) return 1', 'if (width < 1024) return 2', 'return 3'], '由小到大依序判斷。'],
    quiz: ['為什麼把分類與搜尋狀態放在兩種版面的共同上層？', ['視窗縮放切換版面時，選擇才不會消失', '可以減少顏色', '讓圖片較清楚', 'NavigationRail 不能使用狀態'], 0, '放在各自版面中，切換時 State 會被移除。']
  }
};
