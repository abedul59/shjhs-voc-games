import { code as c } from '../code.js';

export default {
  'modules-packages': {
    why: '一個 .py 檔就是一個模組，含有 __init__.py 的資料夾則是套件。模組第一次被 import 時會執行一次，結果存進 sys.modules，之後再次 import 只會取得同一個物件。因此模組最外層不應放耗時工作或連線，只放定義。\n\n建議使用 src 版面：src/套件名稱/，並以 python -m 套件.模組 執行，匯入路徑才會一致。套件內以絕對匯入 from academy.course import Course 最清楚。__init__.py 可重新匯出公開項目，配合 __all__ 說明哪些是正式介面，內部檔案以底線開頭。出現循環匯入時，通常代表兩個模組的責任混在一起，應把共用部分移到第三個模組。',
    code: c`import importlib
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

FILES = {
    "academy/__init__.py": 'from academy.course import Course\n\n__all__ = ["Course"]\n',
    "academy/course.py": (
        'print("loading course")\n'
        "from academy._rules import clamp_hours\n\n\n"
        "class Course:\n"
        "    def __init__(self, title, hours):\n"
        "        self.title, self.hours = title, clamp_hours(hours)\n"
    ),
    "academy/_rules.py": "MAX_HOURS = 100\n\n\ndef clamp_hours(hours):\n    return min(hours, MAX_HOURS)\n",
    "academy/__main__.py": 'from academy import Course\n\nprint("cli:", Course("Python", 500).hours)\n',
}

with TemporaryDirectory() as root:
    for name, content in FILES.items():
        path = Path(root, name)
        path.parent.mkdir(exist_ok=True)
        path.write_text(content, encoding="utf-8")

    sys.path.insert(0, root)
    academy = importlib.import_module("academy")
    importlib.import_module("academy")
    print(academy.Course("SQL", 30).hours, academy.__all__)
    print(sorted(name for name in sys.modules if name.startswith("academy")))
    sys.path.remove(root)

    result = subprocess.run([sys.executable, "-m", "academy"], cwd=root, capture_output=True, text=True)
    print(result.stdout.splitlines())`,
    out: 'loading course\n30 [\'Course\']\n[\'academy\', \'academy._rules\', \'academy.course\']\n[\'loading course\', \'cli: 100\']',
    walk: ['範例在暫存資料夾建立真正的套件，方便觀察；實際專案直接建立這些檔案即可。', 'import 兩次，但 loading course 只印出一次。', '使用者只需知道 academy.Course，內部檔案可自由調整。', 'python -m academy 會執行 __main__.py，套件因此可當成指令使用。'],
    traps: [['直接執行套件內的檔案 python academy/course.py', '找不到 academy 套件。從上層資料夾執行 python -m academy.course。'], ['在模組最外層連線資料庫', '任何人 import 都會觸發，測試也變慢。放進函式中，由 main 呼叫。']],
    task: ['寫 academy/__init__.py 的內容：從 academy.course 匯出 Course，從 academy.report 匯出 summarize，並以 __all__ 列出兩者。', c`from academy.course import Course
from academy.report import summarize

__all__ = ["Course", "summarize"]`, ['from academy.course import Course', 'from academy.report import summarize', '__all__ = ["Course", "summarize"]'], '__all__ 是由名稱字串組成的 list。'],
    taskNoRun: true,
    quiz: ['同一個模組在程式中被 import 三次，最外層程式會執行幾次？', ['0', '1', '3', '不一定'], 1, '結果會快取在 sys.modules。'],
    test: { cases: ['公開介面應能直接匯入使用。', '重複匯入應得到同一個物件，且只執行一次。', '缺少的模組應給出清楚錯誤，可選套件則有替代方案。'], code: c`import importlib
import sys

import pytest


@pytest.fixture
def package(tmp_path, monkeypatch):
    folder = tmp_path / "demo_pkg"
    folder.mkdir()
    (folder / "__init__.py").write_text("from demo_pkg.core import add\n__all__ = ['add']\n")
    (folder / "core.py").write_text("loads = []\nloads.append(1)\n\n\ndef add(a, b):\n    return a + b\n")
    monkeypatch.syspath_prepend(tmp_path)
    yield importlib.import_module("demo_pkg")
    for name in [name for name in sys.modules if name.startswith("demo_pkg")]:
        del sys.modules[name]


def optional(name):
    try:
        return importlib.import_module(name)
    except ModuleNotFoundError as error:
        if error.name != name:
            raise
        return None


def test_public_api(package):
    assert package.add(2, 3) == 5
    assert package.__all__ == ["add"]


def test_module_runs_once(package):
    first = importlib.import_module("demo_pkg.core")
    second = importlib.import_module("demo_pkg.core")
    assert first is second
    assert first.loads == [1]


def test_missing_modules():
    assert optional("json") is not None
    assert optional("no_such_package") is None`, debug: 'ModuleNotFoundError 時印出 sys.path，確認套件的上層資料夾在其中。partially initialized module 是循環匯入，依 Traceback 找出兩個互相匯入的檔案。匯入到錯誤的檔案，則印出 模組.__file__。', quiz: ['optional 為什麼要檢查 error.name？', ['為了排序', '區分「套件本身不存在」與「套件內部缺少其他模組」', '避免警告', '加快匯入'], 1, '後者代表安裝損壞，不應當成沒有安裝而忽略。'] }
  },
  typing: {
    why: '型別標註不會影響執行，而是讓 mypy 或 pyright 在執行前找出錯誤，也讓編輯器提示更準確。寫法以現代語法為主：list[str]、int | None、def first[T](items: list[T]) -> T。函式的輸入宜寬、輸出宜具體，例如參數用 Iterable[int]，回傳用 list[int]。\n\nProtocol 描述「具備哪些方法」，不需要繼承就能符合，適合替換資料來源或測試替身。TypedDict 描述固定鍵的字典，Literal 限制可用的字串。Any 會關閉檢查，不確定時用 object 並先以 isinstance 縮小範圍。外部資料不能只靠標註，仍須在執行時驗證。',
    code: c`from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass
from typing import Literal, NotRequired, Protocol, TypedDict, assert_never

type Status = Literal["draft", "published"]


class CourseData(TypedDict):
    title: str
    hours: int
    note: NotRequired[str]


class Notifier(Protocol):
    def send(self, message: str) -> bool: ...


@dataclass
class ConsoleNotifier:
    prefix: str

    def send(self, message: str) -> bool:
        print(self.prefix, message)
        return True


def announce(notifier: Notifier, names: Iterable[str]) -> int:
    return sum(notifier.send(f"Hi {name}") for name in names)


def best[T](items: Sequence[T], key: Callable[[T], float]) -> T | None:
    return max(items, key=key) if items else None


def label(status: Status) -> str:
    match status:
        case "draft":
            return "草稿"
        case "published":
            return "已發布"
        case _:
            assert_never(status)


def parse_course(data: object) -> CourseData:
    match data:
        case {"title": str(title), "hours": int(hours)}:
            return {"title": title, "hours": hours}
        case _:
            raise ValueError("invalid course")


print(announce(ConsoleNotifier(">"), ["Amy", "Bo"]))
print(best(["go", "python", "c"], key=len), best([], key=abs))
print(label("draft"), parse_course({"title": "SQL", "hours": 3}))
try:
    parse_course({"title": "SQL", "hours": "3"})
except ValueError as error:
    print(error)`,
    out: '> Hi Amy\n> Hi Bo\n2\npython None\n草稿 {\'title\': \'SQL\', \'hours\': 3}\ninvalid course',
    walk: ['ConsoleNotifier 沒有繼承 Notifier，只要方法相符即可。', 'best[T] 讓回傳型別與輸入元素一致：傳入 str 就得到 str | None。', '日後 Status 新增狀態而 label 沒有處理，assert_never 會讓 mypy 報錯。', '執行 mypy --strict 檔名.py 檢查整個檔案。'],
    traps: [['以為標註後，傳入錯誤型別會自動報錯', 'Python 執行時不檢查。用 mypy 檢查，並在邊界驗證外部資料。'], ['遇到型別錯誤就改成 Any', '等於關閉檢查。先用 isinstance 縮小範圍，或修正真正的問題。']],
    task: ['寫泛型函式 first[T](items: Iterable[T], default: T) -> T：回傳第一個元素，沒有則回傳 default。', c`def first[T](items: Iterable[T], default: T) -> T:
    return next(iter(items), default)`, ['def first[T](', 'items: Iterable[T]', 'next(iter(items), default)'], 'next 的第二個參數是沒有元素時的預設值。'],
    taskPre: 'from collections.abc import Iterable',
    quiz: ['class 要符合某個 Protocol，必須做什麼？', ['繼承它', '具備相同名稱與型別的方法', '註冊到清單', '使用 dataclass'], 1, 'Protocol 依結構判斷，不需要明確繼承。'],
    test: { cases: ['合法資料應轉換成功。', '空序列回傳 None；多餘欄位可接受。', '缺少欄位或型別不符時應拒絕，並以替身驗證 Protocol。'], code: c`from collections.abc import Callable, Sequence
from typing import Protocol

import pytest


class Notifier(Protocol):
    def send(self, message: str) -> bool: ...


class FakeNotifier:
    def __init__(self, fail_for: str = "") -> None:
        self.sent: list[str] = []
        self.fail_for = fail_for

    def send(self, message: str) -> bool:
        self.sent.append(message)
        return self.fail_for not in message if self.fail_for else True


def announce(notifier: Notifier, names: Sequence[str]) -> int:
    return sum(notifier.send(f"Hi {name}") for name in names)


def best[T](items: Sequence[T], key: Callable[[T], float]) -> T | None:
    return max(items, key=key) if items else None


def parse_hours(data: object) -> int:
    match data:
        case {"hours": bool()}:
            raise ValueError("hours must be a number")
        case {"hours": int(hours)} if hours > 0:
            return hours
        case _:
            raise ValueError("invalid hours")


def test_announce_counts_successes():
    fake = FakeNotifier(fail_for="Bo")
    assert announce(fake, ["Amy", "Bo", "Cat"]) == 2
    assert fake.sent == ["Hi Amy", "Hi Bo", "Hi Cat"]


def test_best_handles_empty():
    assert best(["go", "python"], key=len) == "python"
    assert best([], key=len) is None


@pytest.mark.parametrize("data", [None, {}, {"hours": "3"}, {"hours": 0}, {"hours": True}, [3]])
def test_runtime_validation(data):
    assert parse_hours({"hours": 3, "extra": 1}) == 3
    with pytest.raises(ValueError):
        parse_hours(data)`, debug: '在程式中加入 reveal_type(變數)，mypy 會印出它推論的型別。錯誤訊息出現 None，代表有路徑可能回傳 None，應先判斷再使用。第三方套件缺少型別時，安裝對應的 types- 套件。', quiz: ['為什麼要另外測試 {"hours": True}？', ['True 是關鍵字', 'bool 是 int 的子類別，isinstance(True, int) 為真', 'JSON 沒有 True', 'mypy 要求'], 1, '沒有特別處理時，True 會被當成 1。'] }
  },
  decorators: {
    why: 'decorator 是接收函式並回傳新函式的函式，@timed 等同於 func = timed(func)。它適合加上與業務無關的共通行為，例如記錄、計時、快取、權限與重試。包裝時一定要用 functools.wraps，否則名稱、文件與型別資訊都會變成 wrapper 的。\n\n需要參數時要多一層：retry(times=3) 先回傳 decorator，再由它包裝函式。內層函式能記住外層變數，稱為 closure。descriptor 則定義 __get__、__set__，用來控制屬性存取，property 與方法本身都是這樣實作。decorator 會隱藏行為，過度使用會讓流程難以追蹤；只有一兩處需要時，直接呼叫函式更清楚。',
    code: c`import functools
from collections.abc import Callable


def logged[**P, R](func: Callable[P, R]) -> Callable[P, R]:
    @functools.wraps(func)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
        result = func(*args, **kwargs)
        print(f"{func.__name__}{args} -> {result}")
        return result

    return wrapper


def retry[**P, R](times: int, only: type[Exception]) -> Callable[[Callable[P, R]], Callable[P, R]]:
    def decorator(func: Callable[P, R]) -> Callable[P, R]:
        @functools.wraps(func)
        def wrapper(*args: P.args, **kwargs: P.kwargs) -> R:
            for _ in range(times - 1):
                try:
                    return func(*args, **kwargs)
                except only as error:
                    print("retry after", error)
            return func(*args, **kwargs)

        return wrapper

    return decorator


class Positive:
    def __set_name__(self, owner: type, name: str) -> None:
        self.name = "_" + name

    def __get__(self, instance, owner=None):
        return self if instance is None else getattr(instance, self.name)

    def __set__(self, instance, value: float) -> None:
        if value <= 0:
            raise ValueError(f"{self.name[1:]} must be positive")
        setattr(instance, self.name, value)


class Rectangle:
    width = Positive()
    height = Positive()

    def __init__(self, width: float, height: float) -> None:
        self.width, self.height = width, height


@logged
def add(a: int, b: int) -> int:
    """相加兩個整數。"""
    return a + b


attempts = iter([TimeoutError("slow"), TimeoutError("slow"), "data"])


@retry(times=3, only=TimeoutError)
def fetch() -> str:
    match next(attempts):
        case Exception() as error:
            raise error
        case value:
            return value


@functools.cache
def fibonacci(n: int) -> int:
    return n if n < 2 else fibonacci(n - 1) + fibonacci(n - 2)


add(2, 3)
print(add.__name__, add.__doc__)
print(fetch())
print(fibonacci(80), fibonacci.cache_info().misses)
try:
    Rectangle(3, -1)
except ValueError as error:
    print(error)`,
    out: 'add(2, 3) -> 5\nadd 相加兩個整數。\nretry after slow\nretry after slow\ndata\n23416728348467685 81\nheight must be positive',
    walk: ['[**P, R] 保留原函式的參數與回傳型別，型別檢查仍然有效。', 'retry 的最後一次不捕捉例外，讓錯誤自然傳出。', 'cache 記住算過的結果，因此 fibonacci(80) 只計算 81 次。', 'Positive 可重複用於多個屬性，不必為每個欄位寫一次 property。'],
    traps: [['忘了 functools.wraps', '函式名稱變成 wrapper，除錯與文件都會混亂。'], ['對方法使用 functools.cache', '快取會讓物件無法釋放。改用 cached_property 或獨立函式。']],
    task: ['寫 decorator count_calls：在包裝後的函式上以 .calls 屬性記錄被呼叫的次數。', c`def count_calls(func):
    @functools.wraps(func)
    def wrapper(*args, **kwargs):
        wrapper.calls += 1
        return func(*args, **kwargs)

    wrapper.calls = 0
    return wrapper`, ['@functools.wraps(func)', 'wrapper.calls += 1', 'return func(*args, **kwargs)', 'wrapper.calls = 0'], '函式也是物件，可以直接加上屬性。'],
    taskPre: 'import functools',
    quiz: ['@retry(times=3) 比 @logged 多一層函式，原因是什麼？', ['效能需求', '要先接收參數，再回傳真正的 decorator', '語法規定三層', '支援非同步'], 1, 'retry(times=3) 執行後的結果才是用來包裝函式的 decorator。'],
    test: { cases: ['失敗兩次後成功，應共呼叫三次並回傳結果。', '第一次就成功只呼叫一次；次數設為 1 時不重試。', '不在指定類型內的錯誤應立即傳出；函式名稱要保留。'], code: c`import functools

import pytest


def retry(times, only):
    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            for _ in range(times - 1):
                try:
                    return func(*args, **kwargs)
                except only:
                    pass
            return func(*args, **kwargs)

        return wrapper

    return decorator


def scripted(times, *steps):
    calls = []

    @retry(times=times, only=TimeoutError)
    def action():
        """測試用動作。"""
        step = steps[len(calls)]
        calls.append(step)
        if isinstance(step, Exception):
            raise step
        return step

    return action, calls


def test_retries_until_success():
    action, calls = scripted(3, TimeoutError(), TimeoutError(), "ok")
    assert action() == "ok"
    assert len(calls) == 3


def test_stops_as_early_as_possible():
    action, calls = scripted(3, "ok")
    assert (action(), len(calls)) == ("ok", 1)
    action, calls = scripted(1, TimeoutError())
    with pytest.raises(TimeoutError):
        action()
    assert len(calls) == 1


def test_other_errors_are_not_retried():
    action, calls = scripted(5, ValueError("bad"))
    with pytest.raises(ValueError, match="bad"):
        action()
    assert len(calls) == 1
    assert (action.__name__, action.__doc__) == ("action", "測試用動作。")`, debug: '包裝後行為異常時，用 func.__wrapped__ 直接呼叫原函式，判斷問題在哪一層。多個 decorator 由下往上套用、由上往下執行，順序不同結果也不同。回傳 None 則檢查 wrapper 是否忘了 return。', quiz: ['為什麼測試要驗證呼叫次數，而不只看最後結果？', ['次數較好算', '結果正確也可能多呼叫了好幾次，造成重複副作用', 'pytest 限制', '避免逾時'], 1, '重試與快取的重點正是「呼叫了幾次」。'] }
  },
  'dunder-model': {
    why: '以雙底線開頭與結尾的方法是 Python 的協定：定義 __len__ 後就能用 len()，定義 __iter__ 後就能放進 for，定義 __eq__ 可用 == 比較。自訂型別因此能與內建型別使用相同寫法，不必另外學 obj.get_length() 這類名稱。\n\n規則要一致：定義 __eq__ 後，若要放進 set 或當字典的鍵，也必須定義 __hash__，而且相等的物件雜湊值必須相同。運算遇到不支援的型別應回傳 NotImplemented，讓 Python 嘗試另一方或拋出 TypeError。__repr__ 給開發者看，要能看出內容；__str__ 才是給使用者看的文字。只實作真正有意義的運算即可。',
    code: c`from __future__ import annotations

from collections.abc import Iterator
from functools import total_ordering


@total_ordering
class Duration:
    __slots__ = ("minutes",)

    def __init__(self, minutes: int) -> None:
        self.minutes = minutes

    def __repr__(self) -> str:
        return f"Duration({self.minutes})"

    def __str__(self) -> str:
        return f"{self.minutes // 60}:{self.minutes % 60:02d}"

    def __eq__(self, other: object) -> bool:
        return self.minutes == other.minutes if isinstance(other, Duration) else NotImplemented

    def __lt__(self, other: Duration) -> bool:
        return self.minutes < other.minutes if isinstance(other, Duration) else NotImplemented

    def __hash__(self) -> int:
        return hash(self.minutes)

    def __add__(self, other: Duration) -> Duration:
        return Duration(self.minutes + other.minutes) if isinstance(other, Duration) else NotImplemented

    def __bool__(self) -> bool:
        return self.minutes > 0


class Playlist:
    def __init__(self, *items: Duration) -> None:
        self._items = list(items)

    def __len__(self) -> int:
        return len(self._items)

    def __iter__(self) -> Iterator[Duration]:
        return iter(self._items)

    def __getitem__(self, index: int | slice) -> Duration | Playlist:
        found = self._items[index]
        return Playlist(*found) if isinstance(index, slice) else found

    def __contains__(self, item: object) -> bool:
        return item in self._items


short, long = Duration(45), Duration(90)
print(short + long, repr(long), short < long, max(short, long))
print(len({Duration(45), short}), bool(Duration(0)), short == 45)
playlist = Playlist(short, long, Duration(5))
print(len(playlist), [str(item) for item in playlist], Duration(90) in playlist)
print(len(playlist[1:]), playlist[-1], sum(playlist, start=Duration(0)))
try:
    short + 5
except TypeError as error:
    print(error)`,
    out: '2:15 Duration(90) True 1:30\n1 False False\n3 [\'0:45\', \'1:30\', \'0:05\'] True\n2 0:05 2:20\nunsupported operand type(s) for +: \'Duration\' and \'int\'',
    walk: ['total_ordering 由 __eq__ 與 __lt__ 補齊其他比較。', '__str__ 顯示 2:15，__repr__ 顯示建立物件的寫法。', '回傳 NotImplemented 讓 Python 產生清楚的 TypeError；== 則得到 False。', 'sum 需要 start=Duration(0)，因為預設從整數 0 開始。'],
    traps: [['只定義 __eq__ 而沒有 __hash__', '物件變成不可雜湊，無法放進 set。兩者一起定義，或使用 frozen dataclass。'], ['可變物件用會改變的欄位計算雜湊', '放進 dict 後修改就找不到。只以不可變欄位計算。']],
    task: ['定義 class Shelf：建構時接收 books: list[str]，支援 len(shelf)、for 走訪與 "x in shelf"（不分大小寫）。', c`class Shelf:
    def __init__(self, books: list[str]) -> None:
        self.books = list(books)

    def __len__(self) -> int:
        return len(self.books)

    def __iter__(self):
        return iter(self.books)

    def __contains__(self, title: str) -> bool:
        return title.lower() in (book.lower() for book in self.books)`, ['def __len__(self)', 'def __iter__(self)', 'def __contains__(self', '.lower()'], '三個協定分別對應 len、for 與 in。'],
    quiz: ['a == b 為真時，hash(a) 與 hash(b) 必須如何？', ['可以不同', '必須相同', '必須為 0', '沒有關係'], 1, 'set 與 dict 先用雜湊找位置，不同就無法判斷為同一項。'],
    test: { cases: ['相加、比較與排序應正確。', '0 分鐘、空的播放清單與切片。', '與不相容型別運算應拋出 TypeError；相等物件必須有相同雜湊。'], code: c`from functools import total_ordering

import pytest


@total_ordering
class Duration:
    def __init__(self, minutes):
        self.minutes = minutes

    def __eq__(self, other):
        return self.minutes == other.minutes if isinstance(other, Duration) else NotImplemented

    def __lt__(self, other):
        return self.minutes < other.minutes if isinstance(other, Duration) else NotImplemented

    def __hash__(self):
        return hash(self.minutes)

    def __add__(self, other):
        return Duration(self.minutes + other.minutes) if isinstance(other, Duration) else NotImplemented

    def __str__(self):
        return f"{self.minutes // 60}:{self.minutes % 60:02d}"


def test_arithmetic_and_format():
    assert Duration(45) + Duration(90) == Duration(135)
    assert str(Duration(0)) == "0:00"
    assert str(Duration(61)) == "1:01"


def test_ordering_and_hash():
    items = [Duration(9), Duration(1), Duration(5)]
    assert [item.minutes for item in sorted(items)] == [1, 5, 9]
    assert Duration(5) >= Duration(5)
    assert hash(Duration(5)) == hash(Duration(5))
    assert len({Duration(5), Duration(5)}) == 1


def test_incompatible_types():
    assert Duration(5) != 5
    with pytest.raises(TypeError):
        Duration(5) + 5
    with pytest.raises(TypeError):
        sorted([Duration(5), 5])`, debug: '自訂方法沒有被使用時，確認名稱拼法與底線數量，並且定義在 class 而不是實例上。物件放進 dict 後找不到，檢查雜湊是否依賴會改變的欄位。', quiz: ['遇到不支援的型別時，__add__ 應該怎麼做？', ['raise NotImplementedError', 'return NotImplemented', 'return None', '自動轉型'], 1, '回傳 NotImplemented 才能讓 Python 嘗試另一方的運算。'] }
  },
  'files-pathlib': {
    why: 'pathlib 以物件表示路徑，用 / 串接，並自動處理不同作業系統的分隔符號。小檔案用 read_text 與 write_text；大檔案應以 with open(...) 逐行讀取，避免全部載入記憶體。文字檔一律指定 encoding="utf-8"，CSV 開檔時還要加 newline=""。\n\n重要檔案不要直接覆寫，因為中途失敗會留下不完整內容。正確做法是先寫入同一資料夾的暫存檔，完成後以 replace 一次替換。使用者提供的檔名不可信，../../etc/passwd 這類輸入會跳出指定資料夾，要先 resolve 再以 is_relative_to 檢查。不可用 pickle 讀取來源不明的檔案，因為它可能執行任意程式。',
    code: c`import csv
import json
from pathlib import Path
from tempfile import TemporaryDirectory


def save_json(path: Path, data: object) -> None:
    temporary = path.with_suffix(path.suffix + ".tmp")
    try:
        temporary.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def safe_path(root: Path, name: str) -> Path:
    target = (root / name).resolve()
    if not target.is_relative_to(root.resolve()):
        raise ValueError(f"path escapes the folder: {name}")
    return target


def average_score(path: Path) -> float:
    total = count = 0
    with path.open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(file):
            total += int(row["score"])
            count += 1
    return total / count


with TemporaryDirectory() as folder:
    root = Path(folder)
    save_json(root / "course.json", {"title": "程式", "hours": 40})
    print(json.loads((root / "course.json").read_text(encoding="utf-8")))

    table = root / "scores.csv"
    with table.open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file)
        writer.writerows([["name", "score"], ["Lin, Amy", 90], ["Bo", 81]])
    print(table.read_text(encoding="utf-8").splitlines()[1], average_score(table))

    print(sorted(path.name for path in root.glob("*.*")), table.stem, table.suffix)
    for name in ["scores.csv", "../secret.txt"]:
        try:
            print("ok", safe_path(root, name).name)
        except ValueError as error:
            print(error)
    try:
        save_json(root / "course.json", {"bad": object()})
    except TypeError:
        print("kept:", json.loads((root / "course.json").read_text(encoding="utf-8"))["hours"])`,
    out: '{\'title\': \'程式\', \'hours\': 40}\n"Lin, Amy",90 85.5\n[\'course.json\', \'scores.csv\'] scores .csv\nok scores.csv\npath escapes the folder: ../secret.txt\nkept: 40',
    walk: ['名字中的逗號由 csv 模組自動加上引號，不可自己用 split(",") 解析。', 'DictReader 逐行讀取，數 GB 的檔案也不會耗盡記憶體。', 'save_json 失敗時原檔案完全不受影響，暫存檔也會清除。', 'ensure_ascii=False 讓中文以原樣儲存。'],
    traps: [['f = open(path) 之後沒有關閉', '內容可能未寫入，檔案也會被占用。使用 with。'], ['直接以使用者提供的檔名組成路徑', '可能讀取到其他資料夾。先經過 safe_path 檢查。']],
    task: ['寫 count_lines(path: Path) -> int：逐行讀取 UTF-8 檔案，計算非空白行數。', c`def count_lines(path: Path) -> int:
    with path.open(encoding="utf-8") as file:
        return sum(1 for line in file if line.strip())`, ['with path.open(encoding="utf-8")', 'for line in file', 'line.strip()'], '直接走訪檔案物件，就是逐行讀取。'],
    taskPre: 'from pathlib import Path',
    quiz: ['先寫暫存檔再 replace，主要好處是什麼？', ['檔案較小', '中途失敗時不會破壞原檔案', '速度較快', '自動備份'], 1, 'replace 是一次完成的動作，讀者不會看到寫到一半的內容。'],
    test: { cases: ['寫入再讀出應得到相同內容，包括中文。', '空檔案、只有空白行與最後一行沒有換行。', '寫入失敗要保留原檔案；跳出資料夾的路徑必須拒絕。'], code: c`import json

import pytest


def save_json(path, data):
    temporary = path.with_name(path.name + ".tmp")
    try:
        temporary.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def safe_path(root, name):
    target = (root / name).resolve()
    if not target.is_relative_to(root.resolve()):
        raise ValueError("path escapes the folder")
    return target


def count_lines(path):
    with path.open(encoding="utf-8") as file:
        return sum(1 for line in file if line.strip())


def test_round_trip(tmp_path):
    path = tmp_path / "data.json"
    save_json(path, {"title": "程式", "tags": []})
    assert json.loads(path.read_text(encoding="utf-8")) == {"title": "程式", "tags": []}


@pytest.mark.parametrize(("text", "expected"), [("", 0), ("\n \n", 0), ("a\nb", 2), ("a\n\nb\n", 2)])
def test_counts_lines(tmp_path, text, expected):
    path = tmp_path / "note.txt"
    path.write_text(text, encoding="utf-8")
    assert count_lines(path) == expected


def test_failed_save_keeps_original(tmp_path):
    path = tmp_path / "data.json"
    save_json(path, {"version": 1})
    with pytest.raises(TypeError):
        save_json(path, {"version": object()})
    assert json.loads(path.read_text(encoding="utf-8")) == {"version": 1}
    assert [item.name for item in tmp_path.iterdir()] == ["data.json"]


@pytest.mark.parametrize("name", ["../secret", "/etc/passwd", "a/../../b"])
def test_rejects_unsafe_paths(tmp_path, name):
    assert safe_path(tmp_path, "a/b.txt").name == "b.txt"
    with pytest.raises(ValueError):
        safe_path(tmp_path, name)`, debug: 'FileNotFoundError 時印出 path.resolve() 與 Path.cwd()，常見是執行時的工作目錄與預期不同。需要讀取專案內的檔案，以 Path(__file__).parent 為起點。中文亂碼則確認讀寫兩端的 encoding 相同。', quiz: ['pytest 的 tmp_path 有什麼作用？', ['指向專案根目錄', '為每個測試提供獨立的暫存資料夾', '加速讀寫', '自動產生測試資料'], 1, '測試彼此隔離，也不會弄亂真正的檔案。'] }
  },
  'testing-pytest': {
    why: 'pytest 以一般函式與 assert 撰寫測試，失敗時會顯示兩邊的實際內容。檔名以 test_ 開頭，函式也以 test_ 開頭就會被找到。好的測試分三步：準備資料、執行、檢查，一個測試只驗證一種行為，名稱直接描述預期結果。\n\nfixture 負責準備與清理共用資源；parametrize 讓同一個測試跑多組資料；monkeypatch 暫時替換環境變數或函式。時間、亂數與網路等不穩定來源，最好當成參數傳入，測試時換成固定值，比大量 mock 更簡單可靠。只在真正的外部邊界使用替身，否則測試只是在驗證自己的假設。',
    code: c`from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime, timedelta


@dataclass
class LoginGuard:
    """連續失敗 3 次後鎖定 10 分鐘。"""

    now: Callable[[], datetime] = datetime.now
    failures: dict[str, list[datetime]] = field(default_factory=dict)

    def record_failure(self, name: str) -> None:
        self.failures.setdefault(name, []).append(self.now())

    def is_locked(self, name: str) -> bool:
        start = self.now() - timedelta(minutes=10)
        recent = [moment for moment in self.failures.get(name, []) if moment > start]
        return len(recent) >= 3


class FakeClock:
    def __init__(self) -> None:
        self.time = datetime(2026, 1, 1, 9, 0)

    def __call__(self) -> datetime:
        return self.time

    def advance(self, minutes: int) -> None:
        self.time += timedelta(minutes=minutes)


def test_unlocks_after_ten_minutes():
    clock = FakeClock()
    guard = LoginGuard(now=clock)
    for _ in range(3):
        guard.record_failure("amy")
    assert guard.is_locked("amy")
    assert not guard.is_locked("bo")
    clock.advance(9)
    assert guard.is_locked("amy")
    clock.advance(1)
    assert not guard.is_locked("amy")


if __name__ == "__main__":
    test_unlocks_after_ten_minutes()
    print("passed")`,
    out: 'passed',
    walk: ['now 是可替換的函式，正式使用時就是 datetime.now。', 'FakeClock 讓「等待 10 分鐘」瞬間完成，而且結果固定。', '同時檢查鎖定前一刻（9 分）與解除當下（10 分）。', '存成 test_login.py 後執行 pytest -v，就會自動找到這個測試。'],
    traps: [['在測試中使用 time.sleep 等待', '又慢又不穩定。注入時鐘或縮短設定值。'], ['多個測試共用並修改同一個全域物件', '執行順序不同結果就不同。用 fixture 為每個測試建立新的。']],
    task: ['以 parametrize 寫測試 test_is_even，驗證 (2, True)、(3, False)、(0, True) 三組資料（is_even 已存在）。', c`@pytest.mark.parametrize(("number", "expected"), [(2, True), (3, False), (0, True)])
def test_is_even(number, expected):
    assert is_even(number) == expected`, ['@pytest.mark.parametrize(', '(2, True), (3, False), (0, True)', 'assert is_even(number) == expected'], '第一個參數列出名稱，第二個參數列出每組資料。'],
    taskPre: 'import pytest\n\n\ndef is_even(n):\n    return n % 2 == 0\n',
    quiz: ['測試與「現在時間」有關的程式，最好的做法是什麼？', ['使用 sleep 等待', '把取得時間的函式當成參數，測試時換成固定時間', '只在特定時間執行測試', '不測試'], 1, '由測試控制時間，結果才會固定且快速。'],
    test: { cases: ['連續失敗 3 次應鎖定，其他人不受影響。', '第 2 次不鎖定；剛好 10 分鐘時解除。', '以替身確認寄信失敗時，訂單不會被標示為已通知。'], code: c`from datetime import datetime, timedelta

import pytest


class LoginGuard:
    def __init__(self, now):
        self.now, self.failures = now, []

    def record_failure(self):
        self.failures.append(self.now())

    def is_locked(self):
        return sum(self.now() - moment < timedelta(minutes=10) for moment in self.failures) >= 3


def notify(order, send):
    try:
        send(order["email"])
    except ConnectionError:
        return False
    order["notified"] = True
    return True


@pytest.fixture
def clock():
    class Clock:
        time = datetime(2026, 1, 1)

        def __call__(self):
            return self.time

    return Clock()


@pytest.mark.parametrize(("failures", "locked"), [(0, False), (2, False), (3, True), (4, True)])
def test_locks_after_three_failures(clock, failures, locked):
    guard = LoginGuard(clock)
    for _ in range(failures):
        guard.record_failure()
    assert guard.is_locked() is locked


@pytest.mark.parametrize(("minutes", "locked"), [(9, True), (10, False)])
def test_unlocks_on_time(clock, minutes, locked):
    guard = LoginGuard(clock)
    for _ in range(3):
        guard.record_failure()
    clock.time += timedelta(minutes=minutes)
    assert guard.is_locked() is locked


def test_failed_notification_is_not_recorded():
    def broken(address):
        raise ConnectionError(address)

    order = {"email": "a@example.com"}
    assert notify(order, broken) is False
    assert "notified" not in order
    sent = []
    assert notify(order, sent.append) is True
    assert sent == ["a@example.com"]`, debug: 'pytest -x 在第一個失敗就停止，--lf 只重跑上次失敗的，-k 名稱 篩選測試，--pdb 在失敗處進入除錯器。單獨執行會過、一起執行失敗，通常是測試之間共用狀態。', quiz: ['為什麼同時測試 9 分鐘與 10 分鐘？', ['增加數量', '確認邊界的判斷是「小於」還是「小於等於」', '測試時鐘', '避免重複'], 1, '邊界兩側都測，才能發現差一的錯誤。'] }
  },
  asyncio: {
    why: 'asyncio 用單一執行緒處理大量等待中的工作：遇到 await 就讓出控制權，其他工作趁機執行。它適合網路與資料庫這類 I/O，對純計算沒有幫助。呼叫 async 函式只會建立 coroutine，必須 await 或包成 task 才會執行。\n\n多個工作應使用 TaskGroup：離開區塊前保證全部完成，任一失敗就取消其餘工作並回報。以 asyncio.timeout 設定期限，以 Semaphore 限制同時數量。最常見的錯誤是在 async 函式中使用 time.sleep 或 requests 等同步操作，整個程式都會停住；無法避免時用 asyncio.to_thread 移到執行緒。取消會以 CancelledError 傳入，清理寫在 finally，不要吃掉它。',
    code: c`import asyncio
import time


async def fetch(name: str, delay: float) -> str:
    await asyncio.sleep(delay)
    if name == "bad":
        raise ValueError("bad source")
    return name.upper()


async def fetch_all(names: list[str], limit: int) -> list[str]:
    gate = asyncio.Semaphore(limit)

    async def one(name: str) -> str:
        async with gate:
            return await fetch(name, 0.05)

    async with asyncio.TaskGroup() as group:
        tasks = [group.create_task(one(name)) for name in names]
    return [task.result() for task in tasks]


async def worker(log: list[str]) -> None:
    try:
        await asyncio.sleep(60)
        log.append("finished")
    finally:
        log.append("cleaned up")


async def main() -> None:
    started = time.perf_counter()
    print(await fetch_all(["a", "b", "c", "d"], limit=4))
    print("concurrent:", time.perf_counter() - started < 0.15)

    log: list[str] = []
    try:
        async with asyncio.timeout(0.02):
            await worker(log)
    except TimeoutError:
        print("timeout", log)

    try:
        async with asyncio.TaskGroup() as group:
            group.create_task(worker(log))
            group.create_task(fetch("bad", 0.01))
    except* ValueError as errors:
        print(errors.exceptions[0], log)

    print(await asyncio.to_thread(sum, range(1000)))


asyncio.run(main())`,
    out: '[\'A\', \'B\', \'C\', \'D\']\nconcurrent: True\ntimeout [\'cleaned up\']\nbad source [\'cleaned up\', \'cleaned up\']\n499500',
    walk: ['四個工作同時等待，總時間約 0.05 秒而不是 0.2 秒。', 'tasks 依建立順序保存，因此結果順序與輸入一致。', '逾時會取消 worker，finally 仍然執行清理。', 'bad 失敗後，TaskGroup 自動取消另一個工作。', 'to_thread 把同步函式放到執行緒，不會阻塞事件迴圈。'],
    traps: [['result = fetch("a", 1) 忘了 await', '得到 coroutine 物件而不是結果，並出現 never awaited 警告。'], ['asyncio.create_task(...) 之後不保存也不等待', '錯誤會遺失，任務也可能提早被回收。使用 TaskGroup。']],
    task: ['寫 async def first_ok(name: str, seconds: float) -> str | None：在期限內等待 fetch(name)（已存在），逾時回傳 None。', c`async def first_ok(name: str, seconds: float) -> str | None:
    try:
        async with asyncio.timeout(seconds):
            return await fetch(name)
    except TimeoutError:
        return None`, ['asyncio.timeout(seconds)', 'await fetch(name)', 'except TimeoutError:'], 'try 要包在 timeout 區塊的外面。'],
    taskPre: 'import asyncio\n\n\nasync def fetch(name):\n    return name\n',
    quiz: ['在 async 函式中呼叫 time.sleep(5) 會怎樣？', ['只暫停該工作', '整個事件迴圈停住 5 秒', '自動轉成非同步', '拋出錯誤'], 1, '應使用 await asyncio.sleep(5) 才會讓出控制權。'],
    test: { cases: ['結果順序應與輸入相同。', '沒有資料、上限為 1 都能完成。', '同時數不可超過上限；失敗時其他工作應被取消並完成清理。'], code: c`import asyncio

import pytest


async def run_all(items, limit, action):
    gate = asyncio.Semaphore(limit)

    async def one(item):
        async with gate:
            return await action(item)

    async with asyncio.TaskGroup() as group:
        tasks = [group.create_task(one(item)) for item in items]
    return [task.result() for task in tasks]


@pytest.mark.parametrize(("count", "limit"), [(0, 3), (5, 1), (10, 3)])
def test_respects_limit_and_order(count, limit):
    active = peak = 0

    async def action(n):
        nonlocal active, peak
        active += 1
        peak = max(peak, active)
        await asyncio.sleep(0.001 * (count - n))
        active -= 1
        return n * 2

    result = asyncio.run(run_all(range(count), limit, action))
    assert result == [n * 2 for n in range(count)]
    assert peak == min(count, limit)


def test_failure_cancels_others():
    log = []

    async def action(name):
        if name == "bad":
            await asyncio.sleep(0.01)
            raise ValueError("bad")
        try:
            await asyncio.sleep(60)
            log.append("should not finish")
        finally:
            log.append(f"clean {name}")

    with pytest.raises(ExceptionGroup) as caught:
        asyncio.run(run_all(["slow", "bad"], 5, action))
    assert isinstance(caught.value.exceptions[0], ValueError)
    assert log == ["clean slow"]`, debug: '以 asyncio.run(main(), debug=True) 執行，會警告超過 0.1 秒的阻塞與未等待的 coroutine。程式卡住時，印出 asyncio.all_tasks() 查看每個任務停在哪裡。', quiz: ['TaskGroup 相較 asyncio.gather 的優點是什麼？', ['不需要 await', '任一工作失敗會取消其餘，且離開前保證全部結束', '使用多核心', '自動重試'], 1, '不會留下無人管理的背景工作。'] }
  },
  'threads-processes': {
    why: '選擇方式先看工作性質：等待網路或磁碟用執行緒或 asyncio；大量計算則用多個程序。傳統 Python 有 GIL，同一時間只有一個執行緒執行 Python 程式碼，因此多執行緒無法加速純計算；另有免 GIL 的版本，但套件支援仍在發展。NumPy 等套件在底層運算時會釋放 GIL。\n\nconcurrent.futures 提供相同介面的 ThreadPoolExecutor 與 ProcessPoolExecutor，容易切換。程序之間不共用記憶體，資料要序列化傳送，因此工作要夠大才划算；函式也必須定義在模組最外層。執行緒共用資料時要以 Lock 保護，或改用 Queue 傳遞，避免多人同時修改。',
    code: c`import threading
import time
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor, as_completed


def download(name: str) -> str:
    time.sleep(0.05)
    if name == "bad":
        raise ConnectionError("offline")
    return name.upper()


def count_primes(limits: tuple[int, int]) -> int:
    start, stop = limits
    return sum(n > 1 and all(n % d for d in range(2, int(n**0.5) + 1)) for n in range(start, stop))


class Counter:
    def __init__(self) -> None:
        self.value = 0
        self._lock = threading.Lock()

    def add(self) -> None:
        with self._lock:
            self.value += 1


def main() -> None:
    started = time.perf_counter()
    with ThreadPoolExecutor(max_workers=4) as pool:
        print(list(pool.map(download, ["a", "b", "c", "d"])))
        print("overlapped:", time.perf_counter() - started < 0.15)

        jobs = {pool.submit(download, name): name for name in ["x", "bad"]}
        for job in sorted(as_completed(jobs), key=jobs.get):
            print(jobs[job], job.exception() or job.result())

    with ProcessPoolExecutor(max_workers=2) as pool:
        print(sum(pool.map(count_primes, [(0, 5000), (5000, 10000)])))

    counter = Counter()
    threads = [threading.Thread(target=lambda: [counter.add() for _ in range(1000)]) for _ in range(4)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    print(counter.value)


if __name__ == "__main__":
    main()`,
    out: '[\'A\', \'B\', \'C\', \'D\']\noverlapped: True\nbad offline\nx X\n1229\n4000',
    walk: ['pool.map 的結果順序與輸入相同，與完成先後無關。', 'submit 回傳 Future，錯誤存在其中，取用 result() 時才會拋出。', 'count_primes 定義在最外層，子程序才能找到它。', 'self.value += 1 其實包含讀、加、寫三步，必須用鎖保護。', '沒有 __main__ 保護時，部分系統建立子程序會重複執行整個檔案。'],
    traps: [['用多執行緒加速純 Python 計算', 'GIL 讓它幾乎沒有變快。改用 ProcessPoolExecutor 或 NumPy。'], ['submit 後從不檢查結果', '錯誤完全不會出現。一定要呼叫 result() 或 exception()。']],
    task: ['寫 fetch_all(names: list[str]) -> list[str]：以最多 8 個執行緒執行 download（已存在），依輸入順序回傳結果。', c`def fetch_all(names: list[str]) -> list[str]:
    with ThreadPoolExecutor(max_workers=8) as pool:
        return list(pool.map(download, names))`, ['ThreadPoolExecutor(max_workers=8)', 'pool.map(download, names)', 'list('], '在 with 區塊內用 list 取出全部結果。'],
    taskPre: 'from concurrent.futures import ThreadPoolExecutor\n\n\ndef download(name):\n    return name\n',
    quiz: ['要用純 Python 計算大量質數，最適合哪一種方式？', ['ThreadPoolExecutor', 'asyncio', 'ProcessPoolExecutor', 'time.sleep'], 2, '多個程序各有自己的直譯器，可以真正使用多核心。'],
    test: { cases: ['結果應與循序執行相同且順序一致。', '沒有工作、工作數少於與多於執行緒數。', '個別失敗應回報名稱，不影響其他工作；共用計數不可遺漏。'], code: c`import threading
from concurrent.futures import ThreadPoolExecutor

import pytest


def run_all(names, action, workers=4):
    results, errors = {}, {}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        jobs = {name: pool.submit(action, name) for name in names}
        for name, job in jobs.items():
            if error := job.exception():
                errors[name] = str(error)
            else:
                results[name] = job.result()
    return results, errors


def action(name):
    if name.startswith("bad"):
        raise ConnectionError(f"{name} is offline")
    return name.upper()


@pytest.mark.parametrize("count", [0, 1, 4, 20])
def test_returns_results_in_order(count):
    names = [f"n{i}" for i in range(count)]
    results, errors = run_all(names, action)
    assert list(results) == names
    assert errors == {}


def test_one_failure_does_not_stop_others():
    results, errors = run_all(["a", "bad1", "b"], action)
    assert results == {"a": "A", "b": "B"}
    assert errors == {"bad1": "bad1 is offline"}


def test_lock_protects_counter():
    lock, total = threading.Lock(), 0

    def add(_):
        nonlocal total
        for _ in range(500):
            with lock:
                total += 1

    with ThreadPoolExecutor(8) as pool:
        list(pool.map(add, range(8)))
    assert total == 4000`, debug: '偶發的錯誤先檢查共用資料是否都在鎖內修改。程式停住多半是死結：兩把鎖以不同順序取得，或在執行緒池內等待同一個池的工作。PicklingError 表示函式或資料無法傳到子程序，改為最外層函式與簡單型別。', quiz: ['為什麼錯誤要連同工作名稱一起回報？', ['方便排序', '並行執行時，否則無法得知是哪一項失敗', '節省記憶體', 'Future 要求'], 1, '完成順序不固定，錯誤必須能對應到原始工作。'] }
  },
  packaging: {
    why: 'pyproject.toml 是現代 Python 專案的設定中心：[project] 記錄名稱、版本與相依套件，[build-system] 指定打包工具，pytest、ruff、mypy 的設定也能放在 [tool.*]。函式庫的相依版本應寫寬鬆範圍，例如 httpx>=0.27,<1；應用程式則需另外鎖定完整版本，才能在每台機器得到相同結果。\n\n發布流程為：更新版本與變更紀錄、執行測試、python -m build 產生 wheel、在全新的虛擬環境安裝驗證，再上傳到 PyPI。版本採語意化規則：修正錯誤加第三位，新增相容功能加第二位，不相容變更加第一位。以 [project.scripts] 可將函式變成命令列指令。',
    code: c`import tomllib

PYPROJECT = """
[build-system]
requires = ["setuptools>=77"]
build-backend = "setuptools.build_meta"

[project]
name = "study-tools"
version = "1.4.0"
description = "Study planning helpers"
requires-python = ">=3.12"
dependencies = ["httpx>=0.27,<1"]

[project.optional-dependencies]
dev = ["pytest>=8", "ruff", "mypy"]

[project.scripts]
study = "study_tools.cli:main"

[tool.pytest.ini_options]
addopts = "-q --strict-markers"
"""


def parse_version(text: str) -> tuple[int, int, int]:
    major, minor, patch = (int(part) for part in text.split("."))
    return major, minor, patch


def bump(version: str, change: str) -> str:
    major, minor, patch = parse_version(version)
    match change:
        case "breaking":
            return f"{major + 1}.0.0"
        case "feature":
            return f"{major}.{minor + 1}.0"
        case "fix":
            return f"{major}.{minor}.{patch + 1}"
        case _:
            raise ValueError(f"unknown change: {change}")


project = tomllib.loads(PYPROJECT)["project"]
print(project["name"], project["scripts"]["study"])
print(project["optional-dependencies"]["dev"])
for change in ["fix", "feature", "breaking"]:
    print(change, bump(project["version"], change))
print("1.10.0" > "1.9.0", parse_version("1.10.0") > parse_version("1.9.0"))

# 開發：python -m pip install -e ".[dev]"
# 打包：python -m build
# 驗證：在新的虛擬環境 pip install dist/study_tools-1.4.0-py3-none-any.whl 後執行 study`,
    out: 'study-tools study_tools.cli:main\n[\'pytest>=8\', \'ruff\', \'mypy\']\nfix 1.4.1\nfeature 1.5.0\nbreaking 2.0.0\nFalse True',
    walk: ['名稱 study-tools 用於安裝，import 時使用底線 study_tools。', '-e 以可編輯模式安裝，修改原始碼後立即生效。', '版本不可當成文字比較，"1.10.0" 會被視為比 "1.9.0" 小。', '新增功能後，第三位要歸零。'],
    traps: [['只在自己電腦測試原始碼資料夾', '漏打包的檔案不會被發現。要在全新環境安裝 wheel 測試。'], ['函式庫把相依套件寫死為 httpx==0.27.0', '與其他套件衝突而無法安裝。改用範圍。']],
    task: ['寫 pyproject.toml 的 [project] 區段：name 為 "quiz-app"、version 為 "0.1.0"、需要 Python 3.12 以上，相依 "fastapi>=0.115"。', c`[project]
name = "quiz-app"
version = "0.1.0"
requires-python = ">=3.12"
dependencies = ["fastapi>=0.115"]`, ['name = "quiz-app"', 'version = "0.1.0"', 'requires-python = ">=3.12"', 'dependencies = ["fastapi>=0.115"]'], 'dependencies 是由字串組成的陣列。'],
    taskNoRun: true,
    quiz: ['新增一個不影響既有用法的功能，1.4.2 應變成什麼版本？', ['1.4.3', '1.5.0', '2.0.0', '1.5.2'], 1, '新增相容功能提高第二位，並把第三位歸零。'],
    test: { cases: ['三種變更類型應得到正確版本。', '1.9.0 加功能應為 1.10.0，比較時以數字判斷。', '格式錯誤與未知類型應拋出錯誤；設定檔缺少必要欄位要能指出。'], code: c`import tomllib

import pytest


def bump(version, change):
    major, minor, patch = map(int, version.split("."))
    options = {
        "breaking": (major + 1, 0, 0),
        "feature": (major, minor + 1, 0),
        "fix": (major, minor, patch + 1),
    }
    if change not in options:
        raise ValueError(f"unknown change: {change}")
    return ".".join(map(str, options[change]))


def missing_fields(text):
    project = tomllib.loads(text).get("project", {})
    return [name for name in ("name", "version", "requires-python") if not project.get(name)]


@pytest.mark.parametrize(
    ("version", "change", "expected"),
    [("1.4.2", "fix", "1.4.3"), ("1.9.5", "feature", "1.10.0"), ("1.4.2", "breaking", "2.0.0"), ("0.0.0", "fix", "0.0.1")],
)
def test_bump(version, change, expected):
    assert bump(version, change) == expected


@pytest.mark.parametrize(("version", "change"), [("1.4", "fix"), ("1.4.x", "fix"), ("1.4.2", "typo")])
def test_rejects_bad_input(version, change):
    with pytest.raises(ValueError):
        bump(version, change)


def test_reports_missing_fields():
    assert missing_fields('[project]\nname = "a"\nversion = "1"\nrequires-python = ">=3.12"') == []
    assert missing_fields('[project]\nname = "a"') == ["version", "requires-python"]
    assert missing_fields("") == ["name", "version", "requires-python"]`, debug: '安裝後找不到模組時，列出 wheel 內容：python -m zipfile -l dist/檔名.whl，確認檔案有被打包。套件衝突用 python -m pip check 檢查。pip 顯示找不到符合版本，通常是 requires-python 不相容。', quiz: ['為什麼要在全新的虛擬環境測試 wheel？', ['速度較快', '能發現漏打包的檔案與未宣告的相依套件', '避免更新 pip', '符合 PyPI 規定'], 1, '開發環境常已裝有其他套件，會掩蓋這些問題。'] }
  },
  profiling: {
    why: '最佳化的第一步是量測，因為直覺常常錯誤。timeit 適合比較小段程式；cProfile 列出每個函式的呼叫次數與時間，可找出熱點；tracemalloc 追蹤記憶體配置來源。正式環境中可用 py-spy 直接觀察執行中的程式。\n\n改善順序通常是：先換演算法或資料結構（例如 list 改為 set），再減少重複計算（快取），然後使用內建函式或 NumPy，最後才考慮編譯式語言。每次只改一處並重新量測，並以測試確認結果相同。快取要注意上限與失效時機，否則會造成記憶體成長或回傳過期資料。',
    code: c`import cProfile
import pstats
import tracemalloc
from functools import lru_cache
from io import StringIO
from timeit import repeat


def common_slow(a: list[int], b: list[int]) -> list[int]:
    return [item for item in a if item in b]


def common_fast(a: list[int], b: list[int]) -> list[int]:
    known = set(b)
    return [item for item in a if item in known]


@lru_cache(maxsize=1000)
def steps(n: int) -> int:
    return 0 if n == 1 else 1 + steps(n // 2 if n % 2 == 0 else 3 * n + 1)


def report(limit: int) -> int:
    return max(steps(n) for n in range(1, limit))


a, b = list(range(2000)), list(range(1000, 3000))
print(common_slow(a, b) == common_fast(a, b))
slow = min(repeat(lambda: common_slow(a, b), number=1, repeat=3))
fast = min(repeat(lambda: common_fast(a, b), number=1, repeat=3))
print("faster:", fast * 5 < slow)

with cProfile.Profile() as profiler:
    report(300)
output = StringIO()
pstats.Stats(profiler, stream=output).sort_stats("tottime").print_stats(3)
print("steps" in output.getvalue(), steps.cache_info().hits > 0)

tracemalloc.start()
numbers = [n * n for n in range(50_000)]
_, peak_list = tracemalloc.get_traced_memory()
del numbers
tracemalloc.reset_peak()
total = sum(n * n for n in range(50_000))
_, peak_lazy = tracemalloc.get_traced_memory()
tracemalloc.stop()
print("less memory:", peak_lazy * 10 < peak_list)

# 整個程式：python -m cProfile -s tottime app.py`,
    out: 'True\nfaster: True\nTrue True\nless memory: True',
    walk: ['先確認兩個版本結果相同，再比較速度。', '取多次量測的最小值，可減少系統干擾。', 'tottime 是函式本身花費的時間，不含它呼叫的函式，最適合找熱點。', 'generator 不保存全部結果，記憶體用量幾乎固定。'],
    traps: [['還沒量測就改寫成複雜版本', '可能只改善 1% 的時間，卻增加維護成本。先找出熱點。'], ['使用無上限的快取保存大量不同輸入', '記憶體會持續成長。設定 maxsize。']],
    task: ['寫 has_duplicate(items: list[int]) -> bool：以 set 在一次走訪內判斷是否有重複，發現就立即返回。', c`def has_duplicate(items: list[int]) -> bool:
    seen: set[int] = set()
    for item in items:
        if item in seen:
            return True
        seen.add(item)
    return False`, ['set()', 'if item in seen:', 'return True', 'seen.add(item)'], '一邊走訪一邊記錄看過的項目。'],
    quiz: ['cProfile 結果中，尋找熱點最該先看哪個數字？', ['檔案名稱', 'tottime（函式本身耗時）', '行號', '參數數量'], 1, 'cumtime 包含所有子呼叫，最外層的函式一定最大。'],
    test: { cases: ['快速版與簡單版在多種資料上結果相同。', '空資料、單一元素與全部相同。', '以比較次數驗證成長趨勢，並確認快取有上限。'], code: c`from functools import lru_cache


class Tracked:
    comparisons = 0

    def __init__(self, value):
        self.value = value

    def __hash__(self):
        return hash(self.value)

    def __eq__(self, other):
        Tracked.comparisons += 1
        return self.value == other.value


def common_slow(a, b):
    return [item for item in a if item in b]


def common_fast(a, b):
    known = set(b)
    return [item for item in a if item in known]


def test_versions_agree():
    samples = [[], [1], [2, 2, 2], [3, 1, 2], list(range(50))]
    for a in samples:
        for b in samples:
            assert common_fast(a, b) == common_slow(a, b)


def comparisons(function, size):
    a = [Tracked(n) for n in range(size)]
    b = [Tracked(n) for n in range(size)]
    Tracked.comparisons = 0
    function(a, b)
    return Tracked.comparisons


def test_growth():
    assert comparisons(common_slow, 200) > comparisons(common_slow, 100) * 3
    assert comparisons(common_fast, 200) <= 200 * 2


def test_cache_is_bounded():
    square = lru_cache(maxsize=10)(lambda n: n * n)
    assert [square(n) for n in range(100)][-1] == 9801
    assert square.cache_info().currsize == 10`, debug: '量測結果不穩定時，增加重複次數並取最小值，也確認電腦沒有其他負載。記憶體持續增加，用兩次 tracemalloc 快照的 compare_to 找出增加最多的程式行。', quiz: ['為什麼用「比較次數」而不是秒數作為測試條件？', ['比較容易', '次數固定，不受電腦快慢影響', '秒數無法取得', '次數較小'], 1, '以時間為門檻的測試，在忙碌的機器上常會誤報失敗。'] }
  }
};
