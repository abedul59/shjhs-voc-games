"""Gemini 筆記擷取工具（Tkinter 視窗）。"""
import copy
import os
import queue
import re
import socket
import subprocess
import sys
import time
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, font, messagebox, simpledialog, ttk
from tkinter.scrolledtext import ScrolledText

from browser import CLOSE_LOGIN, Browser
from exporter import export_json, export_name, export_rows, export_zip
from law import LAWS, LEVELS, read_outline
from notes import DEFAULT_CHECK, DEFAULT_FOLLOW, DEFAULT_SELECTORS, EXAMPLE_STEPS, FIELDS, GEMINI_URL, GUIDED, MAX_REPEAT, NO_TOOL, THINKING, VERSION, Store, new_account, UserError, preview_parts
from runner import Runner

MAC = sys.platform == 'darwin'
TITLE = 'Gemini 筆記擷取工具'
SAME_MODEL = '（沿用 Gemini 目前的模型）'
SAME_THINKING = '（沿用）'
SELECTOR_NAMES = {'editor': '輸入框', 'send': '送出按鈕', 'stop': '停止按鈕', 'response': '回答', 'content': '回答內容', 'tools': '工具選單按鈕', 'model': '模型選單按鈕'}


def data_folder():
    if sys.platform == 'darwin':
        return Path.home() / 'Library/Application Support/GeminiNoteCapture'
    base = os.environ.get('LOCALAPPDATA') or Path.home() / '.cache'
    return Path(base) / 'GeminiNoteCapture'


class App:
    def __init__(self, root, store, runner):
        self.root, self.store, self.runner = root, store, runner
        self.messages = queue.Queue()
        runner.log = self.messages.put
        self.settings = store.settings
        self.steps = self.settings['steps']
        self.library = self.settings['library']
        self.step_index = None
        self.loading = True
        self.save_job = None
        self.notes = []

        root.title(f'{TITLE} {VERSION}')
        root.geometry(f'1080x{min(820, root.winfo_screenheight() - 120)}')
        root.minsize(820, 600)
        root.protocol('WM_DELETE_WINDOW', self.close)
        if MAC:
            root.createcommand('tk::mac::Quit', self.close)  # Command＋Q 也要先存檔
        self._style()
        self.tabs = ttk.Notebook(root)
        self.tabs.pack(fill='both', expand=True, padx=10, pady=(10, 0))
        self.status = tk.StringVar(value='設定會自動暫存，下次開啟時恢復。')
        ttk.Label(root, textvariable=self.status, padding=(12, 6)).pack(fill='x')
        self._topic_tab()
        self._prompt_tab()
        self._run_tab()
        self._result_tab()
        self._advanced_tab()
        self._show_steps(0)
        self.loading = False
        self.refresh_notes()
        self.tick()

    # ---- 共用 ----

    def _style(self):
        families = font.families()
        family = next((name for name in ('Microsoft JhengHei UI', 'PingFang TC') if name in families), font.nametofont('TkDefaultFont').actual('family'))
        self.size = 13 if MAC else 11  # Mac 以 72 dpi 計算字級，相同數字看起來較小
        for name in ('TkDefaultFont', 'TkTextFont', 'TkHeadingFont', 'TkMenuFont'):
            font.nametofont(name).configure(family=family, size=self.size)
        self.family = family
        style = ttk.Style()
        if not {'vista', 'aqua'} & set(style.theme_names()):
            style.theme_use('clam')
        style.configure('TButton', padding=(10, 5))
        style.configure('TNotebook.Tab', padding=(14, 6))
        style.configure('Hint.TLabel', foreground='#5b6876')
        style.configure('Treeview', rowheight=font.nametofont('TkDefaultFont').metrics('linespace') + 10)

    def _tab(self, title):
        frame = ttk.Frame(self.tabs, padding=14)
        self.tabs.add(frame, text=title)
        return frame

    def _text(self, parent, height, value=''):
        """可復原的多行輸入；內容改變時自動暫存。"""
        text = ScrolledText(parent, height=height, wrap='word', undo=True, maxundo=-1, font=(self.family, self.size), padx=8, pady=6)
        self._set_text(text, value)

        def changed(_event):
            if text.edit_modified():
                text.edit_modified(False)
                self.changed()
        text.bind('<<Modified>>', changed)
        menu = tk.Menu(text, tearoff=False)
        for label, event in (('復原', '<<Undo>>'), ('取消復原', '<<Redo>>'), ('剪下', '<<Cut>>'), ('複製', '<<Copy>>'), ('貼上', '<<Paste>>'), ('全選', '<<SelectAll>>')):
            menu.add_command(label=label, command=lambda event=event: text.event_generate(event))
        for button in ('<Button-2>', '<Control-Button-1>') if MAC else ('<Button-3>',):
            text.bind(button, lambda event: (text.focus_set(), menu.tk_popup(event.x_root, event.y_root)))
        return text

    @staticmethod
    def _set_text(widget, value):
        widget.delete('1.0', 'end')
        widget.insert('1.0', value)
        widget.edit_reset()
        widget.edit_modified(False)

    def _variable(self, value, kind=tk.StringVar):
        variable = kind(value=value)
        variable.trace_add('write', lambda *_: self.changed())
        return variable

    def changed(self):
        """停止輸入 0.8 秒後暫存。"""
        if self.loading:
            return
        if self.save_job:
            self.root.after_cancel(self.save_job)
        self.save_job = self.root.after(800, self.save)

    def save(self):
        if self.save_job:
            self.root.after_cancel(self.save_job)
            self.save_job = None
        self._keep_step()
        self.settings.update({
            'subject': self.subject.get(), 'topics': self.topics.get('1.0', 'end-1c'), 'scope': self.scope.get('1.0', 'end-1c'), 'startUrl': self.start_url.get(), 'browser': self.browser_path.get(),
            'interval': self.interval.get(), 'rest': self.rest.get(), 'timeout': self.timeout.get(), 'stall': self.stall.get(), 'saveLink': self.save_link.get(), 'strict': self.strict.get(), 'pressYes': self.press_yes.get(), 'tool': self.tool.get(), 'thinking': self.thinking.get() if self.thinking.get() in THINKING else '', 'model': '' if self.model.get() == SAME_MODEL else self.model.get(), 'steps': self.steps, 'library': self.library,
            'selectors': {key: [line.strip() for line in box.get('1.0', 'end-1c').splitlines() if line.strip()] for key, box in self.selectors.items()},
        })
        self.account.update({key: copy.copy(self.settings[key]) for key in ('model', 'modelList', 'thinking')})
        try:
            self.store.save_draft(self.settings)
            self.status.set(f'已自動暫存（{time.strftime("%H:%M:%S")}）')
            return True
        except OSError as error:
            self.status.set(f'⚠ 無法暫存：{error}')
            return False

    def attempt(self, action, *args):
        """執行按鈕動作，錯誤以對話框顯示。"""
        try:
            return action(*args)
        except (UserError, OSError) as error:
            messagebox.showwarning(TITLE, str(error), parent=self.root)

    # ---- 1. 主題 ----

    def _topic_tab(self):
        tab = self._tab('1 科目與主題')
        ttk.Label(tab, text='科目').pack(anchor='w')
        self.subject = self._variable(self.settings['subject'])
        ttk.Entry(tab, textvariable=self.subject).pack(fill='x', pady=(4, 14))
        ttk.Label(tab, text='主題清單').pack(anchor='w')
        ttk.Label(tab, style='Hint.TLabel', text='每行一個主題，會成為筆記標題。需要補充時在後面加「｜」，例如：第 1 講 物權行為｜請著重無因性').pack(anchor='w', pady=(2, 4))
        ttk.Button(tab, text='由法規目錄加入各編、章、節…', command=self.open_outline).pack(anchor='w', pady=(0, 6))
        self.topics = self._text(tab, 8, self.settings['topics'])
        self.topics.pack(fill='both', expand=True)
        ttk.Label(tab, text='共同範圍（可留白）').pack(anchor='w', pady=(12, 0))
        ttk.Label(tab, style='Hint.TLabel', text='貼上教材大綱、章節或條文，提示詞以 {{範圍}} 帶入；程式會要求 Gemini 對照範圍檢查是否遺漏。').pack(anchor='w', pady=(2, 4))
        self.scope = self._text(tab, 8, self.settings['scope'])
        self.scope.pack(fill='both', expand=True)

    # ---- 2. 提示詞 ----

    def open_outline(self):
        """貼上法規目錄，勾選要批次擷取的編、章、節。"""
        window = tk.Toplevel(self.root)
        window.title('由法規目錄加入主題')
        window.transient(self.root)
        window.minsize(720, 560)
        body = ttk.Frame(window, padding=14)
        body.pack(fill='both', expand=True)
        body.columnconfigure(1, weight=1)
        body.rowconfigure(2, weight=1)
        body.rowconfigure(5, weight=2)
        law = tk.StringVar(value=next(iter(LAWS)))
        ttk.Label(body, text='法律名稱').grid(row=0, column=0, sticky='w')
        names = ttk.Combobox(body, textvariable=law, values=list(LAWS))
        names.grid(row=0, column=1, sticky='ew', padx=(8, 0))
        ttk.Label(body, style='Hint.TLabel', text='刑事訴訟法已內建。其他法律：輸入名稱，再到全國法規資料庫的「編章節」頁複製目錄，貼到下方取代。').grid(row=1, column=0, columnspan=2, sticky='w', pady=(6, 4))
        source = self._text(body, 7, LAWS[law.get()])
        source.grid(row=2, column=0, columnspan=2, sticky='nsew')
        level, message = tk.IntVar(value=1), tk.StringVar()
        row = ttk.Frame(body)
        row.grid(row=3, column=0, columnspan=2, sticky='w', pady=(8, 4))
        ttk.Label(row, text='每個主題為一').pack(side='left')
        for index, name in enumerate(LEVELS[:3]):
            ttk.Radiobutton(row, text=name, value=index, variable=level, command=lambda: show()).pack(side='left', padx=(8, 0))
        ttk.Label(row, style='Hint.TLabel', text='沒有再細分的編、章會保留為一個主題。').pack(side='left', padx=(14, 0))
        ttk.Label(body, textvariable=message).grid(row=4, column=0, columnspan=2, sticky='w', pady=(0, 4))
        frame = ttk.Frame(body)
        frame.grid(row=5, column=0, columnspan=2, sticky='nsew')
        chosen = tk.Listbox(frame, selectmode='multiple', height=10, exportselection=False, font=(self.family, self.size), activestyle='none')
        bar = ttk.Scrollbar(frame, command=chosen.yview)
        chosen.configure(yscrollcommand=bar.set)
        bar.pack(side='right', fill='y')
        chosen.pack(side='left', fill='both', expand=True)
        topics, notice = [], ['']

        def count(_event=None):
            message.set(f'共 {len(topics)} 個主題，已選 {len(chosen.curselection())} 個（點一下可選取或取消）{notice[0]}')

        def show(_event=None):
            topics.clear()
            notice[0] = ''
            chosen.delete(0, 'end')
            try:
                found, unknown = read_outline(source.get('1.0', 'end-1c'), law.get(), level.get())
            except UserError as error:
                message.set(str(error))
                return
            topics.extend(found)
            notice[0] = f'；有 {len(unknown)} 行不是目錄，已略過' if unknown else ''
            chosen.insert('end', *(title for title, _ in topics))
            chosen.selection_set(0, 'end')
            count()

        def choose_law(_event=None):
            self._set_text(source, LAWS[law.get()])
            show()

        def select(every):
            (chosen.selection_set if every else chosen.selection_clear)(0, 'end')
            count()

        def add(replace):
            picked = [topics[index] for index in chosen.curselection()]
            if not law.get().strip() or not picked:
                messagebox.showinfo(TITLE, '請輸入法律名稱，並至少選擇一個主題。', parent=window)
                return
            current = '' if replace else self.topics.get('1.0', 'end-1c').strip()
            if replace and self.topics.get('1.0', 'end-1c').strip() and not messagebox.askyesno(TITLE, '要以選取的主題取代目前的主題清單嗎？已擷取的筆記不受影響。', parent=window):
                return
            present = {line.replace('|', '｜').partition('｜')[0].strip() for line in current.splitlines()}
            lines = [title + (f'｜{extra}' if extra else '') for title, extra in picked if title not in present]
            self._set_text(self.topics, '\n'.join(([current] if current else []) + lines))
            if replace or not self.subject.get().strip():
                self.subject.set(law.get().strip())
            self.changed()
            self.messages.put(f'已加入 {len(lines)} 個主題。')
            window.destroy()

        names.bind('<<ComboboxSelected>>', choose_law)
        names.bind('<KeyRelease>', show)
        source.bind('<<Modified>>', lambda _event: (source.edit_modified(False), show()) if source.edit_modified() else None)
        chosen.bind('<<ListboxSelect>>', count)
        buttons = ttk.Frame(body)
        buttons.grid(row=6, column=0, columnspan=2, sticky='ew', pady=(10, 0))
        ttk.Button(buttons, text='全選', command=lambda: select(True)).pack(side='left')
        ttk.Button(buttons, text='全不選', command=lambda: select(False)).pack(side='left', padx=6)
        ttk.Button(buttons, text='取代主題清單', command=lambda: add(True)).pack(side='right')
        ttk.Button(buttons, text='加到清單後面', command=lambda: add(False)).pack(side='right', padx=6)
        show()
        # 供測試操作。
        self.outline = {'window': window, 'law': law, 'source': source, 'level': level, 'list': chosen, 'show': show, 'add': add, 'message': message}

    def _prompt_tab(self):
        tab = self._tab('2 提示詞')
        tab.columnconfigure(1, weight=1)
        tab.rowconfigure(2, weight=1)

        library = ttk.LabelFrame(tab, text='我的提示詞組', padding=10)
        library.grid(row=0, column=0, columnspan=2, sticky='ew', pady=(0, 10))
        library.columnconfigure(0, weight=1)
        self.library_name = tk.StringVar()
        self.library_box = ttk.Combobox(library, textvariable=self.library_name, state='readonly', values=sorted(self.library))
        self.library_box.grid(row=0, column=0, sticky='ew', padx=(0, 8))
        for column, (label, action) in enumerate((('載入', self.load_library), ('另存為…', self.save_library), ('更新', self.update_library), ('刪除', self.delete_library), ('載入範例', self.load_example)), 1):
            ttk.Button(library, text=label, command=action).grid(row=0, column=column, padx=2)

        ttk.Label(tab, style='Hint.TLabel', text='每個主題會開一個新對話，由上到下送出。可使用 {{科目}}、{{主題}}、{{補充}}、{{範圍}}。').grid(row=1, column=0, columnspan=2, sticky='w', pady=(0, 6))

        left = ttk.Frame(tab)
        left.grid(row=2, column=0, sticky='ns', padx=(0, 12))
        self.step_list = tk.Listbox(left, width=20, exportselection=False, font=(self.family, self.size), activestyle='none')
        self.step_list.pack(fill='both', expand=True)
        self.step_list.bind('<<ListboxSelect>>', self._select_step)
        buttons = ttk.Frame(left)
        buttons.pack(fill='x', pady=(6, 0))
        for index, (label, action) in enumerate((('新增', self.add_step), ('刪除', self.remove_step), ('上移', lambda: self.move_step(-1)), ('下移', lambda: self.move_step(1)))):
            ttk.Button(buttons, text=label, command=action, width=6).grid(row=index // 2, column=index % 2, padx=2, pady=2)

        self.editor = ttk.Frame(tab)
        self.editor.grid(row=2, column=1, sticky='nsew')
        self.editor.columnconfigure((0, 1), weight=1)
        self.editor.rowconfigure(4, weight=3)
        self.editor.rowconfigure(6, weight=1)
        ttk.Label(self.editor, text='步驟名稱').grid(row=0, column=0, sticky='w')
        ttk.Label(self.editor, text='存放位置').grid(row=0, column=1, sticky='w', padx=(10, 0))
        self.step_name = self._variable('')
        self.step_name.trace_add('write', lambda *_: self._rename_step())
        ttk.Entry(self.editor, textvariable=self.step_name).grid(row=1, column=0, sticky='ew', pady=(2, 8))
        self.step_field = self._variable('')
        ttk.Combobox(self.editor, textvariable=self.step_field, state='readonly', values=list(FIELDS.values())).grid(row=1, column=1, sticky='ew', padx=(10, 0), pady=(2, 8))
        self.step_enabled = self._variable(True, tk.BooleanVar)
        self.step_enabled.trace_add('write', lambda *_: self._rename_step())
        ttk.Checkbutton(self.editor, text='使用這個步驟', variable=self.step_enabled).grid(row=2, column=0, sticky='w')
        ttk.Button(self.editor, text='清空提示詞', command=lambda: self.prompt.delete('1.0', 'end')).grid(row=2, column=1, sticky='e')
        ttk.Label(self.editor, text='提示詞').grid(row=3, column=0, sticky='w', pady=(6, 2))
        self.prompt = self._text(self.editor, 9)
        self.prompt.grid(row=4, column=0, columnspan=2, sticky='nsew')
        follow = ttk.Frame(self.editor)
        follow.grid(row=5, column=0, columnspan=2, sticky='ew', pady=(8, 2))
        self.repeat = self._variable('0')
        ttk.Label(follow, text='自動接續最多').pack(side='left')
        ttk.Spinbox(follow, from_=0, to=MAX_REPEAT, width=4, textvariable=self.repeat).pack(side='left', padx=4)
        ttk.Label(follow, text='次，每次送出下列接續提示詞；').pack(side='left')
        ttk.Label(follow, style='Hint.TLabel', text='Gemini 回覆【完】表示講完（會自動補上這項要求）。').pack(side='left')
        self.follow = self._text(self.editor, 3)
        self.follow.grid(row=6, column=0, columnspan=2, sticky='nsew')
        ttk.Label(self.editor, text='講完後的遺漏檢查（有遺漏會繼續補講；留白則不檢查）').grid(row=7, column=0, columnspan=2, sticky='w', pady=(8, 2))
        self.check = self._text(self.editor, 3)
        self.check.grid(row=8, column=0, columnspan=2, sticky='nsew')
        self.editor.rowconfigure(8, weight=1)

    def _label(self, step):
        return ('✓ ' if step['enabled'] else '　 ') + (step['name'] or '（未命名）')

    def _show_steps(self, index):
        """重畫步驟清單，並把指定步驟放入編輯區。"""
        if not self.steps:  # 至少保留一個空白步驟，輸入的內容才有地方存放
            self.steps.append({'name': '步驟 1', 'field': 'summary', 'enabled': True, 'prompt': '', 'repeat': 0, 'follow': DEFAULT_FOLLOW, 'check': DEFAULT_CHECK})
        self.step_list.delete(0, 'end')
        for step in self.steps:
            self.step_list.insert('end', self._label(step))
        self.step_index = min(index, len(self.steps) - 1)
        loading, self.loading = self.loading, True
        step = self.steps[self.step_index]
        current, self.step_index = self.step_index, None  # 填入期間不可回寫
        self.step_name.set(step['name'])
        self.step_field.set(FIELDS[step['field']])
        self.step_enabled.set(step['enabled'])
        self._set_text(self.prompt, step['prompt'])
        self.repeat.set(str(step['repeat']))
        self._set_text(self.follow, step['follow'])
        self._set_text(self.check, step['check'])
        self.step_index, self.loading = current, loading
        self.step_list.selection_set(current)
        self.step_list.see(current)
        self.changed()

    def _keep_step(self):
        if self.step_index is not None:
            field = next(key for key, name in FIELDS.items() if name == self.step_field.get())
            self.steps[self.step_index] = {'name': self.step_name.get().strip(), 'field': field, 'enabled': self.step_enabled.get(), 'prompt': self.prompt.get('1.0', 'end-1c'),
                                           'repeat': min(int(self.repeat.get()), MAX_REPEAT) if self.repeat.get().isdecimal() else 0, 'follow': self.follow.get('1.0', 'end-1c'), 'check': self.check.get('1.0', 'end-1c')}

    def _rename_step(self):
        if self.step_index is not None:
            self._keep_step()
            self.step_list.delete(self.step_index)
            self.step_list.insert(self.step_index, self._label(self.steps[self.step_index]))
            self.step_list.selection_set(self.step_index)

    def _select_step(self, _event):
        chosen = self.step_list.curselection()
        if chosen and chosen[0] != self.step_index:
            self._keep_step()
            self._show_steps(chosen[0])

    def add_step(self):
        self._keep_step()
        self.steps.append({'name': f'步驟 {len(self.steps) + 1}', 'field': 'summary', 'enabled': True, 'prompt': '', 'repeat': 0, 'follow': DEFAULT_FOLLOW, 'check': DEFAULT_CHECK})
        self._show_steps(len(self.steps) - 1)
        self.prompt.focus_set()

    def remove_step(self):
        if self.step_index is not None and messagebox.askyesno(TITLE, f'確定刪除步驟「{self.step_name.get()}」？', parent=self.root):
            self.steps.pop(self.step_index)
            self._show_steps(self.step_index)

    def move_step(self, offset):
        self._keep_step()
        if self.step_index is not None and 0 <= self.step_index + offset < len(self.steps):
            target = self.step_index + offset
            self.steps[self.step_index], self.steps[target] = self.steps[target], self.steps[self.step_index]
            self._show_steps(target)

    def _refresh_library(self, name=''):
        self.library_box['values'] = sorted(self.library)
        self.library_name.set(name)
        self.save()

    def _replace_steps(self, steps, question):
        if messagebox.askyesno(TITLE, question + '\n目前編輯區的提示詞會被取代。', parent=self.root):
            self.step_index = None
            self.steps[:] = copy.deepcopy(steps)
            self._show_steps(0)
            self.save()

    def _chosen(self):
        if self.library_name.get() not in self.library:
            messagebox.showinfo(TITLE, '請先選擇一組提示詞。', parent=self.root)
            return ''
        return self.library_name.get()

    def load_library(self):
        if name := self._chosen():
            self._replace_steps(self.library[name], f'載入「{name}」？')

    def load_example(self):
        self._replace_steps(EXAMPLE_STEPS, '載入範例提示詞？')

    def save_library(self):
        name = (simpledialog.askstring(TITLE, '這組提示詞的名稱：', initialvalue=self.library_name.get(), parent=self.root) or '').strip()
        if name and (name not in self.library or messagebox.askyesno(TITLE, f'「{name}」已經存在，要覆蓋嗎？', parent=self.root)):
            self._keep_step()
            self.library[name] = copy.deepcopy(self.steps)
            self._refresh_library(name)

    def update_library(self):
        if (name := self._chosen()) and messagebox.askyesno(TITLE, f'以目前編輯區的內容更新「{name}」？', parent=self.root):
            self._keep_step()
            self.library[name] = copy.deepcopy(self.steps)
            self._refresh_library(name)

    def delete_library(self):
        if (name := self._chosen()) and messagebox.askyesno(TITLE, f'確定刪除「{name}」？', parent=self.root):
            del self.library[name]
            self._refresh_library()

    # ---- 3. 執行 ----

    def _run_tab(self):
        tab = self._tab('3 執行')
        login = ttk.LabelFrame(tab, text='Google 帳號', padding=10)
        login.pack(fill='x')
        ttk.Label(login, wraplength=900, text=f'按「登入 Google」後會開啟一般的瀏覽器視窗。請在該視窗登入，看到 Gemini 後{CLOSE_LOGIN}。之後不必每次登入。有多個帳號時，按「新增帳號」再各登入一次，模型設定會分開記住。').pack(anchor='w', pady=(0, 8))
        row = ttk.Frame(login)
        row.pack(fill='x')
        self.account_name = tk.StringVar(value=self.account['name'])
        self.account_box = ttk.Combobox(row, textvariable=self.account_name, state='readonly', width=24, values=[account['name'] for account in self.settings['accounts']])
        self.account_box.pack(side='left', padx=(0, 8))
        self.account_box.bind('<<ComboboxSelected>>', lambda _event: self.choose_account())
        self.login_button = ttk.Button(row, text='登入 Google', command=lambda: self.background(self.runner.login))
        self.account_buttons = [ttk.Button(row, text=label, command=action) for label, action in (('新增帳號…', self.add_account), ('重新命名…', self.rename_account), ('刪除帳號', self.delete_account))]
        for button in (self.login_button, *self.account_buttons):
            button.pack(side='left', padx=2)

        mode = ttk.LabelFrame(tab, text='每個新對話使用', padding=10)
        mode.pack(fill='x', pady=(10, 0))
        mode.columnconfigure(3, weight=1)
        self.tool = self._variable(self.settings['tool'])
        self.model = self._variable(self.settings['model'] or SAME_MODEL)
        ttk.Label(mode, text='工具').grid(row=0, column=0, padx=(0, 6))
        ttk.Combobox(mode, textvariable=self.tool, state='readonly', width=14, values=[GUIDED, NO_TOOL]).grid(row=0, column=1)
        ttk.Label(mode, text='模型').grid(row=0, column=2, padx=(16, 6))
        self.model_box = ttk.Combobox(mode, textvariable=self.model, values=[SAME_MODEL, *self.settings['modelList']])
        self.model_box.grid(row=0, column=3, sticky='ew')
        self.models_button = ttk.Button(mode, text='讀取模型清單', command=lambda: self.background(self.runner.read_models))
        self.models_button.grid(row=0, column=4, padx=(8, 0))
        self.thinking = self._variable(self.settings['thinking'] or SAME_THINKING)
        ttk.Label(mode, text='思考程度').grid(row=0, column=5, padx=(16, 6))
        ttk.Combobox(mode, textvariable=self.thinking, state='readonly', width=8, values=[SAME_THINKING, *THINKING]).grid(row=0, column=6)

        self.press_yes = self._variable(self.settings['pressYes'], tk.BooleanVar)
        ttk.Checkbutton(mode, text='回答附有「是」時優先按下；有問題選項時，選可帶出更多內容的一項', variable=self.press_yes).grid(row=1, column=0, columnspan=7, sticky='w', pady=(8, 0))
        rest = ttk.Frame(mode)
        rest.grid(row=2, column=0, columnspan=7, sticky='w', pady=(6, 0))
        self.rest = self._variable(str(self.settings['rest']))
        ttk.Label(rest, text='每個主題完成後休息').pack(side='left')
        ttk.Spinbox(rest, from_=0, to=3600, increment=30, width=6, textvariable=self.rest).pack(side='left', padx=4)
        ttk.Label(rest, text='秒，再開始下一個主題').pack(side='left')

        row = ttk.Frame(tab)
        row.pack(fill='x', pady=(12, 6))
        self.start_button = ttk.Button(row, text='▶ 開始', command=lambda: self.attempt(self.start))
        self.stop_button = ttk.Button(row, text='■ 停止', command=self.runner.stop)
        self.check_button = ttk.Button(row, text='檢查畫面', command=lambda: self.background(self.runner.check))
        self.diagnose_button = ttk.Button(row, text='產生診斷檔', command=lambda: self.background(self.runner.diagnose))
        for button in (self.start_button, self.stop_button, self.check_button, self.diagnose_button):
            button.pack(side='left', padx=(0, 8))
        self.skip_done = tk.BooleanVar(value=True)
        ttk.Checkbutton(row, text='略過已完成的主題', variable=self.skip_done).pack(side='left', padx=8)
        self.strict = self._variable(self.settings['strict'], tk.BooleanVar)
        ttk.Checkbutton(row, text='無法確認模型或工具時暫停', variable=self.strict).pack(side='left')
        self.progress = ttk.Progressbar(tab)
        self.progress.pack(fill='x')
        self.state = tk.StringVar(value='尚未開始')
        ttk.Label(tab, textvariable=self.state).pack(anchor='w', pady=6)
        self.log_box = ScrolledText(tab, height=8, wrap='word', state='disabled', font=(self.family, self.size - 1), padx=8, pady=6)

        manual = ttk.LabelFrame(tab, text='手動擷取：自行在 Gemini 視窗學習後，把內容存成筆記', padding=10)
        manual.pack(side='bottom', fill='x', pady=(10, 0))  # 視窗較矮時縮短記錄，而不是切掉這一區
        manual.columnconfigure(1, weight=1)
        self.manual_topic, self.manual_field = tk.StringVar(), tk.StringVar(value=FIELDS['summary'])
        ttk.Label(manual, text='主題').grid(row=0, column=0, padx=(0, 6))
        ttk.Entry(manual, textvariable=self.manual_topic).grid(row=0, column=1, sticky='ew')
        ttk.Combobox(manual, textvariable=self.manual_field, state='readonly', width=16, values=list(FIELDS.values())).grid(row=0, column=2, padx=8)
        self.capture_button = ttk.Button(manual, text='最後一則', command=self.capture)
        self.capture_button.grid(row=0, column=3)
        self.whole_button = ttk.Button(manual, text='整個對話', command=lambda: self.capture(True))
        self.whole_button.grid(row=0, column=4, padx=(6, 0))
        self.log_box.pack(fill='both', expand=True)

    @property
    def account(self):
        return next(account for account in self.settings['accounts'] if account['folder'] == self.settings['account'])

    def use_account(self, account):
        """切換帳號；瀏覽器在下一個動作開始時才更換。"""
        self.take_models()
        self.save()  # 先記住原帳號的模型與思考程度
        loading, self.loading = self.loading, True
        self.settings['account'] = account['folder']
        self.settings['modelList'] = list(account['modelList'])
        self.model_box['values'] = [SAME_MODEL, *account['modelList']]
        self.model.set(account['model'] or SAME_MODEL)
        self.thinking.set(account['thinking'] or SAME_THINKING)
        self.loading = loading
        self.show_accounts()
        self.save()

    def show_accounts(self):
        self.account_box['values'] = [account['name'] for account in self.settings['accounts']]
        self.account_name.set(self.account['name'])

    def choose_account(self):
        account = next(account for account in self.settings['accounts'] if account['name'] == self.account_name.get())
        if account is not self.account:
            self.use_account(account)
            self.messages.put(f'已切換到「{account["name"]}」。' + ('' if account['modelList'] else '第一次使用請先按「登入 Google」。'))

    def _ask_account_name(self, title, value=''):
        name = (simpledialog.askstring(TITLE, title, initialvalue=value, parent=self.root) or '').strip()
        if name != value and any(account['name'] == name for account in self.settings['accounts']):
            messagebox.showwarning(TITLE, f'已經有「{name}」。', parent=self.root)
            return ''
        return name

    def add_account(self):
        if name := self._ask_account_name('新帳號的名稱（自行取名，例如「工作帳號 Pro」）：'):
            account = new_account(name)
            self.settings['accounts'].append(account)
            self.use_account(account)
            self.messages.put(f'已新增「{name}」，請按「登入 Google」登入這個帳號。')

    def rename_account(self):
        if name := self._ask_account_name('帳號名稱：', self.account['name']):
            self.account['name'] = name
            self.show_accounts()
            self.save()

    def delete_account(self):
        accounts, account = self.settings['accounts'], self.account
        if len(accounts) == 1:
            messagebox.showinfo(TITLE, '至少要保留一個帳號；要換人使用，請按「登入 Google」後在視窗中登出並改登入其他帳號。', parent=self.root)
        elif not self.runner.running and messagebox.askyesno(TITLE, f'確定刪除「{account["name"]}」？\n只會刪除本工具中的登入狀態與模型設定；筆記、提示詞與 Google 帳號本身不受影響。', parent=self.root):
            self.use_account(next(other for other in accounts if other is not account))
            accounts.remove(account)
            self.show_accounts()
            self.background(self.runner.forget_account, account['folder'])

    def background(self, action, *args):
        self.save()
        self.attempt(self.runner.background, action, *args)
        self.update_run()

    def start(self):
        self.save()
        self.runner.background(self.runner.process, *self.runner.prepare(self.skip_done.get()))
        self.messages.put('開始執行。期間請不要在 Gemini 視窗輸入文字。')
        self.update_run()

    def capture(self, whole=False):
        field = next(key for key, name in FIELDS.items() if name == self.manual_field.get())
        self.background(self.runner.capture_current, self.manual_topic.get(), field, whole)

    def update_run(self):
        runner = self.runner
        for button in (self.start_button, self.login_button, self.check_button, self.capture_button, self.whole_button, self.models_button, self.diagnose_button, *self.account_buttons):
            button.state(['disabled' if runner.running else '!disabled'])
        self.account_box.state(['disabled' if runner.running else '!disabled'])
        self.stop_button.state(['!disabled' if runner.running else 'disabled'])
        self.progress.configure(maximum=runner.total or 1, value=runner.done)
        if runner.current:
            waiting = runner.waiting
            seconds = f'（已等候 {time.monotonic() - waiting:.0f} 秒）' if waiting else ''
            self.state.set(f'執行中 {runner.done}／{runner.total}：{runner.current}{seconds}')
        elif runner.running:
            self.state.set('執行中…')
        elif runner.total:
            self.state.set(f'已完成 {runner.done}／{runner.total}')

    def tick(self):
        lines = []
        while not self.messages.empty():
            lines.append(f'{time.strftime("%H:%M:%S")}　{self.messages.get()}\n')
        if lines:
            self.log_box.configure(state='normal')
            self.log_box.insert('end', ''.join(lines))
            self.log_box.configure(state='disabled')
            self.log_box.see('end')
        self.update_run()
        self.take_models()
        if self.store.notes != self.notes:
            self.refresh_notes()
        self.tick_job = self.root.after(400, self.tick)

    def take_models(self):
        models, self.runner.models = self.runner.models, None
        if models is not None:
            self.set_models(models)

    def set_models(self, models):
        """更新模型清單；先前選的模型已不能使用時，改回沿用。"""
        self.settings['modelList'] = models
        self.model_box['values'] = [SAME_MODEL, *models]
        title = self.model.get().split('（')[0]
        if title and self.model.get() not in models:
            self.model.set(next((name for name in models if name.split('（')[0] == title), SAME_MODEL))
            if self.model.get() == SAME_MODEL:
                self.messages.put(f'先前選的模型「{title}」不能使用，已改為沿用目前的模型。')
        self.save()

    # ---- 4. 結果 ----

    def _result_tab(self):
        tab = self._tab('4 核對與匯出')
        tab.columnconfigure(0, weight=1)
        tab.rowconfigure(2, weight=1)
        top = ttk.Frame(tab)
        top.grid(row=0, column=0, sticky='ew')
        ttk.Label(top, text='科目').pack(side='left')
        self.filter = tk.StringVar()
        self.filter_box = ttk.Combobox(top, textvariable=self.filter, state='readonly', width=24)
        self.filter_box.pack(side='left', padx=8)
        self.filter_box.bind('<<ComboboxSelected>>', lambda _event: self.refresh_notes(keep=False))
        ttk.Button(top, text='全選', command=lambda: self.tree.selection_set(self.tree.get_children())).pack(side='left', padx=2)
        ttk.Button(top, text='匯出選取的筆記…', command=lambda: self.attempt(self.export)).pack(side='left', padx=2)
        ttk.Button(top, text='刪除選取', command=self.delete_notes).pack(side='left', padx=2)
        ttk.Label(tab, style='Hint.TLabel', text='按住 Ctrl 或 Shift 可選取多講。AI 可能寫錯條號、判決字號或見解，匯出前請核對。').grid(row=1, column=0, sticky='w', pady=6)
        pane = ttk.PanedWindow(tab, orient='vertical')
        pane.grid(row=2, column=0, sticky='nsew')
        holder = ttk.Frame(pane)
        self.tree = ttk.Treeview(holder, columns=('quiz', 'warning'), height=6, selectmode='extended')
        for column, title, width, stretch in (('#0', '主題', 420, True), ('quiz', '測驗', 70, False), ('warning', '注意', 320, True)):
            self.tree.heading(column, text=title)
            self.tree.column(column, width=width, stretch=stretch)
        scroll = ttk.Scrollbar(holder, command=self.tree.yview)
        self.tree.configure(yscrollcommand=scroll.set)
        scroll.pack(side='right', fill='y')
        self.tree.pack(fill='both', expand=True)
        self.tree.bind('<<TreeviewSelect>>', lambda _event: self.show_preview())
        self.preview = ScrolledText(pane, height=14, wrap='word', state='disabled', font=(self.family, self.size), padx=12, pady=10, spacing3=4)
        self.preview.tag_configure('heading', font=(self.family, self.size + 2, 'bold'), spacing1=8)
        self.preview.tag_configure('bold', font=(self.family, self.size, 'bold'))
        pane.add(holder, weight=1)
        pane.add(self.preview, weight=2)

    def refresh_notes(self, keep=True):
        old = {note['id'] for note in self.notes}
        selected = set(self.tree.selection()) if keep else set()
        self.notes = self.store.notes
        subjects = list(dict.fromkeys(note['subject'] for note in self.notes))
        self.filter_box['values'] = subjects
        if self.filter.get() not in subjects:
            self.filter.set(subjects[-1] if subjects else '')
        self.tree.delete(*self.tree.get_children())
        for note in self.notes:
            if note['subject'] == self.filter.get():
                self.tree.insert('', 'end', note['id'], text=note['topic'], values=(f'{len(note["quiz_questions"])} 題', '；'.join(note['warnings'])))
                if not keep or note['id'] in selected or note['id'] not in old:
                    self.tree.selection_add(note['id'])
        self.show_preview()

    def show_preview(self):
        chosen = self.tree.selection()
        note = next((note for note in self.notes if note['id'] == (self.tree.focus() if self.tree.focus() in chosen else chosen[0])), None) if chosen else None
        parts = []
        if note:
            parts = [(note['topic'] + '\n', 'heading'), (note['introduction'] + '\n\n' if note['introduction'] else '', '')]
            for title, source in (('', note['summary']), ('逐字稿／補充', note['transcript']), ('個人筆記', '<hr>'.join(note['personal_notes']))):
                if source:
                    parts += [(f'\n{title}\n' if title else '', 'heading'), *preview_parts(source)]
            if note['quiz_questions']:
                parts.append(('\n隨堂測驗\n', 'heading'))
            for number, question in enumerate(note['quiz_questions'], 1):
                parts.append((f'\n{number}. {question["question_text"]}\n', 'bold'))
                parts += [(f'({letter.upper()}) {question["opt_" + letter]}　— {question[f"exp_{letter}_text"]}\n', '') for letter in 'abcd' if question['opt_' + letter]]
                parts.append((f'答案：{question["answer"]}\n', ''))
        self.preview.configure(state='normal')
        self.preview.delete('1.0', 'end')
        for text, tag in parts:
            self.preview.insert('end', text, tag)
        self.preview.configure(state='disabled')

    def export(self):
        chosen = set(self.tree.selection())
        notes = [note for note in self.notes if note['id'] in chosen]
        rows = export_rows(notes, self.save_link.get())
        path = filedialog.asksaveasfilename(parent=self.root, defaultextension='.zip', filetypes=[('壓縮檔（JSON、CSV、Markdown）', '*.zip'), ('只有 JSON', '*.json')], initialdir=self.store.export_folder(), initialfile=export_name(rows) + '.zip')
        if path:
            only_json = path.lower().endswith('.json')
            Path(path).write_bytes(export_json(rows).encode() if only_json else export_zip(rows))
            self.settings['exportFolder'] = str(Path(path).parent)  # 診斷檔也會存到這裡
            self.save()
            questions = sum(len(row['quiz_questions']) for row in rows)
            step = '請到後台「個人讀書筆記專區」匯入' if only_json else '請先解壓縮，再到後台「個人讀書筆記專區」匯入 complete.json'
            messagebox.showinfo(TITLE, f'已匯出 {len(rows)} 講、{questions} 題測驗。\n{step}。\n\n{path}', parent=self.root)

    def delete_notes(self):
        chosen = self.tree.selection()
        if chosen and messagebox.askyesno(TITLE, f'確定刪除選取的 {len(chosen)} 講？', parent=self.root):
            self.attempt(self.store.delete_notes, set(chosen))
            self.refresh_notes()

    # ---- 進階設定 ----

    def _advanced_tab(self):
        tab = self._tab('進階設定')
        tab.columnconfigure(1, weight=1)
        settings = self.settings
        self.start_url = self._variable(settings['startUrl'])
        self.browser_path = self._variable(settings['browser'])
        self.interval = self._variable(str(settings['interval']))
        self.timeout = self._variable(str(settings['timeout']))
        self.stall = self._variable(str(settings['stall']))
        self.save_link = self._variable(settings['saveLink'], tk.BooleanVar)
        rows = (('Gemini 網址（可用 Gem）', self.start_url), ('瀏覽器位置（留白自動尋找）', self.browser_path), ('每次送出至少間隔（秒，10 以上）', self.interval), ('等待回答上限（分鐘）', self.timeout), ('思考超過幾秒沒有內容就停止重問（0 為不停止）', self.stall))
        for row, (label, variable) in enumerate(rows):
            ttk.Label(tab, text=label).grid(row=row, column=0, sticky='w', padx=(0, 10), pady=4)
            ttk.Entry(tab, textvariable=variable).grid(row=row, column=1, sticky='ew')
        ttk.Button(tab, text='選擇…', command=self.pick_browser).grid(row=1, column=2, padx=(6, 0))
        ttk.Checkbutton(tab, text='在筆記的「網址」加入 Gemini 對話連結', variable=self.save_link).grid(row=5, column=0, columnspan=2, sticky='w', pady=6)
        ttk.Label(tab, style='Hint.TLabel', text='Gemini 改版而找不到元素時，可修改下列 CSS 選擇器（每行一個，依序嘗試；留白使用預設）。').grid(row=6, column=0, columnspan=3, sticky='w', pady=(8, 4))
        self.selectors = {}
        for row, (key, label) in enumerate(SELECTOR_NAMES.items(), 7):
            ttk.Label(tab, text=label).grid(row=row, column=0, sticky='nw', pady=4)
            box = self._text(tab, 2, '\n'.join(settings['selectors'].get(key, [])))
            box.grid(row=row, column=1, columnspan=2, sticky='nsew', pady=3)
            tab.rowconfigure(row, weight=1)
            self.selectors[key] = box
        ttk.Button(tab, text='開啟資料夾（設定與筆記）', command=lambda: self.attempt(self.open_folder)).grid(row=14, column=0, sticky='w', pady=(6, 0))
        ttk.Button(tab, text='恢復進階設定的預設值', command=self.reset_advanced).grid(row=14, column=1, columnspan=2, sticky='e', pady=(6, 0))

    def open_folder(self):
        if sys.platform == 'win32':
            os.startfile(self.store.folder)
        else:
            subprocess.Popen(['open' if MAC else 'xdg-open', self.store.folder])

    def pick_browser(self):
        if path := filedialog.askopenfilename(parent=self.root, title='選擇 Chrome 或 Edge', **({'initialdir': '/Applications'} if MAC else {})):
            self.browser_path.set(path)

    def reset_advanced(self):
        if messagebox.askyesno(TITLE, '確定恢復進階設定的預設值？提示詞與主題不受影響。', parent=self.root):
            for variable, value in ((self.start_url, GEMINI_URL), (self.browser_path, ''), (self.interval, '20'), (self.timeout, '8'), (self.stall, '180')):
                variable.set(value)
            for key, box in self.selectors.items():
                self._set_text(box, '\n'.join(DEFAULT_SELECTORS[key]))
            self.save()

    def close(self):
        if self.runner.running and not messagebox.askyesno(TITLE, '還在執行中，確定要結束嗎？已完成的主題都已保存。', parent=self.root):
            return
        if not self.save() and not messagebox.askyesno(TITLE, '設定無法暫存，仍要結束嗎？', parent=self.root):
            return
        self.runner.stop()
        self.root.after_cancel(self.tick_job)
        self.root.destroy()


def main():
    if sys.platform == 'win32':
        import ctypes
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)  # 高解析度螢幕不模糊
        except (AttributeError, OSError):
            pass
    self_test = '--self-test' in sys.argv
    root = tk.Tk()
    # 占用固定連接埠，避免同時開啟兩份而互相覆寫資料。
    guard = socket.socket()
    try:
        guard.bind(('127.0.0.1', 47631))
        if self_test:
            import tempfile
            folder = Path(tempfile.mkdtemp())
        else:
            folder = data_folder()
        store = Store(folder)
    except (OSError, UserError) as error:
        root.withdraw()
        text = str(error) if isinstance(error, UserError) else f'無法啟動；本工具可能已經開啟。\n（{error}）'
        messagebox.showerror(TITLE, text)
        sys.exit(1)
    App(root, store, Runner(store, Browser(folder / 'browser')))
    if self_test:  # 建置後確認執行檔能開啟視窗
        root.after(1500, root.destroy)
    root.mainloop()


if __name__ == '__main__':
    main()
