"""逐題送出提示、等待回答並存成筆記；在背景執行緒執行。"""
import re
import threading
import time

from browser import PageClosed
from notes import FIELDS, UserError, fill_prompt, new_note, parse_quiz, parse_topics

LIMIT = re.compile(r'(已達|達到|超過).{0,20}(上限|限制)|用量.{0,10}上限|reached.{0,30}limit|limit.{0,20}reset|稍後再試|try again (later|in)|發生錯誤|something went wrong', re.I)


class Stopped(Exception):
    pass


def check_blocked(state):
    """需要使用者處理的狀況一律暫停，不嘗試繞過。"""
    if state['verify']:
        raise UserError('Google 要求驗證，請在 Gemini 視窗自行完成')
    if state['signIn']:
        raise UserError('尚未登入，請按「登入 Google」')


def apply(note, field, answer):
    """將回答放入指定欄位；同一欄位有多個步驟時依序接上。"""
    if field in ('summary', 'transcript'):
        note[field] += answer['html']
    elif field == 'personal_notes':
        note[field].append(answer['html'])
    elif field == 'introduction':
        note[field] = ' '.join(answer['text'].split())
    elif field == 'quiz':
        note['quiz_questions'] += parse_quiz(answer['code'], answer['text'])


class Runner:
    poll = 1.0
    settle = 5.0  # 內容多久沒有變化才視為完成
    no_answer = 90.0
    load_timeout = 45.0

    def __init__(self, store, browser, log=print):
        self.store, self.browser, self.log = store, browser, log
        self.lock = threading.Lock()
        self.cancel = threading.Event()
        self.page = None
        self.sent = None
        self.done = self.total = 0
        self.current = ''
        self.running = False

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

    def _connect(self, settings):
        if self.page is None or not self.page.alive():
            self.page = self.browser.open_page(settings['browser'], settings['startUrl'])
        return self.page

    def login(self):
        settings = self.store.checked_settings()
        self.page = None
        self.browser.open_login(settings['browser'], settings['startUrl'])
        self.log('已開啟登入視窗。請登入 Google、確認能看到 Gemini，再關閉該視窗。')
        while self.browser.login_open():
            self._wait(self.poll)
        self.log('登入視窗已關閉，可以按「開始」。')

    def check(self):
        settings = self.store.checked_settings()
        page = self._connect(settings)
        self._wait(self.poll * 3)
        state = page.run('inspect', settings['selectors'])
        check_blocked(state)
        self.log(f'檢查畫面：輸入框{"找到" if state["editor"] else "找不到"}，回答 {state["count"]} 則，'
                 f'送出按鈕{"找到" if state["send"] else "目前未顯示（有些版本輸入文字後才出現）"}。')

    def capture_current(self, topic, field):
        """擷取目前視窗的最後一則回答並取代該欄位，不送出提示。"""
        settings = self.store.checked_settings()
        topic = topic.strip()
        if not settings['subject'] or not topic:
            raise UserError('請填寫科目與主題')
        page = self._connect(settings)
        if page.run('inspect', settings['selectors'])['generating']:
            raise UserError('Gemini 還在回答，請等待完成後再擷取')
        answer = self._capture(page, settings)
        note = self.store.find(settings['subject'], topic) or new_note(settings['subject'], topic)
        key = 'quiz_questions' if field == 'quiz' else field
        note[key] = [] if key in ('quiz_questions', 'personal_notes') else ''
        apply(note, field, answer)
        note['url'] = answer['url']
        self.store.save_note(note)
        self.log(f'已擷取「{topic}」的{FIELDS[field]}')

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
        if skip_done:
            topics = [topic for topic in topics if not self.store.find(settings['subject'], topic[0])]
            if not topics:
                raise UserError('所有主題都已完成；要重新產生，請取消「略過已完成的主題」')
        return settings, topics, steps

    def process(self, settings, topics, steps):
        self.done, self.total = 0, len(topics)
        page = self._connect(settings)
        for topic in topics:
            note = new_note(settings['subject'], topic[0])
            self._new_chat(page, settings)
            for step in steps:
                self.current = f'{topic[0]}／{step["name"]}'
                try:
                    answer = self._ask(page, settings, fill_prompt(step['prompt'], settings['subject'], topic))
                except PageClosed:
                    raise
                except UserError as error:
                    raise UserError(f'「{self.current}」{error}。處理後按「開始」可接續') from error
                try:
                    apply(note, step['field'], answer)
                except UserError as error:
                    # 測驗格式錯誤不影響講義，保留警告讓使用者決定是否重做。
                    note['warnings'].append(f'{step["name"]}：{error}')
                    self.log(f'⚠ 「{topic[0]}」{step["name"]}：{error}')
                note['url'] = answer['url']
            self.store.save_note(note)
            self.done += 1
            self.log(f'完成「{topic[0]}」（{len(note["quiz_questions"])} 題測驗）')
        self.log(f'全部完成，共 {self.done} 講。請核對內容後匯出。')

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
                    return
            if time.monotonic() > deadline:
                raise UserError('起始網址是既有對話，請改用新對話或 Gem 的網址' if count else '找不到輸入框，請按「檢查畫面」確認 Gemini 是否改版')

    def _ask(self, page, settings, prompt):
        selectors = settings['selectors']
        if self.sent is not None:
            self._wait(self.sent + self.gap(settings) - time.monotonic())

        def inspect():
            state = page.run('inspect', selectors)
            check_blocked(state)
            return state

        before = inspect()['count']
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
        self.sent = changed = time.monotonic()
        last = None
        while True:
            self._wait(self.poll)
            state, now = inspect(), time.monotonic()
            content = (state['count'], state['length'], state['text'])
            if content != last or state['generating']:
                last, changed = content, now
            answered = state['count'] > before and state['length'] > 0
            if not state['generating']:
                if answered and now - changed >= self.settle:
                    break
                if not answered and LIMIT.search(state['alerts']):
                    raise UserError(f'Gemini 顯示「{state["alerts"].splitlines()[0]}」')
                if state['count'] <= before and now - self.sent > self.no_answer:
                    raise UserError('送出後沒有收到回答')
            if now - self.sent > settings['timeout'] * 60:
                raise UserError(f'等待超過 {settings["timeout"]} 分鐘')
        answer = self._capture(page, settings)
        if len(answer['text']) < 150 and not answer['code'] and LIMIT.search(answer['text']):
            raise UserError(f'Gemini 回覆「{answer["text"].splitlines()[0]}」')
        return answer

    def gap(self, settings):
        return settings['interval']

    @staticmethod
    def _capture(page, settings):
        answer = page.run('capture', settings['selectors'])
        if not answer or not answer['html']:
            raise UserError('找不到 Gemini 的回答')
        return answer
