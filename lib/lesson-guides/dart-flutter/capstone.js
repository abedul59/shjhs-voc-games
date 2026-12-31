import { code as c } from '../code.js';

export default {
  'custom-paint': {
    why: '圖表、簽名與特殊圖形無法以一般元件組合時，使用 CustomPainter。paint 取得 Canvas 與 Size，以 Paint 設定顏色與粗細，繪製線段、矩形、路徑與文字。座標原點在左上角，y 向下增加，因此圖表的高度需要反轉。\n\nshouldRepaint 比較新舊資料，相同時不重畫；固定回傳 true 會浪費效能。會隨動畫改變時，把 Listenable 傳入 super(repaint: ...)，可以只重畫而不重建元件。\n\n資料轉座標的計算寫成純函式，方便測試，也能同時用於點擊判斷。\n\n畫布內容對螢幕閱讀器是空白的，因此要以 Semantics 提供摘要，並考慮在旁邊提供文字表格。顏色取自主題，不可只以顏色區分資料。文字使用 TextPainter，要傳入文字方向與縮放，並在使用後 dispose。',
    code: c`import 'dart:math' as math;

import 'package:material_ui/material_ui.dart';

typedef Bar = ({String label, int minutes});

// 純函式：繪圖與點擊共用
List<Rect> layoutBars(List<Bar> bars, Size size) {
  if (bars.isEmpty) return const [];
  final highest = bars.map((bar) => bar.minutes).reduce(math.max);
  final slot = size.width / bars.length;
  return [
    for (final (index, bar) in bars.indexed)
      () {
        final height = highest == 0 ? 0.0 : size.height * bar.minutes / highest;
        return Rect.fromLTWH(slot * index + slot * 0.2, size.height - height, slot * 0.6, height); // y 向下增加
      }(),
  ];
}

class BarPainter extends CustomPainter {
  const BarPainter({required this.bars, required this.selected, required this.color, required this.highlight});
  final List<Bar> bars;
  final int? selected;
  final Color color;
  final Color highlight;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint();
    for (final (index, rect) in layoutBars(bars, size).indexed) {
      paint.color = index == selected ? highlight : color;
      canvas.drawRRect(RRect.fromRectAndCorners(rect, topLeft: const Radius.circular(4), topRight: const Radius.circular(4)), paint);
    }
  }

  @override
  bool shouldRepaint(BarPainter old) => old.bars != bars || old.selected != selected || old.color != color || old.highlight != highlight;
}

void main() {
  const bars = <Bar>[(label: '一', minutes: 30), (label: '二', minutes: 60), (label: '三', minutes: 15)];
  for (final rect in layoutBars(bars, const Size(300, 120))) {
    debugPrint('左 §{rect.left.round()} 上 §{rect.top.round()} 高 §{rect.height.round()}');
  }
  runApp(const MaterialApp(home: Scaffold(body: StudyChart(bars: bars))));
}

class StudyChart extends StatefulWidget {
  const StudyChart({super.key, required this.bars});
  final List<Bar> bars;
  @override
  State<StudyChart> createState() => _StudyChartState();
}

class _StudyChartState extends State<StudyChart> {
  int? _selected;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final summary = widget.bars.map((bar) => '週§{bar.label} §{bar.minutes} 分').join('，');
    return Column(
      children: [
        const SizedBox(height: 40),
        Semantics(
          label: '每日學習時間長條圖',
          value: summary, // 螢幕閱讀器取得相同資訊
          child: SizedBox(
            height: 120,
            child: LayoutBuilder(
              builder: (context, constraints) => GestureDetector(
                onTapUp: (details) {
                  final slot = constraints.maxWidth / widget.bars.length;
                  setState(() => _selected = (details.localPosition.dx ~/ slot).clamp(0, widget.bars.length - 1));
                },
                child: CustomPaint(
                  size: constraints.biggest,
                  painter: BarPainter(bars: widget.bars, selected: _selected, color: colors.primary, highlight: colors.tertiary),
                ),
              ),
            ),
          ),
        ),
        Text(_selected == null ? '點擊長條查看' : '週§{widget.bars[_selected!].label}：§{widget.bars[_selected!].minutes} 分鐘'),
      ],
    );
  }
}`,
    out: '› 左 20 上 60 高 60\n› 左 120 上 0 高 120\n› 左 220 上 90 高 30\n點擊長條查看\n▶ 按「每日學習時間長條圖」\n週二：60 分鐘',
    walk: ['點擊圖表中央選取週二；長條會換成強調色。', '以最高值作為比例，60 分鐘占滿 120 像素。', '點擊整個欄位都有效，不必精準點到很短的長條。', '所有值為 0 時，另外處理以避免除以零。'],
    traps: [['shouldRepaint 固定回傳 true', '比較會影響畫面的欄位。'], ['在 paint 中排序或讀取檔案', '先準備資料，paint 只負責繪製。']],
    task: ['寫 class DotPainter extends CustomPainter：const 建構子 required this.color，final Color color；paint 以 canvas.drawCircle(size.center(Offset.zero), size.shortestSide / 2, Paint()..color = color) 畫圓；shouldRepaint 比較 color。', c`class DotPainter extends CustomPainter {
  const DotPainter({required this.color});

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawCircle(
      size.center(Offset.zero),
      size.shortestSide / 2,
      Paint()..color = color,
    );
  }

  @override
  bool shouldRepaint(DotPainter oldDelegate) => oldDelegate.color != color;
}`, ['class DotPainter extends CustomPainter', 'canvas.drawCircle(', 'size.center(Offset.zero)', 'Paint()..color = color', 'oldDelegate.color != color'], '半徑使用較短邊的一半，才不會超出範圍。'],
    quiz: ['繪製的圖表如何讓螢幕閱讀器使用者取得資訊？', ['以 Semantics 提供名稱與資料摘要', '加大線條', '改用紅色', '不需要處理'], 0, '畫布本身不包含可以朗讀的文字。']
  },
  'ffi-plugin': {
    why: 'FFI 讓 Dart 直接呼叫 C 函式，不經過訊息傳遞，適合既有的 C 函式庫、壓縮、音訊與大量運算。需要系統畫面或 Kotlin、Swift API 時，則使用平台 plugin。\n\n現在的做法是 build hook：在 hook/build.dart 描述如何編譯 C 程式，執行與建置 App 時會自動處理各平台；Dart 以 @Native 宣告外部函式。flutter create --template=package_ffi 可建立範本，函式較多時用 ffigen 由標頭檔產生宣告。\n\nC 沒有 Dart 的安全保護：型別或長度錯誤會直接使 App 當機。以 malloc 配置的記憶體不會自動回收，應使用 using 與 Arena，在結束時釋放。\n\n同步呼叫會占用目前執行緒，耗時運算放到 Isolate.run。對外只提供一般 Dart API，隱藏指標。\n\nFederated plugin 則把共用介面與各平台實作拆成不同 package，讓其他團隊可以增加新平台。',
    code: c`// 檔案：src/checksum.h
#include <stdint.h>
#if _WIN32
#define EXPORT __declspec(dllexport)
#else
#define EXPORT __attribute__((visibility("default")))
#endif
EXPORT uint32_t checksum(const uint8_t *data, intptr_t length);
// 檔案：src/checksum.c
#include "checksum.h"

// FNV-1a 雜湊，用於檢查內容是否改變；不可用於密碼
uint32_t checksum(const uint8_t *data, intptr_t length) {
  uint32_t hash = 2166136261u;
  for (intptr_t i = 0; i < length; i++) {
    hash = (hash ^ data[i]) * 16777619u;
  }
  return hash;
}
// 檔案：hook/build.dart
import 'package:hooks/hooks.dart';
import 'package:native_toolchain_c/native_toolchain_c.dart';

// dart run、dart test 與 flutter build 會自動執行
void main(List<String> args) => build(args, (input, output) async {
  final builder = CBuilder.library(name: 'checksum', assetName: 'src/bindings.dart', sources: ['src/checksum.c']);
  await builder.run(input: input, output: output);
});
// 檔案：lib/src/bindings.dart
import 'dart:ffi';

// 名稱與型別必須和 C 完全一致
@Native<Uint32 Function(Pointer<Uint8>, IntPtr)>()
external int checksum(Pointer<Uint8> data, int length);
// 檔案：lib/checksum.dart
import 'dart:convert';
import 'dart:ffi';
import 'dart:isolate';
import 'dart:typed_data';

import 'package:ffi/ffi.dart';

import 'src/bindings.dart' as native;

// 公開 API 不出現指標
String checksum(Uint8List bytes) => using((arena) {
  final data = arena<Uint8>(bytes.isEmpty ? 1 : bytes.length); // 離開時自動釋放
  data.asTypedList(bytes.length).setAll(0, bytes);
  return native.checksum(data, bytes.length).toRadixString(16).padLeft(8, '0');
});

String checksumText(String text) => checksum(utf8.encode(text));

// 大型資料移到背景，不阻塞畫面
Future<String> checksumInBackground(Uint8List bytes) => Isolate.run(() => checksum(bytes));
// 檔案：bin/main.dart
import 'dart:typed_data';

import 'package:ffi_lab/checksum.dart';

Future<void> main() async {
  print('空白 §{checksumText('')}');
  print('Dart §{checksumText('Dart')}');
  print('中文 §{checksumText('學習筆記')}');
  print('相同內容得到相同結果：§{checksumText('Dart') == checksumText('Dart')}');
  final large = Uint8List(10 * 1024 * 1024);
  print('10 MB §{await checksumInBackground(large)}');
}`,
    out: '空白 811c9dc5\nDart 56571b28\n中文 b9fe291d\n相同內容得到相同結果：true\n10 MB c19c9dc5',
    walk: ['空白內容的結果 811c9dc5 就是起始值 2166136261。', 'dependencies 需要 ffi、hooks 與 native_toolchain_c，電腦也要有 C 編譯器。', 'asTypedList 直接寫入配置的記憶體，不必逐一設定。', '網頁沒有 dart:ffi，需要以條件匯入提供其他實作。'],
    traps: [['以 malloc 配置後忘記釋放，記憶體持續增加', '使用 using((arena) { ... })。'], ['在 using 結束後仍使用指標', '指標已失效，會造成當機。離開前先轉成 Dart 資料。']],
    task: ['宣告外部函式：@Native<Int32 Function(Int32, Int32)>()，external int add(int a, int b)。', c`import 'dart:ffi';

@Native<Int32 Function(Int32, Int32)>()
external int add(int a, int b);`, ['@Native<Int32 Function(Int32, Int32)>()', 'external int add(int a, int b);'], '左邊描述 C 的型別，右邊是 Dart 使用的型別。'],
    nosol: true,
    starter: "import 'dart:ffi';\n\n// TODO：對應 C 的 int32_t add(int32_t a, int32_t b)\nint add(int a, int b) => 0;\n",
    quiz: ['哪個需求適合使用 FFI？', ['使用既有的 C 壓縮函式庫', '顯示系統分享畫面', '讀取一個設定值', '發送 HTTP 請求'], 0, '系統畫面使用平台 plugin，HTTP 使用一般套件。']
  },
  'code-push-limits': {
    why: 'App 發布後無法立即更新所有使用者，因此以功能旗標控制風險：程式先隨版本發布，但保持關閉，再逐步對 1%、10%、100% 的使用者開啟；發現問題時關閉旗標即可，不必等待審查。\n\n分組要穩定，同一位使用者每次結果相同，通常以旗標名稱加使用者編號計算雜湊。比例增加時，原本已開啟的人仍保持開啟。\n\n遠端設定可能取得失敗，因此 App 內建安全的預設值，並快取上次成功的內容；格式錯誤的值要忽略。旗標不是權限控制，付費與管理權限仍由伺服器檢查。\n\nFlutter 官方不提供程式碼熱更新。Shorebird 等服務可以更新 Dart 程式，但不能修改原生程式，也必須遵守商店規範，不可大幅改變 App 的用途。\n\n旗標有期限，完全開放後要刪除舊程式，否則組合會越來越難測試。',
    code: c`class Flag {
  const Flag({this.enabled = true, this.rollout = 0, this.minVersion = const [0, 0, 0]});
  final bool enabled; // 緊急關閉用
  final int rollout; // 0 到 100
  final List<int> minVersion;

  // 格式錯誤時回傳 null，改用內建預設
  static Flag? parse(Object? json) => switch (json) {
    {'enabled': final bool enabled, 'rollout': final int rollout, 'minVersion': final String version}
        when rollout >= 0 && rollout <= 100 && RegExp(r'^\d+\.\d+\.\d+$').hasMatch(version) =>
      Flag(enabled: enabled, rollout: rollout, minVersion: [for (final part in version.split('.')) int.parse(part)]),
    _ => null,
  };
}

class FeatureFlags {
  FeatureFlags({required this.userId, required this.version, required this.defaults});
  final String userId;
  final List<int> version;
  final Map<String, Flag> defaults;
  final Map<String, Flag> _remote = {};

  void update(Map<String, Object?> json) {
    for (final MapEntry(:key, :value) in json.entries) {
      final flag = Flag.parse(value);
      if (defaults.containsKey(key) && flag != null) _remote[key] = flag; // 忽略未知旗標與錯誤格式
    }
  }

  bool isOn(String name) {
    final flag = _remote[name] ?? defaults[name] ?? (throw ArgumentError('未定義的旗標 $name'));
    return flag.enabled && _atLeast(flag.minVersion) && bucket('$name:$userId') < flag.rollout;
  }

  bool _atLeast(List<int> required) {
    for (var i = 0; i < 3; i++) {
      if (version[i] != required[i]) return version[i] > required[i];
    }
    return true;
  }
}

// 固定的雜湊；String.hashCode 不保證各平台相同
int bucket(String key) {
  var hash = 2166136261;
  for (final unit in key.codeUnits) {
    hash = (hash ^ unit) & 0xFFFFFFFF;
    hash = ((hash * 403) + ((hash << 24) & 0xFFFFFFFF)) & 0xFFFFFFFF; // FNV-1a，避免網頁整數精確度問題
  }
  return hash % 100;
}

void main() {
  Set<int> enabledUsers(int rollout) {
    final result = <int>{};
    for (var id = 0; id < 1000; id++) {
      final flags = FeatureFlags(userId: '$id', version: [2, 1, 0], defaults: const {'new_editor': Flag()})
        ..update({'new_editor': {'enabled': true, 'rollout': rollout, 'minVersion': '2.0.0'}});
      if (flags.isOn('new_editor')) result.add(id);
    }
    return result;
  }

  final (ten, half) = (enabledUsers(10), enabledUsers(50));
  print('10%：§{ten.length} 人，50%：§{half.length} 人');
  print('原本開啟的人仍然開啟：§{half.containsAll(ten)}');

  final flags = FeatureFlags(userId: '7', version: [1, 9, 0], defaults: const {'new_editor': Flag(rollout: 0)});
  print('沒有網路：§{flags.isOn('new_editor')}');
  flags.update({'new_editor': {'enabled': true, 'rollout': 100, 'minVersion': '2.0.0'}});
  print('版本過舊：§{flags.isOn('new_editor')}');
  flags.update({'new_editor': {'enabled': true, 'rollout': 100, 'minVersion': '1.5.0'}});
  print('全部開放：§{flags.isOn('new_editor')}');
  flags.update({'new_editor': {'enabled': 'yes', 'rollout': 999}});
  print('收到錯誤設定：§{flags.isOn('new_editor')}');
  flags.update({'new_editor': {'enabled': false, 'rollout': 100, 'minVersion': '1.5.0'}});
  print('緊急關閉：§{flags.isOn('new_editor')}');
}`,
    out: '10%：112 人，50%：509 人\n原本開啟的人仍然開啟：true\n沒有網路：false\n版本過舊：false\n全部開放：true\n收到錯誤設定：true\n緊急關閉：false',
    walk: ['分組比例接近但不會剛好相等，因為由雜湊決定。', '收到錯誤設定時保留上一個有效值。', '雜湊加入旗標名稱，不同功能才不會總是由同一批人先使用。', '切換旗標前，舊功能與新功能都要能讀取相同的資料。'],
    traps: [['每次啟動以 Random 決定，同一位使用者的畫面一直改變', '以使用者編號計算固定分組。'], ['以旗標隱藏管理功能，當作權限保護', '伺服器必須檢查每個請求。']],
    task: ['寫 bool inRollout(int bucket, int rollout, {required bool enabled})：enabled 為 true 且 bucket 小於 rollout 時回傳 true。', c`bool inRollout(int bucket, int rollout, {required bool enabled}) {
  return enabled && bucket < rollout;
}`, ['{required bool enabled}', 'enabled && bucket < rollout'], 'bucket 為 0 到 99，rollout 為 100 時全部開啟。'],
    quiz: ['遠端設定讀取失敗時，應使用什麼？', ['上次成功的值或內建的安全預設', '開啟所有功能', '讓 App 停止運作', '隨機決定'], 0, '功能旗標不可成為 App 無法使用的原因。']
  },
  'package-publish': {
    why: '發布套件前先確認值得維護：使用者會依賴它的 API，修改也會影響別人。只在公司使用時，可放在私有 Git 或私有套件庫，並設定 publish_to 避免誤發。\n\nlib 根目錄的檔案是公開 API，內部實作放在 lib/src，再以 export show 選擇公開內容。公開越少，日後越容易修改。\n\n版本遵守語意化版本：修正錯誤增加 patch，新增相容功能增加 minor，破壞相容增加 major；在 0.x 階段，minor 就代表可能不相容。依賴範圍使用 ^，不要鎖定單一版本，以免與其他套件衝突。\n\n準備 README、CHANGELOG、LICENSE、example 與 API 文件，並以 dart pub publish --dry-run 檢查。發布後不能刪除，只能在七天內 retract。建議以 GitHub Actions 的 OIDC 自動發布，不需要保存 token，並使用已驗證網域的 publisher。',
    code: c`// 檔案：pubspec.yaml
name: academy_grade
description: 將分數轉換為等第，並提供可自訂的級距與清楚的錯誤說明，適合課程與測驗程式使用。
version: 1.1.0
repository: https://github.com/example/academy_grade
topics: [education, grading]
environment:
  sdk: ^3.10.0
dev_dependencies:
  lints: ^6.1.0
  test: ^1.34.0
// 檔案：CHANGELOG.md
## 1.1.0

- 新增 ´GradeScale.custom´。

## 1.0.0

- 首次發布。
// 檔案：README.md
# academy_grade

將 0 到 100 的分數轉換為等第。

´´´dart
final scale = GradeScale.standard();
print(scale.of(92)); // A
´´´
// 檔案：LICENSE
BSD 3-Clause License（發布時放入完整授權內容）
// 檔案：example/main.dart
import 'package:academy_grade/academy_grade.dart';

void main() {
  print(GradeScale.standard().of(92));
  print(GradeScale.custom({60: '及格', 0: '不及格'}).of(59));
}
// 檔案：lib/academy_grade.dart
/// 將分數轉換為等第。
library;

export 'src/grade_scale.dart' show GradeScale; // 只公開需要的型別
// 檔案：lib/src/grade_scale.dart
import 'validation.dart';

/// 由最低分數與等第組成的級距。
class GradeScale {
  /// 使用自訂級距；必須包含最低分 0。
  ///
  /// ´´´dart
  /// GradeScale.custom({60: '及格', 0: '不及格'});
  /// ´´´
  GradeScale.custom(Map<int, String> levels) : _levels = [...levels.entries]..sort((a, b) => b.key.compareTo(a.key)) {
    if (!levels.containsKey(0)) throw ArgumentError.value(levels, 'levels', '必須包含 0 分');
  }

  /// A（90）、B（80）、C（60）、F。
  factory GradeScale.standard() => GradeScale.custom(const {90: 'A', 80: 'B', 60: 'C', 0: 'F'});

  final List<MapEntry<int, String>> _levels;

  /// 回傳 [score] 的等第；不在 0 到 100 時拋出 [RangeError]。
  String of(num score) {
    checkScore(score);
    return _levels.firstWhere((level) => score >= level.key).value;
  }
}
// 檔案：lib/src/validation.dart
void checkScore(num score) {
  if (score.isNaN || score < 0 || score > 100) throw RangeError.value(score, 'score', '必須在 0 到 100 之間');
}
// 檔案：test/grade_scale_test.dart
import 'package:academy_grade/academy_grade.dart';
import 'package:test/test.dart';

void main() {
  test('標準級距的邊界', () {
    final scale = GradeScale.standard();
    expect([100, 90, 89.9, 60, 59, 0].map(scale.of), ['A', 'A', 'B', 'C', 'F', 'F']);
  });
  test('拒絕不正確的分數與級距', () {
    expect(() => GradeScale.standard().of(101), throwsRangeError);
    expect(() => GradeScale.custom({60: '及格'}), throwsArgumentError);
  });
}`,
    out: '$ dart run example/main.dart\nA\n不及格\n$ dart test\n✓ 標準級距的邊界\n✓ 拒絕不正確的分數與級距\n全部通過（2）\n$ dart pub publish --dry-run\nTotal compressed archive size: 1 KB.\nThe server may enforce additional checks.\n\nPackage has 0 warnings.',
    walk: ['validation.dart 沒有匯出，日後可以自由修改。', '文件註解以 /// 撰寫，pub.dev 會自動產生 API 文件。', 'LICENSE 必須是完整授權內容，範例只保留名稱。', '本課只執行檢查，沒有真正發布。'],
    traps: [['移除公開方法卻只增加 patch 版本', '破壞相容必須增加 major，並先以 @Deprecated 提醒。'], ['其他專案匯入 package:academy_grade/src/validation.dart', 'src 是內部內容，隨時可能改變。只匯入公開檔案。']],
    task: ['寫 pubspec.yaml：name 為 hello_kit，description 為「提供問候文字的 Dart 套件。」，version 為 0.1.0，environment 的 sdk 為 ^3.10.0。', c`name: hello_kit
description: 提供問候文字的 Dart 套件。
version: 0.1.0
environment:
  sdk: ^3.10.0`, ['name: hello_kit', 'description: 提供問候文字的 Dart 套件。', 'version: 0.1.0', 'sdk: ^3.10.0'], '名稱使用小寫與底線。'],
    starter: "name: hello_kit\n# TODO：加入 description、version 與 environment\n",
    quiz: ['1.4.2 的套件移除一個公開方法，下一版應是？', ['2.0.0', '1.4.3', '1.5.0', '1.4.2'], 0, '使用者的程式會無法編譯，屬於破壞相容的變更。']
  },
  'store-automation': {
    why: '手動發布容易忘記步驟或上傳錯誤版本。自動化讓每次發布使用相同流程：檢查、建置、簽章、上傳測試版，再由人核准正式發布。\n\nFastlane 以 Fastfile 描述步驟，能管理憑證與上傳兩個商店；Codemagic 等服務提供 macOS 環境。無論選擇哪種，商店 API 金鑰都存入機密設定，並只給上傳需要的權限。\n\n建置編號使用 CI 編號，確保持續增加。同一份測試通過的成品應直接晉升到正式軌道，不要重新建置。\n\n分階段發布從小比例開始，每次提高前檢查無當機使用者比例、主要流程成功率與評價。資料太少時應等待，不可直接認定正常。指標惡化就暫停，停止擴大後再判斷修正方式。符號檔要同時上傳，否則當機報告無法閱讀。',
    code: c`// 檔案：fastlane/Fastfile
default_platform(:android)

platform :android do
  desc "上傳到內部測試"
  lane :internal do
    build_number = ENV.fetch("CI_BUILD_NUMBER")
    sh("cd .. && flutter test")
    sh("cd .. && flutter build appbundle --release --build-number=#{build_number} --obfuscate --split-debug-info=build/symbols")
    upload_to_play_store(
      track: "internal",
      aab: "../build/app/outputs/bundle/release/app-release.aab",
      json_key: ENV.fetch("PLAY_JSON_KEY_PATH")
    )
  end

  desc "將相同成品晉升到正式版 5%"
  lane :promote do
    upload_to_play_store(track: "internal", track_promote_to: "production", rollout: "0.05",
                         skip_upload_aab: true, json_key: ENV.fetch("PLAY_JSON_KEY_PATH"))
  end
end
// 檔案：tool/rollout.dart
// 依指標決定下一步
typedef Metrics = ({int users, double crashFree, double checkoutSuccess});

sealed class Decision {}

class Expand extends Decision {
  Expand(this.percent);
  final int percent;
}

class Wait extends Decision {
  Wait(this.reason);
  final String reason;
}

class Halt extends Decision {
  Halt(this.reasons);
  final List<String> reasons;
}

const stages = [5, 20, 50, 100];

Decision decide({required int current, required Metrics now, required Metrics baseline}) {
  if (now.users < 500) return Wait('只有 §{now.users} 位使用者，資料不足');
  final problems = [
    if (now.crashFree < 99.5 || now.crashFree < baseline.crashFree - 0.2) '無當機比例 §{now.crashFree}%（前一版 §{baseline.crashFree}%）',
    if (now.checkoutSuccess < baseline.checkoutSuccess - 1) '結帳成功率下降到 §{now.checkoutSuccess}%',
  ];
  if (problems.isNotEmpty) return Halt(problems);
  final next = stages.where((stage) => stage > current).firstOrNull;
  return next == null ? Wait('已全部開放') : Expand(next);
}

void main() {
  const baseline = (users: 50000, crashFree: 99.8, checkoutSuccess: 97.0);
  for (final (current, metrics) in <(int, Metrics)>[
    (5, (users: 120, crashFree: 100.0, checkoutSuccess: 100.0)),
    (5, (users: 2400, crashFree: 99.8, checkoutSuccess: 96.8)),
    (20, (users: 9000, crashFree: 99.4, checkoutSuccess: 93.0)),
    (100, (users: 48000, crashFree: 99.8, checkoutSuccess: 97.2)),
  ]) {
    final text = switch (decide(current: current, now: metrics, baseline: baseline)) {
      Expand(:final percent) => '擴大到 $percent%',
      Wait(:final reason) => '維持：$reason',
      Halt(:final reasons) => '暫停：§{reasons.join('；')}',
    };
    print('$current% → $text');
  }
}`,
    out: '5% → 維持：只有 120 位使用者，資料不足\n5% → 擴大到 20%\n20% → 暫停：無當機比例 99.4%（前一版 99.8%）；結帳成功率下降到 93.0%\n100% → 維持：已全部開放',
    walk: ['120 位使用者即使沒有當機，也不足以判斷。', '兩項指標惡化時同時列出，方便判斷影響。', 'Fastfile 需要 Ruby、Fastlane 與商店帳號，本課沒有真正上傳。', '擴大比例仍建議由人核准，工具負責提供一致的判斷依據。'],
    traps: [['每次發布重新建置正式版', '晉升已測試的同一份成品。'], ['把 Play 服務帳號 JSON 提交到 Git', '存入 CI 機密，執行時才寫入暫存檔。']],
    task: ['寫 int? nextStage(int current)：在 const [5, 20, 50, 100] 中以 where 找出大於 current 的第一個，使用 firstOrNull。', c`int? nextStage(int current) {
  return const [5, 20, 50, 100].where((stage) => stage > current).firstOrNull;
}`, ['const [5, 20, 50, 100]', '.where((stage) => stage > current)', '.firstOrNull'], '沒有下一階段時回傳 null。'],
    quiz: ['分階段發布只有 50 位使用者，沒有當機，應如何決定？', ['繼續觀察，累積足夠資料', '立即開放 100%', '停止發布', '刪除監控'], 0, '樣本太少，無法代表真正的品質。']
  },
  'capstone-language': {
    why: '第一個總整專案製作可重複使用的 Dart 套件與 CLI：讀取學習紀錄 CSV，檢查資料、計算統計，並以文字或 JSON 輸出。\n\n核心邏輯放在 lib，不使用 print、不讀取檔案，也不呼叫 exit，因此能在 Flutter 或伺服器使用；bin 只負責參數、檔案與結束代碼。\n\nCLI 要能與其他工具合作：正常結果寫到 stdout，錯誤寫到 stderr；成功為 0，資料錯誤為 1，參數錯誤為 64。使用者輸入錯誤時，指出行號與原因，不要顯示堆疊。\n\n一次列出所有錯誤，比遇到第一個就停止更有幫助。完成後以 dart build cli 建立執行檔，不需要安裝 Dart 也能使用。接下來可以加入更多輸出格式、支援大型檔案的串流讀取，並發布到 pub.dev。',
    code: c`// 檔案：lib/study_stats.dart
typedef StudyRecord = ({String course, DateTime date, int minutes});
typedef ParseResult = ({List<StudyRecord> records, List<String> errors});

ParseResult parseRecords(String source) {
  final records = <StudyRecord>[];
  final errors = <String>[];
  final lines = source.replaceFirst('\uFEFF', '').split(RegExp(r'\r?\n'));
  if (lines.first != 'course,date,minutes') return (records: records, errors: ['第 1 行：標題必須是 course,date,minutes']);
  for (final (index, line) in lines.indexed.skip(1)) {
    if (line.trim().isEmpty) continue;
    switch (line.split(',')) {
      case [final course, final dateText, final minutesText] when course.trim().isNotEmpty:
        final (date, minutes) = (_parseDate(dateText), int.tryParse(minutesText));
        if (date == null) {
          errors.add('第 §{index + 1} 行：日期「$dateText」不正確');
        } else if (minutes == null || minutes < 1 || minutes > 1440) {
          errors.add('第 §{index + 1} 行：分鐘「$minutesText」不正確');
        } else {
          records.add((course: course.trim(), date: date, minutes: minutes));
        }
      default:
        errors.add('第 §{index + 1} 行：需要課程、日期與分鐘');
    }
  }
  return (records: records, errors: errors);
}

// DateTime.parse 會把 2026-02-30 變成 3 月，因此要比對
DateTime? _parseDate(String text) {
  final date = DateTime.tryParse('§{text}T00:00:00Z');
  return date != null && date.toIso8601String().startsWith(text) ? date : null;
}

class StudyStats {
  StudyStats(List<StudyRecord> records) : days = {for (final record in records) record.date}.length {
    for (final record in records) {
      minutesByCourse.update(record.course, (value) => value + record.minutes, ifAbsent: () => record.minutes);
    }
  }
  final Map<String, int> minutesByCourse = {};
  final int days;
  int get total => minutesByCourse.values.fold(0, (a, b) => a + b);
  double get averagePerDay => days == 0 ? 0 : total / days;

  Map<String, Object> toJson() => {'total': total, 'days': days, 'averagePerDay': averagePerDay, 'courses': minutesByCourse};
}
// 檔案：bin/study.dart
import 'dart:convert';
import 'dart:io';

import 'package:args/args.dart';
import 'package:study_stats/study_stats.dart';

Future<void> main(List<String> arguments) async => exitCode = await run(arguments, stdout, stderr);

Future<int> run(List<String> arguments, StringSink out, StringSink err) async {
  final parser = ArgParser()
    ..addOption('format', allowed: ['text', 'json'], defaultsTo: 'text', help: '輸出格式')
    ..addFlag('help', abbr: 'h', negatable: false, help: '顯示說明');
  final ArgResults options;
  try {
    options = parser.parse(arguments);
    if (!options.flag('help') && options.rest.length != 1) throw const FormatException('請指定一個 CSV 檔案');
  } on FormatException catch (error) {
    err.writeln('§{error.message}\n用法：study [選項] <檔案>\n§{parser.usage}');
    return 64;
  }
  if (options.flag('help')) {
    out.writeln('用法：study [選項] <檔案>\n§{parser.usage}');
    return 0;
  }
  final String source;
  try {
    source = await File(options.rest.single).readAsString();
  } on FileSystemException {
    err.writeln('無法讀取 §{options.rest.single}');
    return 1;
  }
  final (:records, :errors) = parseRecords(source);
  if (errors.isNotEmpty) {
    errors.forEach(err.writeln);
    return 1;
  }
  final stats = StudyStats(records);
  if (options.option('format') == 'json') {
    out.writeln(jsonEncode(stats.toJson()));
  } else {
    for (final MapEntry(key: course, value: minutes) in stats.minutesByCourse.entries) {
      out.writeln('$course：$minutes 分鐘');
    }
    out.writeln('共 §{stats.days} 天，平均每天 §{stats.averagePerDay.toStringAsFixed(1)} 分鐘');
  }
  return 0;
}
// 檔案：test/study_stats_test.dart
import 'package:study_stats/study_stats.dart';
import 'package:test/test.dart';

void main() {
  test('同一天只算一天', () {
    final (:records, :errors) = parseRecords('course,date,minutes\r\nDart,2026-09-01,30\r\nGo,2026-09-01,20\r\n');
    expect(errors, isEmpty);
    expect(StudyStats(records).averagePerDay, 50);
  });
  test('一次列出所有錯誤', () {
    expect(parseRecords('course,date,minutes\nDart,2026-02-30,30\nGo,2026-09-01,0\nRust').errors, hasLength(3));
  });
  test('沒有資料時平均為 0', () => expect(StudyStats([]).averagePerDay, 0));
}
// 檔案：data/records.csv
course,date,minutes
Dart,2026-09-01,30
Flutter,2026-09-01,45
Dart,2026-09-02,20
// 檔案：data/broken.csv
course,date,minutes
Dart,2026-02-30,30
Go,2026-09-01`,
    out: '$ dart run bin/study.dart data/records.csv\nDart：50 分鐘\nFlutter：45 分鐘\n共 2 天，平均每天 47.5 分鐘\n$ dart run bin/study.dart --format=json data/records.csv\n{"total":95,"days":2,"averagePerDay":47.5,"courses":{"Dart":50,"Flutter":45}}\n$ dart run bin/study.dart data/broken.csv\n第 2 行：日期「2026-02-30」不正確\n第 3 行：需要課程、日期與分鐘\n（結束代碼 1）\n$ dart run bin/study.dart --format=xml data/records.csv\n"xml" is not an allowed value for option "--format".\n用法：study [選項] <檔案>\n    --format    輸出格式\n                [text (default), json]\n-h, --help      顯示說明\n（結束代碼 64）\n$ dart test\n✓ 同一天只算一天\n✓ 一次列出所有錯誤\n✓ 沒有資料時平均為 0\n全部通過（3）',
    walk: ['2 月 30 日被拒絕，而不是悄悄變成 3 月 2 日。', 'run 接收輸出對象，測試時可傳入 StringBuffer 檢查內容。', '結束代碼讓 shell 與 CI 能判斷是否成功。', '這個格式不支援含逗號的課程名稱；需要時改用 csv 套件。'],
    traps: [['在 lib 中呼叫 exit(1)，使用此套件的 App 直接關閉', '回傳錯誤，由 bin 決定結束代碼。'], ['錯誤訊息寫到 stdout，破壞 JSON 輸出', '錯誤寫到 stderr。']],
    task: ['寫 int exitCodeFor({required bool validUsage, required List<String> errors})：validUsage 為 false 回傳 64；errors 不是空的回傳 1；否則回傳 0。', c`int exitCodeFor({required bool validUsage, required List<String> errors}) {
  if (!validUsage) return 64;
  return errors.isNotEmpty ? 1 : 0;
}`, ['if (!validUsage) return 64', 'errors.isNotEmpty ? 1 : 0'], '64 是命令列用法錯誤的慣用代碼。'],
    quiz: ['核心函式庫為什麼不直接讀取檔案與輸出文字？', ['才能在 App、伺服器與測試中重複使用', 'Dart 不允許', '可以加快下載', '避免使用 Future'], 0, '輸入輸出留在 bin，核心只處理資料。']
  },
  'capstone-mobile': {
    why: '第二個專案製作離線優先的行動學習 App：下載課程後可以離線完成，進度保存在 SQLite，恢復連線時同步；重新啟動 App 也不會遺失。\n\n資料庫是唯一來源，畫面讀取它，同步程式也更新它。完成一課時，在同一個 transaction 寫入進度與待送紀錄。\n\n進度適合以「完成的集合」表示：伺服器與手機的結果取聯集，不會互相覆蓋，重送也安全。這比同步「完成百分比」簡單許多。\n\n畫面必須誠實：顯示有幾筆等待同步，而不是假裝完成。\n\n正式版還需要：登入與切換帳號時分開資料、下載進度與空間管理、背景同步、當機回報，以及在真正裝置測試飛航模式、低電量、低空間與 App 更新。商店提供的測試帳號也應包含可以完成的課程。',
    code: c`import 'package:material_ui/material_ui.dart';
import 'package:sqlite3/sqlite3.dart';

typedef Lesson = ({int id, String title, bool done});

class LearningStore extends ChangeNotifier {
  LearningStore(this._db) {
    _db.execute('''
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS lessons (id INTEGER PRIMARY KEY, title TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS progress (lesson_id INTEGER PRIMARY KEY REFERENCES lessons (id), pending INTEGER NOT NULL);
    ''');
  }
  final Database _db;

  List<Lesson> lessons() => [
    for (final row in _db.select('SELECT id, title, lesson_id IS NOT NULL AS done FROM lessons LEFT JOIN progress ON lesson_id = id ORDER BY id'))
      (id: row['id'] as int, title: row['title'] as String, done: row['done'] == 1),
  ];

  Set<int> pending() => {for (final row in _db.select('SELECT lesson_id FROM progress WHERE pending = 1')) row['lesson_id'] as int};

  void saveCourse(Map<int, String> lessons) => _transaction(() {
    for (final MapEntry(key: id, value: title) in lessons.entries) {
      _db.execute('INSERT INTO lessons VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET title = excluded.title', [id, title]);
    }
  });

  void complete(int id) => _transaction(() => _db.execute('INSERT INTO progress VALUES (?, 1) ON CONFLICT DO NOTHING', [id]));

  // 取聯集：伺服器與手機完成的課程都保留
  void mergeServer(Set<int> completed, Set<int> sent) => _transaction(() {
    for (final id in completed) {
      _db.execute('INSERT INTO progress SELECT id, 0 FROM lessons WHERE id = ? ON CONFLICT DO NOTHING', [id]);
    }
    for (final id in sent) {
      _db.execute('UPDATE progress SET pending = 0 WHERE lesson_id = ?', [id]);
    }
  });

  void _transaction(void Function() action) {
    _db.execute('BEGIN');
    try {
      action();
      _db.execute('COMMIT');
    } catch (_) {
      _db.execute('ROLLBACK');
      rethrow;
    }
    notifyListeners();
  }
}

class FakeServer {
  bool online = true;
  final Set<int> completed = {3}; // 已在平板完成第 3 課

  Future<Map<int, String>> course() async => {1: '認識 Widget', 2: '版面', 3: '狀態'};

  Future<Set<int>> sync(Set<int> sent) async {
    if (!online) throw Exception('離線');
    return completed..addAll(sent); // 集合：重送也安全
  }
}

void main() {
  final store = LearningStore(sqlite3.openInMemory()); // 正式版使用 path_provider 取得檔案位置
  runApp(MaterialApp(home: LearningPage(store: store, server: FakeServer())));
}

class LearningPage extends StatefulWidget {
  const LearningPage({super.key, required this.store, required this.server});
  final LearningStore store;
  final FakeServer server;
  @override
  State<LearningPage> createState() => _LearningPageState();
}

class _LearningPageState extends State<LearningPage> {
  String _message = '';

  Future<void> _sync() async {
    final sent = widget.store.pending();
    try {
      widget.store.mergeServer(await widget.server.sync(sent), sent);
      _message = '已同步';
    } on Exception {
      _message = '離線中，進度已保存在手機';
    }
    if (mounted) setState(() {});
  }

  Future<void> _download() async {
    widget.store.saveCourse(await widget.server.course());
    await _sync();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: ListenableBuilder(
        listenable: widget.store,
        builder: (context, _) {
          final lessons = widget.store.lessons();
          final done = lessons.where((lesson) => lesson.done).length;
          return Column(
            children: [
              if (lessons.isEmpty) TextButton(onPressed: _download, child: const Text('下載課程')),
              if (lessons.isNotEmpty) Text('完成 $done/§{lessons.length}，待同步 §{widget.store.pending().length}'),
              for (final lesson in lessons)
                TextButton(
                  onPressed: lesson.done
                      ? null
                      : () {
                          widget.store.complete(lesson.id);
                          _sync();
                        },
                  child: Text('§{lesson.done ? '☑' : '☐'} §{lesson.title}'),
                ),
              Text(_message),
              TextButton(
                onPressed: () {
                  widget.server.online = !widget.server.online;
                  _sync();
                },
                child: const Text('切換飛航模式'),
              ),
            ],
          );
        },
      ),
    ),
  );
}`,
    out: '下載課程\n切換飛航模式\n▶ 按「下載課程」\n完成 1/3，待同步 0\n☐ 認識 Widget\n☐ 版面\n☑ 狀態\n已同步\n切換飛航模式\n▶ 按「切換飛航模式」\n完成 1/3，待同步 0\n☐ 認識 Widget\n☐ 版面\n☑ 狀態\n離線中，進度已保存在手機\n切換飛航模式\n▶ 按「認識 Widget」\n完成 2/3，待同步 1\n☑ 認識 Widget\n☐ 版面\n☑ 狀態\n離線中，進度已保存在手機\n切換飛航模式\n▶ 按「版面」\n完成 3/3，待同步 2\n☑ 認識 Widget\n☑ 版面\n☑ 狀態\n離線中，進度已保存在手機\n切換飛航模式\n▶ 按「切換飛航模式」\n完成 3/3，待同步 0\n☑ 認識 Widget\n☑ 版面\n☑ 狀態\n已同步\n切換飛航模式',
    walk: ['下載後，平板完成的第 3 課自動出現在手機。', '離線時仍能完成課程，並顯示待同步數量。', '恢復連線後一次送出兩筆。', '重複點擊不會產生兩筆進度，因為 lesson_id 是主鍵。'],
    traps: [['同步「完成 60%」，兩台裝置互相覆蓋', '同步完成的課程編號集合，百分比由此計算。'], ['切換帳號後，看到前一位學生的進度', '每個帳號使用不同資料庫檔案，或在資料表加入使用者編號。']],
    task: ['寫 Set<int> mergeProgress(Set<int> local, Set<int> server)：回傳兩者的聯集。', c`Set<int> mergeProgress(Set<int> local, Set<int> server) {
  return local.union(server);
}`, ['local.union(server)'], '聯集保留任何一邊完成的課程。'],
    quiz: ['為什麼「完成的課程」適合以集合同步？', ['重送與合併都不會遺失或重複', '占用較少顏色', 'SQLite 只支援集合', '不需要伺服器'], 0, '聯集運算與順序無關，也可以重複執行。']
  },
  'capstone-web-desktop': {
    why: '第三個專案製作網頁與桌面使用的管理工作台：搜尋、排序、多選批次操作，並支援鍵盤與大螢幕。\n\n資料量大時，搜尋、排序與分頁由伺服器執行；此範例以少量資料示範操作。條件應反映在網址，使用者才能重新整理、分享與使用上一頁。\n\n批次操作有三個重點：選取以編號保存，排序或搜尋後不會選錯；只處理目前看得到的選取項目，避免誤改隱藏資料；執行後逐項回報，部分失敗時保留失敗的選取，方便重試。\n\n管理權限由伺服器檢查，隱藏按鈕只是介面。重要操作要確認，並留下是誰在何時修改的紀錄。\n\n桌面使用者需要清楚的焦點與快捷鍵；窄視窗則改為卡片，或讓表格水平捲動。發布前在 Chrome、Safari、Windows 與 macOS 實際確認。',
    code: c`import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

typedef Student = ({int id, String name, int score, bool active});

class RosterController extends ChangeNotifier {
  RosterController(this._students);
  List<Student> _students;
  final Set<int> _selected = {};
  String _keyword = '';
  bool descending = true;

  List<Student> get visible => [
    for (final student in _students)
      if (student.name.toLowerCase().contains(_keyword)) student,
  ]..sort((a, b) => descending ? b.score.compareTo(a.score) : a.score.compareTo(b.score));

  // 只計算看得到的選取，避免修改隱藏資料
  Set<int> get selected => {for (final student in visible) if (_selected.contains(student.id)) student.id};

  void search(String value) => _update(() => _keyword = value.trim().toLowerCase());
  void toggleSort() => _update(() => descending = !descending);
  void toggle(int id) => _update(() => _selected.remove(id) || _selected.add(id));
  void selectAll() => _update(() => _selected.addAll(visible.map((student) => student.id)));

  // 逐項執行，回傳失敗的原因
  Future<Map<int, String>> deactivate(Future<String?> Function(int id) request) async {
    final failures = <int, String>{};
    for (final id in selected) {
      final error = await request(id);
      if (error != null) {
        failures[id] = error; // 保留選取，方便重試
        continue;
      }
      _update(() {
        _selected.remove(id);
        _students = [for (final s in _students) s.id == id ? (id: s.id, name: s.name, score: s.score, active: false) : s];
      });
    }
    return failures;
  }

  void _update(void Function() change) {
    change();
    notifyListeners();
  }
}

// 模擬伺服器：權限在這裡檢查
Future<String?> requestDeactivate(int id) async => id == 3 ? '沒有權限' : null;

void main() => runApp(
  MaterialApp(
    home: RosterPage(
      controller: RosterController(const [
        (id: 1, name: 'Amy', score: 80, active: true),
        (id: 2, name: 'Ben', score: 95, active: true),
        (id: 3, name: 'Amanda', score: 88, active: true),
      ]),
    ),
  ),
);

class RosterPage extends StatefulWidget {
  const RosterPage({super.key, required this.controller});
  final RosterController controller;
  @override
  State<RosterPage> createState() => _RosterPageState();
}

class _RosterPageState extends State<RosterPage> {
  final _searchFocus = FocusNode();
  String _message = '';

  @override
  void dispose() {
    _searchFocus.dispose();
    super.dispose();
  }

  Future<void> _deactivate() async {
    final failures = await widget.controller.deactivate(requestDeactivate);
    if (mounted) setState(() => _message = failures.isEmpty ? '已全部停用' : '失敗 §{failures.length} 筆：§{failures.values.toSet().join('、')}');
  }

  @override
  Widget build(BuildContext context) {
    final roster = widget.controller;
    return CallbackShortcuts(
      bindings: {const SingleActivator(LogicalKeyboardKey.keyF, control: true): _searchFocus.requestFocus},
      child: Focus(
        autofocus: true,
        child: Scaffold(
          body: SafeArea(
            child: ListenableBuilder(
              listenable: roster,
              builder: (context, _) => Column(
                children: [
                  TextField(focusNode: _searchFocus, onChanged: roster.search, decoration: const InputDecoration(labelText: '搜尋（Ctrl+F）')),
                  OverflowBar(
                    children: [
                      TextButton(onPressed: roster.toggleSort, child: Text('分數§{roster.descending ? '由高到低' : '由低到高'}')),
                      TextButton(onPressed: roster.selectAll, child: const Text('全選')),
                      FilledButton(onPressed: roster.selected.isEmpty ? null : _deactivate, child: Text('停用 §{roster.selected.length} 人')),
                    ],
                  ),
                  for (final student in roster.visible)
                    CheckboxListTile(
                      key: ValueKey(student.id),
                      value: roster.selected.contains(student.id),
                      onChanged: (_) => roster.toggle(student.id),
                      title: Text('§{student.name}　§{student.score} 分　§{student.active ? '啟用' : '已停用'}'),
                    ),
                  Text(_message),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}`,
    out: '搜尋（Ctrl+F）\n分數由高到低　全選　停用 0 人\nBen　95 分　啟用\nAmanda　88 分　啟用\nAmy　80 分　啟用\n▶ 按「全選」\n搜尋（Ctrl+F）\n分數由高到低　全選　停用 3 人\nBen　95 分　啟用\nAmanda　88 分　啟用\nAmy　80 分　啟用\n▶ 在「搜尋（Ctrl+F）」輸入「am」\n搜尋（Ctrl+F）\nam\n分數由高到低　全選　停用 2 人\nAmanda　88 分　啟用\nAmy　80 分　啟用\n▶ 按「停用 2 人」\n搜尋（Ctrl+F）\nam\n分數由高到低　全選　停用 1 人\nAmanda　88 分　啟用\nAmy　80 分　已停用\n失敗 1 筆：沒有權限\n▶ 在「搜尋（Ctrl+F）」輸入「」\n搜尋（Ctrl+F）\n分數由高到低　全選　停用 2 人\nBen　95 分　啟用\nAmanda　88 分　啟用\nAmy　80 分　已停用\n失敗 1 筆：沒有權限\n▶ 按「分數由高到低」\n搜尋（Ctrl+F）\n分數由低到高　全選　停用 2 人\nAmy　80 分　已停用\nAmanda　88 分　啟用\nBen　95 分　啟用\n失敗 1 筆：沒有權限',
    walk: ['全選三人後搜尋 am，按鈕立即改為 2 人，隱藏的 Ben 不會被停用。', 'Amy 停用成功，Amanda 因權限失敗並保持選取。', '清除搜尋後，Ben 的選取仍然存在，因此顯示 2 人。', '正式專案以 go_router 的 query 保存搜尋與排序。'],
    traps: [['以清單索引保存選取，排序後停用錯誤的人', '以學生編號保存。'], ['批次操作只顯示「失敗」，無法知道哪些已完成', '逐項回報，並保留失敗的選取。']],
    task: ['寫 Set<int> visibleSelection(Set<int> selected, Iterable<int> visibleIds)：回傳 selected 與 visibleIds.toSet() 的交集。', c`Set<int> visibleSelection(Set<int> selected, Iterable<int> visibleIds) {
  return selected.intersection(visibleIds.toSet());
}`, ['selected.intersection(visibleIds.toSet())'], '交集只保留同時存在於兩邊的編號。'],
    quiz: ['隱藏「停用」按鈕，能防止沒有權限的人操作嗎？', ['不能，伺服器仍需檢查權限', '可以，完全安全', '只要加上密碼就可以', '桌面版可以'], 0, '使用者可以直接呼叫 API，介面不是安全邊界。']
  },
  'capstone-team': {
    why: '第四個專案模擬多個小組共同開發：課程組與徽章組各自負責功能，並以約定合作，而不是互相讀取內部程式。\n\n徽章需要知道學生完成課程。若課程功能直接呼叫徽章，兩組就會綁在一起；改由課程發布 LessonCompleted 事件，徽章自行訂閱，課程不需要知道有誰使用。\n\n事件是公開約定，修改欄位要考慮相容。處理者必須能重複接收同一事件，並且互不影響：徽章失敗不應造成課程無法完成。\n\n介面若有多種實作（記憶體、SQLite、API），以同一份契約測試檢查，避免各自行為不同。\n\n團隊流程包含：每個功能有負責人（CODEOWNERS）、小型 PR、共用的檢查清單、重要決定的 ADR，以及 CI 執行邊界檢查。新成員應能在一天內依 README 啟動專案並完成第一個修改。',
    code: c`// 檔案：lib/core/events.dart
import 'dart:async';

abstract class AppEvent {
  const AppEvent(this.id);
  final String id; // 用來辨識重複
}

class EventBus {
  EventBus({required this._onError});
  final void Function(Object error) _onError;
  final Map<Type, List<FutureOr<void> Function(AppEvent)>> _handlers = {};

  void on<T extends AppEvent>(FutureOr<void> Function(T) handler) => (_handlers[T] ??= []).add((event) => handler(event as T));

  // 一個處理者失敗，不影響其他處理者
  Future<void> publish(AppEvent event) async {
    for (final handler in _handlers[event.runtimeType] ?? const <FutureOr<void> Function(AppEvent)>[]) {
      try {
        await handler(event);
      } catch (error) {
        _onError(error);
      }
    }
  }
}
// 檔案：lib/features/courses/courses.dart
import '../../core/events.dart';

// 公開約定：其他小組只使用這個檔案
class LessonCompleted extends AppEvent {
  const LessonCompleted(super.id, {required this.student, required this.lesson});
  final String student;
  final int lesson;
}

class CourseService {
  CourseService(this._events);
  final EventBus _events;
  final Set<(String, int)> _completed = {};

  Future<bool> complete(String student, int lesson) async {
    if (!_completed.add((student, lesson))) return false; // 已完成過
    await _events.publish(LessonCompleted('$student-$lesson', student: student, lesson: lesson));
    return true;
  }
}
// 檔案：lib/features/badges/badges.dart
import '../../core/events.dart';
import '../courses/courses.dart';

abstract interface class BadgeStore {
  // 回傳累計次數；相同事件不重複計算
  Future<int> record(String student, String eventId);
}

class MemoryBadgeStore implements BadgeStore {
  final Map<String, Set<String>> _events = {};
  @override
  Future<int> record(String student, String eventId) async => ((_events[student] ??= {})..add(eventId)).length;
}

class JournalBadgeStore implements BadgeStore {
  final List<(String, String)> _journal = [];
  @override
  Future<int> record(String student, String eventId) async {
    if (!_journal.contains((student, eventId))) _journal.add((student, eventId));
    return _journal.where((entry) => entry.$1 == student).length;
  }
}

class BadgeService {
  BadgeService(EventBus events, this._store) {
    events.on<LessonCompleted>((event) async {
      if (await _store.record(event.student, event.id) >= 3) (badges[event.student] ??= {}).add('三課達人');
    });
  }
  final BadgeStore _store;
  final Map<String, Set<String>> badges = {};
}
// 檔案：test/badge_store_contract.dart
import 'package:academy/features/badges/badges.dart';
import 'package:test/test.dart';

// 每種實作都必須通過同一份契約
void badgeStoreContract(String name, BadgeStore Function() create) {
  group('$name 契約', () {
    test('分別累計每位學生', () async {
      final store = create();
      expect(await store.record('amy', 'e1'), 1);
      expect(await store.record('amy', 'e2'), 2);
      expect(await store.record('ben', 'e3'), 1);
    });
    test('重複事件只算一次', () async {
      final store = create();
      await store.record('amy', 'e1');
      expect(await store.record('amy', 'e1'), 1);
    });
  });
}
// 檔案：test/team_test.dart
import 'package:academy/core/events.dart';
import 'package:academy/features/badges/badges.dart';
import 'package:academy/features/courses/courses.dart';
import 'package:test/test.dart';

import 'badge_store_contract.dart';

void main() {
  badgeStoreContract('記憶體', MemoryBadgeStore.new);
  badgeStoreContract('日誌', JournalBadgeStore.new);

  test('完成三課取得徽章，課程不需要認識徽章', () async {
    final events = EventBus(onError: (error) => fail('$error'));
    final badges = BadgeService(events, MemoryBadgeStore());
    final courses = CourseService(events);
    for (final lesson in [1, 2, 2, 3]) {
      await courses.complete('amy', lesson);
    }
    expect(badges.badges, {'amy': {'三課達人'}});
  });

  test('某個功能失敗時，課程仍然完成', () async {
    final errors = <Object>[];
    final events = EventBus(onError: errors.add);
    var notified = false;
    events
      ..on<LessonCompleted>((_) => throw StateError('徽章服務故障'))
      ..on<LessonCompleted>((_) => notified = true);
    expect(await CourseService(events).complete('amy', 1), isTrue);
    expect(notified, isTrue);
    expect(errors, hasLength(1));
  });
}`,
    out: '✓ 記憶體 契約 分別累計每位學生\n✓ 記憶體 契約 重複事件只算一次\n✓ 日誌 契約 分別累計每位學生\n✓ 日誌 契約 重複事件只算一次\n✓ 完成三課取得徽章，課程不需要認識徽章\n✓ 某個功能失敗時，課程仍然完成\n全部通過（6）',
    walk: ['新增第三種 BadgeStore 時，只要加入一行契約測試。', '課程功能沒有匯入 badges，移除徽章不會影響它。', '這個事件匯流排只在記憶體中，App 關閉時會遺失；必要的動作需搭配 outbox 保存。', '簡單的直接呼叫更清楚時，不必使用事件。'],
    traps: [['事件加入整個 Course 物件，內部欄位一改就影響所有小組', '只放編號與必要資料。'], ['以事件取代所有函式呼叫，難以追蹤流程', '只用於跨功能、可以各自失敗的反應。']],
    task: ['定義 class CourseArchived extends AppEvent：const 建構子 CourseArchived(super.id, {required this.courseId})，final int courseId。', c`class CourseArchived extends AppEvent {
  const CourseArchived(super.id, {required this.courseId});

  final int courseId;
}`, ['class CourseArchived extends AppEvent', 'const CourseArchived(super.id, {required this.courseId})', 'final int courseId'], 'super.id 直接把參數交給父類別。'],
    quiz: ['契約測試的目的是什麼？', ['確認每種實作都有相同行為', '檢查勞動契約', '測量效能', '取代所有單元測試'], 0, '更換儲存方式時，使用者不會遇到不同結果。']
  },
  'capstone-release': {
    why: '最後的專案把整個課程整合成正式發布。目標不只是上架，而是能回答：這個版本是否可以發布、出現問題時如何停止，以及誰負責。\n\n先建立發布門檻，分為自動與人工兩類。自動包含測試、分析、建置、檔案大小與版本；人工包含真正裝置、無障礙、隱私說明與商店素材。每一項要有證據，沒有執行就是未通過，不能視為成功。\n\n接著準備復原方案：關閉功能旗標、停止分階段發布，以及上傳修正版。資料庫變更採用先擴充、後移除，讓新舊版本能同時運作；伺服器也要支援仍在使用的舊版。\n\n發布後觀察當機、主要流程、評價與客服回報，並約定觀察時間。最後進行檢討，把發生的問題變成下一次的自動檢查。完成後，你就具備從語言、畫面、資料、架構到營運的完整能力。',
    code: c`enum Area { quality, device, privacy, store, recovery }

sealed class Evidence {
  const Evidence();
}

class Passed extends Evidence {
  const Passed(this.proof, {required this.build});
  final String proof;
  final int build;
}

class FailedCheck extends Evidence {
  const FailedCheck(this.reason);
  final String reason;
}

class NotRun extends Evidence {
  const NotRun();
}

class Gate {
  const Gate(this.area, this.name, this.evidence, {this.blocking = true});
  final Area area;
  final String name;
  final Evidence evidence;
  final bool blocking;
}

class ReleasePlan {
  const ReleasePlan({required this.build, required this.platforms, required this.gates});
  final int build;
  final List<String> platforms;
  final List<Gate> gates;

  // 沒有執行、失敗或屬於其他版本的證據，都不算通過
  String? problem(Gate gate) => switch (gate.evidence) {
    NotRun() => '尚未執行',
    FailedCheck(:final reason) => reason,
    Passed(build: final tested) when tested != build => '證據來自版本 $tested，需要重新確認',
    Passed() => null,
  };

  ({bool ready, List<String> blockers, List<String> warnings}) review() {
    final blockers = <String>[
      for (final area in Area.values)
        if (!gates.any((gate) => gate.area == area)) '缺少 §{area.name} 檢查',
    ];
    final warnings = <String>[];
    for (final gate in gates) {
      final reason = problem(gate);
      if (reason != null) (gate.blocking ? blockers : warnings).add('§{gate.name}：$reason');
    }
    return (ready: blockers.isEmpty, blockers: blockers, warnings: warnings);
  }
}

void report(ReleasePlan plan) {
  final (:ready, :blockers, :warnings) = plan.review();
  print('版本 §{plan.build}（§{plan.platforms.join('、')}）：§{ready ? '可以發布' : '不可發布'}');
  for (final item in blockers) {
    print('  ✗ $item');
  }
  for (final item in warnings) {
    print('  ! $item');
  }
}

void main() {
  report(
    const ReleasePlan(
      build: 58,
      platforms: ['Android', 'iOS'],
      gates: [
        Gate(.quality, '自動測試', Passed('CI #812', build: 58)),
        Gate(.device, 'iPhone 實機測試', Passed('測試紀錄', build: 57)),
        Gate(.device, 'TalkBack 流程', NotRun()),
        Gate(.privacy, '資料收集說明', FailedCheck('尚未列出新的當機回報 SDK')),
        Gate(.store, '商店截圖', NotRun(), blocking: false),
      ],
    ),
  );
  report(
    const ReleasePlan(
      build: 59,
      platforms: ['Android', 'iOS'],
      gates: [
        Gate(.quality, '自動測試', Passed('CI #820', build: 59)),
        Gate(.device, '兩種平台實機測試', Passed('測試紀錄', build: 59)),
        Gate(.device, 'TalkBack 與 VoiceOver', Passed('錄影', build: 59)),
        Gate(.privacy, '資料收集說明', Passed('商店後台', build: 59)),
        Gate(.store, '商店截圖', NotRun(), blocking: false),
        Gate(.recovery, '停止發布與關閉旗標演練', Passed('演練紀錄', build: 59)),
      ],
    ),
  );
}`,
    out: '版本 58（Android、iOS）：不可發布\n  ✗ 缺少 recovery 檢查\n  ✗ iPhone 實機測試：證據來自版本 57，需要重新確認\n  ✗ TalkBack 流程：尚未執行\n  ✗ 資料收集說明：尚未列出新的當機回報 SDK\n  ! 商店截圖：尚未執行\n版本 59（Android、iOS）：可以發布\n  ! 商店截圖：尚未執行',
    walk: ['版本 57 的實機結果不能證明版本 58 正常。', '缺少復原演練的整個分類，也會阻止發布。', '不影響使用者的項目列為提醒，但仍清楚顯示未完成。', '範例中的證據是示範資料；自己的專案要連結真正的測試與紀錄。'],
    traps: [['沒有執行的檢查標示為「應該沒問題」', '明確寫成尚未執行。'], ['新版 App 一發布，伺服器就移除舊 API', '舊版可能使用數月，確認使用量後才移除。']],
    task: ["寫 String decision(List<String> blockers)：空的回傳 '可以發布'，否則回傳 '不可發布：' 加上以「、」連接的 blockers。", c`String decision(List<String> blockers) {
  if (blockers.isEmpty) return '可以發布';
  return '不可發布：§{blockers.join('、')}';
}`, ['if (blockers.isEmpty)', "return '可以發布'", "blockers.join('、')"], '列出原因，團隊才能知道下一步。'],
    quiz: ['發布檢查表中，尚未執行的項目應如何處理？', ['視為未通過，並明確列出', '視為通過', '從清單刪除', '發布後再說'], 0, '沒有證據就無法知道是否正常。']
  }
};
