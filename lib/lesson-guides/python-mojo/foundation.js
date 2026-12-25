import { code as c } from '../code.js';

export default {
  'python-setup': {
    why: 'Python 先把原始碼編譯成位元碼（bytecode），再由虛擬機逐行執行，編譯結果會暫存在 __pycache__。因此語法錯誤在開始執行前就會被發現，而名稱拼錯、型別不合則要執行到那一行才會出現。\n\n每個專案都應使用獨立的虛擬環境，避免套件版本互相影響：python -m venv .venv 建立，啟用後再安裝套件。Windows 以 .venv\\Scripts\\activate 啟用，macOS 與 Linux 使用 source .venv/bin/activate。安裝一律寫 python -m pip install，確保裝進目前這個 Python。程式入口用 if __name__ == "__main__" 包住，檔案被其他程式 import 時就不會自動執行。',
    code: c`import dis
import sys
from pathlib import Path


def greeting(name: str = "") -> str:
    return f"Hello, {name.strip() or 'world'}!"


def in_virtualenv() -> bool:
    return sys.prefix != sys.base_prefix


def main() -> int:
    print(greeting("Python"))
    print(greeting("  "))
    print(sys.version_info >= (3, 11), Path(sys.executable).stem.startswith("python"))

    source = "total = price * 2"
    names = compile(source, "demo.py", "exec").co_names
    print(names)
    print([step.opname for step in dis.get_instructions("1 + x")][-1])

    try:
        compile("if True print(1)", "demo.py", "exec")
    except SyntaxError as error:
        print("line", error.lineno, type(error).__name__)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())`,
    out: 'Hello, Python!\nHello, world!\nTrue True\n(\'price\', \'total\')\nRETURN_VALUE\nline 1 SyntaxError',
    walk: ["name.strip() or 'world' 在結果為空字串時改用預設值。", 'compile 展示編譯階段：可取得程式用到的名稱，也能在執行前發現語法錯誤。', 'dis 顯示位元碼，平常不需要，但有助於理解執行過程。', 'SystemExit(main()) 讓回傳值成為離開碼，0 代表成功。'],
    traps: [['把自己的檔案命名為 random.py 或 json.py', '會蓋過標準模組，import 後找不到功能。換個名稱並刪除 __pycache__。'], ['直接在系統 Python 安裝所有套件', '專案間版本衝突。每個專案建立自己的 .venv。']],
    task: ['寫 banner(title: str) -> str，回傳 "== 標題 =="，前後空白先去除，標題為空時使用 "Untitled"。', c`def banner(title: str) -> str:
    return f"== {title.strip() or 'Untitled'} =="`, ['title.strip()', "or 'Untitled'"], '空字串在布林判斷中為 False，可用 or 指定預設值。'],
    quiz: ['為什麼建議寫 python -m pip install，而不是直接寫 pip install？', ['速度較快', '確保裝進目前使用的那個 Python 環境', '不需要網路', '會自動更新 Python'], 1, '電腦可能有多個 Python，pip 指令未必對應到你正在用的那一個。'],
    test: { cases: ['一般名稱應得到完整問候語。', '前後空白、空字串與中文名稱。', '檔案有語法錯誤時應能在執行前被檢查出來。'], code: c`import pytest


def greeting(name: str = "") -> str:
    return f"Hello, {name.strip() or 'world'}!"


def is_valid(source: str) -> bool:
    try:
        compile(source, "<check>", "exec")
    except SyntaxError:
        return False
    return True


@pytest.mark.parametrize(
    ("name", "expected"),
    [("Python", "Hello, Python!"), (" Amy ", "Hello, Amy!"), ("小明", "Hello, 小明!")],
)
def test_greets_by_name(name, expected):
    assert greeting(name) == expected


def test_blank_name_uses_default():
    assert greeting() == "Hello, world!"
    assert greeting(" \n") == "Hello, world!"


def test_detects_syntax_errors():
    assert is_valid("x = 1")
    assert not is_valid("if True print(1)")
    assert is_valid("undefined_name")  # 名稱錯誤要執行時才會發現`, debug: '讀 Traceback 要從最後一行開始：那是錯誤類型與原因，往上才是呼叫過程。ModuleNotFoundError 時，執行 python -c "import sys; print(sys.executable)" 確認使用的是哪個環境。', quiz: ['compile("undefined_name", ...) 為什麼不會失敗？', ['Python 會自動建立變數', '名稱是否存在要到執行時才檢查', '名稱是內建的', '測試寫錯'], 1, '編譯只檢查語法，因此仍需要測試與靜態檢查工具。'] }
  },
  'values-types': {
    why: 'Python 的變數是貼在物件上的名稱，型別屬於物件而不是變數。b = a 並不會複製，而是讓兩個名稱指向同一個物件；若該物件可變（如 list、dict），從任一名稱修改，另一個也會看到。數字、字串與 tuple 不可變，每次運算都產生新物件。\n\n比較內容用 ==，is 則判斷是否為同一個物件，只適合用在 None。int 沒有大小上限；float 是近似值，0.1 + 0.2 不等於 0.3，金額應使用 Decimal 或整數的「分」。// 會向下取整，因此 -7 // 2 是 -4。空字串、0、空容器與 None 在條件判斷中都視為 False。',
    code: c`from decimal import ROUND_HALF_UP, Decimal
from math import isclose

a = [1, 2]
b = a
c = a.copy()
b.append(3)
print(a, c, a is b, a == c)

print(7 / 2, 7 // 2, -7 // 2, -7 % 2, 2**100 > 10**30)
print(0.1 + 0.2 == 0.3, isclose(0.1 + 0.2, 0.3))

price = Decimal("19.99") * 3
print(price, (price * Decimal("0.05")).quantize(Decimal("0.01"), ROUND_HALF_UP))

for value in [0, "", [], None, "0", [0]]:
    print(repr(value), bool(value), end=" | ")
print()

name, *scores, last = ["Amy", 90, 85, 70]
print(name, scores, last)
print(int("0b1010", 0), int("42") + int(3.9), round(2.5), round(3.5))
print(isinstance(True, int), type(7 / 2).__name__)`,
    out: '[1, 2, 3] [1, 2] True False\n3.5 3 -4 1 True\nFalse True\n59.97 3.00\n0 False | \'\' False | [] False | None False | \'0\' True | [0] True | \nAmy [90, 85] 70\n10 45 2 4\nTrue float',
    walk: ['b 與 a 是同一個 list，因此 append 後 a 也改變；copy 則各自獨立。', '-7 // 2 向下取整為 -4，餘數為 1，兩者合起來仍等於 -7。', 'Decimal 要用字串建立，Decimal(0.1) 會帶入浮點誤差。', '"0" 與 [0] 都不是空的，所以是 True。', 'round 採四捨六入五取偶，round(2.5) 是 2。'],
    traps: [['if value: 用來判斷「有沒有提供」', '0 與空字串也會被當成沒有。改用 if value is not None。'], ['matrix = [[0] * 3] * 3', '三列其實是同一個 list。改用 [[0] * 3 for _ in range(3)]。']],
    task: ['寫 split_bill(total_cents: int, people: int) -> list[int]：平均分配金額（分），餘數由前面的人各多付 1 分。', c`def split_bill(total_cents: int, people: int) -> list[int]:
    share, extra = divmod(total_cents, people)
    return [share + 1] * extra + [share] * (people - extra)`, ['divmod(total_cents, people)', '[share + 1] * extra', '[share] * (people - extra)'], 'divmod 同時得到商與餘數。'],
    quiz: ['a = [1]; b = a; b.append(2) 之後，a 是什麼？', ['[1]', '[1, 2]', '[2]', '產生錯誤'], 1, '兩個名稱指向同一個 list。'],
    test: { cases: ['1000 分給 3 人應為 334、333、333。', '整除、金額少於人數，以及金額為 0。', '不論如何分配，總和都必須等於原金額；人數不合法應拋出錯誤。'], code: c`import pytest


def split_bill(total_cents: int, people: int) -> list[int]:
    if people < 1 or total_cents < 0:
        raise ValueError("people must be positive and total must not be negative")
    share, extra = divmod(total_cents, people)
    return [share + 1] * extra + [share] * (people - extra)


@pytest.mark.parametrize(
    ("total", "people", "expected"),
    [(1000, 3, [334, 333, 333]), (900, 3, [300, 300, 300]), (2, 3, [1, 1, 0]), (0, 2, [0, 0])],
)
def test_splits_fairly(total, people, expected):
    assert split_bill(total, people) == expected


def test_never_loses_a_cent():
    for total in range(200):
        for people in range(1, 9):
            shares = split_bill(total, people)
            assert sum(shares) == total
            assert max(shares) - min(shares) <= 1


@pytest.mark.parametrize(("total", "people"), [(100, 0), (100, -1), (-1, 2)])
def test_rejects_invalid_input(total, people):
    with pytest.raises(ValueError):
        split_bill(total, people)`, debug: '值看起來相同卻不相等時，用 repr() 與 type() 印出，常見是 "5" 與 5 的差別。資料莫名被改動，則檢查是否有兩個名稱指向同一物件：用 a is b 確認，並在需要時複製。', quiz: ['為什麼測試除了固定答案，還要檢查總和？', ['計算較快', '總和不變是任何輸入都必須成立的性質', '避免使用小數', 'pytest 要求'], 1, '性質檢查能涵蓋大量你沒有逐一列出的情況。'] }
  },
  'control-flow': {
    why: 'Python 以縮排表示區塊。if 處理條件，for 逐一走訪可迭代物件，while 在條件成立時重複。需要索引用 enumerate，同時走訪兩組資料用 zip，不需要自己維護計數器。for 後面可接 else，只在迴圈沒有被 break 中斷時執行，適合表達「找不到」。\n\nmatch 用來拆解資料的結構，不只是比較數值：可同時檢查形狀並取出內容，例如 {"type": "move", "x": x}。要注意模式中單獨的名稱是「綁定變數」而不是比較。深層巢狀的 if 可用提早 return 改寫，先處理例外情況，主要流程就不必層層縮排。',
    code: c`def find_first(items: list[int], limit: int) -> str:
    for index, value in enumerate(items, start=1):
        if value > limit:
            result = f"#{index}={value}"
            break
    else:
        result = "none"
    return result


def handle(event: dict | list | str) -> str:
    match event:
        case {"type": "move", "x": int(x), "y": int(y)}:
            return f"move to {x},{y}"
        case {"type": "say", "text": str(text)} if text.strip():
            return f"say {text!r}"
        case ["add", *numbers]:
            return f"sum {sum(numbers)}"
        case "quit" | "exit":
            return "bye"
        case _:
            return "unknown"


print(find_first([3, 8, 12], 7), find_first([1], 7))
for event in [{"type": "move", "x": 1, "y": 2, "id": 9}, {"type": "say", "text": " "}, ["add", 1, 2], "exit"]:
    print(handle(event))

for name, score in zip(["Amy", "Bo"], [92, 58], strict=True):
    level = "A" if score >= 90 else "B" if score >= 60 else "C"
    print(name, level, 60 <= score < 100)

total, step = 100, 0
while (total := total // 3) > 0:
    step += 1
print(step)`,
    out: '#2=8 none\nmove to 1,2\nunknown\nsum 3\nbye\nAmy A True\nBo C False\n4',
    walk: ['for…else 的 else 只在沒有 break 時執行。', '字典模式只要求列出的鍵存在，多出的 id 不影響。', '空白文字不符合 if 條件，因此落到 case _。', 'zip 加上 strict=True，長度不同時會拋出錯誤而不是默默略過。', ':= 在判斷條件的同時指定變數。'],
    traps: [['走訪 list 的同時移除元素', '會跳過某些項目。改用新 list：[x for x in items if ...]。'], ['case STATUS_OK: 想比較常數', '單獨名稱會綁定任何值。使用 Status.OK 這種帶點的名稱或直接寫數值。']],
    task: ['寫 fizz(n: int) -> str：3 的倍數 "Fizz"、5 的倍數 "Buzz"、兩者皆是 "FizzBuzz"，否則為數字文字；使用 match。', c`def fizz(n: int) -> str:
    match (n % 3, n % 5):
        case (0, 0):
            return "FizzBuzz"
        case (0, _):
            return "Fizz"
        case (_, 0):
            return "Buzz"
        case _:
            return str(n)`, ['match (n % 3, n % 5):', 'case (0, 0):', 'return str(n)'], '同時比對兩個餘數，(0, 0) 要放在最前面。'],
    quiz: ['for 迴圈的 else 區塊何時執行？', ['每次迴圈後', '迴圈被 break 時', '迴圈正常走完、沒有 break 時', '發生例外時'], 2, '適合表達「全部看過都沒找到」。'],
    test: { cases: ['合法事件應執行對應動作。', '多餘欄位可接受；空清單與空白文字要有明確結果。', '缺少欄位或型別錯誤應歸為 unknown，不可拋出例外。'], code: c`import pytest


def handle(event) -> str:
    match event:
        case {"type": "move", "x": int(x), "y": int(y)}:
            return f"move {x},{y}"
        case ["add", *numbers]:
            return f"sum {sum(numbers)}"
        case "quit" | "exit":
            return "bye"
        case _:
            return "unknown"


@pytest.mark.parametrize(
    ("event", "expected"),
    [
        ({"type": "move", "x": 1, "y": -2}, "move 1,-2"),
        ({"type": "move", "x": 0, "y": 0, "id": 5}, "move 0,0"),
        (["add", 1, 2, 3], "sum 6"),
        (["add"], "sum 0"),
        ("exit", "bye"),
    ],
)
def test_known_events(event, expected):
    assert handle(event) == expected


@pytest.mark.parametrize("event", [None, {}, {"type": "move", "x": 1}, {"type": "move", "x": "1", "y": 2}, ["sub", 1], "EXIT"])
def test_unknown_events(event):
    assert handle(event) == "unknown"`, debug: '走錯分支時，在 match 前印出 repr(event) 與 type(event)，常見是數字其實是文字。無窮迴圈則在迴圈內印出條件相關的變數，確認它每次都有改變。', quiz: ['測試為什麼要包含 {"x": "1"}（文字）？', ['湊數量', '外部 JSON 常出現型別不符，必須確認不會誤判', '字串較短', '避免重複'], 1, '來自網路或檔案的資料，不能假設型別正確。'] }
  },
  collections: {
    why: '四種內建容器各有用途：list 有順序、可修改；tuple 不可變，適合固定組合與字典的鍵；dict 以鍵查值，保留加入順序；set 去除重複並快速判斷是否存在。在 list 中用 in 查找要逐一比較，資料多時改用 set 或 dict，速度與數量幾乎無關。\n\ncollections 模組補足常見需求：Counter 計數、defaultdict 自動建立預設值、deque 兩端增減都快、namedtuple 給 tuple 欄位名稱。複製容器時要注意 copy 只複製最外層，內層仍共用，完整複製使用 copy.deepcopy。排序用 sorted(key=...)，它是穩定的，同分者維持原順序。',
    code: c`from collections import Counter, defaultdict, deque

students = [("Amy", 1, 92), ("Bo", 2, 75), ("Cat", 1, 75)]

by_class: defaultdict[int, list[str]] = defaultdict(list)
for name, class_no, _ in students:
    by_class[class_no].append(name)
print(dict(by_class))

ranking = sorted(students, key=lambda s: (-s[2], s[0]))
print([name for name, *_ in ranking])

words = "tea egg tea milk tea egg".split()
print(Counter(words).most_common(2), list(dict.fromkeys(words)))

math, music = {"Amy", "Bo"}, {"Bo", "Cat"}
print(sorted(math & music), sorted(math | music), sorted(math - music))

defaults = {"size": 20, "sort": "name"}
print(defaults | {"size": 50}, defaults.get("page", 1))

recent: deque[int] = deque(maxlen=3)
for n in range(5):
    recent.append(n)
print(list(recent), recent.popleft())

nested = {"tags": ["a"]}
shallow = nested.copy()
shallow["tags"].append("b")
print(nested, [10, 20, 30, 40][1:3], [1, 2, 3][::-1])`,
    out: '{1: [\'Amy\', \'Cat\'], 2: [\'Bo\']}\n[\'Amy\', \'Bo\', \'Cat\']\n[(\'tea\', 3), (\'egg\', 2)] [\'tea\', \'egg\', \'milk\']\n[\'Bo\'] [\'Amy\', \'Bo\', \'Cat\'] [\'Amy\']\n{\'size\': 50, \'sort\': \'name\'} 1\n[2, 3, 4] 2\n{\'tags\': [\'a\', \'b\']} [20, 30] [3, 2, 1]',
    walk: ['defaultdict(list) 在鍵不存在時自動建立空 list。', '排序鍵使用 (-分數, 名稱)：分數由高到低，同分依名稱。', 'dict.fromkeys 可去除重複並保留順序，set 則不保證順序。', 'deque(maxlen=3) 滿了會自動丟掉最舊的項目。', '淺層複製共用內層 list，所以 nested 也被改動。'],
    traps: [['在迴圈中反覆用 if x in big_list', '每次都從頭找。先轉成 set 再查。'], ['ordered = items.sort()', 'sort 就地排序並回傳 None。需要新 list 時用 sorted(items)。']],
    task: ['寫 group_by_length(words: list[str]) -> dict[int, list[str]]：依字數分組，每組內依字母排序。', c`def group_by_length(words: list[str]) -> dict[int, list[str]]:
    groups: dict[int, list[str]] = {}
    for word in sorted(words):
        groups.setdefault(len(word), []).append(word)
    return groups`, ['sorted(words)', 'setdefault(len(word), [])', '.append(word)'], '先排序再分組，組內自然有序。'],
    quiz: ['要反覆檢查 10 萬個編號是否存在，最適合用哪種容器？', ['list', 'set', 'tuple', 'str'], 1, 'set 以雜湊查找，不必逐一比較。'],
    test: { cases: ['計數與排名結果應正確。', '次數相同時依名稱排序；空資料得到空結果。', '函式不可修改傳入的資料。'], code: c`from collections import Counter
from copy import deepcopy


def ranking(words: list[str]) -> list[tuple[str, int]]:
    counts = Counter(word.lower() for word in words)
    return sorted(counts.items(), key=lambda item: (-item[1], item[0]))


def with_tag(record: dict, tag: str) -> dict:
    return record | {"tags": [*record.get("tags", []), tag]}


def test_ranks_by_count_then_name():
    assert ranking(["b", "a", "B", "c", "a", "b"]) == [("b", 3), ("a", 2), ("c", 1)]
    assert ranking(["z", "y"]) == [("y", 1), ("z", 1)]
    assert ranking([]) == []


def test_does_not_modify_input():
    record = {"id": 1, "tags": ["x"]}
    before = deepcopy(record)
    assert with_tag(record, "y") == {"id": 1, "tags": ["x", "y"]}
    assert record == before
    assert with_tag({}, "y") == {"tags": ["y"]}`, debug: 'KeyError 表示鍵不存在，印出 list(d) 檢查實際的鍵，注意 1 與 "1" 不同。unhashable type: list 表示把 list 當成鍵或放進 set，改用 tuple。資料被意外修改時，檢查是否只做了淺層複製。', quiz: ['為什麼 before 要用 deepcopy？', ['速度較快', '若只淺層複製，內層被修改時 before 也會跟著變，測試就看不出問題', 'dict 不能複製', '節省記憶體'], 1, '比較前後狀態時，要有完全獨立的副本。'] }
  },
  strings: {
    why: 'str 儲存 Unicode 文字，bytes 儲存原始位元組。讀寫檔案與網路傳輸時要在兩者間轉換：encode 變成 bytes，decode 還原，編碼幾乎都應明確指定 utf-8。len 計算的是 Unicode 碼位，因此某些表情符號雖然看起來是一個字，長度卻大於 1。\n\n看起來相同的文字，內部可能有不同組合方式，例如 é 可以是一個碼位，也可以是 e 加上重音；比較前應以 unicodedata.normalize 統一。f-string 適合格式化：{value:,.2f} 加上千分位與兩位小數，{name:>10} 靠右對齊。固定文字用 split、strip、startswith 處理，有規則的樣式才使用正規表示式。',
    code: c`import re
import unicodedata

text = "Python 程式"
data = text.encode("utf-8")
print(len(text), len(data), data.decode("utf-8") == text)

one, two = "é", "e\u0301"
print(one == two, unicodedata.normalize("NFC", two) == one, len("👨‍👩‍👧"))

price, name = 1234567.891, "tea"
print(f"{price:,.2f}|{name:>6}|{name:<6}|{0.256:.1%}|{7:03d}|{name=}")

line = "  2026-08-31 , Amy ; 95 "
print([part.strip() for part in re.split(r"[,;]", line)])

pattern = re.compile(r"(?P<year>\d{4})-(?P<month>\d{2})-(?P<day>\d{2})")
if match := pattern.search(line):
    print(match["year"], int(match["month"]), match.span())

print(re.sub(r"\s+", " ", "a  b\n c"), "x".join(["1", "2"]), "Straße".casefold())
key, _, value = "name=Amy=Lin".partition("=")
print(key, value, "report.csv".removesuffix(".csv"))
print("全形１２".isdigit(), unicodedata.normalize("NFKC", "ＡＢＣ１２"))

try:
    "中文".encode("ascii")
except UnicodeEncodeError as error:
    print(error.reason)`,
    out: '9 13 True\nFalse True 5\n1,234,567.89|   tea|tea   |25.6%|007|name=\'tea\'\n[\'2026-08-31\', \'Amy\', \'95\']\n2026 8 (2, 12)\na b c 1x2 strasse\nname Amy=Lin report\nFalse ABC12\nordinal not in range(128)',
    walk: ['中文每個字在 UTF-8 佔 3 個位元組，因此長度不同。', '家庭表情由多個碼位與隱形連接字元組成，長度是 5。', 'f"{name=}" 會同時印出名稱與內容，除錯很方便。', 'partition 只切第一個等號，後面的內容完整保留。', 'NFKC 可把全形英數轉成半形，適合清理使用者輸入。'],
    traps: [['open("file.txt") 沒有指定編碼', '不同作業系統預設可能不同，出現亂碼。寫 encoding="utf-8"。'], ['用正規表示式解析 HTML 或 JSON', '遇到巢狀內容就出錯。使用專門的解析器。']],
    task: ['寫 slugify(title: str) -> str：轉小寫，非英文字母與數字的連續字元換成一個 "-"，並去除頭尾的 "-"。', c`def slugify(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")`, ['title.lower()', 're.sub(', '[^a-z0-9]+', '.strip("-")'], '樣式後面的 + 讓連續字元只換成一個 -。'],
    taskPre: 'import re',
    quiz: ['"é" 與 "e" 加重音符號看起來相同，== 卻是 False，該怎麼處理？', ['改用 is 比較', '先用 unicodedata.normalize 統一形式', '轉成大寫', '刪除重音'], 1, '正規化後，相同文字才會有相同的碼位。'],
    test: { cases: ['一般標題應轉成網址用的格式。', '前後符號、連續空白與空字串。', '全形文字應正規化；名稱比較不受大小寫與組合方式影響。'], code: c`import re
import unicodedata

import pytest


def slugify(title: str) -> str:
    title = unicodedata.normalize("NFKC", title).lower()
    return re.sub(r"[^a-z0-9]+", "-", title).strip("-")


def same_name(a: str, b: str) -> bool:
    def clean(text: str) -> str:
        return unicodedata.normalize("NFC", text.strip()).casefold()

    return clean(a) == clean(b)


@pytest.mark.parametrize(
    ("title", "expected"),
    [("Hello World", "hello-world"), ("  C++ & Go! ", "c-go"), ("Ｐｙｔｈｏｎ３", "python3"), ("---", ""), ("", "")],
)
def test_slugify(title, expected):
    assert slugify(title) == expected


def test_compares_names_safely():
    assert same_name("José", "Jose\u0301")
    assert same_name(" STRASSE", "straße ")
    assert not same_name("Amy", "Army")


def test_encoding_round_trip():
    text = "中文 é 👍"
    assert text.encode("utf-8").decode("utf-8") == text
    with pytest.raises(UnicodeDecodeError):
        "中文".encode("big5").decode("utf-8")`, debug: '亂碼時先確認資料的 bytes 內容與來源編碼，不要反覆嘗試轉換後存回，否則會永久損壞。看不出差異時用 ascii(text) 顯示每個特殊字元。正規表示式先用最短的樣本測試，再逐步加長。', quiz: ['UnicodeDecodeError 通常表示什麼？', ['檔案不存在', '用錯誤的編碼解讀位元組', '文字太長', '缺少字型'], 1, '應找出資料真正的編碼，而不是用 errors="ignore" 丟掉內容。'] }
  },
  functions: {
    why: '函式讓一段工作有名稱、輸入與輸出，便於測試與重用。呼叫時可依位置或名稱傳入；在參數列加上 * 之後的參數只能用名稱指定，/ 之前的只能用位置指定，能避免誤傳。*args 收集多餘的位置參數，**kwargs 收集多餘的名稱參數。\n\n預設值只在定義函式時計算一次，因此不可使用 list 或 dict 這類可變物件，應以 None 代替再於內部建立。變數查找順序為：區域、外層函式、全域、內建（LEGB）。建議函式只做一件事、優先回傳結果而非修改外部狀態；計算與輸出分開，才容易測試。',
    code: c`from collections.abc import Callable


def order(item: str, /, quantity: int = 1, *, gift: bool = False) -> str:
    return f"{quantity} x {item}{' (gift)' if gift else ''}"


def add_tag(tag: str, tags: list[str] | None = None) -> list[str]:
    tags = [] if tags is None else tags
    tags.append(tag)
    return tags


def total(*prices: float, **discounts: float) -> float:
    return sum(prices) - sum(discounts.values())


def make_counter() -> Callable[[], int]:
    count = 0

    def increase() -> int:
        nonlocal count
        count += 1
        return count

    return increase


def apply(items: list[int], *steps: Callable[[int], int]) -> list[int]:
    for step in steps:
        items = [step(item) for item in items]
    return items


print(order("tea"), "|", order("cake", 2, gift=True))
print(add_tag("a"), add_tag("b"))
print(total(100, 50, coupon=20, member=5))
print(order(*["pen"], **{"quantity": 3}))
counter = make_counter()
print(counter(), counter(), make_counter()())
print(apply([1, -2, 3], abs, lambda n: n * 2))
try:
    order("tea", 1, True)
except TypeError as error:
    print("TypeError:", str(error)[:30])`,
    out: '1 x tea | 2 x cake (gift)\n[\'a\'] [\'b\']\n125\n3 x pen\n1 2 1\n[2, 4, 6]\nTypeError: order() takes from 1 to 2 posi',
    walk: ['item 只能用位置傳入，gift 只能用名稱指定，呼叫端因此更清楚。', 'add_tag 每次都建立新 list，所以第二次結果只有 b。', 'increase 記住外層的 count，每個計數器各自獨立。', '函式本身也是物件，可以當成參數傳遞。'],
    traps: [['def add(tag, tags=[])', '預設 list 只建立一次，內容會在多次呼叫間累積。改用 None。'], ['在迴圈中建立 lambda: i 並稍後執行', '全部都會看到最後的 i。改寫成 lambda i=i: i。']],
    task: ['寫 clamp(value: float, *, low: float = 0, high: float = 100) -> float，限制在範圍內；low 大於 high 時拋出 ValueError。', c`def clamp(value: float, *, low: float = 0, high: float = 100) -> float:
    if low > high:
        raise ValueError("low must not exceed high")
    return max(low, min(value, high))`, ['*, low: float = 0', 'raise ValueError(', 'max(low, min(value, high))'], '參數列中的 * 讓後面的參數必須以名稱指定。'],
    quiz: ['為什麼不應寫 def add(tag, tags=[])？', ['語法錯誤', '預設 list 只建立一次，會被多次呼叫共用', '效能較差', 'list 不能當參數'], 1, '預設值在定義函式時就建立，不是每次呼叫時。'],
    test: { cases: ['一般數值與超出範圍的數值應正確限制。', '等於上下限，以及上下限相同。', '連續呼叫不可互相影響；錯誤用法應明確失敗。'], code: c`import pytest


def clamp(value, *, low=0, high=100):
    if low > high:
        raise ValueError("low must not exceed high")
    return max(low, min(value, high))


def add_tag(tag, tags=None):
    return [*(tags or []), tag]


@pytest.mark.parametrize(("value", "expected"), [(50, 50), (-1, 0), (101, 100), (0, 0), (100, 100)])
def test_clamp_uses_defaults(value, expected):
    assert clamp(value) == expected


def test_clamp_with_custom_range():
    assert clamp(7, low=5, high=5) == 5
    with pytest.raises(ValueError, match="low must not exceed high"):
        clamp(1, low=2, high=1)
    with pytest.raises(TypeError):
        clamp(1, 0, 10)


def test_calls_are_independent():
    assert add_tag("a") == ["a"]
    assert add_tag("b") == ["b"]
    original = ["x"]
    assert add_tag("y", original) == ["x", "y"]
    assert original == ["x"]`, debug: 'UnboundLocalError 表示函式內有指定同名變數，因此被視為區域變數；需要修改外層變數時用 nonlocal，或改以回傳值處理。結果是 None 時，多半是忘了 return。', quiz: ['測試為什麼連續呼叫 add_tag 兩次？', ['提高速度', '驗證預設參數沒有在呼叫之間累積', '測試大寫', '避免快取'], 1, '只呼叫一次無法發現共用預設值的錯誤。'] }
  },
  comprehensions: {
    why: 'comprehension 以一行表達「轉換並篩選」：[f(x) for x in items if 條件]，也能建立 dict 與 set。它比手寫迴圈更清楚，但超過兩層 for 或條件複雜時，應改回一般迴圈。\n\n把方括號換成圓括號就是 generator，一次只產生一個元素，記憶體用量固定，適合大型檔案或無限序列。含有 yield 的函式也是 generator，執行到 yield 就暫停，下次再從該處繼續。generator 只能走訪一次，用完就空了；需要重複使用時應轉成 list，或重新建立。itertools 提供 islice、chain、groupby、batched 等常用工具。',
    code: c`from collections.abc import Iterable, Iterator
from itertools import batched, chain, count, groupby, islice, takewhile

scores = {"Amy": 92, "Bo": 58, "Cat": 75}
print([name for name, score in scores.items() if score >= 60])
print({name: score + 5 for name, score in scores.items()}, {len(n) for n in scores})
print([(x, y) for x in range(3) for y in range(x)])


def read_numbers(lines: Iterable[str]) -> Iterator[int]:
    for number, line in enumerate(lines, start=1):
        text = line.strip()
        if not text or text.startswith("#"):
            continue
        print(f"  reading line {number}")
        yield int(text)


numbers = read_numbers(["# data", "10", "", "20", "30"])
print("nothing read yet")
print(next(numbers))
print(sum(numbers), list(numbers))

squares = (n * n for n in count(1))
print(list(takewhile(lambda n: n < 30, squares)), next(squares))
print(list(islice(count(10, 5), 3)), list(chain([1], (2, 3))))
print(list(batched("abcde", 2)))
words = sorted(["go", "rust", "c", "java"], key=len)
print({size: list(group) for size, group in groupby(words, key=len)})
print(any(n > 2 for n in [1, 3, 5]), sum(n for n in range(5)))`,
    out: '[\'Amy\', \'Cat\']\n{\'Amy\': 97, \'Bo\': 63, \'Cat\': 80} {2, 3}\n[(1, 0), (2, 0), (2, 1)]\nnothing read yet\n  reading line 2\n10\n  reading line 4\n  reading line 5\n50 []\n[1, 4, 9, 16, 25] 49\n[10, 15, 20] [1, 2, 3]\n[(\'a\', \'b\'), (\'c\', \'d\'), (\'e\',)]\n{1: [\'c\'], 2: [\'go\'], 4: [\'rust\', \'java\']}\nTrue 10',
    walk: ['呼叫 read_numbers 時內容尚未執行，直到 next 才開始讀取。', 'sum 取完剩餘元素，因此接著的 list(numbers) 是空的。', 'takewhile 必須取出 36 才知道停止，所以下一個是 49。', 'groupby 只合併相鄰的相同項目，使用前要先排序。'],
    traps: [['對同一個 generator 走訪兩次', '第二次得到空結果。需要重複使用時先轉成 list。'], ['用 comprehension 只為了執行 print 等副作用', '會產生無用的 list。直接寫 for 迴圈。']],
    task: ['寫 generator 函式 windows(items: list[int], size: int)：依序產生長度為 size 的相鄰片段。', c`def windows(items: list[int], size: int):
    for start in range(len(items) - size + 1):
        yield items[start : start + size]`, ['len(items) - size + 1', 'yield items[start : start + size]'], '資料長度不足時，range 為空，自然不產生任何片段。'],
    quiz: ['numbers = (n for n in range(3))，連續呼叫兩次 sum(numbers) 的結果是什麼？', ['3 與 3', '3 與 0', '0 與 3', '錯誤'], 1, 'generator 走完一次就空了。'],
    test: { cases: ['資料應依序正確產生。', '長度不足、剛好相等與空資料。', '以無限序列確認是惰性執行；來源錯誤應在取到該項時才拋出。'], code: c`from itertools import count, islice

import pytest


def parse(lines):
    for line in lines:
        if text := line.strip():
            yield int(text)


def windows(items, size):
    if size < 1:
        raise ValueError("size must be positive")
    return [items[i : i + size] for i in range(len(items) - size + 1)]


def test_parses_lazily():
    endless = (str(n) for n in count(1))
    assert list(islice(parse(endless), 3)) == [1, 2, 3]
    assert list(parse(["", " 5 ", "\n"])) == [5]


def test_error_appears_only_when_reached():
    numbers = parse(["1", "x", "3"])
    assert next(numbers) == 1
    with pytest.raises(ValueError):
        next(numbers)
    assert list(numbers) == []


def test_windows_boundaries():
    assert windows([1, 2, 3, 4], 2) == [[1, 2], [2, 3], [3, 4]]
    assert windows([1, 2], 2) == [[1, 2]]
    assert windows([1], 2) == []
    with pytest.raises(ValueError):
        windows([1], 0)`, debug: '結果是 <generator object> 表示尚未走訪，用 list() 查看。結果莫名為空，則檢查 generator 是否已在別處用過，例如先被 len(list(...)) 取完。複雜的 comprehension 先拆成一般迴圈，再加入 print。', quiz: ['用 count(1) 這種無限序列測試，能證明什麼？', ['速度很快', '函式確實逐項處理，沒有先讀完全部資料', '數字正確', '記憶體充足'], 1, '若函式內部先轉成 list，測試就永遠不會結束。'] }
  },
  'exceptions-context': {
    why: '例外讓錯誤離開正常流程並往上傳遞，直到有人處理。原則是只捕捉你知道如何處理的類型；except Exception: pass 會把真正的程式錯誤藏起來。try 區塊應盡量短，else 放成功後的工作，finally 放必定要執行的清理。\n\n轉換成領域錯誤時，用 raise NewError(...) from error 保留原因，Traceback 會同時顯示兩者。資源應使用 with 管理：進入時取得，離開時無論成功或失敗都會釋放。以 contextlib.contextmanager 可將一般函式變成 context manager，yield 之前是取得，finally 之中是釋放。多個並行工作的錯誤則以 ExceptionGroup 與 except* 處理。',
    code: c`from collections.abc import Iterator
from contextlib import contextmanager, suppress
from pathlib import Path
from tempfile import TemporaryDirectory


class ConfigError(Exception):
    """設定內容不正確。"""


def parse_port(text: str) -> int:
    try:
        port = int(text)
    except ValueError as error:
        raise ConfigError(f"port must be a number: {text!r}") from error
    if not 1 <= port <= 65535:
        raise ConfigError(f"port out of range: {port}")
    return port


@contextmanager
def step(name: str, log: list[str]) -> Iterator[None]:
    log.append(f"begin {name}")
    try:
        yield
    except ConfigError as error:
        log.append(f"failed: {error}")
        raise
    else:
        log.append("saved")
    finally:
        log.append(f"end {name}")


log: list[str] = []
with step("good", log):
    print(parse_port("8080"))
with suppress(ConfigError), step("bad", log):
    parse_port("abc")
print(log)

try:
    parse_port("x")
except ConfigError as error:
    print(error, "<-", type(error.__cause__).__name__)

with TemporaryDirectory() as folder:
    path = Path(folder) / "note.txt"
    path.write_text("hi", encoding="utf-8")
    print(path.read_text(encoding="utf-8"))
print(path.exists())

try:
    raise ExceptionGroup("batch", [ValueError("a"), KeyError("b")])
except* ValueError as group:
    print("values:", len(group.exceptions))
except* KeyError:
    print("keys")`,
    out: '8080\n[\'begin good\', \'saved\', \'end good\', \'begin bad\', "failed: port must be a number: \'abc\'", \'end bad\']\nport must be a number: \'x\' <- ValueError\nhi\nFalse\nvalues: 1\nkeys',
    walk: ['from error 把原始的 ValueError 記在 __cause__。', 'step 失敗時記錄後以單獨的 raise 重新拋出，不會吃掉錯誤。', 'suppress 只忽略指定的類型。', 'TemporaryDirectory 離開 with 時自動刪除整個資料夾。', 'except* 分別處理群組中不同種類的錯誤。'],
    traps: [['except: 或 except Exception: pass', '連拼錯名稱都被隱藏。只捕捉預期的類型。'], ['在 finally 中使用 return', '會吃掉正在傳遞的例外。finally 只做清理。']],
    task: ['寫 context manager changed(settings: dict, key: str, value)：暫時修改設定，離開時（包括發生例外）還原原值；key 必定已存在。', c`@contextmanager
def changed(settings: dict, key: str, value):
    original = settings[key]
    settings[key] = value
    try:
        yield settings
    finally:
        settings[key] = original`, ['@contextmanager', 'original = settings[key]', 'yield settings', 'finally:', 'settings[key] = original'], 'yield 要放在 try 裡，還原寫在 finally。'],
    taskPre: 'from contextlib import contextmanager',
    starter: c`# 提示：需要 from contextlib import contextmanager
def changed(settings: dict, key: str, value):
    ...  # TODO：保存原值、修改、yield，最後還原`,
    quiz: ['raise ConfigError("...") from error 的用途是什麼？', ['隱藏原始錯誤', '保留原始原因，方便追查', '自動重試', '結束程式'], 1, 'Traceback 會顯示兩個錯誤以及它們的關係。'],
    test: { cases: ['正常離開時，設定應還原。', '1 與 65535 是可接受的兩端。', '中途發生例外時仍須還原，而且例外要繼續往外傳。'], code: c`from contextlib import contextmanager

import pytest


class ConfigError(Exception):
    pass


def parse_port(text):
    try:
        port = int(text)
    except ValueError as error:
        raise ConfigError(f"not a number: {text!r}") from error
    if not 1 <= port <= 65535:
        raise ConfigError(f"out of range: {port}")
    return port


@contextmanager
def changed(settings, key, value):
    original = settings[key]
    settings[key] = value
    try:
        yield
    finally:
        settings[key] = original


def test_parses_boundaries():
    assert parse_port("1") == 1
    assert parse_port("65535") == 65535


def test_errors_keep_their_cause():
    with pytest.raises(ConfigError, match="not a number") as caught:
        parse_port("abc")
    assert isinstance(caught.value.__cause__, ValueError)
    for text in ["0", "65536"]:
        with pytest.raises(ConfigError, match="out of range"):
            parse_port(text)


def test_restores_after_success_and_failure():
    settings = {"debug": False}
    with changed(settings, "debug", True):
        assert settings["debug"] is True
    assert settings["debug"] is False
    with pytest.raises(RuntimeError, match="boom"), changed(settings, "debug", True):
        raise RuntimeError("boom")
    assert settings["debug"] is False`, debug: 'Traceback 出現「The above exception was the direct cause」時，先看上方的原始錯誤。錯誤消失不見，搜尋專案中的 except: 與 pass。需要記錄但不處理時，用 logging.exception 後再 raise。', quiz: ['測試為什麼要在 with 區塊中故意拋出 RuntimeError？', ['測試 pytest', '確認失敗路徑也會還原狀態，且錯誤沒有被吃掉', '增加覆蓋率數字', '讓測試變慢'], 1, '清理程式最常在失敗路徑上出錯，必須特別驗證。'] }
  },
  'classes-dataclasses': {
    why: 'class 把資料與操作放在一起，並維護「永遠成立的規則」。主要用來存放資料時，用 dataclass 自動產生 __init__、__repr__ 與 __eq__；加上 frozen=True 就不可修改，適合作為設定或字典的鍵；slots=True 減少記憶體，並能防止拼錯屬性名稱。\n\n檢查規則寫在 __post_init__，讓不合法的物件無法建立。property 讓計算結果像欄位一樣讀取，也能在設定時驗證。名稱前加底線代表內部使用，Python 不會強制禁止，但其他人不應依賴。繼承適合真正的「是一種」關係；只是想重用功能時，把物件當成欄位（組合）通常更有彈性。',
    code: c`from dataclasses import asdict, dataclass, field, replace


@dataclass(frozen=True, slots=True)
class Course:
    title: str
    hours: int
    tags: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        if not self.title.strip():
            raise ValueError("title is required")
        if self.hours <= 0:
            raise ValueError("hours must be positive")

    @classmethod
    def from_text(cls, text: str) -> "Course":
        title, hours = text.split(":")
        return cls(title.strip(), int(hours))


@dataclass
class Student:
    name: str
    courses: list[Course] = field(default_factory=list)
    _points: int = field(default=0, repr=False)

    @property
    def points(self) -> int:
        return self._points

    @points.setter
    def points(self, value: int) -> None:
        if value < 0:
            raise ValueError("points must not be negative")
        self._points = value

    @property
    def total_hours(self) -> int:
        return sum(course.hours for course in self.courses)


python = Course.from_text("Python: 40")
print(python, python == Course("Python", 40), len({python, Course("Python", 40)}))
print(replace(python, hours=60).hours, asdict(python)["tags"])

amy, bo = Student("Amy"), Student("Bo")
amy.courses += [python, Course("SQL", 10)]
amy.points = 5
print(amy.total_hours, bo.courses, amy.points, bo)

for action in (lambda: Course("", 1), lambda: setattr(python, "hours", 1), lambda: setattr(amy, "points", -1)):
    try:
        action()
    except (ValueError, AttributeError) as error:
        print(type(error).__name__, error)`,
    out: 'Course(title=\'Python\', hours=40, tags=()) True 1\n60 ()\n50 [] 5 Student(name=\'Bo\', courses=[])\nValueError title is required\nFrozenInstanceError cannot assign to field \'hours\'\nValueError points must not be negative',
    walk: ['frozen 的 dataclass 可以雜湊，因此能放進 set 並去除重複。', 'field(default_factory=list) 讓每個學生有自己的 list。', 'replace 建立修改後的新物件，原物件不變，且會再次執行檢查。', 'FrozenInstanceError 是 AttributeError 的一種。'],
    traps: [['courses: list = [] 當成 dataclass 欄位', '會直接拋出錯誤；一般 class 則會讓所有物件共用同一個 list。使用 default_factory。'], ['為了重用幾個函式而建立多層繼承', '關係難以理解。改用組合或一般函式。']],
    task: ['定義不可變的 dataclass Money：amount: int、currency: str；amount 為負時拋出 ValueError。', c`@dataclass(frozen=True)
class Money:
    amount: int
    currency: str

    def __post_init__(self) -> None:
        if self.amount < 0:
            raise ValueError("amount must not be negative")`, ['@dataclass(frozen=True)', 'class Money:', '__post_init__', 'raise ValueError('], '檢查寫在 __post_init__，建立物件時會自動執行。'],
    taskPre: 'from dataclasses import dataclass',
    quiz: ['dataclass 的 list 欄位為什麼要用 default_factory？', ['加快建立', '讓每個物件擁有自己的 list', '使 list 不可變', '自動排序'], 1, '直接指定 list 會被所有物件共用，因此 dataclass 會拒絕。'],
    test: { cases: ['合法資料應建立成功，相同內容視為相等。', '時數 1 是最小值；每個物件的清單彼此獨立。', '不合法資料、修改不可變物件都應失敗。'], code: c`from dataclasses import FrozenInstanceError, dataclass, field, replace

import pytest


@dataclass(frozen=True)
class Course:
    title: str
    hours: int

    def __post_init__(self):
        if not self.title.strip() or self.hours < 1:
            raise ValueError("invalid course")


@dataclass
class Student:
    name: str
    courses: list[Course] = field(default_factory=list)


def test_value_objects():
    assert Course("Python", 1) == Course("Python", 1)
    assert Course("Python", 1) != Course("Python", 2)
    assert len({Course("Python", 1), Course("Python", 1)}) == 1


def test_students_do_not_share_courses():
    amy, bo = Student("Amy"), Student("Bo")
    amy.courses.append(Course("Python", 1))
    assert len(amy.courses) == 1
    assert bo.courses == []


def test_rules_cannot_be_bypassed():
    for title, hours in [("", 1), ("  ", 1), ("Python", 0)]:
        with pytest.raises(ValueError):
            Course(title, hours)
    course = Course("Python", 1)
    with pytest.raises(FrozenInstanceError):
        course.hours = 0
    with pytest.raises(ValueError):
        replace(course, hours=0)`, debug: '屬性值不正確時，用 vars(obj) 或 repr 查看全部欄位（slots 物件沒有 vars）。AttributeError 多半是名稱拼錯，或忘了在 __init__ 指定。多個物件一起改變，檢查是否把可變資料寫在 class 層級。', quiz: ['為什麼也要測試 replace(course, hours=0)？', ['replace 很慢', '確認從其他途徑建立物件時，規則同樣有效', '測試複製速度', 'dataclass 要求'], 1, '不變量必須在每一種建立方式都成立。'] }
  }
};
