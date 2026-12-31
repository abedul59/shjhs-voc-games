import { code as c } from '../code.js';

export default {
  'http-client': {
    why: '行動網路隨時可能變慢或中斷，因此每個請求都要設定時間上限，並把結果分成成功、可重試的錯誤與不可重試的錯誤。\n\nhttp 套件的 Client 會重複使用連線，應由外部建立並注入，結束時 close；測試時則換成 MockClient。直接使用 http.get 每次都建立新連線。\n\n套件不會把 404 或 500 視為例外，必須自行檢查 statusCode。DNS、斷線等問題則以 ClientException 表示。\n\n自動重試只適合重複執行也安全的請求，例如 GET；POST 可能造成重複建立，需搭配 idempotency key。重試間隔要逐次拉長並加入隨機差異，同時尊重 Retry-After。\n\nFuture.timeout 只停止等待，不會中止下載；需要真正中止時使用 AbortableRequest，在離開頁面或輸入新的搜尋時觸發。',
    code: c`import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

class ApiException implements Exception {
  ApiException(this.message, {required this.retryable});
  final String message;
  final bool retryable;
  @override
  String toString() => message;
}

class ApiClient {
  ApiClient(this._client, this._base);
  final http.Client _client;
  final Uri _base;

  Future<Object?> getJson(String path, {Map<String, String>? query, int attempts = 3, Future<void>? cancel}) async {
    for (var attempt = 1; ; attempt++) {
      try {
        return await _send(path, query, cancel);
      } on ApiException catch (error) {
        if (!error.retryable || attempt == attempts) rethrow;
        print('  第 $attempt 次失敗：$error');
        await Future<void>.delayed(Duration(milliseconds: 50 * (1 << attempt))); // 逐次拉長；正式專案再加隨機差異
      }
    }
  }

  Future<Object?> _send(String path, Map<String, String>? query, Future<void>? cancel) async {
    final deadline = Completer<void>();
    final timer = Timer(const Duration(milliseconds: 500), deadline.complete);
    final request = http.AbortableRequest(
      'GET',
      _base.replace(path: path, queryParameters: query),
      abortTrigger: Future.any([deadline.future, ?cancel]), // 逾時或取消都會中止連線
    )..headers['accept'] = 'application/json';
    try {
      final response = await http.Response.fromStream(await _client.send(request));
      return switch (response.statusCode) {
        >= 200 && < 300 => jsonDecode(utf8.decode(response.bodyBytes)),
        404 => throw ApiException('找不到資料', retryable: false),
        429 || >= 500 => throw ApiException('伺服器忙碌（§{response.statusCode}）', retryable: true),
        final code => throw ApiException('請求失敗（$code）', retryable: false),
      };
    } on http.RequestAbortedException {
      if (deadline.isCompleted) throw ApiException('連線逾時', retryable: true);
      throw ApiException('已取消', retryable: false);
    } on http.ClientException {
      throw ApiException('無法連線', retryable: true);
    } finally {
      timer.cancel();
    }
  }
}

Future<void> main() async {
  final server = await _startServer();
  final client = http.Client();
  final api = ApiClient(client, Uri.http('localhost:§{server.port}'));

  Future<void> show(String title, Future<Object?> Function() action) async {
    print(title);
    try {
      print('  成功：§{await action()}');
    } on ApiException catch (error) {
      print('  失敗：$error');
    }
  }

  await show('搜尋', () => api.getJson('/courses', query: {'q': 'C++ 入門&進階'}));
  await show('暫時錯誤', () => api.getJson('/flaky'));
  await show('不存在', () => api.getJson('/none'));
  await show('太慢', () => api.getJson('/slow', attempts: 2));
  await show('離開頁面', () => api.getJson('/slow', cancel: Future<void>.delayed(const Duration(milliseconds: 50))));
  client.close();
  await server.close(force: true);
}

// 本機測試伺服器
Future<HttpServer> _startServer() async {
  final server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
  var flaky = 0;
  server.listen((request) async {
    final response = request.response..headers.contentType = ContentType.json;
    switch (request.uri.path) {
      case '/courses':
        response.write(jsonEncode({'keyword': request.uri.queryParameters['q']}));
      case '/flaky' when ++flaky < 3:
        response.statusCode = 503;
      case '/flaky':
        response.write('"第 $flaky 次才成功"');
      case '/slow':
        await Future<void>.delayed(const Duration(seconds: 2));
      default:
        response.statusCode = 404;
    }
    await response.close();
  }, onError: (_) {});
  return server;
}`,
    out: "搜尋\n  成功：{keyword: C++ 入門&進階}\n暫時錯誤\n  第 1 次失敗：伺服器忙碌（503）\n  第 2 次失敗：伺服器忙碌（503）\n  成功：第 3 次才成功\n不存在\n  失敗：找不到資料\n太慢\n  第 1 次失敗：連線逾時\n  失敗：連線逾時\n離開頁面\n  失敗：已取消",
    walk: ['queryParameters 會自動編碼 + 與 &，不要自行串接網址。', '503 可以重試，404 重試也不會改變結果。', '逾時與取消使用同一個機制，再以 deadline 分辨原因。', 'utf8.decode 避免伺服器沒有註明編碼時中文變成亂碼。'],
    traps: [['沒有檢查 statusCode，把錯誤頁的 HTML 拿去 jsonDecode', '先判斷狀態碼，再解析內容。'], ['每個請求建立一個 Client 卻沒有關閉', '共用同一個 Client，App 結束時才 close。']],
    task: ['寫 Uri searchUri(String keyword, int page)：以 Uri.https(\'api.example.com\', \'/courses\', {...}) 回傳，參數 q 為 keyword，page 為 page 的文字。', c`Uri searchUri(String keyword, int page) {
  return Uri.https('api.example.com', '/courses', {
    'q': keyword,
    'page': '$page',
  });
}`, ["Uri.https('api.example.com', '/courses'", "'q': keyword", "'page': '$page'"], 'Uri.https 會負責編碼，參數值必須是文字。'],
    quiz: ['哪一種失敗適合自動重試？', ['GET 收到 503', 'GET 收到 404', 'POST 收到 400', '使用者主動取消'], 0, '503 通常是暫時的，而且 GET 重複執行不會改變資料。']
  },
  'json-models': {
    why: 'jsonDecode 回傳 Map 與 List，沒有欄位檢查；拼錯名稱或型別改變時，會在畫面深處才發生錯誤。應在資料進入 App 的邊界立即轉成有型別的物件。\n\nDTO 對應伺服器格式，領域模型對應 App 的概念，兩者分開後，伺服器欄位改名只影響轉換程式。轉換時處理：數字可能是 int 或 double、時間轉成 DateTime 並注意時區、未知的 enum 值給安全的預設、必要欄位缺少則明確報錯。\n\nPattern matching 可以同時檢查結構與取值，適合少量模型。模型很多時使用 json_serializable 或 freezed，由 build_runner 產生程式，減少手寫錯誤；產生的 .g.dart 不要手動修改。\n\n大型 JSON 的解析可能讓畫面停頓，超過數百 KB 時以 compute 或 Isolate.run 移到背景。測試應包含真正的回應範例，以及缺少欄位與未知值。',
    code: c`import 'dart:convert';

enum CourseStatus {
  open,
  closed,
  unknown; // 伺服器新增狀態時，舊版 App 仍可運作

  static CourseStatus parse(Object? value) => values.asNameMap()[value] ?? unknown;
}

// App 使用的模型
class Course {
  const Course({required this.id, required this.title, required this.price, required this.startsAt, required this.status, this.tags = const []});
  final int id;
  final String title;
  final double price;
  final DateTime startsAt;
  final CourseStatus status;
  final List<String> tags;
}

// 對應伺服器格式；轉換集中在這裡
extension type CourseDto(Map<String, Object?> json) {
  Course toModel() => switch (json) {
    {
      'id': final int id,
      'course_title': final String title,
      'price': final num price, // 伺服器可能回傳 500 或 500.5
      'starts_at': final String startsAt,
    } =>
      Course(
        id: id,
        title: title,
        price: price.toDouble(),
        startsAt: DateTime.parse(startsAt).toUtc(),
        status: CourseStatus.parse(json['status']),
        tags: [
          if (json['tags'] case final List<Object?> tags) ...tags.whereType<String>(),
        ],
      ),
    _ => throw FormatException('課程格式錯誤，缺少或型別不符：§{_problems().join('、')}'),
  };

  Iterable<String> _problems() sync* {
    if (json['id'] is! int) yield 'id';
    if (json['course_title'] is! String) yield 'course_title';
    if (json['price'] is! num) yield 'price';
    if (json['starts_at'] is! String) yield 'starts_at';
  }

  static Map<String, Object?> fromModel(Course course) => {
    'id': course.id,
    'course_title': course.title,
    'price': course.price,
    'starts_at': course.startsAt.toUtc().toIso8601String(),
    'status': course.status.name,
    if (course.tags.isNotEmpty) 'tags': course.tags,
  };
}

List<Course> parseCourses(String source) => [
  for (final item in jsonDecode(source) as List) CourseDto(item as Map<String, Object?>).toModel(),
];

void main() {
  const source = '''
[
  {"id": 1, "course_title": "Dart", "price": 500, "starts_at": "2026-09-01T09:00:00+08:00", "status": "open", "tags": ["語言", null]},
  {"id": 2, "course_title": "Flutter", "price": 899.5, "starts_at": "2026-10-01T01:00:00Z", "status": "waitlist"}
]''';

  final courses = parseCourses(source);
  for (final course in courses) {
    print('§{course.title} §{course.price} §{course.startsAt} §{course.status.name} §{course.tags}');
  }
  print(jsonEncode(CourseDto.fromModel(courses.first)));

  try {
    parseCourses('[{"id": "3", "course_title": "Rust", "price": 100}]');
  } on FormatException catch (error) {
    print(error.message);
  }
}`,
    out: 'Dart 500.0 2026-09-01 01:00:00.000Z open [語言]\nFlutter 899.5 2026-10-01 01:00:00.000Z unknown []\n{"id":1,"course_title":"Dart","price":500.0,"starts_at":"2026-09-01T01:00:00.000Z","status":"open","tags":["語言"]}\n課程格式錯誤，缺少或型別不符：id、starts_at',
    walk: ['num 同時接受整數與小數，再統一轉成 double。', '台灣時間 09:00 轉成 UTC 01:00，顯示時再以 toLocal() 轉回。', 'waitlist 是舊版不認識的狀態，成為 unknown 而不會當機。', '錯誤訊息指出有問題的欄位，但沒有包含完整資料，適合寫入紀錄。'],
    traps: [["price 寫 json['price'] as double，伺服器回傳 500 時當機", '先以 num 讀取，再呼叫 toDouble()。'], ['所有欄位都宣告成可為 null 以避免錯誤', '必要欄位應明確報錯，否則錯誤會延後到畫面。']],
    task: ["寫 (int, String) parseUser(Map<String, Object?> json)：以 switch 比對 {'id': final int id, 'name': final String name} 回傳 (id, name)，其餘 throw const FormatException('使用者格式錯誤')。", c`(int, String) parseUser(Map<String, Object?> json) => switch (json) {
  {'id': final int id, 'name': final String name} => (id, name),
  _ => throw const FormatException('使用者格式錯誤'),
};`, ['switch (json)', "'id': final int id", "'name': final String name", '=> (id, name)', "throw const FormatException('使用者格式錯誤')"], 'Map 樣式會同時檢查欄位存在與型別。'],
    starter: "(int, String) parseUser(Map<String, Object?> json) {\n  // TODO：以 switch 檢查欄位\n  throw UnimplementedError();\n}\n",
    quiz: ['伺服器新增了 App 不認識的狀態，應如何處理？', ['轉成 unknown 並顯示合理的預設', '讓 App 當機', '改成第一個狀態', '忽略所有資料'], 0, '舊版 App 會長期存在，必須能面對未來的新值。']
  },
  'rest-pagination': {
    why: '列表 API 應分批回傳。頁碼分頁容易理解，但瀏覽期間有新增或刪除時會重複或遺漏；游標分頁回傳下一批的起點，適合持續更新的列表與無限捲動。游標視為不透明的文字，App 不要自行解讀。\n\n分頁狀態包含：目前項目、下一個游標、是否載入中與錯誤。沒有下一個游標表示結束。載入中不可重複送出；重新整理時，舊請求的結果必須丟棄，否則會混入新列表。以編號去除重複可以避免畫面出現兩筆相同資料。\n\n錯誤也要有模型：網路問題可以重試、欄位錯誤顯示在表單、登入過期導向登入、其他則顯示一般訊息。把 HTTP 狀態碼轉成這些類型的工作集中在資料層，畫面才不必認識 422 等數字。伺服器錯誤訊息可能包含內部資訊，不要直接顯示。',
    code: c`import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

sealed class ApiError implements Exception {}

class NetworkError extends ApiError {}

class Unauthorized extends ApiError {}

class ValidationError extends ApiError {
  ValidationError(this.fields);
  final Map<String, String> fields;
}

class ServerError extends ApiError {
  ServerError(this.traceId);
  final String? traceId;
}

ApiError toError(http.Response response) {
  final body = switch (response.headers['content-type']) {
    final String type when type.contains('json') => jsonDecode(response.body) as Map<String, Object?>,
    _ => const <String, Object?>{},
  };
  return switch (response.statusCode) {
    401 => Unauthorized(),
    422 => ValidationError((body['errors'] as Map? ?? {}).cast<String, String>()),
    _ => ServerError(body['traceId'] as String?),
  };
}

String describe(ApiError error) => switch (error) {
  NetworkError() => '網路不穩，請重試',
  Unauthorized() => '請重新登入',
  ValidationError(:final fields) => '請修正：§{fields.entries.map((e) => '§{e.key} §{e.value}').join('、')}',
  ServerError(:final traceId) => '系統忙碌，請稍後再試（代碼 §{traceId ?? '無'}）',
};

class CourseFeed {
  CourseFeed(this._client);
  final http.Client _client;
  final Map<int, String> items = {}; // 以編號去除重複
  String? _cursor;
  bool finished = false;
  ApiError? error;
  Future<void>? _loading;
  int _version = 0;

  Future<void> refresh() {
    _version++; // 舊請求的結果不再採用
    items.clear();
    _cursor = null;
    finished = false;
    _loading = null;
    return loadMore();
  }

  Future<void> loadMore() {
    if (finished) return Future.value();
    return _loading ??= _load(_version); // 載入中則共用同一個
  }

  Future<void> _load(int version) async {
    error = null;
    try {
      final response = await _client.get(Uri.https('api.test', '/courses', {'limit': '2', 'cursor': ?_cursor}));
      if (version != _version) return;
      if (response.statusCode != 200) throw toError(response);
      final body = jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, Object?>;
      for (final item in body['items'] as List) {
        items[item['id'] as int] = item['title'] as String;
      }
      _cursor = body['next'] as String?;
      finished = _cursor == null;
    } on ApiError catch (e) {
      if (version == _version) error = e;
    } on http.ClientException {
      if (version == _version) error = NetworkError();
    } finally {
      if (version == _version) _loading = null;
    }
  }
}

Future<void> main() async {
  var requests = 0;
  final client = MockClient((request) async {
    requests++;
    await Future<void>.delayed(const Duration(milliseconds: 10));
    if (requests == 3) throw http.ClientException('斷線');
    final page = switch (request.url.queryParameters['cursor']) {
      null => {'items': [{'id': 1, 'title': 'Dart'}, {'id': 2, 'title': 'Flutter'}], 'next': 'a2'},
      'a2' => {'items': [{'id': 2, 'title': 'Flutter'}, {'id': 3, 'title': 'Rust'}], 'next': 'b3'}, // 期間有新增，出現重複
      _ => {'items': [{'id': 4, 'title': 'Go'}], 'next': null},
    };
    return http.Response.bytes(utf8.encode(jsonEncode(page)), 200, headers: {'content-type': 'application/json'});
  });

  final feed = CourseFeed(client);
  await feed.loadMore();
  print('§{feed.items.values}');
  await Future.wait([feed.loadMore(), feed.loadMore()]); // 快速捲動觸發兩次
  print('§{feed.items.values} 共送出 $requests 次');
  await feed.loadMore();
  print('§{describe(feed.error!)}，仍保留 §{feed.items.length} 筆');
  await feed.loadMore(); // 使用者按重試，從同一個位置繼續
  print('§{feed.items.values} 結束：§{feed.finished}');

  final invalid = http.Response(jsonEncode({'errors': {'title': 'required'}}), 422, headers: {'content-type': 'application/problem+json'});
  print(describe(toError(invalid)));
  print(describe(toError(http.Response('<html>Bad Gateway</html>', 502, headers: {'content-type': 'text/html'}))));
}`,
    out: '(Dart, Flutter)\n(Dart, Flutter, Rust) 共送出 2 次\n網路不穩，請重試，仍保留 3 筆\n(Dart, Flutter, Rust, Go) 結束：true\n請修正：title required\n系統忙碌，請稍後再試（代碼 無）',
    walk: ['兩次 loadMore 共用同一個請求，因此總數是 2 次。', '重複的 Flutter 只保留一筆。', '第三次失敗後，游標不變，重試會從同一位置繼續。', '502 回傳的是 HTML，先檢查 content-type 才不會解析失敗。'],
    traps: [['重新整理時，較慢的舊請求回來後混入新列表', '以版本號比對，過期的結果直接丟棄。'], ['把 response.body 直接顯示給使用者', '轉成固定的說明，原始內容只留在開發紀錄。']],
    task: ['寫 String messageFor(int status)：以 switch 表達式，401 為「請重新登入」，404 為「找不到資料」，429 或 503 為「請稍後再試」，其餘為「系統發生錯誤」。', c`String messageFor(int status) => switch (status) {
  401 => '請重新登入',
  404 => '找不到資料',
  429 || 503 => '請稍後再試',
  _ => '系統發生錯誤',
};`, ["401 => '請重新登入'", "404 => '找不到資料'", "429 || 503 => '請稍後再試'", "_ => '系統發生錯誤'"], '以 || 合併相同處理的狀態。'],
    quiz: ['列表瀏覽期間經常新增資料，應使用哪種分頁？', ['游標分頁', '頁碼分頁', '一次回傳全部', '隨機取得'], 0, '游標記錄位置，不受前面新增或刪除的影響。']
  },
  'auth-tokens': {
    why: 'App 登入通常取得兩個 token：access token 有效時間短，隨每個請求送出；refresh token 有效較久，只用來換新的 access token。\n\n第三方登入應開啟系統瀏覽器並使用 Authorization Code 加 PKCE，不要在 App 內以 WebView 輸入密碼，也不要把 client secret 放進 App，安裝檔可以被解開。\n\nToken 保存在 flutter_secure_storage，它使用 iOS Keychain 與 Android Keystore；SharedPreferences 沒有加密。Access token 只放在記憶體也可以。\n\n多個請求同時收到 401 時，只能更新一次，其餘共用結果；許多伺服器會輪替 refresh token，重複使用會被視為盜用並撤銷。每個請求只重試一次，仍失敗就登出。只有伺服器明確拒絕才登出，網路中斷時要保留登入。登出時撤銷 token，並清除本機資料與快取。',
    code: c`import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

typedef Tokens = ({String access, String refresh});

// 正式專案以 FlutterSecureStorage 實作
abstract interface class TokenStore {
  Future<Tokens?> read();
  Future<void> write(Tokens? tokens);
}

class MemoryTokenStore implements TokenStore {
  Tokens? _tokens;
  @override
  Future<Tokens?> read() async => _tokens;
  @override
  Future<void> write(Tokens? tokens) async => _tokens = tokens;
}

class SignedOut implements Exception {}

class AuthClient extends http.BaseClient {
  AuthClient(this._inner, this._store, this._api);
  final http.Client _inner;
  final TokenStore _store;
  final Uri _api;
  Future<Tokens>? _refreshing;

  @override
  Future<http.StreamedResponse> send(http.BaseRequest request) async {
    if (request.url.origin != _api.origin) return _inner.send(request); // 不把 token 送到其他網站
    final tokens = await _store.read() ?? (throw SignedOut());
    final response = await _inner.send(_copy(request, tokens.access));
    if (response.statusCode != 401) return response;

    await response.stream.drain<void>();
    final latest = await _store.read();
    // 等待期間其他請求可能已完成更新
    final fresh = latest != null && latest.access != tokens.access ? latest : await _refreshOnce();
    return _inner.send(_copy(request, fresh.access)); // 只重試一次
  }

  Future<Tokens> _refreshOnce() => _refreshing ??= _refresh().whenComplete(() => _refreshing = null);

  Future<Tokens> _refresh() async {
    final current = await _store.read() ?? (throw SignedOut());
    final response = await _inner.post(_api.resolve('/token'), body: {'refresh_token': current.refresh});
    if (response.statusCode == 400 || response.statusCode == 401) {
      await _store.write(null); // 明確拒絕才登出
      throw SignedOut();
    }
    if (response.statusCode != 200) throw http.ClientException('暫時無法更新登入'); // 保留登入，稍後重試
    final json = jsonDecode(response.body) as Map<String, Object?>;
    final tokens = (access: json['access']! as String, refresh: json['refresh']! as String);
    await _store.write(tokens);
    return tokens;
  }

  static http.BaseRequest _copy(http.BaseRequest source, String token) {
    if (source is! http.Request) throw UnsupportedError('串流內容無法重送');
    return http.Request(source.method, source.url)
      ..headers.addAll(source.headers)
      ..headers['authorization'] = 'Bearer $token'
      ..bodyBytes = source.bodyBytes;
  }
}

Future<void> main() async {
  var valid = 'access-1';
  var refreshes = 0;
  var revoked = false;
  final server = MockClient((request) async {
    await Future<void>.delayed(const Duration(milliseconds: 5));
    if (request.url.path == '/token') {
      if (revoked) return http.Response('', 401);
      refreshes++;
      valid = 'access-§{refreshes + 1}';
      return http.Response(jsonEncode({'access': valid, 'refresh': 'refresh-§{refreshes + 1}'}), 200);
    }
    final token = request.headers['authorization'];
    if (request.url.host != 'api.test') return http.Response('外部收到：$token', 200, headers: {'content-type': 'text/plain; charset=utf-8'});
    return token == 'Bearer $valid' ? http.Response('ok', 200) : http.Response('', 401);
  });

  final store = MemoryTokenStore();
  await store.write((access: 'access-1', refresh: 'refresh-1'));
  final client = AuthClient(server, store, Uri.parse('https://api.test'));

  print((await client.get(Uri.parse('https://api.test/me'))).body);
  valid = '已過期';
  final responses = await Future.wait([for (final path in ['/a', '/b', '/c']) client.get(Uri.parse('https://api.test$path'))]);
  print('§{responses.map((r) => r.statusCode)}，更新 $refreshes 次，保存 §{(await store.read())?.refresh}');
  print((await client.get(Uri.parse('https://cdn.test/image'))).body);

  valid = '已過期';
  revoked = true;
  try {
    await client.get(Uri.parse('https://api.test/me'));
  } on SignedOut {
    print('請重新登入，保存的 token：§{await store.read()}');
  }
}`,
    out: 'ok\n(200, 200, 200)，更新 1 次，保存 refresh-2\n外部收到：null\n請重新登入，保存的 token：null',
    walk: ['三個請求同時過期，只更新一次。', '圖片網站沒有收到 token。', 'HTTP 請求送出後不能重複使用，因此重試前要複製。', 'AuthClient 本身也是 http.Client，其他程式不需要知道更新流程。'],
    traps: [['網路中斷導致更新失敗時直接登出，離線筆記也被清除', '只有伺服器明確拒絕才登出。'], ['把 token 寫入 log 或當機報告', '紀錄前移除 Authorization 標頭與回應內容。']],
    task: ['寫 bool shouldRefresh(DateTime expiresAt, DateTime now)：在 expiresAt 減去 const Duration(minutes: 1) 不晚於 now 時回傳 true。', c`bool shouldRefresh(DateTime expiresAt, DateTime now) {
  return !expiresAt.subtract(const Duration(minutes: 1)).isAfter(now);
}`, ['expiresAt.subtract(const Duration(minutes: 1))', '!expiresAt', '.isAfter(now)'], '提前一分鐘更新，可避免請求途中剛好過期。'],
    quiz: ['三個請求同時收到 401，應更新 token 幾次？', ['一次，其他請求共用結果', '三次', '不更新，直接登出', '每秒一次'], 0, 'refresh token 輪替時，重複使用可能使整個登入被撤銷。']
  },
  'sqlite-drift': {
    why: '資料有關聯、需要搜尋與統計，或筆數較多時使用 SQLite。它是單一檔案的關聯式資料庫，隨 App 安裝，支援交易與索引。\n\nDrift 以 Dart 類別描述資料表，由 build_runner 產生型別安全的查詢；最重要的功能是 watch()，資料改變時自動送出新結果，畫面不必自行重新載入。\n\n使用原則：外鍵預設關閉，要在開啟時執行 PRAGMA foreign_keys = ON；多個相關寫入放在 transaction，任何一步失敗就全部還原；常用的篩選欄位建立索引；加總與篩選交給 SQL。\n\nApp 更新後，使用者的舊資料仍然存在，因此改變資料表必須提高 schemaVersion 並撰寫 migration，而且要從每個舊版本測試升級。不要以刪除重建代替，那會讓使用者失去資料。一般測試使用 NativeDatabase.memory()，速度快且互不影響。',
    code: c`// 檔案：bin/database.dart
import 'package:drift/drift.dart';

part 'database.g.dart';

class Courses extends Table {
  late final id = integer().autoIncrement()();
  late final title = text().withLength(min: 1, max: 100)();
}

@TableIndex(name: 'notes_course', columns: {#courseId})
class Notes extends Table {
  late final id = integer().autoIncrement()();
  late final courseId = integer().references(Courses, #id, onDelete: KeyAction.cascade)();
  late final content = text()();
  late final pinned = boolean().withDefault(const Constant(false))(); // 第 2 版新增
}

@DriftDatabase(tables: [Courses, Notes])
class AppDatabase extends _$AppDatabase {
  AppDatabase(super.executor);

  @override
  int get schemaVersion => 2;

  @override
  MigrationStrategy get migration => MigrationStrategy(
    onUpgrade: (migrator, from, to) async {
      if (from < 2) await migrator.addColumn(notes, notes.pinned); // 保留舊資料
    },
    beforeOpen: (_) => customStatement('PRAGMA foreign_keys = ON'),
  );

  Stream<List<Note>> watchNotes(int courseId) =>
      (select(notes)
            ..where((note) => note.courseId.equals(courseId))
            ..orderBy([(note) => OrderingTerm.desc(note.pinned), (note) => OrderingTerm.asc(note.id)]))
          .watch();

  Future<int> addCourse(String title, List<String> contents) => transaction(() async {
    final id = await into(courses).insert(CoursesCompanion.insert(title: title));
    for (final content in contents) {
      if (content.trim().isEmpty) throw ArgumentError('筆記不可空白');
      await into(notes).insert(NotesCompanion.insert(courseId: id, content: content));
    }
    return id;
  });

  Future<Map<String, int>> countByCourse() async {
    final count = notes.id.count();
    final query = select(courses).join([leftOuterJoin(notes, notes.courseId.equalsExp(courses.id), useColumns: false)])
      ..addColumns([count])
      ..groupBy([courses.id]);
    return {for (final row in await query.get()) row.readTable(courses).title: row.read(count)!};
  }
}
// 檔案：bin/main.dart
import 'dart:io';

import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:sqlite3/sqlite3.dart';

import 'database.dart';

Future<void> main() async {
  final file = File('§{Directory.systemTemp.createTempSync().path}/app.sqlite');
  // 模擬使用者手機上的第 1 版資料
  sqlite3.open(file.path)
    ..execute('CREATE TABLE courses (id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL)')
    ..execute('CREATE TABLE notes (id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT, course_id INTEGER NOT NULL REFERENCES courses (id) ON DELETE CASCADE, content TEXT NOT NULL)')
    ..execute("INSERT INTO courses (title) VALUES ('舊課程')")
    ..execute("INSERT INTO notes (course_id, content) VALUES (1, '升級前的筆記')")
    ..userVersion = 1
    ..close();

  final database = AppDatabase(NativeDatabase.createInBackground(file));
  final subscription = database.watchNotes(1).listen((notes) {
    print('畫面更新：§{[for (final note in notes) '§{note.pinned ? '★' : ''}§{note.content}']}');
  });
  Future<void> settle() => Future<void>.delayed(const Duration(milliseconds: 100));
  await settle();

  await database.into(database.notes).insert(NotesCompanion.insert(courseId: 1, content: '新的筆記', pinned: const Value(true)));
  await settle();

  await database.addCourse('Flutter', ['版面', '狀態']);
  await settle();
  try {
    await database.addCourse('Rust', ['所有權', ' ']);
  } on ArgumentError {
    print('新增 Rust 失敗，已全部還原');
  }
  print(await database.countByCourse());

  await (database.delete(database.courses)..where((course) => course.id.equals(1))).go(); // 筆記一併刪除
  await settle();
  print(await database.countByCourse());
  await subscription.cancel();
  await database.close();
  file.parent.deleteSync(recursive: true);
}`,
    out: '畫面更新：[升級前的筆記]\n畫面更新：[★新的筆記, 升級前的筆記]\n畫面更新：[★新的筆記, 升級前的筆記]\n新增 Rust 失敗，已全部還原\n畫面更新：[★新的筆記, 升級前的筆記]\n{舊課程: 2, Flutter: 2}\n畫面更新：[]\n{Flutter: 2}',
    walk: ['先執行 dart run build_runner build 產生 database.g.dart。', '第 1 版資料庫自動加入 pinned 欄位，舊筆記仍然存在。', '只要 notes 有異動就會重新查詢，因此新增 Flutter 筆記時也會收到相同內容；失敗還原的交易也可能觸發一次。', 'Flutter App 使用 drift_flutter 的 driftDatabase(name: \'app\') 建立連線。'],
    traps: [['修改資料表卻忘記提高 schemaVersion，新安裝正常，更新的使用者卻當機', '每次修改都撰寫 migration，並以舊版檔案測試。'], ['以迴圈逐筆新增一千筆，速度很慢', '放在同一個 transaction，或使用 batch。']],
    task: ['定義 class Tags extends Table：late final id = integer().autoIncrement()()；late final name = text().unique()()。', c`class Tags extends Table {
  late final id = integer().autoIncrement()();
  late final name = text().unique()();
}`, ['class Tags extends Table', 'late final id = integer().autoIncrement()()', 'late final name = text().unique()()'], '最後一組括號代表欄位定義完成。'],
    nosol: true,
    quiz: ['App 更新後需要新增一個欄位，應怎麼做？', ['提高 schemaVersion 並撰寫 migration', '刪除舊資料庫', '要求使用者重新安裝', '只修改 Dart 類別'], 0, '使用者手機上仍是舊的資料表，必須逐步升級。']
  },
  'key-value': {
    why: '選擇儲存方式前先看資料：主題、語言等少量設定使用 shared_preferences；token 與金鑰使用 flutter_secure_storage；有關聯、要搜尋或數量多的資料使用 SQLite；圖片與文件存成檔案，只在資料庫記錄路徑。\n\nshared_preferences 不適合大量資料，也沒有加密。新版提供 SharedPreferencesAsync（每次讀取最新值）與 SharedPreferencesWithCache（先載入再同步讀取，適合啟動時需要的設定），並以 allowList 限制可用的鍵。\n\n不要在各處直接寫字串鍵。建立設定類別，集中名稱、預設值與轉換，並處理舊版格式或不正確的值。\n\nHive 與 Isar 等本機 NoSQL 套件，選用前要確認維護狀況與平台支援；資料長期存在使用者裝置，套件停止維護時搬移成本很高。iOS 與 Android 也可能把資料備份到雲端，因此仍不可存放機密。',
    code: c`import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

class Settings extends ChangeNotifier {
  Settings._(this._store);
  final SharedPreferencesWithCache _store;

  static const _theme = 'theme_mode';
  static const _scale = 'text_scale';
  static const _legacyDark = 'dark'; // 舊版使用布林值

  static Future<Settings> load() async {
    final store = await SharedPreferencesWithCache.create(
      cacheOptions: const SharedPreferencesWithCacheOptions(allowList: {_theme, _scale, _legacyDark}),
    );
    final settings = Settings._(store);
    await settings._migrate();
    return settings;
  }

  Future<void> _migrate() async {
    final dark = _store.getBool(_legacyDark);
    if (dark == null) return;
    if (!_store.containsKey(_theme)) await _store.setString(_theme, dark ? 'dark' : 'light');
    await _store.remove(_legacyDark);
    debugPrint('已轉換舊設定');
  }

  // 不認識的值使用預設，不會當機
  ThemeMode get themeMode => ThemeMode.values.asNameMap()[_store.getString(_theme)] ?? .system;
  double get textScale => (_store.getDouble(_scale) ?? 1).clamp(0.8, 2);

  Future<void> setThemeMode(ThemeMode value) async {
    await _store.setString(_theme, value.name);
    notifyListeners();
  }

  Future<void> setTextScale(double value) async {
    await _store.setDouble(_scale, value);
    notifyListeners();
  }
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await SharedPreferencesAsync().setBool('dark', true); // 模擬舊版留下的資料
  final settings = await Settings.load(); // 先載入再顯示，避免主題閃爍
  runApp(SettingsApp(settings: settings));
}

class SettingsApp extends StatelessWidget {
  const SettingsApp({super.key, required this.settings});
  final Settings settings;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: settings,
    builder: (context, _) => MaterialApp(
      darkTheme: ThemeData.dark(),
      themeMode: settings.themeMode,
      home: Scaffold(
        body: Column(
          children: [
            Text('主題：§{settings.themeMode.name}'),
            Text('文字：§{settings.textScale}'),
            TextButton(onPressed: () => settings.setThemeMode(.light), child: const Text('淺色')),
            TextButton(onPressed: () => settings.setTextScale(9), child: const Text('設定過大的文字')),
            TextButton(
              onPressed: () async {
                final again = await Settings.load(); // 模擬重新啟動
                debugPrint('重新啟動：§{again.themeMode.name}、§{again.textScale}');
              },
              child: const Text('重新啟動'),
            ),
          ],
        ),
      ),
    ),
  );
}`,
    out: '› 已轉換舊設定\n主題：dark\n文字：1.0\n淺色\n設定過大的文字\n重新啟動\n▶ 按「淺色」\n主題：light\n文字：1.0\n淺色\n設定過大的文字\n重新啟動\n▶ 按「設定過大的文字」\n主題：light\n文字：2.0\n淺色\n設定過大的文字\n重新啟動\n▶ 按「重新啟動」\n› 重新啟動：light、2.0\n（畫面不變）',
    walk: ['舊版的 dark=true 轉成新格式後移除，只會轉換一次。', '即使儲存了不合理的數值，讀取時仍限制在 0.8 到 2。', 'ThemeMode 以名稱保存，不使用順序編號，避免調整 enum 順序後意義改變。', '測試時以記憶體儲存取代，不需要真正的裝置。'],
    traps: [['把登入 token 存入 SharedPreferences', '使用 flutter_secure_storage。'], ['把一千筆筆記轉成一個 JSON 字串保存', '每次修改都要重寫全部。改用 SQLite。']],
    task: ["寫 ThemeMode parseTheme(String? value)：回傳 ThemeMode.values.asNameMap()[value]，沒有對應時使用 ThemeMode.system。", c`ThemeMode parseTheme(String? value) {
  return ThemeMode.values.asNameMap()[value] ?? ThemeMode.system;
}`, ['ThemeMode.values.asNameMap()[value]', '?? ThemeMode.system'], 'asNameMap 以名稱找出 enum 值。'],
    quiz: ['登入用的 refresh token 應保存在哪裡？', ['flutter_secure_storage', 'shared_preferences', 'assets', '程式碼常數'], 0, '它使用系統的 Keychain 與 Keystore。']
  },
  cache: {
    why: '快取保存先前的結果，減少等待與流量。策略依資料決定：TTL 在期限內直接使用；stale-while-revalidate 先顯示舊資料，同時在背景更新，適合課程列表；付款狀態等必須正確的資料則不要使用過期快取。\n\n設計時回答四個問題：鍵包含什麼、多久過期、容量上限，以及何時清除。鍵必須包含使用者、語言與查詢條件，否則會顯示別人的資料。沒有上限的 Map 會一直占用記憶體，可用 LRU 淘汰最久沒有使用的項目。\n\n同一個鍵同時被要求時，只送出一個請求並共用結果。失敗通常不快取；已有舊資料時，更新失敗仍可顯示舊資料，並標示時間。\n\n修改資料後要讓相關快取失效，登出時全部清除。HTTP 的 ETag 可讓伺服器回覆 304，不必重新傳送內容。',
    code: c`import 'dart:collection';

typedef Snapshot<T> = ({T value, DateTime at, bool stale});

class SwrCache<K, V> {
  SwrCache({required this.fresh, required this.maxAge, required this.capacity, required this.now});
  final Duration fresh; // 期限內直接使用
  final Duration maxAge; // 超過後不再顯示
  final int capacity;
  final DateTime Function() now;
  final LinkedHashMap<K, (V, DateTime)> _entries = LinkedHashMap();
  final Map<K, Future<V>> _pending = {};

  // 先送出舊資料，再送出更新後的資料
  Stream<Snapshot<V>> watch(K key, Future<V> Function() load) async* {
    final cached = _read(key);
    if (cached case (final value, final at)) {
      final stale = now().difference(at) > fresh;
      yield (value: value, at: at, stale: stale);
      if (!stale) return;
    }
    try {
      yield (value: await _load(key, load), at: now(), stale: false);
    } on Exception {
      if (cached == null) rethrow; // 有舊資料時，更新失敗仍可使用
    }
  }

  (V, DateTime)? _read(K key) {
    final entry = _entries.remove(key);
    if (entry == null || now().difference(entry.$2) > maxAge) return null;
    return _entries[key] = entry; // 移到最後，表示剛使用過
  }

  Future<V> _load(K key, Future<V> Function() load) => _pending[key] ??= () async {
    try {
      final value = await load();
      _entries.remove(key);
      _entries[key] = (value, now());
      while (_entries.length > capacity) {
        _entries.remove(_entries.keys.first); // 淘汰最久沒有使用的
      }
      return value;
    } finally {
      _pending.remove(key)?.ignore();
    }
  }();

  void invalidate(bool Function(K key) test) => _entries.removeWhere((key, _) => test(key));
  void clear() => _entries.clear();
  Iterable<K> get keys => _entries.keys;
}

Future<void> main() async {
  var time = DateTime(2026, 9, 5, 9);
  var requests = 0;
  var offline = false;
  final cache = SwrCache<(String user, String query), String>(
    fresh: const Duration(minutes: 1),
    maxAge: const Duration(hours: 1),
    capacity: 2,
    now: () => time,
  );
  Future<String> load() async {
    requests++;
    await Future<void>.delayed(const Duration(milliseconds: 10));
    if (offline) throw Exception('離線');
    return '第 $requests 版';
  }

  Future<void> show(String title, [String user = 'amy']) async {
    final results = await cache.watch((user, 'dart'), load).map((s) => '§{s.value}§{s.stale ? '（更新中）' : ''}').toList();
    print('$title：§{results.join(' → ')}，請求 $requests 次');
  }

  await Future.wait([show('同時載入'), show('同時載入')]);
  await show('一分鐘內');
  time = time.add(const Duration(minutes: 5));
  await show('五分鐘後');
  time = time.add(const Duration(minutes: 5));
  offline = true;
  await show('離線');
  offline = false;
  await show('其他使用者', 'ben');
  await show('第三位', 'cat');
  print('保留 §{cache.keys.map((key) => key.$1)}');
  cache.invalidate((key) => key.$1 == 'cat');
  print('清除後 §{cache.keys.map((key) => key.$1)}');
}`,
    out: '同時載入：第 1 版，請求 1 次\n同時載入：第 1 版，請求 1 次\n一分鐘內：第 1 版，請求 1 次\n五分鐘後：第 1 版（更新中） → 第 2 版，請求 2 次\n離線：第 2 版（更新中），請求 3 次\n其他使用者：第 4 版，請求 4 次\n第三位：第 5 版，請求 5 次\n保留 (ben, cat)\n清除後 (ben)',
    walk: ['同時載入兩次，只送出一個請求。', '五分鐘後先看到舊版，再自動換成新版。', '離線時仍能閱讀舊資料，畫面可依 stale 標示「尚未更新」。', '鍵包含使用者，因此 Ben 不會看到 Amy 的資料。'],
    traps: [['切換帳號後看到前一位使用者的資料', '鍵包含使用者編號，並在登出時 clear()。'], ['快取沒有容量限制，長時間使用後記憶體不足', '設定上限並淘汰最久沒有使用的項目。']],
    task: ['寫 bool isFresh(DateTime savedAt, DateTime now, Duration ttl)：回傳 now.difference(savedAt) 是否小於 ttl。', c`bool isFresh(DateTime savedAt, DateTime now, Duration ttl) {
  return now.difference(savedAt) < ttl;
}`, ['now.difference(savedAt) < ttl'], 'Duration 可以直接比較大小。'],
    quiz: ['stale-while-revalidate 的做法是什麼？', ['先顯示舊資料，同時在背景更新', '永遠使用舊資料', '等待新資料後才顯示', '每秒清除一次'], 0, '使用者立即看到內容，之後自動換成最新版本。']
  },
  'offline-first': {
    why: '離線優先的意思是：畫面永遠讀取本機資料庫，寫入也先存本機，再由同步程式送到伺服器。使用者在電梯或飛機上仍能操作，畫面也不必等待網路。\n\n尚未送出的操作保存在 outbox（待送佇列）。關鍵是資料修改與 outbox 在同一個 transaction 寫入，App 突然關閉也不會只完成一半。\n\n同步時依序送出，成功後才刪除。請求可能已經成功，但回應沒有收到，因此每個操作帶有唯一編號，由伺服器辨識重複並回傳相同結果。\n\n錯誤要分類：網路問題留在佇列稍後重試，伺服器明確拒絕的操作移出佇列並告訴使用者，否則一筆錯誤資料會擋住後面所有同步。畫面應顯示「尚未同步」與失敗項目，不要假裝已經完成。新資料的編號由 App 以 UUID 產生，離線時就能建立關聯。',
    code: c`import 'dart:convert';

import 'package:sqlite3/sqlite3.dart';

sealed class PushResult {}

class Accepted extends PushResult {}

class Rejected extends PushResult {
  Rejected(this.reason);
  final String reason;
}

class NoteStore {
  NoteStore(this._db) {
    _db.execute('''
      CREATE TABLE notes (id TEXT PRIMARY KEY, content TEXT NOT NULL);
      CREATE TABLE outbox (seq INTEGER PRIMARY KEY AUTOINCREMENT, op_id TEXT NOT NULL UNIQUE, note_id TEXT NOT NULL, body TEXT NOT NULL, error TEXT);
    ''');
  }
  final Database _db;
  int _nextOperation = 1; // 正式專案使用 UUID

  void save(String id, String content) => _transaction(() {
    _db.execute('INSERT INTO notes VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET content = excluded.content', [id, content]);
    _db.execute('INSERT INTO outbox (op_id, note_id, body) VALUES (?, ?, ?)', ['op-§{_nextOperation++}', id, jsonEncode({'content': content})]);
  });

  void _transaction(void Function() action) {
    _db.execute('BEGIN IMMEDIATE');
    try {
      action();
      _db.execute('COMMIT');
    } catch (_) {
      _db.execute('ROLLBACK');
      rethrow;
    }
  }

  // 依序送出；網路錯誤就停止，保留順序
  Future<int> sync(Future<PushResult> Function(String opId, String noteId, String body) push) async {
    var sent = 0;
    for (final Row row in _db.select('SELECT * FROM outbox WHERE error IS NULL ORDER BY seq')) {
      final {'seq': seq, 'op_id': opId as String, 'note_id': noteId as String, 'body': body as String} = row;
      switch (await push(opId, noteId, body)) {
        case Accepted():
          _db.execute('DELETE FROM outbox WHERE seq = ?', [seq]);
          sent++;
        case Rejected(:final reason):
          _db.execute('UPDATE outbox SET error = ? WHERE seq = ?', [reason, seq]); // 不擋住後面的操作
      }
    }
    return sent;
  }

  void show(String title) {
    final notes = _db.select('''
      SELECT content, (SELECT count(*) FROM outbox WHERE note_id = notes.id AND error IS NULL) AS pending,
             (SELECT error FROM outbox WHERE note_id = notes.id AND error IS NOT NULL ORDER BY seq DESC LIMIT 1) AS error
      FROM notes ORDER BY id''');
    print('$title：§{[for (final note in notes) '§{note['content']}§{switch (note) {
      {'error': final String error} => '✗$error',
      {'pending': > 0} => '⏳',
      _ => '✓',
    }}'].join('，')}');
  }
}

class FakeServer {
  final Map<String, String> notes = {};
  final Set<String> _handled = {}; // 記住已處理的操作
  bool online = false;
  bool loseNextResponse = false;
  int executed = 0;

  Future<PushResult> push(String opId, String noteId, String body) async {
    if (!online) throw Exception('沒有網路');
    final content = (jsonDecode(body) as Map)['content'] as String;
    if (content.length > 10) return Rejected('內容過長');
    if (_handled.add(opId)) {
      notes[noteId] = content;
      executed++;
    }
    if (loseNextResponse) {
      loseNextResponse = false;
      throw Exception('回應遺失');
    }
    return Accepted();
  }
}

Future<void> main() async {
  final store = NoteStore(sqlite3.openInMemory());
  final server = FakeServer();
  Future<void> sync() async {
    try {
      print('  送出 §{await store.sync(server.push)} 筆');
    } on Exception catch (error) {
      print('  稍後重試：$error');
    }
  }

  store.save('a', 'Dart');
  store.save('b', '這是一篇超過十個字的筆記');
  store.save('c', 'Flutter');
  store.show('離線新增');
  await sync();

  server
    ..online = true
    ..loseNextResponse = true;
  await sync();
  store.show('回應遺失後');
  await sync();
  store.show('再次同步');
  print('伺服器：§{server.notes}，實際執行 §{server.executed} 次');
}`,
    out: '離線新增：Dart⏳，這是一篇超過十個字的筆記⏳，Flutter⏳\n  稍後重試：Exception: 沒有網路\n  稍後重試：Exception: 回應遺失\n回應遺失後：Dart⏳，這是一篇超過十個字的筆記⏳，Flutter⏳\n  送出 2 筆\n再次同步：Dart✓，這是一篇超過十個字的筆記✗內容過長，Flutter✓\n伺服器：{a: Dart, c: Flutter}，實際執行 2 次',
    walk: ['離線時畫面立即顯示三筆筆記，並標示尚未同步。', '第一次連線時，伺服器其實已保存 Dart，只是回應遺失；重送相同編號不會重複執行。', '過長的筆記被拒絕後，Flutter 仍能繼續送出。', '正式專案以 drift 的 watch 自動更新畫面，並在啟動、恢復連線與儲存後觸發同步。'],
    traps: [['先寫入資料，再另外寫入 outbox，中途關閉後永遠不會同步', '放在同一個 transaction。'], ['被伺服器拒絕的操作一直重試，後面的資料全部卡住', '區分暫時與永久錯誤，把後者交給使用者處理。']],
    task: ['寫 bool shouldRetry(int? status)：status 為 null（沒有網路）、429 或大於等於 500 時回傳 true，其餘為 false；使用 switch 表達式。', c`bool shouldRetry(int? status) => switch (status) {
  null || 429 || >= 500 => true,
  _ => false,
};`, ['switch (status)', 'null || 429 || >= 500 => true', '_ => false'], '400 等錯誤重送也不會成功。'],
    quiz: ['為什麼每個待送操作需要唯一編號？', ['回應遺失後重送時，伺服器能辨識並避免重複執行', '用來排列畫面', '可以加密資料', 'SQLite 規定'], 0, '客戶端無法分辨「沒送到」與「已完成但回應遺失」。']
  },
  'conflicts-connectivity': {
    why: '同一筆資料在兩台裝置離線修改後，就會產生衝突。最簡單的是最後寫入者勝，但會悄悄覆蓋別人的內容，而且裝置時間可能不準，不能只比較手機時間。\n\n較好的方式是保存修改前的版本（base），進行三方比較：只有一邊改過的欄位直接採用；兩邊改成相同內容不算衝突；兩邊都改且不同才需要處理。伺服器以版本號偵測，版本不符時回覆 409 與目前資料。\n\n處理方式依資料決定：標籤可以合併，計數應傳送「加一」而非結果，文章內容則保留兩份讓使用者選擇。刪除要保存標記，否則其他裝置會把資料重新上傳。\n\nconnectivity_plus 只表示裝置連到 Wi-Fi 或行動網路，不代表能連上網際網路或你的伺服器。它適合當作「可以試試看」的提示，實際結果仍以請求為準。',
    code: c`class Note {
  const Note({required this.version, required this.title, required this.content, required this.tags});
  final int version;
  final String title;
  final String content;
  final Set<String> tags;

  @override
  String toString() => 'v$version $title／$content／§{tags.join('+')}';
}

class Conflict {
  const Conflict(this.field, this.mine, this.theirs);
  final String field;
  final String mine;
  final String theirs;
  @override
  String toString() => '$field：我「$mine」／對方「$theirs」';
}

typedef MergeResult = ({Note note, List<Conflict> conflicts});

MergeResult merge({required Note base, required Note mine, required Note theirs}) {
  final conflicts = <Conflict>[];
  String pick(String field, String Function(Note) read) {
    final (b, m, t) = (read(base), read(mine), read(theirs));
    if (m == t || t == b) return m; // 相同，或只有我改過
    if (m == b) return t; // 只有對方改過
    conflicts.add(Conflict(field, m, t));
    return t; // 先採用伺服器內容，等待使用者選擇
  }

  // 標籤：保留雙方新增的，移除任一方刪除的
  final removed = {...base.tags.difference(mine.tags), ...base.tags.difference(theirs.tags)};
  return (
    note: Note(
      version: theirs.version,
      title: pick('標題', (note) => note.title),
      content: pick('內容', (note) => note.content),
      tags: {...mine.tags, ...theirs.tags}.difference(removed),
    ),
    conflicts: conflicts,
  );
}

class Server {
  Server(this.current);
  Note current;

  // 版本相同才能更新；否則回傳目前資料（HTTP 409）
  Note? update(Note note, {required int expected}) {
    if (current.version != expected) return current;
    current = Note(version: expected + 1, title: note.title, content: note.content, tags: note.tags);
    return null;
  }
}

void main() {
  const base = Note(version: 1, title: 'Dart', content: '草稿', tags: {'語言', '待辦'});
  final server = Server(base);

  // 平板先更新：改標題、完成待辦
  server.update(const Note(version: 1, title: 'Dart 筆記', content: '草稿', tags: {'語言'}), expected: 1);

  // 手機離線修改：改內容、加標籤
  const mine = Note(version: 1, title: 'Dart', content: '完整內容', tags: {'語言', '待辦', '重要'});
  final latest = server.update(mine, expected: 1);
  print('版本不符，伺服器目前 $latest');
  final merged = merge(base: base, mine: mine, theirs: latest!);
  print('合併：§{merged.note}，衝突 §{merged.conflicts.length}');
  server.update(merged.note, expected: merged.note.version);
  print('已儲存：§{server.current}');

  // 兩邊都改了內容
  const other = Note(version: 2, title: 'Dart', content: '平板版本', tags: {'語言'});
  final conflict = merge(base: base, mine: mine, theirs: other);
  print('需要選擇：§{conflict.conflicts.single}');
}`,
    out: '版本不符，伺服器目前 v2 Dart 筆記／草稿／語言\n合併：v2 Dart 筆記／完整內容／語言+重要，衝突 0\n已儲存：v3 Dart 筆記／完整內容／語言+重要\n需要選擇：內容：我「完整內容」／對方「平板版本」',
    walk: ['標題與內容分別由不同裝置修改，可以自動合併。', '「待辦」由平板刪除，因此合併後不會再出現。', '沒有 base 就無法分辨是新增還是刪除，本機必須保存上次同步的版本。', 'connectivity_plus 的 onConnectivityChanged 可用來觸發同步，但仍要處理請求失敗。'],
    traps: [['以手機時間決定誰比較新', '使用者可能調整時間。使用伺服器的版本號。'], ['Connectivity 回傳 wifi 就顯示「已連線」', '可能需要登入 Wi-Fi 或伺服器故障。以實際請求結果為準。']],
    task: ['寫 T resolve<T>(T base, T mine, T theirs, T Function(T mine, T theirs) choose)：mine 等於 theirs 或 theirs 等於 base 時回傳 mine；mine 等於 base 時回傳 theirs；否則回傳 choose(mine, theirs)。', c`T resolve<T>(T base, T mine, T theirs, T Function(T mine, T theirs) choose) {
  if (mine == theirs || theirs == base) return mine;
  if (mine == base) return theirs;
  return choose(mine, theirs);
}`, ['if (mine == theirs || theirs == base) return mine', 'if (mine == base) return theirs', 'return choose(mine, theirs)'], '只有兩邊都改過且結果不同，才需要選擇。'],
    starter: "T resolve<T>(T base, T mine, T theirs, T Function(T mine, T theirs) choose) {\n  // TODO：比較三個版本\n  throw UnimplementedError();\n}\n",
    quiz: ['三方合併為什麼需要 base？', ['才能知道每一邊改了哪些內容', '可以節省空間', '伺服器規定', '用來排序'], 0, '只看兩個結果，無法分辨誰修改、誰維持原樣。']
  },
  'data-project': {
    why: '這個專案製作離線優先的課程筆記：新增與修改立即保存在 SQLite，標示同步狀態，恢復連線後送出，並能處理伺服器拒絕的內容。\n\n資料流保持單向：畫面呼叫 repository 寫入資料庫，資料庫改變後通知畫面重新讀取；同步程式也只更新資料庫。畫面不直接使用網路結果，因此離線與連線的行為相同。\n\n同步只允許一個同時執行；執行期間又有新的修改時，完成後再執行一次，避免遺漏。送出後要確認筆記期間沒有再被修改，才能標示為已同步，這裡以 revision 判斷。\n\n驗收情境：離線新增、送出途中再修改、伺服器拒絕、App 關閉後重開。接下來可加入從伺服器取得更新、衝突合併、刪除標記與背景同步。',
    code: c`import 'package:material_ui/material_ui.dart';
import 'package:sqlite3/sqlite3.dart';

enum SyncStatus { pending, synced, rejected }

typedef Note = ({int id, String content, int revision, SyncStatus status});

class NoteRepository extends ChangeNotifier {
  NoteRepository(this._db) {
    _db.execute('CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, content TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL)');
  }
  final Database _db;

  List<Note> all() => [
    for (final row in _db.select('SELECT * FROM notes ORDER BY id'))
      (id: row['id'] as int, content: row['content'] as String, revision: row['revision'] as int, status: SyncStatus.values.byName(row['status'] as String)),
  ];

  void add(String content) => _write('INSERT INTO notes (content, status) VALUES (?, ?)', [content, SyncStatus.pending.name]);

  void edit(int id, String content) =>
      _write('UPDATE notes SET content = ?, revision = revision + 1, status = ? WHERE id = ?', [content, SyncStatus.pending.name, id]);

  // 送出期間又被修改時，revision 不同，不會誤標為已同步
  void finish(Note sent, SyncStatus status) =>
      _write('UPDATE notes SET status = ? WHERE id = ? AND revision = ?', [status.name, sent.id, sent.revision]);

  void _write(String sql, List<Object?> values) {
    _db.execute(sql, values);
    notifyListeners();
  }
}

class SyncService {
  SyncService(this._notes, this._send);
  final NoteRepository _notes;
  final Future<bool> Function(Note note) _send;
  final ValueNotifier<String> message = ValueNotifier('');
  bool _running = false;
  bool _again = false;

  Future<void> run() async {
    if (_running) {
      _again = true; // 完成後再檢查一次
      return;
    }
    _running = true;
    try {
      do {
        _again = false;
        message.value = '同步中…';
        for (final note in _notes.all().where((note) => note.status == .pending)) {
          _notes.finish(note, await _send(note) ? .synced : .rejected);
        }
      } while (_again);
      message.value = '';
    } on Exception {
      message.value = '目前離線，稍後會自動同步';
    } finally {
      _running = false;
    }
  }
}

class FakeApi {
  bool online = false;
  Future<bool> send(Note note) async {
    await Future<void>.delayed(const Duration(seconds: 2));
    if (!online) throw Exception('離線');
    return !note.content.contains('測試禁用詞');
  }
}

void main() {
  final api = FakeApi();
  final notes = NoteRepository(sqlite3.openInMemory()); // 正式專案使用檔案
  runApp(MaterialApp(home: NotesPage(notes: notes, sync: SyncService(notes, api.send), api: api)));
}

class NotesPage extends StatefulWidget {
  const NotesPage({super.key, required this.notes, required this.sync, required this.api});
  final NoteRepository notes;
  final SyncService sync;
  final FakeApi api;
  @override
  State<NotesPage> createState() => _NotesPageState();
}

class _NotesPageState extends State<NotesPage> {
  final _input = TextEditingController();

  @override
  void dispose() {
    _input.dispose();
    super.dispose();
  }

  void _add() {
    final content = _input.text.trim();
    if (content.isEmpty) return;
    widget.notes.add(content); // 先保存在本機
    _input.clear();
    widget.sync.run();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListenableBuilder(
      listenable: Listenable.merge([widget.notes, widget.sync.message]),
      builder: (context, _) => Column(
        children: [
          TextField(controller: _input, onSubmitted: (_) => _add(), decoration: const InputDecoration(labelText: '新增筆記')),
          if (widget.sync.message.value.isNotEmpty) Text(widget.sync.message.value),
          for (final note in widget.notes.all())
            ListTile(
              key: ValueKey(note.id),
              title: Text(note.content),
              subtitle: Text(switch (note.status) { .pending => '尚未同步', .synced => '已同步', .rejected => '伺服器拒絕，請修改內容' }),
              onTap: () {
                widget.notes.edit(note.id, '§{note.content}（已編輯）');
                widget.sync.run();
              },
            ),
          TextButton(
            onPressed: () {
              widget.api.online = true;
              widget.sync.run();
            },
            child: const Text('恢復連線'),
          ),
        ],
      ),
    ),
  );
}`,
    out: '新增筆記\n恢復連線\n▶ 在「新增筆記」輸入「Dart」並送出\n新增筆記\n同步中…\nDart\n尚未同步\n恢復連線\n▶ 等待 2 秒\n新增筆記\n目前離線，稍後會自動同步\nDart\n尚未同步\n恢復連線\n▶ 按「恢復連線」\n新增筆記\n同步中…\nDart\n尚未同步\n恢復連線\n▶ 按「Dart」\n新增筆記\n同步中…\nDart（已編輯）\n尚未同步\n恢復連線\n▶ 等待 1 秒\n（畫面不變）\n▶ 等待 2 秒\n新增筆記\nDart（已編輯）\n已同步\n恢復連線\n▶ 在「新增筆記」輸入「測試禁用詞」並送出\n新增筆記\n同步中…\nDart（已編輯）\n已同步\n測試禁用詞\n尚未同步\n恢復連線\n▶ 等待 2 秒\n新增筆記\nDart（已編輯）\n已同步\n測試禁用詞\n伺服器拒絕，請修改內容\n恢復連線',
    walk: ['離線時筆記立即出現，並標示尚未同步。', '送出途中又修改內容，第一次完成後仍維持「尚未同步」，再送出新內容後才標示完成。', '被拒絕的筆記保留在畫面，使用者可以修改後再送。', '同步程式只更新資料庫，畫面透過通知自動更新。'],
    traps: [['每次儲存都直接啟動一個同步，兩個同時送出相同資料', '以 _running 限制一個，並以 _again 記錄需要再執行。'], ['送出成功就標示已同步，忽略期間的新修改', '比對 revision 後才更新狀態。']],
    task: ['寫 String statusLabel(SyncStatus status)：以 switch 表達式，pending 為「尚未同步」，synced 為「已同步」，rejected 為「需要修改」，使用點縮寫。', c`String statusLabel(SyncStatus status) => switch (status) {
  .pending => '尚未同步',
  .synced => '已同步',
  .rejected => '需要修改',
};`, ['switch (status)', ".pending => '尚未同步'", ".synced => '已同步'", ".rejected => '需要修改'"], 'enum 的 switch 會檢查是否列出所有狀態。'],
    quiz: ['離線優先 App 的畫面應從哪裡讀取資料？', ['本機資料庫', '每次都從伺服器', '通知內容', 'assets'], 0, '同步程式更新本機資料，畫面只需要關注一個來源。']
  }
};
