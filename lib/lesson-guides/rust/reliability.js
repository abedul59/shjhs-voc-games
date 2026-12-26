import { code as c } from '../code.js';

export default {
  'option-result': {
    why: 'Rust 沒有 null，也沒有例外。可能沒有值用 Option<T>，可能失敗用 Result<T, E>，兩者都寫在函式簽名上，呼叫端不處理就會收到警告或無法取得內容。? 運算子讓錯誤往上傳遞：成功時取出值，失敗時立即 return。\n\n除了 match，還有許多組合方法：map 轉換成功值，and_then 串接另一個可能失敗的動作，ok_or 把 Option 變成 Result，unwrap_or 提供預設值。unwrap 與 expect 失敗時會 panic，只適合測試，或邏輯上確定不會失敗並用 expect 說明理由。',
    code: c`#[derive(Debug, PartialEq)]
enum ScoreError {
    Missing,
    NotNumber(String),
    OutOfRange(i32),
}

fn parse_score(input: Option<&str>) -> Result<i32, ScoreError> {
    let text = input.ok_or(ScoreError::Missing)?;
    let score: i32 = text.trim().parse().map_err(|_| ScoreError::NotNumber(text.into()))?;
    if (0..=100).contains(&score) { Ok(score) } else { Err(ScoreError::OutOfRange(score)) }
}

fn average(inputs: &[&str]) -> Result<Option<f64>, ScoreError> {
    let scores = inputs.iter().map(|t| parse_score(Some(t))).collect::<Result<Vec<_>, _>>()?;
    let sum: i32 = scores.iter().sum();
    Ok((!scores.is_empty()).then(|| f64::from(sum) / scores.len() as f64))
}

fn main() {
    for input in [Some("88"), None, Some("abc"), Some("101")] {
        match parse_score(input) {
            Ok(score) => println!("ok {score}"),
            Err(error) => println!("{error:?}"),
        }
    }
    println!("{:?} {:?}", average(&["80", "91"]), average(&[]));
    let first = ["x", "7"].iter().find_map(|t| t.parse::<i32>().ok());
    println!("{first:?} {}", first.map_or(0, |n| n * 2));
}`,
    out: 'ok 88\nMissing\nNotNumber("abc")\nOutOfRange(101)\nOk(Some(85.5)) Ok(None)\nSome(7) 14',
    walk: ['ok_or 把 None 變成具體錯誤，再用 ? 傳出。', 'map_err 把標準庫的錯誤換成自己的型別並保留原始輸入。', 'average 區分「失敗」(Err) 與「沒有資料」(Ok(None))。', 'find_map 略過無法解析的項目，取得第一個成功的結果。'],
    traps: [['對使用者輸入使用 unwrap()', '輸入錯誤就讓程式崩潰。用 ? 或提供預設值。'], ['用 -1 或空字串表示失敗', '呼叫端容易忘記檢查。改用 Option 或 Result。']],
    task: ['寫 safe_divide(a: i32, b: i32) -> Result<i32, String>，b 為 0 或結果溢位時回傳錯誤；使用 checked_div。', c`fn safe_divide(a: i32, b: i32) -> Result<i32, String> {
    a.checked_div(b).ok_or_else(|| format!("cannot divide {a} by {b}"))
}`, ['a.checked_div(b)', 'ok_or_else('], 'checked_div 已處理除以 0，以及 i32::MIN / -1。'],
    quiz: ['在回傳 Result 的函式中，value? 遇到 Err 會怎樣？', ['panic', '忽略並繼續', '立即從函式回傳該錯誤', '變成 None'], 2, '? 等於 match：Ok 取出值，Err 提早返回。'],
    test: { cases: ['"88" 與前後有空白的數字都應成功。', '0 與 100 是允許範圍的兩端。', '缺少、非數字、超出範圍應得到三種不同錯誤。'], code: c`#[derive(Debug, PartialEq)]
enum ScoreError {
    Missing,
    NotNumber,
    OutOfRange(i32),
}

fn parse_score(input: Option<&str>) -> Result<i32, ScoreError> {
    let score = input.ok_or(ScoreError::Missing)?.trim().parse().map_err(|_| ScoreError::NotNumber)?;
    if (0..=100).contains(&score) { Ok(score) } else { Err(ScoreError::OutOfRange(score)) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_valid_scores() {
        for (text, want) in [("88", 88), (" 7 ", 7), ("0", 0), ("100", 100)] {
            assert_eq!(parse_score(Some(text)), Ok(want));
        }
    }

    #[test]
    fn distinguishes_failures() {
        assert_eq!(parse_score(None), Err(ScoreError::Missing));
        assert_eq!(parse_score(Some("")), Err(ScoreError::NotNumber));
        assert_eq!(parse_score(Some("9x")), Err(ScoreError::NotNumber));
        assert_eq!(parse_score(Some("-1")), Err(ScoreError::OutOfRange(-1)));
        assert_eq!(parse_score(Some("101")), Err(ScoreError::OutOfRange(101)));
    }
}`, debug: 'called unwrap() on an Err value 會附上行號與錯誤內容；設定 RUST_BACKTRACE=1 可看完整路徑。the trait From is not implemented 出現在 ? 時，表示錯誤型別不能自動轉換，用 map_err 或實作 From。', quiz: ['expect("設定檔已在啟動時驗證") 相較 unwrap() 的優點是什麼？', ['不會 panic', '說明為什麼認定不會失敗，方便日後追查', '執行較快', '會自動重試'], 1, '兩者都會 panic，但 expect 留下理由與脈絡。'] }
  },
  testing: {
    why: 'Rust 內建測試：標上 #[test] 的函式就是測試，cargo test 會並行執行全部。單元測試放在同一檔案的 #[cfg(test)] mod tests，可測試私有函式；tests/ 目錄下的整合測試只能使用公開 API；文件中的範例也會被執行。\n\n測試函式可以回傳 Result，內部就能使用 ?。預期 panic 用 #[should_panic(expected = "...")]，一定要寫 expected，才不會把其他 panic 當成通過。因為測試同時執行，不可共用同一檔案、環境變數或全域狀態。時間與亂數應作為參數傳入，測試才能重現。',
    code: c`#[derive(Debug, PartialEq, Clone, Copy)]
pub struct Cart {
    pub subtotal: u32,
}

impl Cart {
    /// 滿 1000 打九折，折扣後不低於 0；超過 100% 的額外折扣視為錯誤。
    pub fn total(self, extra_percent: u32) -> Result<u32, String> {
        if extra_percent > 100 {
            return Err(format!("invalid discount {extra_percent}"));
        }
        let base = if self.subtotal >= 1000 { self.subtotal * 9 / 10 } else { self.subtotal };
        Ok(base * (100 - extra_percent) / 100)
    }
}

fn main() {
    println!("{:?}", Cart { subtotal: 999 }.total(0));
    println!("{:?}", Cart { subtotal: 1000 }.total(0));
    println!("{:?}", Cart { subtotal: 1000 }.total(101));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn discount_starts_at_1000() -> Result<(), String> {
        assert_eq!(Cart { subtotal: 1000 }.total(0)?, 900);
        Ok(())
    }

    #[test]
    #[should_panic(expected = "invalid discount")]
    fn rejects_impossible_discount() {
        Cart { subtotal: 10 }.total(101).unwrap();
    }
}`,
    out: 'Ok(999)\nOk(900)\nErr("invalid discount 101")',
    walk: ['cfg(test) 的內容只在測試時編譯，不會進入正式執行檔。', '測試名稱描述行為，失敗時不看程式也知道哪裡壞了。', '回傳 Result 的測試可用 ?，比到處 unwrap 清楚。', '執行 cargo test 會看到兩個測試通過。'],
    traps: [['should_panic 沒有寫 expected', '任何 panic 都算通過，包括索引越界。務必寫出預期訊息。'], ['多個測試寫入同一個暫存檔', '並行執行時互相覆蓋。每個測試使用獨立的檔名或目錄。']],
    task: ['寫測試 adds_numbers：驗證 add(2, 3) 為 5、add(-1, 1) 為 0（add 已存在）。', c`#[test]
fn adds_numbers() {
    assert_eq!(add(2, 3), 5);
    assert_eq!(add(-1, 1), 0);
}`, ['#[test]', 'fn adds_numbers()', 'assert_eq!(add(2, 3), 5)', 'assert_eq!(add(-1, 1), 0)'], '測試函式沒有參數，上方要加 #[test]。'],
    taskPre: '#[allow(dead_code)] fn add(a: i32, b: i32) -> i32 { a + b }',
    quiz: ['想測試模組的私有函式，測試應放在哪裡？', ['tests/ 目錄', '同一檔案的 mod tests', 'README', 'build.rs'], 1, '子模組可以存取父模組的私有項目。'],
    test: { cases: ['一般金額與額外折扣應計算正確。', '999 與 1000 分別在折扣門檻兩側；折扣 0% 與 100%。', '101% 折扣應被拒絕，而不是發生減法溢位。'], code: c`fn total(subtotal: u32, percent: u32) -> Result<u32, String> {
    let rate = 100_u32.checked_sub(percent).ok_or(format!("invalid discount {percent}"))?;
    let base = if subtotal >= 1000 { subtotal * 9 / 10 } else { subtotal };
    Ok(base * rate / 100)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn follows_the_price_table() {
        let cases = [(999, 0, 999), (1000, 0, 900), (1000, 10, 810), (500, 100, 0), (0, 0, 0)];
        for (subtotal, percent, want) in cases {
            assert_eq!(total(subtotal, percent), Ok(want), "{subtotal} with {percent}%");
        }
    }

    #[test]
    fn rejects_more_than_100_percent() {
        let error = total(10, 101).unwrap_err();
        assert!(error.contains("101"), "message should name the value: {error}");
    }
}`, debug: '單獨執行會過、一起執行就失敗，用 cargo test -- --test-threads=1 確認是否共用狀態。迴圈測試多組資料時，在 assert 後面加上說明文字，否則失敗時不知道是哪一組。', quiz: ['cargo test 預設如何執行測試？', ['依序一個一個', '多執行緒並行', '只執行第一個', '依檔名順序'], 1, '因此測試必須彼此獨立。'] }
  },
  'domain-errors': {
    why: '函式庫的錯誤型別是 API 的一部分。用 enum 列出呼叫端需要分辨的情況，並實作 Display（給人看的訊息）與 std::error::Error（標準介面，含 source 指出原因）。實作 From 之後，? 就能自動轉換底層錯誤。thiserror 套件可用屬性產生這些樣板程式。\n\n設計原則是依「呼叫端會怎麼處理」分類，而不是依內部實作：找不到、衝突、輸入不合法、暫時失敗。不要把資料庫或檔案的錯誤直接暴露成變體，否則更換實作就會破壞相容性。日後可能增加變體時，加上 #[non_exhaustive]。',
    code: c`use std::{error::Error, fmt, num::ParseIntError};

#[derive(Debug)]
#[non_exhaustive]
enum CourseError {
    NotFound(u32),
    InvalidId { input: String, source: ParseIntError },
}

impl fmt::Display for CourseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotFound(id) => write!(f, "course {id} not found"),
            Self::InvalidId { input, .. } => write!(f, "invalid course id {input:?}"),
        }
    }
}

impl Error for CourseError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            Self::InvalidId { source, .. } => Some(source),
            Self::NotFound(_) => None,
        }
    }
}

fn find(input: &str) -> Result<&'static str, CourseError> {
    let id: u32 = input
        .parse()
        .map_err(|source| CourseError::InvalidId { input: input.into(), source })?;
    match id {
        1 => Ok("Rust"),
        _ => Err(CourseError::NotFound(id)),
    }
}

fn status(error: &CourseError) -> u16 {
    match error {
        CourseError::NotFound(_) => 404,
        CourseError::InvalidId { .. } => 400,
    }
}

fn main() {
    for input in ["1", "9", "x"] {
        match find(input) {
            Ok(title) => println!("200 {title}"),
            Err(error) => {
                println!("{} {error}", status(&error));
                if let Some(cause) = error.source() {
                    println!("  caused by: {cause}");
                }
            }
        }
    }
}`,
    out: '200 Rust\n404 course 9 not found\n400 invalid course id "x"\n  caused by: invalid digit found in string',
    walk: ['InvalidId 同時保留原始輸入與底層原因，診斷資訊不遺失。', 'Display 不重複印出 source，由最外層決定如何呈現整條鏈。', 'status 用窮舉比對，新增變體時編譯器會提醒更新。', '改用 thiserror 時，只要寫 #[error("...")] 與 #[source] 就能省去兩個 impl。'],
    traps: [['函式庫回傳 Result<T, String>', '呼叫端只能比對文字。改用 enum。'], ['一個大型 AppError 涵蓋整個程式的 40 種錯誤', '每個函式看似都可能發生任何錯誤。依模組各自定義。']],
    task: ['定義 enum LoginError { EmptyName, Locked { minutes: u32 } }，為它實作 Display。', c`#[derive(Debug)]
enum LoginError {
    EmptyName,
    Locked { minutes: u32 },
}

impl std::fmt::Display for LoginError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::EmptyName => write!(f, "name is required"),
            Self::Locked { minutes } => write!(f, "locked for {minutes} minutes"),
        }
    }
}`, ['enum LoginError', 'Display for LoginError', 'Self::Locked { minutes }', 'write!(f,'], '用 write!(f, ...) 寫入訊息，它會回傳 fmt::Result。'],
    quiz: ['實作 From<ParseIntError> for AppError 後，會得到什麼好處？', ['自動修正輸入', '? 可自動把 ParseIntError 轉成 AppError', '錯誤不再發生', '不需要 Display'], 1, '? 在回傳錯誤前會呼叫 From::from。'],
    test: { cases: ['合法編號應找到課程。', '編號為 u32 最大值應是「找不到」，再大則是「格式錯誤」。', '底層原因應能由 source 取得，訊息包含原始輸入。'], code: c`use std::num::ParseIntError;
use thiserror::Error;

#[derive(Debug, Error)]
enum CourseError {
    #[error("course {0} not found")]
    NotFound(u32),
    #[error("invalid course id {input:?}")]
    InvalidId { input: String, source: ParseIntError },
}

fn find(input: &str) -> Result<&'static str, CourseError> {
    let id = input.parse().map_err(|source| CourseError::InvalidId { input: input.into(), source })?;
    if id == 1 { Ok("Rust") } else { Err(CourseError::NotFound(id)) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_results() {
        assert_eq!(find("1").unwrap(), "Rust");
        assert!(matches!(find("4294967295"), Err(CourseError::NotFound(u32::MAX))));
        assert!(matches!(find("4294967296"), Err(CourseError::InvalidId { .. })));
    }

    #[test]
    fn keeps_context_and_source() {
        let error = find("x").unwrap_err();
        assert_eq!(error.to_string(), "invalid course id \"x\"");
        assert!(std::error::Error::source(&error).is_some());
        assert!(std::error::Error::source(&find("9").unwrap_err()).is_none());
    }
}`, debug: '? 無法使用時，錯誤訊息會指出缺少哪個 From 實作。訊息看不出原因時，寫迴圈沿著 source() 逐層印出；若鏈在某層中斷，檢查那裡是否用 to_string() 丟棄了原始錯誤。', quiz: ['錯誤 enum 應依據什麼分類？', ['檔案名稱', '呼叫端會採取的不同處理方式', '字母順序', '錯誤發生的行號'], 1, '處理方式相同的錯誤，不需要拆成多個變體。'] }
  },
  'error-context': {
    why: '應用程式（不是函式庫）通常不需要分辨每種錯誤，而是要知道「在做什麼的時候失敗」。anyhow::Result 可以容納任何錯誤，搭配 context 逐層加上說明，最後在 main 一次印出完整因果鏈。\n\n選擇原則：呼叫端需要依種類處理時，用自訂 enum（thiserror）；只要回報與記錄時，用 anyhow。加說明要提供新資訊，例如檔名、編號，而不是重複「發生錯誤」。邊界處（HTTP handler、CLI 的 main）再決定如何呈現：給使用者簡短訊息，完整細節留在日誌。',
    code: c`use anyhow::{Context, Result, bail, ensure};
use std::{fs, path::Path};

fn load_port(path: &Path) -> Result<u16> {
    let text = fs::read_to_string(path).with_context(|| format!("read config {}", path.display()))?;
    let value = text.trim().strip_prefix("port=").context("config must start with port=")?;
    let port: u16 = value.parse().with_context(|| format!("parse port {value:?}"))?;
    ensure!(port >= 1024, "port {port} is reserved");
    if port == 6667 {
        bail!("port {port} is blocked");
    }
    Ok(port)
}

fn main() -> Result<()> {
    let path = std::env::temp_dir().join("rust-lesson-config.txt");
    for content in ["port=8080", "port=abc", "port=80", "host=x"] {
        fs::write(&path, content)?;
        match load_port(&path).context("start server") {
            Ok(port) => println!("ok {port}"),
            Err(error) => println!("{error:#}"),
        }
    }
    fs::remove_file(&path)?;
    let error = load_port(&path).unwrap_err();
    println!("{}", error.downcast_ref::<std::io::Error>().is_some());
    Ok(())
}`,
    out: 'ok 8080\nstart server: parse port "abc": invalid digit found in string\nstart server: port 80 is reserved\nstart server: config must start with port=\ntrue',
    walk: ['with_context 接收閉包，只有失敗時才組出文字，成功路徑沒有成本。', '{error:#} 把整條鏈印成一行；{error:?} 則分行列出，並可附上 backtrace。', 'Option 也能使用 context 變成錯誤。', 'downcast_ref 仍可取回原始型別，但若經常需要，就該改用自訂 enum。'],
    traps: [['在公開函式庫回傳 anyhow::Error', '使用者無法可靠地分辨錯誤。函式庫應提供具體型別。'], ['map_err(|_| anyhow!("failed"))', '丟掉了真正原因。改用 context 保留來源。']],
    task: ['寫 read_name(path: &str) -> anyhow::Result<String>：讀檔並去除空白，讀取失敗時加上 "read name from 路徑"；內容為空回傳錯誤。', c`fn read_name(path: &str) -> anyhow::Result<String> {
    let text = std::fs::read_to_string(path).with_context(|| format!("read name from {path}"))?;
    let name = text.trim();
    ensure!(!name.is_empty(), "name is empty in {path}");
    Ok(name.to_string())
}`, ['with_context(', 'ensure!(', '!name.is_empty()'], 'ensure! 在條件不成立時回傳錯誤。'],
    quiz: ['開發給別人使用的函式庫，錯誤型別應選什麼？', ['anyhow::Error', 'String', '自訂的 enum', 'panic'], 2, '使用者才能依變體決定處理方式。'],
    test: { cases: ['正確設定應讀到連接埠。', '1023 與 1024 位於保留範圍的邊界。', '失敗訊息應同時包含動作、輸入與底層原因。'], code: c`use anyhow::{Context, Result, ensure};

fn parse_port(text: &str) -> Result<u16> {
    let value = text.trim().strip_prefix("port=").context("missing port=")?;
    let port: u16 = value.parse().with_context(|| format!("parse port {value:?}"))?;
    ensure!(port >= 1024, "port {port} is reserved");
    Ok(port)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_user_ports() -> Result<()> {
        assert_eq!(parse_port("port=8080\n")?, 8080);
        assert_eq!(parse_port("port=1024")?, 1024);
        Ok(())
    }

    #[test]
    fn explains_each_failure() {
        for (input, expected) in [
            ("port=1023", "reserved"),
            ("host=a", "missing port="),
            ("port=70000", "number too large"),
            ("port=", "cannot parse integer from empty string"),
        ] {
            let message = format!("{:#}", parse_port(input).unwrap_err());
            assert!(message.contains(expected), "{input}: {message}");
        }
    }
}`, debug: '只看到最外層訊息時，檢查是否用了 {error}，改用 {error:#} 或 {error:?}。設定 RUST_BACKTRACE=1 後，anyhow 會記錄錯誤產生位置的堆疊。訊息中看不出是哪個檔案或編號，就在該層補上 context。', quiz: ['context("failed") 為什麼幫助不大？', ['太長', '沒有提供動作對象等新資訊', '會 panic', '不能用於 Option'], 1, '應寫出正在做什麼以及對象，例如檔名或編號。'] }
  },
  'docs-doctests': {
    why: '以 /// 開頭的文件註解支援 Markdown，cargo doc --open 會產生網頁。文件中的程式碼區塊預設會被 cargo test 編譯並執行，稱為 doctest，因此範例不會過期：API 改了而範例沒改，測試就失敗。\n\n公開函式的文件應包含一句摘要、範例，以及適用時的 # Errors、# Panics、# Safety 三個固定標題。範例中以 # 開頭的行會執行但不顯示，適合隱藏準備工作。不想執行可標示 no_run（只編譯）或 ignore；展示錯誤用法則用 compile_fail，它要求必須編譯失敗。模組層級的說明使用 //!。',
    code: c`//! 分數處理工具。

/// 將分數限制在 0 到 100 之間。
///
/// # Examples
///
/// ´´´
/// # use academy::clamp_score;
/// assert_eq!(clamp_score(120), 100);
/// assert_eq!(clamp_score(-5), 0);
/// ´´´
pub fn clamp_score(score: i32) -> u8 {
    score.clamp(0, 100) as u8
}

/// 計算平均分數。
///
/// # Errors
///
/// 沒有任何分數時回傳 [´EmptyScores´]。
///
/// ´´´
/// # use academy::average;
/// # fn main() -> Result<(), academy::EmptyScores> {
/// assert_eq!(average(&[80, 90])?, 85.0);
/// # Ok(())
/// # }
/// ´´´
pub fn average(scores: &[u8]) -> Result<f64, EmptyScores> {
    if scores.is_empty() {
        return Err(EmptyScores);
    }
    let sum: u32 = scores.iter().map(|&s| u32::from(s)).sum();
    Ok(f64::from(sum) / scores.len() as f64)
}

/// 沒有分數可供計算。
#[derive(Debug, PartialEq)]
pub struct EmptyScores;

fn main() {
    println!("{} {}", clamp_score(120), clamp_score(-5));
    println!("{:?} {:?}", average(&[80, 90]), average(&[]));
}`,
    out: '100 0\nOk(85.0) Err(EmptyScores)',
    walk: ['doctest 只對函式庫執行，實際專案請把函式放在 lib.rs；academy 是套件名稱。', '以 # 開頭的行不會出現在網頁，但會參與編譯。', '範例要使用 ? 時，外面包一個回傳 Result 的 main。', '[´EmptyScores´] 會自動產生連結，名稱錯誤時 cargo doc 會警告。'],
    traps: [['範例標上 ignore 以避免失敗', '失去驗證作用。需要網路時用 no_run，至少確認能編譯。'], ['文件只重述函式名稱，例如「計算平均」', '應說明單位、邊界與失敗條件，這些才是簽名看不出來的。']],
    task: ['為 is_even(n: i32) -> bool 寫文件註解：一句摘要、# Examples 標題與一個 doctest（套件名 academy）。', c`/// 判斷整數是否為偶數。
///
/// # Examples
///
/// ´´´
/// assert!(academy::is_even(4));
/// ´´´
pub fn is_even(n: i32) -> bool {
    n % 2 == 0
}`, ['/// # Examples', 'assert!(academy::is_even(4));', 'pub fn is_even(n: i32) -> bool'], '程式碼區塊以三個反引號包住。'],
    starter: c`// TODO：在上方補上摘要、# Examples 標題與 doctest
pub fn is_even(n: i32) -> bool {
    n % 2 == 0
}`,
    quiz: ['範例會連線到正式伺服器，應如何標示？', ['ignore', 'no_run', 'compile_fail', '刪除範例'], 1, '仍會編譯檢查，但不會真的執行。'],
    test: { cases: ['文件宣稱的例子應全部成立。', '0、100 以及單一分數。', '文件的 # Errors 段落所描述的情況，應真的回傳該錯誤。'], code: c`/// 沒有分數可供計算。
#[derive(Debug, PartialEq)]
pub struct EmptyScores;

/// 將分數限制在 0 到 100 之間。
pub fn clamp_score(score: i32) -> u8 {
    score.clamp(0, 100) as u8
}

/// 計算平均；沒有分數時回傳 [´EmptyScores´]。
pub fn average(scores: &[u8]) -> Result<f64, EmptyScores> {
    let sum: u32 = scores.iter().map(|&s| u32::from(s)).sum();
    if scores.is_empty() { Err(EmptyScores) } else { Ok(f64::from(sum) / scores.len() as f64) }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn documented_examples_hold() {
        for (input, want) in [(120, 100), (-5, 0), (0, 0), (100, 100), (i32::MIN, 0)] {
            assert_eq!(clamp_score(input), want);
        }
        assert_eq!(average(&[80, 90]), Ok(85.0));
        assert_eq!(average(&[7]), Ok(7.0));
    }

    #[test]
    fn documented_error_is_returned() {
        assert_eq!(average(&[]), Err(EmptyScores));
        assert_eq!(average(&[100; 1000]), Ok(100.0));
    }
}`, debug: 'doctest 失敗時，用 cargo test --doc 單獨執行。常見原因：忘了 use 套件名稱、套件名稱中的連字號要改成底線、項目沒有 pub。若顯示執行 0 個 doctest，檢查函式是否位於執行檔而不是函式庫。', quiz: ['為什麼測試 1000 個 100 分的平均？', ['測試速度', '驗證累加時不會超出 u8 的範圍', '1000 是上限', '確認排序'], 1, '若直接用 u8 加總，第三個 100 就會溢位。'] }
  },
  'benchmark-profile': {
    why: '最佳化前先量測，而且一定使用 --release，debug 版的結果沒有參考價值。先建立基準：固定的輸入、重複多次取中位數，再以 profiler 找出最花時間的函式。正式的微型基準測試建議用 criterion 套件，它會處理暖機、統計與前後比較。\n\n編譯器可能把沒用到結果的計算整段刪除，因此要以 std::hint::black_box 包住輸入與輸出。改善通常依序為：更好的演算法、減少記憶體配置與 clone、改善資料排列，最後才是 unsafe 或 SIMD。每次只改一件事，並保留測試確保結果不變。',
    code: c`use std::{collections::HashSet, hint::black_box, time::{Duration, Instant}};

fn duplicates_slow(items: &[u32]) -> usize {
    (0..items.len()).filter(|&i| items[..i].contains(&items[i])).count()
}

fn duplicates_fast(items: &[u32]) -> usize {
    let mut seen = HashSet::with_capacity(items.len());
    items.iter().filter(|item| !seen.insert(**item)).count()
}

fn median_time(runs: usize, mut work: impl FnMut()) -> Duration {
    let mut samples: Vec<Duration> = (0..runs)
        .map(|_| {
            let started = Instant::now();
            work();
            started.elapsed()
        })
        .collect();
    samples.sort_unstable();
    samples[runs / 2]
}

fn main() {
    let items: Vec<u32> = (0..6000).map(|n| n % 5000).collect();
    println!("{} {}", duplicates_slow(&items), duplicates_fast(&items));
    let slow = median_time(5, || {
        black_box(duplicates_slow(black_box(&items)));
    });
    let fast = median_time(5, || {
        black_box(duplicates_fast(black_box(&items)));
    });
    println!("fast is faster: {}", fast < slow);
    eprintln!("slow {slow:?}, fast {fast:?}");
}`,
    out: '1000 1000\nfast is faster: true',
    walk: ['先確認兩種做法結果相同，快但錯誤沒有意義。', '慢版每個元素都往前搜尋，時間與數量的平方成正比。', '取中位數可避免偶發的系統干擾影響結論。', '實際時間寫到 stderr，因為每台電腦都不同。', '進一步：cargo flamegraph 或 perf record 可看出時間花在哪個函式。'],
    traps: [['用 cargo run 比較兩種寫法', 'debug 版未最佳化，結論可能完全相反。加上 --release。'], ['看到 clone 就覺得慢並改成複雜的生命週期', '可能只佔 0.1%。先用 profiler 確認是熱點。']],
    task: ['寫 measure<T>(work: impl FnOnce() -> T) -> (T, Duration)：執行 work，回傳結果與耗時。', c`fn measure<T>(work: impl FnOnce() -> T) -> (T, Duration) {
    let started = Instant::now();
    let result = work();
    (result, started.elapsed())
}`, ['Instant::now()', 'let result = work();', 'started.elapsed()'], '一起回傳結果，計算就不會被最佳化掉。'],
    quiz: ['black_box 的用途是什麼？', ['加速程式', '避免編譯器把待測計算最佳化掉', '隱藏原始碼', '量測記憶體'], 1, '它讓編譯器假設該值會被使用，因此保留計算。'],
    test: { cases: ['快慢兩種版本對多種輸入應得到相同結果。', '空、單一、全部相同與完全不重複的資料。', '以操作次數確認成長趨勢，避免以不穩定的時間作為門檻。'], code: c`use std::collections::HashSet;

fn slow(items: &[u32]) -> usize {
    (0..items.len()).filter(|&i| items[..i].contains(&items[i])).count()
}

fn fast(items: &[u32]) -> (usize, usize) {
    let (mut seen, mut steps, mut found) = (HashSet::new(), 0, 0);
    for item in items {
        steps += 1;
        if !seen.insert(item) {
            found += 1;
        }
    }
    (found, steps)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn both_versions_agree() {
        let mixed: Vec<u32> = (0..200).map(|n| n * 7 % 31).collect();
        for items in [vec![], vec![1], vec![5; 9], (0..50).collect(), mixed] {
            assert_eq!(fast(&items).0, slow(&items), "{items:?}");
        }
    }

    #[test]
    fn work_grows_linearly() {
        let small = fast(&vec![1; 1000]).1;
        let large = fast(&vec![1; 2000]).1;
        assert_eq!(large, small * 2);
    }
}`, debug: '量測結果忽大忽小時，關閉其他程式、增加樣本，並比較中位數而非單次數字。得到 0 奈秒代表計算被刪除，加上 black_box。火焰圖看不到函式名稱，請在 [profile.release] 設定 debug = true。', quiz: ['最佳化後，除了變快還必須確認什麼？', ['程式碼變短', '結果與原本完全相同', '使用了 unsafe', '執行緒變多'], 1, '保留簡單的舊版本作為測試對照，是很有效的做法。'] }
  },
  'property-fuzz': {
    why: '一般測試檢查你想得到的例子，性質測試則由工具產生大量輸入，驗證永遠成立的規則。proptest 失敗時會自動把輸入縮小成最簡單的反例，並存到 proptest-regressions，下次優先重跑。\n\n尋找性質有幾個方向：往返（解碼編碼結果等於原值）、不變量（排序後長度相同且遞增）、與簡單版本比對結果、冪等（做兩次等於一次）。fuzzing（cargo-fuzz）更進一步，依程式覆蓋率引導輸入，擅長找出解析器的 panic 與越界，需要 nightly 編譯器，適合處理不可信資料的程式。',
    code: c`fn encode(text: &str) -> String {
    let mut out = String::new();
    let mut chars = text.chars().peekable();
    while let Some(ch) = chars.next() {
        let mut count = 1;
        while chars.next_if_eq(&ch).is_some() {
            count += 1;
        }
        out.push_str(&format!("{count}{ch}"));
    }
    out
}

fn decode(code: &str) -> Option<String> {
    let mut out = String::new();
    let mut count: Option<usize> = None;
    for ch in code.chars() {
        match ch.to_digit(10) {
            Some(digit) => {
                let next = count.unwrap_or(0) * 10 + digit as usize;
                if next > 10_000 {
                    return None;
                }
                count = Some(next);
            }
            None => out.extend(std::iter::repeat_n(ch, count.take()?)),
        }
    }
    count.is_none().then_some(out)
}

fn main() {
    println!("{}", encode("aaab中中"));
    println!("{:?}", decode("3a1b2中"));
    println!("{:?} {:?} {:?}", decode("a"), decode("3"), decode("99999999a"));
}

// tests/round_trip.rs（cargo add --dev proptest）
// proptest! {
//     #[test]
//     fn round_trip(text in "[a-z中文]{0,40}") {
//         prop_assert_eq!(decode(&encode(&text)), Some(text));
//     }
// }`,
    out: '3a1b2中\nSome("aaab中中")\nNone None None',
    walk: ['next_if_eq 只在下一個字元相同時才取走。', 'count.take()? 處理「字元前面沒有數字」，直接回傳 None。', '限制 next 上限，避免 99999999a 這種輸入耗盡記憶體。', '策略 "[a-z中文]{0,40}" 以正規表示式產生字串，並刻意排除數字，因為此格式無法表示。'],
    traps: [['性質寫成重做一次實作', '兩邊會有同樣的錯誤。使用往返或不變量。'], ['刪掉 proptest-regressions 目錄', '失去珍貴的反例。應提交到版本控制。']],
    task: ['寫 prop_sort：以 proptest 驗證任意 Vec<i32>（0..50 個）排序後，相鄰元素皆不遞減且長度不變。', c`proptest! {
    #[test]
    fn prop_sort(items in proptest::collection::vec(any::<i32>(), 0..50)) {
        let mut sorted = items.clone();
        sorted.sort();
        prop_assert!(sorted.windows(2).all(|w| w[0] <= w[1]));
        prop_assert_eq!(sorted.len(), items.len());
    }
}`, ['proptest!', 'vec(any::<i32>(), 0..50)', 'windows(2)', 'prop_assert_eq!(sorted.len(), items.len())'], '用 windows(2) 檢查每一對相鄰元素。'],
    taskPre: 'use proptest::prelude::*;',
    quiz: ['為什麼只檢查「結果遞增」不足以驗證排序？', ['遞增不重要', '永遠回傳空陣列的錯誤實作也會通過', '數字太大', '測試太慢'], 1, '還要檢查元素沒有遺失或增加。'],
    test: { cases: ['固定例子 "aaab" 應編碼為 "3a1b"。', '空字串，以及連續超過 9 個相同字元。', '隨機文字往返應還原；任意垃圾輸入解碼不可 panic。'], code: c`use proptest::prelude::*;

fn encode(text: &str) -> String {
    let mut chars = text.chars().peekable();
    let mut out = String::new();
    while let Some(ch) = chars.next() {
        let extra = std::iter::from_fn(|| chars.next_if_eq(&ch)).count();
        out += &format!("{}{ch}", extra + 1);
    }
    out
}

fn decode(code: &str) -> Option<String> {
    let (mut out, mut digits) = (String::new(), String::new());
    for ch in code.chars() {
        if ch.is_ascii_digit() {
            digits.push(ch);
        } else {
            let count: usize = digits.parse().ok().filter(|n| *n <= 10_000)?;
            out.extend(std::iter::repeat_n(ch, count));
            digits.clear();
        }
    }
    digits.is_empty().then_some(out)
}

#[test]
fn known_examples() {
    assert_eq!(encode("aaab"), "3a1b");
    assert_eq!(encode(""), "");
    assert_eq!(encode(&"z".repeat(12)), "12z");
    assert_eq!(decode("a"), None);
}

proptest! {
    #[test]
    fn round_trip(text in "[a-c中]{0,40}") {
        prop_assert_eq!(decode(&encode(&text)), Some(text));
    }

    #[test]
    fn never_panics(garbage in ".{0,20}") {
        let _ = decode(&garbage);
    }
}`, debug: 'proptest 失敗會顯示 minimal failing input，先把它寫成一般 #[test]，再用除錯工具逐步觀察。若縮小後的反例其實是合法限制（例如格式本來就不支援數字），應調整產生策略，並在文件寫明限制。', quiz: ['never_panics 沒有檢查結果，它驗證了什麼？', ['結果正確', '任何輸入都不會讓程式崩潰', '執行時間', '記憶體用量'], 1, '處理不可信輸入時，「不崩潰」本身就是重要的性質。'] }
  }
};
