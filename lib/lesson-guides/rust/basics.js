import { code as c } from '../code.js';

export default {
  'hello-rust': {
    why: 'Rust 程式從 main 函式開始。Cargo 是官方工具，負責建立專案、下載套件、編譯與測試：cargo new 建立專案，cargo run 編譯並執行，cargo check 只檢查不產生執行檔，速度快很多，寫程式時最常用。\n\n名稱後面有驚嘆號的是巨集，例如 println!。巨集在編譯時展開，因此能檢查格式字串與參數數量是否相符。{} 使用給人看的格式，{:?} 使用除錯格式，{:#?} 會換行排版。開發時用預設的 debug 模式，量測效能或交付時一定要加上 --release。',
    code: c`fn greeting(name: &str) -> String {
    let name = name.trim();
    if name.is_empty() {
        return String::from("Hello, world!");
    }
    format!("Hello, {name}!")
}

fn main() {
    println!("{}", greeting("Rust"));
    println!("{}", greeting("  "));
    let scores = [90, 85];
    println!("{scores:?} {:>5}|{:.2}", "ab", 12.3456);
    eprintln!("這行寫到標準錯誤");
}`,
    out: 'Hello, Rust!\nHello, world!\n[90, 85]    ab|12.35',
    walk: ['-> String 標示回傳型別；最後一行沒有分號，它的值就是回傳值。', '{name} 可直接在格式字串中引用變數。', '{:>5} 靠右補滿 5 格，{:.2} 保留兩位小數。', 'eprintln! 輸出到 stderr，不會混進正常結果，因此上方的執行結果沒有列出。'],
    traps: [['最後一行不小心加上分號', '該行變成敘述，函式回傳 ()，出現 mismatched types。移除分號即可。'], ['用 cargo run 的速度判斷 Rust 很慢', 'debug 版沒有最佳化，可能差數十倍。改用 cargo run --release。']],
    task: ['寫 banner(title: &str) -> String，回傳 "== 標題 =="，前後空白先去除。', c`fn banner(title: &str) -> String {
    format!("== {} ==", title.trim())
}`, ['format!(', 'title.trim()'], 'format! 的用法和 println! 相同，但會回傳 String。'],
    quiz: ['寫程式途中想快速確認有沒有編譯錯誤，應使用哪個指令？', ['cargo build --release', 'cargo new', 'cargo check', 'cargo clean'], 2, 'cargo check 略過產生執行檔的步驟，因此最快。'],
    test: { cases: ['一般名稱應得到完整問候語。', '名稱前後的空白應先去除。', '空字串與全空白應改用預設文字，不可得到 "Hello, !"。'], code: c`fn greeting(name: &str) -> String {
    let name = name.trim();
    let name = if name.is_empty() { "world" } else { name };
    format!("Hello, {name}!")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn greets_by_name() {
        assert_eq!(greeting("Rust"), "Hello, Rust!");
        assert_eq!(greeting(" Amy "), "Hello, Amy!");
    }

    #[test]
    fn blank_name_uses_default() {
        for input in ["", "   ", "\n"] {
            assert_eq!(greeting(input), "Hello, world!", "input: {input:?}");
        }
    }
}`, debug: '編譯錯誤從第一個 error 看起，注意箭頭指的位置與 help 建議；執行 rustc --explain E0308 可看該代碼的完整說明。測試失敗會列出 left 與 right，用 cargo test 名稱 只執行相關測試。', quiz: ['測試中的 println! 平常看不到，要怎麼顯示？', ['改用 main', 'cargo test -- --nocapture', 'cargo check', '加上 --release'], 1, '通過的測試預設會隱藏輸出，--nocapture 讓它直接顯示。'] }
  },
  'variables-types': {
    why: 'Rust 的變數預設不可變，要修改必須寫 let mut。這讓讀者一眼看出哪些值會改變，也避免意外修改。重新用 let 宣告同名變數稱為遮蔽（shadowing），會建立新變數，甚至可以換型別，常用於把輸入文字轉成數字。\n\n整數有明確寬度：i32 是預設，u8 為 0～255，usize 用於索引。型別不會自動轉換，要用 as 或 From、TryFrom。溢位在 debug 模式會 panic，release 模式則繞回，因此有風險的運算應使用 checked_add、saturating_add 等方法明確表達。',
    code: c`const PASS_SCORE: u32 = 60;

fn main() {
    let mut total = 0;
    total += 5;
    let input = "42";
    let input: u32 = input.parse().unwrap_or(0);
    println!("{total} {input} {}", input >= PASS_SCORE);

    let average = f64::from(input + 1) / 2.0;
    println!("{average:.1} {}", 7 / 2);

    let small: u8 = 250;
    println!("{:?} {:?}", small.checked_add(5), small.checked_add(6));
    println!("{} {}", small.saturating_add(100), small.wrapping_add(10));
    println!("{:?} {}", u8::try_from(300_i32).is_err(), 300_i32 as u8);

    let (name, score) = ("Amy", 88);
    println!("{name} {score}");
}`,
    out: '5 42 false\n21.5 3\nSome(255) None\n255 4\ntrue 44\nAmy 88',
    walk: ['第二個 input 遮蔽第一個，型別由 &str 變成 u32。', 'f64::from 適合不會失真的轉換，比 as 更清楚。', 'checked_add 溢位時得到 None，saturating_add 停在最大值，wrapping_add 繞回。', '300 as u8 悄悄變成 44；try_from 會回報錯誤，處理外部資料時應使用它。'],
    traps: [['用 as 把大整數轉成小整數', '超出部分直接被截斷，沒有任何警告。改用 try_from。'], ['用 f64 儲存金額', '0.1 無法精確表示。改用整數的「分」。']],
    task: ['寫 percent(part: u32, total: u32) -> f64，回傳百分比；total 為 0 時回傳 0.0。', c`fn percent(part: u32, total: u32) -> f64 {
    if total == 0 {
        return 0.0;
    }
    f64::from(part) / f64::from(total) * 100.0
}`, ['total == 0', 'f64::from(part)', '100.0'], '先轉成 f64 再相除，否則小數會被捨去。'],
    quiz: ['300_i32 as u8 會得到什麼？', ['編譯錯誤', '255', 'panic', '44（截斷後的值）'], 3, 'as 只保留低位元，不會檢查範圍。'],
    test: { cases: ['1/4 應為 25%，2/4 應為 50%。', '部分等於全部為 100，部分為 0 時為 0。', 'total 為 0 時不可得到 NaN；相加溢位應得到 None。'], code: c`fn percent(part: u32, total: u32) -> f64 {
    if total == 0 { 0.0 } else { f64::from(part) / f64::from(total) * 100.0 }
}

fn add_scores(a: u8, b: u8) -> Option<u8> {
    a.checked_add(b)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn calculates_percent() {
        assert_eq!(percent(1, 4), 25.0);
        assert_eq!(percent(3, 3), 100.0);
        assert_eq!(percent(0, 5), 0.0);
        assert!((percent(1, 3) - 33.333).abs() < 0.001);
    }

    #[test]
    fn handles_invalid_ranges() {
        assert_eq!(percent(5, 0), 0.0);
        assert_eq!(add_scores(200, 55), Some(255));
        assert_eq!(add_scores(200, 56), None);
    }
}`, debug: 'attempt to add with overflow 的 panic 會附上行號，直接看哪個運算超出範圍。型別不確定時，可故意寫 let () = 變數;，編譯錯誤就會顯示實際型別。', quiz: ['為什麼 1/3 的測試不用 assert_eq!？', ['f64 不能比較', '浮點數有捨入誤差，應檢查差距', '執行較快', '避免溢位'], 1, '1/3 無法精確表示，因此容許微小誤差。'] }
  },
  'functions-flow': {
    why: 'Rust 的 if、match、loop 都是運算式，會產生值，因此可以寫 let level = if ... { } else { };，不必先宣告可變變數。條件必須是 bool，不會自動把數字當成真假。\n\n三種迴圈各有用途：for 走訪範圍或集合，最常用也不會越界；while 依條件執行；loop 無限執行，可用 break 帶出結果。範圍 0..5 不含 5，0..=5 則包含。match 必須涵蓋所有可能，漏掉就無法編譯，這讓「忘記處理某種情況」在編譯時就被發現。',
    code: c`fn grade(score: u32) -> Option<char> {
    match score {
        90..=100 => Some('A'),
        60..=89 => Some('B'),
        0..=59 => Some('C'),
        _ => None,
    }
}

fn main() {
    for score in [95, 60, 12, 120] {
        let text = if let Some(level) = grade(score) {
            level.to_string()
        } else {
            String::from("invalid")
        };
        print!("{text} ");
    }
    println!();

    let mut n = 100;
    let steps = loop {
        if n < 10 {
            break n;
        }
        n /= 3;
    };
    println!("{steps}");

    let sum: u32 = (1..=10).filter(|n| n % 2 == 0).sum();
    println!("{sum}");
    'rows: for row in 1..4 {
        for column in 1..4 {
            if row * column == 6 {
                println!("{row} {column}");
                break 'rows;
            }
        }
    }
}`,
    out: 'A B C invalid \n3\n30\n2 3',
    walk: ['match 的範圍用 ..= 包含結尾，順序與區間一目了然。', 'if let 適合只關心其中一種情況。', 'loop 以 break n 把值帶出來：100、33、11、3。', "'rows 是迴圈標籤，讓內層直接離開外層迴圈。"],
    traps: [['用索引 for i in 0..v.len() 存取 v[i]', '容易越界也較慢。直接寫 for item in &v，需要索引時用 enumerate。'], ['if 的兩個分支回傳不同型別', '編譯錯誤。所有分支型別必須一致，或都包成同一個 enum。']],
    task: ['寫 fizz(n: u32) -> String：3 的倍數 "Fizz"、5 的倍數 "Buzz"、兩者皆是 "FizzBuzz"，否則為數字；使用 match。', c`fn fizz(n: u32) -> String {
    match (n % 3, n % 5) {
        (0, 0) => String::from("FizzBuzz"),
        (0, _) => String::from("Fizz"),
        (_, 0) => String::from("Buzz"),
        _ => n.to_string(),
    }
}`, ['match (n % 3, n % 5)', '(0, 0)', 'n.to_string()'], '同時比對兩個餘數，(0, 0) 要放最前面。'],
    quiz: ['1..5 會走訪哪些數字？', ['1 到 5', '1 到 4', '0 到 5', '2 到 5'], 1, '.. 不包含結尾，要包含請寫 1..=5。'],
    test: { cases: ['95 應為 A，75 應為 B。', '0、59、60、89、90、100 位於區間邊界。', '101 與極大值應得到 None，不可歸入任何等第。'], code: c`fn grade(score: u32) -> Option<char> {
    match score {
        90..=100 => Some('A'),
        60..=89 => Some('B'),
        0..=59 => Some('C'),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn grades_every_boundary() {
        let cases = [(0, 'C'), (59, 'C'), (60, 'B'), (89, 'B'), (90, 'A'), (100, 'A')];
        for (score, want) in cases {
            assert_eq!(grade(score), Some(want), "score {score}");
        }
    }

    #[test]
    fn rejects_out_of_range() {
        assert_eq!(grade(101), None);
        assert_eq!(grade(u32::MAX), None);
    }
}`, debug: 'non-exhaustive patterns 會列出沒處理的值，直接補上即可，不要急著用 _ 蓋過。迴圈結果不對時，用 dbg!(變數) 印出檔名、行號與值；它會回傳原值，可直接插入運算式中。', quiz: ['對自己定義的 enum 使用 _ 分支有什麼缺點？', ['執行較慢', '日後新增種類時，編譯器不會提醒你處理', '無法編譯', '會 panic'], 1, '明確列出每一種，才能保留窮舉檢查的好處。'] }
  },
  'collections-strings': {
    why: '陣列 [T; N] 長度固定，是型別的一部分；元組可組合不同型別的少量資料，用 .0、.1 或解構取得。需要可變長度時使用 Vec<T>。\n\n文字有兩種主要型別：String 擁有內容並可增長，&str 是對某段 UTF-8 文字的借用，字串常值就是 &str。函式參數通常寫 &str，兩種都能傳入；需要保存或修改才使用 String。字串不能用整數索引，因為一個字可能佔多個位元組，要用 chars() 逐字處理，或用確定在字元邊界上的範圍切片。',
    code: c`fn main() {
    let scores = [70, 90, 85];
    println!("{} {:?} {:?}", scores.len(), scores.first(), scores.get(9));

    let student = ("Amy", 14, true);
    let (name, age, _) = student;
    println!("{name} {age} {}", student.2);

    let text = "Rust語言";
    println!("{} bytes, {} chars", text.len(), text.chars().count());
    println!("{:?} {:?}", text.get(0..4), text.get(0..5));

    let mut sentence = String::from("學");
    sentence.push_str("習中");
    sentence.push('!');
    println!("{sentence}");

    let parts: Vec<&str> = " tea , egg ,, milk".split(',').map(str::trim).filter(|s| !s.is_empty()).collect();
    println!("{parts:?} {}", parts.join("+"));
    if let Some((key, value)) = "name=Amy=Lin".split_once('=') {
        println!("{key} -> {value}");
    }
}`,
    out: '3 Some(70) None\nAmy 14 true\n10 bytes, 6 chars\nSome("Rust") None\n學習中!\n["tea", "egg", "milk"] tea+egg+milk\nname -> Amy=Lin',
    walk: ['scores.get(9) 回傳 None；寫 scores[9] 則會 panic。', '「語」與「言」各佔 3 個位元組，所以共 10 個位元組、6 個字。', 'text.get(0..5) 切在字的中間，得到 None 而不是亂碼。', 'split_once 只切第一個等號，後面的內容完整保留。'],
    traps: [['&text[0..5] 切斷中文字', '執行時 panic。用 get，或以 char_indices 找出邊界。'], ['函式參數寫 &String', '限制呼叫端只能傳 String。改用 &str 更通用。']],
    task: ['寫 initials(name: &str) -> String：取每個單字的第一個字元並轉大寫，例如 "ada lovelace" 得到 "AL"。', c`fn initials(name: &str) -> String {
    name.split_whitespace()
        .filter_map(|word| word.chars().next())
        .flat_map(char::to_uppercase)
        .collect()
}`, ['split_whitespace()', 'chars().next()', 'to_uppercase'], '一個字元轉大寫可能變成多個，因此用 flat_map。'],
    quiz: ['"你好".len() 的結果是什麼？', ['6', '2', '4', '編譯錯誤'], 0, 'len 計算 UTF-8 位元組，這兩個字各佔 3 個。'],
    test: { cases: ['英文與中文名稱都應取得正確首字。', '多餘空白不應產生多餘結果，空字串得到空字串。', '以位元組位置截斷中文時應得到 None，不可 panic。'], code: c`fn initials(name: &str) -> String {
    name.split_whitespace().filter_map(|w| w.chars().next()).flat_map(char::to_uppercase).collect()
}

fn truncate(text: &str, limit: usize) -> String {
    text.chars().take(limit).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_initials() {
        assert_eq!(initials("ada lovelace"), "AL");
        assert_eq!(initials("  王 小明 "), "王小");
        assert_eq!(initials(""), "");
        assert_eq!(initials("ß"), "SS");
    }

    #[test]
    fn respects_character_boundaries() {
        assert_eq!(truncate("程式設計", 2), "程式");
        assert_eq!(truncate("ab", 9), "ab");
        assert_eq!("程式".get(0..2), None);
        assert_eq!("程式".get(0..3), Some("程"));
    }
}`, debug: 'byte index 5 is not a char boundary 的訊息會指出落在哪個字的中間。比對失敗但看起來相同時，用 {:?} 印出，空白、換行與控制字元會以跳脫形式顯示。', quiz: ['函式只需要讀取一段文字，參數型別最適合寫什麼？', ['String', '&String', '&str', 'Vec<char>'], 2, 'String 可自動借用成 &str，字串常值也能直接傳入。'] }
  },
  'foundation-project': {
    why: '這個專案整合前面內容，做一個學習計時器：讀入每天的分鐘數，計算總和、平均與達標天數。重點是把「計算」和「輸出」分開：計算函式只接收資料並回傳 struct，main 負責列印。這樣計算可以單獨測試，也能重複用在網頁或命令列。\n\n先思考例外情況：沒有任何資料時平均是多少？分鐘數寫成文字怎麼辦？把這些寫進型別，例如用 Option 表示「沒有平均」。建議先完成計算與測試，再加上輸入解析，最後處理排版。',
    code: c`#[derive(Debug, PartialEq)]
struct Summary {
    total: u32,
    average: Option<f64>,
    goal_days: usize,
}

fn summarize(minutes: &[u32], goal: u32) -> Summary {
    let total = minutes.iter().sum();
    Summary {
        total,
        average: (!minutes.is_empty()).then(|| f64::from(total) / minutes.len() as f64),
        goal_days: minutes.iter().filter(|&&m| m >= goal).count(),
    }
}

fn parse(text: &str) -> Result<Vec<u32>, String> {
    text.split_whitespace()
        .map(|word| word.parse().map_err(|_| format!("無法辨識的分鐘數：{word}")))
        .collect()
}

fn main() {
    match parse("30 45 0 60") {
        Ok(minutes) => {
            let summary = summarize(&minutes, 40);
            println!("總計 {} 分鐘，達標 {} 天", summary.total, summary.goal_days);
            match summary.average {
                Some(average) => println!("平均 {average:.1}"),
                None => println!("尚無資料"),
            }
        }
        Err(message) => eprintln!("{message}"),
    }
    println!("{:?}", parse("30 abc"));
    println!("{:?}", summarize(&[], 40));
}`,
    out: '總計 135 分鐘，達標 2 天\n平均 33.8\nErr("無法辨識的分鐘數：abc")\nSummary { total: 0, average: None, goal_days: 0 }',
    walk: ['bool::then 只在條件成立時計算，避免除以 0。', 'collect 可以把一串 Result 收集成單一 Result：全部成功得到 Vec，遇到第一個錯誤就停止。', 'derive(PartialEq) 讓測試能直接比較整個 Summary。', '下一步：用 std::env::args 或 stdin 讀取真正的輸入。'],
    traps: [['沒有資料時把平均寫成 0', '讀者會以為真的只學了 0 分鐘。用 None 區分「沒有資料」。'], ['解析失敗時直接 unwrap', '使用者打錯字程式就崩潰。回傳 Result 並顯示原因。']],
    task: ['寫 best_day(minutes: &[u32]) -> Option<usize>：回傳時間最多那天的索引，同分取最早一天。', c`fn best_day(minutes: &[u32]) -> Option<usize> {
    let best = minutes.iter().max()?;
    minutes.iter().position(|m| m == best)
}`, ['Option<usize>', '.max()?', '.position('], 'position 會回傳第一個符合的位置，正好是最早一天。'],
    quiz: ['將 "10 x 20" 逐一解析後 collect 成 Result<Vec<u32>, _>，會得到什麼？', ['Ok([10, 20])', 'Err，內容是 x 的錯誤', 'Ok([10, 0, 20])', 'panic'], 1, '遇到第一個 Err 就停止並回傳它。'],
    test: { cases: ['多天資料應得到正確總和、平均與達標天數。', '剛好等於目標應算達標；沒有資料時平均為 None。', '負數與文字都應回傳錯誤，而且指出是哪一項。'], code: c`#[derive(Debug, PartialEq)]
struct Summary {
    total: u32,
    average: Option<f64>,
    goal_days: usize,
}

fn summarize(minutes: &[u32], goal: u32) -> Summary {
    let total = minutes.iter().sum();
    let average = (!minutes.is_empty()).then(|| f64::from(total) / minutes.len() as f64);
    Summary { total, average, goal_days: minutes.iter().filter(|&&m| m >= goal).count() }
}

fn parse(text: &str) -> Result<Vec<u32>, String> {
    text.split_whitespace().map(|w| w.parse().map_err(|_| w.to_string())).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn summarizes_days() {
        let got = summarize(&[30, 40, 50], 40);
        assert_eq!(got, Summary { total: 120, average: Some(40.0), goal_days: 2 });
    }

    #[test]
    fn empty_input_has_no_average() {
        assert_eq!(summarize(&[], 40).average, None);
        assert_eq!(parse("  "), Ok(vec![]));
    }

    #[test]
    fn reports_the_bad_word() {
        assert_eq!(parse("10 -5"), Err("-5".to_string()));
        assert_eq!(parse("10 abc 20"), Err("abc".to_string()));
    }
}`, debug: '結果不對時先判斷是解析還是計算出錯：用 dbg!(&minutes) 看解析後的資料。單獨以固定陣列測試 summarize，就能排除輸入問題。每修好一個錯誤，就把該輸入加入測試。', quiz: ['為什麼 average 使用 Option<f64>？', ['f64 不能是 0', '執行較快', '沒有資料時平均並不存在，要與 0 區分', 'println! 的要求'], 2, '型別迫使呼叫端處理沒有資料的情況。'] }
  },
  'ownership-move': {
    why: '每個值都有唯一的擁有者，擁有者離開作用域時值就被釋放，因此 Rust 不需要垃圾回收，也不必手動 free。把 String 指派給另一個變數或傳進函式時，擁有權會移動，原變數就不能再使用，這能防止同一塊記憶體被釋放兩次。\n\n整數、bool、char 等小型固定大小的值實作了 Copy，指派時直接複製，原變數仍可用。需要真正複製堆積資料時，明確呼叫 clone()，讓成本看得見。遇到 use of moved value，先想「這個函式真的需要擁有它嗎」，大多數情況改成借用即可。',
    code: c`fn consume(text: String) -> usize {
    text.len()
}

fn add_mark(mut text: String) -> String {
    text.push('!');
    text
}

struct Noisy(&'static str);
impl Drop for Noisy {
    fn drop(&mut self) {
        println!("drop {}", self.0);
    }
}

fn main() {
    let a = 5;
    let b = a;
    println!("{a} {b}");

    let title = String::from("Rust");
    let copy = title.clone();
    let title = add_mark(title);
    println!("{title} {copy} {}", consume(copy.clone()));

    let _first = Noisy("first");
    {
        let _inner = Noisy("inner");
    }
    let second = Noisy("second");
    drop(second);
    println!("end");
}`,
    out: '5 5\nRust! Rust 4\ndrop inner\ndrop second\nend\ndrop first',
    walk: ['i32 是 Copy，因此 a 與 b 都能使用。', 'add_mark 取得擁有權、修改後再還回來。', 'inner 在大括號結束時立即釋放；drop(second) 則提早釋放。', 'first 到 main 結束才釋放，所以印在 end 之後。'],
    traps: [['看到移動錯誤就到處加 clone()', '能編譯但多了不必要的複製。先考慮改成借用 &str 或 &T。'], ['for item in list 之後繼續使用 list', '迴圈取走了擁有權。改用 for item in &list。']],
    task: ['寫 join_owned(mut first: String, second: &str) -> String：把 second 接到 first 後面並回傳，不可使用 clone。', c`fn join_owned(mut first: String, second: &str) -> String {
    first.push_str(second);
    first
}`, ['mut first: String', 'first.push_str(second)'], 'first 已擁有緩衝區，直接延長再回傳即可。'],
    quiz: ['let b = a;（a 是 String）之後，a 會怎樣？', ['仍可使用', '變成空字串', '不能再使用，擁有權已移到 b', '自動複製'], 2, 'String 不是 Copy，指派會移動擁有權。'],
    test: { cases: ['取得擁有權的函式應回傳修改後的內容。', '空字串也應能正常移動與修改。', '以計數器確認每個值恰好釋放一次，提早離開時也不例外。'], code: c`use std::cell::Cell;

struct Tracked<'a>(&'a Cell<u32>);
impl Drop for Tracked<'_> {
    fn drop(&mut self) {
        self.0.set(self.0.get() + 1);
    }
}

fn join_owned(mut first: String, second: &str) -> String {
    first.push_str(second);
    first
}

fn early_return(count: &Cell<u32>, stop: bool) -> Option<u32> {
    let _guard = Tracked(count);
    if stop {
        return None;
    }
    Some(1)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returns_modified_value() {
        assert_eq!(join_owned("a".into(), "b"), "ab");
        assert_eq!(join_owned(String::new(), ""), "");
    }

    #[test]
    fn drops_exactly_once() {
        let count = Cell::new(0);
        let moved = Tracked(&count);
        let owner = moved;
        assert_eq!(count.get(), 0);
        drop(owner);
        assert_eq!(count.get(), 1);
        assert_eq!(early_return(&count, true), None);
        assert_eq!(count.get(), 2);
    }
}`, debug: '錯誤 E0382 會標出三個位置：值在哪裡建立、在哪裡移動、又在哪裡被使用。從「移動」那行判斷：不需要擁有就改成借用；兩邊都要就 clone；只是順序問題則調整先後。', quiz: ['移動一個很長的 String，成本如何？', ['複製全部文字', '只複製指標、長度與容量', '重新配置記憶體', '與長度成正比'], 1, '堆積內容不動，只轉移三個欄位。'] }
  },
  borrowing: {
    why: '借用讓函式使用資料但不取得擁有權。規則有兩條：同一時間可以有任意多個不可變借用 &T，或者恰好一個可變借用 &mut T；而且參照不能活得比資料久。這讓「一邊讀、一邊被別人改掉」與懸空指標在編譯時就不可能發生。\n\n借用的範圍到最後一次使用為止，不是到大括號結束，所以調整敘述順序常能解決衝突。設計函式時由弱到強選擇：能用 &T 就不要 &mut T，能借用就不要取得擁有權。',
    code: c`fn total(minutes: &[u32]) -> u32 {
    minutes.iter().sum()
}

fn double_all(minutes: &mut [u32]) {
    for m in minutes {
        *m *= 2;
    }
}

fn longest(words: &[String]) -> Option<&String> {
    words.iter().max_by_key(|w| w.len())
}

fn main() {
    let mut minutes = vec![10, 20, 30];
    println!("{}", total(&minutes));
    double_all(&mut minutes);
    println!("{minutes:?}");

    let first = minutes[0];
    minutes.push(first);
    println!("{minutes:?}");

    let words = vec![String::from("go"), String::from("rust")];
    println!("{:?} {}", longest(&words), words.len());

    let mut a = String::from("left");
    let mut b = String::from("right");
    std::mem::swap(&mut a, &mut b);
    println!("{a} {b}");
}`,
    out: '60\n[20, 40, 60]\n[20, 40, 60, 20]\nSome("rust") 2\nright left',
    walk: ['參數寫 &[u32]，Vec 與陣列都能傳入。', '*m 解參照後才能修改元素本身。', '先把 minutes[0] 複製出來再 push；若保留 &minutes[0] 則無法編譯，因為 push 可能搬移記憶體。', 'longest 回傳的參照綁定在 words 上，words 存在時才能使用。'],
    traps: [['持有 let x = &v[0]; 又呼叫 v.push(1)，之後使用 x', '違反借用規則。先複製值，或把 x 的使用移到 push 之前。'], ['為了修改一個欄位就把整個 struct 傳 &mut', '容易和其他借用衝突。只借用需要的欄位。']],
    task: ['寫 keep_passed(scores: &mut Vec<u32>, pass: u32)：移除低於 pass 的分數。', c`fn keep_passed(scores: &mut Vec<u32>, pass: u32) {
    scores.retain(|&score| score >= pass);
}`, ['scores: &mut Vec<u32>', 'scores.retain(', '>= pass'], '需要改變長度，所以參數是 &mut Vec 而不是切片。'],
    quiz: ['已有一個 &mut T 正在使用時，還可以同時建立什麼？', ['多個 &T', '另一個 &mut T', '都不行', '一個 &T'], 2, '可變借用具有獨占性，使用期間不能有其他借用。'],
    test: { cases: ['修改後呼叫端應看到新內容。', '空的 Vec，以及全部或沒有元素符合條件。', '只讀取的函式不可改變原始資料，呼叫後仍能繼續使用。'], code: c`fn keep_passed(scores: &mut Vec<u32>, pass: u32) {
    scores.retain(|&score| score >= pass);
}

fn highest(scores: &[u32]) -> Option<&u32> {
    scores.iter().max()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn removes_failed_scores() {
        for (input, want) in [
            (vec![59, 60, 61], vec![60, 61]),
            (vec![], vec![]),
            (vec![10, 20], vec![]),
            (vec![90], vec![90]),
        ] {
            let mut scores = input;
            keep_passed(&mut scores, 60);
            assert_eq!(scores, want);
        }
    }

    #[test]
    fn reading_does_not_change_data() {
        let scores = vec![3, 9, 1];
        assert_eq!(highest(&scores), Some(&9));
        assert_eq!(scores, [3, 9, 1]);
        assert_eq!(highest(&[]), None);
    }
}`, debug: 'E0502 與 E0499 都會標出第一個借用、衝突的借用，以及「later used here」。依序嘗試：把最後一次使用提前、縮小作用域、先複製小值，最後才考慮重新設計資料結構。', quiz: ['借用衝突時，「later used here」提供什麼線索？', ['哪裡釋放記憶體', '第一個借用因為後面還要使用而未結束', '哪裡配置', '哪裡發生 panic'], 1, '把那次使用提前或移除，借用就能提早結束。'] }
  },
  slices: {
    why: '切片是對一段連續資料的借用，由指標與長度組成，本身不擁有內容。&[T] 對應陣列與 Vec，&str 對應字串。函式接收切片就能處理整個集合或其中一部分，不需要複製，也不必另外傳長度。\n\n以範圍索引 &v[1..3] 超出界線會 panic，來自外部的索引要用 get 取得 Option。標準庫提供許多安全的切法：split_at 分成兩半，chunks 固定大小分組，windows 取滑動視窗，也能用模式比對 [first, .., last] 直接取頭尾。',
    code: c`fn trend(values: &[i32]) -> &'static str {
    match values {
        [] => "empty",
        [_] => "single",
        [first, .., last] if last > first => "up",
        _ => "not up",
    }
}

fn main() {
    let data = vec![3, 5, 4, 8, 9, 1];
    println!("{:?} {:?}", &data[1..3], data.get(4..99));
    println!("{} {}", trend(&data), trend(&data[..5]));

    let averages: Vec<i32> = data.windows(2).map(|w| (w[0] + w[1]) / 2).collect();
    println!("{averages:?}");
    for group in data.chunks(4) {
        print!("{group:?} ");
    }
    println!();

    let mut parts = [1, 2, 3, 4];
    let (left, right) = parts.split_at_mut(2);
    left[0] = right[1] * 10;
    println!("{parts:?}");

    let line = "GET /courses";
    println!("{:?}", line.strip_prefix("GET "));
}`,
    out: '[5, 4] None\nnot up up\n[4, 4, 6, 8, 5]\n[3, 5, 4, 8] [9, 1] \n[40, 2, 3, 4]\nSome("/courses")',
    walk: ['data.get(4..99) 超出範圍得到 None，不會 panic。', '切片模式同時處理空、單一與多個元素。', 'windows(2) 每次取相鄰兩個，長度少一。', 'split_at_mut 得到兩個不重疊的可變切片，因此可以同時修改。'],
    traps: [['直接用使用者給的數字切片 &v[a..b]', 'a > b 或超出長度都會 panic。用 v.get(a..b)。'], ['windows 或 chunks 的大小傳入 0', '會 panic。大小來自外部時要先檢查。']],
    task: ['寫 page<T>(items: &[T], page: usize, size: usize) -> &[T]：頁碼從 0 開始，超出範圍或 size 為 0 回傳空切片。', c`fn page<T>(items: &[T], page: usize, size: usize) -> &[T] {
    let start = page.saturating_mul(size).min(items.len());
    let end = start.saturating_add(size).min(items.len());
    &items[start..end]
}`, ['.min(items.len())', 'saturating_mul(size)', '&items[start..end]'], '把起點與終點都限制在長度以內，就永遠不會越界。'],
    quiz: ['函式要能接收 Vec、陣列或其中一段，參數應寫成什麼？', ['Vec<T>', '&Vec<T>', '[T; 10]', '&[T]'], 3, '三者都能借用成切片。'],
    test: { cases: ['中間頁應得到正確的元素。', '最後一頁不滿、空集合、size 為 0 都要正常。', '極大的頁碼不可因乘法溢位或越界而 panic。'], code: c`fn page<T>(items: &[T], page: usize, size: usize) -> &[T] {
    let start = page.saturating_mul(size).min(items.len());
    let end = start.saturating_add(size).min(items.len());
    &items[start..end]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn returns_requested_page() {
        let items = [1, 2, 3, 4, 5];
        assert_eq!(page(&items, 0, 2), [1, 2]);
        assert_eq!(page(&items, 1, 2), [3, 4]);
        assert_eq!(page(&items, 2, 2), [5]);
    }

    #[test]
    fn never_panics() {
        let items = [1, 2, 3];
        for (number, size) in [(9, 2), (0, 0), (usize::MAX, 2), (usize::MAX, usize::MAX)] {
            assert!(page(&items, number, size).is_empty(), "page {number} size {size}");
        }
        assert_eq!(page(&items, 0, usize::MAX), [1, 2, 3]);
        assert!(page::<u8>(&[], 0, 5).is_empty());
    }
}`, debug: 'range end index 9 out of range for slice of length 5 已說明索引與長度，加上 RUST_BACKTRACE=1 可看到呼叫路徑。分頁或分組錯位時，用長度 0、1、剛好整除、多 1 的資料各試一次。', quiz: ['為什麼要用 usize::MAX 當頁碼測試？', ['真的有這麼多頁', '驗證乘法不會溢位而算出錯誤位置', '測試速度', '編譯器規定'], 1, '一般乘法在 debug 會 panic，release 則繞回成看似合法的位置。'] }
  },
  lifetimes: {
    why: "生命週期描述「參照在哪段範圍內有效」。大多數時候編譯器自動推導，只有函式回傳參照、而編譯器無法判斷它來自哪個參數時，才需要手寫標註。fn longer<'a>(x: &'a str, y: &'a str) -> &'a str 的意思是：回傳值最多和兩者中較短的一個一樣久。\n\n標註不會延長資料的壽命，只是說明關係。struct 若儲存參照，也必須標註，代表它不能活得比來源久。初學時，若生命週期讓設計變得複雜，改為擁有資料（String、Vec）通常是合理選擇，等量測出瓶頸再改成借用。",
    code: c`fn longer<'a>(x: &'a str, y: &'a str) -> &'a str {
    if y.len() > x.len() { y } else { x }
}

struct Parser<'a> {
    rest: &'a str,
}

impl<'a> Parser<'a> {
    fn new(text: &'a str) -> Self {
        Parser { rest: text }
    }

    fn next_word(&mut self) -> Option<&'a str> {
        let trimmed = self.rest.trim_start();
        if trimmed.is_empty() {
            return None;
        }
        let end = trimmed.find(' ').unwrap_or(trimmed.len());
        let (word, rest) = trimmed.split_at(end);
        self.rest = rest;
        Some(word)
    }
}

fn main() {
    let text = String::from("learn rust slowly");
    let mut parser = Parser::new(&text);
    let first = parser.next_word();
    let second = parser.next_word();
    println!("{first:?} {second:?} {:?}", parser.rest);

    let best;
    {
        let other = String::from("go");
        best = longer(&text, &other).to_string();
    }
    println!("{best}");
    let label: &'static str = "永遠有效";
    println!("{label}");
}`,
    out: 'Some("learn") Some("rust") " slowly"\nlearn rust slowly\n永遠有效',
    walk: ["next_word 回傳 &'a str，代表單字屬於原始文字，而不是 parser，因此可以連續取得多個。", 'other 在內層結束就消失，所以用 to_string 保存自己的一份。', "'static 表示整個程式期間有效，例如字串常值。"],
    traps: [['回傳區域變數的參照：fn f() -> &str { &String::from("x") }', '資料在函式結束時消失，加標註也沒用。改為回傳 String。'], ["看到錯誤就加上 'static", '等於要求資料永遠存在，會讓一般變數無法使用。應找出真正的來源關係。']],
    task: ['寫 first_word(text: &str) -> &str：回傳第一個以空白分隔的字，沒有就回傳空字串。', c`fn first_word(text: &str) -> &str {
    text.split_whitespace().next().unwrap_or("")
}`, ['fn first_word(text: &str) -> &str', 'split_whitespace()', 'unwrap_or("")'], '只有一個參照參數時，生命週期可以省略。'],
    quiz: ['生命週期標註的作用是什麼？', ['延長資料存在時間', '說明參照之間的關係供編譯器檢查', '自動釋放記憶體', '加快執行'], 1, '它只是描述，不會改變資料何時被釋放。'],
    test: { cases: ['一般句子應依序取得每個單字。', '空字串、前後空白與連續空白。', '取出的單字在 parser 消失後仍應可使用，證明借用自原文。'], code: c`struct Words<'a> {
    rest: &'a str,
}

impl<'a> Iterator for Words<'a> {
    type Item = &'a str;
    fn next(&mut self) -> Option<&'a str> {
        let text = self.rest.trim_start();
        let end = text.find(char::is_whitespace).unwrap_or(text.len());
        let (word, rest) = text.split_at(end);
        self.rest = rest;
        (!word.is_empty()).then_some(word)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_words() {
        for (text, want) in [("a b", vec!["a", "b"]), ("", vec![]), ("  學 習  ", vec!["學", "習"])] {
            assert_eq!(Words { rest: text }.collect::<Vec<_>>(), want);
        }
    }

    #[test]
    fn words_outlive_the_parser() {
        let text = String::from("hello world");
        let word = {
            let mut words = Words { rest: &text };
            words.next()
        };
        assert_eq!(word, Some("hello"));
        assert_eq!(word.map(str::as_ptr), Some(text.as_ptr()));
    }
}`, debug: "borrowed value does not live long enough 會標出值在哪裡被釋放。先問：誰應該擁有這份資料？若需要比來源活得久，就改成擁有型別。missing lifetime specifier 則是要你說明回傳值借自哪個參數。", quiz: ['struct 儲存 &str 欄位，代表什麼限制？', ['欄位不能讀取', 'struct 不能比被借用的文字活得久', '必須放在全域', '只能是英文'], 1, '編譯器會確保來源文字在 struct 使用期間都存在。'] }
  },
  structs: {
    why: 'struct 把相關欄位組成有名稱的型別，比一串零散參數更不容易弄錯。方法寫在 impl 區塊：&self 唯讀、&mut self 可修改、self 取得擁有權。沒有 self 的稱為關聯函式，習慣以 new 作為建立方法，用 Type::new() 呼叫。\n\n設計重點是讓不合法的狀態無法建立：欄位保持私有，在 new 中檢查並回傳 Result。單欄位的元組結構（newtype），例如 struct UserId(u64)，可避免把學生編號誤傳成課程編號，而且沒有執行期成本。常用能力則以 derive 自動產生。',
    code: c`#[derive(Debug, Clone, PartialEq)]
struct Course {
    title: String,
    hours: u32,
}

impl Course {
    fn new(title: &str, hours: u32) -> Result<Self, String> {
        let title = title.trim();
        if title.is_empty() || hours == 0 {
            return Err(format!("invalid course: {title:?}, {hours} hours"));
        }
        Ok(Self { title: title.to_string(), hours })
    }

    fn weeks(&self, per_week: u32) -> u32 {
        self.hours.div_ceil(per_week.max(1))
    }

    fn extend(&mut self, hours: u32) {
        self.hours += hours;
    }

    fn into_title(self) -> String {
        self.title
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct StudentId(u32);

fn main() -> Result<(), String> {
    let mut rust = Course::new(" Rust ", 25)?;
    println!("{} weeks", rust.weeks(10));
    rust.extend(5);
    let advanced = Course { hours: 60, ..rust.clone() };
    println!("{rust:?}\n{advanced:?}");
    println!("{} {:?}", rust.into_title(), StudentId(7));
    println!("{:?}", Course::new("", 3));
    Ok(())
}`,
    out: '3 weeks\nCourse { title: "Rust", hours: 30 }\nCourse { title: "Rust", hours: 60 }\nRust StudentId(7)\nErr("invalid course: \\"\\", 3 hours")',
    walk: ['new 去除空白並檢查，成功後得到的 Course 一定合法。', 'div_ceil 無條件進位：25 小時、每週 10 小時需要 3 週。', '..rust.clone() 以既有值填滿其餘欄位。', 'into_title 接收 self，呼叫後 rust 就不能再使用，不必複製標題。'],
    traps: [['把所有欄位設為 pub', '任何人都能放進不合法的值。只公開讀取方法。'], ['為了方便對含大量資料的 struct 到處 clone', '先考慮借用；真的需要共享時再考慮 Arc。']],
    task: ['寫 struct Rectangle { width: u32, height: u32 } 與方法 area(&self) -> u64，避免相乘溢位。', c`struct Rectangle {
    width: u32,
    height: u32,
}

impl Rectangle {
    fn area(&self) -> u64 {
        u64::from(self.width) * u64::from(self.height)
    }
}`, ['struct Rectangle', 'fn area(&self) -> u64', 'u64::from(self.width) * u64::from(self.height)'], '先轉成 u64 再相乘，就不會溢位。'],
    quiz: ['方法參數寫 self（沒有 &）代表什麼？', ['唯讀借用', '可變借用', '取得擁有權，呼叫後原變數不能再用', '不需要物件'], 2, '適合轉換或拆解物件的方法，例如 into_title。'],
    test: { cases: ['合法資料應建立成功並去除空白。', '剛好整除與有餘數時，週數都要正確。', '空標題、0 小時應回傳錯誤；每週 0 小時不可除以 0。'], code: c`#[derive(Debug, PartialEq)]
struct Course {
    title: String,
    hours: u32,
}

impl Course {
    fn new(title: &str, hours: u32) -> Result<Self, &'static str> {
        match (title.trim(), hours) {
            ("", _) => Err("title is required"),
            (_, 0) => Err("hours must be positive"),
            (title, hours) => Ok(Self { title: title.into(), hours }),
        }
    }
    fn weeks(&self, per_week: u32) -> u32 {
        self.hours.div_ceil(per_week.max(1))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn creates_valid_course() {
        let course = Course::new(" Rust ", 20).unwrap();
        assert_eq!(course.title, "Rust");
        assert_eq!(course.weeks(10), 2);
        assert_eq!(course.weeks(19), 2);
        assert_eq!(course.weeks(0), 20);
    }

    #[test]
    fn rejects_invalid_course() {
        assert_eq!(Course::new("  ", 20), Err("title is required"));
        assert_eq!(Course::new("Rust", 0), Err("hours must be positive"));
    }
}`, debug: '修改沒有生效時，檢查方法是否寫成 self 或回傳了新物件卻沒接住；加上 #[must_use] 可讓編譯器提醒。無法用 {:?} 印出則是缺少 #[derive(Debug)]，內部欄位的型別也都要有。', quiz: ['StudentId(u32) 相較直接使用 u32，好處是什麼？', ['佔用較少記憶體', '編譯器能阻止不同種類的編號混用', '可以存負數', '執行較快'], 1, '大小相同，但型別不同就不能互相傳遞。'] }
  },
  enums: {
    why: 'Rust 的 enum 每個變體都能攜帶不同資料，因此可以精確描述「幾種情況之一」。例如付款狀態可能是待付款、已付款（附時間）、失敗（附原因），用 enum 就不會出現「已付款卻同時有失敗原因」這種矛盾組合。\n\n搭配 match 使用時，編譯器會檢查是否處理所有變體。Option 與 Result 本身就是 enum。比對時可用 | 合併多種情況、用 if 加上條件、用 @ 綁定並檢查範圍。需要複雜狀態流程時，讓轉換方法回傳 Result，把不允許的轉換明確擋下。',
    code: c`#[derive(Debug, Clone, PartialEq)]
enum Order {
    Pending { amount: u32 },
    Paid { amount: u32, receipt: String },
    Cancelled(String),
}

impl Order {
    fn pay(self, receipt: &str) -> Result<Order, String> {
        match self {
            Order::Pending { amount } => Ok(Order::Paid { amount, receipt: receipt.into() }),
            other => Err(format!("cannot pay {other:?}")),
        }
    }

    fn revenue(&self) -> u32 {
        match self {
            Order::Paid { amount, .. } => *amount,
            Order::Pending { .. } | Order::Cancelled(_) => 0,
        }
    }
}

fn describe(age: u32) -> String {
    match age {
        n @ 0..=12 => format!("child {n}"),
        n if n % 10 == 0 => format!("round {n}"),
        n => format!("other {n}"),
    }
}

fn main() {
    let order = Order::Pending { amount: 300 };
    println!("{}", order.revenue());
    let paid = order.pay("A-1").unwrap();
    println!("{paid:?} {}", paid.revenue());
    println!("{:?}", Order::Cancelled("no stock".into()).pay("A-2"));
    println!("{} {} {}", describe(7), describe(40), describe(41));
    let Order::Paid { receipt, .. } = &paid else {
        return;
    };
    println!("{receipt}");
}`,
    out: '0\nPaid { amount: 300, receipt: "A-1" } 300\nErr("cannot pay Cancelled(\\"no stock\\")")\nchild 7 round 40 other 41\nA-1',
    walk: ['收據只存在於 Paid 變體，未付款時根本無法讀取。', 'pay 取得 self，舊狀態隨即消失，不會誤用。', '用 | 合併同樣處理的變體，仍保留窮舉檢查。', 'let else 適合「不符合就提早離開」。'],
    traps: [['用字串 status: "paid" 加上多個 Option 欄位表示狀態', '會出現矛盾組合，拼錯字也不會報錯。改成帶資料的 enum。'], ['enum 其中一個變體特別大', '整個 enum 會以最大變體為準。用 Box 包裝大型內容。']],
    task: ['定義 enum Shape { Circle(f64), Rect { w: f64, h: f64 } }，並寫 area(shape: &Shape) -> f64。', c`enum Shape {
    Circle(f64),
    Rect { w: f64, h: f64 },
}

fn area(shape: &Shape) -> f64 {
    match shape {
        Shape::Circle(r) => std::f64::consts::PI * r * r,
        Shape::Rect { w, h } => w * h,
    }
}`, ['enum Shape', 'Shape::Circle(r)', 'Shape::Rect { w, h }', 'PI * r * r'], '以 match 解構，直接取得每個變體的資料。'],
    quiz: ['為 enum 新增變體後，編譯器會怎麼幫忙？', ['自動產生程式', '指出所有沒處理新變體的 match', '忽略它', '在執行時警告'], 1, '前提是沒有用 _ 把其餘情況全部蓋掉。'],
    test: { cases: ['待付款訂單付款後，應保留金額並附上收據。', '金額 0 的訂單也應能走完流程。', '已付款或已取消的訂單不可再付款，且錯誤要說明目前狀態。'], code: c`#[derive(Debug, Clone, PartialEq)]
enum Order {
    Pending { amount: u32 },
    Paid { amount: u32, receipt: String },
    Cancelled,
}

impl Order {
    fn pay(self, receipt: &str) -> Result<Order, Order> {
        match self {
            Order::Pending { amount } => Ok(Order::Paid { amount, receipt: receipt.into() }),
            other => Err(other),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pending_becomes_paid() {
        for amount in [0, 300] {
            let paid = Order::Pending { amount }.pay("R1");
            assert_eq!(paid, Ok(Order::Paid { amount, receipt: "R1".into() }));
        }
    }

    #[test]
    fn other_states_cannot_be_paid() {
        let paid = Order::Paid { amount: 5, receipt: "R1".into() };
        assert_eq!(paid.clone().pay("R2"), Err(paid));
        assert_eq!(Order::Cancelled.pay("R3"), Err(Order::Cancelled));
        assert!(matches!(Order::Pending { amount: 1 }.pay("x"), Ok(Order::Paid { .. })));
    }
}`, debug: 'match 走到意外分支時，先用 dbg!(&value) 看實際變體。注意模式中的小寫名稱是「綁定新變數」而不是比對既有變數，會攔下所有情況；編譯器通常會警告 unreachable pattern。', quiz: ['match x { limit => ... } 中的 limit 代表什麼？', ['與外部變數 limit 比較', '綁定任何值的新變數', '常數', '語法錯誤'], 1, '要和既有變數比較，需寫成 n if n == limit。'] }
  },
  modules: {
    why: '模組（module）用來組織程式並控制可見性：項目預設私有，只有同模組與子模組能使用，加上 pub 才對外公開，pub(crate) 則限於本套件。套件（crate）是編譯單位，可以是執行檔（main.rs）或函式庫（lib.rs）。\n\n檔案對應規則：宣告 mod course; 後，編譯器會找 course.rs 或 course/mod.rs。建議把邏輯放在 lib.rs，main.rs 只負責啟動，這樣整合測試才能引用。內部結構可以自由調整，再用 pub use 重新匯出常用項目，提供使用者穩定而簡短的路徑。',
    code: c`mod course {
    #[derive(Debug)]
    pub struct Course {
        pub title: String,
        hours: u32,
    }

    impl Course {
        pub fn new(title: &str, hours: u32) -> Self {
            Self { title: title.into(), hours: clamp(hours) }
        }
        pub fn hours(&self) -> u32 {
            self.hours
        }
    }

    fn clamp(hours: u32) -> u32 {
        hours.min(limits::MAX_HOURS)
    }

    pub mod limits {
        pub const MAX_HOURS: u32 = 100;
    }

    pub(crate) mod report {
        use super::Course;
        pub fn line(course: &Course) -> String {
            format!("{} ({}h)", course.title, course.hours)
        }
    }
}

use course::{Course, report};

fn main() {
    let course = Course::new("Rust", 500);
    println!("{}", report::line(&course));
    println!("{} {}", course.hours(), course::limits::MAX_HOURS);
}

// 拆成檔案時：
//   src/lib.rs            pub mod course; pub use course::Course;
//   src/course.rs         原本 mod course 內的內容
//   src/course/report.rs  mod report 的內容
//   src/main.rs           use 套件名稱::Course;`,
    out: 'Rust (100h)\n100 100',
    walk: ['hours 欄位私有，外部只能透過 hours() 讀取，上限無法被繞過。', '子模組 report 可以存取父模組的私有欄位，反過來則不行。', 'super 指上一層，crate 指整個套件的根。', '練習時先寫在同一檔，確定邊界後再依註解拆成檔案。'],
    traps: [['建立了 course.rs 卻沒有寫 mod course;', '編譯器不會自動納入該檔案。必須在上層宣告。'], ['遇到私有錯誤就全部加上 pub', '日後任何改動都可能破壞使用者。只公開必要介面。']],
    task: ['寫模組 math：公開函式 square(n: i32) -> i32，並使用私有輔助函式 multiply。', c`mod math {
    fn multiply(a: i32, b: i32) -> i32 {
        a * b
    }

    pub fn square(n: i32) -> i32 {
        multiply(n, n)
    }
}`, ['mod math', 'fn multiply(', 'pub fn square(n: i32) -> i32'], '沒有 pub 的 multiply 只能在 math 內使用。'],
    quiz: ['只想讓同一個套件內的其他模組使用，應如何標示？', ['pub', 'pub(crate)', '什麼都不寫', 'static'], 1, 'pub(crate) 不會成為對外 API。'],
    test: { cases: ['透過公開介面建立與讀取，結果應正確。', '剛好等於上限與超過 1 的時數。', '測試放在模組內的 mod tests，可直接驗證私有函式，不必為了測試而公開。'], code: c`pub mod course {
    pub const MAX_HOURS: u32 = 100;

    pub struct Course {
        hours: u32,
    }

    impl Course {
        pub fn new(hours: u32) -> Self {
            Self { hours: clamp(hours) }
        }
        pub fn hours(&self) -> u32 {
            self.hours
        }
    }

    fn clamp(hours: u32) -> u32 {
        hours.min(MAX_HOURS)
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn private_helper_is_testable() {
            assert_eq!(clamp(100), 100);
            assert_eq!(clamp(101), 100);
            assert_eq!(clamp(0), 0);
        }
    }
}

#[cfg(test)]
mod public_api {
    use super::course::Course;

    #[test]
    fn hides_the_limit_logic() {
        assert_eq!(Course::new(30).hours(), 30);
        assert_eq!(Course::new(u32::MAX).hours(), 100);
    }
}`, debug: 'unresolved import 時，從 crate:: 開始寫完整路徑，逐層確認每個 mod 是否宣告、每一層是否 pub。項目本身是 pub，但上層模組私有時仍無法使用，這種情況最容易漏看。', quiz: ['tests/ 目錄中的整合測試可以使用什麼？', ['所有私有函式', '只有函式庫的公開 API', 'main.rs 的函式', '其他測試檔的內容'], 1, '整合測試視為外部套件，因此也驗證公開介面是否好用。'] }
  },
  'collections-deep-dive': {
    why: '選集合先看使用方式：循序資料用 Vec；依鍵查找用 HashMap；需要依鍵排序或範圍查詢用 BTreeMap；去除重複用 HashSet；兩端增減用 VecDeque；每次取最大值用 BinaryHeap。HashMap 的走訪順序不固定，輸出前要排序。\n\nentry API 是 HashMap 的核心技巧：一次查找就完成「不存在則建立，再修改」，不必先 contains_key 再 insert。HashMap 的鍵必須實作 Eq 與 Hash；查詢時可用借用形式，例如 HashMap<String, _> 可以直接用 &str 查詢，不需配置新字串。',
    code: c`use std::collections::{BTreeMap, BinaryHeap, HashMap, HashSet, VecDeque};

fn main() {
    let text = "tea egg tea milk tea egg";
    let mut counts: HashMap<&str, u32> = HashMap::new();
    for word in text.split(' ') {
        *counts.entry(word).or_insert(0) += 1;
    }
    let mut ranking: Vec<_> = counts.iter().collect();
    ranking.sort_by(|a, b| b.1.cmp(a.1).then(a.0.cmp(b.0)));
    println!("{ranking:?}");

    let mut groups: BTreeMap<usize, Vec<&str>> = BTreeMap::new();
    for word in ["go", "rust", "c", "java"] {
        groups.entry(word.len()).or_default().push(word);
    }
    println!("{groups:?}");
    println!("{:?}", groups.range(2..).next());

    let a: HashSet<i32> = [1, 2, 3].into();
    let b: HashSet<i32> = [2, 3, 4].into();
    let mut common: Vec<_> = a.intersection(&b).copied().collect();
    common.sort_unstable();
    println!("{common:?}");

    let mut queue: VecDeque<_> = [1, 2, 3].into();
    queue.rotate_left(1);
    let mut heap = BinaryHeap::from([3, 9, 5]);
    println!("{queue:?} {:?}", heap.pop());
}`,
    out: '[("tea", 3), ("egg", 2), ("milk", 1)]\n{1: ["c"], 2: ["go"], 4: ["rust", "java"]}\nSome((2, ["go"]))\n[2, 3]\n[2, 3, 1] Some(9)',
    walk: ['entry().or_insert(0) 回傳可變參照，用 * 解參照後加 1。', '排序先比次數（由大到小），同分再比字母，結果才固定。', 'or_default 使用型別的預設值，Vec 就是空的。', 'BTreeMap 依鍵排序，支援 range 範圍查詢。'],
    traps: [['map["x"] 讀取不存在的鍵', '會 panic。用 get 並處理 None。'], ['直接比對 HashMap 走訪出來的順序', '每次執行都可能不同。先收集並排序，或改用 BTreeMap。']],
    task: ['寫 unique(items: &[i32]) -> Vec<i32>：去除重複並保留首次出現的順序。', c`fn unique(items: &[i32]) -> Vec<i32> {
    let mut seen = HashSet::new();
    items.iter().copied().filter(|item| seen.insert(*item)).collect()
}`, ['HashSet::new()', 'seen.insert(', '.filter('], 'insert 第一次加入時回傳 true，正好作為篩選條件。'],
    quiz: ['要統計每個單字出現次數，最簡潔的寫法是什麼？', ['先 contains_key 再 insert', '*map.entry(word).or_insert(0) += 1', '每次建立新 map', '用 Vec 逐一搜尋'], 1, 'entry 只查找一次，也不會忘記處理不存在的情況。'],
    test: { cases: ['計數與排名應正確。', '次數相同時依字母排序，空文字得到空結果。', '大小寫與標點不同的字應視為同一個，避免統計分散。'], code: c`use std::collections::HashMap;

fn ranking(text: &str) -> Vec<(String, u32)> {
    let mut counts: HashMap<String, u32> = HashMap::new();
    for word in text.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()) {
        *counts.entry(word.to_lowercase()).or_default() += 1;
    }
    let mut result: Vec<_> = counts.into_iter().collect();
    result.sort_by(|a, b| b.1.cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pairs(items: &[(&str, u32)]) -> Vec<(String, u32)> {
        items.iter().map(|(w, n)| (w.to_string(), *n)).collect()
    }

    #[test]
    fn ranks_by_count_then_name() {
        assert_eq!(ranking("b a b c a b"), pairs(&[("b", 3), ("a", 2), ("c", 1)]));
        assert_eq!(ranking("b a"), pairs(&[("a", 1), ("b", 1)]));
    }

    #[test]
    fn normalizes_words() {
        assert_eq!(ranking("Tea, tea! TEA"), pairs(&[("tea", 3)]));
        assert!(ranking(" ,. ").is_empty());
    }
}`, debug: '查不到明明存在的鍵時，用 {:?} 印出鍵，檢查空白、大小寫與全形字。測試偶爾失敗多半是依賴 HashMap 順序。效能問題先看是否在迴圈中對 Vec 使用 contains 或 remove(0)，兩者每次都要掃描或搬移。', quiz: ['對 Vec 反覆 remove(0) 為什麼慢？', ['會重新排序', '每次都要把後面所有元素往前搬', '會重新配置', 'Vec 不支援'], 1, '需要從前端取出時應使用 VecDeque。'] }
  },
  'workspace-features': {
    why: '專案變大後，可用 workspace 把多個 crate 放在同一儲存庫，共用一份 Cargo.lock 與 target 目錄。拆分 crate 的理由是邊界清楚、可單獨測試與重複使用，並讓增量編譯更快；只有幾百行時不必急著拆。共用的版本寫在 [workspace.dependencies]，各成員以 workspace = true 引用。\n\nfeature 是可選功能的開關，會在編譯時決定。規則是「只能增加功能」：同一個套件被多處使用時，所有要求的 feature 會合併啟用，因此不可設計成互相排斥，也不可關閉某功能。發布函式庫前要測試 --no-default-features 與 --all-features。',
    code: c`# Cargo.toml（根目錄）
[workspace]
members = ["crates/core", "crates/cli"]
resolver = "3"

[workspace.package]
edition = "2024"
version = "0.1.0"

[workspace.dependencies]
serde = { version = "1", features = ["derive"] }

# crates/core/Cargo.toml
[package]
name = "academy-core"
edition.workspace = true
version.workspace = true

[features]
default = []
json = ["dep:serde"]

[dependencies]
serde = { workspace = true, optional = true }

# crates/core/src/lib.rs
#[cfg_attr(feature = "json", derive(serde::Serialize))]
pub struct Course { pub title: String }

# crates/cli/Cargo.toml
[dependencies]
academy-core = { path = "../core", features = ["json"] }

# 終端機
cargo test --workspace
cargo test -p academy-core --no-default-features
cargo test -p academy-core --all-features
cargo tree -e features -p academy-cli`,
    noRun: true,
    out: 'test result: ok. 3 passed; 0 failed; 0 ignored',
    walk: ['dep:serde 表示啟用 json 時才加入該依賴，且不會自動產生同名 feature。', 'cfg_attr 只在啟用時加上 derive，未啟用就完全沒有 serde。', '成員之間以 path 依賴；要發布到 crates.io 時還需加上 version。', 'cargo tree -e features 可查出是誰開啟了某個 feature。'],
    traps: [['設計 sqlite 與 postgres 兩個互斥的 feature', '合併啟用時就衝突。改為兩者可並存，或拆成不同 crate。'], ['只測試預設 feature', '關閉後常發現缺少 cfg 而無法編譯。CI 要測試多種組合。']],
    task: ['寫 [features] 區段：預設啟用 cli；cli 需要可選依賴 clap；另有空的 metrics。', c`[features]
default = ["cli"]
cli = ["dep:clap"]
metrics = []`, ['default = ["cli"]', 'cli = ["dep:clap"]', 'metrics = []'], '可選依賴在 [dependencies] 還要標示 optional = true。'],
    taskNoRun: true,
    quiz: ['兩個套件分別啟用 academy-core 的 a 與 b feature，編譯結果會怎樣？', ['只有 a', '產生錯誤', 'a 與 b 同時啟用', '都不啟用'], 2, 'Cargo 會合併同一版本的 feature，所以必須能同時運作。'],
    test: { cases: ['預設情況下核心功能應可使用。', '以 cfg! 確認未啟用的功能真的不存在。', '關閉功能時應提供明確訊息，而不是 panic 或默默沒反應。'], code: c`#[derive(Debug, PartialEq)]
pub enum ExportError {
    FeatureDisabled(&'static str),
}

pub fn title_line(title: &str) -> String {
    format!("# {title}")
}

#[cfg(feature = "json")]
pub fn export(title: &str) -> Result<String, ExportError> {
    Ok(format!("{{\"title\":{title:?}}}"))
}

#[cfg(not(feature = "json"))]
pub fn export(_title: &str) -> Result<String, ExportError> {
    Err(ExportError::FeatureDisabled("json"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn core_works_without_features() {
        assert_eq!(title_line("Rust"), "# Rust");
        assert_eq!(title_line(""), "# ");
    }

    #[test]
    fn export_matches_enabled_feature() {
        let result = export("Rust");
        if cfg!(feature = "json") {
            assert_eq!(result, Ok("{\"title\":\"Rust\"}".to_string()));
        } else {
            assert_eq!(result, Err(ExportError::FeatureDisabled("json")));
        }
    }
}`, debug: '同一型別卻出現 expected Course, found Course，通常是依賴了同一套件的兩個版本，用 cargo tree -d 查看重複項目。feature 沒生效則用 cargo tree -e features 確認，並注意 cfg 名稱拼錯時新版編譯器會提出 unexpected cfg 警告。', quiz: ['workspace 的成員共用哪個檔案，以確保版本一致？', ['main.rs', 'Cargo.lock', 'README', 'build.rs'], 1, '整個 workspace 只有一份鎖定檔，所有成員使用相同版本。'] }
  }
};
