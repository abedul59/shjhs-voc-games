import { code as c } from '../code.js';

export default {
  'cli-project': {
    why: '製作類似 grep 的文字搜尋工具：接收關鍵字與檔案，列出符合的行與行號，並支援 -i 忽略大小寫。CLI 的品質來自細節：結果寫到 stdout、錯誤寫到 stderr，成功回傳 0，失敗回傳非 0，如此才能與其他指令以管線串接。\n\n架構上把工作分成三塊：解析參數、執行搜尋、輸出。搜尋函式接收 impl BufRead 與 impl Write，而不是直接開檔與 println!，測試時就能用記憶體中的文字取代檔案。逐行讀取可處理大檔案，不必整個載入。',
    code: c`use std::{io::{self, BufRead, Cursor, Write}, process::ExitCode};

#[derive(Debug, PartialEq)]
struct Config {
    pattern: String,
    ignore_case: bool,
}

fn parse_args(args: impl IntoIterator<Item = String>) -> Result<Config, String> {
    let (mut pattern, mut ignore_case) = (None, false);
    for arg in args {
        match arg.as_str() {
            "-i" => ignore_case = true,
            flag if flag.starts_with('-') => return Err(format!("unknown option {flag}")),
            _ if pattern.is_none() => pattern = Some(arg),
            _ => return Err(format!("unexpected argument {arg:?}")),
        }
    }
    let pattern = pattern.filter(|p| !p.is_empty()).ok_or("usage: search [-i] PATTERN")?;
    Ok(Config { pattern, ignore_case })
}

fn search(config: &Config, input: impl BufRead, mut out: impl Write) -> io::Result<usize> {
    let normalize = |text: &str| if config.ignore_case { text.to_lowercase() } else { text.into() };
    let pattern = normalize(&config.pattern);
    let mut found = 0;
    for (index, line) in input.lines().enumerate() {
        let line = line?;
        if normalize(&line).contains(&pattern) {
            writeln!(out, "{}: {line}", index + 1)?;
            found += 1;
        }
    }
    Ok(found)
}

fn main() -> ExitCode {
    let args = ["-i", "rust"].map(String::from);
    let input = Cursor::new("Learn Rust\nLearn Go\nrust book\n");
    let result = parse_args(args).and_then(|config| {
        search(&config, input, io::stdout().lock()).map_err(|error| error.to_string())
    });
    match result {
        Ok(found) => {
            println!("{found} matches");
            ExitCode::from(u8::from(found == 0))
        }
        Err(message) => {
            eprintln!("search: {message}");
            ExitCode::from(2)
        }
    }
}`,
    out: '1: Learn Rust\n3: rust book\n2 matches',
    walk: ['實際使用時，把 args 換成 std::env::args().skip(1)，input 換成檔案或 stdin 的 BufReader。', 'stdout().lock() 只鎖一次，輸出大量內容時明顯較快。', '離開碼仿照 grep：0 有找到、1 沒找到、2 發生錯誤。', '下一步：支援多個檔案、遞迴目錄，以及 regex 套件的正規表示式。'],
    traps: [['用 fs::read_to_string 載入整個檔案', '數 GB 的紀錄檔會耗盡記憶體。以 BufReader 逐行處理。'], ['錯誤訊息用 println!', '會混進管線的資料中。改用 eprintln!。']],
    task: ['寫 count_lines(input: impl BufRead) -> io::Result<usize>：計算非空白行的數量，讀取錯誤要傳回。', c`fn count_lines(input: impl BufRead) -> io::Result<usize> {
    let mut count = 0;
    for line in input.lines() {
        if !line?.trim().is_empty() {
            count += 1;
        }
    }
    Ok(count)
}`, ['input: impl BufRead', 'input.lines()', 'line?', 'is_empty()'], '每一行都是 Result，要用 ? 取出。'],
    taskPre: 'use std::io::{self, BufRead};',
    quiz: ['CLI 的錯誤訊息為什麼應寫到 stderr？', ['顏色不同', '避免混入管線傳遞的正常資料', '速度較快', 'Rust 的規定'], 1, '使用者把 stdout 轉存檔案時，仍能在畫面看到錯誤。'],
    test: { cases: ['一般與忽略大小寫搜尋，行號應正確。', '空輸入、沒有結果，以及最後一行沒有換行。', '未知選項、缺少關鍵字、非 UTF-8 內容都要回報錯誤。'], code: c`use std::io::{self, BufRead, Cursor, Write};

fn parse_args<'a>(args: &[&'a str]) -> Result<(&'a str, bool), String> {
    match args {
        ["-i", pattern] | [pattern, "-i"] => Ok((pattern, true)),
        [flag, ..] if flag.starts_with('-') => Err(format!("unknown option {flag}")),
        [pattern] => Ok((pattern, false)),
        _ => Err("usage: search [-i] PATTERN".into()),
    }
}

fn search(pattern: &str, ignore: bool, input: impl BufRead, out: &mut impl Write) -> io::Result<usize> {
    let fix = |text: &str| if ignore { text.to_lowercase() } else { text.to_string() };
    let (pattern, mut found) = (fix(pattern), 0);
    for (index, line) in input.lines().enumerate() {
        let line = line?;
        if fix(&line).contains(&pattern) {
            writeln!(out, "{}:{line}", index + 1)?;
            found += 1;
        }
    }
    Ok(found)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(pattern: &str, ignore: bool, text: &str) -> (usize, String) {
        let mut out = Vec::new();
        let found = search(pattern, ignore, Cursor::new(text), &mut out).unwrap();
        (found, String::from_utf8(out).unwrap())
    }

    #[test]
    fn finds_lines() {
        assert_eq!(run("rust", false, "Rust\nrust"), (1, "2:rust\n".into()));
        assert_eq!(run("rust", true, "Rust\nrust"), (2, "1:Rust\n2:rust\n".into()));
        assert_eq!(run("x", false, ""), (0, String::new()));
    }

    #[test]
    fn reports_bad_input() {
        assert_eq!(parse_args(&["-i", "go"]), Ok(("go", true)));
        assert!(parse_args(&["-z"]).unwrap_err().contains("-z"));
        assert!(parse_args(&[]).is_err());
        assert!(search("a", false, Cursor::new([0xff, b'\n']), &mut Vec::new()).is_err());
    }
}`, debug: '以 cargo run -- -i rust 執行，兩個連字號之後才是程式的參數。用 echo $? 檢查離開碼。管線接 head 時若出現 Broken pipe，代表下游已關閉，應把該錯誤視為正常結束。', quiz: ['search 接收 impl BufRead 的好處是什麼？', ['只能讀檔案', '檔案、標準輸入與測試文字都能使用同一份邏輯', '自動平行處理', '不會發生錯誤'], 1, '以能力而非具體型別設計參數，程式更容易測試。'] }
  },
  'api-project': {
    why: '以 Axum 建立學習紀錄服務：GET /health 檢查狀態、POST /records 新增、GET /records/{id} 查詢。Axum 的 handler 是一般 async 函式，參數型別決定如何取得資料：State 是共享狀態、Path 是路徑參數、Json 是請求內容。回傳型別只要實作 IntoResponse 即可。\n\n這個版本把資料放在記憶體，專注於 HTTP 邊界：輸入要驗證、狀態碼要正確（201 建立、404 找不到、422 內容不合法）、錯誤採一致的 JSON 格式。Router 可以不開連接埠就直接測試，速度快又穩定。',
    code: c`use axum::{Json, Router, body::Body, extract::{Path, State}, http::{Request, StatusCode}, routing::{get, post}};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::sync::{Arc, Mutex};
use tower::ServiceExt;

#[derive(Clone, Serialize)]
struct Record {
    id: usize,
    title: String,
    minutes: u32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct NewRecord {
    title: String,
    minutes: u32,
}

type Store = Arc<Mutex<Vec<Record>>>;
type ApiError = (StatusCode, Json<Value>);

async fn create(State(store): State<Store>, Json(input): Json<NewRecord>) -> Result<(StatusCode, Json<Record>), ApiError> {
    let title = input.title.trim();
    if title.is_empty() || !(1..=1440).contains(&input.minutes) {
        return Err((StatusCode::UNPROCESSABLE_ENTITY, Json(json!({"error": "invalid record"}))));
    }
    let mut records = store.lock().unwrap();
    let record = Record { id: records.len() + 1, title: title.into(), minutes: input.minutes };
    records.push(record.clone());
    Ok((StatusCode::CREATED, Json(record)))
}

async fn find(State(store): State<Store>, Path(id): Path<usize>) -> Result<Json<Record>, ApiError> {
    let records = store.lock().unwrap();
    let record = id.checked_sub(1).and_then(|index| records.get(index)).cloned();
    record.map(Json).ok_or((StatusCode::NOT_FOUND, Json(json!({"error": "not found"}))))
}

fn app(store: Store) -> Router {
    Router::new()
        .route("/health", get(|| async { "ok" }))
        .route("/records", post(create))
        .route("/records/{id}", get(find))
        .with_state(store)
}

#[tokio::main]
async fn main() {
    let app = app(Store::default());
    for (method, uri, body) in [
        ("GET", "/health", ""),
        ("POST", "/records", r#"{"title":"Rust","minutes":30}"#),
        ("POST", "/records", r#"{"title":" ","minutes":30}"#),
        ("GET", "/records/1", ""),
        ("GET", "/records/9", ""),
    ] {
        let request = Request::builder().method(method).uri(uri)
            .header("content-type", "application/json").body(Body::from(body)).unwrap();
        let response = app.clone().oneshot(request).await.unwrap();
        let status = response.status().as_u16();
        let bytes = axum::body::to_bytes(response.into_body(), 10_000).await.unwrap();
        println!("{status} {}", String::from_utf8_lossy(&bytes));
    }
}`,
    out: '200 ok\n201 {"id":1,"title":"Rust","minutes":30}\n422 {"error":"invalid record"}\n200 {"id":1,"title":"Rust","minutes":30}\n404 {"error":"not found"}',
    walk: ['Json<NewRecord> 解析失敗時，Axum 會自動回傳 4xx，handler 不會執行。', 'deny_unknown_fields 拒絕拼錯或多餘的欄位。', '鎖的 guard 沒有跨越 await，因此可以使用標準庫的 Mutex。', '正式啟動：let listener = tokio::net::TcpListener::bind("127.0.0.1:3000").await?; axum::serve(listener, app).await?;'],
    traps: [['handler 出錯時 unwrap()', '連線直接中斷，使用者看不到原因。回傳 Result 與狀態碼。'], ['每個 handler 自行決定錯誤格式', '前端難以處理。統一定義一個錯誤型別。']],
    task: ['寫 handler health() -> Json<Value>，回傳 {"status":"ok"}，並寫 routes() -> Router 將它掛在 GET /health。', c`async fn health() -> Json<Value> {
    Json(json!({ "status": "ok" }))
}

fn routes() -> Router {
    Router::new().route("/health", get(health))
}`, ['async fn health()', 'Json(json!(', '.route("/health", get(health))'], 'get(health) 只接受 GET，其他方法會自動回傳 405。'],
    taskPre: 'use axum::{Json, Router, routing::get}; use serde_json::{Value, json};',
    quiz: ['新增資料成功時，最合適的狀態碼是什麼？', ['200', '201', '204', '302'], 1, '201 Created 表示已建立新資源。'],
    test: { cases: ['新增後應能以編號查到相同內容。', '1 與 1440 分鐘為允許範圍的兩端。', '空標題、錯誤 JSON、不存在的編號與錯誤方法應得到正確狀態碼。'], code: c`use axum::{Json, Router, body::Body, extract::{Path, State}, http::{Request, StatusCode}, routing::{get, post}};
use serde::{Deserialize, Serialize};
use std::sync::{Arc, Mutex};
use tower::ServiceExt;

#[derive(Clone, Serialize, Deserialize)]
struct Record {
    title: String,
    minutes: u32,
}
type Store = Arc<Mutex<Vec<Record>>>;

async fn create(State(store): State<Store>, Json(record): Json<Record>) -> StatusCode {
    if record.title.trim().is_empty() || !(1..=1440).contains(&record.minutes) {
        return StatusCode::UNPROCESSABLE_ENTITY;
    }
    store.lock().unwrap().push(record);
    StatusCode::CREATED
}

async fn find(State(store): State<Store>, Path(index): Path<usize>) -> Result<Json<Record>, StatusCode> {
    store.lock().unwrap().get(index).cloned().map(Json).ok_or(StatusCode::NOT_FOUND)
}

fn app() -> Router {
    Router::new().route("/records", post(create)).route("/records/{id}", get(find)).with_state(Store::default())
}

async fn send(app: &Router, method: &str, uri: &str, body: &str) -> (u16, String) {
    let request = Request::builder().method(method).uri(uri).header("content-type", "application/json");
    let response = app.clone().oneshot(request.body(Body::from(body.to_string())).unwrap()).await.unwrap();
    let status = response.status().as_u16();
    let bytes = axum::body::to_bytes(response.into_body(), 10_000).await.unwrap();
    (status, String::from_utf8(bytes.to_vec()).unwrap())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn creates_then_reads() {
        let app = app();
        for minutes in [1, 1440] {
            let body = format!(r#"{{"title":"Rust","minutes":{minutes}}}"#);
            assert_eq!(send(&app, "POST", "/records", &body).await.0, 201);
        }
        let (status, body) = send(&app, "GET", "/records/1", "").await;
        assert_eq!((status, body.as_str()), (200, r#"{"title":"Rust","minutes":1440}"#));
    }

    #[tokio::test]
    async fn rejects_bad_requests() {
        let app = app();
        for (method, uri, body, want) in [
            ("POST", "/records", r#"{"title":"","minutes":5}"#, 422),
            ("POST", "/records", r#"{"title":"a","minutes":1441}"#, 422),
            ("POST", "/records", "{oops", 400),
            ("GET", "/records/0", "", 404),
            ("GET", "/records/abc", "", 400),
            ("DELETE", "/records", "", 405),
        ] {
            assert_eq!(send(&app, method, uri, body).await.0, want, "{method} {uri} {body}");
        }
    }
}`, debug: 'the trait Handler is not implemented 的錯誤很難懂，加上 #[axum::debug_handler] 就會指出真正問題，常見是 Json 不在最後一個參數，或回傳型別未實作 IntoResponse。收到 415 則是缺少 content-type: application/json。', quiz: ['使用 oneshot 測試 Router 的優點是什麼？', ['會自動部署', '不需開啟連接埠，仍完整經過路由與解析', '跳過驗證', '只能測 GET'], 1, '測試彼此獨立，也不會遇到連接埠衝突。'] }
  },
  'wasm-project': {
    why: 'WebAssembly 讓 Rust 在瀏覽器中執行，適合計算量大的工作或重用既有的 Rust 邏輯；一般的畫面操作用 JavaScript 即可。wasm-bindgen 負責兩邊的型別轉換：數值直接傳遞，字串與陣列則需複製，因此應減少來回次數，一次傳一批資料。\n\n設計建議是把核心邏輯寫成純 Rust 函式，只在外層用 #[wasm_bindgen] 包裝。這樣可以用一般 cargo test 測試核心，不必啟動瀏覽器。回傳 Result<T, JsError> 時，錯誤會在 JavaScript 端變成例外。以 wasm-pack build --target web 產生可直接匯入的套件。',
    code: c`use wasm_bindgen::prelude::*;

#[derive(Debug, PartialEq)]
pub struct Plan {
    pub days: u32,
    pub last_day: u32,
}

/// 純 Rust 核心：可直接以 cargo test 測試。
pub fn plan(total_minutes: u32, per_day: u32) -> Result<Plan, String> {
    if per_day == 0 {
        return Err("每日分鐘數必須大於 0".into());
    }
    let days = total_minutes.div_ceil(per_day);
    let last_day = if days == 0 { 0 } else { total_minutes - (days - 1) * per_day };
    Ok(Plan { days, last_day })
}

/// JavaScript 看到的介面，只負責轉換型別。
#[wasm_bindgen(js_name = studyDays)]
pub fn study_days(total_minutes: u32, per_day: u32) -> Result<u32, JsError> {
    plan(total_minutes, per_day).map(|p| p.days).map_err(|message| JsError::new(&message))
}

#[wasm_bindgen(js_name = sumMinutes)]
pub fn sum_minutes(values: &[u32]) -> u64 {
    values.iter().map(|&v| u64::from(v)).sum()
}

fn main() {
    println!("{:?}", plan(100, 30));
    println!("{:?}", plan(60, 0));
    println!("{}", sum_minutes(&[30, 45]));
}

// 建置：wasm-pack build --target web
// 網頁：
//   import init, { studyDays } from './pkg/planner.js';
//   await init();
//   try { output.textContent = studyDays(100, 30); }
//   catch (error) { output.textContent = error.message; }`,
    out: 'Ok(Plan { days: 4, last_day: 10 })\nErr("每日分鐘數必須大於 0")\n75',
    walk: ['plan 不依賴瀏覽器，因此可以在任何環境測試。', 'js_name 讓 JavaScript 端維持小駝峰命名。', '&[u32] 對應 Uint32Array，u64 則會變成 BigInt。', '實際專案把函式放在 lib.rs，並在 Cargo.toml 設定 crate-type = ["cdylib", "rlib"]。'],
    traps: [['在 JavaScript 迴圈中呼叫 WASM 上萬次', '來回成本可能超過計算本身。一次傳入整個陣列。'], ['忘記先 await init()', '模組尚未載入就呼叫會出錯。初始化完成後再啟用按鈕。']],
    task: ['寫匯出函式 progress_percent（JavaScript 名稱 progressPercent），參數 done、total 皆為 u32，回傳 f64；total 為 0 時回傳 0。', c`#[wasm_bindgen(js_name = progressPercent)]
pub fn progress_percent(done: u32, total: u32) -> f64 {
    if total == 0 {
        return 0.0;
    }
    f64::from(done) / f64::from(total) * 100.0
}`, ['#[wasm_bindgen(js_name = progressPercent)]', 'pub fn progress_percent', 'total == 0'], '屬性寫在函式上方，函式必須是 pub。'],
    taskPre: 'use wasm_bindgen::prelude::*;',
    starter: c`// TODO：加上匯出屬性
fn progress_percent(done: u32, total: u32) -> f64 {
    // TODO：在這裡完成
}`,
    quiz: ['為什麼要把核心邏輯與 #[wasm_bindgen] 包裝分開？', ['縮短檔案', '核心可用一般 cargo test 測試並重複使用', '瀏覽器規定', '避免使用 unsafe'], 1, '包裝層越薄，需要在瀏覽器驗證的部分就越少。'],
    test: { cases: ['100 分鐘、每日 30 分鐘應需 4 天，最後一天 10 分鐘。', '剛好整除時最後一天為完整分鐘數；總數為 0 時需 0 天。', '每日 0 分鐘應回傳錯誤；u32 最大值不可溢位。'], code: c`#[derive(Debug, PartialEq)]
pub struct Plan {
    pub days: u32,
    pub last_day: u32,
}

pub fn plan(total: u32, per_day: u32) -> Result<Plan, &'static str> {
    if per_day == 0 {
        return Err("per_day must be positive");
    }
    let days = total.div_ceil(per_day);
    let last_day = if days == 0 { 0 } else { total - (days - 1) * per_day };
    Ok(Plan { days, last_day })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn plans_study_days() {
        for (total, per_day, days, last_day) in
            [(100, 30, 4, 10), (90, 30, 3, 30), (0, 30, 0, 0), (1, 30, 1, 1), (u32::MAX, 1, u32::MAX, 1)]
        {
            assert_eq!(plan(total, per_day), Ok(Plan { days, last_day }), "{total}/{per_day}");
        }
    }

    #[test]
    fn rejects_zero_per_day() {
        assert!(plan(10, 0).is_err());
        let plan = plan(u32::MAX, 2).unwrap();
        assert_eq!((plan.days - 1) as u64 * 2 + plan.last_day as u64, u32::MAX as u64);
    }
}`, debug: '主控台只顯示 unreachable executed，通常是 Rust panic；加入 console_error_panic_hook 就能看到訊息與行號。瀏覽器回報 MIME 類型錯誤時，確認伺服器以 application/wasm 提供檔案，且不能用 file:// 直接開啟。', quiz: ['Rust 端的 u64 傳到 JavaScript 會變成什麼？', ['Number', 'BigInt', 'String', 'Date'], 1, 'Number 只能精確表示到 2^53，因此使用 BigInt。'] }
  },
  'serde-config': {
    why: 'Serde 以 derive 在編譯時產生序列化程式，同一個 struct 可搭配 JSON、TOML、YAML 等格式。常用屬性包括 rename_all 轉換命名慣例、default 提供預設、deny_unknown_fields 拒絕未知欄位、skip_serializing 避免輸出密碼。\n\n設定管理的重點是啟動時就完成載入、合併與驗證，錯誤立即停止，而不是用到時才發現。常見優先順序為：預設值、設定檔、環境變數。機密只由環境變數或秘密管理服務提供，並以自訂型別隱藏 Debug 輸出，避免寫入日誌。',
    code: c`use serde::{Deserialize, Serialize};
use std::fmt;

#[derive(Clone, Deserialize)]
#[serde(transparent)]
struct Secret(String);

impl fmt::Debug for Secret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("[hidden]")
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Config {
    #[serde(default = "default_port")]
    port: u16,
    database_url: String,
    api_key: Secret,
    #[serde(default)]
    level: Level,
}

#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Level {
    #[default]
    Info,
    Debug,
}

fn default_port() -> u16 {
    3000
}

fn load(json: &str, env: impl Fn(&str) -> Option<String>) -> Result<Config, String> {
    let mut config: Config = serde_json::from_str(json).map_err(|e| format!("config: {e}"))?;
    if let Some(port) = env("PORT") {
        config.port = port.parse().map_err(|_| format!("PORT: invalid value {port:?}"))?;
    }
    if !config.database_url.starts_with("postgres://") {
        return Err("databaseUrl must start with postgres://".into());
    }
    Ok(config)
}

fn main() {
    let json = r#"{"databaseUrl":"postgres://db/app","apiKey":"s3cret"}"#;
    let config = load(json, |_| None).unwrap();
    println!("{config:?} {}", config.api_key.0.len());
    println!("{}", load(json, |_| Some("8080".into())).unwrap().port);
    println!("{}", load(json, |_| Some("abc".into())).unwrap_err());
    println!("{}", load(r#"{"databseUrl":"x"}"#, |_| None).unwrap_err());
    println!("{}", serde_json::to_string(&[Level::Info, Level::Debug]).unwrap());
}`,
    out: 'Config { port: 3000, database_url: "postgres://db/app", api_key: [hidden], level: Info } 6\n8080\nPORT: invalid value "abc"\nconfig: unknown field `databseUrl`, expected one of `port`, `databaseUrl`, `apiKey`, `level` at line 1 column 13\n["info","debug"]',
    walk: ['Secret 自訂 Debug，因此整個 Config 印出來也不會洩漏金鑰。', 'default 與 default = "函式" 讓欄位可以省略。', 'deny_unknown_fields 抓出拼錯的 databseUrl，並列出可用名稱。', '環境變數以閉包傳入，測試不必修改真正的環境；正式使用 |k| std::env::var(k).ok()。'],
    traps: [['用 println!("{config:?}") 記錄設定而未保護機密', '金鑰會留在日誌。機密欄位使用專屬型別。'], ['在各處隨時讀取 env::var', '錯誤延後發生且難以測試。啟動時集中載入一次。']],
    task: ['定義可反序列化的 struct Course：欄位 title: String、study_hours: u32（JSON 為 studyHours，省略時為 0），拒絕未知欄位。', c`#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Course {
    title: String,
    #[serde(default)]
    study_hours: u32,
}`, ['Deserialize', 'rename_all = "camelCase"', 'deny_unknown_fields', '#[serde(default)]'], '型別層級與欄位層級的屬性各自寫在上方。'],
    taskPre: 'use serde::Deserialize;',
    starter: c`// TODO：加上 derive 與兩個型別層級的 serde 屬性
struct Course {
    title: String,
    // TODO：加上欄位屬性，省略時為 0
    study_hours: u32,
}`,
    quiz: ['deny_unknown_fields 最能幫助發現什麼？', ['連線失敗', '欄位名稱拼錯', '型別太大', '密碼太短'], 1, '否則拼錯的欄位會被默默忽略，程式改用預設值。'],
    test: { cases: ['只提供必要欄位時，其餘採用預設值。', '環境變數應覆蓋檔案；連接埠上限 65535。', '缺少欄位、拼錯名稱、超出範圍都應清楚指出問題，且不洩漏金鑰。'], code: c`use serde::Deserialize;
use std::fmt;

#[derive(Deserialize)]
struct Secret(String);
impl fmt::Debug for Secret {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str("[hidden]")
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Config {
    #[serde(default = "default_port")]
    port: u16,
    api_key: Secret,
}
fn default_port() -> u16 {
    3000
}

fn load(json: &str, port: Option<&str>) -> Result<Config, String> {
    let mut config: Config = serde_json::from_str(json).map_err(|e| e.to_string())?;
    if let Some(port) = port {
        config.port = port.parse().map_err(|_| format!("PORT: invalid value {port:?}"))?;
    }
    Ok(config)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn applies_defaults_and_overrides() {
        assert_eq!(load(r#"{"apiKey":"k"}"#, None).unwrap().port, 3000);
        assert_eq!(load(r#"{"apiKey":"k","port":80}"#, None).unwrap().port, 80);
        assert_eq!(load(r#"{"apiKey":"k","port":80}"#, Some("65535")).unwrap().port, 65535);
    }

    #[test]
    fn explains_errors_without_leaking() {
        for (json, port, expected) in [
            ("{}", None, "missing field ´apiKey´"),
            (r#"{"apikey":"k"}"#, None, "unknown field ´apikey´"),
            (r#"{"apiKey":"k","port":70000}"#, None, "expected u16"),
            (r#"{"apiKey":"k"}"#, Some("65536"), "PORT"),
        ] {
            let error = load(json, port).unwrap_err();
            assert!(error.contains(expected), "{error}");
        }
        let config = load(r#"{"apiKey":"s3cret"}"#, None).unwrap();
        assert!(!format!("{config:?}").contains("s3cret"));
        assert_eq!(config.api_key.0, "s3cret");
    }
}`, debug: 'serde_json 的錯誤包含行與欄位置，對照原始檔即可。欄位總是預設值時，通常是命名慣例不同：暫時加上 deny_unknown_fields 就會現形。巢狀結構看不出位置時，可用 serde_path_to_error 套件顯示完整路徑。', quiz: ['為什麼要測試 Debug 輸出不含金鑰？', ['Debug 比較慢', '避免日後有人改用 derive(Debug) 而讓機密進入日誌', 'Serde 的要求', '減少檔案大小'], 1, '以測試固定安全性質，重構時就不會無意間破壞。'] }
  },
  'clap-cli': {
    why: 'Clap 以 struct 描述命令列介面，自動產生 --help、--version、型別轉換與錯誤訊息。/// 註解會變成說明文字，子命令用 enum 表示，搭配 match 就能確保每個子命令都有處理。\n\n好的 CLI 應做到：名稱與選項符合慣例、錯誤訊息指出如何修正、有破壞性的操作需要確認或 --yes、並提供機器可讀的 --json 輸出。測試分兩層：用 try_parse_from 測試參數解析，用一般函式測試實際邏輯；最後以 Cli::command().debug_assert() 檢查設定本身有無衝突。',
    code: c`use clap::{Parser, Subcommand, ValueEnum};

/// 管理學習課程
#[derive(Debug, Parser)]
#[command(name = "academy", version)]
struct Cli {
    /// 輸出格式
    #[arg(long, value_enum, default_value_t = Format::Text, global = true)]
    format: Format,
    #[command(subcommand)]
    command: Command,
}

#[derive(Debug, Clone, Copy, PartialEq, ValueEnum)]
enum Format {
    Text,
    Json,
}

#[derive(Debug, Subcommand)]
enum Command {
    /// 新增課程
    Add {
        title: String,
        /// 學習時數
        #[arg(short = 'H', long, default_value_t = 1, value_parser = clap::value_parser!(u32).range(1..=500))]
        hours: u32,
    },
    /// 刪除課程
    Remove {
        id: u32,
        #[arg(long)]
        yes: bool,
    },
}

fn run(cli: Cli) -> Result<String, String> {
    match (cli.command, cli.format) {
        (Command::Add { title, hours }, Format::Text) => Ok(format!("added {title} ({hours}h)")),
        (Command::Add { title, hours }, Format::Json) => {
            Ok(serde_json::json!({ "title": title, "hours": hours }).to_string())
        }
        (Command::Remove { id, yes: true }, _) => Ok(format!("removed {id}")),
        (Command::Remove { id, .. }, _) => Err(format!("add --yes to remove course {id}")),
    }
}

fn main() {
    for args in [
        vec!["academy", "add", "Rust", "-H", "40"],
        vec!["academy", "add", "Go", "--format", "json"],
        vec!["academy", "remove", "3"],
        vec!["academy", "add", "Rust", "--hours", "900"],
    ] {
        match Cli::try_parse_from(args) {
            Ok(cli) => println!("{:?}", run(cli)),
            Err(error) => println!("{:?}", error.kind()),
        }
    }
}`,
    out: 'Ok("added Rust (40h)")\nOk("{\\"hours\\":1,\\"title\\":\\"Go\\"}")\nErr("add --yes to remove course 3")\nValueValidation',
    walk: ['正式程式用 Cli::parse()，錯誤時自動印出說明並以代碼 2 結束。', 'range(1..=500) 讓範圍檢查成為介面的一部分，並出現在錯誤訊息。', 'global = true 讓 --format 可以寫在子命令之後。', '每個子命令是 enum 變體，新增後編譯器會提醒補上處理。'],
    traps: [['刪除指令直接執行', '打錯編號就無法挽回。要求 --yes 或互動確認。'], ['在 run 裡直接 println! 並 process::exit', '難以測試，也會跳過 Drop。回傳 Result，由 main 處理。']],
    task: ['定義 Clap 的 struct Args：位置參數 file: String，以及 -v / --verbose 布林選項。', c`#[derive(Debug, Parser)]
struct Args {
    file: String,
    #[arg(short, long)]
    verbose: bool,
}`, ['Parser', 'struct Args', '#[arg(short, long)]', 'verbose: bool'], '沒有 #[arg] 的欄位就是位置參數。'],
    taskPre: 'use clap::Parser;',
    quiz: ['try_parse_from 與 parse 的差別是什麼？', ['速度', '前者接收指定參數並回傳 Result，適合測試', '前者不檢查型別', '沒有差別'], 1, 'parse 失敗會直接結束程式，不適合在測試中使用。'],
    test: { cases: ['正確參數應解析成對應的子命令。', '未指定時使用預設值；時數 1 與 500 可接受。', '缺少參數、超出範圍、未知子命令應得到對應的錯誤種類。'], code: c`use clap::{Parser, Subcommand};

#[derive(Debug, Parser)]
struct Cli {
    #[command(subcommand)]
    command: Command,
}

#[derive(Debug, PartialEq, Subcommand)]
enum Command {
    Add {
        title: String,
        #[arg(long, default_value_t = 1, value_parser = clap::value_parser!(u32).range(1..=500))]
        hours: u32,
    },
}

fn parse(args: &[&str]) -> Result<Command, clap::error::ErrorKind> {
    Cli::try_parse_from([&["academy"], args].concat()).map(|cli| cli.command).map_err(|e| e.kind())
}

#[cfg(test)]
mod tests {
    use super::*;
    use clap::{CommandFactory, error::ErrorKind};

    #[test]
    fn definition_is_valid() {
        Cli::command().debug_assert();
    }

    #[test]
    fn parses_add() {
        let add = |hours| Ok(Command::Add { title: "Rust".into(), hours });
        assert_eq!(parse(&["add", "Rust"]), add(1));
        assert_eq!(parse(&["add", "Rust", "--hours", "500"]), add(500));
    }

    #[test]
    fn classifies_mistakes() {
        assert_eq!(parse(&["add"]), Err(ErrorKind::MissingRequiredArgument));
        assert_eq!(parse(&["add", "Rust", "--hours", "501"]), Err(ErrorKind::ValueValidation));
        assert_eq!(parse(&["drop"]), Err(ErrorKind::InvalidSubcommand));
        assert_eq!(parse(&["add", "--help"]), Err(ErrorKind::DisplayHelp));
    }
}`, debug: '短選項重複或參數名稱衝突只會在執行時 panic，debug_assert 測試能提早發現。負數被當成選項時，加上 allow_negative_numbers。端對端測試可用 assert_cmd 套件實際執行檔案並檢查離開碼。', quiz: ['為什麼 --help 在 try_parse_from 會得到 Err？', ['語法錯誤', 'Clap 以錯誤種類表示「應顯示說明並結束」', '說明不存在', '缺少參數'], 1, 'parse 會印出說明並以代碼 0 結束。'] }
  },
  'axum-web': {
    why: 'Axum 的 extractor 依參數由左至右從請求取出資料，其中會讀取內容（body）的只能有一個，而且必須放在最後，例如 Json。Query 解析網址參數、Path 解析路徑、HeaderMap 讀標頭。自訂 extractor 只要實作 FromRequestParts，就能把登入檢查寫成型別：handler 參數中有 User，就保證已通過驗證。\n\n共通行為用 middleware 處理，例如逾時、內容大小限制、追蹤與 CORS，順序由外而內，後加的 layer 在外層。錯誤則集中成一個 AppError 並實作 IntoResponse，handler 便能使用 ?，格式也保持一致。',
    code: c`use axum::{Json, Router, body::Body, extract::{FromRequestParts, Query}, http::{Request, StatusCode, request::Parts}, middleware::{self, Next}, response::{IntoResponse, Response}, routing::get};
use serde::Deserialize;
use serde_json::json;
use tower::ServiceExt;

enum AppError {
    Unauthorized,
    BadRequest(&'static str),
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, message) = match self {
            Self::Unauthorized => (StatusCode::UNAUTHORIZED, "login required"),
            Self::BadRequest(message) => (StatusCode::BAD_REQUEST, message),
        };
        (status, Json(json!({ "error": message }))).into_response()
    }
}

struct User(String);

impl<S: Send + Sync> FromRequestParts<S> for User {
    type Rejection = AppError;
    async fn from_request_parts(parts: &mut Parts, _: &S) -> Result<Self, AppError> {
        match parts.headers.get("authorization").and_then(|v| v.to_str().ok()) {
            Some("Bearer demo-token") => Ok(User("amy".into())),
            _ => Err(AppError::Unauthorized),
        }
    }
}

#[derive(Deserialize)]
struct Paging {
    #[serde(default)]
    page: u32,
    size: Option<u32>,
}

async fn list(User(name): User, Query(paging): Query<Paging>) -> Result<String, AppError> {
    let size = paging.size.unwrap_or(20);
    if !(1..=100).contains(&size) {
        return Err(AppError::BadRequest("size must be 1..=100"));
    }
    Ok(format!("{name} page={} size={size}", paging.page))
}

async fn add_header(request: Request<Body>, next: Next) -> Response {
    let mut response = next.run(request).await;
    response.headers_mut().insert("x-content-type-options", "nosniff".parse().unwrap());
    response
}

#[tokio::main]
async fn main() {
    let app = Router::new().route("/courses", get(list)).layer(middleware::from_fn(add_header));
    for (uri, token) in [
        ("/courses?page=2", "demo-token"),
        ("/courses?size=999", "demo-token"),
        ("/courses?page=x", "demo-token"),
        ("/courses", "wrong"),
    ] {
        let request = Request::get(uri).header("authorization", format!("Bearer {token}"));
        let response = app.clone().oneshot(request.body(Body::empty()).unwrap()).await.unwrap();
        let (status, safe) = (response.status().as_u16(), response.headers().contains_key("x-content-type-options"));
        let bytes = axum::body::to_bytes(response.into_body(), 1000).await.unwrap();
        println!("{status} {safe} {}", String::from_utf8_lossy(&bytes));
    }
}`,
    out: '200 true amy page=2 size=20\n400 true {"error":"size must be 1..=100"}\n400 true Failed to deserialize query string: page: invalid digit found in string\n401 true {"error":"login required"}',
    walk: ['handler 的參數含 User，未登入時根本不會執行到內容。', 'Query 解析失敗會自動回傳 400。', 'middleware 對成功與失敗的回應都會加上標頭。', '固定 token 只供示範，正式版本應查詢 session 或驗證簽章。'],
    traps: [['把 Json(body) 放在 Path 或 User 之前', '編譯錯誤，因為讀取內容者必須是最後一個參數。'], ['在每個 handler 開頭重複檢查登入', '容易漏掉一個。改用 extractor 或路由層的 middleware。']],
    task: ['為 enum AppError { NotFound, Internal } 實作 IntoResponse：分別回傳 404 "not found" 與 500 "internal error"。', c`impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        match self {
            Self::NotFound => (StatusCode::NOT_FOUND, "not found").into_response(),
            Self::Internal => (StatusCode::INTERNAL_SERVER_ERROR, "internal error").into_response(),
        }
    }
}`, ['impl IntoResponse for AppError', 'StatusCode::NOT_FOUND', 'StatusCode::INTERNAL_SERVER_ERROR', 'into_response()'], '（狀態碼, 內容）的元組可直接轉成回應。'],
    taskPre: 'use axum::{http::StatusCode, response::{IntoResponse, Response}}; enum AppError { NotFound, Internal }',
    quiz: ['把登入檢查做成 User extractor 有什麼優點？', ['不用驗證', '只要 handler 需要 User，型別就保證已驗證', '加快路由', '可省略 HTTPS'], 1, '忘記檢查會變成拿不到 User，而不是產生漏洞。'],
    test: { cases: ['帶有效 token 與分頁參數應成功。', 'size 為 1 與 100 可接受，省略時使用預設。', '沒有 token、錯誤 token、超出範圍應回傳一致的錯誤格式。'], code: c`use axum::{Json, Router, body::Body, extract::{FromRequestParts, Query}, http::{Request, StatusCode, request::Parts}, routing::get};
use serde::Deserialize;
use serde_json::{Value, json};
use tower::ServiceExt;

type Rejection = (StatusCode, Json<Value>);
fn reject(status: StatusCode, message: &str) -> Rejection {
    (status, Json(json!({ "error": message })))
}

struct User;
impl<S: Send + Sync> FromRequestParts<S> for User {
    type Rejection = Rejection;
    async fn from_request_parts(parts: &mut Parts, _: &S) -> Result<Self, Rejection> {
        let valid = parts.headers.get("authorization").is_some_and(|v| v == "Bearer good");
        valid.then_some(User).ok_or_else(|| reject(StatusCode::UNAUTHORIZED, "login required"))
    }
}

#[derive(Deserialize)]
struct Paging {
    size: Option<u32>,
}

async fn list(_: User, Query(paging): Query<Paging>) -> Result<Json<Value>, Rejection> {
    match paging.size.unwrap_or(20) {
        size @ 1..=100 => Ok(Json(json!({ "size": size }))),
        _ => Err(reject(StatusCode::BAD_REQUEST, "bad size")),
    }
}

async fn call(uri: &str, token: Option<&str>) -> (u16, Value) {
    let mut request = Request::get(uri);
    if let Some(token) = token {
        request = request.header("authorization", format!("Bearer {token}"));
    }
    let app = Router::new().route("/courses", get(list));
    let response = app.oneshot(request.body(Body::empty()).unwrap()).await.unwrap();
    let status = response.status().as_u16();
    let bytes = axum::body::to_bytes(response.into_body(), 1000).await.unwrap();
    (status, serde_json::from_slice(&bytes).unwrap())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn accepts_valid_requests() {
        for (uri, size) in [("/courses", 20), ("/courses?size=1", 1), ("/courses?size=100", 100)] {
            assert_eq!(call(uri, Some("good")).await, (200, json!({ "size": size })));
        }
    }

    #[tokio::test]
    async fn rejects_consistently() {
        let login = json!({ "error": "login required" });
        assert_eq!(call("/courses", None).await, (401, login.clone()));
        assert_eq!(call("/courses?size=0", Some("bad")).await, (401, login));
        assert_eq!(call("/courses?size=0", Some("good")).await, (400, json!({ "error": "bad size" })));
    }
}`, debug: 'handler 編譯不過時先加上 #[axum::debug_handler]。執行後 500 並顯示 Missing request extension，是忘了對應的 layer。中介層順序錯誤時，在每層進入與離開各記錄一次，就能看出實際巢狀順序。', quiz: ['未登入且 size 也錯誤時，為什麼應先回 401？', ['比較快', '不應向未授權者透露其他細節，extractor 也依順序執行', '400 不能與 401 並存', 'HTTP 沒有規定'], 1, 'User 排在第一個參數，因此先驗證身分。'] }
  },
  'sqlx-persistence': {
    why: 'SQLx 直接撰寫 SQL，並以 bind 傳入參數，因此沒有 SQL injection 風險。query_as 把結果對應到 struct；query! 巨集還能在編譯時連線資料庫檢查語法與型別。連線由 Pool 管理，在應用程式啟動時建立一次並共享。\n\n多個寫入必須一起成功時使用交易：pool.begin() 取得 Transaction，全部完成才 commit；中途以 ? 返回時，Transaction 被丟棄就自動回復。資料規則應由資料庫的 UNIQUE、CHECK、外鍵把關，程式再把違反條件的錯誤轉成領域錯誤。結構變更使用 migrations 目錄管理。',
    code: c`use sqlx::{FromRow, SqlitePool, sqlite::SqlitePoolOptions};

#[derive(Debug, FromRow)]
struct Account {
    name: String,
    points: i64,
}

#[derive(Debug, PartialEq)]
enum TransferError {
    NotEnough,
    UnknownAccount,
    Database(String),
}

impl From<sqlx::Error> for TransferError {
    fn from(error: sqlx::Error) -> Self {
        match error.as_database_error() {
            Some(db) if db.is_check_violation() => Self::NotEnough,
            _ => Self::Database(error.to_string()),
        }
    }
}

async fn change(tx: &mut sqlx::SqliteConnection, name: &str, delta: i64) -> Result<(), TransferError> {
    let result = sqlx::query("UPDATE accounts SET points = points + ? WHERE name = ?")
        .bind(delta).bind(name).execute(tx).await?;
    if result.rows_affected() == 1 { Ok(()) } else { Err(TransferError::UnknownAccount) }
}

async fn transfer(pool: &SqlitePool, from: &str, to: &str, points: i64) -> Result<(), TransferError> {
    let mut tx = pool.begin().await?;
    change(&mut tx, from, -points).await?;
    change(&mut tx, to, points).await?;
    tx.commit().await?;
    Ok(())
}

#[tokio::main]
async fn main() -> Result<(), sqlx::Error> {
    let pool = SqlitePoolOptions::new().max_connections(1).connect("sqlite::memory:").await?;
    sqlx::query("CREATE TABLE accounts (name TEXT PRIMARY KEY, points INTEGER NOT NULL CHECK (points >= 0))")
        .execute(&pool).await?;
    sqlx::query("INSERT INTO accounts VALUES ('amy', 100), ('bo', 0)").execute(&pool).await?;

    println!("{:?}", transfer(&pool, "amy", "bo", 30).await);
    println!("{:?}", transfer(&pool, "amy", "bo", 500).await);
    println!("{:?}", transfer(&pool, "amy", "nobody", 10).await);
    let accounts: Vec<Account> = sqlx::query_as("SELECT name, points FROM accounts ORDER BY name")
        .fetch_all(&pool).await?;
    for account in accounts {
        println!("{} {}", account.name, account.points);
    }
    Ok(())
}`,
    out: 'Ok(())\nErr(NotEnough)\nErr(UnknownAccount)\namy 70\nbo 30',
    walk: ['PostgreSQL 的參數寫成 $1、$2，並把型別換成 PgPool。', 'CHECK 約束保證點數不會變成負數，即使同時有多個請求。', '第三次轉給不存在的人，amy 已扣的 10 點隨著交易回復。', 'rows_affected 用來判斷是否真的更新到資料。', '記憶體資料庫限制一條連線，因為每條連線各有一份獨立資料。'],
    traps: [['以 format! 組出 SQL', '會造成注入漏洞。資料一律使用 bind。'], ['先查餘額、在程式中判斷，再更新', '兩個請求可能同時通過檢查。以約束或條件更新在資料庫內完成。']],
    task: ['寫 async fn find_points(pool: &SqlitePool, name: &str) -> Result<Option<i64>, sqlx::Error>：使用 query_scalar 與 fetch_optional。', c`async fn find_points(pool: &SqlitePool, name: &str) -> Result<Option<i64>, sqlx::Error> {
    sqlx::query_scalar("SELECT points FROM accounts WHERE name = ?")
        .bind(name)
        .fetch_optional(pool)
        .await
}`, ['query_scalar(', 'WHERE name = ?', '.bind(name)', 'fetch_optional(pool)'], 'fetch_optional 找不到時回傳 None，不是錯誤。'],
    taskPre: 'use sqlx::SqlitePool;',
    quiz: ['Transaction 尚未 commit 就因 ? 提早返回，會怎樣？', ['部分寫入保留', '自動回復所有變更', '自動提交', '連線永久鎖住'], 1, 'Transaction 在被丟棄時會進行 rollback。'],
    test: { cases: ['轉移後雙方點數正確，總和不變。', '剛好轉出全部點數應成功。', '餘額不足或對象不存在時，雙方都不可改變。'], code: c`use sqlx::{SqlitePool, sqlite::SqlitePoolOptions};

async fn transfer(pool: &SqlitePool, from: &str, to: &str, points: i64) -> Result<(), sqlx::Error> {
    let mut tx = pool.begin().await?;
    for (name, delta) in [(from, -points), (to, points)] {
        let done = sqlx::query("UPDATE accounts SET points = points + ? WHERE name = ?")
            .bind(delta).bind(name).execute(&mut *tx).await?;
        if done.rows_affected() != 1 {
            return Err(sqlx::Error::RowNotFound);
        }
    }
    tx.commit().await
}

async fn setup() -> SqlitePool {
    let pool = SqlitePoolOptions::new().max_connections(1).connect("sqlite::memory:").await.unwrap();
    sqlx::raw_sql("CREATE TABLE accounts (name TEXT PRIMARY KEY, points INTEGER CHECK (points >= 0));
        INSERT INTO accounts VALUES ('amy', 100), ('bo', 0);").execute(&pool).await.unwrap();
    pool
}

async fn points(pool: &SqlitePool) -> Vec<i64> {
    sqlx::query_scalar("SELECT points FROM accounts ORDER BY name").fetch_all(pool).await.unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn moves_points() {
        let pool = setup().await;
        transfer(&pool, "amy", "bo", 30).await.unwrap();
        assert_eq!(points(&pool).await, [70, 30]);
        transfer(&pool, "amy", "bo", 70).await.unwrap();
        assert_eq!(points(&pool).await, [0, 100]);
    }

    #[tokio::test]
    async fn failure_changes_nothing() {
        let pool = setup().await;
        assert!(transfer(&pool, "amy", "bo", 101).await.is_err());
        assert!(transfer(&pool, "amy", "x' OR '1'='1", 5).await.is_err());
        assert_eq!(points(&pool).await, [100, 0]);
    }
}`, debug: 'no such table 出現在記憶體資料庫時，多半是連線池開了第二條連線。PoolTimedOut 表示連線被長時間占用，檢查是否在交易中等待外部 API。查詢慢則先用 EXPLAIN 確認是否使用索引。', quiz: ['為什麼測試「失敗後資料不變」比只檢查 Err 更重要？', ['Err 不可靠', '證明交易真的回復，沒有留下只扣款的半成品', '速度較快', '資料庫規定'], 1, '只看錯誤，可能漏掉資料已被部分修改的問題。'] }
  },
  'auth-security': {
    why: '身分驗證確認「你是誰」，授權確認「你能不能做這件事」，兩者都要檢查。密碼必須以 Argon2 這類刻意緩慢的演算法加鹽雜湊，絕不可存明文或使用 SHA-256。登入失敗一律回傳相同訊息，避免讓人探測帳號是否存在。\n\nSession 編號應以安全亂數產生、設定期限，並放在 HttpOnly、Secure、SameSite 的 Cookie。授權要在伺服器檢查每一次請求，而且要檢查資源擁有者，不能只看角色；光是把按鈕隱藏並沒有保護作用。這類程式應優先使用成熟套件，不自行發明加密方式。',
    code: c`use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier, password_hash::{SaltString, rand_core::OsRng}};

fn hash_password(password: &str) -> Result<String, String> {
    if password.chars().count() < 8 {
        return Err("password is too short".into());
    }
    let salt = SaltString::generate(&mut OsRng);
    let hash = Argon2::default().hash_password(password.as_bytes(), &salt).map_err(|e| e.to_string())?;
    Ok(hash.to_string())
}

fn verify_password(password: &str, stored: &str) -> bool {
    PasswordHash::new(stored)
        .is_ok_and(|hash| Argon2::default().verify_password(password.as_bytes(), &hash).is_ok())
}

#[derive(Clone, Copy, PartialEq)]
enum Role {
    Student,
    Teacher,
}

struct User {
    id: u32,
    role: Role,
}

struct Note {
    owner_id: u32,
    shared: bool,
}

fn can_read(user: &User, note: &Note) -> bool {
    note.owner_id == user.id || (note.shared && user.role == Role::Teacher)
}

fn main() {
    let first = hash_password("correct horse").unwrap();
    let second = hash_password("correct horse").unwrap();
    println!("{} different={}", first.starts_with("$argon2id$"), first != second);
    println!("{} {}", verify_password("correct horse", &first), verify_password("wrong", &first));
    println!("{:?} {}", hash_password("short"), verify_password("x", "corrupted"));

    let note = Note { owner_id: 1, shared: false };
    let owner = User { id: 1, role: Role::Student };
    let teacher = User { id: 9, role: Role::Teacher };
    println!("{} {}", can_read(&owner, &note), can_read(&teacher, &note));
    println!("{}", can_read(&teacher, &Note { shared: true, ..note }));
}`,
    out: 'true different=true\ntrue false\nErr("password is too short") false\ntrue false\ntrue',
    walk: ['相同密碼每次的雜湊都不同，因為鹽是隨機的；鹽與參數都存在字串中。', '雜湊損壞時回傳 false，而不是 panic。', 'can_read 同時考慮擁有者、分享狀態與角色，預設為拒絕。', '雜湊很耗 CPU，在 async 服務中要用 spawn_blocking。', 'OsRng 需開啟套件功能：argon2 = { version = "0.5", features = ["std"] }。'],
    traps: [['以網址中的 user_id 決定可看誰的資料', '改個數字就能看到別人的內容。以登入 session 的使用者比對擁有者。'], ['回傳「此帳號不存在」', '攻擊者可藉此收集帳號。統一回傳「帳號或密碼錯誤」。']],
    task: ['寫 can_edit(user: &User, note: &Note) -> bool：只有擁有者，或角色為 Admin 的人可編輯。', c`fn can_edit(user: &User, note: &Note) -> bool {
    note.owner_id == user.id || user.role == Role::Admin
}`, ['note.owner_id == user.id', 'user.role == Role::Admin'], '明確列出允許的情況，其餘自然為 false。'],
    taskPre: '#[derive(PartialEq)] enum Role { Admin, Student } struct User { id: u32, role: Role } struct Note { owner_id: u32 }',
    quiz: ['為什麼不用 SHA-256 儲存密碼？', ['結果太長', '計算太快，容易被大量猜測', '不能驗證', 'Rust 不支援'], 1, 'Argon2 刻意耗用時間與記憶體，大幅提高猜測成本。'],
    test: { cases: ['正確密碼通過驗證，擁有者可讀取自己的筆記。', '剛好 8 個字的密碼；中文密碼以字數計算。', '錯誤密碼、損壞雜湊、非擁有者與未分享內容都必須拒絕。'], code: c`use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier, password_hash::{SaltString, rand_core::OsRng}};

fn hash_password(password: &str) -> Option<String> {
    if password.chars().count() < 8 {
        return None;
    }
    let salt = SaltString::generate(&mut OsRng);
    Some(Argon2::default().hash_password(password.as_bytes(), &salt).ok()?.to_string())
}

fn verify(password: &str, stored: &str) -> bool {
    PasswordHash::new(stored).is_ok_and(|h| Argon2::default().verify_password(password.as_bytes(), &h).is_ok())
}

fn can_read(user: u32, is_teacher: bool, owner: u32, shared: bool) -> bool {
    user == owner || (is_teacher && shared)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn verifies_passwords() {
        for password in ["12345678", "這是八個字的密碼"] {
            let hash = hash_password(password).unwrap();
            assert!(verify(password, &hash));
            assert!(!verify(&format!("{password} "), &hash));
            assert!(!hash.contains(password));
        }
        assert!(hash_password("1234567").is_none());
        assert!(!verify("12345678", ""));
    }

    #[test]
    fn permission_table() {
        for (user, teacher, owner, shared, want) in [
            (1, false, 1, false, true),
            (2, false, 1, true, false),
            (2, true, 1, false, false),
            (2, true, 1, true, true),
        ] {
            assert_eq!(can_read(user, teacher, owner, shared), want, "{user} {teacher} {owner} {shared}");
        }
    }
}`, debug: '正確密碼卻驗證失敗時，檢查資料庫欄位是否過短而截斷雜湊，以及輸入前後的空白。權限問題用表格列出「誰、對什麼、應否允許」，逐列寫成測試。日誌只記錄使用者編號與結果，絕不記錄密碼。', quiz: ['權限測試為什麼要包含許多「應拒絕」的案例？', ['湊數量', '漏洞通常是不該允許的操作被允許', '執行較快', '符合格式'], 1, '只測試允許的情況，即使永遠回傳 true 也會通過。'] }
  },
  'tracing-observability': {
    why: 'tracing 把日誌分成 event（某一刻發生的事）與 span（一段有開始和結束的工作）。在 span 內產生的事件會自動帶上它的欄位，例如 request_id，因此即使多個請求交錯，也能篩選出同一請求的完整過程，這在 async 程式中特別重要。\n\n內容應使用結構化欄位（course_id = 7），而不是拼成一段文字，日後才能查詢與統計。以 #[instrument] 可自動建立 span，但要用 skip 排除密碼與大型資料。函式庫只發出事件，由執行檔的 main 決定如何輸出，並用 RUST_LOG 控制各模組的層級。',
    code: c`use std::{io, sync::{Arc, Mutex}};
use tracing::{Instrument, debug, info, info_span, instrument, warn};
use tracing_subscriber::{EnvFilter, fmt::MakeWriter};

#[derive(Clone, Default)]
struct Buffer(Arc<Mutex<Vec<u8>>>);

impl io::Write for Buffer {
    fn write(&mut self, data: &[u8]) -> io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(data);
        Ok(data.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}
impl<'a> MakeWriter<'a> for Buffer {
    type Writer = Buffer;
    fn make_writer(&'a self) -> Buffer {
        self.clone()
    }
}

#[instrument(skip(password), fields(user_id))]
fn login(name: &str, password: &str) -> bool {
    debug!("checking password");
    let success = password == "demo";
    if success {
        tracing::Span::current().record("user_id", 7);
        info!("login succeeded");
    } else {
        warn!(reason = "bad password", "login failed");
    }
    success
}

#[tokio::main]
async fn main() {
    let buffer = Buffer::default();
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::new("info"))
        .with_writer(buffer.clone())
        .without_time()
        .with_target(false)
        .with_ansi(false)
        .init();

    async {
        login("amy", "demo");
        tokio::task::yield_now().await;
        login("amy", "guess");
    }
    .instrument(info_span!("request", id = "r-1"))
    .await;

    print!("{}", String::from_utf8_lossy(&buffer.0.lock().unwrap()));
}`,
    out: ' INFO request{id="r-1"}:login{name="amy" user_id=7}: login succeeded\n WARN request{id="r-1"}:login{name="amy"}: login failed reason="bad password"',
    walk: ['每行都帶有 request{id="r-1"}，即使中間經過 await 也不會遺失。', 'skip(password) 確保密碼不會出現在紀錄中。', 'debug 事件因層級設為 info 而未輸出。', '一般程式不需要 Buffer，直接 tracing_subscriber::fmt().init()；這裡用它在畫面上展示結果。'],
    traps: [['在 async 函式中 let _guard = span.enter(); 並跨越 await', '其他任務的事件會被歸到錯誤的 span。使用 .instrument(span)。'], ['#[instrument] 未加 skip', '所有參數以 Debug 格式記錄，可能洩漏機密。']],
    task: ['寫 save(course_id: u32, body: &str)：以 #[instrument] 建立 span 並略過 body，記錄 info 事件 "saved" 與欄位 bytes。', c`#[instrument(skip(body))]
fn save(course_id: u32, body: &str) {
    info!(bytes = body.len(), "saved");
}`, ['#[instrument(skip(body))]', 'info!(', 'bytes = body.len()', '"saved"'], '欄位寫在訊息之前，course_id 會自動成為 span 欄位。'],
    taskPre: 'use tracing::{info, instrument};',
    starter: c`// TODO：加上屬性，建立 span 並略過 body
fn save(course_id: u32, body: &str) {
    // TODO：記錄 info 事件
}`,
    quiz: ['為什麼要使用 course_id = 7 這種欄位，而不是 "course 7 saved"？', ['較短', '可以精確篩選與統計', '不佔空間', '避免錯字'], 1, '結構化資料不需要用文字比對來擷取數值。'],
    test: { cases: ['成功登入應記錄事件，並帶有請求編號。', '低於設定層級的事件不應輸出。', '輸出中不可包含密碼；巢狀 span 的欄位都要保留。'], code: c`use std::{io, sync::{Arc, Mutex}};
use tracing::{debug, info, info_span, instrument};
use tracing_subscriber::fmt::MakeWriter;

#[derive(Clone, Default)]
struct Buffer(Arc<Mutex<Vec<u8>>>);
impl io::Write for Buffer {
    fn write(&mut self, data: &[u8]) -> io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(data);
        Ok(data.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}
impl<'a> MakeWriter<'a> for Buffer {
    type Writer = Buffer;
    fn make_writer(&'a self) -> Buffer {
        self.clone()
    }
}

#[instrument(skip(password))]
fn login(user: &str, password: &str) {
    debug!("not visible at info level");
    info!(length = password.len(), "login checked");
}

fn capture(work: impl FnOnce()) -> String {
    let buffer = Buffer::default();
    let subscriber = tracing_subscriber::fmt().json().with_writer(buffer.clone()).finish();
    tracing::subscriber::with_default(subscriber, work);
    String::from_utf8(buffer.0.lock().unwrap().clone()).unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    #[test]
    fn records_context_without_secrets() {
        let output = capture(|| info_span!("request", id = "r-1").in_scope(|| login("amy", "s3cret")));
        assert_eq!(output.lines().count(), 1, "debug must be filtered: {output}");
        assert!(!output.contains("s3cret"));
        let event: Value = serde_json::from_str(&output).unwrap();
        assert_eq!(event["fields"]["message"], "login checked");
        assert_eq!(event["fields"]["length"], 6);
        assert_eq!(event["spans"][0]["id"], "r-1");
        assert_eq!(event["spans"][1]["user"], "amy");
    }
}`, debug: '完全沒有輸出時，確認 main 有初始化 subscriber，且 RUST_LOG 沒有過濾掉。語法範例：RUST_LOG=info,academy::db=debug 只提高單一模組。欄位沒有值，則檢查 record 使用的名稱是否先在 fields 宣告。', quiz: ['測試時用 with_default 而不是 init 的原因是什麼？', ['輸出較美觀', '只在目前範圍生效，測試之間不互相影響', '效能較好', 'init 已移除'], 1, 'init 設定全域 subscriber，整個程式只能呼叫一次。'] }
  },
  'resilient-client': {
    why: '呼叫外部服務時，失敗是常態。基本保護有四項：每次請求設定逾時、只對暫時性錯誤重試、以指數退避並加上隨機抖動、限制總次數或總時間。4xx 代表請求本身有誤，重試也不會成功；429 與 5xx 才適合重試，429 若附 Retry-After 就應遵守。\n\n只有冪等的操作能安全重試：GET 可以，新增訂單則可能重複，需搭配冪等鍵。連續失敗時可用斷路器暫停呼叫，避免拖垮彼此。建議把重試策略寫成純函式，與 HTTP 套件（例如 reqwest）分開，測試就不需要網路。',
    code: c`use std::{future::Future, time::Duration};
use tokio::time::{Instant, sleep, timeout};

#[derive(Debug, Clone, PartialEq)]
enum CallError {
    Status(u16),
    RateLimited { wait: Duration },
    Timeout,
}

struct Policy {
    attempts: u32,
    base: Duration,
    max: Duration,
    per_call: Duration,
}

impl Policy {
    fn delay(&self, attempt: u32, error: &CallError) -> Option<Duration> {
        if attempt >= self.attempts {
            return None;
        }
        match error {
            CallError::RateLimited { wait } => Some(*wait),
            CallError::Timeout | CallError::Status(500..=599) => {
                Some(self.base.saturating_mul(2_u32.saturating_pow(attempt - 1)).min(self.max))
            }
            CallError::Status(_) => None,
        }
    }

    async fn run<T, F>(&self, mut call: impl FnMut(u32) -> F) -> Result<T, CallError>
    where
        F: Future<Output = Result<T, CallError>>,
    {
        let mut attempt = 1;
        loop {
            let result = timeout(self.per_call, call(attempt)).await.unwrap_or(Err(CallError::Timeout));
            let error = match result {
                Ok(value) => return Ok(value),
                Err(error) => error,
            };
            let Some(delay) = self.delay(attempt, &error) else {
                return Err(error);
            };
            println!("attempt {attempt}: {error:?}, wait {delay:?}");
            sleep(delay).await;
            attempt += 1;
        }
    }
}

#[tokio::main(flavor = "current_thread", start_paused = true)]
async fn main() {
    let policy = Policy {
        attempts: 4,
        base: Duration::from_millis(100),
        max: Duration::from_secs(1),
        per_call: Duration::from_secs(2),
    };
    let started = Instant::now();
    let result = policy.run(|attempt| async move {
        match attempt {
            1 => Err(CallError::Status(503)),
            2 => std::future::pending().await,
            3 => Err(CallError::RateLimited { wait: Duration::from_secs(5) }),
            _ => Ok("data"),
        }
    }).await;
    println!("{result:?} after {:?}", started.elapsed());
    println!("{:?}", policy.run(|_| async { Err::<(), _>(CallError::Status(404)) }).await);
}`,
    out: 'attempt 1: Status(503), wait 100ms\nattempt 2: Timeout, wait 200ms\nattempt 3: RateLimited { wait: 5s }, wait 5s\nOk("data") after 7.3s\nErr(Status(404))',
    walk: ['第二次呼叫永遠不回應，由 per_call 逾時中止。', '第三次遵守伺服器指定的 5 秒。', '404 不重試，立即回傳。', 'start_paused 使用虛擬時間，實際執行不到一秒。', '正式版本應在 delay 乘上隨機比例，避免所有用戶端同時重試。'],
    traps: [['對所有錯誤都重試', '404、401 重試只是浪費時間。依錯誤種類決定。'], ['重試建立訂單的 POST', '可能重複扣款。附上冪等鍵，或不要自動重試。']],
    task: ['寫 backoff(attempt: u32) -> Duration：第 1 次 100ms，之後每次加倍，上限 5 秒，任何輸入都不可溢位。', c`fn backoff(attempt: u32) -> Duration {
    let factor = 2_u32.saturating_pow(attempt.saturating_sub(1));
    Duration::from_millis(100).saturating_mul(factor).min(Duration::from_secs(5))
}`, ['saturating_pow(', 'saturating_mul(', '.min(Duration::from_secs(5))'], '使用 saturating 系列方法，再以 min 限制上限。'],
    quiz: ['為什麼退避時間要加入隨機抖動？', ['讓程式更快', '避免大量用戶端在同一刻重試，再次壓垮服務', '隱藏錯誤', '符合 HTTP 規範'], 1, '抖動把重試分散到不同時間。'],
    test: { cases: ['兩次 503 後成功，應共呼叫 3 次並等待 300 毫秒。', '剛好用完次數；退避時間達到上限後不再增加。', '4xx 只呼叫一次；沒有回應時應在期限內結束。'], code: c`use std::{cell::Cell, future::Future, time::Duration};
use tokio::time::{Instant, sleep, timeout};

const fn ms(n: u64) -> Duration {
    Duration::from_millis(n)
}

async fn retry<T, F>(attempts: u32, mut call: impl FnMut(u32) -> F) -> Result<T, u16>
where
    F: Future<Output = Result<T, u16>>,
{
    let mut attempt = 1;
    loop {
        match timeout(ms(1000), call(attempt)).await.unwrap_or(Err(504)) {
            Err(500..=599) if attempt < attempts => {
                sleep(ms(100).saturating_mul(2_u32.saturating_pow(attempt - 1)).min(ms(400))).await;
                attempt += 1;
            }
            result => return result,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn run(attempts: u32, script: &[u16]) -> (Result<(), u16>, usize, Duration) {
        let (calls, started) = (Cell::new(0), Instant::now());
        let result = retry(attempts, |_| {
            let status = script[calls.get().min(script.len() - 1)];
            calls.set(calls.get() + 1);
            async move {
                match status {
                    0 => std::future::pending().await,
                    200 => Ok(()),
                    code => Err(code),
                }
            }
        }).await;
        (result, calls.get(), started.elapsed())
    }

    #[tokio::test(start_paused = true)]
    async fn retries_temporary_errors() {
        assert_eq!(run(5, &[503, 503, 200]).await, (Ok(()), 3, ms(300)));
        assert_eq!(run(5, &[500]).await, (Err(500), 5, ms(100 + 200 + 400 + 400)));
    }

    #[tokio::test(start_paused = true)]
    async fn stops_when_retry_is_useless() {
        assert_eq!(run(5, &[404]).await, (Err(404), 1, ms(0)));
        assert_eq!(run(2, &[0]).await, (Err(504), 2, ms(2100)));
    }
}`, debug: '記錄每次嘗試的編號、狀態、等待時間與同一個請求編號，才能看出總延遲來自哪裡。總時間遠超預期時，把「單次逾時 × 次數 + 所有等待」算一遍，通常要再加上整體期限。', quiz: ['為什麼測試能精確比對 1100 毫秒？', ['電腦很快', '虛擬時間只會因計時器前進，不受執行速度影響', '有四捨五入', '重試沒有等待'], 1, 'start_paused 讓時間完全由測試控制。'] }
  },
  'worker-pipeline': {
    why: '背景工作管線由三部分組成：接收工作的佇列、固定數量的 worker、以及收集結果。關鍵設計是有界：佇列有容量上限，滿了就讓提交者等待或立即拒絕，才不會在尖峰時耗盡記憶體。\n\n優雅關閉的步驟是：停止接收新工作、處理完佇列中的項目、等待 worker 結束，並設定最長期限。只要丟棄所有 Sender，接收端取完剩餘資料後就會得到 None。單一工作失敗應記錄並繼續，不可拖垮整個 worker。若工作不能因重新啟動而遺失，記憶體佇列並不足夠，要改用資料庫或訊息佇列保存。',
    code: c`use std::{sync::Arc, time::Duration};
use tokio::{sync::{Mutex, mpsc}, task::JoinSet, time::{sleep, timeout}};

#[derive(Debug)]
struct Job {
    id: u32,
    text: String,
}

type Outcome = (u32, Result<usize, String>);

struct Pipeline {
    jobs: mpsc::Sender<Job>,
    workers: JoinSet<()>,
}

impl Pipeline {
    fn start(workers: usize, capacity: usize) -> (Self, mpsc::Receiver<Outcome>) {
        let (jobs, receiver) = mpsc::channel::<Job>(capacity);
        let (results, output) = mpsc::channel(capacity);
        let receiver = Arc::new(Mutex::new(receiver));
        let mut set = JoinSet::new();
        for _ in 0..workers {
            let (receiver, results) = (Arc::clone(&receiver), results.clone());
            set.spawn(async move {
                loop {
                    let next = receiver.lock().await.recv().await;
                    let Some(job) = next else { break };
                    let _ = results.send((job.id, process(&job).await)).await;
                }
            });
        }
        (Self { jobs, workers: set }, output)
    }

    fn submit(&self, id: u32, text: &str) -> Result<(), &'static str> {
        self.jobs.try_send(Job { id, text: text.into() }).map_err(|_| "queue is full")
    }

    async fn shutdown(self, limit: Duration) -> bool {
        drop(self.jobs);
        timeout(limit, self.workers.join_all()).await.is_ok()
    }
}

async fn process(job: &Job) -> Result<usize, String> {
    sleep(Duration::from_millis(5)).await;
    if job.text.is_empty() { Err("empty text".into()) } else { Ok(job.text.chars().count()) }
}

async fn collect(mut output: mpsc::Receiver<Outcome>) -> Vec<Outcome> {
    let mut results = Vec::new();
    while let Some(result) = output.recv().await {
        results.push(result);
    }
    results.sort_by_key(|(id, _)| *id);
    results
}

#[tokio::main(flavor = "current_thread")]
async fn main() {
    let (pipeline, output) = Pipeline::start(2, 3);
    for (id, text) in [(1, "hello"), (2, ""), (3, "學習"), (4, "too many")] {
        println!("submit {id}: {:?}", pipeline.submit(id, text));
    }
    let (clean, results) = tokio::join!(pipeline.shutdown(Duration::from_secs(1)), collect(output));
    println!("clean shutdown: {clean}\n{results:?}");
}`,
    out: 'submit 1: Ok(())\nsubmit 2: Ok(())\nsubmit 3: Ok(())\nsubmit 4: Err("queue is full")\nclean shutdown: true\n[(1, Ok(5)), (2, Err("empty text")), (3, Ok(2))]',
    walk: ['單一執行緒中，worker 要等到 await 才開始執行，因此第 4 個工作遇到佇列已滿，立即被拒絕。', '接收端由 Mutex 保護，worker 只在取工作的瞬間持有鎖。', '工作 2 失敗只產生一筆錯誤結果，其他工作不受影響。', 'shutdown 丟棄 Sender，worker 取完剩餘工作後自然結束。', '結果通道同樣有界，所以關閉時必須以 join! 同時收取結果；若先等關閉、之後才收取，通道塞滿時 worker 會卡住直到逾時，並遺失工作。'],
    traps: [['使用 unbounded channel 接收工作', '處理速度跟不上時會用盡記憶體。設定容量並決定滿載策略。'], ['關閉時直接 abort 所有 worker', '進行中的工作只完成一半。先停止接收，再等待收尾。']],
    task: ['寫 async fn worker(mut jobs: mpsc::Receiver<u32>) -> u32：處理到通道關閉為止，回傳所有數字總和。', c`async fn worker(mut jobs: mpsc::Receiver<u32>) -> u32 {
    let mut total = 0;
    while let Some(job) = jobs.recv().await {
        total += job;
    }
    total
}`, ['mut jobs: mpsc::Receiver<u32>', 'while let Some(job) = jobs.recv().await', 'total += job'], '所有 Sender 釋放且佇列清空後，recv 回傳 None。'],
    taskPre: 'use tokio::sync::mpsc;',
    quiz: ['丟棄最後一個 Sender 時，佇列中尚未處理的工作會怎樣？', ['立即消失', '仍可取出，取完後才得到 None', '自動重試', '造成 panic'], 1, '因此可以做到先停止接收、再處理完剩餘工作。'],
    test: { cases: ['全部工作都應處理一次，結果不遺漏。', '沒有工作時應能立即關閉；佇列剛好填滿。', '佇列已滿應拒絕；工作太久時關閉應逾時返回而非永遠等待。'], code: c`use std::time::Duration;
use tokio::{sync::mpsc, task::JoinHandle, time::{sleep, timeout}};

struct Pipeline {
    jobs: mpsc::Sender<u64>,
    worker: JoinHandle<Vec<u64>>,
}

impl Pipeline {
    fn start(capacity: usize) -> Self {
        let (jobs, mut receiver) = mpsc::channel(capacity);
        let worker = tokio::spawn(async move {
            let mut done = Vec::new();
            while let Some(ms) = receiver.recv().await {
                sleep(Duration::from_millis(ms)).await;
                done.push(ms);
            }
            done
        });
        Self { jobs, worker }
    }
    fn submit(&self, ms: u64) -> bool {
        self.jobs.try_send(ms).is_ok()
    }
    async fn shutdown(self, limit: Duration) -> Option<Vec<u64>> {
        drop(self.jobs);
        let abort = self.worker.abort_handle();
        let result = timeout(limit, self.worker).await;
        abort.abort();
        result.ok()?.ok()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn finishes_queued_jobs_before_stopping() {
        let pipeline = Pipeline::start(3);
        assert!([10, 20, 30].iter().all(|ms| pipeline.submit(*ms)));
        assert!(!pipeline.submit(40), "queue should be full");
        assert_eq!(pipeline.shutdown(Duration::from_secs(1)).await, Some(vec![10, 20, 30]));
        assert_eq!(Pipeline::start(1).shutdown(Duration::from_secs(1)).await, Some(vec![]));
    }

    #[tokio::test(start_paused = true)]
    async fn shutdown_has_a_deadline() {
        let pipeline = Pipeline::start(1);
        pipeline.submit(60_000);
        assert_eq!(pipeline.shutdown(Duration::from_secs(5)).await, None);
    }
}`, debug: '量測佇列長度、等待時間與處理時間三個數字：等待長而處理短，應增加 worker；處理時間本身變長，則是下游變慢。關閉卡住時，先找出是誰仍持有 Sender 的 clone。', quiz: ['佇列滿時立即拒絕，相較默默等待有何好處？', ['處理更多工作', '呼叫端能立刻得知過載，改為稍後重試或告知使用者', '不需要 worker', '避免錯誤'], 1, '明確的拒絕比不斷延長的等待更容易處理。'] }
  },
  'cache-service': {
    why: '快取用空間換時間，但帶來三個問題：資料過期、記憶體成長，以及擊穿——熱門項目過期瞬間，大量請求同時去查資料庫。對應做法是設定 TTL、限制項目數量，並讓同一個鍵同時只有一個人載入，其他人等待結果（single flight）。\n\n以 DashMap 或 Mutex<HashMap> 保存每個鍵的狀態，再以 tokio 的 OnceCell 或專屬鎖確保只載入一次。重要的是不可在持有整個 map 的鎖時執行 await，否則所有鍵都被卡住。正式專案可直接使用 moka 套件，本課自行實作以理解原理。',
    code: c`use std::{collections::HashMap, future::Future, sync::{Arc, Mutex, atomic::{AtomicU32, Ordering}}, time::Duration};
use tokio::{sync::OnceCell, time::{Instant, sleep}};

struct Entry {
    cell: Arc<OnceCell<String>>,
    created: Instant,
}

struct Cache {
    entries: Mutex<HashMap<String, Entry>>,
    ttl: Duration,
    capacity: usize,
}

impl Cache {
    fn new(ttl: Duration, capacity: usize) -> Self {
        Self { entries: Mutex::default(), ttl, capacity }
    }

    fn cell(&self, key: &str) -> Arc<OnceCell<String>> {
        let mut entries = self.entries.lock().unwrap();
        entries.retain(|_, entry| entry.created.elapsed() < self.ttl);
        if !entries.contains_key(key) && entries.len() >= self.capacity {
            let oldest = entries.iter().min_by_key(|(_, e)| e.created).map(|(k, _)| k.clone());
            oldest.and_then(|k| entries.remove(&k));
        }
        let entry = entries
            .entry(key.to_string())
            .or_insert_with(|| Entry { cell: Arc::default(), created: Instant::now() });
        Arc::clone(&entry.cell)
    }

    async fn get<F>(&self, key: &str, load: impl FnOnce() -> F) -> Result<String, String>
    where
        F: Future<Output = Result<String, String>>,
    {
        let cell = self.cell(key);
        cell.get_or_try_init(load).await.cloned()
    }
}

#[tokio::main(flavor = "current_thread", start_paused = true)]
async fn main() {
    let cache = Cache::new(Duration::from_secs(60), 100);
    let loads = AtomicU32::new(0);
    let load = || async {
        let n = loads.fetch_add(1, Ordering::Relaxed) + 1;
        sleep(Duration::from_millis(100)).await;
        Ok(format!("v{n}"))
    };
    let (a, b, c) = tokio::join!(cache.get("x", load), cache.get("x", load), cache.get("x", load));
    println!("{a:?} {b:?} {c:?} loads={}", loads.load(Ordering::Relaxed));
    sleep(Duration::from_secs(61)).await;
    println!("{:?}", cache.get("x", load).await);
    println!("{:?}", cache.get("bad", || async { Err("database down".into()) }).await);
    println!("{:?}", cache.get("bad", load).await);
}`,
    out: 'Ok("v1") Ok("v1") Ok("v1") loads=1\nOk("v2")\nErr("database down")\nOk("v3")',
    walk: ['三個同時請求共用一個 OnceCell，只載入一次。', 'cell() 在同步函式內取得並釋放鎖，載入期間不持有 map 的鎖。', '60 秒後項目過期，重新載入得到 v2。', 'get_or_try_init 失敗時不保存結果，下次會重試。', '這裡每次都掃描全部項目，資料量大時應改用 moka。'],
    traps: [['持有 map 的 Mutex 時 await 資料庫', '所有鍵都排隊等待，甚至死結。先取出該鍵的 cell 再放開鎖。'], ['把錯誤也快取相同的時間', '短暫故障會被放大。不快取錯誤，或只保留幾秒。']],
    task: ['寫 is_fresh(created: Instant, ttl: Duration, now: Instant) -> bool：未達 TTL 為 true，剛好到達即過期；now 早於 created 也視為新鮮。', c`fn is_fresh(created: Instant, ttl: Duration, now: Instant) -> bool {
    now.saturating_duration_since(created) < ttl
}`, ['now.saturating_duration_since(created)', '< ttl'], 'saturating 版本在時間倒退時得到 0，不會 panic。'],
    quiz: ['什麼是快取擊穿（stampede）？', ['快取太小', '熱門項目過期時，大量請求同時載入同一資料', '資料加密失敗', '鍵名重複'], 1, '讓同一個鍵只載入一次即可避免。'],
    test: { cases: ['第二次讀取應命中，不再載入。', '剛好到達 TTL 時應重新載入。', '同時 50 個請求只載入一次；載入失敗後可再次嘗試。'], code: c`use std::{collections::HashMap, sync::{Arc, Mutex, atomic::{AtomicU32, Ordering::SeqCst}}, time::Duration};
use tokio::{sync::OnceCell, task::JoinSet, time::{Instant, sleep}};

type Cell = Arc<OnceCell<u32>>;

struct Cache {
    entries: Mutex<HashMap<&'static str, (Instant, Cell)>>,
    ttl: Duration,
    loads: AtomicU32,
}

impl Cache {
    fn new(ttl: Duration) -> Self {
        Self { entries: Mutex::default(), ttl, loads: AtomicU32::new(0) }
    }
    fn cell(&self, key: &'static str) -> Cell {
        let mut entries = self.entries.lock().unwrap();
        let entry = entries.entry(key).or_insert_with(|| (Instant::now(), Cell::default()));
        if entry.0.elapsed() >= self.ttl {
            *entry = (Instant::now(), Cell::default());
        }
        entry.1.clone()
    }
    async fn get(&self, key: &'static str, fail: bool) -> Result<u32, ()> {
        self.cell(key).get_or_try_init(|| async {
            let n = self.loads.fetch_add(1, SeqCst) + 1;
            sleep(Duration::from_millis(10)).await;
            if fail { Err(()) } else { Ok(n) }
        }).await.copied()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn reloads_after_ttl() {
        let cache = Cache::new(Duration::from_secs(10));
        assert_eq!(cache.get("a", true).await, Err(()));
        assert_eq!(cache.get("a", false).await, Ok(2));
        assert_eq!(cache.get("a", false).await, Ok(2));
        sleep(Duration::from_secs(10)).await;
        assert_eq!(cache.get("a", false).await, Ok(3));
    }

    #[tokio::test(start_paused = true)]
    async fn loads_once_for_concurrent_requests() {
        let cache = Arc::new(Cache::new(Duration::from_secs(10)));
        let mut tasks = JoinSet::new();
        for _ in 0..50 {
            let cache = cache.clone();
            tasks.spawn(async move { cache.get("hot", false).await });
        }
        assert!(tasks.join_all().await.iter().all(|r| *r == Ok(1)));
        assert_eq!(cache.loads.load(SeqCst), 1);
    }
}`, debug: '記錄命中、未命中、載入次數與項目數。命中率低時，檢查鍵是否包含時間或亂數而每次不同。使用者看到別人的資料，則一定要檢查鍵是否漏掉使用者或權限範圍。', quiz: ['快取個人化資料時，鍵必須包含什麼？', ['目前時間', '使用者或權限範圍', '亂數', '伺服器名稱'], 1, '否則不同使用者可能拿到同一份內容，造成資料外洩。'] }
  },
  'rest-service': {
    why: '這個專案整合 Axum、SQLx、驗證與測試，完成可上線的 REST 服務。分層原則是：handler 只處理 HTTP，service 處理規則，repository 處理 SQL。小型服務可合併後兩層，但不要把 SQL 寫在 handler 裡。\n\n更新時要處理同時編輯：在資料加上 version 欄位，更新條件包含舊版本，影響 0 列就代表已被別人修改，回傳 409，稱為樂觀鎖。此外要有分頁上限、一致的錯誤格式、健康檢查與優雅關閉。內部錯誤只記錄在日誌，對外回傳簡短訊息。',
    code: c`use axum::{Json, Router, body::Body, extract::{Path, State}, http::{Request, StatusCode}, response::{IntoResponse, Response}, routing::{post, put}};
use serde::{Deserialize, Serialize};
use serde_json::json;
use sqlx::{FromRow, SqlitePool, sqlite::SqlitePoolOptions};
use tower::ServiceExt;

#[derive(Serialize, FromRow)]
struct Course {
    id: i64,
    title: String,
    version: i64,
}

#[derive(Deserialize)]
struct Create {
    title: String,
}
#[derive(Deserialize)]
struct Update {
    title: String,
    version: i64,
}

enum AppError {
    Invalid(&'static str),
    NotFound,
    Conflict,
    Internal(sqlx::Error),
}

impl From<sqlx::Error> for AppError {
    fn from(error: sqlx::Error) -> Self {
        match error.as_database_error() {
            Some(db) if db.is_unique_violation() => Self::Conflict,
            _ => Self::Internal(error),
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, code) = match self {
            Self::Invalid(code) => (StatusCode::UNPROCESSABLE_ENTITY, code),
            Self::NotFound => (StatusCode::NOT_FOUND, "not_found"),
            Self::Conflict => (StatusCode::CONFLICT, "conflict"),
            Self::Internal(error) => {
                eprintln!("database error: {error}");
                (StatusCode::INTERNAL_SERVER_ERROR, "internal")
            }
        };
        (status, Json(json!({ "error": code }))).into_response()
    }
}

fn valid_title(title: &str) -> Result<&str, AppError> {
    let title = title.trim();
    if (1..=80).contains(&title.chars().count()) { Ok(title) } else { Err(AppError::Invalid("invalid_title")) }
}

async fn create(State(pool): State<SqlitePool>, Json(input): Json<Create>) -> Result<(StatusCode, Json<Course>), AppError> {
    let course = sqlx::query_as("INSERT INTO courses (title) VALUES (?) RETURNING id, title, version")
        .bind(valid_title(&input.title)?).fetch_one(&pool).await?;
    Ok((StatusCode::CREATED, Json(course)))
}

async fn update(State(pool): State<SqlitePool>, Path(id): Path<i64>, Json(input): Json<Update>) -> Result<Json<Course>, AppError> {
    let updated = sqlx::query_as(
        "UPDATE courses SET title = ?, version = version + 1 WHERE id = ? AND version = ? RETURNING id, title, version",
    ).bind(valid_title(&input.title)?).bind(id).bind(input.version).fetch_optional(&pool).await?;
    if let Some(course) = updated {
        return Ok(Json(course));
    }
    let exists: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM courses WHERE id = ?)").bind(id).fetch_one(&pool).await?;
    Err(if exists { AppError::Conflict } else { AppError::NotFound })
}

#[tokio::main]
async fn main() -> Result<(), sqlx::Error> {
    let pool = SqlitePoolOptions::new().max_connections(1).connect("sqlite::memory:").await?;
    sqlx::query("CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT NOT NULL UNIQUE, version INTEGER NOT NULL DEFAULT 1)")
        .execute(&pool).await?;
    let app = Router::new().route("/courses", post(create)).route("/courses/{id}", put(update)).with_state(pool);
    for (method, uri, body) in [
        ("POST", "/courses", r#"{"title":"Rust"}"#),
        ("POST", "/courses", r#"{"title":"Rust"}"#),
        ("POST", "/courses", r#"{"title":"  "}"#),
        ("PUT", "/courses/1", r#"{"title":"Rust 2","version":1}"#),
        ("PUT", "/courses/1", r#"{"title":"Old","version":1}"#),
        ("PUT", "/courses/9", r#"{"title":"X","version":1}"#),
    ] {
        let request = Request::builder().method(method).uri(uri).header("content-type", "application/json");
        let response = app.clone().oneshot(request.body(Body::from(body)).unwrap()).await.unwrap();
        let status = response.status().as_u16();
        let bytes = axum::body::to_bytes(response.into_body(), 10_000).await.unwrap();
        println!("{status} {}", String::from_utf8_lossy(&bytes));
    }
    Ok(())
}`,
    out: '201 {"id":1,"title":"Rust","version":1}\n409 {"error":"conflict"}\n422 {"error":"invalid_title"}\n200 {"id":1,"title":"Rust 2","version":2}\n409 {"error":"conflict"}\n404 {"error":"not_found"}',
    walk: ['唯一性由資料庫保證，重複標題轉成 409。', '兩人同時以版本 1 更新，只有第一個成功，第二個得到 409，不會默默覆蓋。', 'Internal 只在日誌記錄細節，對外固定回傳 internal。', '上線前補上：逾時與大小限制、登入驗證、/health、with_graceful_shutdown。'],
    traps: [['把 sqlx 錯誤文字直接回給使用者', '可能洩漏資料表結構。對外使用固定代碼。'], ['更新時不檢查版本', '後送出的人會覆蓋前一人的修改。使用樂觀鎖。']],
    task: ['寫 status_for(error: &AppError) -> StatusCode：Invalid 為 422、NotFound 為 404、Conflict 為 409、Internal 為 500。', c`fn status_for(error: &AppError) -> StatusCode {
    match error {
        AppError::Invalid => StatusCode::UNPROCESSABLE_ENTITY,
        AppError::NotFound => StatusCode::NOT_FOUND,
        AppError::Conflict => StatusCode::CONFLICT,
        AppError::Internal => StatusCode::INTERNAL_SERVER_ERROR,
    }
}`, ['StatusCode::UNPROCESSABLE_ENTITY', 'StatusCode::NOT_FOUND', 'StatusCode::CONFLICT', 'StatusCode::INTERNAL_SERVER_ERROR'], '不要使用 _，新增錯誤種類時編譯器才會提醒。'],
    taskPre: 'use axum::http::StatusCode; enum AppError { Invalid, NotFound, Conflict, Internal }',
    quiz: ['樂觀鎖的 UPDATE 影響 0 列，但資料存在，代表什麼？', ['資料庫故障', '版本已被其他人更新', 'SQL 語法錯誤', '沒有權限'], 1, '應回傳 409，請使用者重新載入後再決定。'],
    test: { cases: ['建立後以正確版本更新，版本號應加 1。', '標題 80 字可接受，81 字拒絕。', '舊版本、重複標題、不存在的編號應得到 409、409、404，而且資料不變。'], code: c`use sqlx::{SqlitePool, sqlite::SqlitePoolOptions};

#[derive(Debug, PartialEq)]
enum AppError {
    Invalid,
    NotFound,
    Conflict,
    Internal,
}
impl From<sqlx::Error> for AppError {
    fn from(error: sqlx::Error) -> Self {
        let unique = error.as_database_error().is_some_and(|e| e.is_unique_violation());
        if unique { Self::Conflict } else { Self::Internal }
    }
}

fn valid(title: &str) -> Result<&str, AppError> {
    let title = title.trim();
    (1..=80).contains(&title.chars().count()).then_some(title).ok_or(AppError::Invalid)
}

async fn create(pool: &SqlitePool, title: &str) -> Result<i64, AppError> {
    Ok(sqlx::query_scalar("INSERT INTO courses (title) VALUES (?) RETURNING id").bind(valid(title)?).fetch_one(pool).await?)
}

async fn update(pool: &SqlitePool, id: i64, version: i64, title: &str) -> Result<i64, AppError> {
    let sql = "UPDATE courses SET title = ?, version = version + 1 WHERE id = ? AND version = ? RETURNING version";
    if let Some(v) = sqlx::query_scalar(sql).bind(valid(title)?).bind(id).bind(version).fetch_optional(pool).await? {
        return Ok(v);
    }
    let exists: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM courses WHERE id = ?)").bind(id).fetch_one(pool).await?;
    Err(if exists { AppError::Conflict } else { AppError::NotFound })
}

async fn setup() -> SqlitePool {
    let pool = SqlitePoolOptions::new().max_connections(1).connect("sqlite::memory:").await.unwrap();
    sqlx::query("CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT UNIQUE, version INTEGER DEFAULT 1)")
        .execute(&pool).await.unwrap();
    pool
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn detects_lost_updates() {
        let pool = setup().await;
        let id = create(&pool, " Rust ").await.unwrap();
        assert_eq!(update(&pool, id, 1, "First").await, Ok(2));
        assert_eq!(update(&pool, id, 1, "Second").await, Err(AppError::Conflict));
        assert_eq!(update(&pool, 99, 1, "Third").await, Err(AppError::NotFound));
        let title: String = sqlx::query_scalar("SELECT title FROM courses").fetch_one(&pool).await.unwrap();
        assert_eq!(title, "First");
    }

    #[tokio::test]
    async fn validates_and_keeps_titles_unique() {
        let pool = setup().await;
        assert!(create(&pool, &"字".repeat(80)).await.is_ok());
        assert_eq!(create(&pool, &"字".repeat(81)).await, Err(AppError::Invalid));
        assert_eq!(create(&pool, &"字".repeat(80)).await, Err(AppError::Conflict));
        pool.close().await;
        assert_eq!(create(&pool, "x").await, Err(AppError::Internal));
    }
}`, debug: '沿著請求路徑逐層確認：路由有沒有對到（404 或 405）、解析是否成功（400、415、422）、規則是否拒絕、SQL 是否如預期。每筆日誌帶上請求編號。偶發的資料覆蓋，多半是某條更新路徑漏了版本條件。', quiz: ['測試最後呼叫 pool.close() 的目的是什麼？', ['清除資料', '模擬資料庫無法使用，確認會轉成 Internal', '加快結束', '測試逾時'], 1, '失敗路徑也需要測試，而且不可洩漏內部細節。'] }
  },
  'wasm-app': {
    why: '這個專案把有狀態的 Rust 核心做成網頁應用。以 #[wasm_bindgen] 匯出 struct 後，JavaScript 可以建立物件並呼叫方法；物件的記憶體在 WASM 端，不再使用時要呼叫 free()，或由 FinalizationRegistry 協助回收。\n\n架構採用「單向資料流」：畫面送出動作，Rust 更新狀態，再回傳一份給畫面顯示的資料。多筆資料以 JSON 字串或 serde-wasm-bindgen 一次傳回，減少往返。狀態保存在 localStorage 時，讀取必須容忍損壞或舊版格式。檔案大小則以 release 模式、opt-level = "z" 與 wasm-opt 縮減。',
    code: c`use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Task {
    id: u32,
    title: String,
    done: bool,
}

#[wasm_bindgen]
#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Planner {
    next_id: u32,
    tasks: Vec<Task>,
}

#[wasm_bindgen]
impl Planner {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Planner {
        Planner::default()
    }

    /// 損壞或舊格式的資料會得到全新的狀態。
    pub fn load(json: &str) -> Planner {
        serde_json::from_str(json).unwrap_or_default()
    }

    pub fn add(&mut self, title: &str) -> bool {
        let title = title.trim();
        if title.is_empty() || title.chars().count() > 50 {
            return false;
        }
        self.next_id += 1;
        self.tasks.push(Task { id: self.next_id, title: title.into(), done: false });
        true
    }

    pub fn toggle(&mut self, id: u32) -> bool {
        let task = self.tasks.iter_mut().find(|task| task.id == id);
        task.map(|task| task.done = !task.done).is_some()
    }

    #[wasm_bindgen(getter)]
    pub fn percent(&self) -> u32 {
        let done = self.tasks.iter().filter(|task| task.done).count();
        (done * 100).checked_div(self.tasks.len()).unwrap_or(0) as u32
    }

    #[wasm_bindgen(js_name = toJson)]
    pub fn to_json(&self) -> String {
        serde_json::to_string(self).expect("planner is always serializable")
    }
}

fn main() {
    let mut planner = Planner::new();
    println!("{} {}", planner.add(" 所有權 "), planner.add("  "));
    planner.add("生命週期");
    println!("{} {}", planner.toggle(1), planner.toggle(99));
    println!("{}%", planner.percent());
    let saved = planner.to_json();
    println!("{saved}");
    println!("{} {}", Planner::load(&saved) == planner, Planner::load("broken").to_json());
}

// 網頁：
//   import init, { Planner } from './pkg/planner.js';
//   await init();
//   const planner = Planner.load(localStorage.getItem('planner') ?? '');
//   function render() {
//     const { tasks } = JSON.parse(planner.toJson());
//     list.replaceChildren(...tasks.map(taskRow)); // taskRow 以 textContent 顯示標題
//     localStorage.setItem('planner', planner.toJson());
//   }`,
    out: 'true false\ntrue false\n50%\n{"next_id":2,"tasks":[{"id":1,"title":"所有權","done":true},{"id":2,"title":"生命週期","done":false}]}\ntrue {"next_id":0,"tasks":[]}',
    walk: ['constructor 讓 JavaScript 可以寫 new Planner()。', 'load 永遠成功，因此損壞的 localStorage 不會讓網頁無法開啟。', 'percent 是 getter，JavaScript 以 planner.percent 讀取；沒有任務時為 0。', '畫面以 textContent 顯示標題，不可用 innerHTML 插入使用者文字。'],
    traps: [['每個欄位各呼叫一次 WASM 取得', '上百筆資料就產生上百次往返。一次傳回整份 JSON。'], ['物件用完後不處理', '頻繁建立時 WASM 記憶體會增加。長時間執行的頁面要呼叫 free()。']],
    task: ['為 Planner 寫方法 remove(&mut self, id: u32) -> bool：刪除指定任務，真的刪除才回傳 true（寫在 impl Planner 中）。', c`impl Planner {
    pub fn remove(&mut self, id: u32) -> bool {
        let before = self.tasks.len();
        self.tasks.retain(|task| task.id != id);
        self.tasks.len() < before
    }
}`, ['self.tasks.len()', 'retain(|task| task.id != id)', '< before'], '比較刪除前後的長度。'],
    taskPre: 'struct Task { id: u32 } struct Planner { tasks: Vec<Task> }',
    quiz: ['為什麼 next_id 要獨立保存，而不是用 tasks.len() + 1？', ['節省空間', '刪除後再新增，長度可能產生重複編號', 'Serde 的要求', '長度不準確'], 1, '刪除第 1 筆後，長度加 1 可能等於現有的編號。'],
    test: { cases: ['新增、完成、儲存再載入後狀態應相同。', '標題 50 字可接受；沒有任務時進度為 0。', '損壞 JSON 應得到可使用的空狀態；不存在的編號回傳 false。'], code: c`use serde::{Deserialize, Serialize};

#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
struct Planner {
    next_id: u32,
    tasks: Vec<(u32, String, bool)>,
}

impl Planner {
    fn load(json: &str) -> Self {
        serde_json::from_str(json).unwrap_or_default()
    }
    fn add(&mut self, title: &str) -> bool {
        let title = title.trim();
        let valid = (1..=50).contains(&title.chars().count());
        if valid {
            self.next_id += 1;
            self.tasks.push((self.next_id, title.into(), false));
        }
        valid
    }
    fn toggle(&mut self, id: u32) -> bool {
        self.tasks.iter_mut().find(|t| t.0 == id).map(|t| t.2 = !t.2).is_some()
    }
    fn percent(&self) -> usize {
        (self.tasks.iter().filter(|t| t.2).count() * 100).checked_div(self.tasks.len()).unwrap_or(0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn state_survives_reload() {
        let mut planner = Planner::default();
        assert_eq!(planner.percent(), 0);
        assert!(planner.add("a") && planner.add(&"字".repeat(50)));
        assert!(!planner.add(&"字".repeat(51)) && !planner.add(" "));
        assert!(planner.toggle(2) && !planner.toggle(3));
        assert_eq!(planner.percent(), 50);
        let copy = Planner::load(&serde_json::to_string(&planner).unwrap());
        assert_eq!(copy, planner);
    }

    #[test]
    fn broken_storage_is_usable() {
        for json in ["", "null", "{}", r#"{"next_id":"x","tasks":[]}"#] {
            let mut planner = Planner::load(json);
            assert_eq!(planner, Planner::default());
            assert!(planner.add("works"));
        }
    }
}`, debug: 'recursive use of an object detected 表示方法執行中又被呼叫，常見於回呼函式；先完成更新再通知畫面。null pointer passed to rust 則是物件已 free 卻仍被使用。檔案過大可用 twiggy 分析哪些函式佔最多空間。', quiz: ['從 localStorage 載入時，為什麼不能直接 unwrap？', ['JSON 太慢', '內容可能不存在、損壞或屬於舊版格式', 'WASM 不支援', '資料會加密'], 1, '使用者環境中的舊資料不受你控制，必須能安全復原。'] }
  },
  'production-capstone': {
    why: '總整專案把前面各課組成可交付的服務。正式環境的要求不只功能正確，還包括：設定在啟動時驗證、就緒與存活檢查分開、收到停止訊號能完成進行中的請求、日誌可追蹤，以及能重現的建置與可回復的部署。\n\n存活檢查（live）只回答「程序是否正常」，失敗會重啟；就緒檢查（ready）回答「能否接受流量」，資料庫斷線時應回 503 但不重啟。關閉流程依序為：標記未就緒、停止接收新連線、等待進行中的請求、釋放資源。交付以多階段容器映像、CI 檢查與資料庫 migration 組成，每一步都要有回復方法。',
    code: c`use axum::{Router, extract::State, http::StatusCode, routing::get};
use std::{sync::{Arc, atomic::{AtomicBool, Ordering}}, time::Duration};
use tokio::{io::{AsyncReadExt, AsyncWriteExt}, net::{TcpListener, TcpStream}, sync::oneshot, time::{sleep, timeout}};

#[derive(Clone)]
struct App {
    ready: Arc<AtomicBool>,
}

async fn ready(State(app): State<App>) -> StatusCode {
    if app.ready.load(Ordering::Relaxed) { StatusCode::OK } else { StatusCode::SERVICE_UNAVAILABLE }
}

async fn slow() -> &'static str {
    sleep(Duration::from_millis(150)).await;
    "finished"
}

fn router(app: App) -> Router {
    Router::new()
        .route("/live", get(|| async { "alive" }))
        .route("/ready", get(ready))
        .route("/slow", get(slow))
        .with_state(app)
}

async fn request(address: std::net::SocketAddr, path: &str) -> Option<String> {
    let mut stream = TcpStream::connect(address).await.ok()?;
    let text = format!("GET {path} HTTP/1.1\r\nhost: localhost\r\nconnection: close\r\n\r\n");
    stream.write_all(text.as_bytes()).await.ok()?;
    let mut response = String::new();
    stream.read_to_string(&mut response).await.ok()?;
    let (status, body) = (response.split(' ').nth(1)?, response.split("\r\n\r\n").nth(1)?);
    Some(format!("{status} {body}").trim().to_string())
}

#[tokio::main]
async fn main() -> std::io::Result<()> {
    let app = App { ready: Arc::new(AtomicBool::new(false)) };
    let listener = TcpListener::bind("127.0.0.1:0").await?;
    let address = listener.local_addr()?;
    let (stop, stopped) = oneshot::channel::<()>();
    let server = tokio::spawn(
        axum::serve(listener, router(app.clone())).with_graceful_shutdown(async { drop(stopped.await) }).into_future(),
    );

    println!("live {:?}", request(address, "/live").await);
    println!("ready {:?}", request(address, "/ready").await);
    app.ready.store(true, Ordering::Relaxed);
    println!("ready {:?}", request(address, "/ready").await);

    let pending = tokio::spawn(async move { request(address, "/slow").await });
    sleep(Duration::from_millis(50)).await;
    app.ready.store(false, Ordering::Relaxed);
    stop.send(()).unwrap();
    println!("in-flight {:?}", pending.await.unwrap());
    println!("stopped {}", timeout(Duration::from_secs(5), server).await.is_ok());
    println!("after {:?}", request(address, "/live").await);
    Ok(())
}`,
    out: 'live Some("200 alive")\nready Some("503")\nready Some("200")\nin-flight Some("200 finished")\nstopped true\nafter None',
    walk: ['啟動完成前 live 正常但 ready 為 503，負載平衡器不會送流量進來。', '停止訊號發出後，進行中的 /slow 仍完整得到回應。', '正式環境把 oneshot 換成 tokio::signal：同時等待 Ctrl+C 與 SIGTERM。', '交付清單：cargo fmt --check、clippy -D warnings、test、cargo audit，再以多階段 Dockerfile 建立非 root 的映像。'],
    traps: [['存活檢查去查詢資料庫', '資料庫短暫中斷會讓所有服務同時重啟，使情況更糟。資料庫只放在就緒檢查。'], ['部署新版時直接刪除舊欄位', '新舊版本會同時執行。先新增、再搬移、下一版才移除。']],
    task: ['寫 async fn shutdown_signal()：等待 Ctrl+C，完成後印出 "shutting down"；安裝失敗時以 expect 說明。', c`async fn shutdown_signal() {
    tokio::signal::ctrl_c().await.expect("failed to listen for Ctrl+C");
    println!("shutting down");
}`, ['tokio::signal::ctrl_c()', '.await', 'expect(', '"shutting down"'], '把這個函式交給 with_graceful_shutdown。'],
    quiz: ['資料庫短暫斷線時，/live 與 /ready 應各回傳什麼？', ['皆為 503', 'live 200、ready 503', 'live 503、ready 200', '皆為 200'], 1, '程序本身正常不需重啟，但暫時不應接收流量。'],
    test: { cases: ['就緒旗標切換後，/ready 應隨之改變。', '沒有進行中的請求時應立即關閉。', '關閉期間進行中的請求必須完成，之後的新連線則被拒絕。'], code: c`use std::{net::SocketAddr, time::Duration};
use axum::{Router, routing::get};
use tokio::{io::{AsyncReadExt, AsyncWriteExt}, net::{TcpListener, TcpStream}, sync::oneshot, task::JoinHandle, time::{sleep, timeout}};

async fn start() -> (SocketAddr, oneshot::Sender<()>, JoinHandle<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let app = Router::new().route("/live", get(|| async { "alive" })).route("/slow", get(|| async {
        sleep(Duration::from_millis(200)).await;
        "finished"
    }));
    let (stop, stopped) = oneshot::channel::<()>();
    let server = tokio::spawn(async move {
        axum::serve(listener, app).with_graceful_shutdown(async { drop(stopped.await) }).await.unwrap();
    });
    (address, stop, server)
}

async fn fetch(address: SocketAddr, path: &str) -> Option<String> {
    let mut stream = TcpStream::connect(address).await.ok()?;
    let request = format!("GET {path} HTTP/1.1\r\nhost: x\r\nconnection: close\r\n\r\n");
    stream.write_all(request.as_bytes()).await.ok()?;
    let mut text = String::new();
    stream.read_to_string(&mut text).await.ok()?;
    text.split("\r\n\r\n").nth(1).map(String::from)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn completes_requests_before_stopping() {
        let (address, stop, server) = start().await;
        let pending = tokio::spawn(async move { fetch(address, "/slow").await });
        sleep(Duration::from_millis(50)).await;
        stop.send(()).unwrap();
        assert_eq!(pending.await.unwrap().as_deref(), Some("finished"));
        timeout(Duration::from_secs(5), server).await.expect("shutdown is too slow").unwrap();
        assert_eq!(fetch(address, "/live").await, None);
    }

    #[tokio::test]
    async fn stops_quickly_when_idle() {
        let (address, stop, server) = start().await;
        assert_eq!(fetch(address, "/live").await.as_deref(), Some("alive"));
        stop.send(()).unwrap();
        assert!(timeout(Duration::from_secs(2), server).await.is_ok());
    }
}`, debug: '部署後異常先回復到上一版，再調查原因。依序查看：就緒狀態、錯誤率、延遲與最近的變更。容器被強制終止（離開碼 137）時，檢查是否收到 SIGTERM 卻未處理，或記憶體超過限制。', quiz: ['為什麼要測試「關閉後連線被拒絕」？', ['確認網路速度', '證明服務真的停止接收，而不只是函式返回', '避免編譯錯誤', '釋放測試檔案'], 1, '同時驗證進行中的請求完成，才算完整的優雅關閉。'] }
  }
};
