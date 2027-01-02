"""設定、筆記保存、測驗解析與匯出；不涉及畫面與瀏覽器。"""
import copy
import html
import json
import os
import re
import threading
import uuid
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit

VERSION = '2.2'
ACCOUNT_FOLDER = re.compile(r'browser(-[0-9a-f]+)?')  # 第一個帳號沿用舊版的資料夾
GEMINI_URL = 'https://gemini.google.com/app'
FIELDS = {'summary': '摘要（講義）', 'introduction': '簡介', 'transcript': '逐字稿／補充', 'personal_notes': '個人筆記', 'quiz': '隨堂測驗'}

DEFAULT_SELECTORS = {
    'editor': ['rich-textarea .ql-editor[contenteditable="true"]', '[data-test-id="prompt-input"][contenteditable="true"]',
               '.ql-editor[contenteditable="true"]', 'div[role="textbox"][contenteditable="true"]'],
    'send': ['button.send-button:not(.stop)', '[data-test-id="send-button-container"] button', 'button[aria-label="傳送訊息"]',
             'button[aria-label="提交"]', 'button[aria-label="Send message"]', 'button[aria-label="Submit"]'],
    'stop': ['button.send-button.stop', 'button[aria-label*="停止回覆"]', 'button[aria-label*="停止生成"]',
             'button[aria-label*="停止產生"]', 'button[aria-label*="Stop response"]', 'button[aria-label*="Stop generating"]'],
    'response': ['model-response', '[data-test-id="model-response"]', '.model-response-text'],
    'content': ['message-content .markdown', 'message-content', '.model-response-text .markdown', '.markdown'],
    'tools': ['button.toolbox-drawer-button', '[data-test-id="toolbox-drawer-button"]'],
    'model': ['[data-test-id="bard-mode-menu-button"]', 'button.bard-mode-menu-button', 'bard-mode-switcher button', 'button.input-area-switch'],
}

GUIDED, NO_TOOL = '引導式學習', '不使用工具'
THINKING = {'低': ['低', 'Low'], '中等': ['中等', '中', 'Medium'], '高': ['高', 'High']}
END_MARK = '【完】'
MAX_REPEAT = 100
DEFAULT_FOLLOW = f'請繼續下一個單元。若所有單元都已講完，請只回覆{END_MARK}。'
DEFAULT_CHECK = ('請對照「{{主題}}」的範圍與你已經講解的內容，逐項檢查是否遺漏條文、要件、爭點、學說或實務見解。\n\n{{補充}}\n\n{{範圍}}\n\n'
                 f'若有遺漏，請直接完整講解其中一個遺漏的單元；若全部都已講解，請只回覆{END_MARK}。')

EXAMPLE_STEPS = [
    {'name': '講義', 'field': 'summary', 'enabled': True, 'prompt': (
        '你是臺灣司法官與律師考試的教學老師。請以繁體中文，分單元帶我學完「{{科目}}」科目中的「{{主題}}」，範圍內的內容都要講到，不可省略。\n\n{{補充}}\n\n{{範圍}}\n\n'
        '請依序包含：\n1. 核心概念與體系位置\n2. 相關條文（寫出法規名稱與條號，說明要件與效果）\n3. 學說與實務見解的爭點，以表格比較\n'
        '4. 重要實務見解\n5. 考試答題架構與常見錯誤\n6. 一個案例與解析\n\n'
        '條號、判決字號或年度不確定時，請標示「待查證」，不要自行編造。\n\n'
        '每次回覆只完整講解一個單元，直接給出內容，不要等我回答問題。我說「繼續」時再講下一個單元。現在請從第一個單元開始。'),
     'repeat': 40, 'follow': DEFAULT_FOLLOW, 'check': DEFAULT_CHECK},
    {'name': '簡介', 'field': 'introduction', 'enabled': True, 'prompt':
        '請以 80 字以內的一段純文字，寫出上述「{{主題}}」內容的簡介。只輸出簡介本身，不要標題、格式或提問。', 'repeat': 0, 'follow': '', 'check': ''},
    {'name': '隨堂測驗', 'field': 'quiz', 'enabled': True, 'prompt': (
        '請依上述「{{主題}}」的內容設計 5 題單選題，每題四個選項、只有一個正確答案，並說明每個選項正確或錯誤的理由。\n\n'
        '只輸出一個 JSON 程式碼區塊，內容為陣列，每一題使用以下欄位：\n'
        '[{"question_text":"題目","opt_a":"選項A","opt_b":"選項B","opt_c":"選項C","opt_d":"選項D","answer":"A",'
        '"exp_a_text":"A 的理由","exp_b_text":"B 的理由","exp_c_text":"C 的理由","exp_d_text":"D 的理由"}]\n\n'
        '文字內請使用「」，不要使用英文雙引號。'), 'repeat': 0, 'follow': '', 'check': ''},
]


class UserError(Exception):
    """可以直接顯示給使用者的錯誤。"""


def default_settings():
    return copy.deepcopy({
        'subject': '', 'topics': '', 'scope': '', 'startUrl': GEMINI_URL, 'browser': '', 'interval': 20, 'rest': 120, 'timeout': 8, 'stall': 180, 'saveLink': True, 'exportFolder': '',
        'tool': GUIDED, 'model': '', 'thinking': '', 'modelList': [], 'strict': True, 'pressYes': True, 'steps': EXAMPLE_STEPS, 'library': {}, 'selectors': DEFAULT_SELECTORS,
        'account': 'browser', 'accounts': [new_account('帳號 1', 'browser')],
    })


def is_gemini(address):
    try:
        parts = urlsplit(address)
        return parts.scheme == 'https' and parts.netloc == 'gemini.google.com'
    except ValueError:
        return False


def parse_topics(text):
    """每行一個主題，可用「｜」加入補充；空行與 # 開頭略過。"""
    topics, seen = [], set()
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        title, _, extra = line.replace('|', '｜', 1).partition('｜')
        title = title.strip()
        if not title:
            raise UserError(f'「{line}」沒有主題名稱')
        if title in seen:
            raise UserError(f'主題「{title}」重複')
        seen.add(title)
        topics.append((title, extra.strip()))
    return topics


def with_end_mark(prompt):
    """接續與檢查的提示詞沒有說明如何結束時，自動補上。"""
    return prompt if END_MARK in prompt or not prompt.strip() else f'{prompt.rstrip()}\n\n（若已全部講完、沒有其他內容，請只回覆{END_MARK}。）'


def lecture_text(note, limit=20000):
    """已擷取講義的純文字；在新對話中出題或寫簡介時附上。"""
    source = note['summary'] or note['transcript'] or ''.join(note['personal_notes'])
    return ''.join(text for text, _ in preview_parts(source)).strip()[:limit]


def covered(note):
    """已取得內容的標題；換新對話時用來說明進度。"""
    source = note['summary'] + note['transcript'] + ''.join(note['personal_notes'])
    titles = [html.unescape(re.sub(r'<[^>]+>', '', text)).strip() for text in re.findall(r'<h[1-6]>(.*?)</h[1-6]>', source)]
    titles = list(dict.fromkeys(title for title in titles if title))
    if titles:
        return '\n'.join(f'- {title}' for title in titles)[-3000:]
    return html.unescape(re.sub(r'<[^>]+>', ' ', source)).strip()[-800:]


def fill_prompt(prompt, subject, topic, scope=''):
    values = {'科目': subject, '主題': topic[0], '補充': topic[1], '範圍': scope.strip()}
    text = re.sub(r'\{\{(科目|主題|補充|範圍)\}\}', lambda match: values[match[1]], prompt)
    return re.sub(r'\n{3,}', '\n\n', text).strip()


# ---- 測驗題 ----

QUESTION_KEYS = {
    'exam_year': '年份', 'question_text': '題目', 'opt_a': '選項A', 'opt_b': '選項B', 'opt_c': '選項C', 'opt_d': '選項D', 'answer': '正確答案',
    'exp_a_text': '詳解A文字', 'exp_b_text': '詳解B文字', 'exp_c_text': '詳解C文字', 'exp_d_text': '詳解D文字',
}


def parse_quiz(code, text):
    """從回答中找出題目的 JSON 陣列；優先使用程式碼區塊。"""
    broken = False
    for source in [*code, text]:
        start, end = source.find('['), source.rfind(']')
        if start < 0 or end < start:
            continue
        raw = source[start:end + 1]
        for candidate in (raw, re.sub(r',(\s*[}\]])', r'\1', raw)):
            try:
                rows = json.loads(candidate, strict=False)
            except ValueError:
                continue
            if isinstance(rows, list) and all(isinstance(row, dict) for row in rows):
                return read_questions(rows)
        broken = True
    raise UserError('測驗題的 JSON 格式不正確' if broken else '回答中找不到測驗題的 JSON')


def read_questions(rows):
    if not rows:
        raise UserError('回答中沒有測驗題')
    questions = []
    for number, row in enumerate(rows, 1):
        question = {}
        for key, name in QUESTION_KEYS.items():
            value = row.get(key, row.get(name))
            question[key] = '' if value is None else str(value).strip()
        question['answer'] = question['answer'].strip('()（）.． ').upper()
        if not (question['question_text'] and question['opt_a'] and question['opt_b']):
            raise UserError(f'第 {number} 題缺少題目或選項')
        answer = question['answer']
        if answer not in ('A', 'B', 'C', 'D') or not question[f'opt_{answer.lower()}']:
            raise UserError(f'第 {number} 題的答案「{answer}」不是有效選項')
        questions.append(question)
    return questions


BADGE = re.compile(r'[\s(（]*(正確答案|正確解答|答對(了|題數)?|答錯(了|題數)?|錯誤答案|正確|不正確|錯誤|你的答案|correct( answer)?|incorrect|right answer|your answer|that.s right|not quite)[\s)）!！。]*', re.I)
CORRECT = re.compile(r'\s*(正確答案|正確解答|答對(了|題數)?|正確|correct( answer)?|right answer|that.s right)[\s!！。]*', re.I)


def _option_text(option, badges=False):
    texts = [text for text in option['texts'] if badges or not BADGE.fullmatch(text)]
    return re.sub(r'^\s*[A-F]\s*[.．、)）]\s*', '', ''.join(texts)).strip()


def panel_answer(panel):
    """作答後標示的正確選項；尚未作答時為空字串。"""
    return next((option['letter'] for option in panel['options'] if any(CORRECT.fullmatch(text) for text in option['texts'])), '')


def panel_stem(panel):
    parts = re.split(r'第\s*\d+\s*題|question\s*\d+[:.]?', panel['heading'], maxsplit=1, flags=re.I)
    return (parts[1] if len(parts) > 1 else re.sub(r'^.*?\d+\s*/\s*\d+[\s\d]*', '', panel['heading'])).strip()


def panel_question(before, after):
    """比對作答前後的測驗面板，取得題目、選項、正解與詳解。"""
    question = {**dict.fromkeys(QUESTION_KEYS, ''), 'question_text': panel_stem(before), 'answer': panel_answer(after)}
    for old, new in zip(before['options'], after['options']):
        letter = old['letter'].lower()
        if f'opt_{letter}' not in question:
            continue
        question[f'opt_{letter}'] = option = _option_text(old)
        # 作答後，選項文字後面會接上詳解。
        question[f'exp_{letter}_text'] = _option_text(new).removeprefix(option).strip()
    return question


# ---- 保存 ----

def new_note(subject, topic):
    return {'id': uuid.uuid4().hex, 'subject': subject, 'topic': topic, 'introduction': '', 'summary': '', 'transcript': '',
            'personal_notes': [], 'quiz_questions': [], 'url': '', 'warnings': [], 'partial': False}


def new_account(name, folder=''):
    """每個 Google 帳號有自己的瀏覽器資料夾；方案不同，因此模型設定也分開保存。"""
    return {'name': name, 'folder': folder or f'browser-{uuid.uuid4().hex[:8]}', 'model': '', 'modelList': [], 'thinking': ''}


class Store:
    """設定與結果保存在本機；每次變更立即寫入，關閉程式也不會遺失。"""

    def __init__(self, folder, allowed=is_gemini):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.allowed = allowed
        self.lock = threading.RLock()
        self._settings = default_settings()
        saved = self._read('settings.json', {})
        self._settings.update({key: saved[key] for key in self._settings if saved.get(key) is not None})
        if self._settings['account'] not in [account['folder'] for account in self._settings['accounts']]:
            self._settings['account'] = self._settings['accounts'][0]['folder']
        for steps in (self._settings['steps'], *self._settings['library'].values()):
            for step in steps:  # 舊版沒有自動接續
                step.setdefault('repeat', 0)
                step.setdefault('follow', '')
                step.setdefault('check', '')
        self._notes = [{**new_note('', ''), **{key: value for key, value in note.items() if value is not None}} for note in self._read('notes.json', [])]

    def _read(self, name, fallback):
        path = self.folder / name
        try:
            data = json.loads(path.read_text('utf-8'))
        except FileNotFoundError:
            return fallback
        except ValueError as error:
            raise UserError(f'無法讀取 {path}：檔案內容不正確') from error
        return fallback if data is None else data

    def _write(self, name, value):
        path = self.folder / name
        temporary = path.with_suffix('.tmp')
        temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2), 'utf-8')
        os.replace(temporary, path)

    @property
    def settings(self):
        with self.lock:
            return copy.deepcopy(self._settings)

    def export_folder(self):
        """上次匯出的資料夾；尚未匯出過或已不存在時，使用「下載」。"""
        for folder in (self.settings['exportFolder'], Path.home() / 'Downloads'):
            if folder and Path(folder).is_dir():
                return Path(folder)
        return self.folder

    def save_draft(self, settings):
        """自動暫存：內容尚未填完也照樣保存。"""
        with self.lock:
            if settings != self._settings:
                self._write('settings.json', settings)
                self._settings = copy.deepcopy(settings)

    def checked_settings(self):
        """執行前檢查；回傳可直接使用的設定。"""
        settings = self.settings
        settings['subject'] = settings['subject'].strip()
        settings['startUrl'] = settings['startUrl'].strip() or GEMINI_URL
        if not self.allowed(settings['startUrl']):
            raise UserError('Gemini 網址必須以 https://gemini.google.com/ 開頭')
        for key, low, high, name in (('interval', 10, 600, '送出間隔'), ('rest', 0, 3600, '主題之間的休息時間'), ('timeout', 1, 30, '等待上限'), ('stall', 0, 1800, '沒有內容時重問')):
            try:
                settings[key] = min(max(int(settings[key]), low), high)
            except (TypeError, ValueError):
                raise UserError(f'「{name}」必須是整數') from None
        settings['model'] = settings['model'].strip()
        for key, default in DEFAULT_SELECTORS.items():
            settings['selectors'][key] = settings['selectors'].get(key) or list(default)
        return settings

    @property
    def notes(self):
        with self.lock:
            return copy.deepcopy(self._notes)

    def save_note(self, note):
        """以科目與主題辨識；重新產生時取代舊的結果。"""
        with self.lock:
            notes, note = list(self._notes), copy.deepcopy(note)
            for index, old in enumerate(notes):
                if (old['subject'], old['topic']) == (note['subject'], note['topic']):
                    note['id'] = old['id']
                    notes[index] = note
                    break
            else:
                notes.append(note)
            self._write('notes.json', notes)
            self._notes = notes

    def save_partial(self, note):
        """中斷時保留已取得的內容，但不取代先前已完成的筆記。"""
        old = self.find(note['subject'], note['topic'])
        if (note['summary'] or note['transcript'] or note['personal_notes'] or note['quiz_questions']) and (old is None or old['partial']):
            self.save_note({**note, 'partial': True, 'warnings': [*note['warnings'], '未完成，再次執行時會重做']})

    def delete_notes(self, ids):
        with self.lock:
            notes = [note for note in self._notes if note['id'] not in ids]
            self._write('notes.json', notes)
            self._notes = notes

    def find(self, subject, topic):
        return next((note for note in self.notes if (note['subject'], note['topic']) == (subject, topic)), None)


# ---- 預覽 ----

class _Preview(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts, self.tags, self.lists, self.row = [], [], [], None

    def _break(self):
        if self.parts and not self.parts[-1][0].endswith('\n'):
            self.parts.append(('\n', ''))

    def handle_starttag(self, tag, attrs):
        if tag == 'br':
            self.parts.append(('\n', ''))
            return
        if tag == 'hr':
            self._break()
            self.parts.append(('────────\n', ''))
            return
        if tag in ('p', 'pre', 'blockquote', 'tr', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6') and not (tag == 'p' and self.tags and self.tags[-1] in ('li', 'td', 'th')):
            self._break()
        if tag in ('ul', 'ol'):
            self.lists.append(0 if tag == 'ol' else None)
        elif tag == 'li':
            mark = '• '
            if self.lists and self.lists[-1] is not None:
                self.lists[-1] += 1
                mark = f'{self.lists[-1]}. '
            self.parts.append(('　' * max(len(self.lists) - 1, 0) + mark, ''))
        elif tag == 'tr':
            self.row = 0
        elif tag in ('td', 'th'):
            if self.row:
                self.parts.append(('　│　', ''))
            self.row = (self.row or 0) + 1
        self.tags.append(tag)

    def handle_endtag(self, tag):
        if tag not in self.tags:
            return
        while self.tags.pop() != tag:
            pass
        if tag in ('ul', 'ol') and self.lists:
            self.lists.pop()
        if tag in ('p', 'pre', 'blockquote', 'tr', 'li', 'ul', 'ol', 'table') or re.fullmatch('h[1-6]', tag):
            if not (tag == 'p' and self.tags and self.tags[-1] in ('li', 'td', 'th')):
                self._break()

    def handle_data(self, data):
        if any(re.fullmatch('h[1-6]', tag) for tag in self.tags):
            style = 'heading'
        else:
            style = 'bold' if {'b', 'strong', 'th'} & set(self.tags) else ''
        self.parts.append((data, style))


def preview_parts(source):
    """把 HTML 轉成 [(文字, 樣式)]，供 Tkinter 顯示。"""
    parser = _Preview()
    parser.feed(source)
    parser.close()
    return parser.parts
