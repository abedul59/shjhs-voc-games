import { code as c } from '../code.js';

export default {
  'python-cli': {
    why: '這個專案製作可新增、列出與統計支出的命令列工具，並練習分層：argparse 只解析文字，Ledger 處理規則，儲存函式負責檔案。main 接收參數清單並回傳離開碼，因此測試可直接呼叫，不必啟動新程序。\n\n命令列工具有共同慣例：結果寫到標準輸出，錯誤寫到標準錯誤；成功回傳 0，使用者輸入錯誤回傳 2，其他失敗回傳 1。金額以整數「分」儲存，避免浮點誤差。檔案先寫入暫存檔再替換，程式中斷也不會損壞既有紀錄。完成後可加入日期篩選、分類預算與 CSV 匯出，並以 [project.scripts] 安裝成 ledger 指令。',
    code: c`import argparse
import json
import sys
from collections import Counter
from dataclasses import asdict, dataclass
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path
from tempfile import TemporaryDirectory


@dataclass(frozen=True)
class Entry:
    day: str
    category: str
    cents: int


class LedgerError(Exception):
    """可直接顯示給使用者的錯誤。"""


def parse_amount(text: str) -> int:
    try:
        cents = Decimal(text) * 100
    except InvalidOperation:
        raise argparse.ArgumentTypeError(f"invalid amount: {text!r}") from None
    if not cents.is_finite() or cents <= 0 or cents != int(cents):
        raise argparse.ArgumentTypeError("amount must be positive with at most 2 decimals")
    return int(cents)


def load(path: Path) -> list[Entry]:
    try:
        return [Entry(**row) for row in json.loads(path.read_text(encoding="utf-8"))]
    except FileNotFoundError:
        return []
    except (json.JSONDecodeError, TypeError) as error:
        raise LedgerError(f"cannot read {path.name}: file is damaged") from error


def save(path: Path, entries: list[Entry]) -> None:
    temporary = path.with_name(path.name + ".tmp")
    temporary.write_text(json.dumps([asdict(e) for e in entries], ensure_ascii=False, indent=2), encoding="utf-8")
    temporary.replace(path)


def money(cents: int) -> str:
    return f"{cents // 100:,}.{cents % 100:02d}"


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="ledger")
    parser.add_argument("--file", type=Path, default=Path("ledger.json"))
    commands = parser.add_subparsers(dest="command", required=True)
    add = commands.add_parser("add", help="新增支出")
    add.add_argument("amount", type=parse_amount)
    add.add_argument("category")
    add.add_argument("--day", type=date.fromisoformat, default=None)
    commands.add_parser("list", help="列出支出")
    commands.add_parser("summary", help="依分類統計")
    return parser


def main(arguments: list[str] | None = None) -> int:
    options = build_parser().parse_args(arguments)
    try:
        entries = load(options.file)
        match options.command:
            case "add":
                entry = Entry((options.day or date.today()).isoformat(), options.category, options.amount)
                save(options.file, [*entries, entry])
                print(f"added {money(entry.cents)} {entry.category}")
            case "list":
                for entry in sorted(entries, key=lambda e: e.day):
                    print(f"{entry.day}  {money(entry.cents):>10}  {entry.category}")
            case "summary":
                totals = Counter()
                for entry in entries:
                    totals[entry.category] += entry.cents
                for category, cents in totals.most_common():
                    print(f"{category:<8}{money(cents):>10}")
    except LedgerError as error:
        print(f"error: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    # 正式使用時改為：raise SystemExit(main())
    with TemporaryDirectory() as folder:
        file = ["--file", str(Path(folder, "ledger.json"))]
        for command in ["add 120 lunch --day 2026-09-02", "add 1250.5 books --day 2026-09-01", "add 80 lunch --day 2026-09-03", "list", "summary"]:
            main([*file, *command.split()])
        Path(folder, "ledger.json").write_text("{broken", encoding="utf-8")
        sys.stderr = sys.stdout
        print("exit code", main([*file, "list"]))`,
    out: 'added 120.00 lunch\nadded 1,250.50 books\nadded 80.00 lunch\n2026-09-01    1,250.50  books\n2026-09-02      120.00  lunch\n2026-09-03       80.00  lunch\nbooks     1,250.50\nlunch       200.00\nerror: cannot read ledger.json: file is damaged\nexit code 1',
    walk: ['parse_amount 交給 argparse 的 type，錯誤時會自動顯示用法並以代碼 2 結束。', 'Decimal 由文字建立，1250.5 精確轉成 125050 分。', '檔案不存在視為沒有資料；內容損壞則明確報錯，不會用空資料覆蓋。', 'main 只負責串接，規則都在可單獨測試的函式中。'],
    traps: [['以 float 儲存金額', '加總後出現 0.30000000000000004。使用整數分或 Decimal。'], ['檔案損壞時當成空清單', '下次新增就會覆蓋全部紀錄。應停止並告知使用者。']],
    task: ['寫 filter_month(entries: list[Entry], month: str) -> list[Entry]：保留 day 屬於 "2026-09" 這類月份的項目，並依日期排序。', c`def filter_month(entries: list[Entry], month: str) -> list[Entry]:
    return sorted((e for e in entries if e.day.startswith(month + "-")), key=lambda e: e.day)`, ['sorted(', 'e.day.startswith(month + "-")', 'key=lambda e: e.day'], 'ISO 日期的文字順序就是時間順序。'],
    taskPre: 'Entry = object',
    quiz: ['為什麼 main 要接收參數清單並回傳數字，而不是直接 sys.exit？', ['執行較快', '測試能直接呼叫並檢查結果', 'argparse 要求', '減少檔案'], 1, '程式入口再以 SystemExit(main()) 轉成離開碼。'],
    test: { cases: ['新增兩筆後，統計金額應正確。', '最小金額 0.01、沒有檔案時的列表。', '負數、三位小數與非數字應回傳代碼 2；損壞的檔案不可被覆蓋。'], code: c`import argparse
import json
import sys
from decimal import Decimal, InvalidOperation

import pytest


def parse_amount(text):
    try:
        cents = Decimal(text) * 100
    except InvalidOperation:
        raise argparse.ArgumentTypeError("invalid amount") from None
    if not cents.is_finite() or cents <= 0 or cents != int(cents):
        raise argparse.ArgumentTypeError("invalid amount")
    return int(cents)


def main(path, arguments):
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("add").add_argument("amount", type=parse_amount)
    commands.add_parser("total")
    options = parser.parse_args(arguments)
    try:
        entries = json.loads(path.read_text()) if path.exists() else []
    except json.JSONDecodeError:
        print("file is damaged", file=sys.stderr)
        return 1
    if options.command == "add":
        path.write_text(json.dumps([*entries, options.amount]))
    else:
        print(sum(entries))
    return 0


@pytest.fixture
def path(tmp_path):
    return tmp_path / "ledger.json"


def test_add_then_total(path, capsys):
    assert main(path, ["total"]) == 0
    for amount in ["0.1", "0.2", "0.01"]:
        assert main(path, ["add", amount]) == 0
    main(path, ["total"])
    assert capsys.readouterr().out.split() == ["0", "31"]


@pytest.mark.parametrize("amount", ["0", "-5", "1.234", "abc", "NaN", "Infinity"])
def test_invalid_amount(path, amount, capsys):
    with pytest.raises(SystemExit) as stopped:
        main(path, ["add", "--", amount])
    assert stopped.value.code == 2
    assert "amount" in capsys.readouterr().err
    assert not path.exists()


def test_damaged_file_is_kept(path, capsys):
    path.write_text("{broken")
    assert main(path, ["add", "5"]) == 1
    assert path.read_text() == "{broken"
    assert "damaged" in capsys.readouterr().err`, debug: '參數沒有依預期解析時，先印出 options。負數會被當成選項，因此要在前面加上 --。以 python -m ledger --help 檢查說明，並用 echo $? 查看離開碼。', quiz: ['capsys 在測試中的作用是什麼？', ['限制執行時間', '擷取標準輸出與標準錯誤的內容', '建立暫存檔', '模擬鍵盤'], 1, '可確認正確結果與錯誤分別寫到對的地方。'] }
  },
  'web-data-project': {
    why: '這個專案整合匯入、儲存與查詢：上傳成績 CSV，驗證後寫入資料庫，再提供統計 API。重點在於整批匯入的一致性，以及錯誤能讓使用者知道如何修正。同一檔案重複上傳時，以內容雜湊辨識並回傳先前結果，不會產生重複資料。\n\n程式分三層：API 處理 HTTP 與狀態碼，服務函式處理規則與交易，資料庫負責限制與彙總。統計在 SQL 內完成，不把所有資料讀到 Python。範例使用 SQLite 方便執行，正式環境改用 PostgreSQL 與連線池，並補上身分驗證、檔案大小限制、背景處理、分頁、資料庫遷移（Alembic）與 OpenTelemetry 追蹤。',
    code: c`import csv
import hashlib
import sqlite3
from collections.abc import Iterator
from contextlib import closing
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field, ValidationError

SCHEMA = """
CREATE TABLE IF NOT EXISTS imports (hash TEXT PRIMARY KEY, row_count INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS scores (
    student_no TEXT NOT NULL, course TEXT NOT NULL,
    score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
    PRIMARY KEY (student_no, course)
);
"""
MAX_BYTES = 1_000_000


class ScoreRow(BaseModel):
    student_no: str = Field(min_length=1, max_length=20)
    course: str = Field(min_length=1, max_length=50)
    score: int = Field(ge=0, le=100)


class CourseStats(BaseModel):
    course: str
    students: int
    average: float


def parse_rows(content: bytes) -> tuple[list[ScoreRow], list[dict]]:
    rows, errors = [], []
    for line, row in enumerate(csv.DictReader(StringIO(content.decode("utf-8-sig"))), start=2):
        try:
            rows.append(ScoreRow.model_validate(row))
        except ValidationError as error:
            errors.append({"line": line, "fields": [str(e["loc"][0]) for e in error.errors()]})
    return rows, errors


def import_scores(db: sqlite3.Connection, content: bytes) -> dict:
    digest = hashlib.sha256(content).hexdigest()
    if found := db.execute("SELECT row_count FROM imports WHERE hash = ?", (digest,)).fetchone():
        return {"imported": found[0], "duplicate": True}
    rows, errors = parse_rows(content)
    if errors or not rows:
        raise HTTPException(422, {"message": "no rows were imported", "errors": errors[:20]})
    with db:
        db.executemany(
            "INSERT INTO scores VALUES (:student_no, :course, :score) ON CONFLICT DO UPDATE SET score = excluded.score",
            [row.model_dump() for row in rows],
        )
        db.execute("INSERT INTO imports VALUES (?, ?)", (digest, len(rows)))
    return {"imported": len(rows), "duplicate": False}


def create_app(path: Path) -> FastAPI:
    app = FastAPI()
    with closing(sqlite3.connect(path)) as setup:
        setup.executescript(SCHEMA)

    def get_db() -> Iterator[sqlite3.Connection]:
        with closing(sqlite3.connect(path, check_same_thread=False)) as db:
            yield db

    Db = Annotated[sqlite3.Connection, Depends(get_db)]

    async def read_body(request: Request) -> bytes:
        content = b""
        async for part in request.stream():
            content += part
            if len(content) > MAX_BYTES:
                raise HTTPException(413, "file is too large")
        return content

    @app.post("/imports")
    def upload(db: Db, content: Annotated[bytes, Depends(read_body)]) -> dict:
        return import_scores(db, content)

    @app.get("/courses/{course}/stats")
    def stats(course: str, db: Db) -> CourseStats:
        count, average = db.execute("SELECT count(*), avg(score) FROM scores WHERE course = ?", (course,)).fetchone()
        if count == 0:
            raise HTTPException(404, "course not found")
        return CourseStats(course=course, students=count, average=round(average, 1))

    return app


if __name__ == "__main__":
    with TemporaryDirectory() as folder:
        client = TestClient(create_app(Path(folder, "academy.db")))
        good = "student_no,course,score\n007,Python,90\n008,Python,75\n"
        print(client.post("/imports", content=good).json(), client.post("/imports", content=good).json())
        print(client.get("/courses/Python/stats").json())
        bad = client.post("/imports", content="student_no,course,score\n009,Python,100\n010,Python,abc\n")
        print(bad.status_code, bad.json()["detail"]["errors"])
        print(client.get("/courses/Python/stats").json()["students"], client.get("/courses/Go/stats").status_code)`,
    out: '{\'imported\': 2, \'duplicate\': False} {\'imported\': 2, \'duplicate\': True}\n{\'course\': \'Python\', \'students\': 2, \'average\': 82.5}\n422 [{\'line\': 3, \'fields\': [\'score\']}]\n2 404',
    walk: ['create_app 接收資料庫位置，每個測試可使用獨立資料庫。', '任何一列有錯就整批不寫入，並列出行號與欄位，使用者可一次修正。', '讀取內容時邊讀邊檢查大小，不會先把超大檔案全部載入。', 'utf-8-sig 可處理 Excel 匯出檔案開頭的隱藏字元。', '匯入紀錄與成績在同一交易寫入，兩者不會不一致。'],
    traps: [['逐列寫入並立即提交', '中途失敗後只有一半資料。整批放在同一個交易。'], ['把全部資料讀到 Python 再計算平均', '資料增加後變慢。由 SQL 的 avg 與 count 計算。']],
    task: ['寫 GET /ready 端點，函式名稱 ready，參數為 db: Db：執行 "SELECT 1" 後回傳 {"status": "ready"}（app 與 Db 已存在）。', c`@app.get("/ready")
def ready(db: Db) -> dict[str, str]:
    db.execute("SELECT 1")
    return {"status": "ready"}`, ['@app.get("/ready")', 'db.execute("SELECT 1")', '"status": "ready"'], '資料庫無法使用時 execute 會拋出例外，端點因此回傳 500。'],
    taskPre: 'from fastapi import FastAPI\n\napp = FastAPI()\nDb = str\n',
    quiz: ['為什麼要保存匯入內容的雜湊值？', ['加密檔案', '辨識重複上傳，避免重複處理', '縮小檔案', '排序資料'], 1, '相同內容會得到相同雜湊。'],
    test: { cases: ['匯入後統計應正確，學號開頭的 0 要保留。', '分數 0 與 100、帶有 BOM 的檔案、重複上傳。', '含有一列錯誤時完全不寫入，並回報正確行號。'], code: c`import csv
import hashlib
import sqlite3
from io import StringIO

import pytest


class ImportFailed(Exception):
    def __init__(self, lines):
        super().__init__(f"invalid lines: {lines}")
        self.lines = lines


def import_scores(db, content):
    digest = hashlib.sha256(content).hexdigest()
    if db.execute("SELECT 1 FROM imports WHERE hash = ?", (digest,)).fetchone():
        return 0
    rows, bad = [], []
    for line, row in enumerate(csv.DictReader(StringIO(content.decode("utf-8-sig"))), start=2):
        try:
            score = int(row["score"])
            if not row["student_no"] or not 0 <= score <= 100:
                raise ValueError
            rows.append((row["student_no"], score))
        except (KeyError, TypeError, ValueError):
            bad.append(line)
    if bad:
        raise ImportFailed(bad)
    with db:
        db.executemany("INSERT INTO scores VALUES (?, ?) ON CONFLICT DO UPDATE SET score = excluded.score", rows)
        db.execute("INSERT INTO imports VALUES (?)", (digest,))
    return len(rows)


@pytest.fixture
def db():
    connection = sqlite3.connect(":memory:")
    connection.executescript("CREATE TABLE imports (hash TEXT PRIMARY KEY); CREATE TABLE scores (student_no TEXT PRIMARY KEY, score INTEGER)")
    yield connection
    connection.close()


def scores(db):
    return dict(db.execute("SELECT * FROM scores ORDER BY student_no"))


@pytest.mark.parametrize("encoding", ["utf-8", "utf-8-sig"])
def test_import(db, encoding):
    content = "student_no,score\n007,0\n008,100\n".encode(encoding)
    assert import_scores(db, content) == 2
    assert scores(db) == {"007": 0, "008": 100}


def test_duplicate_upload_and_correction(db):
    first = b"student_no,score\n007,50\n"
    assert [import_scores(db, first), import_scores(db, first)] == [1, 0]
    assert import_scores(db, first.replace(b"50", b"60")) == 1
    assert scores(db) == {"007": 60}


def test_one_bad_row_blocks_everything(db):
    with pytest.raises(ImportFailed) as failed:
        import_scores(db, b"student_no,score\n007,50\n008,abc\n009,101\n,5\n")
    assert failed.value.lines == [3, 4, 5]
    assert scores(db) == {}`, debug: '匯入失敗先看回報的行號，並以 repr 印出該列，常見是全形數字、隱藏字元或欄位名稱多了空格。database is locked 表示有交易未結束，檢查是否每個寫入都在 with db 內。', quiz: ['檔案有一列錯誤時，為什麼選擇整批不匯入？', ['程式較短', '使用者能確定目前狀態，修正後重新上傳即可', 'SQLite 限制', '速度較快'], 1, '部分匯入會讓人不清楚哪些資料已存在。'] }
  },
  'automation-project': {
    why: '自動化程式常在無人注意時執行，因此必須比互動程式更可靠。這個專案建立小型工作平台：工作由多個步驟組成，每一步完成後記錄狀態，中斷後可從未完成的步驟繼續，不會重複寄信或重複付款。\n\n每個有外部影響的步驟都要有冪等鍵，並支援乾跑（dry run），只顯示將執行的動作。同一工作不可同時執行兩次，需要取得鎖。機密由環境變數或機密管理服務提供，紀錄中一律遮蔽。日誌使用結構化格式，包含工作編號、步驟、結果與耗時。排程可交給 cron、systemd timer 或雲端排程，程式本身只負責「執行一次」。執行失敗或逾時未執行，都要發出通知。',
    code: c`import json
import sqlite3
import time
from collections.abc import Callable
from dataclasses import dataclass, field

SECRET_WORDS = ("token", "password", "secret")


@dataclass
class Context:
    dry_run: bool = False
    data: dict = field(default_factory=dict)


@dataclass(frozen=True)
class Step:
    name: str
    run: Callable[[Context], object]
    has_effect: bool = False
    attempts: int = 1


def log(event: str, **details: object) -> None:
    safe = {k: "***" if any(word in k for word in SECRET_WORDS) else v for k, v in details.items()}
    print(json.dumps({"event": event, **safe}, ensure_ascii=False))


class Runner:
    def __init__(self, db: sqlite3.Connection, sleep: Callable[[float], None] = time.sleep) -> None:
        self.db, self.sleep = db, sleep
        db.execute("CREATE TABLE IF NOT EXISTS steps (run_key TEXT, name TEXT, result TEXT, PRIMARY KEY (run_key, name))")
        db.execute("CREATE TABLE IF NOT EXISTS locks (job TEXT PRIMARY KEY, expires REAL)")

    def run(self, job: str, period: str, steps: list[Step], context: Context, now: float) -> bool:
        with self.db:
            self.db.execute("DELETE FROM locks WHERE job = ? AND expires <= ?", (job, now))
            if self.db.execute("INSERT OR IGNORE INTO locks VALUES (?, ?)", (job, now + 3600)).rowcount == 0:
                log("already running", job=job)
                return False
        try:
            return all(self._step(f"{job}:{period}", step, context) for step in steps)
        finally:
            with self.db:
                self.db.execute("DELETE FROM locks WHERE job = ?", (job,))

    def _step(self, key: str, step: Step, context: Context) -> bool:
        saved = self.db.execute("SELECT result FROM steps WHERE run_key = ? AND name = ?", (key, step.name)).fetchone()
        if saved:
            context.data[step.name] = json.loads(saved[0])
            log("skipped", step=step.name)
            return True
        if step.has_effect and context.dry_run:
            log("would run", step=step.name)
            return True
        for attempt in range(1, step.attempts + 1):
            try:
                result = step.run(context)
                break
            except Exception as error:
                log("failed", step=step.name, attempt=attempt, error=str(error))
                if attempt == step.attempts:
                    return False
                self.sleep(2**attempt)
        context.data[step.name] = result
        if not context.dry_run:
            with self.db:
                self.db.execute("INSERT INTO steps VALUES (?, ?, ?)", (key, step.name, json.dumps(result)))
        log("done", step=step.name)
        return True


sent: list[str] = []
mail_server = iter([ConnectionError("mail server is down")])


def send(context: Context) -> str:
    if error := next(mail_server, None):
        raise error
    sent.append(f"total={context.data['collect']}")
    return "ok"


steps = [Step("collect", lambda context: sum([3, 4, 5])), Step("send", send, has_effect=True)]
runner = Runner(sqlite3.connect(":memory:"), sleep=lambda _: None)
log("start", job="weekly-report", api_token="abc123")
for label, dry_run in [("dry run", True), ("first run", False), ("resume", False), ("run again", False)]:
    print("--", label)
    ok = runner.run("weekly-report", "2026-W36", steps, Context(dry_run), now=0)
    print("ok" if ok else "needs attention", sent)`,
    out: '{"event": "start", "job": "weekly-report", "api_token": "***"}\n-- dry run\n{"event": "done", "step": "collect"}\n{"event": "would run", "step": "send"}\nok []\n-- first run\n{"event": "done", "step": "collect"}\n{"event": "failed", "step": "send", "attempt": 1, "error": "mail server is down"}\nneeds attention []\n-- resume\n{"event": "skipped", "step": "collect"}\n{"event": "done", "step": "send"}\nok [\'total=12\']\n-- run again\n{"event": "skipped", "step": "collect"}\n{"event": "skipped", "step": "send"}\nok [\'total=12\']',
    walk: ['乾跑會計算資料，但不執行有外部影響的步驟，也不留下完成紀錄。', '第一次執行時寄信失敗，collect 的結果已保存；重新執行只補寄信。', '再次執行同一週期時全部略過，不會重複寄送。', '鎖有到期時間，程式當機後不會永遠卡住。', '若寄出後、記錄前當機，仍可能重寄；外部服務支援時，應一併傳送冪等鍵。'],
    traps: [['把密碼寫在程式或紀錄中', '會隨 Git 與日誌外流。由環境變數讀取並遮蔽。'], ['每次失敗都從頭執行', '已完成的寄信或付款會重複。逐步記錄狀態。']],
    task: ['寫 redact(details: dict) -> dict：鍵名（不分大小寫）包含 "token" 或 "password" 時，值換成 "***"；不可修改原字典。', c`def redact(details: dict) -> dict:
    return {
        key: "***" if any(word in key.lower() for word in ("token", "password")) else value
        for key, value in details.items()
    }`, ['key.lower()', '"token", "password"', '"***"', 'details.items()'], '以 dict comprehension 建立新字典。'],
    quiz: ['「乾跑」模式的用途是什麼？', ['加快執行', '先看到將執行哪些動作，但不產生外部影響', '刪除舊資料', '略過驗證'], 1, '適合在正式執行前確認設定與資料。'],
    test: { cases: ['所有步驟成功時依序執行一次。', '失敗後再次執行，只從失敗的步驟繼續。', '乾跑不可產生外部影響；同一週期再次執行不可重複。'], code: c`import pytest


class Runner:
    def __init__(self):
        self.done = {}

    def run(self, key, steps, dry_run=False):
        for name, action, has_effect in steps:
            if (key, name) in self.done:
                continue
            if dry_run:
                if not has_effect:
                    action()
                continue
            try:
                self.done[key, name] = action()
            except ConnectionError:
                return False
        return True


@pytest.fixture
def world():
    class World:
        def __init__(self):
            self.calls, self.failures = [], 0

        def collect(self):
            self.calls.append("collect")

        def send(self):
            if self.failures:
                self.failures -= 1
                raise ConnectionError("offline")
            self.calls.append("send")

        @property
        def steps(self):
            return [("collect", self.collect, False), ("send", self.send, True)]

    return World()


def test_runs_once_per_period(world):
    runner = Runner()
    assert runner.run("2026-W36", world.steps)
    assert runner.run("2026-W36", world.steps)
    assert world.calls == ["collect", "send"]
    runner.run("2026-W37", world.steps)
    assert world.calls.count("send") == 2


def test_resumes_after_failure(world):
    world.failures = 2
    runner = Runner()
    assert [runner.run("w", world.steps) for _ in range(3)] == [False, False, True]
    assert world.calls == ["collect", "send"]


def test_dry_run_has_no_effect(world):
    runner = Runner()
    assert runner.run("w", world.steps, dry_run=True)
    assert "send" not in world.calls
    assert runner.done == {}
    assert runner.run("w", world.steps)
    assert world.calls.count("send") == 1`, debug: '依工作編號篩選日誌，找出最後一個 done 的步驟，問題就在下一步。手動執行正常、排程卻失敗時，比較環境變數、工作目錄與執行身分，三者在 cron 中常與你的終端機不同。', quiz: ['為什麼要讓寄信失敗後再執行一次？', ['確認會重頭開始', '驗證中斷後能繼續，而且不重複已完成的步驟', '測試郵件伺服器', '增加日誌'], 1, '這正是自動化工作最常遇到的真實情況。'] }
  },
  'ai-service-project': {
    why: '模型寫好後還需要一層可靠的服務。這個專案建立推論 API，處理四件事：驗證輸入、將同時到達的請求合併成批次、限制等待數量，以及記錄版本與延遲。批次能大幅提升 GPU 使用率，代價是每個請求最多多等幾毫秒。\n\n等待佇列必須有上限。滿載時立即回傳 503，比讓所有人等到逾時更好；每個請求也要有期限。模型在啟動時載入一次，不可每次請求重新載入，並以 /ready 表示是否可接收流量。推論屬於阻塞計算，要放到執行緒，避免卡住事件迴圈。正式環境應再加入身分驗證、依使用者限流、快取、內容安全檢查，以及固定題庫的品質評估與費用監控。',
    code: c`import asyncio
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager, suppress

import httpx
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

POSITIVE, NEGATIVE = {"good", "great", "love"}, {"bad", "slow", "hate"}


def model(texts: list[str]) -> list[float]:
    """教學用模型；正式環境替換為真正的批次推論。"""
    return [sum((w in POSITIVE) - (w in NEGATIVE) for w in text.lower().split()) / len(text.split()) for text in texts]


class Batcher:
    def __init__(self, predict: Callable[[list[str]], list[float]], max_batch: int = 8, wait: float = 0.01, max_waiting: int = 100) -> None:
        self.predict, self.max_batch, self.wait = predict, max_batch, wait
        self.queue: asyncio.Queue[tuple[str, asyncio.Future[float]]] = asyncio.Queue(max_waiting)
        self.sizes: list[int] = []

    async def submit(self, text: str) -> float:
        future = asyncio.get_running_loop().create_future()
        self.queue.put_nowait((text, future))
        return await future

    async def run(self) -> None:
        while True:
            batch = [await self.queue.get()]
            with suppress(TimeoutError):
                async with asyncio.timeout(self.wait):
                    while len(batch) < self.max_batch:
                        batch.append(await self.queue.get())
            active = [(text, future) for text, future in batch if not future.done()]
            if not active:
                continue
            self.sizes.append(len(active))
            try:
                results = await asyncio.to_thread(self.predict, [text for text, _ in active])
            except Exception as error:
                results = [error] * len(active)
            for (_, future), result in zip(active, results, strict=True):
                if not future.done():
                    (future.set_exception if isinstance(result, Exception) else future.set_result)(result)


class PredictIn(BaseModel):
    text: str = Field(min_length=1, max_length=500, pattern=r"\S")


class PredictOut(BaseModel):
    label: str
    score: float
    model_version: str


def create_app(batcher: Batcher, version: str = "words-1", limit: float = 2) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        worker = asyncio.create_task(batcher.run())
        yield
        worker.cancel()
        with suppress(asyncio.CancelledError):
            await worker

    app = FastAPI(lifespan=lifespan)

    @app.post("/predict")
    async def predict(body: PredictIn) -> PredictOut:
        try:
            async with asyncio.timeout(limit):
                score = await batcher.submit(body.text)
        except asyncio.QueueFull:
            raise HTTPException(503, "service is busy", headers={"Retry-After": "1"}) from None
        except TimeoutError:
            raise HTTPException(504, "prediction timed out") from None
        label = "positive" if score > 0 else "negative" if score < 0 else "neutral"
        return PredictOut(label=label, score=round(score, 2), model_version=version)

    return app


async def main() -> None:
    batcher = Batcher(model, max_batch=4)
    app = create_app(batcher)
    transport = httpx.ASGITransport(app=app)
    async with app.router.lifespan_context(app), httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        texts = ["great class", "so slow", "hello", "love it", "bad", "good good"]
        replies = await asyncio.gather(*(client.post("/predict", json={"text": text}) for text in texts))
        print([reply.json()["label"] for reply in replies])
        print(replies[0].json(), "batches", batcher.sizes)
        print([(await client.post("/predict", json={"text": text})).status_code for text in ["", "   ", "x" * 501]])


if __name__ == "__main__":
    asyncio.run(main())`,
    out: '[\'positive\', \'negative\', \'neutral\', \'positive\', \'negative\', \'positive\']\n{\'label\': \'positive\', \'score\': 0.5, \'model_version\': \'words-1\'} batches [4, 2]\n[422, 422, 422]',
    walk: ['六個同時的請求被合併成 4 與 2 兩批。', '收到第一筆後最多再等 10 毫秒，湊滿就立即執行。', '每個請求各有一個 Future，批次完成後分別得到自己的結果。', '已逾時或中斷的請求在推論前就被移除，不浪費運算。', '回應附上 model_version，出現問題時才能追查。'],
    traps: [['每次請求都重新載入模型', '延遲大增並耗盡記憶體。在啟動時載入一次。'], ['佇列沒有上限', '尖峰時等待時間無限增加，最後全部逾時。設定上限並回傳 503。']],
    task: ['寫 make_batches(items: list[str], max_items: int, max_chars: int) -> list[list[str]]：依序分批，每批不超過筆數與總字元數；單筆過長時獨立成一批。', c`def make_batches(items: list[str], max_items: int, max_chars: int) -> list[list[str]]:
    batches: list[list[str]] = []
    size = 0
    for item in items:
        if not batches or len(batches[-1]) >= max_items or size + len(item) > max_chars:
            batches.append([])
            size = 0
        batches[-1].append(item)
        size += len(item)
    return batches`, ['len(batches[-1]) >= max_items', 'size + len(item) > max_chars', 'batches.append([])', 'batches[-1].append(item)'], '加入前先檢查是否需要開始新的一批。'],
    quiz: ['服務滿載時，為什麼要立即回傳 503？', ['節省紀錄', '讓用戶端快速得知並稍後重試，避免所有請求一起逾時', '避免更新模型', '符合 JSON 格式'], 1, '限制等待數量能保護仍在處理中的請求。'],
    test: { cases: ['同時到達的請求應合併，且各自得到正確結果。', '單一請求不需等到湊滿；數量剛好等於批次上限。', '推論失敗要通知每個請求，之後仍能繼續服務；佇列滿時立即拒絕。'], code: c`import asyncio
from contextlib import suppress

import pytest


class Batcher:
    def __init__(self, predict, max_batch=4, wait=0.01, max_waiting=100):
        self.predict, self.max_batch, self.wait = predict, max_batch, wait
        self.queue, self.sizes = asyncio.Queue(max_waiting), []

    async def submit(self, item):
        future = asyncio.get_running_loop().create_future()
        self.queue.put_nowait((item, future))
        return await future

    async def run(self):
        while True:
            batch = [await self.queue.get()]
            with suppress(TimeoutError):
                async with asyncio.timeout(self.wait):
                    while len(batch) < self.max_batch:
                        batch.append(await self.queue.get())
            self.sizes.append(len(batch))
            try:
                results = await asyncio.to_thread(self.predict, [item for item, _ in batch])
            except Exception as error:
                for _, future in batch:
                    future.set_exception(error)
            else:
                for (_, future), result in zip(batch, results, strict=True):
                    future.set_result(result)


def double(items):
    if "bad" in items:
        raise RuntimeError("model failed")
    return [item * 2 for item in items]


def serve(scenario, **options):
    async def main():
        batcher = Batcher(double, **options)
        worker = asyncio.create_task(batcher.run())
        try:
            async with asyncio.timeout(5):
                return await scenario(batcher)
        finally:
            worker.cancel()

    return asyncio.run(main())


@pytest.mark.parametrize(("count", "sizes"), [(1, [1]), (4, [4]), (6, [4, 2])])
def test_combines_requests(count, sizes):
    async def scenario(batcher):
        return await asyncio.gather(*map(batcher.submit, range(count))), batcher.sizes

    assert serve(scenario) == ([n * 2 for n in range(count)], sizes)


def test_recovers_after_failure():
    async def scenario(batcher):
        failed = await asyncio.gather(batcher.submit("bad"), batcher.submit("x"), return_exceptions=True)
        return failed, await batcher.submit("ok")

    failed, later = serve(scenario)
    assert [type(error) for error in failed] == [RuntimeError, RuntimeError]
    assert later == "okok"


def test_rejects_when_full():
    async def scenario():
        batcher = Batcher(double, max_waiting=1)
        waiting = asyncio.create_task(batcher.submit(1))
        await asyncio.sleep(0)
        with pytest.raises(asyncio.QueueFull):
            await batcher.submit(2)
        waiting.cancel()

    asyncio.run(scenario())`, debug: '分別記錄排隊時間與推論時間：前者高，代表容量不足；後者高，則檢查批次大小與輸入長度。請求全部卡住時，確認 worker 任務是否已因例外結束，並監控每批的實際大小。', quiz: ['為什麼要測試「推論失敗後仍能處理下一個請求」？', ['提高準確率', '避免一次例外就讓背景工作結束，造成服務永久停擺', '減少批次', '縮短等待'], 1, '背景任務若悄悄結束，之後的請求都會等到逾時。'] }
  },
  'python-mojo-capstone': {
    why: '總整專案示範兩種語言的分工：Python 負責 API、驗證與流程，Mojo 只處理經量測確認的熱點。這裡的熱點是向量搜尋：把查詢向量與大量文件向量逐一計算內積，再取出分數最高的幾筆。\n\n設計重點是讓加速成為可替換的零件。Python 端定義固定介面，並保留 NumPy 版本作為對照與備援；即使 Mojo 模組尚未安裝，功能仍然正確。跨界時一次傳入整個陣列，而且在進入 Mojo 前確認型別、形狀與記憶體連續，因為原生程式不會替你檢查。交付前依序完成：兩個版本的一致性測試、效能量測、容器映像、版本標示、監控與回復演練。若量測顯示 NumPy 已足夠快，就不必加入 Mojo，減少一種工具也是好的設計。',
    code: c`from collections.abc import Callable
from dataclasses import dataclass, field

import numpy as np

type Kernel = Callable[[np.ndarray, np.ndarray, np.ndarray], object]


def score_numpy(vectors: np.ndarray, query: np.ndarray, result: np.ndarray) -> None:
    np.dot(vectors, query, out=result)


def load_kernel() -> tuple[str, Kernel]:
    try:
        import fastops  # 先 import mojo.importer，或安裝預先編譯的 wheel
    except ImportError:
        return "numpy", score_numpy
    return "mojo", fastops.score


@dataclass
class VectorIndex:
    size: int
    kernel: Kernel = score_numpy
    ids: list[str] = field(default_factory=list)
    vectors: np.ndarray = field(init=False)

    def __post_init__(self) -> None:
        self.vectors = np.empty((0, self.size), dtype=np.float32)

    def _prepare(self, values: object, dimensions: int) -> np.ndarray:
        array = np.ascontiguousarray(values, dtype=np.float32)
        if array.ndim != dimensions or array.shape[-1] != self.size:
            raise ValueError(f"expected {dimensions}D data with {self.size} columns, got {array.shape}")
        length = np.linalg.norm(array, axis=-1, keepdims=True)
        if not np.isfinite(length).all() or (length == 0).any():
            raise ValueError("vectors must be finite and not zero")
        return np.ascontiguousarray(array / length)

    def add(self, ids: list[str], values: object) -> None:
        prepared = self._prepare(values, 2)
        if len(ids) != len(prepared) or len({*self.ids, *ids}) != len(self.ids) + len(ids):
            raise ValueError("ids must be unique and match the vectors")
        self.vectors = np.vstack([self.vectors, prepared])
        self.ids = [*self.ids, *ids]

    def search(self, query: object, top_k: int = 3) -> list[tuple[str, float]]:
        if top_k < 1:
            raise ValueError("top_k must be positive")
        scores = np.empty(len(self.ids), dtype=np.float32)
        self.kernel(self.vectors, self._prepare(query, 1), scores)
        best = np.argsort(-scores, kind="stable")[:top_k]
        return [(self.ids[i], round(float(scores[i]), 3)) for i in best]


if __name__ == "__main__":
    name, kernel = load_kernel()
    index = VectorIndex(3, kernel)
    index.add(["python", "mojo", "cooking"], [[1, 1, 0], [1, 0.8, 0.1], [0, 0, 1]])
    print(index.search([2, 2, 0], top_k=2))
    print(VectorIndex(3).search([1, 0, 0]))
    for query in ([1, 2], [0, 0, 0]):
        try:
            index.search(query)
        except ValueError as error:
            print(error)

    rng = np.random.default_rng(0)
    vectors, query = rng.normal(size=(500, 37)).astype(np.float32), rng.normal(size=37).astype(np.float32)
    expected, actual = np.empty(500, np.float32), np.empty(500, np.float32)
    score_numpy(vectors, query, expected)
    kernel(vectors, query, actual)
    print("kernel agrees:", np.allclose(expected, actual, atol=1e-4))

# fastops.mojo（放在同一資料夾，程式開頭加上 import mojo.importer 即可自動編譯）
#
#   from std.os import abort
#   from std.python import PythonObject
#   from std.python.bindings import PythonModuleBuilder
#
#   def score(vectors: PythonObject, query: PythonObject, result: PythonObject) raises -> PythonObject:
#       # 三者都必須是連續的 float32 陣列，由 Python 端負責檢查
#       var rows = Int(py=vectors.shape[0])
#       var size = Int(py=vectors.shape[1])
#       var left = Pointer[Float32, ImmUntrackedOrigin](unsafe_from_address=Int(py=vectors.ctypes.data))
#       var right = Pointer[Float32, ImmUntrackedOrigin](unsafe_from_address=Int(py=query.ctypes.data))
#       var output = Pointer[Float32, MutUntrackedOrigin](unsafe_from_address=Int(py=result.ctypes.data))
#       comptime width = 8
#       for row in range(rows):
#           var start = left.unsafe_offset(row * size)
#           var total = SIMD[DType.float32, width](0)
#           var column = 0
#           while column + width <= size:
#               var a = start.unsafe_offset(column).unsafe_load[width=width]()
#               var b = right.unsafe_offset(column).unsafe_load[width=width]()
#               total += a * b
#               column += width
#           var value = total.reduce_add()
#           while column < size:
#               value += start[unsafe_offset=column] * right[unsafe_offset=column]
#               column += 1
#           output[unsafe_offset=row] = value
#       return PythonObject(rows)
#
#   @export
#   def PyInit_fastops() abi("C") -> PythonObject:
#       try:
#           var module = PythonModuleBuilder("fastops")
#           module.def_function[score]("score")
#           return module.finalize()
#       except error:
#           abort(String(error))`,
    out: '[(\'python\', 1.0), (\'mojo\', 0.991)]\n[]\nexpected 1D data with 3 columns, got (2,)\nvectors must be finite and not zero\nkernel agrees: True',
    walk: ['load_kernel 找不到 Mojo 模組時自動使用 NumPy，其餘程式完全不需改變。', '向量先正規化為長度 1，內積就等於餘弦相似度。', '_prepare 是唯一入口，保證傳給 Mojo 的資料型別、形狀與記憶體配置正確。', 'Mojo 每次以 SIMD 處理 8 個數字，剩餘的逐一處理；37 不是 8 的倍數，正好檢查這段。', '小資料時 Python 與 Mojo 的切換成本可能更高，因此要以實際資料量測。'],
    traps: [['把未檢查的陣列位址直接交給 Mojo', 'float64 或不連續的陣列會得到錯誤結果，甚至當機。先經過 _prepare。'], ['只保留加速版本', '無法判斷結果是否正確，環境不支援時也無法使用。保留簡單版本作為對照。']],
    task: ['寫 kernels_agree(first: Kernel, second: Kernel, vectors, query, tolerance: float) -> bool：各自計算到新的 float32 陣列，並以 np.allclose 比較。', c`def kernels_agree(first: Kernel, second: Kernel, vectors, query, tolerance: float) -> bool:
    a = np.empty(len(vectors), dtype=np.float32)
    b = np.empty(len(vectors), dtype=np.float32)
    first(vectors, query, a)
    second(vectors, query, b)
    return np.allclose(a, b, atol=tolerance)`, ['np.empty(len(vectors), dtype=np.float32)', 'first(vectors, query, a)', 'second(vectors, query, b)', 'np.allclose(a, b, atol=tolerance)'], '兩個核心寫入不同的陣列，才能互相比較。'],
    taskPre: 'import numpy as np\n\nKernel = object',
    quiz: ['為什麼要同時保留 NumPy 版本？', ['Mojo 不支援陣列', '作為正確性的對照，也能在沒有 Mojo 時繼續運作', '可以加倍速度', 'FastAPI 要求'], 1, '加速零件可替換，系統才容易部署與回復。'],
    test: { cases: ['搜尋應依相似度排序，與暴力計算一致。', '沒有資料、top_k 大於資料量，以及維度 1、7、8、9 的 SIMD 邊界。', '零向量、NaN、維度錯誤與重複 id 應在進入核心前就被拒絕。'], code: c`import numpy as np
import pytest


def score_numpy(vectors, query, result):
    np.dot(vectors, query, out=result)


def score_simple(vectors, query, result):
    for i, row in enumerate(vectors):
        result[i] = sum(float(a) * float(b) for a, b in zip(row, query, strict=True))


def available_kernels():
    kernels = [score_numpy]
    try:
        import fastops
    except ImportError:
        return kernels
    return [*kernels, fastops.score]


def prepare(values, size):
    array = np.ascontiguousarray(values, dtype=np.float32)
    if array.shape[-1] != size:
        raise ValueError("wrong size")
    length = np.linalg.norm(array, axis=-1, keepdims=True)
    if not np.isfinite(length).all() or (length == 0).any():
        raise ValueError("vectors must be finite and not zero")
    return np.ascontiguousarray(array / length)


def search(kernel, ids, vectors, query, top_k):
    size = np.shape(vectors)[1]
    scores = np.empty(len(ids), np.float32)
    kernel(prepare(vectors, size), prepare(query, size), scores)
    return [ids[i] for i in np.argsort(-scores, kind="stable")[:top_k]]


@pytest.mark.parametrize("kernel", available_kernels())
@pytest.mark.parametrize("size", [1, 7, 8, 9, 64])
@pytest.mark.parametrize("rows", [0, 1, 50])
def test_kernels_agree(kernel, size, rows):
    rng = np.random.default_rng(size)
    vectors, query = rng.normal(size=(rows, size)).astype(np.float32), rng.normal(size=size).astype(np.float32)
    expected, actual = np.empty(rows, np.float32), np.empty(rows, np.float32)
    score_simple(vectors, query, expected)
    kernel(vectors, query, actual)
    np.testing.assert_allclose(actual, expected, atol=1e-4)


@pytest.mark.parametrize("kernel", available_kernels())
def test_search_order(kernel):
    ids, vectors = ["a", "b", "c"], [[0, 1], [1, 1], [1, 0]]
    assert search(kernel, ids, vectors, [5, 0], top_k=2) == ["c", "b"]
    assert search(kernel, ids, vectors, [5, 0], top_k=99) == ["c", "b", "a"]


@pytest.mark.parametrize("query", [[0, 0], [np.nan, 1], [1, 2, 3], [np.inf, 0]])
def test_rejects_bad_query(query):
    with pytest.raises(ValueError):
        search(score_numpy, ["a"], [[1, 0]], query, top_k=1)`, debug: '兩個核心結果不同時，把資料縮小到一列、一至九個數字，找出第一個不一致的長度，通常是 SIMD 剩餘元素的處理有誤。程式直接當掉則先確認 dtype、shape 與 flags["C_CONTIGUOUS"]。', quiz: ['為什麼特別測試長度 7、8、9？', ['數字較小', 'SIMD 每次處理 8 個，剛好前後最容易漏算或越界', 'NumPy 限制', '方便閱讀'], 1, '涵蓋「不足一組、剛好一組、多出一個」三種情況。'] }
  }
};
