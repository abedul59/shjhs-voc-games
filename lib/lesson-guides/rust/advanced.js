import { code as c } from '../code.js';

export default {
  'traits-generics': {
    why: 'trait 描述一組共同行為，泛型讓同一份程式適用於多種型別。fn show<T: Summary>(item: &T) 表示「任何實作 Summary 的型別」，編譯器會為每種實際型別產生專屬版本，稱為靜態分派，沒有執行期成本。\n\n需要在同一個集合放入不同型別時，改用特徵物件 Box<dyn Summary>，執行時才決定呼叫哪個方法，稱為動態分派。trait 可提供預設方法，也能用關聯型別指定附帶的型別，例如 Iterator 的 Item。實作時受孤兒規則限制：trait 或型別至少一個必須是自己定義的，需要繞過時以 newtype 包裝。',
    code: c`trait Summary {
    fn title(&self) -> &str;
    fn summary(&self) -> String {
        format!("《{}》", self.title())
    }
}

struct Course {
    title: String,
}
struct Video {
    title: String,
    minutes: u32,
}

impl Summary for Course {
    fn title(&self) -> &str {
        &self.title
    }
}
impl Summary for Video {
    fn title(&self) -> &str {
        &self.title
    }
    fn summary(&self) -> String {
        format!("{}（{} 分）", self.title, self.minutes)
    }
}

fn print_one(item: &impl Summary) {
    println!("{}", item.summary());
}

fn largest<T: PartialOrd + Copy>(items: &[T]) -> Option<T> {
    let mut iter = items.iter().copied();
    let first = iter.next()?;
    Some(iter.fold(first, |best, item| if item > best { item } else { best }))
}

fn main() {
    print_one(&Course { title: "Rust".into() });
    let list: Vec<Box<dyn Summary>> = vec![
        Box::new(Course { title: "Go".into() }),
        Box::new(Video { title: "所有權".into(), minutes: 12 }),
    ];
    for item in &list {
        println!("{}", item.summary());
    }
    println!("{:?} {:?} {:?}", largest(&[3, 9, 4]), largest(&['a', 'z']), largest::<i32>(&[]));
}`,
    out: '《Rust》\n《Go》\n所有權（12 分）\nSome(9) Some(\'z\') None',
    walk: ['summary 有預設內容，Video 選擇覆寫它。', '&impl Summary 是泛型的簡寫，屬於靜態分派。', 'Vec<Box<dyn Summary>> 可以同時存放 Course 與 Video。', 'PartialOrd 讓 > 可用，Copy 讓值可以直接取出。'],
    traps: [['為只有一種實作的程式先設計 trait', '增加閱讀負擔。等到出現第二種實作或需要測試替身再抽出。'], ['到處使用 Box<dyn Trait>', '有額外配置與間接呼叫。型別固定時用泛型即可。']],
    task: ['定義 trait Area（方法 area(&self) -> f64），為 struct Square(f64) 實作，並寫 total_area(items: &[Box<dyn Area>]) -> f64。', c`trait Area {
    fn area(&self) -> f64;
}

struct Square(f64);

impl Area for Square {
    fn area(&self) -> f64 {
        self.0 * self.0
    }
}

fn total_area(items: &[Box<dyn Area>]) -> f64 {
    items.iter().map(|item| item.area()).sum()
}`, ['trait Area', 'impl Area for Square', '&[Box<dyn Area>]', '.sum()'], '以 self.0 讀取元組結構的欄位。'],
    quiz: ['何時應選擇 Box<dyn Trait> 而不是泛型？', ['任何時候', '同一集合需要存放多種不同型別', '追求最高效能', '只有一種型別'], 1, '泛型的 Vec<T> 只能放同一種 T。'],
    test: { cases: ['預設方法與覆寫的方法都應得到正確內容。', 'largest 對空、單一與相同元素都要正常。', '以自訂的測試替身驗證函式只依賴 trait，而非特定型別。'], code: c`trait Notifier {
    fn send(&self, message: &str) -> Result<(), String>;
}

fn notify_all(notifier: &impl Notifier, names: &[&str]) -> (usize, Vec<String>) {
    let mut errors = Vec::new();
    for name in names {
        if let Err(error) = notifier.send(&format!("Hi {name}")) {
            errors.push(error);
        }
    }
    (names.len() - errors.len(), errors)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::cell::RefCell;

    #[derive(Default)]
    struct Fake {
        sent: RefCell<Vec<String>>,
        reject: &'static str,
    }

    impl Notifier for Fake {
        fn send(&self, message: &str) -> Result<(), String> {
            if !self.reject.is_empty() && message.contains(self.reject) {
                return Err(format!("failed: {message}"));
            }
            self.sent.borrow_mut().push(message.into());
            Ok(())
        }
    }

    #[test]
    fn sends_to_everyone() {
        let fake = Fake::default();
        assert_eq!(notify_all(&fake, &["Amy", "Bo"]).0, 2);
        assert_eq!(*fake.sent.borrow(), ["Hi Amy", "Hi Bo"]);
        assert_eq!(notify_all(&fake, &[]), (0, vec![]));
    }

    #[test]
    fn one_failure_does_not_stop_others() {
        let fake = Fake { reject: "Amy", ..Default::default() };
        let (sent, errors) = notify_all(&fake, &["Amy", "Bo"]);
        assert_eq!((sent, errors.len()), (1, 1));
        assert_eq!(*fake.sent.borrow(), ["Hi Bo"]);
    }
}`, debug: 'trait bound not satisfied 會列出缺少哪個實作，通常加上 derive 或約束即可。方法找不到時，確認 trait 已用 use 引入。not dyn compatible 表示 trait 有泛型方法或回傳 Self，無法做成特徵物件。', quiz: ['測試替身 Fake 為什麼使用 RefCell？', ['加快速度', 'send 只有 &self，仍需要記錄訊息', '支援多執行緒', '避免配置'], 1, 'RefCell 提供內部可變性，讓唯讀參照也能修改內容。'] }
  },
  iterators: {
    why: '迭代器一次產生一個元素，map、filter 這類轉接器是惰性的：只有遇到 collect、sum、for 等消費動作才真正執行。多個轉接器串接後，編譯器會合併成一個迴圈，通常和手寫迴圈一樣快。\n\n三種起點要分清楚：iter() 產生 &T、iter_mut() 產生 &mut T、into_iter() 取得擁有權產生 T。collect 需要知道目標型別，用變數標註或 collect::<Vec<_>>() 指定。鏈結適合資料轉換；有複雜分支、提早離開或多個可變狀態時，一般 for 迴圈反而較清楚。',
    code: c`#[derive(Debug, Clone)]
struct Student {
    name: &'static str,
    class: u32,
    score: u32,
}

fn main() {
    let students = vec![
        Student { name: "Amy", class: 1, score: 92 },
        Student { name: "Bo", class: 2, score: 58 },
        Student { name: "Cat", class: 1, score: 75 },
    ];

    let passed: Vec<&str> = students.iter().filter(|s| s.score >= 60).map(|s| s.name).collect();
    println!("{passed:?}");

    let (high, low): (Vec<_>, Vec<_>) = students.iter().map(|s| s.score).partition(|&n| n >= 70);
    println!("{high:?} {low:?}");

    let best = students.iter().max_by_key(|s| s.score).map(|s| s.name);
    println!("{best:?} {}", students.iter().any(|s| s.class == 3));

    let mut curved = students.clone();
    curved.iter_mut().for_each(|s| s.score = (s.score + 10).min(100));
    println!("{:?}", curved.iter().map(|s| s.score).collect::<Vec<_>>());

    for (rank, student) in students.iter().enumerate().skip(1) {
        print!("{rank}:{} ", student.name);
    }
    println!();
    let lazy = (1..).map(|n| n * n).filter(|n| n % 2 == 1).take(3);
    println!("{:?}", lazy.collect::<Vec<u32>>());
}`,
    out: '["Amy", "Cat"]\n[92, 75] [58]\nSome("Amy") false\n[100, 68, 85]\n1:Bo 2:Cat \n[1, 9, 25]',
    walk: ['partition 一次分成兩個集合，不必過濾兩遍。', 'max_by_key 回傳 Option，因為集合可能是空的。', 'any 找到第一個符合的就停止。', '(1..) 是無限範圍，因為惰性執行，take(3) 之後就會停止。'],
    traps: [['只寫 items.iter().map(...); 卻沒有消費', '什麼都不會執行，編譯器會警告 unused。改用 for 或 for_each。'], ['先 collect 成 Vec 只為了接著再 iter()', '多一次配置。直接繼續串接即可。']],
    task: ['寫 average_passed(scores: &[u32]) -> Option<f64>：計算 60 分以上者的平均，沒有人及格回傳 None。', c`fn average_passed(scores: &[u32]) -> Option<f64> {
    let passed: Vec<u32> = scores.iter().copied().filter(|&s| s >= 60).collect();
    if passed.is_empty() {
        return None;
    }
    Some(passed.iter().sum::<u32>() as f64 / passed.len() as f64)
}`, ['filter(', '>= 60', 'collect()', 'sum::<u32>()'], '先收集及格分數，再判斷是否為空。'],
    quiz: ['iter() 與 into_iter()（用於 Vec）的主要差別是什麼？', ['速度', 'iter 只借用，into_iter 取走擁有權', 'iter 只能走一次', '沒有差別'], 1, '用 into_iter 走訪後，原本的 Vec 就不能再使用。'],
    test: { cases: ['應正確篩選並保留原順序。', '沒有資料、沒有人及格，以及剛好 60 分。', '以計數確認惰性：尋找第一個符合項目時不應走訪全部。'], code: c`fn average_passed(scores: &[u32]) -> Option<f64> {
    let (sum, count) = scores.iter().filter(|&&s| s >= 60).fold((0, 0), |(sum, n), s| (sum + s, n + 1));
    (count > 0).then(|| f64::from(sum) / f64::from(count))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn averages_only_passed() {
        assert_eq!(average_passed(&[60, 80, 10]), Some(70.0));
        assert_eq!(average_passed(&[60]), Some(60.0));
        assert_eq!(average_passed(&[59]), None);
        assert_eq!(average_passed(&[]), None);
    }

    #[test]
    fn stops_at_first_match() {
        let mut visited = 0;
        let found = [1, 2, 3, 4].iter().inspect(|_| visited += 1).find(|&&n| n == 2);
        assert_eq!(found, Some(&2));
        assert_eq!(visited, 2);
    }
}`, debug: '在鏈結中間插入 .inspect(|x| eprintln!("{x:?}")) 可看到每個階段的值。型別錯誤複雜時，把鏈結拆成多個 let 並標註型別。&&s 這類參照層數，可由 iter 產生 &T、filter 再借用一次推得。', quiz: ['測試中 visited 為 2，證明了什麼？', ['清單有 2 個元素', 'find 找到後就停止走訪', 'iter 執行兩次', '有兩個符合'], 1, '惰性執行只處理需要的元素。'] }
  },
  'smart-pointers': {
    why: '智慧指標在指標之外附加管理能力。Box<T> 把資料放到堆積，用於遞迴型別或特徵物件；Rc<T> 以參照計數允許多個擁有者，只限單執行緒，跨執行緒使用 Arc<T>；Weak<T> 不增加計數，用來打破循環。\n\nRefCell<T> 把借用規則的檢查延到執行期，讓只有 & 參照時也能修改內容，但違反規則會 panic。Rc<RefCell<T>> 是常見組合，也容易讓資料流變得難追蹤。優先順序是：一般擁有與借用、以索引或編號連結資料，最後才使用共享可變。',
    code: c`use std::{cell::RefCell, rc::{Rc, Weak}};

enum List {
    Node(i32, Box<List>),
    End,
}

impl List {
    fn sum(&self) -> i32 {
        match self {
            List::Node(value, next) => value + next.sum(),
            List::End => 0,
        }
    }
}

struct Folder {
    name: String,
    parent: RefCell<Weak<Folder>>,
    children: RefCell<Vec<Rc<Folder>>>,
}

fn folder(name: &str) -> Rc<Folder> {
    Rc::new(Folder { name: name.into(), parent: RefCell::default(), children: RefCell::default() })
}

fn add(parent: &Rc<Folder>, child: Rc<Folder>) {
    *child.parent.borrow_mut() = Rc::downgrade(parent);
    parent.children.borrow_mut().push(child);
}

fn main() {
    let list = List::Node(1, Box::new(List::Node(2, Box::new(List::End))));
    println!("{}", list.sum());

    let root = folder("root");
    let docs = folder("docs");
    add(&root, Rc::clone(&docs));
    let parent = docs.parent.borrow().upgrade().map(|p| p.name.clone());
    println!("{parent:?} strong={} weak={}", Rc::strong_count(&docs), Rc::weak_count(&root));
    println!("{}", root.children.borrow().len());
    drop(root);
    println!("{} strong={}", docs.parent.borrow().upgrade().is_none(), Rc::strong_count(&docs));

    let cell = RefCell::new(1);
    let reading = cell.borrow();
    println!("{} {}", *reading, cell.try_borrow_mut().is_err());
}`,
    out: '3\nSome("root") strong=2 weak=1\n1\ntrue strong=1\n1 true',
    walk: ['List 若不用 Box，大小就會無限大，無法編譯。', '子節點以 Weak 指向父節點，因此 drop(root) 能真正釋放。', 'upgrade 回傳 Option，父節點消失後就是 None。', 'try_borrow_mut 回報衝突而不是 panic。'],
    traps: [['父子兩個方向都使用 Rc', '計數永遠不歸零，造成記憶體洩漏。回指方向使用 Weak。'], ['在持有 borrow() 時呼叫會 borrow_mut() 的函式', '執行時 panic。縮小借用範圍，先取出需要的值。']],
    task: ['定義 struct Counter { value: RefCell<u32> }，方法 hit(&self) -> u32 加 1 並回傳新值。', c`struct Counter {
    value: RefCell<u32>,
}

impl Counter {
    fn hit(&self) -> u32 {
        let mut value = self.value.borrow_mut();
        *value += 1;
        *value
    }
}`, ['value: RefCell<u32>', 'fn hit(&self) -> u32', 'borrow_mut()'], 'borrow_mut 取得可變借用，用 * 修改內容。'],
    quiz: ['樹狀結構的子節點指向父節點，應使用什麼？', ['Rc', 'Box', 'Weak', 'Arc<Mutex>'], 2, 'Weak 不增加強計數，能避免循環參照。'],
    test: { cases: ['多個擁有者應看到同一份修改。', '最後一個擁有者離開後才釋放。', '循環結構使用 Weak 時應能釋放；重複可變借用應被偵測。'], code: c`use std::{cell::{Cell, RefCell}, rc::{Rc, Weak}};

struct Node<'a> {
    parent: RefCell<Weak<Node<'a>>>,
    children: RefCell<Vec<Rc<Node<'a>>>>,
    dropped: &'a Cell<u32>,
}

impl Drop for Node<'_> {
    fn drop(&mut self) {
        self.dropped.set(self.dropped.get() + 1);
    }
}

fn node(dropped: &Cell<u32>) -> Rc<Node<'_>> {
    Rc::new(Node { parent: RefCell::default(), children: RefCell::default(), dropped })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn owners_share_changes() {
        let a = Rc::new(RefCell::new(vec![1]));
        let b = Rc::clone(&a);
        b.borrow_mut().push(2);
        assert_eq!(*a.borrow(), [1, 2]);
        let _reading = a.borrow();
        assert!(b.try_borrow_mut().is_err());
    }

    #[test]
    fn tree_is_released() {
        let dropped = Cell::new(0);
        let root = node(&dropped);
        let child = node(&dropped);
        *child.parent.borrow_mut() = Rc::downgrade(&root);
        root.children.borrow_mut().push(Rc::clone(&child));
        assert!(child.parent.borrow().upgrade().is_some());
        drop(root);
        assert_eq!(dropped.get(), 1);
        assert!(child.parent.borrow().upgrade().is_none());
        drop(child);
        assert_eq!(dropped.get(), 2);
    }
}`, debug: 'already borrowed: BorrowMutError 表示仍有借用存活，檢查 match cell.borrow().x { ... } 這種把借用延長到整個區塊的寫法，先存成區域變數。懷疑洩漏時，印出 Rc::strong_count 或在 Drop 中計數。', quiz: ['RefCell 違反借用規則時會怎樣？', ['編譯錯誤', '執行時 panic', '自動等待', '資料損壞'], 1, '檢查延到執行期；try_borrow 系列可改為回傳錯誤。'] }
  },
  concurrency: {
    why: 'Rust 的型別系統會在編譯時阻止資料競爭：要跨執行緒傳遞的型別必須是 Send，共享參照必須是 Sync。Rc 不是 Send，因此誤用會直接無法編譯，而不是偶發錯誤。\n\n基本工具有三種：thread::spawn 建立執行緒並以 join 等待；thread::scope 讓執行緒直接借用區域變數，結束前保證全部完成；Arc<Mutex<T>> 或 channel 處理共享與溝通。CPU 密集工作適合執行緒，大量等待網路或磁碟的工作適合 async。先確認單執行緒版本正確，再加上並行。',
    code: c`use std::{sync::{Arc, Mutex, mpsc}, thread};

fn parallel_sum(items: &[u64], workers: usize) -> u64 {
    let size = items.len().div_ceil(workers.max(1)).max(1);
    thread::scope(|scope| {
        let handles: Vec<_> = items
            .chunks(size)
            .map(|chunk| scope.spawn(move || chunk.iter().sum::<u64>()))
            .collect();
        handles.into_iter().map(|h| h.join().expect("worker panicked")).sum()
    })
}

fn main() {
    let items: Vec<u64> = (1..=1000).collect();
    println!("{}", parallel_sum(&items, 4));

    let count = Arc::new(Mutex::new(0));
    let handles: Vec<_> = (0..4)
        .map(|_| {
            let count = Arc::clone(&count);
            thread::spawn(move || {
                for _ in 0..100 {
                    *count.lock().unwrap() += 1;
                }
            })
        })
        .collect();
    for handle in handles {
        handle.join().unwrap();
    }
    println!("{}", count.lock().unwrap());

    let (sender, receiver) = mpsc::channel();
    for id in 0..3 {
        let sender = sender.clone();
        thread::spawn(move || sender.send(id * 10).unwrap());
    }
    drop(sender);
    let mut results: Vec<i32> = receiver.iter().collect();
    results.sort();
    println!("{results:?}");

    let failed = thread::spawn(|| if true { panic!("boom") }).join();
    println!("{}", failed.is_err());
}`,
    out: '500500\n400\n[0, 10, 20]\ntrue',
    walk: ['scope 結束前會等待所有執行緒，因此可以安全借用 items。', 'Arc::clone 只增加計數，每個執行緒各持有一份。', '主執行緒要 drop(sender)，否則 receiver 會永遠等待。', '子執行緒的 panic 不會中止主程式，由 join 回傳 Err（訊息會寫到 stderr）。'],
    traps: [['spawn 之後沒有 join', 'main 結束時其他執行緒會被直接中斷。'], ['持有鎖的期間進行網路或磁碟操作', '其他執行緒全部等待。先複製需要的資料再放開鎖。']],
    task: ['寫 parallel_count(texts: &[String], word: &str) -> usize：用 thread::scope 為每段文字開一個執行緒，加總 word 出現次數。', c`fn parallel_count(texts: &[String], word: &str) -> usize {
    std::thread::scope(|scope| {
        let handles: Vec<_> = texts
            .iter()
            .map(|text| scope.spawn(move || text.matches(word).count()))
            .collect();
        handles.into_iter().map(|h| h.join().unwrap()).sum()
    })
}`, ['thread::scope(', 'scope.spawn(', '.matches(word).count()', '.join()'], '先收集所有 handle 再 join，才會真正並行。'],
    quiz: ['為什麼要先 collect 全部 handle，再逐一 join？', ['語法規定', '迭代器是惰性的，否則會變成啟動一個就等待一個', '節省記憶體', '避免 panic'], 1, 'collect 讓所有執行緒先啟動，之後才等待。'],
    test: { cases: ['並行加總應與循序結果相同。', '空資料、執行緒數為 0 或多於資料筆數。', '工作執行緒 panic 時，錯誤應傳回呼叫端而非遺失。'], code: c`use std::thread;

fn parallel_sum(items: &[u64], workers: usize) -> Result<u64, String> {
    let size = items.len().div_ceil(workers.max(1)).max(1);
    thread::scope(|scope| {
        let handles: Vec<_> = items.chunks(size).map(|part| {
            scope.spawn(move || part.iter().try_fold(0_u64, |sum, n| sum.checked_add(*n)).expect("overflow"))
        }).collect();
        handles.into_iter().map(|h| h.join().map_err(|_| "worker panicked".to_string())).sum()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_sequential_sum() {
        let items: Vec<u64> = (1..=101).collect();
        for workers in [0, 1, 3, 101, 500] {
            assert_eq!(parallel_sum(&items, workers), Ok(5151), "{workers} workers");
        }
        assert_eq!(parallel_sum(&[], 4), Ok(0));
    }

    #[test]
    fn reports_worker_panic() {
        let result = parallel_sum(&[u64::MAX, 1], 1);
        assert_eq!(result, Err("worker panicked".to_string()));
    }
}`, debug: 'cannot be sent between threads safely 會指出哪個型別不是 Send，常見是 Rc 或 RefCell，改用 Arc 與 Mutex。程式卡住時，檢查 channel 是否還有未 drop 的 sender，以及是否以不同順序取得多把鎖。', quiz: ['mpsc receiver.iter() 何時會結束？', ['收到 100 筆後', '所有 sender 都被釋放之後', '1 秒後', '永遠不會'], 1, '只要還有任何 sender 存在，接收端就會繼續等待。'] }
  },
  'closures-fn-traits': {
    why: '閉包會捕獲外部變數，並依使用方式自動決定捕獲方法，對應三個 trait：只讀取的是 Fn，可重複呼叫；會修改捕獲內容的是 FnMut；會消耗捕獲內容的是 FnOnce，只能呼叫一次。Fn 也符合 FnMut，FnMut 也符合 FnOnce。\n\n參數應要求最寬鬆的限制：只呼叫一次就寫 FnOnce，會呼叫多次才寫 FnMut 或 Fn。閉包每個都是獨特型別，回傳時用 impl Fn(...)，需要存入集合則用 Box<dyn Fn(...)>。加上 move 會強制取得擁有權，常用於執行緒與回傳的閉包。',
    code: c`type Rule = Box<dyn Fn(u32) -> bool>;

fn make_adder(amount: i32) -> impl Fn(i32) -> i32 {
    move |n| n + amount
}

fn retry<T, E>(times: u32, mut action: impl FnMut(u32) -> Result<T, E>) -> Result<T, E> {
    let mut attempt = 1;
    loop {
        match action(attempt) {
            Ok(value) => return Ok(value),
            Err(error) if attempt >= times => return Err(error),
            Err(_) => attempt += 1,
        }
    }
}

fn compose<A, B, C>(f: impl Fn(A) -> B, g: impl Fn(B) -> C) -> impl Fn(A) -> C {
    move |x| g(f(x))
}

fn main() {
    let add_five = make_adder(5);
    println!("{} {}", add_five(1), add_five(10));

    let mut log = Vec::new();
    let result: Result<&str, String> = retry(3, |attempt| {
        log.push(attempt);
        if attempt < 3 { Err(format!("fail {attempt}")) } else { Ok("done") }
    });
    println!("{result:?} {log:?}");

    let label = compose(|n: i32| n * 2, |n| format!("<{n}>"));
    println!("{}", label(21));

    let rules: Vec<(&str, Rule)> =
        vec![("even", Box::new(|n| n % 2 == 0)), ("big", Box::new(|n| n > 10))];
    for (name, rule) in &rules {
        print!("{name}={} ", rule(8));
    }
    println!();

    let text = String::from("owned");
    let consume = move || text;
    println!("{}", consume());
    println!("{:?}", ["1", "x"].map(str::parse::<i32>).map(|r| r.is_ok()));
}`,
    out: '6 15\nOk("done") [1, 2, 3]\n<42>\neven=true big=false \nowned\n[true, false]',
    walk: ['make_adder 一定要 move，否則 amount 在函式結束後就不存在。', 'retry 的閉包會修改 log，所以參數是 FnMut，並標示 mut action。', 'consume 把 text 交出去，因此只能呼叫一次（FnOnce）。', '一般函式也能當閉包傳入，例如 str::parse。'],
    traps: [['參數寫 impl Fn，呼叫端卻需要修改變數', '限制過嚴。改成 FnMut。'], ['閉包在迴圈中 move 了同一個 String', '第二次就無法使用。迴圈內先 clone 再 move。']],
    task: ['寫 apply_twice(mut f: impl FnMut(i32) -> i32, value: i32) -> i32：對 value 連續套用兩次。', c`fn apply_twice(mut f: impl FnMut(i32) -> i32, value: i32) -> i32 {
    let first = f(value);
    f(first)
}`, ['mut f: impl FnMut(i32) -> i32', 'let first = f(value);', 'f(first)'], '呼叫 FnMut 需要可變借用，因此參數要加 mut。'],
    quiz: ['閉包把捕獲的 String 回傳出去，屬於哪一種？', ['Fn', 'FnMut', 'FnOnce', '都不是'], 2, '擁有權交出後就無法再次呼叫。'],
    test: { cases: ['第三次成功時應得到結果，並恰好呼叫 3 次。', '第一次就成功，以及次數設為 1。', '全部失敗時應回傳最後一次的錯誤，不可多試。'], code: c`fn retry<T, E>(times: u32, mut action: impl FnMut(u32) -> Result<T, E>) -> Result<T, E> {
    let mut attempt = 1;
    loop {
        match action(attempt) {
            Ok(value) => return Ok(value),
            Err(error) if attempt >= times => return Err(error),
            Err(_) => attempt += 1,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(times: u32, succeed_at: u32) -> (Result<u32, u32>, u32) {
        let mut calls = 0;
        let result = retry(times, |attempt| {
            calls += 1;
            if attempt == succeed_at { Ok(attempt) } else { Err(attempt) }
        });
        (result, calls)
    }

    #[test]
    fn stops_after_success() {
        assert_eq!(run(5, 3), (Ok(3), 3));
        assert_eq!(run(5, 1), (Ok(1), 1));
        assert_eq!(run(1, 1), (Ok(1), 1));
    }

    #[test]
    fn returns_last_error() {
        assert_eq!(run(3, 9), (Err(3), 3));
        assert_eq!(run(0, 9), (Err(1), 1));
    }
}`, debug: 'expected a closure that implements Fn, but only implements FnOnce 的錯誤會指出是哪個變數被移出閉包；改成借用或 clone。closure may outlive the current function 則提示要加 move。', quiz: ['在這份實作中，retry(0, ...) 會怎樣？', ['完全不執行', '仍執行一次', '無限重試', 'panic'], 1, '先執行再檢查次數；此行為應在文件中說明，並由測試固定下來。'] }
  },
  'iterator-toolbox': {
    why: '熟悉常用轉接器能省去許多手寫索引：zip 配對兩個來源，chain 串接，flat_map 展開巢狀資料，scan 保留累積狀態，take_while 遇到不符合就停止，step_by 間隔取值，rev 反向，peekable 可預先看下一個。fold 是最通用的彙總，try_fold 可以提早結束。\n\n自訂型別只要實作 Iterator 的 next，就自動擁有所有方法。函式可回傳 impl Iterator<Item = T> 讓呼叫端決定要不要收集，避免產生中間的 Vec。若同一段鏈結讀起來超過五、六步，拆成具名函式會更好懂。',
    code: c`struct Fibonacci {
    current: u64,
    next: u64,
}

impl Iterator for Fibonacci {
    type Item = u64;
    fn next(&mut self) -> Option<u64> {
        let value = self.current;
        self.current = self.next;
        self.next = value.checked_add(self.next)?;
        Some(value)
    }
}

fn evens(limit: u32) -> impl DoubleEndedIterator<Item = u32> {
    (0..limit).step_by(2)
}

fn main() {
    let fib = Fibonacci { current: 0, next: 1 };
    println!("{:?}", fib.skip(5).take_while(|n| *n < 60).collect::<Vec<_>>());

    let names = ["Amy", "Bo", "Cat"];
    let scores = [90, 75];
    println!("{:?}", names.iter().zip(scores).collect::<Vec<_>>());

    let running: Vec<i32> = [5, 3, -2]
        .iter()
        .scan(0, |total, n| {
            *total += n;
            Some(*total)
        })
        .collect();
    println!("{running:?}");

    let tags: Vec<&str> = ["a,b", "c"].iter().flat_map(|line| line.split(',')).collect();
    println!("{tags:?} {:?}", evens(7).chain([99]).next_back());

    let total = [100_u8, 100, 100].iter().try_fold(0_u8, |sum, n| sum.checked_add(*n));
    println!("{total:?}");
    println!("{:?}", names.iter().rposition(|n| n.len() == 3));
    println!("{}", [1, 2, 2, 5].is_sorted());
}`,
    out: '[5, 8, 13, 21, 34, 55]\n[("Amy", 90), ("Bo", 75)]\n[5, 8, 6]\n["a", "b", "c"] Some(99)\nNone\nSome(2)\ntrue',
    walk: ['Fibonacci 只實作 next，就能使用 skip、take_while 等方法。', 'zip 以較短的一方為準，Cat 沒有對應分數就被略過。', 'scan 的第一個參數是可變狀態，適合累計值。', 'try_fold 在溢位時得到 None 並立即停止。'],
    traps: [['用 zip 合併長度應相同的資料卻未檢查', '多出的部分會悄悄消失。先比較長度。'], ['對無限迭代器呼叫 collect、count 或 max', '永遠不會結束。先加上 take 或 take_while。']],
    task: ['寫 running_max(items: &[i32]) -> Vec<i32>：每個位置為到目前為止的最大值，使用 scan。', c`fn running_max(items: &[i32]) -> Vec<i32> {
    items
        .iter()
        .scan(i32::MIN, |best, &item| {
            *best = item.max(*best);
            Some(*best)
        })
        .collect()
}`, ['.scan(i32::MIN', 'item.max(*best)', 'Some(*best)', '.collect()'], '以最小整數作為起始狀態。'],
    quiz: ['zip 的兩個來源長度不同時會怎樣？', ['panic', '以較短者為準，其餘略過', '補上預設值', '編譯錯誤'], 1, '需要保留全部時，要自行處理長度差異。'],
    test: { cases: ['累計最大值與費氏數列的前幾項應正確。', '空資料、單一元素與全部負數。', '費氏數列接近 u64 上限時應正常結束，不可溢位 panic。'], code: c`struct Fibonacci(Option<(u64, u64)>);

impl Iterator for Fibonacci {
    type Item = u64;
    fn next(&mut self) -> Option<u64> {
        let (current, next) = self.0?;
        self.0 = current.checked_add(next).map(|sum| (next, sum));
        Some(current)
    }
}

fn running_max(items: &[i32]) -> Vec<i32> {
    items.iter().scan(i32::MIN, |best, &item| {
        *best = item.max(*best);
        Some(*best)
    }).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tracks_maximum() {
        assert_eq!(running_max(&[3, 1, 5, 4]), [3, 3, 5, 5]);
        assert_eq!(running_max(&[-5, -9]), [-5, -5]);
        assert!(running_max(&[]).is_empty());
    }

    #[test]
    fn fibonacci_ends_without_overflow() {
        let first: Vec<u64> = Fibonacci(Some((0, 1))).take(7).collect();
        assert_eq!(first, [0, 1, 1, 2, 3, 5, 8]);
        let mut all = Fibonacci(Some((0, 1)));
        let last = all.by_ref().last().unwrap();
        assert!(last > u64::MAX / 4);
        assert_eq!(all.next(), None);
    }
}`, debug: '鏈結結果為空時，從最前面起逐段 collect 或加上 inspect，找出哪一步把資料濾掉。take_while 會停在第一個不符合的元素，若想要的是全部符合者，應使用 filter。', quiz: ['by_ref() 在測試中的用途是什麼？', ['複製迭代器', '借用迭代器，讓之後還能繼續使用', '反向走訪', '加快速度'], 1, 'last 會消耗迭代器；借用後才能再呼叫 next。'] }
  },
  'declarative-macros': {
    why: 'macro_rules! 以模式比對語法，在編譯時產生程式碼。它適合函式做不到的事：可變數量的參數、重複產生多個相似的 impl 或測試、以及接收型別與識別字本身。\n\n模式由片段組成：$name:ident 是識別字，$value:expr 是運算式，$t:ty 是型別；$( ... ),* 表示以逗號分隔重複，結尾加 $(,)? 可接受尾端逗號。巨集的缺點是錯誤訊息較難懂、編輯器支援較弱，因此能用函式或泛型時就不要用巨集。需要解析 struct 內容產生程式時，才使用程序式巨集（derive）。',
    code: c`use std::collections::BTreeMap;

macro_rules! map {
    ($($key:expr => $value:expr),* $(,)?) => {{
        let mut result = BTreeMap::new();
        $( result.insert($key, $value); )*
        result
    }};
}

macro_rules! max {
    ($one:expr) => { $one };
    ($first:expr, $($rest:expr),+) => {{
        let first = $first;
        let rest = max!($($rest),+);
        if first > rest { first } else { rest }
    }};
}

trait Unit {
    const LABEL: &'static str;
}

macro_rules! units {
    ($($name:ident => $label:literal),+ $(,)?) => {
        $(
            struct $name;
            impl Unit for $name {
                const LABEL: &'static str = $label;
            }
        )+
    };
}

units! { Minute => "分", Hour => "時" }

fn next_id(counter: &mut u32) -> u32 {
    *counter += 1;
    *counter
}

fn main() {
    let scores = map! { "Amy" => 90, "Bo" => 80, };
    println!("{scores:?}");
    let mut counter = 0;
    println!("{} {counter}", max!(3, next_id(&mut counter), 2));
    println!("{}{}", Minute::LABEL, Hour::LABEL);
}`,
    out: '{"Amy": 90, "Bo": 80}\n3 1\n分時',
    walk: ['雙層大括號讓展開結果成為一個區塊運算式，可直接指派。', 'max! 以遞迴處理任意數量的參數。', '先把 $first 存進變數，運算式只會求值一次，因此 counter 是 1。', 'units! 一次產生兩個 struct 與對應的 impl。'],
    traps: [['在巨集中多次直接使用 $x', '若傳入有副作用的運算式會執行多次。先用 let 綁定。'], ['用巨集取代普通函式', '失去型別提示與清楚的錯誤位置。固定參數就寫函式。']],
    task: ['寫巨集 sum!，接受一個以上以逗號分隔的運算式並回傳總和，例如 sum!(1, 2, 3)，允許尾端逗號。', c`macro_rules! sum {
    ($($value:expr),+ $(,)?) => {
        0 $( + $value )+
    };
}`, ['macro_rules! sum', '$($value:expr),+', '$(,)?', '$( + $value )+'], '以 0 開頭，再對每個值重複加上「+ 值」。'],
    quiz: ['$($x:expr),* 中的 * 代表什麼？', ['乘法', '出現零次或多次', '至少一次', '任意型別'], 1, '至少一次要使用 +，最多一次則是 ?。'],
    test: { cases: ['一個、兩個與多個參數都應得到正確結果。', '尾端逗號與空的 map!。', '有副作用的運算式只能執行一次。'], code: c`use std::collections::BTreeMap;

macro_rules! map {
    ($($key:expr => $value:expr),* $(,)?) => {
        BTreeMap::from([$(($key, $value)),*])
    };
}

macro_rules! max {
    ($one:expr $(,)?) => { $one };
    ($first:expr, $($rest:expr),+ $(,)?) => {{
        let (first, rest) = ($first, max!($($rest),+));
        if first > rest { first } else { rest }
    }};
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_different_counts() {
        assert_eq!(max!(7), 7);
        assert_eq!(max!(1, 9, 4,), 9);
        let empty: BTreeMap<&str, i32> = map! {};
        assert!(empty.is_empty());
        assert_eq!(map! { "a" => 1, "a" => 2 }["a"], 2);
    }

    #[test]
    fn evaluates_each_expression_once() {
        let mut calls = 0;
        let mut next = || {
            calls += 1;
            calls
        };
        assert_eq!(max!(next(), 0, next()), 2);
        assert_eq!(calls, 2);
    }
}`, debug: '用 cargo expand（需另外安裝）查看展開後的程式碼，是最有效的方法。no rules expected the token 會標出不符合的位置，通常是分隔符號或片段種類錯誤。', quiz: ['為什麼巨集常寫成雙層大括號 {{ }}？', ['跳脫字元', '內層形成區塊，可包含多個敘述並產生一個值', '加快編譯', '語法規定'], 1, '外層是巨集規則的界線，內層才是產生的程式碼。'] }
  },
  'unsafe-contracts': {
    why: 'unsafe 並不關閉借用檢查，只多開放少數能力：解參照裸指標、呼叫 unsafe 函式、存取可變靜態變數、實作 unsafe trait 與讀取 union。它的意思是「編譯器無法驗證，由我保證規則成立」。違反規則會造成未定義行為，可能看似正常，換個編譯選項就出錯。\n\n正確做法是把 unsafe 縮到最小，包成安全的 API，讓任何使用方式都不會觸發未定義行為。每個 unsafe 區塊上方寫 // SAFETY: 說明理由，unsafe fn 的文件則寫 # Safety 列出呼叫者的責任。大多數應用程式不需要寫 unsafe。',
    code: c`/// 將切片分成兩個互不重疊的可變部分。
fn split_pair(items: &mut [i32], middle: usize) -> Option<(&mut [i32], &mut [i32])> {
    let len = items.len();
    if middle > len {
        return None;
    }
    let ptr = items.as_mut_ptr();
    // SAFETY: middle <= len，因此兩段都在原切片內且不重疊；
    // items 的可變借用延續到回傳值，期間沒有其他人能存取。
    unsafe {
        Some((
            std::slice::from_raw_parts_mut(ptr, middle),
            std::slice::from_raw_parts_mut(ptr.add(middle), len - middle),
        ))
    }
}

/// 不檢查邊界地取得元素。
///
/// # Safety
///
/// ´index´ 必須小於 ´items.len()´。
unsafe fn get_fast(items: &[i32], index: usize) -> i32 {
    debug_assert!(index < items.len());
    // SAFETY: 由呼叫者保證 index 在範圍內。
    unsafe { *items.get_unchecked(index) }
}

fn sum_even_positions(items: &[i32]) -> i32 {
    (0..items.len())
        .step_by(2)
        // SAFETY: index 來自 0..items.len()。
        .map(|index| unsafe { get_fast(items, index) })
        .sum()
}

fn main() {
    let mut data = [1, 2, 3, 4, 5];
    if let Some((left, right)) = split_pair(&mut data, 2) {
        left[0] = 10;
        right[0] = 30;
    }
    println!("{data:?} {}", split_pair(&mut data, 6).is_none());
    println!("{}", sum_even_positions(&data));
}`,
    out: '[10, 2, 30, 4, 5] true\n45',
    walk: ['先檢查 middle，再進入 unsafe；安全函式不可信任呼叫者。', '標準庫的 split_at_mut 就是這樣實作，實務上直接使用它。', 'debug_assert 在開發時協助抓出違約，release 版則移除。', 'sum_even_positions 對外完全安全，責任留在內部。'],
    traps: [['用 unsafe 繞過借用檢查器的錯誤', '等於把編譯錯誤換成未定義行為。應重新設計資料流。'], ['安全函式的文件寫「請勿傳入 0」', '安全函式必須自己檢查；做不到就標示為 unsafe fn。']],
    task: ['寫安全函式 first_byte(data: &[u8]) -> Option<u8>：先檢查是否為空，再以裸指標讀取，並附 SAFETY 說明。', c`fn first_byte(data: &[u8]) -> Option<u8> {
    if data.is_empty() {
        return None;
    }
    // SAFETY: 切片不是空的，因此指標指向有效且已初始化的位元組。
    Some(unsafe { *data.as_ptr() })
}`, ['data.is_empty()', '// SAFETY:', 'unsafe { *data.as_ptr() }'], '空切片的指標不能解參照，必須先檢查。'],
    quiz: ['unsafe 區塊裡，借用檢查器會怎樣？', ['完全關閉', '仍然檢查一般參照', '只發出警告', '改在執行時檢查'], 1, 'unsafe 只多開放幾種操作，其他規則不變。'],
    test: { cases: ['一般切割後，兩邊修改都應反映在原資料。', '切割點為 0 與剛好等於長度。', '超出範圍應回傳 None；另外以 Miri 執行檢查未定義行為。'], code: c`fn split_pair(items: &mut [i32], middle: usize) -> Option<(&mut [i32], &mut [i32])> {
    let len = items.len();
    if middle > len {
        return None;
    }
    let ptr = items.as_mut_ptr();
    // SAFETY: middle <= len，兩段都在範圍內且不重疊。
    unsafe {
        Some((
            std::slice::from_raw_parts_mut(ptr, middle),
            std::slice::from_raw_parts_mut(ptr.add(middle), len - middle),
        ))
    }
}

// 進一步檢查：cargo +nightly miri test
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn agrees_with_standard_library() {
        for middle in 0..=4 {
            let (mut a, mut b) = ([1, 2, 3, 4], [1, 2, 3, 4]);
            let ours = split_pair(&mut a, middle).unwrap();
            assert_eq!(ours, b.split_at_mut(middle), "middle {middle}");
        }
    }

    #[test]
    fn writes_both_sides_and_checks_bounds() {
        let mut data = [1, 2, 3];
        let (left, right) = split_pair(&mut data, 1).unwrap();
        std::mem::swap(&mut left[0], &mut right[1]);
        assert_eq!(data, [3, 2, 1]);
        assert!(split_pair(&mut data, 4).is_none());
        assert!(split_pair(&mut [], 0).is_some());
    }
}`, debug: '在 debug 正常、release 才出錯，是未定義行為的典型徵兆。使用 cargo +nightly miri test，它會指出越界、別名衝突與未初始化讀取的確切位置。逐一檢查每個 SAFETY 說明，是否真的在所有路徑成立。', quiz: ['一般測試全部通過，能證明 unsafe 正確嗎？', ['能', '不能，未定義行為可能暫時看似正常', '只要覆蓋率 100% 就能', 'release 通過就能'], 1, '要搭配 Miri、清楚的安全理由與程式審查。'] }
  },
  'ffi-boundaries': {
    why: 'FFI 讓 Rust 呼叫 C 函式庫，或讓其他語言呼叫 Rust，雙方以 C ABI 溝通。對外函式要寫 extern "C" 並加上 #[unsafe(no_mangle)]，傳遞的 struct 加上 #[repr(C)] 以固定欄位排列；字串使用以 0 結尾的 CString 與 CStr。\n\n邊界最重要的是約定：指標能否為空、誰負責釋放、有效到何時。Rust 配置的記憶體必須由 Rust 釋放。panic 不可越過邊界，應以 catch_unwind 攔下並轉成錯誤碼。建議分兩層：最薄的原始宣告，以及用 Drop 管理資源、回傳 Result 的安全包裝。',
    code: c`use std::{ffi::{CStr, CString, c_char, c_int}, panic, ptr};

unsafe extern "C" {
    fn strlen(text: *const c_char) -> usize;
    fn abs(value: c_int) -> c_int;
}

fn c_length(text: &str) -> Option<usize> {
    let text = CString::new(text).ok()?;
    // SAFETY: CString 保證以 0 結尾，且在呼叫期間有效。
    Some(unsafe { strlen(text.as_ptr()) })
}

/// 回傳的字串必須以 ´greeting_free´ 釋放；失敗時回傳 null。
///
/// # Safety
///
/// ´name´ 必須為 null，或指向以 0 結尾的有效字串。
#[unsafe(no_mangle)]
pub unsafe extern "C" fn greeting_new(name: *const c_char) -> *mut c_char {
    if name.is_null() {
        return ptr::null_mut();
    }
    // SAFETY: 已排除 null，其餘由呼叫者保證。
    let name = unsafe { CStr::from_ptr(name) };
    panic::catch_unwind(|| {
        let text = format!("Hello, {}!", name.to_str().ok()?);
        Some(CString::new(text).ok()?.into_raw())
    })
    .ok()
    .flatten()
    .unwrap_or(ptr::null_mut())
}

/// # Safety
///
/// ´text´ 必須來自 ´greeting_new´，而且只能釋放一次。
#[unsafe(no_mangle)]
pub unsafe extern "C" fn greeting_free(text: *mut c_char) {
    if !text.is_null() {
        // SAFETY: 由呼叫者保證來源與次數。
        drop(unsafe { CString::from_raw(text) });
    }
}

fn main() {
    // SAFETY: abs 沒有指標；-7 不是最小整數。
    println!("{:?} {:?} {}", c_length("Rust"), c_length("a\0b"), unsafe { abs(-7) });
    // SAFETY: 傳入有效的 C 字串，並恰好釋放一次。
    unsafe {
        let text = greeting_new(c"Amy".as_ptr());
        println!("{}", CStr::from_ptr(text).to_str().unwrap());
        greeting_free(text);
        println!("{}", greeting_new(ptr::null()).is_null());
    }
}`,
    out: 'Some(4) None 7\nHello, Amy!\ntrue',
    walk: ['CString::new 會拒絕中間含 0 的文字，所以第二個結果是 None。', 'into_raw 把擁有權交給 C 端，from_raw 再取回來釋放。', 'c"Amy" 是 C 字串常值，自動以 0 結尾。', '實務上用 bindgen 由 .h 產生宣告，用 cbindgen 由 Rust 產生 .h。'],
    traps: [['CString::new("x").unwrap().as_ptr() 存起來再使用', '暫時值在該行結束就釋放，指標懸空。先把 CString 存入變數。'], ['讓 C 的 free 釋放 Rust 配置的記憶體', '配置器可能不同。提供專用的釋放函式。']],
    task: ['寫 pub extern "C" fn add_checked(a: i32, b: i32, out: *mut i32) -> i32（unsafe）：out 為 null 回傳 -1、溢位回傳 -2、成功寫入並回傳 0。', c`/// # Safety
///
/// ´out´ 必須為 null，或指向可寫入的 i32。
#[unsafe(no_mangle)]
pub unsafe extern "C" fn add_checked(a: i32, b: i32, out: *mut i32) -> i32 {
    if out.is_null() {
        return -1;
    }
    match a.checked_add(b) {
        Some(sum) => {
            // SAFETY: 已排除 null，呼叫者保證 out 可寫入。
            unsafe { *out = sum };
            0
        }
        None => -2,
    }
}`, ['#[unsafe(no_mangle)]', 'extern "C" fn add_checked', 'out.is_null()', 'checked_add(b)'], 'C 介面常以回傳值表示狀態、以輸出指標傳回結果。'],
    quiz: ['傳給 C 的 struct 為什麼要加 #[repr(C)]？', ['加快速度', '固定欄位順序與對齊，符合 C 的排列', '自動釋放', '允許 null'], 1, 'Rust 預設可能重新排列欄位。'],
    test: { cases: ['正常名稱應得到完整問候，並能釋放。', '空字串與中文名稱。', 'null 與非 UTF-8 位元組應回傳 null，不可 panic 或越過邊界。'], code: c`use std::{ffi::{CStr, CString, c_char}, ptr};

/// # Safety
/// name 為 null 或有效的 C 字串。
pub unsafe extern "C" fn greeting_new(name: *const c_char) -> *mut c_char {
    if name.is_null() {
        return ptr::null_mut();
    }
    // SAFETY: 已排除 null。
    let name = unsafe { CStr::from_ptr(name) };
    match name.to_str().map(|n| CString::new(format!("Hello, {n}!"))) {
        Ok(Ok(text)) => text.into_raw(),
        _ => ptr::null_mut(),
    }
}

/// 安全包裝：取回擁有權後交給 Rust 自動釋放。
pub fn greeting(name: &CStr) -> Option<String> {
    // SAFETY: &CStr 必定有效；取得的指標只在此處回收一次。
    unsafe {
        let text = greeting_new(name.as_ptr());
        (!text.is_null()).then(|| CString::from_raw(text).into_string().unwrap())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn greets_valid_names() {
        assert_eq!(greeting(c"Amy").as_deref(), Some("Hello, Amy!"));
        assert_eq!(greeting(c"").as_deref(), Some("Hello, !"));
        assert_eq!(greeting(c"小明").as_deref(), Some("Hello, 小明!"));
    }

    #[test]
    fn invalid_input_returns_null() {
        assert_eq!(greeting(c"\xff\xfe"), None);
        // SAFETY: 函式明確允許 null。
        assert!(unsafe { greeting_new(ptr::null()) }.is_null());
    }
}`, debug: '連結時 undefined reference 表示名稱不符或未連結函式庫，用 nm -D 檢查匯出的符號。數值錯亂則比對兩邊的型別寬度與 repr(C)。記憶體問題可用 AddressSanitizer 或 valgrind 確認配置與釋放是否成對。', quiz: ['panic 為什麼不能越過 extern "C" 邊界？', ['C 語言沒有字串', 'C 端不懂 Rust 的展開機制，程式會中止', '會變慢', '編譯會失敗'], 1, '應在邊界內轉換成錯誤碼。'] }
  },
  'pin-futures': {
    why: '一般 Rust 值可以在記憶體中移動，但有些值含有指向自己內部的指標，移動後指標就失效。async 函式編譯後的狀態機正是如此：它會保存跨 await 的區域變數與其參照。Pin<P> 的保證是：被釘住的值在釋放之前不會再被移動。\n\n大多數型別是 Unpin，代表移動無妨，Pin 對它們沒有限制。日常應用只會在幾種情況遇到：需要重複使用同一個 Future（tokio::pin!）、把不同 Future 放進集合（Box::pin）、或手動實作 Future。看到 PhantomPinned 或 cannot be unpinned 錯誤時，通常加上 Box::pin 或 pin! 即可。',
    code: c`use std::{future::Future, marker::PhantomPinned, pin::{Pin, pin}, task::{Context, Poll, Waker}};

struct CountDown(u32);

impl Future for CountDown {
    type Output = &'static str;
    fn poll(mut self: Pin<&mut Self>, context: &mut Context<'_>) -> Poll<Self::Output> {
        if self.0 == 0 {
            return Poll::Ready("liftoff");
        }
        self.0 -= 1;
        context.waker().wake_by_ref();
        Poll::Pending
    }
}

fn block_on<F: Future>(future: F) -> (F::Output, u32) {
    let mut future = pin!(future);
    let mut context = Context::from_waker(Waker::noop());
    let mut polls = 1;
    loop {
        if let Poll::Ready(value) = future.as_mut().poll(&mut context) {
            return (value, polls);
        }
        polls += 1;
    }
}

struct Pinned {
    value: u32,
    _pin: PhantomPinned,
}

fn is_unpin<T: Unpin>(_: &T) -> bool {
    true
}

fn main() {
    println!("{:?}", block_on(CountDown(3)));
    println!("{:?}", block_on(async {
        let text = String::from("borrowed across await");
        let part = &text[..8];
        CountDown(1).await;
        part.len()
    }));

    let tasks: Vec<Pin<Box<dyn Future<Output = u32>>>> =
        vec![Box::pin(async { 1 }), Box::pin(async { CountDown(1).await.len() as u32 })];
    println!("{}", tasks.into_iter().map(|t| block_on(t).0).sum::<u32>());

    let boxed = Box::pin(Pinned { value: 7, _pin: PhantomPinned });
    println!("{} {} {}", boxed.value, is_unpin(&boxed), is_unpin(&CountDown(0)));
}`,
    out: '("liftoff", 4)\n(8, 2)\n8\n7 true true',
    walk: ['CountDown 只含整數，屬於 Unpin，所以能直接寫 self.0 -= 1。', '第二個 async 區塊在 await 前後都使用 part，狀態機因此保存自我參照。', 'pin! 釘在堆疊上，Box::pin 釘在堆積上並可放進集合。', '被釘住的是內容；Box 這個指標本身仍可移動，因此是 Unpin。'],
    traps: [['自己用 unsafe 建立自我參照的 struct', '極難正確。改存索引，或把資料與檢視分成兩個型別。'], ['先 poll 過 Future，之後又把它移到別處', '違反 Pin 的保證。用 Box::pin 固定位置後再傳遞指標。']],
    task: ['寫 boxed(value: u32) -> Pin<Box<dyn Future<Output = u32> + Send>>：回傳會得到 value * 2 的 Future。', c`fn boxed(value: u32) -> Pin<Box<dyn Future<Output = u32> + Send>> {
    Box::pin(async move { value * 2 })
}`, ['Box::pin(', 'async move', 'value * 2'], 'move 讓 Future 擁有 value，不會借用已結束的參數。'],
    taskPre: 'use std::{future::Future, pin::Pin};',
    quiz: ['Pin 提供的保證是什麼？', ['值不能被修改', '值在釋放前不會再移動位置', '值只能使用一次', '值必定在堆疊上'], 1, '因此指向自己內部的參照能保持有效。'],
    test: { cases: ['倒數 3 次應輪詢 4 次後完成。', '倒數 0 應第一次就完成。', '未完成時必須通知 waker，否則執行器永遠不會再輪詢。'], code: c`use std::{future::Future, pin::{Pin, pin}, sync::{Arc, atomic::{AtomicU32, Ordering}}, task::{Context, Poll, Wake, Waker}};

struct CountDown(u32);

impl Future for CountDown {
    type Output = ();
    fn poll(mut self: Pin<&mut Self>, context: &mut Context<'_>) -> Poll<()> {
        if self.0 == 0 {
            return Poll::Ready(());
        }
        self.0 -= 1;
        context.waker().wake_by_ref();
        Poll::Pending
    }
}

struct CountWakes(AtomicU32);
impl Wake for CountWakes {
    fn wake(self: Arc<Self>) {
        self.0.fetch_add(1, Ordering::SeqCst);
    }
}

fn run(future: impl Future<Output = ()>) -> (u32, u32) {
    let wakes = Arc::new(CountWakes(AtomicU32::new(0)));
    let waker = Waker::from(Arc::clone(&wakes));
    let mut future = pin!(future);
    let mut polls = 1;
    while future.as_mut().poll(&mut Context::from_waker(&waker)).is_pending() {
        assert_eq!(wakes.0.load(Ordering::SeqCst), polls, "must wake before Pending");
        polls += 1;
    }
    (polls, wakes.0.load(Ordering::SeqCst))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn polls_until_ready() {
        assert_eq!(run(CountDown(3)), (4, 3));
        assert_eq!(run(CountDown(0)), (1, 0));
    }

    #[test]
    fn references_survive_await() {
        assert_eq!(run(async {
            let text = String::from("abc");
            let view = &text;
            CountDown(2).await;
            assert_eq!(view, "abc");
        }), (3, 2));
    }
}`, debug: 'PhantomPinned cannot be unpinned 出現在 select! 或手動 poll 時，先以 tokio::pin!(future) 或 Box::pin 固定。自製 Future 永遠不完成，幾乎都是回傳 Pending 前忘了安排 wake。', quiz: ['手動實作的 Future 回傳 Pending 卻沒有安排 wake，會怎樣？', ['自動重試', '可能永遠停住', '編譯錯誤', 'panic'], 1, '執行器只在收到通知後才會再次輪詢。'] }
  },
  'async-futures': {
    why: 'async fn 呼叫後只得到 Future，不會立即執行；直到 .await 或交給執行器才開始。執行器（例如 Tokio）在等待網路或計時器時切換去做別的工作，因此少量執行緒就能處理大量連線。\n\n依序 await 是循序執行；要同時進行需使用 tokio::join! 或 spawn。最重要的限制是不可阻塞：在 async 中執行 std::thread::sleep、同步檔案操作或長時間計算，會讓同一執行緒上的其他任務全部停住，應改用非同步版本或 spawn_blocking。Future 被丟棄就等於取消，會停在某個 await 點，設計時要考慮中途取消是否安全。',
    code: c`use std::time::Duration;
use tokio::time::{Instant, sleep, timeout};

async fn load(name: &str, ms: u64) -> Result<String, String> {
    sleep(Duration::from_millis(ms)).await;
    if name == "bad" { Err(format!("{name} failed")) } else { Ok(name.to_uppercase()) }
}

#[tokio::main]
async fn main() {
    let started = Instant::now();
    let first = load("a", 40).await;
    let second = load("b", 40).await;
    println!("{first:?} {second:?} sequential={}", started.elapsed().as_millis() >= 80);

    let started = Instant::now();
    let (first, second) = tokio::join!(load("a", 40), load("b", 40));
    println!("{first:?} {second:?} concurrent={}", started.elapsed().as_millis() < 80);

    println!("{:?}", tokio::try_join!(load("a", 5000), load("bad", 10)));

    let slow = timeout(Duration::from_millis(20), load("slow", 5000)).await;
    println!("timed out: {}", slow.is_err());

    let total = tokio::task::spawn_blocking(|| (1..=1000_u64).sum::<u64>()).await.unwrap();
    println!("{total}");
}`,
    out: 'Ok("A") Ok("B") sequential=true\nOk("A") Ok("B") concurrent=true\nErr("bad failed")\ntimed out: true\n500500',
    walk: ['兩次 await 依序執行，所以至少 80 毫秒。', 'join! 在同一任務中同時推進兩個 Future，約 40 毫秒。', 'try_join! 遇到第一個錯誤就返回，5 秒的工作被取消。', 'timeout 逾時也會丟棄內部 Future。', 'spawn_blocking 把同步計算移到專用執行緒池。'],
    traps: [['只呼叫 load("a", 10); 沒有 .await', '完全不會執行，編譯器會警告 unused。'], ['在 async 函式中使用 std::thread::sleep', '阻塞整個執行緒。改用 tokio::time::sleep。']],
    task: ['寫 async fn load_both() -> Result<(u32, u32), String>：同時執行 fetch(1) 與 fetch(2)（已存在），任一失敗立即回傳。', c`async fn load_both() -> Result<(u32, u32), String> {
    tokio::try_join!(fetch(1), fetch(2))
}`, ['async fn load_both()', 'tokio::try_join!(fetch(1), fetch(2))'], 'try_join! 成功時直接得到 Ok(元組)。'],
    taskPre: 'async fn fetch(id: u32) -> Result<u32, String> { Ok(id) }',
    quiz: ['呼叫 async fn 但沒有 await，會發生什麼事？', ['在背景執行', '立即執行完畢', '只建立 Future，內容不執行', 'panic'], 2, 'Rust 的 Future 是惰性的，必須被輪詢才會前進。'],
    test: { cases: ['兩個工作並行時，總時間應等於較長者。', '剛好在期限前完成應成功。', '逾時應回報錯誤，而且被取消的工作不可再產生副作用。'], code: c`use std::{cell::Cell, time::Duration};
use tokio::time::{Instant, sleep, timeout};

async fn work(ms: u64, done: &Cell<u32>) -> u64 {
    sleep(Duration::from_millis(ms)).await;
    done.set(done.get() + 1);
    ms
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn runs_concurrently() {
        let done = Cell::new(0);
        let started = Instant::now();
        let results = tokio::join!(work(3000, &done), work(5000, &done));
        assert_eq!(results, (3000, 5000));
        assert_eq!(started.elapsed(), Duration::from_secs(5));
        assert_eq!(done.get(), 2);
    }

    #[tokio::test(start_paused = true)]
    async fn timeout_cancels_work() {
        let done = Cell::new(0);
        assert_eq!(timeout(Duration::from_secs(2), work(1000, &done)).await, Ok(1000));
        assert!(timeout(Duration::from_secs(1), work(9000, &done)).await.is_err());
        sleep(Duration::from_secs(60)).await;
        assert_eq!(done.get(), 1, "cancelled work must not finish");
    }
}`, debug: 'start_paused 讓測試使用虛擬時間，5 秒的等待瞬間完成。程式整體停頓時，懷疑有阻塞呼叫，可用 tokio-console 觀察哪個任務長時間未讓出。future cannot be sent between threads 則表示跨 await 持有了非 Send 的值。', quiz: ['start_paused = true 的好處是什麼？', ['跳過測試', '以虛擬時間執行，快速且結果固定', '提高優先權', '停用計時器'], 1, '所有任務都閒置時，時鐘自動跳到下一個計時點。'] }
  },
  'tokio-structured-concurrency': {
    why: 'tokio::spawn 建立可獨立執行的任務，但如果沒有人保存 JoinHandle，任務的錯誤會遺失，也無法得知何時結束。結構化並行的原則是：任務的生命週期由明確的擁有者管理，離開範圍前全部完成或取消。JoinSet 就是為此設計，丟棄時會自動中止所有任務。\n\nselect! 同時等待多個分支，第一個完成者勝出，其他分支被取消，因此各分支必須能安全取消。關閉服務時常用 watch 通道或 CancellationToken 通知各任務收尾，再設定期限等待。同時數量則以 Semaphore 限制，避免一次開啟上萬個連線。',
    code: c`use std::{sync::Arc, time::Duration};
use tokio::{sync::{Semaphore, watch}, task::JoinSet, time::{interval, sleep}};

async fn fetch_all(ids: Vec<u32>, limit: usize) -> Vec<Result<u32, String>> {
    let permits = Arc::new(Semaphore::new(limit));
    let mut tasks = JoinSet::new();
    for (index, id) in ids.into_iter().enumerate() {
        let permits = Arc::clone(&permits);
        tasks.spawn(async move {
            let _permit = permits.acquire_owned().await.expect("semaphore closed");
            sleep(Duration::from_millis(u64::from(10 / (id + 1)))).await;
            assert_ne!(id, 13, "unlucky");
            (index, id * 10)
        });
    }
    let mut results = Vec::new();
    while let Some(joined) = tasks.join_next().await {
        match joined {
            Ok((index, value)) => results.push((index, Ok(value))),
            Err(error) => results.push((usize::MAX, Err(format!("panic: {}", error.is_panic())))),
        }
    }
    results.sort_by_key(|(index, _)| *index);
    results.into_iter().map(|(_, result)| result).collect()
}

async fn worker(mut stop: watch::Receiver<bool>) -> u32 {
    let mut ticks = 0;
    let mut timer = interval(Duration::from_millis(10));
    loop {
        tokio::select! {
            _ = timer.tick() => ticks += 1,
            _ = stop.changed() => return ticks,
        }
    }
}

#[tokio::main]
async fn main() {
    println!("{:?}", fetch_all(vec![1, 2, 13, 3], 2).await);
    let (stop, receiver) = watch::channel(false);
    let handle = tokio::spawn(worker(receiver));
    sleep(Duration::from_millis(55)).await;
    stop.send(true).unwrap();
    println!("worked: {}", handle.await.unwrap() > 1);
}`,
    out: '[Ok(10), Ok(20), Ok(30), Err("panic: true")]\nworked: true',
    walk: ['Semaphore 限制最多 2 個任務同時進行，_permit 離開作用域就歸還。', '完成順序不固定，因此附上 index 再排序。', '其中一個任務 panic，只反映在該次 join 的結果，不影響其他任務。', 'worker 以 select! 同時等待計時與停止訊號，收到通知就回傳結果。'],
    traps: [['大量 tokio::spawn 而不保存 handle', '錯誤與 panic 沒有人知道。改用 JoinSet 管理。'], ['在 select! 分支中執行不可中斷的讀寫', '被取消時資料可能只處理一半。使用文件標示為 cancel safe 的方法。']],
    task: ['寫 async fn fastest() -> &\'static str：以 select! 同時等待 primary() 與 backup()（已存在），回傳先完成者。', c`async fn fastest() -> &'static str {
    tokio::select! {
        value = primary() => value,
        value = backup() => value,
    }
}`, ['tokio::select!', 'value = primary() => value', 'value = backup() => value'], '每個分支的格式是「模式 = Future => 處理」。'],
    taskPre: "async fn primary() -> &'static str { \"p\" } async fn backup() -> &'static str { \"b\" }",
    quiz: ['JoinSet 被丟棄時，尚未完成的任務會怎樣？', ['繼續在背景執行', '全部中止', '移到主執行緒', 'panic'], 1, '這正是結構化並行想要的行為：不留下無人管理的任務。'],
    test: { cases: ['全部任務完成，結果數量正確。', '限制為 1 時應循序執行；沒有任務時立即返回。', '同時執行數不可超過上限；丟棄 JoinSet 後任務應停止。'], code: c`use std::{sync::{Arc, atomic::{AtomicUsize, Ordering::SeqCst}}, time::Duration};
use tokio::{sync::Semaphore, task::JoinSet, time::sleep};

async fn run_limited(count: usize, limit: usize) -> (usize, usize) {
    let permits = Arc::new(Semaphore::new(limit));
    let (active, peak) = (Arc::new(AtomicUsize::new(0)), Arc::new(AtomicUsize::new(0)));
    let mut tasks = JoinSet::new();
    for _ in 0..count {
        let (permits, active, peak) = (permits.clone(), active.clone(), peak.clone());
        tasks.spawn(async move {
            let _permit = permits.acquire().await.unwrap();
            peak.fetch_max(active.fetch_add(1, SeqCst) + 1, SeqCst);
            sleep(Duration::from_millis(10)).await;
            active.fetch_sub(1, SeqCst);
        });
    }
    (tasks.join_all().await.len(), peak.load(SeqCst))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test(start_paused = true)]
    async fn respects_limit() {
        assert_eq!(run_limited(20, 4).await, (20, 4));
        assert_eq!(run_limited(5, 1).await, (5, 1));
        assert_eq!(run_limited(0, 3).await, (0, 0));
    }

    #[tokio::test(start_paused = true)]
    async fn dropping_set_stops_tasks() {
        let finished = Arc::new(AtomicUsize::new(0));
        let mut tasks = JoinSet::new();
        let counter = finished.clone();
        tasks.spawn(async move {
            sleep(Duration::from_secs(1)).await;
            counter.fetch_add(1, SeqCst);
        });
        drop(tasks);
        sleep(Duration::from_secs(5)).await;
        assert_eq!(finished.load(SeqCst), 0);
    }
}`, debug: '任務無故消失時，檢查 JoinHandle 的結果：is_panic 表示 panic，is_cancelled 表示被中止。關機卡住通常是某個迴圈沒有監聽停止訊號，為每個任務加上名稱並記錄進入與離開。', quiz: ['為什麼要記錄 peak（同時執行的最大值）？', ['計算平均', '直接驗證並行限制有效，不必依賴時間', '避免 panic', '決定任務順序'], 1, '只檢查總數，無法發現限制其實沒有生效。'] }
  },
  'channels-locks': {
    why: '並行溝通有兩種思路：以 channel 傳遞訊息並轉移擁有權，或以鎖保護共享狀態。資料流動、工作分派用 channel；短暫讀寫一份共用狀態用鎖。\n\nTokio 提供四種 channel：mpsc 多個傳送端對一個接收端；oneshot 只回傳一次結果；broadcast 每個接收者都收到全部；watch 只保留最新值，適合設定。正式系統應使用有界的 mpsc，滿了就讓傳送端等待，形成背壓。鎖若不跨越 await，用 std::sync::Mutex 即可；需要跨 await 才用 tokio::sync::Mutex。RwLock 適合讀多寫少。',
    code: c`use std::{collections::HashMap, sync::{Arc, Mutex}};
use tokio::sync::{mpsc, oneshot, watch};

enum Command {
    Add { key: String, amount: i64 },
    Get { key: String, reply: oneshot::Sender<i64> },
}

async fn run_store(mut commands: mpsc::Receiver<Command>) -> usize {
    let mut data: HashMap<String, i64> = HashMap::new();
    let mut handled = 0;
    while let Some(command) = commands.recv().await {
        handled += 1;
        match command {
            Command::Add { key, amount } => *data.entry(key).or_default() += amount,
            Command::Get { key, reply } => {
                let _ = reply.send(data.get(&key).copied().unwrap_or(0));
            }
        }
    }
    handled
}

#[tokio::main]
async fn main() {
    let (sender, receiver) = mpsc::channel(8);
    let store = tokio::spawn(run_store(receiver));
    for amount in [5, 7] {
        sender.send(Command::Add { key: "tea".into(), amount }).await.unwrap();
    }
    let (reply, answer) = oneshot::channel();
    sender.send(Command::Get { key: "tea".into(), reply }).await.unwrap();
    println!("tea = {}", answer.await.unwrap());
    drop(sender);
    println!("handled {}", store.await.unwrap());

    let (small, _keep) = mpsc::channel(1);
    println!("{} {}", small.try_send(1).is_ok(), small.try_send(2).is_err());

    let (config, mut latest) = watch::channel("v1");
    config.send("v2").unwrap();
    config.send("v3").unwrap();
    latest.changed().await.unwrap();
    println!("{}", *latest.borrow());

    let shared = Arc::new(Mutex::new(vec![1, 2]));
    let copy = { shared.lock().unwrap().clone() };
    tokio::task::yield_now().await;
    println!("{copy:?}");
}`,
    out: 'tea = 12\nhandled 3\ntrue true\nv3\n[1, 2]',
    walk: ['狀態只屬於 run_store 任務，不需要任何鎖，這稱為 actor 模式。', 'oneshot 把結果傳回詢問者。', '容量 1 的通道滿了，try_send 立即失敗，send().await 則會等待。', 'watch 只保留最新值，中間的 v2 被略過。', '最後一段在大括號內就放開鎖，再執行 await。'],
    traps: [['使用 unbounded_channel 接收大量工作', '消費速度跟不上時，記憶體會持續增加。改用有界通道。'], ['持有 std Mutex 的 guard 時執行 .await', '可能死結，spawn 時也會無法編譯。先縮小鎖的範圍。']],
    task: ['寫 async fn ask(sender: &mpsc::Sender<oneshot::Sender<u32>>) -> Option<u32>：送出回覆通道並等待結果，任一步失敗回傳 None。', c`async fn ask(sender: &mpsc::Sender<oneshot::Sender<u32>>) -> Option<u32> {
    let (reply, answer) = oneshot::channel();
    sender.send(reply).await.ok()?;
    answer.await.ok()
}`, ['oneshot::channel()', 'sender.send(reply).await.ok()?', 'answer.await.ok()'], '兩個步驟都可能因對方結束而失敗。'],
    taskPre: 'use tokio::sync::{mpsc, oneshot};',
    quiz: ['需要讓所有任務知道「最新設定」，舊值不重要，應選哪種通道？', ['mpsc', 'watch', 'oneshot', 'broadcast'], 1, 'watch 只保存最新值，不會累積。'],
    test: { cases: ['依序送出的指令應依序生效。', '查詢不存在的鍵得到 0；關閉後處理迴圈應結束。', '佇列滿時應產生背壓；對方已關閉時傳送應得到錯誤。'], code: c`use std::time::Duration;
use tokio::{sync::{mpsc, oneshot}, time::timeout};

enum Command {
    Add(i64),
    Get(oneshot::Sender<i64>),
}

async fn run_store(mut commands: mpsc::Receiver<Command>) -> i64 {
    let mut total = 0;
    while let Some(command) = commands.recv().await {
        match command {
            Command::Add(amount) => total += amount,
            Command::Get(reply) => {
                let _ = reply.send(total);
            }
        }
    }
    total
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn handles_commands_in_order() {
        let (sender, receiver) = mpsc::channel(4);
        let store = tokio::spawn(run_store(receiver));
        for expected in [0, 5] {
            let (reply, answer) = oneshot::channel();
            sender.send(Command::Get(reply)).await.unwrap();
            assert_eq!(answer.await, Ok(expected));
            sender.send(Command::Add(5)).await.unwrap();
        }
        drop(sender);
        assert_eq!(store.await.unwrap(), 10);
    }

    #[tokio::test(start_paused = true)]
    async fn full_queue_waits_and_closed_queue_fails() {
        let (sender, receiver) = mpsc::channel(1);
        sender.send(1).await.unwrap();
        assert!(timeout(Duration::from_secs(1), sender.send(2)).await.is_err());
        drop(receiver);
        assert!(sender.send(3).await.is_err());
    }
}`, debug: '接收迴圈不結束，表示仍有 sender 存活，常見是任務自己保留了一份 clone。死結時列出每個任務正在等待什麼；鎖一律以固定順序取得，並避免在持鎖時等待通道。', quiz: ['有界通道的背壓有什麼作用？', ['加快傳送', '生產過快時讓傳送端等待，避免記憶體無限增加', '自動丟棄舊資料', '加密訊息'], 1, '系統壓力會往上游傳遞，而不是默默累積。'] }
  },
  'send-sync-atomics': {
    why: 'Send 表示可以把擁有權移到其他執行緒，Sync 表示 &T 可以同時被多個執行緒使用。兩者由編譯器自動推導：只要所有欄位都符合，整體就符合。Rc 與 RefCell 因為計數或借用旗標沒有同步，所以不能跨執行緒，對應的替代是 Arc 與 Mutex。\n\nAtomic 型別提供不需鎖的單一數值操作。記憶體順序的選擇：單純計數用 Relaxed；以旗標通知「資料已準備好」時，寫入端用 Release、讀取端用 Acquire；不確定就用 SeqCst。多個值必須一起保持一致時，原子型別並不足夠，應改用 Mutex。',
    code: c`use std::{cell::UnsafeCell, sync::{Arc, OnceLock, atomic::{AtomicBool, AtomicU32, AtomicU64, Ordering}}, thread};

const fn assert_send_sync<T: Send + Sync>() {}
const _: () = assert_send_sync::<Arc<Limiter>>();

struct Limiter {
    used: AtomicU32,
    limit: u32,
}

impl Limiter {
    fn try_take(&self) -> bool {
        self.used
            .fetch_update(Ordering::Relaxed, Ordering::Relaxed, |used| {
                (used < self.limit).then_some(used + 1)
            })
            .is_ok()
    }
}

struct Handoff {
    value: UnsafeCell<u64>,
    ready: AtomicBool,
}
// SAFETY: value 只在 ready 為 false 時由單一執行緒寫入，
// 其他執行緒看到 ready（Acquire）之後才讀取。
unsafe impl Sync for Handoff {}

impl Handoff {
    fn publish(&self, value: u64) {
        // SAFETY: 只由一個執行緒呼叫一次，此時沒有讀取者。
        unsafe { *self.value.get() = value };
        self.ready.store(true, Ordering::Release);
    }

    fn wait(&self) -> u64 {
        while !self.ready.load(Ordering::Acquire) {
            thread::yield_now();
        }
        // SAFETY: Acquire 已看見 Release，寫入必定完成。
        unsafe { *self.value.get() }
    }
}

static CONFIG: OnceLock<String> = OnceLock::new();

fn main() {
    let limiter = Limiter { used: AtomicU32::new(0), limit: 50 };
    let accepted = AtomicU64::new(0);
    thread::scope(|scope| {
        for _ in 0..8 {
            scope.spawn(|| {
                for _ in 0..100 {
                    if limiter.try_take() {
                        accepted.fetch_add(1, Ordering::Relaxed);
                    }
                }
            });
        }
    });
    println!("{}", accepted.into_inner());

    let handoff = Handoff { value: UnsafeCell::new(0), ready: AtomicBool::new(false) };
    thread::scope(|scope| {
        scope.spawn(|| handoff.publish(42));
        println!("{}", handoff.wait());
    });
    println!("{} {}", CONFIG.get_or_init(|| "first".into()), CONFIG.get_or_init(|| "second".into()));
}`,
    out: '50\n42\nfirst first',
    walk: ['assert_send_sync 是編譯期檢查，日後加入 Rc 欄位就會立刻報錯。', 'fetch_update 在值被他人改變時自動重試，因此絕不會超過 50。', 'Release／Acquire 成對使用，保證先看到寫入的內容。', 'OnceLock 保證初始化只執行一次。實務上 Handoff 應直接使用 channel 或 OnceLock。'],
    traps: [['先 load 檢查再 store 加 1', '兩步之間可能被其他執行緒插入。使用 fetch_update 或 compare_exchange。'], ['為了通過編譯而 unsafe impl Send', '編譯器的警告是有原因的。改用 Arc、Mutex 或 channel。']],
    task: ['寫 struct Ids(AtomicU64) 與方法 next(&self) -> u64：從 1 開始，每次回傳不重複的編號。', c`struct Ids(AtomicU64);

impl Ids {
    fn next(&self) -> u64 {
        self.0.fetch_add(1, Ordering::Relaxed) + 1
    }
}`, ['struct Ids(AtomicU64)', 'fetch_add(1, Ordering::Relaxed)', '+ 1'], 'fetch_add 回傳加之前的值。'],
    taskPre: 'use std::sync::atomic::*;',
    quiz: ['Rc<T> 為什麼不是 Send？', ['太大', '參照計數不是原子操作，跨執行緒會產生競爭', '不能 clone', '只能放整數'], 1, 'Arc 使用原子計數，因此可以跨執行緒。'],
    test: { cases: ['多執行緒取得的編號應完全不重複。', '限額剛好用完，以及限額為 0。', '大量同時請求時不可超賣；以編譯期檢查確認型別可共享。'], code: c`use std::{collections::HashSet, sync::{Mutex, atomic::{AtomicU32, AtomicU64, Ordering::Relaxed}}, thread};

struct Ids(AtomicU64);
impl Ids {
    fn next(&self) -> u64 {
        self.0.fetch_add(1, Relaxed) + 1
    }
}

struct Limiter {
    used: AtomicU32,
    limit: u32,
}
impl Limiter {
    fn try_take(&self) -> bool {
        self.used.fetch_update(Relaxed, Relaxed, |n| (n < self.limit).then_some(n + 1)).is_ok()
    }
}

const fn shared<T: Send + Sync>() {}
const _: () = shared::<Limiter>();

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_are_unique() {
        let (ids, seen) = (Ids(AtomicU64::new(0)), Mutex::new(HashSet::<u64>::new()));
        thread::scope(|scope| {
            for _ in 0..4 {
                scope.spawn(|| (0..500).for_each(|_| {
                    let id = ids.next();
                    assert!(seen.lock().unwrap().insert(id), "duplicate {id}");
                }));
            }
        });
        assert_eq!(seen.into_inner().unwrap().len(), 2000);
    }

    #[test]
    fn never_exceeds_limit() {
        for limit in [0, 1, 100] {
            let limiter = Limiter { used: AtomicU32::new(0), limit };
            let taken: usize = thread::scope(|scope| {
                let handles: Vec<_> = (0..4)
                    .map(|_| scope.spawn(|| (0..200).filter(|_| limiter.try_take()).count()))
                    .collect();
                handles.into_iter().map(|h| h.join().unwrap()).sum()
            });
            assert_eq!(taken, limit as usize);
        }
    }
}`, debug: '並行錯誤難以重現，一般測試通過不代表正確。使用 loom 套件可窮舉執行緒交錯，Miri 也能偵測資料競爭。若自製的無鎖程式難以說明每個 Ordering 的理由，就改用 Mutex。', quiz: ['為什麼 used < limit 檢查後再 fetch_add 不安全？', ['語法錯誤', '檢查與增加之間，其他執行緒可能也通過了檢查', 'Relaxed 太慢', '無法編譯'], 1, '兩個原子操作合在一起並不是原子的。'] }
  }
};
