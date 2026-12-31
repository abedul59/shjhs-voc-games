import { code as c } from '../code.js';

export default {
  permissions: {
    why: '相機、麥克風、定位、通知等能力需要使用者授權。好的流程是：先讓使用者操作相關功能，再說明原因，最後才顯示系統視窗。一開啟 App 就要求全部權限，最容易被拒絕。\n\n結果不只有同意與拒絕。iOS 拒絕一次後，系統就不再顯示視窗；Android 多次拒絕後也一樣，稱為永久拒絕，只能引導到系統設定。照片等權限還可能是 limited，只允許部分內容。\n\n使用者可以隨時在設定中撤銷，因此每次使用前都要檢查，不要自行保存「已授權」。從設定返回時，以生命週期事件重新檢查。\n\n拒絕後，其他功能仍應可用，例如改以手動輸入。平台檔案也要宣告：iOS 在 Info.plist 寫明用途，缺少時開啟功能會直接當機；Android 在 AndroidManifest.xml 列出。能使用系統選擇器時就不需要權限，例如挑選單張照片。',
    code: c`import 'package:material_ui/material_ui.dart';
import 'package:permission_handler/permission_handler.dart';

void main() => runApp(const MaterialApp(home: ScanPage()));

class ScanPage extends StatefulWidget {
  const ScanPage({super.key});
  @override
  State<ScanPage> createState() => _ScanPageState();
}

class _ScanPageState extends State<ScanPage> {
  late final AppLifecycleListener _lifecycle;
  PermissionStatus? _status;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onResume: _refresh); // 可能剛從系統設定返回
    _refresh();
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    final status = await Permission.camera.status; // 只檢查，不顯示視窗
    if (mounted) setState(() => _status = status);
  }

  Future<void> _start() async {
    final agreed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('使用相機掃描課本'),
        content: const Text('只在掃描時使用，影像不會上傳。'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('稍後再說')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('繼續')),
        ],
      ),
    );
    if (agreed != true) return;
    final status = await Permission.camera.request();
    if (mounted) setState(() => _status = status);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: switch (_status) {
          null => [const CircularProgressIndicator()],
          PermissionStatus.granted || PermissionStatus.limited => [const Text('相機已就緒')],
          PermissionStatus.permanentlyDenied => [
            const Text('相機權限已關閉'),
            const TextButton(onPressed: openAppSettings, child: Text('前往設定')),
            const ManualInput(),
          ],
          PermissionStatus.restricted => [const Text('裝置管理設定不允許使用相機'), const ManualInput()],
          _ => [
            FilledButton(onPressed: _start, child: const Text('開始掃描')),
            const ManualInput(),
          ],
        },
      ),
    ),
  );
}

// 不授權也能完成工作
class ManualInput extends StatelessWidget {
  const ManualInput({super.key});
  @override
  Widget build(BuildContext context) => const TextField(decoration: InputDecoration(labelText: '手動輸入條碼'));
}`,
    out: '開始掃描\n手動輸入條碼\n▶ 按「開始掃描」\n開始掃描\n手動輸入條碼\n使用相機掃描課本\n只在掃描時使用，影像不會上傳。\n稍後再說　繼續\n▶ 按「繼續」\n開始掃描\n手動輸入條碼\n▶ 按「開始掃描」\n開始掃描\n手動輸入條碼\n使用相機掃描課本\n只在掃描時使用，影像不會上傳。\n稍後再說　繼續\n▶ 按「繼續」\n相機權限已關閉\n前往設定\n手動輸入條碼\n▶ 按「前往設定」\n（畫面不變）\n▶ App 進入背景\n（畫面不變）\n▶ App 進入前景\n相機已就緒',
    walk: ['執行結果以模擬裝置產生：第一次拒絕，第二次永久拒絕，之後在設定中開啟。真正的系統視窗需在裝置上確認。', '永久拒絕後不再顯示無效的按鈕，而是提供前往設定。', '返回 App 時重新檢查，立即更新畫面。', 'iOS 需要在 Info.plist 加入 NSCameraUsageDescription，並依 permission_handler 說明啟用相機；Android 加入 android.permission.CAMERA。'],
    traps: [['只處理 granted 與 denied，永久拒絕後按鈕沒有反應', '檢查 permanentlyDenied，提供前往設定。'], ['在 Info.plist 寫「需要相機」這類含糊說明，審查被退回', '寫出具體用途，例如「掃描課本條碼以加入書單」。']],
    task: ['寫 String permissionMessage(PermissionStatus status)：以 switch，granted 為「可以使用」，permanentlyDenied 為「請前往設定開啟」，其餘為「需要你的同意」。', c`String permissionMessage(PermissionStatus status) => switch (status) {
  PermissionStatus.granted => '可以使用',
  PermissionStatus.permanentlyDenied => '請前往設定開啟',
  _ => '需要你的同意',
};`, ["PermissionStatus.granted => '可以使用'", "PermissionStatus.permanentlyDenied => '請前往設定開啟'", "_ => '需要你的同意'"], '每種狀態的下一步都不同。'],
    quiz: ['使用者永久拒絕權限後，App 應該怎麼做？', ['說明並引導到系統設定，同時提供其他方式', '不斷再次要求', '關閉 App', '假裝已授權'], 0, '系統不會再顯示授權視窗。']
  },
  'camera-images': {
    why: 'image_picker 使用系統的相機與照片選擇器。選擇單張照片時，新版系統的選擇器只把該照片交給 App，因此不需要整個相簿的權限。\n\n手機照片可能有數千像素與數 MB。設定 maxWidth 與 imageQuality 縮小後再上傳；顯示縮圖時以 cacheWidth 限制解碼大小，因為記憶體占用由像素決定，不是檔案大小。\n\n照片的 EXIF 可能包含拍攝地點，上傳前應移除；伺服器也要重新處理圖片，不能只信任 App。檔案類型應檢查開頭的位元組，不要只看副檔名。\n\nAndroid 在相機開啟期間可能關閉 App 以釋放記憶體，因此啟動時要呼叫 retrieveLostData 取回結果。選擇器回傳的檔案在暫存區，要保存時須複製到 App 的文件資料夾。使用者取消是正常情況，回傳 null。',
    code: c`import 'dart:typed_data';

import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: PhotoPage()));

const maxBytes = 5 * 1024 * 1024;

// 檢查內容開頭，不相信副檔名
String? imageType(Uint8List bytes) => switch (bytes) {
  [0xFF, 0xD8, 0xFF, ...] => 'image/jpeg',
  [0x89, 0x50, 0x4E, 0x47, ...] => 'image/png',
  _ => null,
};

String? validateImage(Uint8List bytes) {
  if (bytes.length > maxBytes) return '圖片不可超過 5 MB';
  if (imageType(bytes) == null) return '只支援 JPEG 與 PNG';
  return null;
}

class PhotoPage extends StatefulWidget {
  const PhotoPage({super.key});
  @override
  State<PhotoPage> createState() => _PhotoPageState();
}

class _PhotoPageState extends State<PhotoPage> {
  final _picker = ImagePicker();
  Uint8List? _bytes;
  String _message = '尚未選擇';

  @override
  void initState() {
    super.initState();
    _restore();
  }

  // Android 可能在使用相機期間關閉 App
  Future<void> _restore() async {
    final lost = await _picker.retrieveLostData();
    if (lost.files case [final file, ...]) await _use(file);
  }

  Future<void> _pick(ImageSource source) async {
    final file = await _picker.pickImage(source: source, maxWidth: 1600, imageQuality: 85, requestFullMetadata: false);
    if (file != null) await _use(file); // null 表示取消
  }

  Future<void> _use(XFile file) async {
    final bytes = await file.readAsBytes();
    final error = validateImage(bytes);
    if (!mounted) return;
    setState(() {
      _message = error ?? '§{file.name}，§{imageType(bytes)}，§{bytes.length} 位元組';
      if (error == null) _bytes = bytes; // 失敗時保留原本的圖片
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          if (_bytes case final bytes?)
            Image.memory(bytes, height: 200, cacheHeight: 400, semanticLabel: '已選擇的照片', errorBuilder: (_, _, _) => const Text('無法顯示圖片')),
          Text(_message),
          TextButton(onPressed: () => _pick(.gallery), child: const Text('選擇照片')),
          TextButton(onPressed: () => _pick(.camera), child: const Text('拍照')),
        ],
      ),
    ),
  );
}`,
    out: '尚未選擇\n選擇照片\n拍照\n▶ 按「選擇照片」\nphoto.png，image/png，70 位元組\n選擇照片\n拍照\n▶ 按「選擇照片」\n（畫面不變）\n▶ 按「選擇照片」\n只支援 JPEG 與 PNG\n選擇照片\n拍照',
    walk: ['模擬裝置依序回傳：正常圖片、取消、以 .png 命名的文字檔。', '取消時畫面不變，不顯示錯誤。', '偽裝的檔案在開頭位元組檢查時被拒絕，原本的圖片仍然保留。', 'iOS 需要 NSPhotoLibraryUsageDescription 與 NSCameraUsageDescription；模擬器沒有相機，拍照要用真正的裝置測試。'],
    traps: [['直接保存 XFile.path，幾天後圖片不見', '暫存檔會被系統清除，先複製到 getApplicationDocumentsDirectory()。'], ['上傳原始照片，公開後洩漏拍攝地點', '移除 EXIF，伺服器也要重新產生圖片。']],
    task: ['寫 Future<XFile?> pickAvatar(ImagePicker picker)：呼叫 picker.pickImage，source 為 ImageSource.gallery，maxWidth 為 512，imageQuality 為 80。', c`Future<XFile?> pickAvatar(ImagePicker picker) {
  return picker.pickImage(
    source: ImageSource.gallery,
    maxWidth: 512,
    imageQuality: 80,
  );
}`, ['picker.pickImage(', 'source: ImageSource.gallery', 'maxWidth: 512', 'imageQuality: 80'], '頭像不需要原始大小。'],
    quiz: ['使用系統選擇器挑選照片時，回傳 null 代表什麼？', ['使用者取消選擇', '權限一定被拒絕', '圖片損壞', 'App 需要更新'], 0, '取消是正常操作，不應顯示錯誤。']
  },
  'location-maps': {
    why: '定位有兩道關卡：裝置的定位服務是否開啟，以及 App 是否獲得授權。先檢查服務，再檢查權限，並分別說明如何處理。\n\n只要求需要的程度。查詢附近教室使用「使用期間」與大約位置即可；背景定位的審查嚴格，而且耗電，確有必要才使用。\n\n高精確度需要更多時間與電力。設定 accuracy 與 timeLimit，逾時後可改用 getLastKnownPosition，但要顯示取得時間。持續追蹤使用 getPositionStream，設定 distanceFilter 減少更新，離開頁面立即取消訂閱。\n\n顯示地圖可使用 google_maps_flutter 等套件。地圖金鑰放在 App 中一定能被取出，因此要在後台限制套件名稱、簽章與可用 API，並設定用量上限。位置屬於敏感資料：只保存必要的精確度與時間，並提供刪除方式。也應提供手動輸入地點，作為替代。',
    code: c`import 'dart:async';

import 'package:geolocator/geolocator.dart';
import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: NearbyPage()));

typedef Place = ({String name, double latitude, double longitude});

const places = <Place>[
  (name: '臺北教室', latitude: 25.0478, longitude: 121.5170),
  (name: '信義教室', latitude: 25.0330, longitude: 121.5654),
  (name: '高雄教室', latitude: 22.6394, longitude: 120.3022),
];

sealed class LocationResult {}

class Located extends LocationResult {
  Located(this.position);
  final Position position;
}

class LocationFailed extends LocationResult {
  LocationFailed(this.message, {this.fix});
  final String message;
  final Future<bool> Function()? fix; // 可以前往處理的設定頁
}

Future<LocationResult> locate() async {
  if (!await Geolocator.isLocationServiceEnabled()) {
    return LocationFailed('裝置的定位服務已關閉', fix: Geolocator.openLocationSettings);
  }
  var permission = await Geolocator.checkPermission();
  if (permission == .denied) permission = await Geolocator.requestPermission();
  switch (permission) {
    case .deniedForever:
      return LocationFailed('定位權限已關閉', fix: Geolocator.openAppSettings);
    case .denied || .unableToDetermine:
      return LocationFailed('未授權定位');
    case .whileInUse || .always:
  }
  try {
    return Located(
      await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: .low, timeLimit: Duration(seconds: 10)), // 大約位置就足夠
      ),
    );
  } on TimeoutException {
    final last = await Geolocator.getLastKnownPosition();
    return last == null ? LocationFailed('無法取得位置') : Located(last);
  }
}

class NearbyPage extends StatefulWidget {
  const NearbyPage({super.key});
  @override
  State<NearbyPage> createState() => _NearbyPageState();
}

class _NearbyPageState extends State<NearbyPage> {
  LocationResult? _result;

  Future<void> _find() async {
    final result = await locate();
    if (mounted) setState(() => _result = result);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          TextButton(onPressed: _find, child: const Text('尋找附近教室')),
          ...switch (_result) {
            null => const [Text('也可以直接輸入地址')],
            LocationFailed(:final message, :final fix) => [Text(message), if (fix != null) TextButton(onPressed: fix, child: const Text('開啟設定'))],
            Located(:final position) => [
              for (final (place, meters) in nearest(position)) Text('§{place.name}　§{(meters / 1000).toStringAsFixed(1)} 公里'),
            ],
          },
        ],
      ),
    ),
  );
}

List<(Place, double)> nearest(Position from) => [
  for (final place in places) (place, Geolocator.distanceBetween(from.latitude, from.longitude, place.latitude, place.longitude)),
]..sort((a, b) => a.$2.compareTo(b.$2));`,
    out: '尋找附近教室\n也可以直接輸入地址\n▶ 按「尋找附近教室」\n尋找附近教室\n裝置的定位服務已關閉\n開啟設定\n▶ 按「開啟設定」\n（畫面不變）\n▶ 按「尋找附近教室」\n尋找附近教室\n信義教室　0.1 公里\n臺北教室　5.0 公里\n高雄教室　295.9 公里',
    walk: ['模擬裝置一開始關閉定位服務，在設定開啟後，位置固定為臺北 101。', 'distanceBetween 計算直線距離，單位是公尺，不是行車距離。', '每種失敗都有說明，並在可以處理時提供按鈕。', 'iOS 需要 NSLocationWhenInUseUsageDescription，Android 需要 ACCESS_COARSE_LOCATION。'],
    traps: [['一開啟 App 就要求「一律允許」定位', '先要求使用期間，並在需要時才詢問。'], ['離開頁面後 getPositionStream 仍持續執行，快速耗電', '在 dispose 取消訂閱。']],
    task: ['寫 Stream<Position> trackRun()：回傳 Geolocator.getPositionStream，locationSettings 為 const LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: 10)。', c`Stream<Position> trackRun() {
  return Geolocator.getPositionStream(
    locationSettings: const LocationSettings(
      accuracy: LocationAccuracy.high,
      distanceFilter: 10,
    ),
  );
}`, ['Geolocator.getPositionStream(', 'accuracy: LocationAccuracy.high', 'distanceFilter: 10'], 'distanceFilter 為 10 表示移動至少 10 公尺才更新。'],
    quiz: ['尋找附近教室時，應使用哪種定位設定？', ['大約位置，並設定時間上限', '最高精確度並持續追蹤', '背景定位', '每秒更新一次'], 0, '精確度越高越耗電，符合需求即可。']
  },
  notifications: {
    why: '通知分為兩種：本機通知由 App 排程，例如學習提醒，離線也能使用；推播由伺服器透過 FCM 或 APNs 傳送，適合新訊息。推播不保證立即或一定送達，因此內容仍要能在 App 內查看。\n\n要求權限的時機應在使用者開啟提醒時，而非第一次啟動。Android 13 以上與 iOS 都需要授權。Android 另以 channel 分類，使用者可分別關閉；channel 建立後重要性就由使用者決定。\n\n排程使用時區時間，避免旅行與日光節約造成錯誤。Android 的精準鬧鐘需要額外權限，一般提醒使用 inexact 即可。每個通知使用固定編號，重新排程會取代舊的，不會累積。\n\n點擊通知時帶有 payload，只放編號或路徑，並驗證後再導向，內容從資料庫取得。鎖定畫面人人可見，不要顯示成績或私人訊息。推播 token 會改變，要監聽更新並在登出時移除。',
    code: c`import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:material_ui/material_ui.dart';
import 'package:timezone/data/latest.dart' as tz;
import 'package:timezone/timezone.dart' as tz;

class ReminderService {
  ReminderService(this._plugin);
  final FlutterLocalNotificationsPlugin _plugin;
  static const _dailyId = 1; // 固定編號，重新排程時取代

  Future<void> initialize(void Function(int lessonId) onOpen) async {
    tz.initializeTimeZones();
    tz.setLocalLocation(tz.getLocation('Asia/Taipei')); // 正式專案取得裝置時區
    await _plugin.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('@mipmap/ic_launcher'),
        iOS: DarwinInitializationSettings(requestAlertPermission: false, requestBadgePermission: false, requestSoundPermission: false), // 稍後再要求
      ),
      onDidReceiveNotificationResponse: (response) {
        final id = parseLessonPayload(response.payload);
        if (id != null) onOpen(id);
      },
    );
  }

  Future<bool> requestPermission() async =>
      await _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()?.requestNotificationsPermission() ??
      await _plugin.resolvePlatformSpecificImplementation<IOSFlutterLocalNotificationsPlugin>()?.requestPermissions(alert: true, sound: true) ??
      false;

  Future<void> scheduleDaily(TimeOfDay time, {required int lessonId}) => _plugin.zonedSchedule(
    id: _dailyId,
    title: '學習時間到了',
    body: '今天還有一課等著你',
    scheduledDate: nextTime(tz.TZDateTime.now(tz.local), time),
    notificationDetails: const NotificationDetails(
      android: AndroidNotificationDetails('study', '學習提醒', channelDescription: '每天提醒學習'),
      iOS: DarwinNotificationDetails(),
    ),
    androidScheduleMode: .inexactAllowWhileIdle, // 不需要精準鬧鐘權限
    matchDateTimeComponents: .time, // 每天重複
    payload: '/lessons/$lessonId',
  );

  Future<void> cancel() => _plugin.cancel(id: _dailyId);
  Future<int> pendingCount() async => (await _plugin.pendingNotificationRequests()).length;
}

// 今天的時間已過就排到明天
tz.TZDateTime nextTime(tz.TZDateTime now, TimeOfDay time) {
  final today = tz.TZDateTime(now.location, now.year, now.month, now.day, time.hour, time.minute);
  return today.isAfter(now) ? today : tz.TZDateTime(now.location, now.year, now.month, now.day + 1, time.hour, time.minute);
}

int? parseLessonPayload(String? payload) => switch (Uri.tryParse(payload ?? '')?.pathSegments) {
  ['lessons', final id] => int.tryParse(id),
  _ => null,
};

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final reminders = ReminderService(FlutterLocalNotificationsPlugin());
  await reminders.initialize((id) => debugPrint('開啟第 $id 課'));
  final evening = tz.TZDateTime(tz.local, 2026, 12, 31, 21);
  debugPrint('下次提醒 §{nextTime(evening, const TimeOfDay(hour: 20, minute: 0))}');
  debugPrint('§{parseLessonPayload('/lessons/7')} §{parseLessonPayload('https://evil.test/x')}');
  runApp(MaterialApp(home: ReminderPage(reminders: reminders)));
}

class ReminderPage extends StatefulWidget {
  const ReminderPage({super.key, required this.reminders});
  final ReminderService reminders;
  @override
  State<ReminderPage> createState() => _ReminderPageState();
}

class _ReminderPageState extends State<ReminderPage> {
  String _message = '提醒已關閉';

  Future<void> _change(int? hour) async {
    if (hour == null) {
      await widget.reminders.cancel();
    } else {
      if (!await widget.reminders.requestPermission()) {
        if (mounted) setState(() => _message = '通知未授權，可到系統設定開啟');
        return;
      }
      await widget.reminders.scheduleDaily(TimeOfDay(hour: hour, minute: 0), lessonId: 7);
    }
    final count = await widget.reminders.pendingCount();
    if (mounted) setState(() => _message = hour == null ? '提醒已關閉（$count 則）' : '每天 $hour:00 提醒（$count 則）');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          Text(_message),
          TextButton(onPressed: () => _change(20), child: const Text('晚上 8 點提醒')),
          TextButton(onPressed: () => _change(7), child: const Text('早上 7 點提醒')),
          TextButton(onPressed: () => _change(null), child: const Text('關閉提醒')),
        ],
      ),
    ),
  );
}`,
    out: '› 下次提醒 2027-01-01 20:00:00.000+0800\n› 7 null\n提醒已關閉\n晚上 8 點提醒\n早上 7 點提醒\n關閉提醒\n▶ 按「晚上 8 點提醒」\n每天 20:00 提醒（1 則）\n晚上 8 點提醒\n早上 7 點提醒\n關閉提醒\n▶ 按「早上 7 點提醒」\n每天 7:00 提醒（1 則）\n晚上 8 點提醒\n早上 7 點提醒\n關閉提醒\n▶ 按「關閉提醒」\n提醒已關閉（0 則）\n晚上 8 點提醒\n早上 7 點提醒\n關閉提醒',
    walk: ['12 月 31 日晚上 9 點排程 8 點的提醒，自動排到隔年 1 月 1 日。', '改成早上 7 點時，相同編號取代原本的排程，仍然只有一則。', '外部網址不符合格式，因此不會開啟。', '執行結果以模擬裝置產生；實際顯示與點擊需在裝置上確認。Android 的排程通知還需依套件說明加入 receiver。'],
    traps: [['每次排程都使用新的編號，提醒越來越多', '使用固定編號，或先取消舊的。'], ['在推播內容放入完整的私人訊息', '只放編號，開啟 App 後再載入。']],
    task: ['寫 String? lessonPath(String? payload)：以 RegExp(r\'^/lessons/\\d+$\') 檢查 payload，符合時回傳 payload，否則回傳 null。', c`String? lessonPath(String? payload) {
  if (payload == null) return null;
  return RegExp(r'^/lessons/\d+$').hasMatch(payload) ? payload : null;
}`, ['if (payload == null) return null', "RegExp(r'^/lessons/\\d+$')", '.hasMatch(payload) ? payload : null'], '只接受預期的站內路徑。'],
    quiz: ['每日提醒更改時間時，如何避免留下舊的通知？', ['使用相同的通知編號重新排程', '等待舊通知過期', '重新安裝 App', '改變標題'], 0, '相同編號會取代原本的排程。']
  },
  'deep-links': {
    why: '深層連結讓網址直接開啟 App 的指定內容。自訂 scheme（academy://）容易設定，但任何 App 都能註冊相同名稱；正式環境應使用 https 連結：Android App Links 與 iOS Universal Links 會驗證網域，沒有安裝 App 時則開啟網站。\n\n驗證方式是在網站放置檔案：Android 為 /.well-known/assetlinks.json，內含套件名稱與簽章的 SHA-256；iOS 為 apple-app-site-association，內含 Team ID 與 Bundle ID。使用 Play App Signing 時，要填入 Google Play 顯示的簽章指紋。\n\nFlutter 會把連結交給路由器，go_router 依路徑開啟頁面，因此 App 尚未啟動與執行中都能處理。連結來自外部，參數必須驗證；刪除、付款等操作不可只靠開啟連結就執行。\n\n開啟外部網站使用 url_launcher，只允許 https，並處理開啟失敗。',
    code: c`// 檔案：android/app/src/main/AndroidManifest.xml
<!-- 放在 MainActivity 的 <activity> 內 -->
<intent-filter android:autoVerify="true">
  <action android:name="android.intent.action.VIEW" />
  <category android:name="android.intent.category.DEFAULT" />
  <category android:name="android.intent.category.BROWSABLE" />
  <data android:scheme="https" android:host="academy.example.com" android:pathPrefix="/lessons" />
</intent-filter>
// 檔案：website/.well-known/assetlinks.json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "com.example.academy",
    "sha256_cert_fingerprints": ["Play 管理中心顯示的 SHA-256 指紋"]
  }
}]
// 檔案：website/.well-known/apple-app-site-association
{
  "applinks": {
    "details": [{ "appIDs": ["TEAMID.com.example.academy"], "components": [{ "/": "/lessons/*" }] }]
  }
}
// 檔案：lib/main.dart
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

sealed class LinkTarget {
  const LinkTarget();

  // 集中解析與驗證外部連結
  static LinkTarget parse(String source) {
    final uri = Uri.tryParse(source);
    if (uri == null || uri.scheme != 'https' || uri.host != 'academy.example.com') return const InvalidLink();
    return switch (uri.pathSegments) {
      ['lessons', final id] when int.tryParse(id) != null => LessonLink(
        int.parse(id),
        seconds: (int.tryParse(uri.queryParameters['t'] ?? '') ?? 0).clamp(0, 86400),
      ),
      _ => const InvalidLink(),
    };
  }
}

class LessonLink extends LinkTarget {
  const LessonLink(this.id, {this.seconds = 0});
  final int id;
  final int seconds;

  Uri toUri() => Uri.https('academy.example.com', '/lessons/$id', seconds > 0 ? {'t': '$seconds'} : null);
}

class InvalidLink extends LinkTarget {
  const InvalidLink();
}

Future<bool> openWebsite(String source) async {
  final uri = Uri.tryParse(source);
  if (uri == null || uri.scheme != 'https') return false; // 拒絕 javascript:、file: 等
  return launchUrl(uri, mode: .externalApplication);
}

void main() => runApp(const MaterialApp(home: LinkPage()));

class LinkPage extends StatefulWidget {
  const LinkPage({super.key});
  @override
  State<LinkPage> createState() => _LinkPageState();
}

class _LinkPageState extends State<LinkPage> {
  String _message = '輸入連結';

  void _open(String source) => setState(() {
    _message = switch (LinkTarget.parse(source)) {
      final LessonLink link => '第 §{link.id} 課，從 §{link.seconds} 秒開始；分享 §{link.toUri()}',
      InvalidLink() => '無法辨識的連結',
    };
  });

  Future<void> _website(String source) async {
    final opened = await openWebsite(source);
    if (mounted) setState(() => _message = opened ? '已開啟網站' : '無法開啟');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          TextField(decoration: const InputDecoration(labelText: '連結'), onSubmitted: _open),
          Text(_message),
          TextButton(onPressed: () => _website('https://flutter.dev'), child: const Text('官方網站')),
          TextButton(onPressed: () => _website('file:///etc/hosts'), child: const Text('本機檔案')),
        ],
      ),
    ),
  );
}`,
    out: '連結\n輸入連結\n官方網站\n本機檔案\n▶ 在「連結」輸入「https://academy.example.com/lessons/7?t=90」並送出\n連結\nhttps://academy.example.com/lessons/7?t=90\n第 7 課，從 90 秒開始；分享 https://academy.example.com/lessons/7?t=90\n官方網站\n本機檔案\n▶ 在「連結」輸入「https://academy.example.com.evil.test/lessons/7」並送出\n連結\nhttps://academy.example.com.evil.test/lessons/7\n無法辨識的連結\n官方網站\n本機檔案\n▶ 按「官方網站」\n連結\nhttps://academy.example.com.evil.test/lessons/7\n已開啟網站\n官方網站\n本機檔案\n▶ 按「本機檔案」\n連結\nhttps://academy.example.com.evil.test/lessons/7\n無法開啟\n官方網站\n本機檔案',
    walk: ['相似網域無法通過，因為比較的是完整 host。', '過大的時間會被限制在一天以內。', '使用 go_router 時，把相同驗證放在路由的 builder。', '範例網域需換成自己的網站；可用 adb shell am start -a android.intent.action.VIEW -d 網址 測試。'],
    traps: [['以 source.contains(\'academy.example.com\') 判斷網域', '解析成 Uri 後比較 scheme 與 host。'], ['開發版可以開啟，商店版卻開啟網站', 'assetlinks.json 缺少 Play 簽章的指紋。']],
    task: ['寫 bool isTrusted(Uri uri)：回傳 uri.scheme == \'https\' 且 uri.host == \'academy.example.com\'。', c`bool isTrusted(Uri uri) {
  return uri.scheme == 'https' && uri.host == 'academy.example.com';
}`, ["uri.scheme == 'https'", "uri.host == 'academy.example.com'"], 'host 必須完全相同。'],
    quiz: ['為什麼 https 連結比 academy:// 安全？', ['系統會驗證網域與 App 的關係', '字數較少', '不需要設定', '只能在 Wi-Fi 使用'], 0, '其他 App 無法宣稱擁有你的網域。']
  },
  background: {
    why: '手機系統會限制背景執行以節省電力。App 離開畫面後通常只有短暫時間，之後會暫停或被關閉，因此不能假設計時器或上傳會持續進行。\n\n依需求選擇方式：短暫收尾（儲存草稿）在 onHide 完成；可延後的同步交給系統排程，Android 為 WorkManager，iOS 為 BGTaskScheduler，可使用 workmanager 套件；使用者正在感知的工作，例如導航與播放音樂，才使用前景服務與對應的背景模式；大型檔案使用系統的背景傳輸。\n\n執行時間由系統決定，可能延後數小時，iOS 上使用者強制關閉 App 後也不會執行。因此背景同步只是加分，下次開啟時仍要補做。\n\n背景工作在另一個 isolate 執行，沒有畫面與既有的狀態，必須重新開啟資料庫。工作要能重複執行、記錄進度，並在時間用完前停止，下次從中斷處繼續。',
    code: c`import 'dart:async';
import 'dart:math';

// 每完成一段就保存進度；正式專案存入資料庫
class UploadJob {
  UploadJob({required this.id, required this.totalBytes});
  final String id;
  final int totalBytes;
  int sentBytes = 0;
  int attempts = 0;
  bool get finished => sentBytes >= totalBytes;
}

enum RunResult { success, retry, giveUp }

class BackgroundUploader {
  BackgroundUploader({required this.jobs, required this.sendChunk, required this.elapsed});
  final List<UploadJob> jobs;
  final Future<void> Function(UploadJob job, int from, int to) sendChunk;
  final Duration Function() elapsed;
  static const _chunk = 100;
  static const _maxAttempts = 3;

  // 系統給予的時間有限，提早停止並保留進度
  Future<RunResult> run({required Duration budget}) async {
    const safety = Duration(seconds: 3);
    for (final job in jobs.where((job) => !job.finished && job.attempts < _maxAttempts)) {
      try {
        while (!job.finished) {
          if (elapsed() + safety >= budget) {
            print('  時間將用完，§{job.id} 停在 §{job.sentBytes}');
            return RunResult.retry;
          }
          final to = min(job.sentBytes + _chunk, job.totalBytes);
          await sendChunk(job, job.sentBytes, to);
          job.sentBytes = to;
          job.attempts = 0; // 有進展就重新計算
        }
        print('  §{job.id} 完成');
      } on Exception catch (error) {
        job.attempts++;
        print('  §{job.id} 第 §{job.attempts} 次失敗：$error');
      }
    }
    if (jobs.every((job) => job.finished)) return RunResult.success;
    return jobs.any((job) => !job.finished && job.attempts < _maxAttempts) ? RunResult.retry : RunResult.giveUp;
  }
}

/* 以 workmanager 套件安排（Android 與 iOS）：
@pragma('vm:entry-point') // 避免發布時被移除
void callbackDispatcher() {
  Workmanager().executeTask((task, input) async {
    final result = await createUploader().run(budget: const Duration(seconds: 25));
    return result != RunResult.retry; // false 表示稍後重試
  });
}
*/

Future<void> main() async {
  var clock = Duration.zero;
  final jobs = [UploadJob(id: '照片', totalBytes: 900), UploadJob(id: '錄音', totalBytes: 150), UploadJob(id: '損壞檔', totalBytes: 50)];
  final uploader = BackgroundUploader(
    jobs: jobs,
    elapsed: () => clock,
    sendChunk: (job, from, to) async {
      clock += const Duration(seconds: 5); // 每段需要 5 秒
      if (job.id == '損壞檔') throw const FormatException('無法讀取');
    },
  );

  for (var round = 1; ; round++) {
    clock = Duration.zero; // 系統再次喚醒 App
    print('第 $round 次執行');
    final result = await uploader.run(budget: const Duration(seconds: 25));
    print('  結果 §{result.name}');
    if (result != RunResult.retry) break;
  }
}`,
    out: '第 1 次執行\n  時間將用完，照片 停在 500\n  結果 retry\n第 2 次執行\n  照片 完成\n  時間將用完，錄音 停在 100\n  結果 retry\n第 3 次執行\n  錄音 完成\n  損壞檔 第 1 次失敗：FormatException: 無法讀取\n  結果 retry\n第 4 次執行\n  損壞檔 第 2 次失敗：FormatException: 無法讀取\n  結果 retry\n第 5 次執行\n  損壞檔 第 3 次失敗：FormatException: 無法讀取\n  結果 giveUp',
    walk: ['照片在時間用完前停止，下一次從已保存的位置繼續，不必重傳。', '損壞檔失敗三次後放棄，並應在畫面告訴使用者。', '註解中的程式需要安裝 workmanager 並完成平台設定，才能由系統執行。', 'Android 的定期工作間隔至少 15 分鐘，實際時間由系統調整。'],
    traps: [['以 Timer 在背景每分鐘同步，實際上沒有執行', '使用系統排程，並在開啟 App 時補做。'], ['背景函式使用畫面中的全域狀態，取得 null', '它在不同 isolate，必須重新建立需要的服務。']],
    task: ['寫 bool canContinue(Duration elapsed, Duration budget)：回傳 elapsed 加上 const Duration(seconds: 3) 是否小於 budget。', c`bool canContinue(Duration elapsed, Duration budget) {
  return elapsed + const Duration(seconds: 3) < budget;
}`, ['elapsed + const Duration(seconds: 3) < budget'], '保留三秒儲存進度。'],
    quiz: ['背景同步沒有在預期時間執行，App 應如何設計？', ['下次開啟時補做，並保存進度', '要求使用者不要關閉 App', '改用無限迴圈', '假設已完成'], 0, '背景執行時間由系統決定，不能保證。']
  },
  'platform-channels': {
    why: '需要系統功能而沒有合適套件時，可以自行與原生程式溝通。MethodChannel 用於一問一答，例如讀取電量；EventChannel 用於持續送出事件，例如充電狀態；FFI 則直接呼叫 C 函式，適合運算與現有的 C 函式庫。\n\nChannel 名稱與方法以文字對應，兩邊拼錯時只在執行時才發現，因此正式專案建議以 Pigeon 從一份定義產生 Dart、Kotlin 與 Swift 程式，由編譯器檢查。\n\n原生端發生錯誤時回傳 PlatformException，沒有實作則為 MissingPluginException，兩者都要處理。把 channel 包在 Dart 類別中，其他程式只使用介面，測試也能替換。\n\n注意執行緒：回覆必須在主執行緒，耗時工作要移到背景。EventChannel 在取消訂閱時，原生端要移除監聽，避免洩漏。修改原生程式後需要重新建置，hot reload 不會更新。',
    code: c`// 檔案：android/app/src/main/kotlin/com/example/academy/MainActivity.kt
package com.example.academy

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    override fun configureFlutterEngine(engine: FlutterEngine) {
        super.configureFlutterEngine(engine)
        MethodChannel(engine.dartExecutor.binaryMessenger, "academy/battery").setMethodCallHandler { call, result ->
            if (call.method != "level") return@setMethodCallHandler result.notImplemented()
            val manager = getSystemService(Context.BATTERY_SERVICE) as BatteryManager
            val level = manager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
            if (level in 0..100) result.success(level) else result.error("UNAVAILABLE", "無法取得電量", null)
        }
        EventChannel(engine.dartExecutor.binaryMessenger, "academy/charging").setStreamHandler(object : EventChannel.StreamHandler {
            private var receiver: BroadcastReceiver? = null

            override fun onListen(arguments: Any?, events: EventChannel.EventSink) {
                receiver = object : BroadcastReceiver() {
                    override fun onReceive(context: Context, intent: Intent) = events.success(intent.action == Intent.ACTION_POWER_CONNECTED)
                }
                registerReceiver(receiver, IntentFilter(Intent.ACTION_POWER_CONNECTED).apply { addAction(Intent.ACTION_POWER_DISCONNECTED) })
            }

            override fun onCancel(arguments: Any?) { // 取消訂閱時移除監聽
                receiver?.let(::unregisterReceiver)
                receiver = null
            }
        })
    }
}
// 檔案：lib/main.dart
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

abstract interface class BatteryService {
  Future<int?> level();
  Stream<bool> get charging;
}

class ChannelBatteryService implements BatteryService {
  static const _method = MethodChannel('academy/battery');
  static const _event = EventChannel('academy/charging');

  @override
  Future<int?> level() async {
    try {
      return await _method.invokeMethod<int>('level');
    } on PlatformException catch (error) {
      debugPrint('原生錯誤 §{error.code}：§{error.message}');
      return null;
    } on MissingPluginException {
      debugPrint('此平台尚未實作');
      return null;
    }
  }

  @override
  late final Stream<bool> charging = _event.receiveBroadcastStream().map((event) => event as bool);
}

void main() => runApp(MaterialApp(home: BatteryPage(battery: ChannelBatteryService())));

class BatteryPage extends StatefulWidget {
  const BatteryPage({super.key, required this.battery});
  final BatteryService battery;
  @override
  State<BatteryPage> createState() => _BatteryPageState();
}

class _BatteryPageState extends State<BatteryPage> {
  String _level = '尚未讀取';

  Future<void> _read() async {
    final level = await widget.battery.level();
    if (mounted) setState(() => _level = level == null ? '無法取得電量' : '電量 $level%');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          Text(_level),
          StreamBuilder(
            stream: widget.battery.charging,
            builder: (context, snapshot) => Text(switch (snapshot.data) { true => '充電中', false => '使用電池', null => '等待狀態' }),
          ),
          TextButton(onPressed: _read, child: const Text('讀取電量')),
        ],
      ),
    ),
  );
}`,
    out: '尚未讀取\n充電中\n讀取電量\n▶ 按「讀取電量」\n電量 82%\n充電中\n讀取電量\n▶ 按「讀取電量」\n› 原生錯誤 UNAVAILABLE：無法取得電量\n無法取得電量\n充電中\n讀取電量',
    walk: ['模擬的原生端第一次回傳 82，第二次回傳錯誤；Kotlin 程式需在 Android 裝置建置後確認。', 'iOS 在 AppDelegate 以 FlutterMethodChannel 建立相同名稱。', '錯誤轉成 null 或領域錯誤，畫面不需要認識 PlatformException。', '呼叫 C 函式時使用 dart:ffi，並以 ffigen 從標頭檔產生程式。'],
    traps: [['Channel 名稱兩邊不同，出現 MissingPluginException', '集中定義名稱，或使用 Pigeon。'], ['修改 Kotlin 後按 r，仍執行舊程式', '停止後重新執行 flutter run。']],
    task: ["寫 Future<String> readDeviceName()：const channel = MethodChannel('academy/device')；以 invokeMethod<String>('name') 取得，null 時回傳「未知裝置」；on PlatformException 也回傳「未知裝置」。", c`Future<String> readDeviceName() async {
  const channel = MethodChannel('academy/device');
  try {
    return await channel.invokeMethod<String>('name') ?? '未知裝置';
  } on PlatformException {
    return '未知裝置';
  }
}`, ["const channel = MethodChannel('academy/device')", "await channel.invokeMethod<String>('name')", 'on PlatformException'], 'try 中必須使用 await，才能捕捉錯誤。'],
    starter: "Future<String> readDeviceName() async {\n  // TODO：呼叫原生的 name 方法並處理錯誤\n  return '未知裝置';\n}\n",
    quiz: ['需要持續接收充電狀態的變化，應使用什麼？', ['EventChannel', 'MethodChannel 每秒呼叫', 'FFI', 'assets'], 0, 'EventChannel 以 Stream 傳送多個事件。']
  },
  web: {
    why: 'Flutter Web 在瀏覽器中繪製畫面，適合需要登入的工具與管理後台。首次下載較大，搜尋引擎也不易讀取內容，因此以文章與行銷為主的網站，使用一般 HTML 較合適。\n\nflutter build web 建立正式版，加上 --wasm 可產生 WebAssembly 版本，在支援的瀏覽器執行較快。一般網址需要呼叫 usePathUrlStrategy，並設定伺服器把未知路徑導向 index.html，否則重新整理會出現 404。\n\n瀏覽器沒有 dart:io，也不能直接讀寫檔案。使用瀏覽器 API 時以 package:web 與 dart:js_interop；為了讓其他平台仍可編譯，以條件匯入選擇實作。舊的 dart:html 不支援 Wasm。\n\n跨網域請求受 CORS 限制，由伺服器設定允許來源，App 無法略過。所有程式都能被使用者查看，不可放入機密。更新版本時，也要注意瀏覽器快取舊檔案。',
    code: c`// 檔案：lib/downloader.dart
// 依平台選擇實作，畫面只使用 saveText
export 'downloader_stub.dart' if (dart.library.js_interop) 'downloader_web.dart';
// 檔案：lib/downloader_stub.dart
String get platformName => '其他平台';

Future<bool> saveText(String fileName, String content) async => false; // 改用 file_selector 等套件
// 檔案：lib/downloader_web.dart
import 'dart:js_interop';

import 'package:web/web.dart' as web;

String get platformName => '瀏覽器';

Future<bool> saveText(String fileName, String content) async {
  final blob = web.Blob([content.toJS].toJS, web.BlobPropertyBag(type: 'text/csv;charset=utf-8'));
  final url = web.URL.createObjectURL(blob);
  (web.document.createElement('a') as web.HTMLAnchorElement)
    ..href = url
    ..download = fileName
    ..click();
  web.URL.revokeObjectURL(url); // 釋放記憶體
  return true;
}
// 檔案：lib/main.dart
import 'package:flutter_web_plugins/url_strategy.dart';
import 'package:material_ui/material_ui.dart';

import 'downloader.dart';

void main() {
  usePathUrlStrategy(); // 使用 /reports，而不是 /#/reports；其他平台不受影響
  runApp(const MaterialApp(home: ReportPage()));
}

String toCsv(List<List<Object?>> rows) => rows
    .map(
      (row) => row.map((value) {
        var text = '§{value ?? ''}';
        if (value is String && RegExp(r'^[=+\-@]').hasMatch(text)) text = "'$text"; // 避免被試算表當成公式
        return RegExp(r'[",\r\n]').hasMatch(text) ? '"§{text.replaceAll('"', '""')}"' : text;
      }).join(','),
    )
    .join('\r\n');

class ReportPage extends StatefulWidget {
  const ReportPage({super.key});
  @override
  State<ReportPage> createState() => _ReportPageState();
}

class _ReportPageState extends State<ReportPage> {
  String _message = '尚未匯出';

  Future<void> _export() async {
    final csv = toCsv([
      ['課程', '人數', '備註'],
      ['Dart, 入門', 30, '=1+1'],
    ]);
    debugPrint(csv);
    final saved = await saveText('report.csv', '\uFEFF$csv'); // BOM 讓試算表正確顯示中文
    if (mounted) setState(() => _message = saved ? '已下載' : '此平台尚未支援下載');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SelectionArea( // 網頁使用者習慣選取文字
      child: Column(
        children: [
          Text('執行環境：$platformName'),
          Text(_message),
          TextButton(onPressed: _export, child: const Text('匯出 CSV')),
        ],
      ),
    ),
  );
}`,
    out: '執行環境：其他平台\n尚未匯出\n匯出 CSV\n▶ 按「匯出 CSV」\n› 課程,人數,備註\n"Dart, 入門",30,\'=1+1\n執行環境：其他平台\n此平台尚未支援下載\n匯出 CSV',
    walk: ['執行結果來自非瀏覽器環境，因此使用 stub；在瀏覽器執行 flutter run -d chrome 會下載檔案。', '逗號使「Dart, 入門」加上引號，=1+1 前面加上單引號避免成為公式。', 'pubspec.yaml 需要加入 web 套件，以及 flutter_web_plugins（sdk: flutter）。', '--wasm 建置前，先確認使用的套件都沒有匯入 dart:html。'],
    traps: [['重新整理 /reports 出現 404', '設定伺服器把未知路徑導向 index.html。'], ['在共用程式直接匯入 dart:io，網頁無法編譯或執行', '以條件匯入分開平台實作。']],
    task: ["寫 String csvCell(String value)：若 RegExp(r'[\",\\r\\n]').hasMatch(value)，回傳前後加上雙引號且內部雙引號重複的文字，否則回傳 value。", c`String csvCell(String value) {
  if (!RegExp(r'[",\r\n]').hasMatch(value)) return value;
  return '"§{value.replaceAll('"', '""')}"';
}`, ["RegExp(r'[\",\\r\\n]')", '.hasMatch(value)', "value.replaceAll('\"', '\"\"')"], '逗號、引號與換行都需要包在雙引號內。'],
    starter: "String csvCell(String value) {\n  // TODO：處理逗號、雙引號與換行\n  return value;\n}\n",
    quiz: ['瀏覽器顯示 CORS 錯誤時，應如何處理？', ['由 API 伺服器設定允許的來源', '在 Flutter 關閉檢查', '改用 HTTP', '要求使用者換瀏覽器'], 0, 'CORS 由瀏覽器依伺服器回應執行，App 不能略過。']
  },
  desktop: {
    why: '桌面使用者期待鍵盤快捷鍵、右鍵選單、滑鼠懸停提示、可調整的視窗與多欄版面。把手機畫面直接放大通常不好用。\n\n快捷鍵以 Shortcuts 與 Actions 建立：快捷鍵對應 Intent，Intent 對應動作，按鈕與選單也使用同一個 Intent，行為就會一致。macOS 使用 Command，其他平台使用 Control。\n\nMenuBar 建立視窗內選單，macOS 另有 PlatformMenuBar。檔案存取以 file_selector 開啟系統對話框；macOS 沙盒需要在 entitlements 開啟使用者選取檔案與網路權限。\n\n關閉視窗前，有未儲存內容時應詢問，可使用 AppLifecycleListener 的 onExitRequested。\n\n每個平台都要在該平台建置：Windows 執行檔在 Windows 建置，macOS 需簽章與公證，Linux 要提供相依套件。不要假設路徑格式，使用 path 與 path_provider。',
    code: c`import 'dart:ui' show AppExitResponse;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

void main() => runApp(const MaterialApp(home: EditorPage()));

class NewNoteIntent extends Intent {
  const NewNoteIntent();
}

class SaveIntent extends Intent {
  const SaveIntent();
}

// macOS 使用 Command，其他平台使用 Ctrl
SingleActivator command(LogicalKeyboardKey key) {
  final mac = defaultTargetPlatform == .macOS;
  return SingleActivator(key, meta: mac, control: !mac);
}

class EditorPage extends StatefulWidget {
  const EditorPage({super.key});
  @override
  State<EditorPage> createState() => _EditorPageState();
}

class _EditorPageState extends State<EditorPage> {
  late final AppLifecycleListener _lifecycle;
  final _notes = ['筆記 1'];
  int _selected = 0;
  bool _dirty = false;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onExitRequested: _confirmExit);
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  Future<AppExitResponse> _confirmExit() async {
    if (!_dirty) return .exit;
    final leave = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('尚未儲存，要離開嗎？'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('繼續編輯')),
          TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('離開')),
        ],
      ),
    );
    return leave == true ? .exit : .cancel;
  }

  void _add() => setState(() {
    _notes.add('筆記 §{_notes.length + 1}');
    _selected = _notes.length - 1;
    _dirty = true;
  });

  void _save() => setState(() => _dirty = false);

  @override
  Widget build(BuildContext context) {
    return Shortcuts(
      shortcuts: {command(.keyN): const NewNoteIntent(), command(.keyS): const SaveIntent()},
      child: Actions(
        actions: {
          NewNoteIntent: CallbackAction<NewNoteIntent>(onInvoke: (_) => _add()),
          SaveIntent: CallbackAction<SaveIntent>(onInvoke: (_) => _save()),
        },
        child: Focus(
          autofocus: true, // 有焦點才能接收快捷鍵
          child: Scaffold(
            body: Column(
              children: [
                MenuBar(
                  children: [
                    SubmenuButton(
                      menuChildren: [
                        MenuItemButton(onPressed: _add, shortcut: command(.keyN), child: const Text('新增')),
                        MenuItemButton(onPressed: _dirty ? _save : null, shortcut: command(.keyS), child: const Text('儲存')),
                      ],
                      child: const Text('檔案'),
                    ),
                  ],
                ),
                Expanded(
                  child: Row(
                    children: [
                      SizedBox(
                        width: 160,
                        child: ListView(
                          children: [
                            for (final (index, note) in _notes.indexed)
                              ListTile(title: Text(note), selected: index == _selected, onTap: () => setState(() => _selected = index)),
                          ],
                        ),
                      ),
                      const VerticalDivider(width: 1),
                      Expanded(child: Center(child: Text('編輯 §{_notes[_selected]}§{_dirty ? ' ●' : ''}'))),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}`,
    out: '檔案\n筆記 1\n編輯 筆記 1\n▶ 鍵盤 Ctrl+N\n檔案\n筆記 1\n筆記 2\n編輯 筆記 2 ●\n▶ 按「檔案」\n檔案\n筆記 1　新增　Ctrl+N\n筆記 2　儲存　Ctrl+S\n編輯 筆記 2 ●\n▶ 按「新增」\n檔案\n筆記 1\n筆記 2\n筆記 3\n編輯 筆記 3 ●\n▶ 鍵盤 Ctrl+S\n檔案\n筆記 1\n筆記 2\n筆記 3\n編輯 筆記 3',
    walk: ['鍵盤與選單執行相同方法；選單右側自動顯示快捷鍵。', '● 表示尚未儲存，沒有修改時「儲存」會停用。', 'onExitRequested 在使用者關閉視窗時觸發，實際行為需在桌面系統確認。', '以 flutter create --platforms=windows,macos,linux . 為既有專案加入桌面平台。'],
    traps: [['快捷鍵沒有反應', '確認 Shortcuts 之下有元件取得焦點，例如 autofocus 的 Focus。'], ['把檔案存到執行檔旁邊，安裝後沒有寫入權限', '以 path_provider 取得應用程式資料夾，或讓使用者選擇位置。']],
    task: ['寫 Widget withSearchShortcut(VoidCallback onSearch, Widget child)：回傳 CallbackShortcuts，bindings 將 const SingleActivator(LogicalKeyboardKey.keyF, control: true) 對應 onSearch，child 為 Focus(autofocus: true, child: child)。', c`Widget withSearchShortcut(VoidCallback onSearch, Widget child) {
  return CallbackShortcuts(
    bindings: {
      const SingleActivator(LogicalKeyboardKey.keyF, control: true): onSearch,
    },
    child: Focus(autofocus: true, child: child),
  );
}`, ['CallbackShortcuts(', 'const SingleActivator(LogicalKeyboardKey.keyF, control: true): onSearch', 'Focus(autofocus: true, child: child)'], '沒有焦點就收不到鍵盤事件。'],
    quiz: ['macOS 的快捷鍵通常使用哪個按鍵？', ['Command（meta）', 'Control', 'Alt', 'Tab'], 0, 'SingleActivator 以 meta: true 表示 Command。']
  },
  'platform-project': {
    why: '這個專案製作跨平台媒體筆記：加入照片、可選擇記錄大約位置，並在不支援的平台自動隱藏功能。\n\n核心做法是把裝置能力放在介面後方。畫面只詢問「能不能拍照」「目前位置」，不直接呼叫套件；平台差異集中在一個類別，網頁與桌面也能提供不同實作。\n\n權限只在使用者點擊時要求。照片與位置都是選填，拒絕後仍能儲存文字筆記。位置取到小數點後兩位（約一公里）就足夠顯示地區，也降低隱私風險。\n\n驗收時要在每個目標平台檢查：授權、拒絕、永久拒絕、取消選擇、相機期間 App 被關閉、離線與大型照片。模擬器無法涵蓋相機與背景限制，至少要有一台 Android 與一台 iPhone。',
    code: c`import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

typedef Place = ({double latitude, double longitude});

// 畫面只認得這個介面
abstract interface class DeviceServices {
  bool get hasCamera;
  Future<Uint8List?> takePhoto();
  Future<Place?> approximatePlace();
}

class PluginDeviceServices implements DeviceServices {
  @override
  bool get hasCamera => !kIsWeb && (defaultTargetPlatform == .android || defaultTargetPlatform == .iOS);

  @override
  Future<Uint8List?> takePhoto() async {
    final file = await ImagePicker().pickImage(source: hasCamera ? .camera : .gallery, maxWidth: 1600, imageQuality: 85);
    return file?.readAsBytes();
  }

  @override
  Future<Place?> approximatePlace() async {
    if (!await Geolocator.isLocationServiceEnabled()) return null;
    var permission = await Geolocator.checkPermission();
    if (permission == .denied) permission = await Geolocator.requestPermission();
    if (permission != .whileInUse && permission != .always) return null;
    final position = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: .low, timeLimit: Duration(seconds: 10)));
    double round(double value) => (value * 100).round() / 100; // 約一公里，保護隱私
    return (latitude: round(position.latitude), longitude: round(position.longitude));
  }
}

class MediaNote {
  const MediaNote({required this.text, this.photo, this.place});
  final String text;
  final Uint8List? photo;
  final Place? place;
}

void main() => runApp(MaterialApp(home: MediaNotePage(device: PluginDeviceServices())));

class MediaNotePage extends StatefulWidget {
  const MediaNotePage({super.key, required this.device});
  final DeviceServices device;
  @override
  State<MediaNotePage> createState() => _MediaNotePageState();
}

class _MediaNotePageState extends State<MediaNotePage> {
  final _text = TextEditingController();
  final _notes = <MediaNote>[];
  Uint8List? _photo;
  Place? _place;
  String? _message;
  bool _busy = false;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  // 共用的執行方式：避免重複點擊，並把失敗轉成說明
  Future<void> _run(String failure, Future<void> Function() action) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await action();
    } on Exception {
      _message = failure;
    }
    if (mounted) setState(() => _busy = false);
  }

  void _save() {
    if (_text.text.trim().isEmpty) return setState(() => _message = '請輸入內容');
    setState(() {
      _notes.add(MediaNote(text: _text.text.trim(), photo: _photo, place: _place));
      _text.clear();
      _photo = null;
      _place = null;
      _message = null;
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        children: [
          TextField(controller: _text, decoration: const InputDecoration(labelText: '內容')),
          Row(
            children: [
              TextButton(
                onPressed: _busy ? null : () => _run('無法取得照片', () async => _photo = await widget.device.takePhoto() ?? _photo),
                child: Text(_photo != null ? '已加入照片' : widget.device.hasCamera ? '拍照' : '選擇圖片'),
              ),
              TextButton(
                onPressed: _busy
                    ? null
                    : () => _run('無法取得位置', () async {
                        _place = await widget.device.approximatePlace();
                        if (_place == null) _message = '未取得位置，仍可儲存筆記';
                      }),
                child: Text(_place == null ? '加入位置' : '已加入位置'),
              ),
            ],
          ),
          if (_message case final message?) Text(message),
          FilledButton(onPressed: _busy ? null : _save, child: const Text('儲存')),
          for (final note in _notes)
            ListTile(
              title: Text(note.text),
              subtitle: Text([if (note.photo != null) '照片', if (note.place case (:final latitude, :final longitude)) '$latitude, $longitude'].join('｜')),
            ),
        ],
      ),
    ),
  );
}`,
    out: '內容\n拍照　加入位置\n儲存\n▶ 按「拍照」\n內容\n已加入照片　加入位置\n儲存\n▶ 按「加入位置」\n內容\n已加入照片　加入位置\n未取得位置，仍可儲存筆記\n儲存\n▶ 在「內容」輸入「校外教學」\n內容\n校外教學\n已加入照片　加入位置\n未取得位置，仍可儲存筆記\n儲存\n▶ 按「儲存」\n內容\n拍照　加入位置\n儲存\n校外教學\n照片',
    walk: ['模擬裝置的定位服務已關閉，因此顯示說明，但筆記仍能儲存。', '換成測試用的 DeviceServices，就能模擬任何權限結果。', '網頁與桌面顯示「選擇圖片」，不會出現無法使用的拍照按鈕。', '_run 確保同一時間只執行一項操作。'],
    traps: [['在畫面各處寫 Platform.isIOS，網頁直接出錯', '集中在實作類別，並先檢查 kIsWeb。'], ['拒絕定位後無法儲存筆記', '把裝置功能設計為選填。']],
    task: ['寫 double roundPlace(double value)：將 value 乘上 100 後以 round() 四捨五入，再除以 100。', c`double roundPlace(double value) {
  return (value * 100).round() / 100;
}`, ['(value * 100).round() / 100'], '小數點後兩位約為一公里的精確度。'],
    quiz: ['為什麼把相機與定位放在 DeviceServices 介面後方？', ['平台差異集中一處，也方便測試', '可以跳過權限', '執行速度較快', 'Flutter 強制規定'], 0, '畫面不需要知道使用哪個套件或平台。']
  }
};
