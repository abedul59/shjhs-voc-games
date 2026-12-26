import { code as c } from '../code.js';

export default {
  'http-api': {
    why: '呼叫外部服務時要假設它會變慢、出錯或回傳意外內容。每個請求都必須設定逾時；httpx 預設 5 秒，requests 則完全沒有預設逾時，可能永遠等待。收到回應後先以 raise_for_status 檢查狀態碼，再解析 JSON，並驗證需要的欄位。\n\n重試只適合暫時性問題（連線失敗、429、502、503、504），等待時間應逐次加倍並加入隨機值，同時遵守伺服器的 Retry-After。GET 可以安全重試；POST 可能造成重複建立，除非帶有 Idempotency-Key。多次呼叫同一服務時共用 Client，可重複使用連線。金鑰由環境變數讀取，不可寫在程式或紀錄中。',
    code: c`import time
from collections.abc import Callable

import httpx

RETRYABLE = {429, 502, 503, 504}


class CourseApi:
    def __init__(self, client: httpx.Client, sleep: Callable[[float], None] = time.sleep) -> None:
        self.client, self.sleep = client, sleep

    def get(self, course_id: int, attempts: int = 3) -> dict:
        for attempt in range(1, attempts + 1):
            try:
                response = self.client.get(f"/courses/{course_id}")
            except httpx.TransportError:
                if attempt == attempts:
                    raise
                delay = 0.5 * 2 ** (attempt - 1)
            else:
                if response.status_code not in RETRYABLE or attempt == attempts:
                    response.raise_for_status()
                    data = response.json()
                    if not isinstance(data.get("title"), str):
                        raise ValueError("unexpected response")
                    return data
                delay = float(response.headers.get("retry-after", 0.5 * 2 ** (attempt - 1)))
            self.sleep(delay)
        raise ValueError("attempts must be positive")


replies = iter([httpx.ConnectError("offline"), httpx.Response(503, headers={"retry-after": "2"}), httpx.Response(200, json={"id": 1, "title": "Python"})])


def fake_server(request: httpx.Request) -> httpx.Response:
    reply = next(replies, httpx.Response(404))
    print(request.method, request.url.path, "->", getattr(reply, "status_code", "no connection"))
    if isinstance(reply, Exception):
        raise reply
    return reply


# 正式使用時移除 transport，並設定真正的網址
with httpx.Client(base_url="https://api.example.com", timeout=5, transport=httpx.MockTransport(fake_server)) as client:
    waits: list[float] = []
    api = CourseApi(client, sleep=waits.append)
    print(api.get(1)["title"], waits)
    try:
        api.get(99)
    except httpx.HTTPStatusError as error:
        print("status", error.response.status_code)`,
    out: 'GET /courses/1 -> no connection\nGET /courses/1 -> 503\nGET /courses/1 -> 200\nPython [0.5, 2.0]\nGET /courses/99 -> 404\nstatus 404',
    walk: ['MockTransport 取代真正的網路，因此範例不需連線也能執行。', '503 附有 Retry-After: 2，所以第二次等待 2 秒。', '404 不在可重試清單，立即回報錯誤。', 'sleep 可替換，測試不必真的等待。', '正式環境的等待時間應再乘上隨機值，避免大量用戶端同時重試。'],
    traps: [['requests.get(url) 沒有 timeout', '對方沒有回應時程式會一直卡住。一定要設定 timeout。'], ['所有錯誤都重試', '400、401 重試也不會成功，只會增加負擔。只重試暫時性錯誤。']],
    task: ['寫 fetch_titles(client: httpx.Client) -> list[str]：GET "/courses"，失敗狀態要拋出，回傳每筆資料的 title。', c`def fetch_titles(client: httpx.Client) -> list[str]:
    response = client.get("/courses")
    response.raise_for_status()
    return [item["title"] for item in response.json()]`, ['client.get("/courses")', '.raise_for_status()', 'response.json()'], '先檢查狀態碼，再解析內容。'],
    taskPre: 'import httpx',
    quiz: ['哪一種回應最適合自動重試？', ['400 Bad Request', '401 Unauthorized', '503 Service Unavailable', '404 Not Found'], 2, '503 表示服務暫時無法處理，稍後可能恢復。'],
    test: { cases: ['成功時應回傳課程名稱並只送出一次請求。', '第三次才成功；等待時間應逐次加倍。', '404 不重試、持續失敗要拋出，格式錯誤也要被發現。'], code: c`import httpx
import pytest


def get_title(client, sleep, attempts=3):
    for attempt in range(1, attempts + 1):
        response = client.get("/course")
        if response.status_code != 503 or attempt == attempts:
            response.raise_for_status()
            title = response.json().get("title")
            if not isinstance(title, str):
                raise ValueError("unexpected response")
            return title
        sleep(2 ** (attempt - 1))


def make_client(*replies):
    calls = []

    def handler(request):
        calls.append(request)
        return replies[len(calls) - 1]

    client = httpx.Client(base_url="https://api.test", transport=httpx.MockTransport(handler))
    return client, calls


def test_success_uses_one_request():
    client, calls = make_client(httpx.Response(200, json={"title": "SQL"}))
    assert get_title(client, sleep=None) == "SQL"
    assert [call.url.path for call in calls] == ["/course"]


def test_backs_off_then_succeeds():
    client, calls = make_client(httpx.Response(503), httpx.Response(503), httpx.Response(200, json={"title": "Go"}))
    waits = []
    assert get_title(client, waits.append) == "Go"
    assert waits == [1, 2]


@pytest.mark.parametrize(("replies", "count"), [([404], 1), ([503, 503, 503], 3)])
def test_reports_failures(replies, count):
    client, calls = make_client(*[httpx.Response(code) for code in replies])
    with pytest.raises(httpx.HTTPStatusError):
        get_title(client, lambda _: None)
    assert len(calls) == count


def test_rejects_unexpected_body():
    client, _ = make_client(httpx.Response(200, json={"name": "x"}))
    with pytest.raises(ValueError, match="unexpected"):
        get_title(client, None)`, debug: '先記錄方法、網址（去除金鑰）、狀態碼與耗時。把 logging 設為 DEBUG 時 httpx 會列出請求。JSONDecodeError 通常是收到 HTML 錯誤頁，印出 response.text[:200] 與 content-type。', quiz: ['為什麼以 MockTransport 測試，而不是連到真正的服務？', ['真正的服務不支援 Python', '結果固定、快速，也能模擬各種失敗', '可以略過驗證', '不需要寫斷言'], 1, '真實服務很難剛好回傳你想測的 503。'] }
  },
  fastapi: {
    why: 'FastAPI 以型別標註定義 API：路徑、查詢參數與 JSON 內容都會自動轉換並驗證，不合格時回傳 422 與詳細原因，同時產生 /docs 互動文件。資料模型使用 Pydantic，輸入與輸出應使用不同模型，才不會把內部欄位意外傳出去。\n\n共用的資源與檢查以 Depends 注入，例如資料庫連線與目前使用者，測試時可用 dependency_overrides 替換。會等待 I/O 且使用非同步套件時寫 async def；使用同步套件則寫一般 def，FastAPI 會自動放到執行緒中執行。狀態碼要正確：建立用 201、找不到用 404、衝突用 409。',
    code: c`from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field


class CourseIn(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    hours: int = Field(ge=1, le=200)


class CourseOut(CourseIn):
    id: int


class Store:
    def __init__(self) -> None:
        self.rows: dict[int, dict] = {}

    def add(self, course: CourseIn) -> dict:
        if any(row["title"] == course.title for row in self.rows.values()):
            raise HTTPException(409, "title already exists")
        row = {"id": len(self.rows) + 1, **course.model_dump(), "internal_cost": 999}
        self.rows[row["id"]] = row
        return row


store = Store()


def get_store() -> Store:
    return store


StoreDep = Annotated[Store, Depends(get_store)]
app = FastAPI()


@app.post("/courses", status_code=201)
def create_course(course: CourseIn, db: StoreDep) -> CourseOut:
    return CourseOut.model_validate(db.add(course))


@app.get("/courses/{course_id}")
def read_course(course_id: int, db: StoreDep) -> CourseOut:
    if course_id not in db.rows:
        raise HTTPException(404, "course not found")
    return CourseOut.model_validate(db.rows[course_id])


@app.get("/courses")
def list_courses(db: StoreDep, limit: Annotated[int, Query(ge=1, le=100)] = 20) -> list[CourseOut]:
    return [CourseOut.model_validate(row) for row in list(db.rows.values())[:limit]]


if __name__ == "__main__":
    client = TestClient(app)
    created = client.post("/courses", json={"title": "Python", "hours": 40})
    print(created.status_code, created.json())
    print(client.post("/courses", json={"title": "Python", "hours": 40}).json())
    invalid = client.post("/courses", json={"title": "", "hours": 0})
    print(invalid.status_code, [error["loc"] for error in invalid.json()["detail"]])
    print(client.get("/courses/9").status_code, client.get("/courses/x").status_code)
    print(len(client.get("/courses?limit=5").json()), client.get("/courses?limit=0").status_code)`,
    out: '201 {\'title\': \'Python\', \'hours\': 40, \'id\': 1}\n{\'detail\': \'title already exists\'}\n422 [[\'body\', \'title\'], [\'body\', \'hours\']]\n404 422\n1 422',
    walk: ['安裝 pip install "fastapi[standard]" httpx2 後，存成 app.py，以 fastapi dev app.py 啟動，可開啟 /docs；TestClient 需要 httpx2。', 'internal_cost 不在 CourseOut 中，因此不會出現在回應。', '422 的 loc 精確指出 body 中哪個欄位不合格。', 'limit 設有上限，避免一次要求過多資料。'],
    traps: [['在 async def 中使用同步的資料庫或 requests', '會阻塞所有請求。改用一般 def，或使用非同步套件。'], ['直接回傳資料庫物件', '可能洩漏密碼雜湊等欄位。明確宣告輸出模型。']],
    task: ['寫 GET /health 端點，函式名稱 health，回傳 {"status": "ok"}（app 已建立）。', c`@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}`, ['@app.get("/health")', 'def health()', '"status": "ok"'], '以 app.get 裝飾一般函式，回傳字典即可。'],
    taskPre: 'from fastapi import FastAPI\n\napp = FastAPI()\n',
    quiz: ['輸入與輸出為什麼要使用不同的模型？', ['Pydantic 限制', '避免用戶端指定不該控制的欄位，也避免洩漏內部資料', '減少程式碼', '提高執行速度'], 1, '例如 id 由伺服器產生，密碼雜湊則絕不可輸出。'],
    test: { cases: ['建立後應能以 id 讀取，且回應只含公開欄位。', '時數 1 與 200 可接受，0 與 201 應拒絕。', '不存在回 404、重複回 409；測試之間資料不可互相影響。'], code: c`from typing import Annotated

import pytest
from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

app = FastAPI()


class CourseIn(BaseModel):
    title: str = Field(min_length=1)
    hours: int = Field(ge=1, le=200)


class CourseOut(CourseIn):
    id: int


def get_rows() -> dict:
    raise RuntimeError("not configured")


Rows = Annotated[dict, Depends(get_rows)]


@app.post("/courses", status_code=201)
def create(course: CourseIn, rows: Rows) -> CourseOut:
    if any(row["title"] == course.title for row in rows.values()):
        raise HTTPException(409, "duplicate")
    rows[len(rows) + 1] = {"id": len(rows) + 1, "secret": "x", **course.model_dump()}
    return CourseOut.model_validate(rows[len(rows)])


@app.get("/courses/{course_id}")
def read(course_id: int, rows: Rows) -> CourseOut:
    if course_id not in rows:
        raise HTTPException(404, "not found")
    return CourseOut.model_validate(rows[course_id])


@pytest.fixture
def client():
    rows = {}
    app.dependency_overrides[get_rows] = lambda: rows
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_create_then_read(client):
    response = client.post("/courses", json={"title": "SQL", "hours": 10})
    assert response.status_code == 201
    assert response.json() == {"id": 1, "title": "SQL", "hours": 10}
    assert client.get("/courses/1").json() == response.json()


@pytest.mark.parametrize(("hours", "status"), [(1, 201), (200, 201), (0, 422), (201, 422), ("abc", 422)])
def test_validates_hours(client, hours, status):
    assert client.post("/courses", json={"title": "SQL", "hours": hours}).status_code == status


def test_errors(client):
    assert client.get("/courses/1").status_code == 404
    client.post("/courses", json={"title": "SQL", "hours": 1})
    assert client.post("/courses", json={"title": "SQL", "hours": 2}).status_code == 409`, debug: '收到 422 時先看回應的 detail：loc 是位置，msg 是原因。500 則看伺服器的 Traceback，TestClient 預設會直接拋出原始例外。路由沒有命中，檢查宣告順序：/courses/latest 要放在 /courses/{id} 之前。', quiz: ['測試為什麼使用 dependency_overrides？', ['縮短網址', '以全新的測試資料取代正式資源，不需修改程式', '略過驗證', '開啟文件'], 1, '每個測試有自己的資料，互不影響。'] }
  },
  'database-sql': {
    why: '與資料庫溝通時，值一律用參數傳入，絕不可用 f-string 組 SQL，否則會產生 SQL injection。會一起成功或一起失敗的操作要放在同一個交易；with engine.begin() 成功時自動提交，例外時自動還原。規則如唯一與非負數，應同時寫成資料庫的限制，因為程式檢查擋不住同時發生的請求。\n\nORM 讓資料列對應到物件，但仍要知道它送出哪些 SQL。最常見的問題是 N+1：先查 N 筆，又為每筆各查一次關聯，使用 selectinload 或 joinedload 一次載入即可。常用於篩選與排序的欄位建立索引，並以 EXPLAIN 確認有被使用。',
    code: c`from sqlalchemy import CheckConstraint, ForeignKey, create_engine, event, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, selectinload


class Base(DeclarativeBase):
    pass


class Author(Base):
    __tablename__ = "authors"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(unique=True)
    credits: Mapped[int] = mapped_column(default=0)
    books: Mapped[list["Book"]] = relationship(back_populates="author")
    __table_args__ = (CheckConstraint("credits >= 0", name="credits_not_negative"),)


class Book(Base):
    __tablename__ = "books"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str]
    author_id: Mapped[int] = mapped_column(ForeignKey("authors.id"), index=True)
    author: Mapped[Author] = relationship(back_populates="books")


def transfer(session: Session, source: str, target: str, amount: int) -> None:
    for name, change in [(target, amount), (source, -amount)]:
        session.execute(update(Author).where(Author.name == name).values(credits=Author.credits + change))


engine = create_engine("sqlite://")
Base.metadata.create_all(engine)
queries: list[str] = []


@event.listens_for(engine, "before_cursor_execute")
def record(connection, cursor, statement, parameters, context, many) -> None:
    queries.append(statement)


with Session(engine) as session, session.begin():
    for name in ["Amy", "Bo", "Cat"]:
        session.add(Author(name=name, credits=10, books=[Book(title=f"{name} 1"), Book(title=f"{name} 2")]))

for options in [(), (selectinload(Author.books),)]:
    with Session(engine) as session:
        queries.clear()
        authors = session.scalars(select(Author).options(*options).order_by(Author.name)).all()
        titles = [book.title for author in authors for book in author.books]
        print(len(titles), "books with", len(queries), "queries")

for amount in [4, 50]:
    try:
        with Session(engine) as session, session.begin():
            transfer(session, "Amy", "Bo", amount)
    except IntegrityError as error:
        print("rolled back:", error.orig)

with Session(engine) as session:
    print(session.execute(select(Author.name, Author.credits).order_by(Author.name)).all())
    hostile = "Amy' OR '1'='1"
    print(session.scalars(select(Author).where(Author.name == hostile)).all())`,
    out: '6 books with 4 queries\n6 books with 2 queries\nrolled back: CHECK constraint failed: credits_not_negative\n[(\'Amy\', 6), (\'Bo\', 14), (\'Cat\', 10)]\n[]',
    walk: ['沒有預先載入時共 1 + 3 次查詢；selectinload 固定為 2 次。', '轉出 50 時，Bo 已先加 50，但 Amy 變成負數違反限制，因此整筆交易還原。', '以 where(...) 傳入的值會變成參數，惡意文字只會被當成普通名稱。', 'credits=Author.credits + change 在資料庫內計算，避免先讀後寫的競爭問題。'],
    traps: [['session.execute(text(f"... name = \'{name}\'"))', '造成 SQL injection。使用 :name 參數或 where 條件。'], ['在交易中呼叫外部 API', '長時間占用連線與鎖。先提交，再處理外部工作。']],
    task: ['寫 find_titles(session: Session, author: str) -> list[str]：查詢指定作者的書名並依書名排序（Author、Book 已定義）。', c`def find_titles(session: Session, author: str) -> list[str]:
    statement = select(Book.title).join(Book.author).where(Author.name == author).order_by(Book.title)
    return list(session.scalars(statement))`, ['select(Book.title)', '.join(Book.author)', '.where(Author.name == author)', '.order_by(Book.title)'], '以 join 連接作者資料表，再加上條件。'],
    taskPre: 'from sqlalchemy import select\nfrom sqlalchemy.orm import Session\n',
    quiz: ['查 100 位作者時，發現送出了 101 次 SQL，這是什麼問題？', ['連線逾時', 'N+1 查詢', '交易未提交', '索引過多'], 1, '第一次查作者，之後每位作者各查一次書籍。'],
    test: { cases: ['轉移成功時兩邊同時更新，總和不變。', '剛好用完餘額可以成功，多 1 就失敗。', '失敗時兩邊都不可改變；重複名稱與注入字串要安全處理。'], code: c`import sqlite3

import pytest


@pytest.fixture
def db():
    connection = sqlite3.connect(":memory:")
    connection.execute("CREATE TABLE accounts (name TEXT PRIMARY KEY, credits INTEGER NOT NULL CHECK (credits >= 0))")
    with connection:
        connection.executemany("INSERT INTO accounts VALUES (?, ?)", [("amy", 10), ("bo", 5)])
    yield connection
    connection.close()


def transfer(db, source, target, amount):
    if amount <= 0:
        raise ValueError("amount must be positive")
    with db:
        for name, change in [(target, amount), (source, -amount)]:
            done = db.execute("UPDATE accounts SET credits = credits + ? WHERE name = ?", (change, name))
            if done.rowcount != 1:
                raise LookupError(name)


def balances(db):
    return dict(db.execute("SELECT name, credits FROM accounts ORDER BY name"))


def test_moves_all_credits(db):
    transfer(db, "amy", "bo", 10)
    assert balances(db) == {"amy": 0, "bo": 15}


@pytest.mark.parametrize(
    ("source", "target", "amount", "error"),
    [("amy", "bo", 11, sqlite3.IntegrityError), ("nobody", "bo", 1, LookupError), ("amy", "bo", 0, ValueError), ("amy' OR '1'='1", "bo", 1, LookupError)],
)
def test_failure_changes_nothing(db, source, target, amount, error):
    with pytest.raises(error):
        transfer(db, source, target, amount)
    assert balances(db) == {"amy": 10, "bo": 5}


def test_database_rejects_duplicates(db):
    with pytest.raises(sqlite3.IntegrityError), db:
        db.execute("INSERT INTO accounts VALUES ('amy', 1)")
    assert len(balances(db)) == 2`, debug: 'create_engine(..., echo=True) 會印出每一句 SQL，可用來找 N+1。資料沒有存入，多半是忘了提交。DetachedInstanceError 表示 Session 已關閉才讀取關聯，應在查詢時就載入。慢查詢以 EXPLAIN 檢查是否全表掃描。', quiz: ['為什麼「餘額不可為負」也要寫成資料庫限制？', ['程式檢查較慢', '多個請求可能同時通過程式檢查，只有資料庫能保證', 'ORM 不能檢查', '方便排序'], 1, '限制由資料庫在寫入當下強制執行。'] }
  },
  'web-security': {
    why: '安全的基本前提是不信任任何輸入。密碼必須用 Argon2 或 bcrypt 這類刻意緩慢的演算法加鹽雜湊，不可使用 SHA-256 或可還原的加密。隨機權杖使用 secrets，不可使用 random。比較機密內容用 hmac.compare_digest，避免由回應時間推測內容。\n\n身分驗證（你是誰）與授權（你能做什麼）是兩件事：每次存取資料都要檢查是否屬於該使用者，只檢查有沒有登入是最常見的漏洞。登入失敗訊息要一致，避免透露帳號是否存在，並限制嘗試次數。伺服器依使用者提供的網址連線時，要防止連到內部網路（SSRF），優先採用允許清單。',
    code: c`import hashlib
import hmac
import secrets
from dataclasses import dataclass
from urllib.parse import urlsplit

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

hasher = PasswordHasher()
DUMMY_HASH = hasher.hash("dummy password")
users = {"amy": hasher.hash("correct horse battery")}


def login(name: str, password: str) -> bool:
    try:
        hasher.verify(users.get(name, DUMMY_HASH), password)
    except VerifyMismatchError:
        return False
    return name in users


def sign(payload: bytes, key: bytes) -> str:
    return hmac.new(key, payload, hashlib.sha256).hexdigest()


def is_signed(payload: bytes, signature: str, key: bytes) -> bool:
    return hmac.compare_digest(sign(payload, key), signature)


@dataclass(frozen=True)
class User:
    id: int
    role: str = "student"


def can_edit(user: User, owner_id: int) -> bool:
    return user.role == "admin" or user.id == owner_id


ALLOWED_HOSTS = {"images.example.com"}


def is_allowed_url(url: str) -> bool:
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.hostname in ALLOWED_HOSTS and parts.port in (None, 443)


print(login("amy", "correct horse battery"), login("amy", "wrong"), login("nobody", "x"))
print(users["amy"].startswith("$argon2id$"), hasher.hash("same") == hasher.hash("same"))
print(len(secrets.token_urlsafe(32)))

key = secrets.token_bytes(32)
signature = sign(b"amount=100", key)
print(is_signed(b"amount=100", signature, key), is_signed(b"amount=900", signature, key))
print(can_edit(User(1), 1), can_edit(User(2), 1), can_edit(User(3, "admin"), 1))
for url in ["https://images.example.com/a.png", "http://169.254.169.254/", "https://images.example.com@evil.test/"]:
    print(is_allowed_url(url), url)`,
    out: 'True False False\nTrue False\n43\nTrue False\nTrue False True\nTrue https://images.example.com/a.png\nFalse http://169.254.169.254/\nFalse https://images.example.com@evil.test/',
    walk: ['帳號不存在時仍以 DUMMY_HASH 計算一次，使耗時相近，避免洩漏帳號是否存在。', '相同密碼每次雜湊結果都不同，因為鹽是隨機的。', '金額被竄改後，簽章就不符。', '第三個網址真正的主機是 evil.test，用字串 startswith 檢查會被騙。'],
    traps: [['查詢 /orders/123 時只檢查有登入', '任何使用者改編號就能看到別人的訂單。必須檢查擁有者。'], ['把錯誤細節或密碼寫入紀錄', '紀錄外洩等同資料外洩。遮蔽機密欄位。']],
    task: ['寫 mask_secret(value: str) -> str：長度 8 以上時只保留最後 4 個字元，其餘以 * 取代；較短者全部以 * 取代。', c`def mask_secret(value: str) -> str:
    visible = 4 if len(value) >= 8 else 0
    hidden = len(value) - visible
    return "*" * hidden + value[hidden:]`, ['len(value) >= 8', '"*" * hidden', 'value[hidden:]'], '先決定保留幾個字元；短的機密若保留 4 個字元，等於洩漏大半。'],
    quiz: ['儲存密碼應使用哪一種方式？', ['SHA-256', 'Argon2 加鹽雜湊', 'Base64', '可還原的加密'], 1, '一般雜湊太快，容易被大量嘗試；Base64 根本不是加密。'],
    test: { cases: ['擁有者與管理員可以編輯。', '允許的網址含預設連接埠；相近的網域不可通過。', '竄改內容、換金鑰、冒用他人資料都必須被拒絕。'], code: c`import hashlib
import hmac
from urllib.parse import urlsplit

import pytest


def sign(payload, key):
    return hmac.new(key, payload, hashlib.sha256).hexdigest()


def is_signed(payload, signature, key):
    return hmac.compare_digest(sign(payload, key), signature)


def can_edit(user, owner_id):
    return user["role"] == "admin" or user["id"] == owner_id


def is_allowed_url(url):
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.hostname == "images.example.com" and parts.port in (None, 443)


@pytest.mark.parametrize(
    ("user", "allowed"),
    [({"id": 1, "role": "student"}, True), ({"id": 2, "role": "student"}, False), ({"id": 2, "role": "admin"}, True)],
)
def test_only_owner_or_admin(user, allowed):
    assert can_edit(user, owner_id=1) is allowed


def test_signature_detects_changes():
    signature = sign(b"amount=100", b"key")
    assert is_signed(b"amount=100", signature, b"key")
    assert not is_signed(b"amount=900", signature, b"key")
    assert not is_signed(b"amount=100", signature, b"other")
    assert not is_signed(b"amount=100", "", b"key")


def test_url_allow_list():
    assert is_allowed_url("https://images.example.com/a.png")
    assert is_allowed_url("https://IMAGES.example.com:443/a.png")


@pytest.mark.parametrize(
    "url",
    ["http://images.example.com", "https://images.example.com.evil.test", "https://images.example.com@evil.test", "https://127.0.0.1", "file:///etc/passwd", ""],
)
def test_url_attacks(url):
    assert not is_allowed_url(url)`, debug: '權限錯誤時，記錄使用者 id、資源 id 與判斷結果，不要記錄密碼或權杖。疑似金鑰外洩時應立即更換，只從程式移除並不夠，因為 Git 歷史仍保留。以 pip-audit 檢查套件的已知漏洞。', quiz: ['為什麼要測試 https://images.example.com@evil.test？', ['測試電子郵件', '@ 前面只是帳號資訊，真正的主機是 evil.test', '測試長網址', '確認支援 HTTPS'], 1, '以字串比對網址開頭，正好會被這種格式欺騙。'] }
  },
  numpy: {
    why: 'NumPy 的 ndarray 將相同型別的資料連續存放，並以編譯過的程式一次處理整個陣列，因此比 Python 迴圈快上許多。做法是描述「整個陣列要做什麼」，而不是逐一處理元素。使用前要清楚三件事：shape（各維度大小）、dtype（資料型別）與 axis（沿哪個方向計算）。\n\nbroadcasting 會自動擴展大小為 1 的維度，例如 (3, 4) 可減去 (4,)。對齊從最後一維開始，不相容就拋出錯誤。切片回傳的是 view，共用同一塊記憶體，修改會影響原陣列；布林與整數陣列索引則回傳複本。整數型別有範圍上限，超過時會溢位。遇到缺值以 np.nan 表示，並用 nanmean 等函式計算。',
    code: c`import numpy as np

scores = np.array([[80, 90, 70], [60, 75, 95]], dtype=np.float64)
print(scores.shape, scores.dtype, scores.mean(axis=0), scores.mean(axis=1))

centered = scores - scores.mean(axis=0)
weights = np.array([0.5, 0.3, 0.2])
print(centered.tolist(), scores @ weights)
print(scores[scores >= 80], np.where(scores >= 75, "pass", "fail")[1])

view = scores[0, :2]
view[0] = 100
chosen = scores[[1]]
chosen[0, 0] = 0
print(scores[:, 0], np.shares_memory(view, scores), np.shares_memory(chosen, scores))

print(np.arange(6).reshape(2, -1).T.shape, np.linspace(0, 1, 5))
small = np.array([200], dtype=np.uint8)
print(small + small, small.astype(np.int64) * 2)

rng = np.random.default_rng(42)
sample = rng.normal(loc=10, scale=2, size=100_000)
print(round(sample.mean(), 1), round(sample.std(), 1))

points = np.array([[0.0, 0.0], [3.0, 4.0], [6.0, 8.0]])
distance = np.linalg.norm(points[:, None, :] - points[None, :, :], axis=-1)
print(distance[0], np.nanmean([1.0, np.nan, 3.0]))
try:
    scores - np.array([1, 2])
except ValueError as error:
    print(error)`,
    out: '(2, 3) float64 [70.  82.5 82.5] [80.         76.66666667]\n[[10.0, 7.5, -12.5], [-10.0, -7.5, 12.5]] [81.  71.5]\n[80. 90. 95.] [\'fail\' \'pass\' \'pass\']\n[100.  60.] True False\n(3, 2) [0.   0.25 0.5  0.75 1.  ]\n[144] [400]\n10.0 2.0\n[ 0.  5. 10.] 2.0\noperands could not be broadcast together with shapes (2,3) (2,)',
    walk: ['axis=0 沿著列的方向壓縮，得到每一欄的平均；axis=1 得到每一列的平均。', 'uint8 最大為 255，200 + 200 溢位成 144。', '[:, None, :] 插入一個維度，讓 broadcasting 算出所有點兩兩之間的差。', '固定種子的 default_rng 讓結果可以重現。'],
    traps: [['以 for 逐一處理陣列元素', '比 Python list 還慢。改用整個陣列的運算。'], ['修改切片後發現原陣列也變了', '切片是 view。需要獨立資料時加上 .copy()。']],
    task: ['寫 standardize(data: np.ndarray) -> np.ndarray：每欄減去平均再除以標準差；標準差為 0 的欄位結果應為 0。', c`def standardize(data: np.ndarray) -> np.ndarray:
    centered = data - data.mean(axis=0)
    std = data.std(axis=0)
    return centered / np.where(std == 0, 1, std)`, ['data.mean(axis=0)', 'data.std(axis=0)', 'np.where(std == 0, 1, std)'], '把為 0 的標準差換成 1，就不會除以零。'],
    taskPre: 'import numpy as np',
    quiz: ['形狀 (5, 3) 的陣列，mean(axis=0) 的結果形狀是？', ['(5,)', '(3,)', '(5, 3)', '()'], 1, 'axis=0 被壓縮掉，剩下 3 欄各自的平均。'],
    test: { cases: ['標準化後每欄平均應為 0、標準差為 1。', '數值全部相同的欄位、只有一列資料。', '輸入陣列不可被修改；含有 NaN 或形狀錯誤應拒絕。'], code: c`import numpy as np
import pytest


def standardize(data):
    data = np.asarray(data, dtype=np.float64)
    if data.ndim != 2 or data.shape[0] == 0:
        raise ValueError("expected a non-empty 2D array")
    if not np.isfinite(data).all():
        raise ValueError("data contains NaN or infinity")
    std = data.std(axis=0)
    return (data - data.mean(axis=0)) / np.where(std == 0, 1, std)


def test_mean_and_std():
    data = np.random.default_rng(0).normal(5, 3, size=(200, 4))
    result = standardize(data)
    np.testing.assert_allclose(result.mean(axis=0), 0, atol=1e-12)
    np.testing.assert_allclose(result.std(axis=0), 1)
    assert result.shape == (200, 4)


def test_constant_column_and_single_row():
    np.testing.assert_allclose(standardize([[1, 5], [3, 5]]), [[-1, 0], [1, 0]])
    np.testing.assert_allclose(standardize([[7, 8]]), [[0, 0]])


def test_does_not_modify_input():
    data = np.array([[1.0, 2.0], [3.0, 4.0]])
    before = data.copy()
    standardize(data)
    np.testing.assert_array_equal(data, before)


@pytest.mark.parametrize("data", [[1, 2, 3], np.empty((0, 3)), [[1, np.nan]], [[np.inf, 1]]])
def test_rejects_bad_input(data):
    with pytest.raises(ValueError):
        standardize(data)`, debug: '出現錯誤先印出每個陣列的 shape 與 dtype，多數問題立刻明朗。結果含 nan 時，用 np.isnan(x).any(axis=0) 找出欄位；以 np.errstate(all="raise") 讓溢位與除以零直接拋出錯誤。', quiz: ['比較浮點陣列為什麼使用 assert_allclose？', ['速度較快', '浮點計算有微小誤差，直接用 == 可能不相等', '只檢查形狀', '會忽略 NaN'], 1, '它允許設定合理的誤差範圍。'] }
  },
  pandas: {
    why: 'pandas 用 DataFrame 處理表格資料，每一欄是一個 Series，並帶有索引。常見流程是讀取、檢查型別與缺值、清理、分組彙總、合併。讀取時就指定型別，例如學號、郵遞區號應為文字，否則開頭的 0 會消失。\n\n選取用 loc（依名稱與條件）與 iloc（依位置），需要修改時在同一個 loc 內完成，不要連續使用兩次中括號。計算以整欄為單位，避免 iterrows。groupby(...).agg(...) 可一次得到多項統計。merge 前先確認鍵是否唯一，並以 validate 檢查，否則資料會意外增加。遇到缺值要先了解原因，再決定刪除、填補或保留。',
    code: c`from io import StringIO

import pandas as pd

RAW = """student_no,class,score,date
007,A,90,2026-09-01
008,A,,2026-09-01
009,B,75,2026-09-02
009,B,75,2026-09-02
010,B,x,2026-09-03
"""

frame = pd.read_csv(StringIO(RAW), dtype={"student_no": "string"}, parse_dates=["date"])
frame = frame.drop_duplicates()
frame["score"] = pd.to_numeric(frame["score"], errors="coerce")
print(frame["student_no"].tolist(), frame["score"].isna().sum(), len(frame))

frame.loc[frame["score"] >= 80, "level"] = "high"
frame["level"] = frame["level"].fillna("other")
print(frame[["student_no", "level"]].to_dict("records")[0])

summary = frame.groupby("class").agg(
    students=("student_no", "nunique"),
    average=("score", "mean"),
    missing=("score", lambda s: int(s.isna().sum())),
)
print(summary.reset_index().to_string(index=False))

teachers = pd.DataFrame({"class": ["A", "C"], "teacher": ["Ms. Lin", "Mr. Wu"]})
joined = frame.merge(teachers, on="class", how="left", validate="many_to_one", indicator=True)
print(joined["_merge"].value_counts().loc[["both", "left_only"]].to_dict())

wide = frame.pivot_table(index="class", columns=frame["date"].dt.day, values="score", aggfunc="count", fill_value=0)
print(wide.to_numpy().tolist())

duplicated = pd.concat([teachers, teachers])
try:
    frame.merge(duplicated, on="class", validate="many_to_one")
except pd.errors.MergeError as error:
    print("MergeError:", str(error).splitlines()[0][:44])`,
    out: '[\'007\', \'008\', \'009\', \'010\'] 2 4\n{\'student_no\': \'007\', \'level\': \'high\'}\nclass  students  average  missing\n    A         2     90.0        1\n    B         2     75.0        1\n{\'both\': 2, \'left_only\': 2}\n[[1, 0, 0], [0, 1, 0]]\nMergeError: Merge keys are not unique in right dataset;',
    walk: ['指定 dtype 後，學號 007 的 0 得以保留。', 'errors="coerce" 將無法轉換的 x 變成缺值，並應統計有多少筆。', 'mean 會略過缺值，因此 A 班平均是 90；報表要同時列出缺值數。', 'indicator=True 顯示哪些列沒有對應資料。', 'validate 在老師資料重複時立即報錯，而不是默默產生重複列。'],
    traps: [['frame[frame.score > 80]["level"] = "high"', '修改的是複本，原資料不變。使用 frame.loc[條件, "level"]。'], ['缺值一律填 0', '平均會被拉低，也掩蓋資料問題。先判斷缺值代表的意義。']],
    task: ['寫 top_by_class(frame: pd.DataFrame, n: int) -> pd.DataFrame：每班取 score 最高的 n 筆，並重設索引。', c`def top_by_class(frame: pd.DataFrame, n: int) -> pd.DataFrame:
    ordered = frame.sort_values(["class", "score"], ascending=[True, False])
    return ordered.groupby("class").head(n).reset_index(drop=True)`, ['sort_values(["class", "score"], ascending=[True, False])', 'groupby("class").head(n)', 'reset_index(drop=True)'], '先排序，再於每組取前 n 筆。'],
    taskPre: 'import pandas as pd',
    quiz: ['merge 後資料列數意外增加，最可能的原因是什麼？', ['記憶體不足', '其中一邊的鍵值重複', '欄位太多', '日期格式錯誤'], 1, '一對多或多對多的配對會產生多列，可用 validate 檢查。'],
    test: { cases: ['清理後應得到正確平均與人數。', '沒有資料或某班全部缺值時，欄位仍須完整。', '學號開頭的 0 要保留，無效分數要計入報告，缺欄位應拒絕。'], code: c`import pandas as pd
import pytest


def summarize(frame):
    missing = {"student_no", "class", "score"} - set(frame.columns)
    if missing:
        raise ValueError(f"missing columns: {sorted(missing)}")
    clean = frame.drop_duplicates("student_no").assign(score=lambda f: pd.to_numeric(f["score"], errors="coerce"))
    return clean.groupby("class").agg(
        students=("student_no", "count"),
        average=("score", "mean"),
        invalid=("score", lambda s: int(s.isna().sum())),
    )


def make(rows):
    return pd.DataFrame(rows, columns=["student_no", "class", "score"])


def test_cleans_and_summarizes():
    result = summarize(make([("007", "A", "90"), ("007", "A", "90"), ("008", "A", "x"), ("009", "B", "70")]))
    expected = pd.DataFrame(
        {"students": [2, 1], "average": [90.0, 70.0], "invalid": [1, 0]},
        index=pd.Index(["A", "B"], name="class"),
    )
    pd.testing.assert_frame_equal(result, expected)


def test_class_without_valid_scores():
    result = summarize(make([("1", "A", None)]))
    assert result.loc["A", "invalid"] == 1
    assert pd.isna(result.loc["A", "average"])


def test_empty_and_missing_columns():
    assert list(summarize(make([])).columns) == ["students", "average", "invalid"]
    with pytest.raises(ValueError, match="score"):
        summarize(pd.DataFrame({"student_no": [], "class": []}))`, debug: '依序查看 frame.shape、frame.dtypes、frame.isna().sum() 與 frame.head()。每個轉換步驟前後比較列數，可快速找出資料在哪一步增加或消失。數字欄變成文字，通常表示其中混有非數字內容。', quiz: ['報表為什麼要同時列出 invalid 數量？', ['讓表格較完整', '平均值會略過缺值，讀者需要知道有多少資料未納入', 'pandas 要求', '方便排序'], 1, '只看平均值，可能誤以為所有人都有成績。'] }
  },
  visualization: {
    why: '圖表的目的是回答問題，因此先寫下想說明什麼再選圖形：比較類別用長條圖，看時間變化用折線圖，看兩個數值的關係用散佈圖，看分布用直方圖或箱形圖。長條圖的數值軸必須從 0 開始，否則會誇大差異。\n\nMatplotlib 建議使用物件介面 fig, ax = plt.subplots()，方便組合多張圖與撰寫函式。每張圖都要有說明重點的標題、軸名稱與單位，並標示樣本數。不要只靠顏色區分，應搭配標籤或形狀，讓色覺差異者也能閱讀。在伺服器產生圖檔時使用 Agg 後端，完成後關閉圖形，避免記憶體持續增加。',
    code: c`from io import BytesIO

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.axes import Axes


def draw_scores(ax: Axes, scores: dict[str, float], passing: float) -> None:
    ordered = sorted(scores.items(), key=lambda item: item[1])
    names, values = zip(*ordered, strict=True)
    colors = ["#2563eb" if value >= passing else "#94a3b8" for value in values]
    bars = ax.barh(names, values, color=colors)
    ax.bar_label(bars, fmt="%.0f", padding=3)
    ax.axvline(passing, color="#b91c1c", linestyle="--", linewidth=1)
    ax.set(xlim=(0, 100), xlabel="Average score (points)", title=f"{sum(v >= passing for v in values)} of {len(values)} classes passed")
    ax.spines[["top", "right"]].set_visible(False)


def draw_trend(ax: Axes, weeks: list[int], minutes: list[int]) -> None:
    ax.plot(weeks, minutes, marker="o", color="#2563eb")
    ax.annotate(f"{minutes[-1]} min", (weeks[-1], minutes[-1]), xytext=(0, 8), textcoords="offset points", ha="center")
    ax.set(xlabel="Week", ylabel="Study time (minutes)", ylim=(0, max(minutes) * 1.2), xticks=weeks, title="Study time is increasing")


fig, (left, right) = plt.subplots(1, 2, figsize=(10, 4), layout="constrained")
draw_scores(left, {"A": 82, "B": 57, "C": 74}, passing=60)
draw_trend(right, [1, 2, 3, 4], [30, 45, 50, 70])

print(left.get_title(), "|", tuple(int(limit) for limit in left.get_xlim()))
print([label.get_text() for label in left.get_yticklabels()], [round(bar.get_width()) for bar in left.patches])
output = BytesIO()
fig.savefig(output, format="png", dpi=150)
plt.close(fig)
print(output.getvalue()[:4], plt.get_fignums())`,
    out: '2 of 3 classes passed | (0, 100)\n[\'B\', \'C\', \'A\'] [57, 74, 82]\nb\'\\x89PNG\' []',
    walk: ['繪圖函式只接收 ax，因此可以放進任何版面，也容易測試。', '標題直接說出結論，而不是只寫「成績圖」。', '顏色之外還有及格線與數字標籤，不必依賴顏色。', '實際使用時寫 fig.savefig("report.png")；要顯示中文，需設定已安裝的中文字型。'],
    traps: [['長條圖從 50 開始', '讓小差異看起來很大。數值軸從 0 開始。'], ['在網站中反覆建立圖形卻沒有關閉', '記憶體持續增加。儲存後呼叫 plt.close(fig)。']],
    task: ['寫 draw_histogram(ax: Axes, values: list[float]) -> None：畫 10 組的直方圖，設定 x 軸 "Score"、y 軸 "Students"，標題為 "n=數量"。', c`def draw_histogram(ax: Axes, values: list[float]) -> None:
    ax.hist(values, bins=10, edgecolor="white")
    ax.set(xlabel="Score", ylabel="Students", title=f"n={len(values)}")`, ['ax.hist(values, bins=10', 'xlabel="Score"', 'ylabel="Students"', 'len(values)'], '使用 ax.set 可一次設定標題與軸名稱。'],
    taskPre: 'from matplotlib.axes import Axes',
    quiz: ['要呈現一年來每月的使用時間變化，最適合哪種圖？', ['圓餅圖', '折線圖', '散佈圖', '直方圖'], 1, '折線圖能清楚表達連續時間的變化趨勢。'],
    test: { cases: ['長條數量、順序與標籤應符合資料。', '只有一筆資料、分數為 0 與 100。', '數值軸必須從 0 開始；空資料應明確提示。'], code: c`import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pytest


def draw_scores(ax, scores, passing):
    if not scores:
        raise ValueError("no data to draw")
    ordered = sorted(scores.items(), key=lambda item: item[1])
    ax.barh([name for name, _ in ordered], [value for _, value in ordered])
    passed = sum(value >= passing for value in scores.values())
    ax.set(xlim=(0, 100), xlabel="Score (points)", title=f"{passed} of {len(scores)} passed")


@pytest.fixture
def ax():
    figure, axes = plt.subplots()
    yield axes
    plt.close(figure)


def test_bars_match_data(ax):
    draw_scores(ax, {"A": 82, "B": 57, "C": 74}, passing=60)
    assert [bar.get_width() for bar in ax.patches] == [57, 74, 82]
    assert ax.get_title() == "2 of 3 passed"
    assert "points" in ax.get_xlabel()


@pytest.mark.parametrize("value", [0, 60, 100])
def test_axis_is_not_misleading(ax, value):
    draw_scores(ax, {"A": value}, passing=60)
    assert ax.get_xlim() == (0, 100)
    assert len(ax.patches) == 1


def test_empty_data(ax):
    with pytest.raises(ValueError, match="no data"):
        draw_scores(ax, {}, passing=60)
    assert len(ax.patches) == 0`, debug: '文字被裁切時使用 layout="constrained"。中文顯示成方框，代表缺少字型：安裝後設定 plt.rcParams["font.family"]。畫面不如預期，先以少量資料畫圖並檢查傳入的數值與排序。', quiz: ['測試圖表時，為什麼檢查長條寬度而不是比對圖片？', ['圖片無法儲存', '圖片會隨字型與版本略有不同，資料內容則是真正的重點', '圖片太小', '長條沒有顏色'], 1, '圖片比對可以作為輔助，但容易因環境差異而失敗。'] }
  },
  etl: {
    why: 'ETL 是擷取（extract）、轉換（transform）、載入（load）。可靠的流程必須能安全重跑：同一批資料執行兩次，結果應與執行一次相同，稱為冪等。常用做法是以唯一鍵 upsert，或在同一交易中先刪除該日期的資料再寫入。\n\n原始資料先原樣保存，方便日後重新處理。每一列都要驗證，不合格的列放入隔離區並記錄原因；但若錯誤比例過高，代表來源格式可能改變，應停止並通知。以游標（例如最後更新時間）做增量處理時，游標必須和資料在同一交易中更新，否則中途失敗會遺漏資料。最後記錄讀取、寫入與拒絕筆數，三者應能對得起來。',
    code: c`import csv
import sqlite3
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from datetime import date
from io import StringIO


@dataclass(frozen=True)
class Sale:
    order_id: str
    day: date
    cents: int


@dataclass
class Report:
    read: int = 0
    loaded: int = 0
    rejected: int = 0


def transform(row: dict[str, str]) -> Sale:
    amount = round(float(row["amount"]) * 100)
    if not row["order_id"].strip() or amount < 0:
        raise ValueError("invalid order")
    return Sale(row["order_id"].strip(), date.fromisoformat(row["day"]), amount)


def validated(rows: Iterable[dict[str, str]], report: Report, rejects: list[tuple[int, str]]) -> Iterator[Sale]:
    for number, row in enumerate(rows, start=2):
        report.read += 1
        try:
            yield transform(row)
        except (KeyError, ValueError) as error:
            report.rejected += 1
            rejects.append((number, str(error)))


def run(db: sqlite3.Connection, source: str, max_reject_rate: float = 0.5) -> Report:
    report, rejects = Report(), []
    with db:
        for sale in validated(csv.DictReader(StringIO(source)), report, rejects):
            db.execute(
                "INSERT INTO sales VALUES (?, ?, ?) ON CONFLICT(order_id) DO UPDATE SET day = excluded.day, cents = excluded.cents",
                (sale.order_id, sale.day.isoformat(), sale.cents),
            )
            report.loaded += 1
        if report.read and report.rejected / report.read > max_reject_rate:
            raise RuntimeError(f"too many rejected rows: {rejects}")
    print(report, rejects)
    return report


db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE sales (order_id TEXT PRIMARY KEY, day TEXT NOT NULL, cents INTEGER NOT NULL)")
batch = "order_id,day,amount\nA1,2026-09-01,19.99\nA2,2026-09-01,5\nA3,2026-13-01,7\n"
run(db, batch)
run(db, batch.replace("19.99", "29.99"))
print(db.execute("SELECT count(*), sum(cents) FROM sales").fetchone())
try:
    run(db, "order_id,day,total\nB1,2026-09-02,5\n")
except RuntimeError as error:
    print("stopped:", error)
print(db.execute("SELECT count(*) FROM sales").fetchone())`,
    out: 'Report(read=3, loaded=2, rejected=1) [(4, \'month must be in 1..12\')]\nReport(read=3, loaded=2, rejected=1) [(4, \'month must be in 1..12\')]\n(2, 3499)\nstopped: too many rejected rows: [(2, "\'amount\'")]\n(2,)',
    walk: ['重跑同一批並更新金額，資料仍為兩筆，總額反映最新內容。', '列號從 2 開始，對應檔案的實際行數，方便找出來源。', '欄位名稱由 amount 變成 total 時，全部被拒絕並停止，不會載入不完整資料。', '拋出例外後 with db 自動還原整批。'],
    traps: [['每次執行都直接 INSERT', '重跑就產生重複資料。使用唯一鍵與 upsert。'], ['遇到錯誤列直接略過，不留紀錄', '資料默默減少。記錄列號與原因，並檢查比例。']],
    task: ['寫 split_valid(rows: list[dict]) -> tuple[list[dict], list[dict]]：score 為 0 到 100 的 int 放第一個清單，其餘放第二個。', c`def split_valid(rows: list[dict]) -> tuple[list[dict], list[dict]]:
    valid, rejected = [], []
    for row in rows:
        score = row.get("score")
        ok = isinstance(score, int) and 0 <= score <= 100
        (valid if ok else rejected).append(row)
    return valid, rejected`, ['row.get("score")', 'isinstance(score, int)', '0 <= score <= 100', '.append(row)'], '用 get 讀取，缺少欄位時才不會中斷。'],
    quiz: ['「冪等」的資料流程是指什麼？', ['執行速度固定', '重複執行多次，結果與執行一次相同', '只能執行一次', '不會發生錯誤'], 1, '失敗後可以安心重跑，不必手動清理。'],
    test: { cases: ['讀取數應等於載入數加上拒絕數。', '空批次、重跑同一批與更新既有資料。', '錯誤比例過高時應停止，而且資料庫完全不變。'], code: c`import sqlite3

import pytest


def run(db, rows, max_reject_rate=0.5):
    loaded, rejected = 0, []
    with db:
        for number, row in enumerate(rows, start=1):
            try:
                key, amount = row["id"], int(row["amount"])
            except (KeyError, ValueError) as error:
                rejected.append((number, repr(error)))
                continue
            db.execute("INSERT INTO sales VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET amount = excluded.amount", (key, amount))
            loaded += 1
        if rows and len(rejected) / len(rows) > max_reject_rate:
            raise RuntimeError("too many rejected rows")
    return loaded, rejected


@pytest.fixture
def db():
    connection = sqlite3.connect(":memory:")
    connection.execute("CREATE TABLE sales (id TEXT PRIMARY KEY, amount INTEGER)")
    yield connection
    connection.close()


def stored(db):
    return dict(db.execute("SELECT id, amount FROM sales ORDER BY id"))


def test_counts_add_up(db):
    rows = [{"id": "a", "amount": "5"}, {"id": "b", "amount": "x"}, {"id": "c", "amount": "7"}]
    loaded, rejected = run(db, rows)
    assert loaded + len(rejected) == len(rows)
    assert rejected[0][0] == 2


def test_running_twice_is_safe(db):
    for amount in ["5", "5", "9"]:
        run(db, [{"id": "a", "amount": amount}])
    assert stored(db) == {"a": 9}
    assert run(db, []) == (0, [])


def test_stops_and_rolls_back(db):
    run(db, [{"id": "a", "amount": "1"}])
    with pytest.raises(RuntimeError):
        run(db, [{"id": "b", "amount": "2"}, {"id": "c"}, {"id": "d", "amount": ""}])
    assert stored(db) == {"a": 1}`, debug: '每次執行都記錄批次編號、來源、開始與結束時間及三個筆數。數字對不上時，先比較讀取數是否等於載入加拒絕，再逐步檢查轉換。從隔離區取出一列，可單獨呼叫 transform 重現。', quiz: ['為什麼錯誤比例過高時要停止，而不是繼續載入？', ['節省時間', '通常代表來源格式改變，繼續會產生嚴重不完整的資料', '資料庫有限制', '避免產生紀錄'], 1, '少量壞資料可隔離，大量則應由人確認。'] }
  },
  'queues-workers': {
    why: '寄信、產生報表等耗時工作不應讓使用者等待。做法是把工作寫入佇列後立即回應，再由獨立的 worker 處理。正式系統常用 Celery、RQ、Dramatiq 或雲端佇列。\n\n大多數佇列保證「至少一次」，worker 在完成後、確認前當機，同一工作就會再次執行。因此處理函式必須冪等：以工作編號記錄是否已完成，或讓重複執行不產生額外影響。失敗時以逐次增加的間隔重試，超過上限則移入死信佇列（dead letter queue）等待人工檢查。工作內容只放編號，不放大型資料；並監控佇列長度與最舊工作的等待時間。',
    code: c`import heapq
import itertools
from collections.abc import Callable
from dataclasses import dataclass, field


@dataclass(order=True)
class Job:
    run_at: float
    sequence: int
    id: str = field(compare=False)
    payload: dict = field(compare=False)
    attempts: int = field(default=0, compare=False)


class JobQueue:
    """教學用佇列；正式環境改用具備持久化的服務。"""

    def __init__(self, max_attempts: int = 3) -> None:
        self.max_attempts = max_attempts
        self.now = 0.0
        self.waiting: list[Job] = []
        self.dead: list[tuple[str, str]] = []
        self._sequence = itertools.count()

    def put(self, job_id: str, payload: dict) -> None:
        heapq.heappush(self.waiting, Job(self.now, next(self._sequence), job_id, payload))

    def run(self, handler: Callable[[Job], None]) -> None:
        while self.waiting:
            job = heapq.heappop(self.waiting)
            self.now = max(self.now, job.run_at)
            job.attempts += 1
            try:
                handler(job)
            except Exception as error:
                if job.attempts >= self.max_attempts:
                    self.dead.append((job.id, str(error)))
                else:
                    job.run_at = self.now + 2**job.attempts
                    heapq.heappush(self.waiting, job)
                    print(f"t={self.now:g} {job.id} failed, retry at {job.run_at:g}")


sent: dict[str, str] = {}


def send_email(job: Job) -> None:
    if job.id in sent:
        print("skip duplicate", job.id)
        return
    if job.payload["to"] == "broken" or (job.payload["to"] == "slow" and job.attempts == 1):
        raise ConnectionError(f"cannot reach {job.payload['to']}")
    sent[job.id] = job.payload["to"]


queue = JobQueue()
for job_id, to in [("mail-1", "amy"), ("mail-2", "slow"), ("mail-3", "broken"), ("mail-1", "amy")]:
    queue.put(job_id, {"to": to})
queue.run(send_email)
print(sent)
print(queue.dead, "finished at", queue.now)`,
    out: 't=0 mail-2 failed, retry at 2\nt=0 mail-3 failed, retry at 2\nskip duplicate mail-1\nt=2 mail-3 failed, retry at 6\n{\'mail-1\': \'amy\', \'mail-2\': \'slow\'}\n[(\'mail-3\', \'cannot reach broken\')] finished at 6.0',
    walk: ['mail-1 被投遞兩次，但只寄出一次。', 'mail-2 第一次失敗，2 秒後重試成功；等待期間其他工作不受影響。', 'mail-3 共嘗試 3 次後移入 dead，保留錯誤原因。', '時間以數字模擬，因此範例可立即完成；sent 在正式系統中應存在資料庫。'],
    traps: [['假設每個工作只會執行一次', '重試時會重複扣款或寄信。以工作編號做冪等檢查。'], ['無限次重試', '壞資料會一直占用 worker。設定上限並移入死信佇列。']],
    task: ['寫 retry_delay(attempt: int, limit: float = 60) -> float：第 1 次為 1 秒，之後每次加倍，最多為 limit。', c`def retry_delay(attempt: int, limit: float = 60) -> float:
    return min(limit, 2 ** (attempt - 1))`, ['min(limit,', '2 ** (attempt - 1)'], '第 n 次等待為 2 的 n-1 次方，再以 min 限制上限。'],
    quiz: ['「至少一次」的佇列要求處理函式具備什麼特性？', ['執行很快', '重複執行也不會產生額外影響', '不可拋出例外', '只能處理文字'], 1, '同一工作可能被投遞多次，因此必須冪等。'],
    test: { cases: ['一般工作應依放入順序完成。', '第一次失敗後重試成功；剛好達到上限時移入死信。', '重複投遞只能產生一次效果；壞工作不可阻擋其他工作。'], code: c`from collections import deque

import pytest


class Worker:
    def __init__(self, handler, max_attempts=3):
        self.handler, self.max_attempts = handler, max_attempts
        self.queue, self.done, self.dead = deque(), [], []

    def put(self, job_id):
        self.queue.append((job_id, 1))

    def run(self):
        while self.queue:
            job_id, attempt = self.queue.popleft()
            if job_id in self.done:
                continue
            try:
                self.handler(job_id, attempt)
            except Exception as error:
                if attempt >= self.max_attempts:
                    self.dead.append((job_id, str(error)))
                else:
                    self.queue.append((job_id, attempt + 1))
            else:
                self.done.append(job_id)


def fail_until(successful_attempt):
    def handler(job_id, attempt):
        if job_id == "bad" and attempt < successful_attempt:
            raise ConnectionError("offline")

    return handler


def test_processes_in_order_once():
    calls = []
    worker = Worker(lambda job_id, attempt: calls.append(job_id))
    for job_id in ["a", "b", "a"]:
        worker.put(job_id)
    worker.run()
    assert calls == ["a", "b"]


@pytest.mark.parametrize(("successful_attempt", "done"), [(1, True), (3, True), (4, False)])
def test_retry_limit(successful_attempt, done):
    worker = Worker(fail_until(successful_attempt))
    worker.put("bad")
    worker.put("good")
    worker.run()
    assert "good" in worker.done
    assert ("bad" in worker.done) is done
    assert worker.dead == ([] if done else [("bad", "offline")])`, debug: '每筆紀錄都附上工作編號與第幾次嘗試，才能追蹤單一工作的完整過程。佇列越來越長，比較每秒放入與完成的數量，並檢查是否有工作卡住。從死信佇列取出內容，可在本機重現錯誤後再重新投遞。', quiz: ['為什麼要監控「最舊工作的等待時間」？', ['計算薪資', '能看出處理速度是否趕不上，使用者正在等待多久', '決定排序', '減少紀錄'], 1, '佇列長度相同時，等待時間更能反映實際影響。'] }
  }
};
