"""開啟 Chrome／Edge，並以 Chrome DevTools Protocol 操作 Gemini 分頁。"""
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path
from urllib.parse import quote, urlsplit

import websocket

from notes import UserError

# Mac 關閉視窗後瀏覽器仍在執行，登入狀態也還沒寫入，必須結束瀏覽器。
CLOSE_LOGIN = '按 Command＋Q 結束該瀏覽器' if sys.platform == 'darwin' else '關閉該視窗'
PAGE_SCRIPT = (Path(getattr(sys, '_MEIPASS', Path(__file__).parent)) / 'page.js').read_text('utf-8')
_local = urllib.request.build_opener(urllib.request.ProxyHandler({}))  # 本機連線不經過代理


class PageClosed(UserError):
    def __init__(self):
        super().__init__('Gemini 視窗已關閉')


def find_browser(custom=''):
    custom = custom.strip().strip('"')
    if custom:
        if custom.rstrip('/').endswith('.app'):  # Mac 的程式是資料夾，真正的執行檔在裡面
            custom = next((str(path) for path in Path(custom).glob('Contents/MacOS/*') if path.stem == Path(custom).stem), custom)
        if not Path(custom).is_file():
            raise UserError(f'找不到指定的瀏覽器：{custom}')
        return custom
    if sys.platform == 'win32':
        for relative in (r'Google\Chrome\Application\chrome.exe', r'Microsoft\Edge\Application\msedge.exe'):
            for root in ('ProgramFiles', 'ProgramFiles(x86)', 'LocalAppData'):
                path = Path(os.environ.get(root, '')) / relative
                if os.environ.get(root) and path.is_file():
                    return str(path)
    elif sys.platform == 'darwin':
        for name in ('Google Chrome', 'Microsoft Edge'):
            for root in (Path('/Applications'), Path.home() / 'Applications'):
                path = root / f'{name}.app/Contents/MacOS/{name}'
                if path.is_file():
                    return str(path)
    else:
        for name in ('google-chrome', 'microsoft-edge', 'chromium'):
            if path := shutil.which(name):
                return path
    raise UserError('找不到 Chrome 或 Edge，請在「進階設定」指定瀏覽器位置')


def _request(url, method='GET'):
    with _local.open(urllib.request.Request(url, method=method), timeout=5) as response:
        return json.load(response)


class Browser:
    """使用專用資料夾，不接觸平常的瀏覽器資料。

    登入與自動操作分成兩個階段：登入時是一般視窗，沒有開啟任何自動操作功能，由使用者自行登入；
    關閉後才以可操作的方式重新開啟，沿用同一份登入狀態。
    """

    def __init__(self, profile, extra=()):
        self.profile = Path(profile)
        self.extra = list(extra)
        self.login = None

    def _start(self, custom, url, *options):
        self.profile.mkdir(parents=True, exist_ok=True)
        command = [find_browser(custom), f'--user-data-dir={self.profile}', '--no-first-run', '--no-default-browser-check',
                   '--disable-background-mode', *options, *self.extra, url]
        try:
            return subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError as error:
            raise UserError(f'無法開啟瀏覽器：{error}') from error

    def port(self):
        try:
            port = int((self.profile / 'DevToolsActivePort').read_text().split()[0])
            _request(f'http://127.0.0.1:{port}/json/version')
            return port
        except (OSError, ValueError, IndexError):
            return 0

    def use(self, profile):
        """改用另一個帳號的資料夾；先關閉原帳號的視窗。"""
        if self.login_open():
            raise UserError(f'另一個帳號的登入視窗還開著；請{CLOSE_LOGIN}後再試')
        self.close()
        self.profile = Path(profile)

    def login_open(self):
        return self.login is not None and self.login.poll() is None

    def open_login(self, custom, url):
        if self.login_open():
            raise UserError(f'登入視窗已經開啟；登入後請{CLOSE_LOGIN}')
        self.close()
        self.login = self._start(custom, url)

    def close(self):
        """關閉可操作的視窗，並等待登入狀態寫入磁碟。"""
        port = self.port()
        if not port:
            return
        try:
            connection = websocket.create_connection(_request(f'http://127.0.0.1:{port}/json/version')['webSocketDebuggerUrl'], timeout=5, suppress_origin=True)
            connection.send(json.dumps({'id': 1, 'method': 'Browser.close'}))
            connection.recv()
            connection.close()
        except (OSError, websocket.WebSocketException):
            pass
        for _ in range(50):
            if not self.port():
                time.sleep(1)
                return
            time.sleep(0.2)
        raise UserError('無法關閉 Gemini 視窗，請手動關閉後重試')

    def open_page(self, custom, url):
        if self.login_open():
            raise UserError(f'登入視窗還開著；請確認已登入，並{CLOSE_LOGIN}後再試')
        port = self.port()
        if not port:
            (self.profile / 'DevToolsActivePort').unlink(missing_ok=True)
            # 視窗被遮住時仍持續更新畫面，否則回答會停在一半。
            self._start(custom, url, '--remote-debugging-port=0', '--disable-background-timer-throttling',
                        '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding')
            deadline = time.monotonic() + 30
            while not (port := self.port()):
                if time.monotonic() > deadline:
                    raise UserError('瀏覽器沒有回應；請結束先前由本工具開啟的瀏覽器後重試')
                time.sleep(0.2)
        try:
            root = f'http://127.0.0.1:{port}/json'
            host = urlsplit(url).netloc
            target = next((item for item in _request(root + '/list') if item['type'] == 'page' and urlsplit(item['url']).netloc == host), None)
            return Page((target or _request(f'{root}/new?{quote(url, safe="")}', 'PUT'))['webSocketDebuggerUrl'])
        except (OSError, KeyError, websocket.WebSocketException) as error:
            raise UserError(f'無法連接 Gemini 視窗：{error}') from error


class Page:
    """只在背景執行緒使用；一次處理一個指令。"""

    def __init__(self, address):
        self.connection = websocket.create_connection(address, timeout=30, suppress_origin=True)
        self.number = 0
        # 視窗在背景時仍視為有焦點，回答才會持續更新。
        self.call('Emulation.setFocusEmulationEnabled', enabled=True)

    def call(self, method, **params):
        self.number += 1
        try:
            self.connection.send(json.dumps({'id': self.number, 'method': method, 'params': params}))
            while True:
                message = self.connection.recv()
                if not message:
                    raise PageClosed
                reply = json.loads(message)
                if reply.get('id') == self.number:
                    break
        except websocket.WebSocketTimeoutException:
            raise UserError('Gemini 視窗沒有回應') from None
        except (OSError, websocket.WebSocketException):
            raise PageClosed from None
        if 'error' in reply:
            raise UserError(f'瀏覽器操作失敗：{reply["error"].get("message")}')
        return reply['result']

    def alive(self):
        try:
            self.call('Runtime.evaluate', expression='1')
            return True
        except UserError:
            return False

    def run(self, function, *args):
        """執行 page.js 內的函式並取得回傳值。"""
        expression = f'(() => {{{PAGE_SCRIPT}\nreturn {function}(...{json.dumps(args)});}})()'
        reply = self.call('Runtime.evaluate', expression=expression, returnByValue=True)
        if details := reply.get('exceptionDetails'):
            reason = details.get('exception', {}).get('description') or details.get('text', '')
            raise UserError('畫面操作失敗：' + reason.split('\n')[0])
        return reply['result'].get('value')

    def navigate(self, url):
        self.call('Page.navigate', url=url)

    def insert_text(self, text):
        self.call('Input.insertText', text=text)

    def move(self, point):
        self.call('Input.dispatchMouseEvent', type='mouseMoved', x=point['x'], y=point['y'])

    def click(self, point):
        self.move(point)
        for kind in ('mousePressed', 'mouseReleased'):
            self.call('Input.dispatchMouseEvent', type=kind, x=point['x'], y=point['y'], button='left', clickCount=1)

    def press_escape(self):
        key = {'key': 'Escape', 'code': 'Escape', 'windowsVirtualKeyCode': 27}
        self.call('Input.dispatchKeyEvent', type='keyDown', **key)
        self.call('Input.dispatchKeyEvent', type='keyUp', **key)

    def press_enter(self):
        key = {'key': 'Enter', 'code': 'Enter', 'windowsVirtualKeyCode': 13}
        self.call('Input.dispatchKeyEvent', type='keyDown', text='\r', **key)
        self.call('Input.dispatchKeyEvent', type='keyUp', **key)
