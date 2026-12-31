import { code as c } from '../code.js';

export default {
  'local-state': {
    why: '狀態是會改變並影響畫面的資料。先判斷誰需要它：只有一個元件使用的（展開、輸入中的文字）放在該元件的 State；兩個以上的元件需要時，移到最近的共同上層，稱為狀態提升。\n\n提升後，資料由上往下以參數傳遞，事件由下往上以回呼通知。子元件只顯示收到的值，不自行保存副本，才不會出現兩份不一致的資料。\n\n能由其他資料計算的不要另外儲存，例如總價與是否全選，在 build 計算即可。\n\n只有一小塊需要更新時，可使用 ValueNotifier 搭配 ValueListenableBuilder，或把會改變的部分拆成較小的元件，縮小重建範圍。資料要跨許多頁面共用、來自網路或需要測試時，再使用 Riverpod 等狀態管理工具。不要把每個開關都放進全域狀態。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: CartPage()));

typedef Product = ({String name, int price});

class CartPage extends StatefulWidget {
  const CartPage({super.key});
  @override
  State<CartPage> createState() => _CartPageState();
}

class _CartPageState extends State<CartPage> {
  static const products = <Product>[(name: '書', price: 300), (name: '筆', price: 20)];
  Map<String, int> _counts = const {}; // 清單與總計都需要，因此放在共同上層

  void _change(String name, int delta) {
    final next = (_counts[name] ?? 0) + delta;
    if (next < 0 || next > 9) return;
    setState(() => _counts = {..._counts, name: next}); // 建立新的 Map
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          for (final product in products)
            ProductRow(
              product: product,
              count: _counts[product.name] ?? 0,
              onAdd: () => _change(product.name, 1),
              onRemove: () => _change(product.name, -1),
            ),
          // 總計由現有資料計算，不另外儲存
          Text('總計 §{[for (final p in products) p.price * (_counts[p.name] ?? 0)].reduce((a, b) => a + b)} 元'),
          const Help(),
          const VolumeControl(),
        ],
      ),
    ),
  );
}

class ProductRow extends StatelessWidget {
  const ProductRow({super.key, required this.product, required this.count, required this.onAdd, required this.onRemove});
  final Product product;
  final int count;
  final VoidCallback onAdd;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisAlignment: .center,
    children: [
      Text('§{product.name} × $count'),
      IconButton(onPressed: count == 0 ? null : onRemove, tooltip: '減少§{product.name}', icon: const Icon(Icons.remove)),
      IconButton(onPressed: onAdd, tooltip: '增加§{product.name}', icon: const Icon(Icons.add)),
    ],
  );
}

class Help extends StatefulWidget {
  const Help({super.key});
  @override
  State<Help> createState() => _HelpState();
}

class _HelpState extends State<Help> {
  bool _open = false; // 只有自己使用，留在這裡

  @override
  Widget build(BuildContext context) => Column(
    children: [
      TextButton(onPressed: () => setState(() => _open = !_open), child: Text(_open ? '收合說明' : '展開說明')),
      if (_open) const Text('每項最多 9 個'),
    ],
  );
}

class VolumeControl extends StatefulWidget {
  const VolumeControl({super.key});
  @override
  State<VolumeControl> createState() => _VolumeControlState();
}

class _VolumeControlState extends State<VolumeControl> {
  final _volume = ValueNotifier(5);

  @override
  void dispose() {
    _volume.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Row(
    mainAxisAlignment: .center,
    children: [
      // 只有這段文字會重建
      ValueListenableBuilder(valueListenable: _volume, builder: (context, value, _) => Text('音量 $value')),
      IconButton(onPressed: () => _volume.value++, tooltip: '提高音量', icon: const Icon(Icons.volume_up)),
    ],
  );
}`,
    out: '書 × 0\n筆 × 0\n總計 0 元\n展開說明\n音量 5\n▶ 按「增加書」\n書 × 1\n筆 × 0\n總計 300 元\n展開說明\n音量 5\n▶ 按「增加筆」\n書 × 1\n筆 × 1\n總計 320 元\n展開說明\n音量 5\n▶ 按「減少書」\n書 × 0\n筆 × 1\n總計 20 元\n展開說明\n音量 5\n▶ 按「展開說明」\n書 × 0\n筆 × 1\n總計 20 元\n收合說明\n每項最多 9 個\n音量 5\n▶ 按「提高音量」\n書 × 0\n筆 × 1\n總計 20 元\n收合說明\n每項最多 9 個\n音量 6',
    walk: ['ProductRow 沒有自己的狀態，只顯示數量並通知上層。', '數量為 0 時，減少按鈕的 onPressed 是 null，因此自動停用。', '總計不會與數量不一致，因為每次都重新計算。', 'ValueNotifier 改變時，只有 ValueListenableBuilder 內部重建。'],
    traps: [['在 initState 把 widget.count 複製到 State，上層更新後畫面仍是舊值', '直接使用 widget.count，不要保存副本。'], ['直接修改 _counts[name] = 1 而沒有 setState', '框架不知道需要更新。']],
    task: ['寫 class LikeButton extends StatelessWidget：const 建構子有 super.key、required this.liked、required this.onChanged；final bool liked、final ValueChanged<bool> onChanged；build 回傳 TextButton，onPressed 呼叫 onChanged(!liked)，文字為 liked ? \'已收藏\' : \'收藏\'。', c`class LikeButton extends StatelessWidget {
  const LikeButton({super.key, required this.liked, required this.onChanged});

  final bool liked;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) => TextButton(
    onPressed: () => onChanged(!liked),
    child: Text(liked ? '已收藏' : '收藏'),
  );
}`, ['required this.liked', 'final ValueChanged<bool> onChanged', 'onPressed: () => onChanged(!liked)', "Text(liked ? '已收藏' : '收藏')"], '元件不保存狀態，只通知上層新的值。'],
    quiz: ['兩個兄弟元件需要相同狀態，應放在哪裡？', ['最近的共同上層', '各自保存一份', '一律放在全域變數', '放在 main'], 0, '單一來源才不會不一致。']
  },
  'controllers-focus': {
    why: 'Controller 讓程式讀取或控制元件，例如 TextEditingController 管理輸入文字與游標，ScrollController 管理捲動。由誰建立就由誰在 dispose 釋放，不要在 build 中建立，否則每次重建都會清空內容。\n\n只需要知道內容改變時使用 onChanged；需要設定初值、清空或選取文字時才使用 controller。\n\n焦點決定鍵盤輸入送往哪裡。textInputAction: next 會自動移到下一欄，done 送出。需要主動移動時使用 FocusNode.requestFocus()，例如送出失敗後移到錯誤欄位。\n\n鍵盤類型以 keyboardType 指定，autofillHints 讓密碼管理工具協助填寫，密碼欄位使用 obscureText。桌面與網頁使用者依賴鍵盤，因此要確認 Tab 順序合理、焦點清楚可見。快捷鍵以 CallbackShortcuts 或 Shortcuts 搭配 Actions 建立，並提供畫面上的對應按鈕。',
    code: c`import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: Scaffold(body: NoteEditor())));

class NoteEditor extends StatefulWidget {
  const NoteEditor({super.key});
  @override
  State<NoteEditor> createState() => _NoteEditorState();
}

class _NoteEditorState extends State<NoteEditor> {
  final _title = TextEditingController(text: '未命名');
  final _content = TextEditingController();
  final _titleFocus = FocusNode();
  final _saved = <String>[];
  String? _error;

  @override
  void initState() {
    super.initState();
    _titleFocus.addListener(() {
      if (_titleFocus.hasFocus) _title.selection = TextSelection(baseOffset: 0, extentOffset: _title.text.length); // 全選方便取代
    });
  }

  @override
  void dispose() {
    _title.dispose();
    _content.dispose();
    _titleFocus.dispose();
    super.dispose();
  }

  void _save() {
    final title = _title.text.trim();
    setState(() {
      _error = title.isEmpty ? '請輸入標題' : null;
      if (_error == null) {
        _saved.add('$title：§{_content.text}');
        _content.clear();
      }
    });
    if (_error != null) _titleFocus.requestFocus(); // 帶使用者回到錯誤欄位
  }

  @override
  Widget build(BuildContext context) {
    return CallbackShortcuts(
      bindings: {const SingleActivator(LogicalKeyboardKey.keyS, control: true): _save},
      child: Column(
        children: [
          TextField(
            controller: _title,
            focusNode: _titleFocus,
            autofocus: true,
            textInputAction: .next, // 按下後移到內容
            decoration: InputDecoration(labelText: '標題', errorText: _error),
          ),
          TextField(
            controller: _content,
            textInputAction: .done,
            onSubmitted: (_) => _save(),
            decoration: const InputDecoration(labelText: '內容'),
          ),
          ValueListenableBuilder(
            valueListenable: _content, // 只更新字數
            builder: (context, value, _) => Text('§{value.text.characters.length} 字'),
          ),
          FilledButton(onPressed: _save, child: const Text('儲存（Ctrl+S）')),
          ListenableBuilder(listenable: _titleFocus, builder: (context, _) => Text('焦點：§{_titleFocus.hasFocus ? '標題' : '其他'}')),
          for (final note in _saved) Text(note),
        ],
      ),
    );
  }
}`,
    out: '標題\n未命名\n內容\n0 字\n儲存（Ctrl+S）\n焦點：標題\n▶ 在「內容」輸入「學習 Focus👍」\n標題\n未命名\n內容\n學習 Focus👍\n9 字\n儲存（Ctrl+S）\n焦點：其他\n▶ 鍵盤 Ctrl+S\n標題\n未命名\n內容\n0 字\n儲存（Ctrl+S）\n焦點：其他\n未命名：學習 Focus👍\n▶ 在「標題」輸入「」\n標題\n內容\n0 字\n儲存（Ctrl+S）\n焦點：標題\n未命名：學習 Focus👍\n▶ 按「儲存（Ctrl+S）」\n標題\n請輸入標題\n內容\n0 字\n儲存（Ctrl+S）\n焦點：標題\n未命名：學習 Focus👍\n▶ 在「標題」輸入「筆記」\n標題\n筆記\n請輸入標題\n內容\n0 字\n儲存（Ctrl+S）\n焦點：標題\n未命名：學習 Focus👍\n▶ 在「內容」輸入「完成」並送出\n標題\n筆記\n內容\n0 字\n儲存（Ctrl+S）\n焦點：其他\n未命名：學習 Focus👍\n筆記：完成',
    walk: ['characters.length 把表情符號算成一個字。', '快捷鍵只在這個區域有焦點時有效。', '標題空白時，焦點自動回到標題。', 'controller 本身可被監聽，因此字數不需要另外保存。'],
    traps: [['在 build 中建立 TextEditingController', '重建後文字消失且造成洩漏。在 State 建立一次。'], ['忘記 dispose FocusNode 與 controller', '每次開啟頁面都累積一份監聽。']],
    task: ['寫 Widget searchField(TextEditingController controller, VoidCallback onSearch)：回傳 TextField，設定 controller、textInputAction: TextInputAction.search、onSubmitted 呼叫 onSearch()，decoration 的 labelText 為「搜尋」。', c`Widget searchField(TextEditingController controller, VoidCallback onSearch) {
  return TextField(
    controller: controller,
    textInputAction: TextInputAction.search,
    onSubmitted: (_) => onSearch(),
    decoration: const InputDecoration(labelText: '搜尋'),
  );
}`, ['controller: controller', 'textInputAction: TextInputAction.search', 'onSubmitted: (_) => onSearch()', "labelText: '搜尋'"], 'controller 由呼叫者建立與釋放。'],
    quiz: ['TextEditingController 應在哪裡建立？', ['State 的欄位或 initState', 'build', 'onChanged', 'main 的全域變數'], 0, '並在同一個 State 的 dispose 釋放。']
  },
  forms: {
    why: 'Form 把多個欄位集中管理：呼叫 validate() 會執行每個 validator，並顯示錯誤；save() 依序執行 onSaved。validator 回傳 null 表示正確，回傳文字則顯示在欄位下方。\n\n驗證時機影響體驗：一開始就顯示錯誤會干擾輸入，完全等到送出又太晚。onUserInteraction 會在使用者操作過該欄位後才檢查；第一次送出失敗後再即時檢查也是常見做法。\n\ninputFormatters 限制輸入內容，例如只允許數字，但貼上與其他情況仍需要 validator。規則寫成純函式，容易測試與重複使用。\n\n送出期間停用按鈕避免重複，失敗時保留輸入內容。前端驗證只是為了方便使用者，伺服器一定要再次檢查；帳號重複等只有伺服器知道的錯誤，要對應回正確的欄位。離開有未儲存內容的頁面時，使用 PopScope 確認。',
    code: c`import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

void main() => runApp(MaterialApp(home: Scaffold(body: SignUpForm(submit: fakeSubmit))));

typedef SignUp = ({String email, int age});

// 正式專案改為呼叫 API；回傳各欄位的錯誤
Future<Map<String, String>> fakeSubmit(SignUp data) async {
  await Future<void>.delayed(const Duration(seconds: 1));
  return data.email == 'used@example.com' ? {'email': '這個信箱已被使用'} : {};
}

String? validateEmail(String? value) {
  final text = value?.trim() ?? '';
  if (text.isEmpty) return '請輸入信箱';
  return RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(text) ? null : '信箱格式不正確';
}

String? validateAge(String? value) => switch (int.tryParse(value ?? '')) {
  null => '請輸入年齡',
  < 13 => '未滿 13 歲需由家長註冊',
  > 120 => '年齡不正確',
  _ => null,
};

class SignUpForm extends StatefulWidget {
  const SignUpForm({super.key, required this.submit});
  final Future<Map<String, String>> Function(SignUp data) submit;
  @override
  State<SignUpForm> createState() => _SignUpFormState();
}

class _SignUpFormState extends State<SignUpForm> {
  final _form = GlobalKey<FormState>();
  String _email = '';
  int _age = 0;
  bool _sending = false;
  bool _done = false;
  Map<String, String> _serverErrors = const {};

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    _form.currentState!.save();
    setState(() => _sending = true);
    final errors = await widget.submit((email: _email, age: _age));
    if (!mounted) return;
    setState(() {
      _sending = false;
      _serverErrors = errors;
      _done = errors.isEmpty;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_done) return Center(child: Text('註冊完成：$_email，$_age 歲'));
    return Form(
      key: _form,
      autovalidateMode: .onUserInteraction,
      child: Column(
        children: [
          TextFormField(
            keyboardType: .emailAddress,
            autofillHints: const [AutofillHints.email],
            decoration: const InputDecoration(labelText: '信箱'),
            validator: validateEmail,
            forceErrorText: _serverErrors['email'], // 伺服器回報的錯誤
            onChanged: (_) {
              if (_serverErrors.isNotEmpty) setState(() => _serverErrors = const {});
            },
            onSaved: (value) => _email = value!.trim(),
          ),
          TextFormField(
            keyboardType: .number,
            inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(3)],
            decoration: const InputDecoration(labelText: '年齡'),
            validator: validateAge,
            onSaved: (value) => _age = int.parse(value!),
          ),
          FilledButton(onPressed: _sending ? null : _submit, child: Text(_sending ? '送出中…' : '註冊')),
        ],
      ),
    );
  }
}`,
    out: '信箱\n年齡\n註冊\n▶ 按「註冊」\n信箱\n請輸入信箱\n年齡\n請輸入年齡\n註冊\n▶ 在「信箱」輸入「used@example.com」\n信箱\nused@example.com\n年齡\n請輸入年齡\n註冊\n▶ 在「年齡」輸入「1a2」\n信箱\nused@example.com\n年齡\n12\n未滿 13 歲需由家長註冊\n註冊\n▶ 在「年齡」輸入「15」\n信箱\nused@example.com\n年齡\n15\n註冊\n▶ 按「註冊」\n信箱\nused@example.com\n年齡\n15\n送出中…\n▶ 等待 1 秒\n信箱\nused@example.com\n這個信箱已被使用\n年齡\n15\n註冊\n▶ 在「信箱」輸入「amy@example.com」\n信箱\namy@example.com\n年齡\n15\n註冊\n▶ 按「註冊」\n信箱\namy@example.com\n年齡\n15\n送出中…\n▶ 等待 1 秒\n註冊完成：amy@example.com，15 歲',
    walk: ['輸入 1a2 時，英文字母被過濾成 12。', '送出中按鈕停用，不會重複註冊。', '伺服器的錯誤顯示在信箱欄位，修改後立即清除。', '失敗後年齡仍然保留，不必重新輸入。'],
    traps: [['只依賴 inputFormatters，貼上空白內容後 int.parse 當機', 'validator 仍需檢查，通過後才解析。'], ['驗證規則只寫在 App', '使用者能直接呼叫 API，伺服器必須重新驗證。']],
    task: ['寫 String? validatePassword(String? value)：以 value ?? \'\' 取得 text；長度小於 12 回傳「至少 12 個字元」；text.trim().isEmpty 回傳「不可全部空白」；否則回傳 null。', c`String? validatePassword(String? value) {
  final text = value ?? '';
  if (text.length < 12) return '至少 12 個字元';
  if (text.trim().isEmpty) return '不可全部空白';
  return null;
}`, ["value ?? ''", 'text.length < 12', "return '至少 12 個字元'", 'text.trim().isEmpty', 'return null'], '回傳 null 表示通過。'],
    quiz: ['validator 回傳 null 代表什麼？', ['欄位內容正確', '欄位是空的', '發生錯誤', '需要重新輸入'], 0, '有錯誤時回傳要顯示的文字。']
  },
  navigation: {
    why: '簡單的 App 可使用 Navigator.push 開啟頁面、pop 返回，並以 await 取得返回的結果。需要網址、深層連結或登入導向時，使用 go_router 以設定描述所有路徑。\n\ngo 直接切換到某個位置，依路徑建立頁面堆疊；push 則在目前頁面上方再開一頁。子路徑寫在 routes 中，例如 /courses/7 的上一頁就是 /courses，從連結直接進入也能正常返回。\n\n路徑參數一律是文字，需要檢查與轉換；不合法時顯示找不到。編號放在路徑，篩選與頁碼放在 query。extra 傳遞的物件在重新整理或深層連結時會消失，因此頁面要能只靠路徑載入資料。\n\nredirect 集中處理登入檢查，並保留原本要去的位置。它只控制畫面，資料權限仍由伺服器檢查。底部導覽使用 StatefulShellRoute，切換分頁時能保留各自的狀態。GoRouter 只建立一次，不要在 build 中建立。',
    code: c`import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

final loggedIn = ValueNotifier(false);

GoRouter createRouter({String initialLocation = '/'}) => GoRouter(
  initialLocation: initialLocation,
  refreshListenable: loggedIn, // 登入狀態改變時重新檢查
  redirect: (context, state) {
    final atLogin = state.matchedLocation == '/login';
    if (!loggedIn.value && state.matchedLocation.startsWith('/courses')) {
      return Uri(path: '/login', queryParameters: {'from': state.uri.toString()}).toString();
    }
    if (loggedIn.value && atLogin) {
      final from = state.uri.queryParameters['from'] ?? '/';
      return from.startsWith('/') && !from.startsWith('//') ? from : '/'; // 只接受站內路徑
    }
    return null;
  },
  errorBuilder: (context, state) => Page(title: '找不到 §{state.uri.path}'),
  routes: [
    GoRoute(
      path: '/',
      builder: (context, state) => Page(
        title: '首頁',
        children: [TextButton(onPressed: () => context.go('/courses/7?tab=notes'), child: const Text('開啟課程 7'))],
      ),
      routes: [
        GoRoute(
          path: 'courses/:id',
          builder: (context, state) {
            final id = int.tryParse(state.pathParameters['id']!);
            if (id == null) return const Page(title: '課程編號錯誤');
            return CoursePage(id: id, tab: state.uri.queryParameters['tab'] ?? 'intro');
          },
        ),
      ],
    ),
    GoRoute(
      path: '/login',
      builder: (context, state) => Page(
        title: '登入',
        children: [FilledButton(onPressed: () => loggedIn.value = true, child: const Text('登入帳號'))],
      ),
    ),
  ],
);

void main() => runApp(MyApp(router: createRouter()));

class MyApp extends StatelessWidget {
  const MyApp({super.key, required this.router});
  final GoRouter router;
  @override
  Widget build(BuildContext context) => MaterialApp.router(routerConfig: router);
}

class Page extends StatelessWidget {
  const Page({super.key, required this.title, this.children = const []});
  final String title;
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(title)),
    body: Column(children: children),
  );
}

class CoursePage extends StatefulWidget {
  const CoursePage({super.key, required this.id, required this.tab});
  final int id;
  final String tab;
  @override
  State<CoursePage> createState() => _CoursePageState();
}

class _CoursePageState extends State<CoursePage> {
  int? _rating;

  Future<void> _rate() async {
    final rating = await showDialog<int>(
      context: context,
      builder: (context) => SimpleDialog(
        title: const Text('評分'),
        children: [for (final value in [5, 4]) SimpleDialogOption(onPressed: () => Navigator.pop(context, value), child: Text('$value 顆星'))],
      ),
    );
    if (!mounted || rating == null) return; // 點擊外部關閉時為 null
    setState(() => _rating = rating);
  }

  @override
  Widget build(BuildContext context) => Page(
    title: '課程 §{widget.id}（§{widget.tab}）',
    children: [
      Text(_rating == null ? '尚未評分' : '評分 $_rating'),
      TextButton(onPressed: _rate, child: const Text('給予評分')),
      TextButton(onPressed: () => context.go('/courses/abc'), child: const Text('錯誤編號')),
      TextButton(onPressed: () => context.go('/none'), child: const Text('不存在的頁面')),
    ],
  );
}`,
    out: '首頁\n開啟課程 7\n▶ 按「開啟課程 7」\n登入\n登入帳號\n▶ 按「登入帳號」\n課程 7（notes）\n尚未評分\n給予評分\n錯誤編號\n不存在的頁面\n▶ 按「給予評分」\n課程 7（notes）\n尚未評分\n給予評分\n錯誤編號\n不存在的頁面\n評分\n5 顆星\n4 顆星\n▶ 按「4 顆星」\n課程 7（notes）\n評分 4\n給予評分\n錯誤編號\n不存在的頁面\n▶ 使用系統返回\n首頁\n開啟課程 7\n▶ 按「開啟課程 7」\n課程 7（notes）\n尚未評分\n給予評分\n錯誤編號\n不存在的頁面\n▶ 按「不存在的頁面」\n找不到 /none',
    walk: ['未登入時先到登入頁，完成後自動回到原本的課程與分頁。', 'from 只接受站內路徑，避免被導向外部網站。', '系統返回從課程回到首頁，而不是登入頁。', '真正的 App 由登入服務更新 loggedIn，範例只是示範流程。'],
    traps: [['以 extra 傳入整個課程物件，網頁重新整理後當機', '路徑只放編號，由頁面重新載入。'], ['在 build 中建立 GoRouter，切換主題後回到首頁', '在 State 或 provider 中建立一次。']],
    task: ['寫 final router = GoRouter(...)：routes 有路徑 \'/\' 顯示 HomePage，子路徑 \'notes/:id\' 顯示 NotePage(id: state.pathParameters[\'id\']!)。', c`final router = GoRouter(
  routes: [
    GoRoute(
      path: '/',
      builder: (context, state) => const HomePage(),
      routes: [
        GoRoute(
          path: 'notes/:id',
          builder: (context, state) => NotePage(id: state.pathParameters['id']!),
        ),
      ],
    ),
  ],
);`, ["path: '/'", 'const HomePage()', "path: 'notes/:id'", "NotePage(id: state.pathParameters['id']!)"], '子路徑前面不加斜線。'],
    starter: "final router = GoRouter(\n  // TODO：加入首頁與筆記子路徑\n  routes: [],\n);\n",
    quiz: ['go 與 push 的差別是什麼？', ['go 依路徑重建頁面堆疊，push 在上方再加一頁', 'go 只能用於網頁', 'push 不能返回', '兩者相同'], 0, 'go 適合切換位置；push 適合暫時開啟再返回。']
  },
  riverpod: {
    why: 'Riverpod 把狀態與依賴放在 provider，畫面以 ref 讀取。Provider 是全域宣告，但實際的值保存在 ProviderScope，因此每個測試都有獨立狀態。\n\nref.watch 讀取並訂閱，值改變時重建；ref.read 只讀取一次，用在按鈕回呼；ref.listen 在改變時執行動作，例如顯示訊息。不要在 build 中以 read 取代 watch，畫面會停在舊值。\n\nProvider 可以互相依賴：filteredProvider 監看清單與關鍵字，其中一個改變就重新計算。select 只監看部分欄位，減少重建。\n\n常用種類：Provider 提供計算結果或服務，FutureProvider 載入非同步資料，NotifierProvider 管理會改變的狀態。加上參數稱為 family，例如依課程編號載入。沒有人使用時，autoDispose 會釋放狀態。測試時以 overrides 換成假的 repository，不需要連線。',
    code: c`import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

class Course {
  const Course(this.id, this.title);
  final int id;
  final String title;
}

abstract interface class CourseRepository {
  Future<List<Course>> all();
  Future<String> summary(int id);
}

class MemoryCourseRepository implements CourseRepository {
  @override
  Future<List<Course>> all() async => const [Course(1, 'Dart 基礎'), Course(2, 'Flutter 版面'), Course(3, 'Dart 非同步')];
  @override
  Future<String> summary(int id) async {
    await Future<void>.delayed(const Duration(seconds: 1));
    return '課程 $id 的介紹';
  }
}

final repositoryProvider = Provider<CourseRepository>((ref) => MemoryCourseRepository());
final coursesProvider = FutureProvider((ref) => ref.watch(repositoryProvider).all());

class Keyword extends Notifier<String> {
  @override
  String build() => '';
  void update(String value) => state = value.trim().toLowerCase();
}

final keywordProvider = NotifierProvider<Keyword, String>(Keyword.new);

// 任一來源改變就重新計算
final filteredProvider = Provider<List<Course>>((ref) {
  final courses = ref.watch(coursesProvider).value ?? const [];
  final keyword = ref.watch(keywordProvider);
  return [for (final course in courses) if (course.title.toLowerCase().contains(keyword)) course];
});

// 每個編號各自載入；離開畫面後釋放
final summaryProvider = FutureProvider.autoDispose.family<String, int>((ref, id) {
  ref.onDispose(() => debugPrint('釋放課程 $id'));
  return ref.watch(repositoryProvider).summary(id);
});

class Selected extends Notifier<int?> {
  @override
  int? build() => null;
  void toggle(int id) => state = state == id ? null : id;
}

final selectedProvider = NotifierProvider<Selected, int?>(Selected.new);

void main() => runApp(const ProviderScope(child: MaterialApp(home: CoursePage())));

class CoursePage extends ConsumerWidget {
  const CoursePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final courses = ref.watch(filteredProvider);
    final selected = ref.watch(selectedProvider);
    return Scaffold(
      body: Column(
        children: [
          TextField(decoration: const InputDecoration(labelText: '搜尋'), onChanged: ref.read(keywordProvider.notifier).update),
          Text('共 §{courses.length} 門'),
          for (final course in courses) TextButton(onPressed: () => ref.read(selectedProvider.notifier).toggle(course.id), child: Text(course.title)),
          if (selected != null) Summary(id: selected),
        ],
      ),
    );
  }
}

class Summary extends ConsumerWidget {
  const Summary({super.key, required this.id});
  final int id;

  @override
  Widget build(BuildContext context, WidgetRef ref) => switch (ref.watch(summaryProvider(id))) {
    AsyncValue(hasError: true) => const Text('載入失敗'),
    AsyncValue(:final value?) => Text(value),
    _ => const Text('載入介紹…'),
  };
}`,
    out: '搜尋\n共 3 門\nDart 基礎\nFlutter 版面\nDart 非同步\n▶ 在「搜尋」輸入「dart」\n搜尋\ndart\n共 2 門\nDart 基礎\nDart 非同步\n▶ 按「Dart 非同步」\n搜尋\ndart\n共 2 門\nDart 基礎\nDart 非同步\n載入介紹…\n▶ 等待 1 秒\n搜尋\ndart\n共 2 門\nDart 基礎\nDart 非同步\n課程 3 的介紹\n▶ 按「Dart 基礎」\n› 釋放課程 3\n搜尋\ndart\n共 2 門\nDart 基礎\nDart 非同步\n載入介紹…\n▶ 等待 1 秒\n搜尋\ndart\n共 2 門\nDart 基礎\nDart 非同步\n課程 1 的介紹',
    walk: ['畫面只讀取 filteredProvider，不需要知道篩選方式。', '換到另一門課後，前一門沒有人使用，因此自動釋放。', '測試時在 ProviderScope 的 overrides 加入 repositoryProvider.overrideWithValue(假的實作)。', 'ref.read 只在事件回呼中使用。'],
    traps: [['在 build 中使用 ref.read 取得資料，更新後畫面不變', '顯示用的值一律使用 ref.watch。'], ['在 provider 內建立 Dio 或 controller 卻沒有釋放', '以 ref.onDispose 清理。']],
    task: ['寫 final doubledProvider = Provider<int>(...)，以 ref.watch(countProvider) 取得數值並回傳兩倍。', c`final doubledProvider = Provider<int>((ref) {
  return ref.watch(countProvider) * 2;
});`, ['Provider<int>((ref)', 'ref.watch(countProvider) * 2'], '使用 watch，countProvider 改變時才會重新計算。'],
    starter: 'final doubledProvider = Provider<int>((ref) {\n  // TODO：監看 countProvider 並回傳兩倍\n  return 0;\n});\n',
    quiz: ['按鈕的 onPressed 中要呼叫 notifier 的方法，應使用什麼？', ['ref.read', 'ref.watch', 'ref.listen', 'setState'], 0, '回呼只需要執行一次，不需要訂閱。']
  },
  'notifier-state': {
    why: 'Notifier 把狀態與修改它的方法放在一起。build 回傳初始狀態，方法以 state = 新值 更新；必須指定新物件，直接修改清單內容不會通知畫面。AsyncNotifier 的 build 可以非同步載入，狀態型別為 AsyncValue。\n\nAsyncValue 同時表示載入中、有資料與錯誤，並能在重新整理時保留舊資料，畫面就不會閃爍。重新載入使用 ref.invalidateSelf 或 ref.invalidate。\n\n複雜流程以狀態機思考：列出所有狀態，以及每個狀態允許的動作。例如測驗只有作答中可以選答案，送出中不能再送一次。以 sealed class 表示，就不會出現矛盾組合。\n\n樂觀更新先改變畫面，再送出請求，失敗時還原並通知使用者。連續操作時，還原要以項目為單位，避免蓋掉期間成功的其他修改。await 之後以 ref.mounted 確認 notifier 尚未釋放。',
    code: c`import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

typedef Task = ({int id, String title, bool done});

class TaskApi {
  int loads = 0;
  bool offline = false;

  Future<List<Task>> load() async {
    await Future<void>.delayed(const Duration(seconds: 1));
    if (offline) throw Exception('連線中斷');
    loads++;
    return const [(id: 1, title: '讀書', done: false), (id: 2, title: '運動', done: false)];
  }

  Future<void> setDone(int id, bool done) async {
    await Future<void>.delayed(const Duration(seconds: 1));
    if (id == 2) throw Exception('儲存失敗');
  }
}

final apiProvider = Provider((ref) => TaskApi());

class TaskList extends AsyncNotifier<List<Task>> {
  @override
  Future<List<Task>> build() => ref.watch(apiProvider).load();

  void _setDone(int id, bool done) => state = AsyncData([
    for (final task in state.requireValue)
      task.id == id ? (id: task.id, title: task.title, done: done) : task,
  ]);

  // 樂觀更新：先改畫面，失敗只還原這一項
  Future<bool> toggle(Task task) async {
    _setDone(task.id, !task.done);
    try {
      await ref.read(apiProvider).setDone(task.id, !task.done);
      return true;
    } on Exception {
      if (ref.mounted) _setDone(task.id, task.done);
      return false;
    }
  }
}

final tasksProvider = AsyncNotifierProvider<TaskList, List<Task>>(TaskList.new, retry: (_, _) => null);

void main() => runApp(const ProviderScope(child: MaterialApp(home: TaskPage())));

class TaskPage extends ConsumerWidget {
  const TaskPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final tasks = ref.watch(tasksProvider);
    return Scaffold(
      body: Column(
        children: [
          const SizedBox(height: 40),
          if (tasks.isLoading) Text(tasks.hasValue ? '更新中…' : '載入中…'),
          if (tasks.hasError && !tasks.isLoading) const Text('更新失敗，顯示上次的資料'),
          for (final task in tasks.value ?? const <Task>[]) // 更新失敗時仍保留舊資料
            TextButton(
              onPressed: () async {
                final messenger = ScaffoldMessenger.of(context);
                final saved = await ref.read(tasksProvider.notifier).toggle(task);
                if (!saved) messenger.showSnackBar(const SnackBar(content: Text('無法儲存，已還原')));
              },
              child: Text('§{task.done ? '☑' : '☐'} §{task.title}'),
            ),
          TextButton(onPressed: () => ref.invalidate(tasksProvider), child: const Text('重新整理')),
          TextButton(onPressed: () => ref.read(apiProvider).offline = true, child: const Text('模擬離線')),
        ],
      ),
    );
  }
}`,
    out: '載入中…\n重新整理\n模擬離線\n▶ 等待 1 秒\n☐ 讀書\n☐ 運動\n重新整理\n模擬離線\n▶ 按「讀書」\n☑ 讀書\n☐ 運動\n重新整理\n模擬離線\n▶ 按「運動」\n☑ 讀書\n☑ 運動\n重新整理\n模擬離線\n▶ 等待 1 秒\n☑ 讀書\n☐ 運動\n重新整理\n模擬離線\n無法儲存，已還原\n▶ 按「模擬離線」\n（畫面不變）\n▶ 按「重新整理」\n更新中…\n☑ 讀書\n☐ 運動\n重新整理\n模擬離線\n無法儲存，已還原\n▶ 等待 1 秒\n更新失敗，顯示上次的資料\n☑ 讀書\n☐ 運動\n重新整理\n模擬離線\n無法儲存，已還原',
    walk: ['點擊後畫面立即改變，不必等待伺服器。', '運動儲存失敗，只還原這一項，讀書仍維持完成。', '離線時重新整理，舊資料仍然保留並顯示錯誤。', 'Riverpod 3 預設會自動重試失敗的載入，範例以 retry 關閉，方便觀察。'],
    traps: [['寫 state.requireValue.add(task)，畫面沒有更新', '指定新的清單：state = AsyncData([...舊清單, task])。'], ['失敗時還原整份舊清單，蓋掉其他成功的修改', '只還原失敗的項目。']],
    task: ['寫 class Counter extends Notifier<int>：build 回傳 0；void increase() 將 state 加 1；void reset() 將 state 設為 0。', c`class Counter extends Notifier<int> {
  @override
  int build() => 0;

  void increase() => state++;

  void reset() => state = 0;
}`, ['class Counter extends Notifier<int>', 'int build() => 0', 'void increase() => state++', 'void reset() => state = 0'], '指定 state 後會自動通知畫面。'],
    quiz: ['樂觀更新失敗時，應該怎麼做？', ['還原該項目並告訴使用者', '保持錯誤的畫面', '清空所有資料', '重新啟動 App'], 0, '畫面必須與伺服器實際結果一致。']
  },
  gestures: {
    why: '按鈕、ListTile 與 InkWell 已包含點擊效果、鍵盤操作與無障礙資訊，應優先使用。GestureDetector 只偵測手勢，沒有視覺回饋，也無法用鍵盤操作，適合拖曳、縮放等自訂互動。\n\n多個手勢同時存在時，由 gesture arena 決定勝者。例如水平拖曳與垂直捲動，會依最先明確的方向判斷。同時設定單擊與雙擊時，單擊必須等待約 300 毫秒才能確認，因此反應較慢。\n\nHit testing 由最上層往下尋找被點到的元件。透明的空白區域預設不會被點到，可設定 behavior: HitTestBehavior.opaque。IgnorePointer 讓元件不接收點擊，事件會傳給下方；AbsorbPointer 則直接攔下。\n\n觸控範圍至少 48×48，圖示本身可以較小。滑動刪除、長按等隱藏操作，一定要提供看得見的替代方式，並讓刪除可以復原。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: GesturePage()));

class GesturePage extends StatefulWidget {
  const GesturePage({super.key});
  @override
  State<GesturePage> createState() => _GesturePageState();
}

class _GesturePageState extends State<GesturePage> {
  final _notes = ['Dart 筆記', 'Flutter 筆記'];
  String _last = '尚未操作';
  double _offset = 0;

  void _delete(int index) {
    final note = _notes[index];
    setState(() => _notes.removeAt(index));
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('已刪除 $note'),
        action: SnackBarAction(label: '復原', onPressed: () => setState(() => _notes.insert(index, note))),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            Text(_last),
            for (final (index, note) in _notes.indexed)
              Dismissible(
                key: ValueKey(note),
                direction: .endToStart,
                background: const ColoredBox(color: Colors.red),
                onDismissed: (_) => _delete(index),
                child: ListTile(
                  title: Text(note),
                  onTap: () => setState(() => _last = '開啟 $note'),
                  onLongPress: () => setState(() => _last = '選取 $note'),
                  trailing: IconButton(onPressed: () => _delete(index), tooltip: '刪除 $note', icon: const Icon(Icons.delete)), // 滑動的替代方式
                ),
              ),
            GestureDetector(
              behavior: .opaque, // 空白處也能拖曳
              onHorizontalDragUpdate: (details) => setState(() => _offset = (_offset + details.delta.dx).clamp(0, 200)),
              child: SizedBox(height: 48, width: 300, child: Center(child: Text('拖曳 §{_offset.round()}'))),
            ),
            Stack(
              alignment: .center,
              children: [
                FilledButton(onPressed: () => setState(() => _last = '按到下方按鈕'), child: const Text('被覆蓋的按鈕')),
                const IgnorePointer(child: SizedBox(width: 200, height: 60, child: ColoredBox(color: Color(0x22000000)))),
              ],
            ),
          ],
        ),
      ),
    );
  }
}`,
    out: '尚未操作\nDart 筆記\nFlutter 筆記\n拖曳 0\n被覆蓋的按鈕\n▶ 按「Dart 筆記」\n開啟 Dart 筆記\nDart 筆記\nFlutter 筆記\n拖曳 0\n被覆蓋的按鈕\n▶ 長按「Flutter 筆記」\n選取 Flutter 筆記\nDart 筆記\nFlutter 筆記\n拖曳 0\n被覆蓋的按鈕\n▶ 向左滑「Dart 筆記」\n選取 Flutter 筆記\nFlutter 筆記\n拖曳 0\n被覆蓋的按鈕\n已刪除 Dart 筆記　復原\n▶ 按「復原」\n選取 Flutter 筆記\nDart 筆記\nFlutter 筆記\n拖曳 0\n被覆蓋的按鈕\n▶ 向右滑「拖曳 0」\n選取 Flutter 筆記\nDart 筆記\nFlutter 筆記\n拖曳 200\n被覆蓋的按鈕\n▶ 按「被覆蓋的按鈕」\n按到下方按鈕\nDart 筆記\nFlutter 筆記\n拖曳 200\n被覆蓋的按鈕',
    walk: ['向左滑與刪除按鈕執行相同動作，並且都能復原。', '拖曳距離以 clamp 限制在 0 到 200。', '半透明色塊覆蓋按鈕，但 IgnorePointer 讓點擊穿過。', 'Dismissible 的 key 使用內容，正式專案應使用固定編號。'],
    traps: [['以 GestureDetector 包住文字當按鈕，鍵盤與螢幕閱讀器無法使用', '使用 TextButton 或 InkWell。'], ['onDismissed 沒有同步移除資料，出現「dismissed Dismissible widget is still part of the tree」', '在回呼中立即以 setState 移除。']],
    task: ['寫 Widget noteTile(String title, VoidCallback onOpen, VoidCallback onDelete)：回傳 ListTile，title 為 Text(title)，onTap 為 onOpen，trailing 為 IconButton（onPressed: onDelete、tooltip: \'刪除\'、icon: const Icon(Icons.delete)）。', c`Widget noteTile(String title, VoidCallback onOpen, VoidCallback onDelete) {
  return ListTile(
    title: Text(title),
    onTap: onOpen,
    trailing: IconButton(
      onPressed: onDelete,
      tooltip: '刪除',
      icon: const Icon(Icons.delete),
    ),
  );
}`, ['title: Text(title)', 'onTap: onOpen', 'onPressed: onDelete', "tooltip: '刪除'", 'const Icon(Icons.delete)'], 'tooltip 同時提供螢幕閱讀器說明。'],
    quiz: ['為什麼同時設定單擊與雙擊時，單擊反應變慢？', ['必須等待確認不是雙擊', '手機效能不足', '單擊會執行兩次', 'Flutter 會重新建置'], 0, '約 300 毫秒內沒有第二下，才會確認為單擊。']
  },
  'implicit-animation': {
    why: '動畫幫助使用者理解變化，例如展開、切換與狀態改變。最簡單的方式是隱式動畫：使用 AnimatedContainer、AnimatedOpacity、AnimatedAlign 等元件，改變屬性後自動從舊值過渡到新值，只需指定 duration 與 curve。\n\nAnimatedSwitcher 在子元件更換時淡入淡出；新舊元件型別相同時，必須給不同的 key 才會視為更換。AnimatedSize 隨內容改變大小。沒有對應元件時，使用 TweenAnimationBuilder 自訂要變化的值。\n\n時間通常為 150 到 300 毫秒，過長會讓人等待。離開比進入稍快；curve 使用 easeOut 較自然。\n\n部分使用者會因動態感到不適，因此要尊重系統的減少動態設定：MediaQuery.disableAnimationsOf(context) 為 true 時，把時間設為零。動畫不能是取得資訊的唯一方式。需要重複、暫停或多段協調時，才使用 AnimationController。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: ProgressPage()));

Duration motion(BuildContext context, int milliseconds) =>
    MediaQuery.disableAnimationsOf(context) ? Duration.zero : Duration(milliseconds: milliseconds);

class ProgressPage extends StatefulWidget {
  const ProgressPage({super.key});
  @override
  State<ProgressPage> createState() => _ProgressPageState();
}

class _ProgressPageState extends State<ProgressPage> {
  int _done = 0;
  bool _open = false;

  @override
  Widget build(BuildContext context) {
    final duration = motion(context, 300);
    final colors = Theme.of(context).colorScheme;
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            // 數字由舊值平滑變到新值
            TweenAnimationBuilder(
              tween: Tween<double>(end: _done / 4),
              duration: duration,
              curve: Curves.easeOut,
              builder: (context, value, child) => Column(
                children: [
                  LinearProgressIndicator(value: value),
                  Text('進度 §{(value * 100).round()}%'),
                ],
              ),
            ),
            AnimatedContainer(
              duration: duration,
              width: _open ? 300 : 160,
              color: _open ? colors.primaryContainer : colors.surfaceContainer,
              child: AnimatedSize(
                duration: duration,
                child: Column(children: [const Text('課程介紹'), if (_open) const Text('從基礎到完整專案')]),
              ),
            ),
            AnimatedSwitcher(
              duration: duration,
              child: Text(_done == 4 ? '全部完成 🎉' : '繼續加油', key: ValueKey(_done == 4)), // 不同 key 才會切換
            ),
            TextButton(onPressed: () => setState(() => _done = (_done + 2).clamp(0, 4)), child: const Text('完成兩課')),
            TextButton(onPressed: () => setState(() => _open = !_open), child: const Text('展開或收合')),
          ],
        ),
      ),
    );
  }
}`,
    out: '進度 0%\n課程介紹\n繼續加油\n完成兩課\n展開或收合\n▶ 按「完成兩課」\n進度 50%\n課程介紹\n繼續加油\n完成兩課\n展開或收合\n▶ 按「展開或收合」\n進度 50%\n課程介紹\n從基礎到完整專案\n繼續加油\n完成兩課\n展開或收合\n▶ 按「完成兩課」\n進度 100%\n課程介紹\n從基礎到完整專案\n全部完成 🎉\n完成兩課\n展開或收合',
    walk: ['畫面是動畫結束後的結果；過程中進度會經過 0 到 50 的每個值。', '動畫進行到一半再次點擊，會從目前位置繼續，不會跳回起點。', '開啟系統的減少動態後，所有變化立即完成。', 'Tween 只指定 end，起點自動使用目前的值。'],
    traps: [['AnimatedSwitcher 切換文字時沒有動畫', '新舊都是 Text，加上不同的 ValueKey。'], ['為每個元件都加上長動畫，操作變得遲緩', '只用在需要說明變化的地方，並保持在 300 毫秒內。']],
    task: ['寫 Widget fadeMessage(bool visible)：回傳 AnimatedOpacity，opacity 在 visible 時為 1，否則為 0；duration 為 const Duration(milliseconds: 200)；child 為 const Text(\'已儲存\')。', c`Widget fadeMessage(bool visible) {
  return AnimatedOpacity(
    opacity: visible ? 1 : 0,
    duration: const Duration(milliseconds: 200),
    child: const Text('已儲存'),
  );
}`, ['AnimatedOpacity(', 'opacity: visible ? 1 : 0', 'const Duration(milliseconds: 200)', "const Text('已儲存')"], '透明不等於移除，隱藏的按鈕仍需另外停用。'],
    quiz: ['系統開啟「減少動態」時，App 應該怎麼做？', ['縮短或取消非必要的動畫', '加快兩倍', '忽略設定', '關閉 App'], 0, '以 MediaQuery.disableAnimationsOf(context) 判斷。']
  },
  'explicit-animation': {
    why: '需要重複、暫停、倒轉或多段協調時，使用 AnimationController。它在指定時間內產生 0 到 1 的值，每一格更新一次；Tween 把數值轉成需要的範圍，CurvedAnimation 套用速度變化，Interval 讓多段動畫依序或重疊。\n\nvsync 使用 SingleTickerProviderStateMixin，畫面不可見時會停止計算以節省電力。Controller 必須在 dispose 釋放。\n\n顯示時使用 FadeTransition、SlideTransition 等元件，或以 AnimatedBuilder 包住會改變的部分，並把不變的內容放在 child，避免每一格都重建。只改變透明度與位移的成本較低，改變版面大小則較高。\n\nHero 讓兩個頁面中相同 tag 的元件在切換時平滑移動，常用於列表縮圖到詳細頁。同一頁面的 tag 不可重複，因此使用項目編號。重複播放的動畫要提供停止方式，並在減少動態時不播放。',
    code: c`import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: LessonsPage()));

class LessonsPage extends StatefulWidget {
  const LessonsPage({super.key});
  @override
  State<LessonsPage> createState() => _LessonsPageState();
}

class _LessonsPageState extends State<LessonsPage> with SingleTickerProviderStateMixin {
  late final _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 600));
  // 兩段動畫：前 60% 淡入，後 60% 移動，中間重疊
  late final _fade = CurvedAnimation(parent: _controller, curve: const Interval(0, 0.6));
  late final _slide = Tween(begin: const Offset(0, 0.5), end: Offset.zero)
      .animate(CurvedAnimation(parent: _controller, curve: const Interval(0.4, 1, curve: Curves.easeOut)));

  @override
  void initState() {
    super.initState();
    _controller.addStatusListener((status) => debugPrint(status.name));
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_controller.isDismissed) {
      MediaQuery.disableAnimationsOf(context) ? _controller.value = 1 : _controller.forward();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          FadeTransition(
            opacity: _fade,
            child: SlideTransition(position: _slide, child: const Text('歡迎回來')),
          ),
          AnimatedBuilder(
            animation: _controller,
            child: const FlutterLogo(size: 40), // 只建立一次
            builder: (context, child) => Transform.rotate(angle: _controller.value * 6.28, child: child),
          ),
          TextButton(
            onPressed: () => _controller.isForwardOrCompleted ? _controller.reverse() : _controller.forward(),
            child: const Text('播放或倒轉'),
          ),
          for (final id in [1, 2])
            ListTile(
              leading: Hero(tag: 'course-$id', child: const Icon(Icons.book)),
              title: Text('課程 $id'),
              onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => DetailPage(id: id))),
            ),
        ],
      ),
    ),
  );
}

class DetailPage extends StatelessWidget {
  const DetailPage({super.key, required this.id});
  final int id;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text('課程 $id 內容')),
    body: Center(child: Hero(tag: 'course-$id', child: const Icon(Icons.book, size: 160))),
  );
}`,
    out: '› forward\n› completed\n歡迎回來\n播放或倒轉\n課程 1\n課程 2\n▶ 按「播放或倒轉」\n› reverse\n› dismissed\n播放或倒轉\n課程 1\n課程 2\n▶ 按「播放或倒轉」\n› forward\n› completed\n歡迎回來\n播放或倒轉\n課程 1\n課程 2\n▶ 按「課程 2」\n課程 2 內容\n▶ 使用系統返回\n歡迎回來\n播放或倒轉\n課程 1\n課程 2',
    walk: ['› 後面是動畫狀態：forward 播放中、completed 完成、reverse 倒轉中、dismissed 回到起點。', '倒轉完成後「歡迎回來」完全透明，因此不在畫面中。', '切換頁面時，書本圖示會從列表位置放大到詳細頁。', 'late final 在第一次使用時建立，此時 this 已可作為 vsync。'],
    traps: [['出現「AnimationController.dispose() called more than once」或 ticker 洩漏', '只在建立它的 State 釋放一次。'], ['監聽 controller 並在每一格呼叫 setState，整頁重建', '使用 AnimatedBuilder 只更新需要的部分。']],
    task: ['寫 Widget spinning(Animation<double> animation, Widget child)：回傳 AnimatedBuilder，animation 為 animation，傳入 child，builder 以 Transform.rotate(angle: animation.value * 6.28, child: child) 包住 child。', c`Widget spinning(Animation<double> animation, Widget child) {
  return AnimatedBuilder(
    animation: animation,
    child: child,
    builder: (context, child) => Transform.rotate(
      angle: animation.value * 6.28,
      child: child,
    ),
  );
}`, ['AnimatedBuilder(', 'animation: animation', 'child: child,\n    builder:', 'Transform.rotate(', 'angle: animation.value * 6.28'], '固定內容放在 child，不會每一格重建。'],
    quiz: ['AnimatedBuilder 的 child 參數有什麼用途？', ['保存不變的內容，避免每一格重新建立', '指定動畫時間', '停止動畫', '取代 controller'], 0, 'builder 會收到同一個 child，可直接使用。']
  },
  'app-project': {
    why: '這個專案製作多頁學習追蹤 App：查看課程、開啟詳細內容、記錄學習時間，並在首頁顯示統計。整合 go_router、Riverpod、表單與深層連結。\n\n先畫出資料流：repository 負責讀寫，notifier 保存學習紀錄，統計由紀錄計算，頁面只顯示與送出操作。這樣詳細頁新增紀錄後，首頁統計會自動更新，不需要手動傳遞。\n\n路由以編號表示，直接開啟 /courses/2 也能正常顯示；編號不存在時顯示找不到。\n\n每個操作都要有回饋：輸入錯誤顯示說明，成功顯示訊息，刪除可以復原。時間由外部提供，測試與展示才固定。接下來可加入本機儲存、同步與通知；因為畫面只認得 repository 介面，替換時不必修改頁面。',
    code: c`import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

const courses = {1: 'Dart 基礎', 2: 'Flutter 版面'};

class StudyRecord {
  const StudyRecord({required this.courseId, required this.minutes, required this.at});
  final int courseId;
  final int minutes;
  final DateTime at;
}

final clockProvider = Provider<DateTime Function()>((ref) => () => DateTime(2026, 9, 5, 10));

class StudyLog extends Notifier<List<StudyRecord>> {
  @override
  List<StudyRecord> build() => [StudyRecord(courseId: 1, minutes: 20, at: DateTime(2026, 9, 4))];

  void add(int courseId, int minutes) {
    if (!courses.containsKey(courseId) || minutes < 1 || minutes > 600) throw ArgumentError('學習紀錄不正確');
    state = [...state, StudyRecord(courseId: courseId, minutes: minutes, at: ref.read(clockProvider)())];
  }

  void remove(StudyRecord record) => state = [for (final item in state) if (!identical(item, record)) item];
}

final studyLogProvider = NotifierProvider<StudyLog, List<StudyRecord>>(StudyLog.new);

// 統計由紀錄計算，永遠一致
final minutesByCourseProvider = Provider((ref) {
  final result = {for (final id in courses.keys) id: 0};
  for (final record in ref.watch(studyLogProvider)) {
    result.update(record.courseId, (value) => value + record.minutes);
  }
  return result;
});

final routerProvider = Provider((ref) {
  final router = GoRouter(
    routes: [
      GoRoute(
        path: '/',
        builder: (context, state) => const HomePage(),
        routes: [
          GoRoute(
            path: 'courses/:id',
            builder: (context, state) {
              final id = int.tryParse(state.pathParameters['id']!);
              return courses.containsKey(id) ? CoursePage(id: id!) : const Scaffold(body: Center(child: Text('找不到課程')));
            },
          ),
        ],
      ),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});

void main() => runApp(const ProviderScope(child: StudyApp()));

class StudyApp extends ConsumerWidget {
  const StudyApp({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) => MaterialApp.router(routerConfig: ref.watch(routerProvider));
}

class HomePage extends ConsumerWidget {
  const HomePage({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final minutes = ref.watch(minutesByCourseProvider);
    return Scaffold(
      appBar: AppBar(title: Text('總計 §{minutes.values.fold<int>(0, (a, b) => a + b)} 分鐘')),
      body: ListView(
        children: [
          for (final MapEntry(key: id, value: title) in courses.entries)
            ListTile(title: Text(title), trailing: Text('§{minutes[id]} 分'), onTap: () => context.go('/courses/$id')),
        ],
      ),
    );
  }
}

class CoursePage extends ConsumerStatefulWidget {
  const CoursePage({super.key, required this.id});
  final int id;
  @override
  ConsumerState<CoursePage> createState() => _CoursePageState();
}

class _CoursePageState extends ConsumerState<CoursePage> {
  final _form = GlobalKey<FormState>();
  final _minutes = TextEditingController();

  @override
  void dispose() {
    _minutes.dispose();
    super.dispose();
  }

  void _save() {
    if (!_form.currentState!.validate()) return;
    final log = ref.read(studyLogProvider.notifier); // 離開頁面後 ref 不能再使用，因此先取得
    log.add(widget.id, int.parse(_minutes.text));
    final record = ref.read(studyLogProvider).last;
    _minutes.clear();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('已記錄 §{record.minutes} 分鐘'),
        action: SnackBarAction(label: '復原', onPressed: () => log.remove(record)),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final records = ref.watch(studyLogProvider).where((record) => record.courseId == widget.id);
    return Scaffold(
      appBar: AppBar(title: Text(courses[widget.id]!)),
      body: Form(
        key: _form,
        child: ListView(
          children: [
            TextFormField(
              controller: _minutes,
              keyboardType: .number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly],
              decoration: const InputDecoration(labelText: '學習分鐘'),
              validator: (value) => switch (int.tryParse(value ?? '')) { != null && >= 1 && <= 600 => null, _ => '請輸入 1 到 600' },
            ),
            FilledButton(onPressed: _save, child: const Text('新增紀錄')),
            if (records.isEmpty) const Text('還沒有紀錄'),
            for (final record in records) Text('§{record.at.month}/§{record.at.day}　§{record.minutes} 分鐘'),
          ],
        ),
      ),
    );
  }
}`,
    out: '總計 20 分鐘\nDart 基礎　20 分\nFlutter 版面　0 分\n▶ 按「Flutter 版面」\nFlutter 版面\n學習分鐘\n新增紀錄\n還沒有紀錄\n▶ 在「學習分鐘」輸入「900」\nFlutter 版面\n學習分鐘\n900\n新增紀錄\n還沒有紀錄\n▶ 按「新增紀錄」\nFlutter 版面\n學習分鐘\n900\n請輸入 1 到 600\n新增紀錄\n還沒有紀錄\n▶ 在「學習分鐘」輸入「45」\nFlutter 版面\n學習分鐘\n45\n請輸入 1 到 600\n新增紀錄\n還沒有紀錄\n▶ 按「新增紀錄」\nFlutter 版面\n學習分鐘\n新增紀錄\n9/5　45 分鐘\n已記錄 45 分鐘　復原\n▶ 使用系統返回\n總計 65 分鐘\nDart 基礎　20 分\nFlutter 版面　45 分\n已記錄 45 分鐘　復原\n▶ 按「復原」\n總計 20 分鐘\nDart 基礎　20 分\nFlutter 版面　0 分',
    walk: ['詳細頁新增紀錄，首頁統計自動增加。', '返回後仍可在提示訊息中復原。', '畫面與 notifier 都檢查分鐘數，其他呼叫者也不能加入錯誤資料。', '測試時可覆寫 clockProvider，提供固定時間。'],
    traps: [['以回傳值逐頁傳遞更新後的清單，某一頁忘記更新', '所有頁面監看同一個 provider。'], ['另外保存總分鐘數，刪除紀錄後忘記扣除', '由紀錄計算。']],
    task: ['寫 int totalMinutes(List<StudyRecord> records, int courseId)：以 where 篩選 record.courseId == courseId，再以 fold<int> 加總 record.minutes。', c`int totalMinutes(List<StudyRecord> records, int courseId) {
  return records
      .where((record) => record.courseId == courseId)
      .fold<int>(0, (sum, record) => sum + record.minutes);
}`, ['.where((record) => record.courseId == courseId)', '.fold<int>(0, (sum, record) => sum + record.minutes)'], '先篩選課程，再累計分鐘。'],
    quiz: ['為什麼統計以另一個 provider 計算，而不是另外儲存？', ['紀錄改變時自動更新，不會不一致', '可以減少頁面', 'Riverpod 不能儲存數字', '避免使用 Map'], 0, '單一資料來源加上計算結果，最不容易出錯。']
  }
};
