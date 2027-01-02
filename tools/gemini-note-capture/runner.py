"""逐題送出提示、等待回答並存成筆記；在背景執行緒執行。"""
import re
import shutil
import threading
import time

from browser import CLOSE_LOGIN, PageClosed
from notes import ACCOUNT_FOLDER, END_MARK, FIELDS, GUIDED, NO_TOOL, THINKING, VERSION, UserError, covered, fill_prompt, lecture_text, panel_answer, panel_question, panel_stem, new_note, parse_quiz, parse_topics, with_end_mark

LIMIT = re.compile(r'(已達|達到|超過).{0,20}(上限|限制)|用量.{0,10}上限|reached.{0,30}limit|limit.{0,20}reset|稍後再試|try again (later|in)|發生錯誤|something went wrong', re.I)

TOOL_NAMES = {GUIDED: [GUIDED, 'Guided Learning']}
# 啟用後，輸入框顯示的標籤與提示文字
TOOL_CHIPS = {GUIDED: ['學習', 'Learn', 'Learning']}
TOOL_HINTS = {GUIDED: ['你想學習什麼', '想學什麼', 'want to learn']}
REFUSAL = re.compile(r'我(只)?是(一個)?(大型)?(語言模型|文字型)|超出我的能力|(無法|沒辦法|不能)(協助|幫|回答|處理|提供)|(language model|can.t help|unable to help)', re.I)
MORE_TOOLS = ['更多工具', 'More tools']
MORE_MODELS = ['更多模型', 'More models']
THINKING_MENU = ['思考程度', '思考等級', 'Thinking level', 'Thinking']

TEXT_ONLY = '請直接以文字回答，不需要產生檔案、圖片或使用其他工具。'
UNANSWERED = 'Gemini 一直無法回答。可能是暫時限制或提示詞不清楚，請稍後再試，或修改提示詞'
YES = ['是', '是的', '好', '好的', 'Yes']


class Stopped(Exception):
    pass


MORE = re.compile(r'完整|詳細|深入|全部|所有|逐一|更多|補充|進一步|其他')
CONTENT = re.compile(r'比較|差異|區別|案例|實例|實務|判決|見解|學說|爭點|要件|效力|表格|整理|解析|說明|講解|介紹|繼續|下一|為什麼|如何')
SHORT = re.compile(r'測驗|出題|選擇題|考題|題目|練習|小考|摘要|簡短|濃縮|精簡|結束|不用|不要|不需要|略過|跳過|先這樣|暫時|換個?(主題|話題)|^[(（]?[A-D][)）.、．]|^(否|不|沒有|quiz|no)\b', re.I)


def choose_option(options, chosen=()):
    """「是」優先；否則選最可能帶出更多講解的選項。測驗、摘要、結束類與已選過的不選。"""
    lowered = {name.lower() for name in YES}
    if yes := next((text for text in options if text.lower() in lowered), None):
        return yes
    candidates = [text for text in options if len(text) >= 4 and text not in chosen and not SHORT.search(text)]

    def score(text):
        return 3 * len(set(MORE.findall(text))) + 2 * len(set(CONTENT.findall(text))) + min(len(text), 60) / 60
    return max(candidates, key=score, default=None)


class NoReaction(Exception):
    """按下建議按鈕後沒有出現新的回答。"""


class Refused(UserError):
    """Gemini 沒有回答內容：只回覆無法處理，或一直思考沒有輸出。"""


def check_blocked(state):
    """需要使用者處理的狀況一律暫停，不嘗試繞過。"""
    if state['verify']:
        raise UserError('Google 要求驗證，請在 Gemini 視窗自行完成')
    if state['signIn']:
        raise UserError('尚未登入，請按「登入 Google」')


def mask(email):
    """只顯示頭尾，足以分辨帳號，分享畫面時不會洩漏完整信箱。"""
    name, _, host = email.partition('@')
    return f'{name[:3]}…{name[-2:]}@{host}' if len(name) > 5 else f'{name[:1]}…@{host}'


def apply(note, field, answer):
    """將回答放入指定欄位；同一欄位有多個步驟時依序接上。"""
    known = {question['question_text'] for question in note['quiz_questions']}
    questions = [question for question in answer.get('questions', []) if question['question_text'] not in known]
    note['quiz_questions'] += questions
    if missing := sum(not question['answer'] for question in questions):
        note['warnings'].append(f'有 {missing} 題測驗無法取得正確答案，請匯入後補上')
    if answer.get('analysis'):
        note['summary'] += f'<h2>測驗重點分析</h2>{answer["analysis"]}'
    if not answer['text'] or (field == 'quiz' and questions and not answer['code']):
        return
    if field in ('summary', 'transcript'):
        note[field] += answer['html']
    elif field == 'personal_notes':
        note[field].append(answer['html'])
    elif field == 'introduction':
        note[field] = ' '.join([*note[field].split(), *answer['text'].split()])
    elif field == 'quiz':
        note['quiz_questions'] += parse_quiz(answer['code'], answer['text'])


class Runner:
    poll = 1.0
    settle = 5.0  # 內容多久沒有變化才視為完成
    unknown_settle = 45.0  # 看不到完成按鈕時，等待更久才視為完成
    no_answer = 60.0  # 提示仍留在輸入框多久視為沒有送出
    max_presses = 5  # 連續按幾次選項後，改送一次接續提示詞
    quiz_wait = 1.0  # 測驗面板每個動作之間的間隔
    quiz_reveal = 8.0  # 作答後等待顯示正確答案的時間
    quiz_load = 30.0  # 等待下一題或結果頁載入的時間
    quiz_result = 90.0  # 等待測驗分析完成的時間
    no_reaction = 20.0  # 按選項後多久沒有新回答視為沒有反應
    retry_wait = 30.0
    new_chats = 2  # 每個步驟最多換幾次新對話
    load_timeout = 45.0
    button_timeout = 20.0  # 等待選單按鈕出現的時間

    def __init__(self, store, browser, log=print):
        self.store, self.browser, self.log = store, browser, log
        self.lock = threading.Lock()
        self.cancel = threading.Event()
        self.page = None
        self.sent = None
        self.done = self.total = 0
        self.current = ''
        self.waiting = None  # 開始等待回答的時間
        self.running = False
        self.selectors, self.strict = {}, True
        self.models = None  # 讀到的模型清單；畫面執行緒取用後會清空，背景執行緒不可再讀取
        self.pressed = ''  # 選單打不開時，按下按鈕後的畫面結構
        self.emails = {}  # 各帳號資料夾實際登入的信箱，只留在記憶體

    def background(self, action, *args):
        """在背景執行一項動作；同時只允許一項。"""
        if not self.lock.acquire(blocking=False):
            raise UserError('目前正在執行其他動作，請稍候或先停止')
        self.cancel.clear()
        self.running = True

        def work():
            try:
                action(*args)
            except Stopped:
                self.log('已停止；已完成的內容都已保存。')
            except UserError as error:
                self.log(f'⚠ 已暫停：{error}')
            except Exception as error:  # 不讓背景錯誤無聲消失
                self.log(f'⚠ 發生未預期的錯誤：{type(error).__name__}: {error}')
            finally:
                self.running, self.current = False, ''
                self.lock.release()

        thread = threading.Thread(target=work, daemon=True)
        thread.start()
        return thread

    def stop(self):
        self.cancel.set()

    def _wait(self, seconds):
        if self.cancel.wait(max(seconds, 0)):
            raise Stopped

    def _use_account(self, settings):
        folder = self.store.folder / settings['account']
        if self.browser.profile != folder:
            self.browser.use(folder)
            self.page = None

    def _report_account(self, page):
        email = page.run('accountEmail')
        folder = self.browser.profile.name
        if not email or self.emails.get(folder) == email:
            return
        self.emails[folder] = email
        self.log(f'目前登入：{mask(email)}')
        if list(self.emails.values()).count(email) > 1:
            self.log('⚠ 這與另一個帳號登入的是同一個 Google 帳號；要使用不同方案，請重新登入。')

    def forget_account(self, folder):
        """刪除帳號的登入資料；筆記與提示詞不受影響。"""
        if not ACCOUNT_FOLDER.fullmatch(folder):
            raise UserError('帳號資料夾名稱不正確')
        path = self.store.folder / folder
        if self.browser.profile == path:
            if self.browser.login_open():
                raise UserError(f'登入視窗還開著，登入資料尚未刪除：{path}')
            self.browser.close()
            self.page = None
        self.emails.pop(folder, None)
        for _ in range(10):  # 瀏覽器剛關閉時，檔案可能仍被占用
            shutil.rmtree(path, ignore_errors=True)
            if not path.exists():
                self.log('已刪除該帳號的登入資料。')
                return
            self._wait(1)
        raise UserError(f'無法完全刪除登入資料，請手動刪除：{path}')

    def _connect(self, settings):
        self._use_account(settings)
        if self.page is None or not self.page.alive():
            self.page = self.browser.open_page(settings['browser'], settings['startUrl'])
        return self.page

    def login(self):
        settings = self.store.checked_settings()
        self._use_account(settings)
        self.page = None
        self.browser.open_login(settings['browser'], settings['startUrl'])
        self.log(f'已開啟登入視窗。請登入 Google、確認能看到 Gemini，再{CLOSE_LOGIN}。')
        while self.browser.login_open():
            self._wait(self.poll)
        self.log('登入視窗已關閉，正在讀取可用的模型…')
        self._wait(1)
        self.read_models()
        self.log('準備完成，可以按「開始」。')

    def check(self):
        settings = self.store.checked_settings()
        page = self._connect(settings)
        self._wait(self.poll * 3)
        state = page.run('inspect', settings['selectors'])
        check_blocked(state)
        models = page.run('modelButtons', settings['selectors'])
        self.log(f'模型選單{"找到（" + models[0]["text"] + "）" if models else "找不到"}，工具選單按鈕{"找到" if page.run("toolButtons", settings["selectors"]) else "找不到"}。')
        self.log(f'檢查畫面：輸入框{"找到" if state["editor"] else "找不到"}，回答 {state["count"]} 則，'
                 f'送出按鈕{"找到" if state["send"] else "目前未顯示（有些版本輸入文字後才出現）"}。')

    def capture_current(self, topic, field, whole=False):
        """擷取目前視窗的最後一則回答或整個對話，並取代該欄位；不送出提示。"""
        settings = self.store.checked_settings()
        topic = topic.strip()
        if not settings['subject'] or not topic:
            raise UserError('請填寫科目與主題')
        page = self._connect(settings)
        if page.run('inspect', settings['selectors'])['generating']:
            raise UserError('Gemini 還在回答，請等待完成後再擷取')
        if whole:
            self.log('正在載入整個對話…')
            count, stable = -1, 0
            while stable < 3:  # 較早的回答會在捲動後陸續載入
                latest = page.run('loadEarlier', settings['selectors'])
                stable = stable + 1 if latest == count else 0
                count = latest
                self._wait(self.poll)
        answer = self._capture(page, settings, whole)
        note = self.store.find(settings['subject'], topic) or new_note(settings['subject'], topic)
        key = 'quiz_questions' if field == 'quiz' else field
        note[key] = [] if key in ('quiz_questions', 'personal_notes') else ''
        apply(note, field, answer)
        note.update(url=answer['url'], partial=False)
        self.store.save_note(note)
        self.log(f'已擷取「{topic}」的{FIELDS[field]}' + (f'（整個對話共 {count} 則回答）' if whole else ''))

    def prepare(self, skip_done):
        """檢查設定並回傳要執行的主題；在畫面執行緒呼叫，錯誤可立即顯示。"""
        settings = self.store.checked_settings()
        topics = parse_topics(settings['topics'])
        steps = [step for step in settings['steps'] if step['enabled']]
        if not settings['subject']:
            raise UserError('請填寫科目')
        if not topics:
            raise UserError('請填寫至少一個主題')
        if not steps:
            raise UserError('請啟用至少一個提示步驟')
        for step in steps:
            if not step['prompt'].strip():
                raise UserError(f'步驟「{step["name"]}」沒有填寫提示詞')
            if step['repeat'] and not step['follow'].strip():
                raise UserError(f'步驟「{step["name"]}」有設定接續次數，但沒有填寫接續提示詞')
        if skip_done:
            topics = [topic for topic in topics if (self.store.find(settings['subject'], topic[0]) or {'partial': True})['partial']]
            if not topics:
                raise UserError('所有主題都已完成；要重新產生，請取消「略過已完成的主題」')
        return settings, topics, steps

    def process(self, settings, topics, steps):
        self.done, self.total = 0, len(topics)
        self._prepare_page()
        page = self.page
        for index, topic in enumerate(topics):
            if index and settings['rest']:
                self.current = f'休息中，接著是「{topic[0]}」'
                self.log(f'休息 {settings["rest"]} 秒後開始「{topic[0]}」。')
                self._wait(settings['rest'])
            note = new_note(settings['subject'], topic[0])
            try:
                self.current = f'{topic[0]}／準備對話'
                self._begin(page, settings)
                for step in steps:
                    self._run_step(page, settings, topic, step, note)
            except PageClosed:
                self.store.save_partial(note)
                raise
            except UserError as error:
                self.store.save_partial(note)
                raise UserError(f'「{self.current}」{error}。處理後按「開始」可接續') from error
            except Stopped:
                self.store.save_partial(note)
                raise
            self.store.save_note(note)
            self.done += 1
            self.log(f'完成「{topic[0]}」（{len(note["quiz_questions"])} 題測驗）')
        self.log(f'全部完成，共 {self.done} 講。請核對內容後匯出。')

    def _run_step(self, page, settings, topic, step, note):
        """送出提示並自動接續。

        Gemini 表示講完後，再送出遺漏檢查；有遺漏就繼續講，直到檢查也回覆結束標記。
        """
        kind, checks, presses, chosen = 'prompt', 0, 0, set()
        for turn in range(step['repeat'] + 1):
            answer = None
            # 上一則回答附有「是」或問題選項時優先按下；連續多次後送一次提示詞，把話題拉回範圍。
            if settings['pressYes'] and kind == 'follow' and presses < self.max_presses:
                self.current = f'{topic[0]}／{step["name"]}（第 {turn + 1} 段，按選項）'
                answer = self._press_option(page, settings, chosen)
            presses = presses + 1 if answer else 0
            if not answer:
                label = {'prompt': '', 'follow': f'（第 {turn + 1} 段）', 'check': '（檢查遺漏）'}[kind]
                self.current = f'{topic[0]}／{step["name"]}{label}'
                prompt = step[kind] if kind == 'prompt' else with_end_mark(step[kind])
                answer = self._ask_again(page, settings, topic, note, step['field'], fill_prompt(prompt, settings['subject'], topic, settings['scope']))
            note['url'] = answer['url']
            finished = turn > 0 and END_MARK in answer['text']
            if finished:
                answer['text'] = answer['text'].replace(END_MARK, '').strip(' 。\n')
                answer['html'] = re.sub(r'<p>\s*。?\s*</p>', '', answer['html'].replace(END_MARK, ''))
            if answer['text'] or answer.get('questions') or answer.get('analysis'):
                self._apply_text(note, topic, step, answer)
            if finished:
                # 檢查時沒有補充內容，或已檢查三次，就視為完整。
                if not step['check'].strip() or checks >= 3 or (kind == 'check' and not answer['text']):
                    return
                kind, checks = 'check', checks + 1
            else:
                kind = 'follow'
        if step['repeat']:
            note['warnings'].append(f'{step["name"]}：已達接續次數 {step["repeat"]}，內容可能還沒講完')
            self.log(f'⚠ 「{topic[0]}」{step["name"]}已達接續次數 {step["repeat"]}，內容可能還沒講完')

    def _apply_text(self, note, topic, step, answer):
        note['url'] = answer['url']
        try:
            apply(note, step['field'], answer)
        except UserError as error:
            # 測驗格式錯誤不影響講義，保留警告讓使用者決定是否重做。
            note['warnings'].append(f'{step["name"]}：{error}')
            self.log(f'⚠ 「{topic[0]}」{step["name"]}：{error}')
        self.store.save_partial(note)

    def _press_option(self, page, settings, chosen):
        """按下回答附帶的選項並取得內容；沒有合適選項、沒有反應或拒答時回傳 None。"""
        option = choose_option(page.run('readOptions', self.selectors), chosen)
        if not option:
            return None
        if self.sent is not None:
            self._wait(self.sent + self.gap(settings) - time.monotonic())
        before = self._inspect(page)['count']
        if not page.run('pressOption', self.selectors, option):
            return None
        chosen.add(option)
        self.sent = time.monotonic()
        self._wait(self.poll)
        state = self._inspect(page)
        if state['draft'] and not state['generating'] and state['count'] <= before:
            page.run('send', self.selectors)  # 有些選項只會填入輸入框
        try:
            answer = self._receive(page, settings, before, optional=True)
        except Refused as error:
            self.log(f'⚠ 按「{option}」後，{error}，改送接續提示詞。')
            return None
        self.log(f'已按「{option}」並取得內容' if answer else f'⚠ 已按「{option}」，但沒有反應，改送接續提示詞。')
        return answer

    def _inspect(self, page):
        state = page.run('inspect', self.selectors)
        check_blocked(state)
        return state

    def _begin(self, page, settings):
        self._new_chat(page, settings)
        self._choose_model(page, settings)
        self._choose_thinking(page, settings)
        self._choose_tool(page, settings)

    def _ask_again(self, page, settings, topic, note, field, prompt):
        """Gemini 拒答時，先稍候重問一次；仍拒答則開新對話，說明進度後接續。"""
        try:
            return self._ask(page, settings, prompt)
        except Refused as error:
            # 引導式學習常拒絕出題或固定格式；改用一般對話並附上講義。
            lecture = lecture_text(note) if field in ('quiz', 'introduction') else ''
            self.log(f'⚠ {error}，' + ('改用一般對話並附上講義。' if lecture else '稍候換個說法重問。'))
        if lecture:
            return self._ask_with_lecture(page, settings, topic, lecture, prompt)
        self._wait(self.retry_wait)
        try:
            return self._ask(page, settings, f'{TEXT_ONLY}\n\n{prompt}')
        except Refused:
            pass
        done = covered(note)
        parts = [f'我正在學習「{settings["subject"]}」科目的「{topic[0]}」，準備考試。', topic[1], settings['scope'].strip(),
                 f'先前的對話已經講解過以下內容，請不要重複：\n{done}' if done else '', prompt]
        # 最後改用最單純的學習請求；要求越多，越容易被誤判為做不到的事。後續仍使用原本的接續提示詞。
        simple = [f'我想學習「{settings["subject"]}」的「{topic[0]}」，請用文字從基本觀念開始，一次講解一個單元。', topic[1], *parts[2:4]]
        for number in range(self.new_chats):
            self.log(f'⚠ 仍然沒有回答，改開新對話接續（{number + 1}／{self.new_chats}）。')
            self._wait(self.retry_wait)
            self._begin(page, settings)
            if number == self.new_chats - 1 and number and field not in ('quiz', 'introduction'):
                self.log('改用簡單的學習請求重新開始。')
                parts = simple
            try:
                return self._ask(page, settings, '\n\n'.join(part for part in parts if part))
            except Refused:
                pass
        raise UserError(UNANSWERED)

    def _ask_with_lecture(self, page, settings, topic, lecture, prompt):
        for _ in range(self.new_chats):
            self._wait(self.retry_wait)
            self._begin(page, {**settings, 'tool': NO_TOOL})
            try:
                return self._ask(page, settings, f'以下是「{settings["subject"]}」科目「{topic[0]}」的講義：\n\n{lecture}\n\n（講義結束）\n\n{prompt}')
            except Refused as error:
                self.log(f'⚠ {error}')
        raise UserError(UNANSWERED)

    # ---- 模型與工具 ----

    def _until(self, action, seconds=4.0):
        """等待選單動畫；取得結果或逾時為止。"""
        deadline = time.monotonic() + seconds
        while not (result := action()) and time.monotonic() < deadline:
            self._wait(0.2)
        return result

    def _steady(self, find):
        """等待項目停止移動（展開動畫結束）後的位置。"""
        last = None
        for _ in range(15):
            item = find()
            if item and last and (item['x'], item['y']) == (last['x'], last['y']):
                return item
            last = item
            self._wait(0.15)
        return last

    def _submenu(self, page, names, ready):
        """展開下一層選單：先移到項目上，沒有展開才按下。"""
        more = self._steady(lambda: page.run('findItem', names))
        if not more:
            return None
        page.move(more)
        if result := self._until(ready, 1.5):
            return result
        page.click(more)
        return self._until(ready)

    def _close_menu(self, page):
        for _ in range(4):
            if not page.run('readItems'):
                return
            page.press_escape()
            self._wait(0.4)

    def _open_menu(self, page, buttons, accept):
        """依序嘗試可能的按鈕；頁面剛載入時按鈕可能還沒有反應，因此重試。"""
        self.pressed = ''
        for attempt in range(3):
            # 輸入框會先出現，上方的按鈕可能晚好幾秒才載入。
            found = self._until(lambda: page.run(buttons, self.selectors), self.button_timeout)
            for button in found or []:
                self._close_menu(page)
                page.click(button)
                if self._until(lambda: accept(page.run('readItems')), 2.5):
                    return True
                if attempt == 2:  # 供診斷：按下後實際出現的內容
                    self.pressed += f'\n===== 按下「{button["text"]}」後 =====\n' + page.run('outline', self.selectors)
            if not found:
                return False
            self._close_menu(page)
            self._wait(1)
        return False

    def _uncertain(self, page, message):
        """設定後無法從畫面確認時暫停，避免以錯誤的模式用掉額度。"""
        if self.strict:
            self._save_outline(page)
            raise UserError(f'{message}。若畫面上其實已經選好，可取消「無法確認時暫停」後再開始')
        self.log(f'⚠ {message}，仍繼續執行。')

    # 模型

    def _open_models(self, page):
        def is_model_menu(items):
            titles = {item['title'] for item in items}
            return titles & {*THINKING_MENU, *MORE_MODELS} or any(item['selected'] and item['note'] for item in items)
        if not self._open_menu(page, 'modelButtons', is_model_menu):
            self._save_outline(page)
            raise UserError('無法開啟模型選單')
        self._wait(0.4)

    @staticmethod
    def _current(page, items):
        """目前使用的模型：打勾的項目，或說明中有按鈕所顯示代號的項目。"""
        titles = [item['title'] for item in items if item['selected']]
        if titles:
            return titles[0]
        words = {word.lower() for word in (page.run('modelLabel') or '').split() if len(word) > 2} - {'gemini', 'low', 'medium', 'high'}
        return next((item['title'] for item in items if words & set(item['note'].lower().split())), '')

    def _model_items(self, page):
        """選單中的模型；「思考程度」以下的項目不是模型。"""
        models = []
        for item in page.run('readItems'):
            if item['title'] in THINKING_MENU:
                break
            if item['title'] not in MORE_MODELS:
                models.append(item)
        return self._mark_locked(page, models)

    def _mark_locked(self, page, models):
        # 圖示沒有名稱時：未使用中卻有圖示的模型，就是有鎖頭的模型。
        current = self._current(page, models)
        for item in models:
            item['selected'] = item['selected'] or item['title'] == current
            item['locked'] = item['locked'] or (bool(current) and item['icon'] == 'unknown' and not item['selected'])
        return models

    def _load_models(self, page):
        """在已開啟的選單中更新模型清單；回傳目前方案可用與不可用的名稱。"""
        models, before = self._model_items(page), len(page.run('readItems'))
        if self._submenu(page, MORE_MODELS, lambda: len(page.run('readItems')) > before):
            known = {item['title'] for item in models} | {*MORE_MODELS, *THINKING_MENU} | {name for names in THINKING.values() for name in names}
            models += self._mark_locked(page, [item for item in page.run('readItems') if item['title'] not in known])

        def label(item):
            return item['title'] + (f'（{item["note"]}）' if item['note'] else '')
        usable = [label(item) for item in models if not item['locked']]
        self.models = usable
        return usable, [label(item) for item in models if item['locked']]

    def read_models(self):
        settings = self._prepare_page()
        self._new_chat(self.page, settings)
        self._open_models(self.page)
        usable, locked = self._load_models(self.page)
        self._close_menu(self.page)
        self.log(f'可選擇的模型：{"、".join(usable)}')
        if locked:
            self.log(f'目前方案無法使用：{"、".join(locked)}')

    def _prepare_page(self):
        settings = self.store.checked_settings()
        self.selectors, self.strict = settings['selectors'], settings['strict']
        self._connect(settings)
        return settings

    def _choose_model(self, page, settings):
        model = settings['model']
        if not model:
            return
        names = [model, re.sub(r'（[^（）]*）$', '', model)]

        def find():
            return next((item for item in self._model_items(page) if item['title'] in names), None)

        def locate():
            self._open_models(page)
            return find() or (self._submenu(page, MORE_MODELS, lambda: page.run('findItem', names)))
        item = locate()
        if not item or item['locked']:
            self._load_models(page)
            self._close_menu(page)
            raise UserError(f'目前方案無法使用模型「{model}」' if item else f'模型選單中沒有「{model}」，請重新選擇模型')
        for press in ('click', 'press'):
            if item and item['selected']:
                break
            self._press(page, names, press)
            item = locate()
        self._close_menu(page)
        if not (item and item['selected']):
            self._uncertain(page, f'無法確認是否已選擇模型「{model}」')

    def _press(self, page, names, how):
        """先以滑鼠點擊，第二次改用網頁的點擊事件。"""
        if how == 'press':
            page.run('pressItem', names)
        elif item := self._steady(lambda: page.run('findItem', names)):
            page.click(item)
        self._wait(0.8)
        self._close_menu(page)

    # 思考程度

    def _find_thinking(self, page, level):
        """開啟模型選單並展開「思考程度」，回傳要選的項目。"""
        def find():
            return page.run('findItem', THINKING[level])
        self._open_models(page)
        if not find():
            header = self._steady(lambda: page.run('findItem', THINKING_MENU))
            if not header:
                self._close_menu(page)
                raise UserError('模型選單中沒有「思考程度」，這個模型可能不支援；請改選其他模型，或將思考程度設為沿用')
            page.click(header)
            if not self._until(find, 2.5):
                page.run('pressItem', THINKING_MENU)
            if not self._until(find):
                self._save_outline(page)
                self._close_menu(page)
                raise UserError(f'「思考程度」中找不到「{level}」')
        return self._steady(find)

    def _choose_thinking(self, page, settings):
        level = settings['thinking']
        if level not in THINKING:
            return

        def done(item):
            words = (page.run('modelLabel') or '').split()
            return item['selected'] or any(name in words for name in THINKING[level])
        item = self._find_thinking(page, level)
        if item['locked']:
            self._close_menu(page)
            raise UserError(f'目前方案無法使用思考程度「{level}」')
        for press in ('click', 'press'):
            if done(item):
                break
            self._press(page, THINKING[level], press)
            item = self._find_thinking(page, level)
        confirmed = done(item)
        self._close_menu(page)
        if not confirmed:
            self._uncertain(page, f'無法確認是否已設定思考程度「{level}」')

    # 工具

    def _choose_tool(self, page, settings):
        names = TOOL_NAMES.get(settings['tool'])
        if not names:
            return

        def find():
            return page.run('findItem', names)

        def locate():
            """開啟工具選單並展開到要選的工具。"""
            known = {name.lower() for name in (*names, *MORE_TOOLS)}
            if not self._open_menu(page, 'toolButtons', lambda items: any(item['title'].lower() in known for item in items)):
                return None
            return find() or self._submenu(page, MORE_TOOLS, find)
        def evidence():
            return page.run('toolEvidence', self.selectors, names, TOOL_CHIPS[settings['tool']], TOOL_HINTS[settings['tool']])
        before = evidence()
        if before['strong']:
            self.log(f'「{names[0]}」已啟用')
            return

        def active():
            now = evidence()
            return now['strong'] or now['count'] > before['count']
        item = locate()
        if not item:
            self._save_outline(page)
            self._close_menu(page)
            raise UserError(f'工具選單中找不到「{names[0]}」')
        for press in ('click', 'press'):
            if item and item['selected']:
                break
            self._press(page, names, press)
            if self._until(active):
                self.log(f'已選擇「{names[0]}」')
                return
            item = locate()  # 輸入區沒有顯示時，改看選單是否打勾
        self._close_menu(page)
        if not (item and item['selected']):
            self._uncertain(page, f'無法確認是否已選擇「{names[0]}」')

    # 診斷

    def _save_outline(self, page):
        """保存畫面結構，供判斷 Gemini 改版；不含對話、側邊欄與帳號。"""
        try:
            path = self.store.export_folder() / f'診斷_{time.strftime("%Y%m%d_%H%M%S")}.txt'
            path.write_text(f'版本 {VERSION}\n' + page.run('outline', self.selectors) + self.pressed, 'utf-8')
            self.pressed = ''
            self.log(f'已保存診斷檔：{path}')
        except (UserError, OSError) as error:
            self.log(f'無法保存診斷檔：{error}')

    def diagnose(self):
        """依序展開模型與工具選單，並保存各階段的畫面結構。"""
        settings = self._prepare_page()
        page = self.page
        self._new_chat(page, settings)
        self._wait(2)
        parts = [f'版本 {VERSION}', '===== 新對話 =====', page.run('outline', self.selectors)]
        for name, buttons, more in (('模型選單', 'modelButtons', THINKING_MENU), ('工具選單', 'toolButtons', MORE_TOOLS)):
            for number, button in enumerate(page.run(buttons, self.selectors), 1):
                page.click(button)
                self._wait(1.5)
                parts += [f'===== {name}：按鈕 {number}「{button["text"]}」 =====', page.run('outline', self.selectors)]
                if item := page.run('findItem', more):
                    page.click(item)
                    self._wait(1.5)
                    parts += [f'===== {name}：展開「{item["title"]}」 =====', page.run('outline', self.selectors)]
                self._close_menu(page)
                page.press_escape()
                self._wait(0.5)
        path = self.store.export_folder() / f'診斷_{time.strftime("%Y%m%d_%H%M%S")}.txt'
        path.write_text('\n'.join(parts), 'utf-8')
        self.log(f'已保存診斷檔：{path}')

    def _new_chat(self, page, settings):
        page.navigate(settings['startUrl'])
        deadline = time.monotonic() + self.load_timeout
        while True:
            self._wait(self.poll)
            count = 0
            try:
                state = page.run('inspect', settings['selectors'])
            except PageClosed:
                raise
            except UserError:  # 換頁途中無法執行，稍後再試
                state = None
            if state and state['ready']:
                check_blocked(state)
                count = state['count']
                if state['editor'] and not count:
                    self._report_account(page)
                    return
            if time.monotonic() > deadline:
                raise UserError('起始網址是既有對話，請改用新對話或 Gem 的網址' if count else '找不到輸入框，請按「檢查畫面」確認 Gemini 是否改版')

    def _ask(self, page, settings, prompt):
        selectors = settings['selectors']
        if self.sent is not None:
            self._wait(self.sent + self.gap(settings) - time.monotonic())
        before = self._inspect(page)['count']
        if not page.run('fill', selectors, prompt):
            if not page.run('focusEditor', selectors):
                raise UserError('找不到輸入框')
            page.insert_text(prompt)
            if not page.run('matches', selectors, prompt):
                raise UserError('提示沒有完整填入輸入框，因此沒有送出')
        for _ in range(10):
            self._wait(self.poll / 2)
            if page.run('send', selectors):
                break
        else:
            page.press_enter()
        self.sent = time.monotonic()
        return self._receive(page, settings, before)

    def _receive(self, page, settings, before, optional=False):
        """等待新的回答完成。optional：一段時間沒有反應時回傳 None，而不是視為錯誤。"""
        self.waiting = self.sent
        try:
            received = self._wait_answer(page, settings, before, optional)
        except NoReaction:
            return None
        finally:
            self.waiting = None
        # 只出現測驗面板、沒有文字回答時，不可重複擷取上一則。
        answer = self._checked_answer(page, settings) if received else {'url': page.run('address'), 'html': '', 'text': '', 'code': []}
        answer['questions'], answer['analysis'] = self._take_quiz(page)
        return answer

    def _take_quiz(self, page):
        """出現測驗面板時逐題作答、保存題目與分析，再關閉面板讓對話繼續。"""
        def read():
            return page.run('quizPanel', self.selectors)
        panel, questions, analysis = read(), [], ''
        if not panel:
            return questions, analysis
        self.log('出現測驗，自動作答並保存題目。')
        while panel and panel['options'] and len(questions) < 50:
            before, stem = panel, panel_stem(panel)
            for mouse in (False, True):
                if panel_answer(panel):
                    break
                # 任選一個答案；作答後才會顯示正解與詳解。
                target = page.run('quizOption', self.selectors, 0, mouse)
                if mouse and target:
                    page.click(target)
                self._until(lambda: panel_answer(read() or before), self.quiz_reveal)
                panel = read() or panel
            self._wait(self.quiz_wait)
            panel = read() or panel
            questions.append(panel_question(before, panel))

            def moved():
                now = read()
                return not now or not now['options'] or panel_stem(now) != stem
            for mouse in (False, True):
                target = page.run('quizNext', self.selectors, mouse)
                if mouse and target:
                    page.click(target)
                if self._until(moved, self.quiz_reveal):
                    break
            else:
                self.log('⚠ 測驗無法前往下一題，改為關閉測驗並繼續。')
                self._save_outline(page)
                break
            self._wait(self.quiz_wait)
            panel = self._until(read, self.quiz_load)  # 換題或產生分析時可能短暫空白
        else:
            analysis = self._quiz_analysis(read)
        self._close_quiz(page, read)
        self.log(f'已保存測驗 {len(questions)} 題' + ('與重點分析。' if analysis else '。'))
        return questions, analysis

    def _quiz_analysis(self, read):
        """等待結果頁的分析寫完；「繼續學習」以下是其他功能，不保存。"""
        started = changed = time.monotonic()
        last = ''
        while time.monotonic() - started < self.quiz_result:
            source = (read() or {'html': ''})['html']
            now = time.monotonic()
            if source != last:
                last, changed = source, now
            if now - changed >= (self.settle if last else self.quiz_load):
                break
            self._wait(self.poll)
        source = re.split(r'(?:<h[1-6]>)?\s*(?:繼續學習|Keep learning)\s*(?:</h[1-6]>)?', last, maxsplit=1)[0]
        # 沒有條列或段落時只有分數，不算分析。
        return re.sub(r'(?:<hr>)+$', '', source) if re.search(r'<(?:li|p)>', source) else ''

    def _close_quiz(self, page, read):
        for _ in range(3):
            if not read():
                return
            if not page.run('closeQuiz', self.selectors):
                page.press_escape()
            self._until(lambda: not read(), 3)
        if read():
            self._save_outline(page)
            raise UserError('測驗已作答，但無法關閉測驗面板，請自行關閉')

    def _wait_answer(self, page, settings, before, optional):
        """回傳是否有新的文字回答；只有測驗面板或空白回答時為 False。"""
        changed, last = self.sent, None
        while True:
            self._wait(self.poll)
            state, now = self._inspect(page), time.monotonic()
            content = (state['count'], state['length'], state['text'])
            if content != last or state['generating']:
                last, changed = content, now
            answered = state['count'] > before and state['length'] > 0
            if not state['generating']:
                if answered and now - changed >= (self.settle if state['finished'] else self.unknown_settle):
                    return True
                if now - changed >= min(self.settle, 2) and page.run('quizPanel', self.selectors):
                    return answered
                if state['count'] > before and not answered and now - changed >= self.unknown_settle:
                    self._save_outline(page)
                    self.log('⚠ Gemini 的回答沒有文字，略過並繼續。')
                    return False
                if not answered and LIMIT.search(state['alerts']):
                    raise UserError(f'Gemini 顯示「{state["alerts"].splitlines()[0]}」')
                if optional and state['count'] <= before and now - self.sent > self.no_reaction:
                    raise NoReaction
                if state['count'] <= before and state['draft'] and now - self.sent > self.no_answer:
                    raise UserError('提示仍留在輸入框，沒有成功送出')
            # 只在完全沒有文字時停止；已開始輸出的長回答不受影響。
            if settings['stall'] and state['generating'] and not answered and now - self.sent > settings['stall']:
                page.run('pressStop', self.selectors)
                self._until(lambda: not self._inspect(page)['generating'], 10)
                raise Refused(f'Gemini 思考超過 {settings["stall"]} 秒仍沒有任何內容，已停止')
            if now - self.sent > settings['timeout'] * 60:
                self._save_outline(page)
                raise UserError(f'等待超過 {settings["timeout"]} 分鐘')

    def _checked_answer(self, page, settings):
        answer = self._capture(page, settings)
        if len(answer['text']) < 150 and not answer['code'] and LIMIT.search(answer['text']):
            raise UserError(f'Gemini 回覆「{answer["text"].splitlines()[0]}」')
        if len(answer['text']) < 120 and not answer['code'] and REFUSAL.search(answer['text']):
            raise Refused(f'Gemini 回覆「{answer["text"].splitlines()[0]}」')
        return answer

    def gap(self, settings):
        return settings['interval']

    @staticmethod
    def _capture(page, settings, whole=False):
        answer = page.run('capture', settings['selectors'], whole)
        if not answer or not answer['html']:
            raise UserError('找不到 Gemini 的回答')
        return answer
