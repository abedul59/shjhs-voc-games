"""python -m unittest；瀏覽器測試使用模擬的 Gemini 網頁，可用 TEST_BROWSER 指定瀏覽器。"""
import html
import io
import re
import json
import os
import shutil
import subprocess
import tempfile
import threading
import time
import tkinter as tk
import unittest
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import app
from browser import Browser, find_browser
from exporter import export_json, export_name, export_rows, export_zip, to_markdown
from law import LAWS, outline_topics, parse_outline, read_outline
from notes import FIELDS, NO_TOOL, Store, UserError, fill_prompt, new_note, parse_quiz, parse_topics, preview_parts, with_end_mark
from runner import Runner, choose_option

HERE = Path(__file__).parent
GOOD = '[{"question_text":"題","opt_a":"甲","opt_b":"乙","answer":"(b)",}]'


class NotesTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.folder, True)

    def test_quiz(self):
        self.assertEqual(parse_quiz([GOOD], '')[0]['answer'], 'B')
        self.assertEqual(len(parse_quiz([], f'以下是題目：{GOOD}。')), 1)
        for bad in ('沒有題目', '[]', '[1]', '[{"question', '[{"question_text":"題","answer":"A"}]', '[{"question_text":"題","opt_a":"甲","opt_b":"乙","answer":"C"}]'):
            with self.subTest(bad), self.assertRaises(UserError):
                parse_quiz([bad], bad)

    def test_topics_and_prompt(self):
        topics = parse_topics('# 註解\r\n第 1 講｜重點\r\n\r\n第 2 講 | 甲｜乙\n第 3 講')
        self.assertEqual(topics, [('第 1 講', '重點'), ('第 2 講', '甲｜乙'), ('第 3 講', '')])
        self.assertEqual(fill_prompt('{{科目}}\n\n{{補充}}\n\n{{主題}}', '民法', topics[2]), '民法\n\n第 3 講')
        for bad in ('甲\n甲', '｜補充'):
            with self.assertRaises(UserError):
                parse_topics(bad)

    def test_end_mark_is_added_once(self):
        self.assertEqual(with_end_mark('繼續，講完回覆【完】'), '繼續，講完回覆【完】')
        self.assertIn('只回覆【完】', with_end_mark('還有要補充的嗎？'))
        self.assertEqual(with_end_mark(' '), ' ')

    def test_store(self):
        store = Store(self.folder)
        for summary in ('舊', '新'):
            store.save_note({**new_note('民法', '第 1 講'), 'summary': summary})
        settings = store.settings
        settings['subject'] = '尚未填完'
        store.save_draft(settings)
        store = Store(self.folder)
        self.assertEqual([note['summary'] for note in store.notes], ['新'])
        self.assertEqual(store.settings['subject'], '尚未填完')
        store.delete_notes({store.notes[0]['id']})
        self.assertEqual(store.notes, [])

    def test_only_gemini(self):
        store = Store(self.folder)
        for address in ('http://gemini.google.com/app', 'https://gemini.google.com.example.com/', 'https://example.com/', 'https://a@gemini.google.com/'):
            settings = store.settings
            settings['startUrl'] = address
            store.save_draft(settings)
            with self.subTest(address), self.assertRaises(UserError):
                store.checked_settings()

    def test_export_rejects_mixed_subjects(self):
        for notes in ([], [new_note('民法', '一'), new_note('刑法', '一')]):
            with self.assertRaises(UserError):
                export_rows(notes)

    def test_export_name(self):
        rows = export_rows([new_note('民法', topic) for topic in ('扶養', '監護')])
        self.assertEqual((export_name(rows[:1]), export_name(rows)), ('扶養', '扶養等2講'))
        self.assertEqual(export_name([{'topic': '第 1 講：A/B?.'}]), '第 1 講：A_B_')

    def test_choose_option(self):
        self.assertEqual(choose_option(['請深入說明', '是']), '是')
        self.assertEqual(choose_option(['開始測驗', '什麼是監護', '請完整比較兩者差異']), '請完整比較兩者差異')
        self.assertEqual(choose_option(['開始測驗', '什麼是監護', '請完整比較兩者差異'], {'請完整比較兩者差異'}), '什麼是監護')
        self.assertIsNone(choose_option(['開始進行選擇題測驗', '先這樣就好', 'A. 有效', '否']))

    def test_export_is_verbatim(self):
        """三種檔案的內容都必須與擷取的原文一致，並能由網站匯入。"""
        source = ('<p>立法目的 *不是粗體* &lt;b&gt; 1_000 | 甲</p><h1>一、監護 🛡️</h1><h2>（一）要件</h2><p><b>重點：</b>第 1098 條<br>第二行</p>'
                  '<ol><li><p>甲</p><ul><li>子項 <b>粗</b></li></ul></li><li>乙</li></ol><h3>1. 細目</h3>'
                  '<table><thead><tr><td>項目</td><td>生活實例</td></tr></thead><tbody><tr><td>A|B</td><td><p>一</p><p>二</p></td></tr></tbody></table>'
                  '<table><tr><td colspan="2">合併</td></tr><tr><td>左</td><td>右</td></tr></table><blockquote><p>💡 補充說明</p></blockquote><p>1. 不是清單</p><pre>x\n  y</pre>')
        question = {'question_text': '1. 何者正確？', 'opt_a': '甲', 'opt_b': '乙', 'opt_c': '丙', 'opt_d': '丁', 'answer': 'C', 'exp_a_text': '錯在 A', 'exp_c_text': '第 1 條', 'exam_year': ''}
        notes = [{**new_note('民法', topic), 'introduction': '簡介', 'summary': source, 'personal_notes': ['<p>我的筆記</p>'], 'quiz_questions': [question] * 2} for topic in ('第 1 講 監護', '第 2 講 輔助')]
        archive = zipfile.ZipFile(io.BytesIO(export_zip(export_rows(notes))))
        self.assertEqual(archive.namelist(), ['complete.json', 'course_notes.csv', 'notes.md'])
        row = json.loads(archive.read('complete.json'))['course_notes'][0]
        self.assertEqual(json.loads(row['personal_notes']), ['<p>我的筆記</p>'])
        self.assertEqual(row['summary'], source.replace('h3>', 'h5>').replace('h2>', 'h4>').replace('h1>', 'h3>'))
        self.assertIn('- 子項 **粗**', to_markdown(source))
        root = HERE.parent.parent
        if not (root / 'node_modules/papaparse').exists():
            self.skipTest('未安裝網站套件，略過匯入檢查')
        script = """import { parseCustomNotes } from './utils/customNoteImport.js';
            let text = ''; for await (const part of process.stdin) text += part;
            const files = JSON.parse(text);
            console.log(JSON.stringify(Object.entries(files).map(([name, data]) => parseCustomNotes(name, data))));"""
        files = {name: archive.read(name).decode() for name in archive.namelist()}
        result = subprocess.run(['node', '--input-type=module', '-e', script], cwd=root, input=json.dumps(files), capture_output=True, encoding='utf-8', check=True)

        def plain(text):
            return re.sub(r'\s+', '', html.unescape(re.sub(r'<[^>]+>', '', text)))
        for name, parsed in zip(files, json.loads(result.stdout)):
            with self.subTest(name):
                self.assertEqual([len(note['quiz_questions']) for note in parsed['notes']], [2, 2])
                self.assertEqual(parsed['notes'][1]['quiz_questions'][0]['answer'], 'C')
                self.assertEqual(parsed['notes'][1]['quiz_questions'][0]['exp_c_text'], '第 1 條')
                self.assertEqual(parsed['notes'][0]['introduction'], '簡介')
                summary = parsed['notes'][0]['summary']
                self.assertTrue(plain(summary).startswith(plain(source)), (summary, files['notes.md']))
                self.assertEqual((summary.count('<table'), summary.count('<h3'), summary.count('<li')), (2, 1 + (name == 'notes.md'), 3), summary)

    def test_preview(self):
        text = ''.join(part for part, _ in preview_parts('<h2>標題</h2><p>內<b>容</b></p><ol><li><p>甲</p><ul><li>子</li></ul></li><li>乙</li></ol><table><tr><td>一</td><td><p>二</p></td></tr></table>'))
        self.assertEqual(text, '標題\n內容\n1. 甲\n　• 子\n2. 乙\n一　│　二\n')


class BrowserTest(unittest.TestCase):
    def test_mac_application_folder(self):
        with tempfile.TemporaryDirectory() as folder:
            program = Path(folder) / 'Google Chrome.app/Contents/MacOS/Google Chrome'
            program.parent.mkdir(parents=True)
            program.touch()
            self.assertEqual(find_browser(str(Path(folder) / 'Google Chrome.app')), str(program))
            with self.assertRaises(UserError):
                find_browser(str(Path(folder) / 'Other.app'))


class LawTest(unittest.TestCase):
    def test_outline_becomes_topics(self):
        law = '刑事訴訟法'
        parts, chapters, sections = (read_outline(LAWS[law], law, level)[0] for level in range(3))
        self.assertEqual((len(parts), len(chapters), len(sections)), (12, 30, 36))
        self.assertEqual(parts[0][0], '第一編 總則')
        self.assertIn('第八章之一 限制出境、出海', parts[0][1])
        self.assertEqual(parts[-1], ('第九編 附帶民事訴訟', '條文範圍：刑事訴訟法第 487 條起，到最後一條'))
        self.assertEqual(chapters[7], ('第一編 總則－第八章 被告之傳喚及拘提', '條文範圍：刑事訴訟法第 71 條起，第 93-2 條之前（含增訂條號）'))
        self.assertIn('第二編 第一審－第一章 公訴－第三節 審判', [title for title, _ in sections])
        # 每一批都可直接作為主題清單，名稱不重複。
        for topics in (parts, chapters, sections):
            self.assertEqual(parse_topics('\n'.join('｜'.join(topic) for topic in topics)), topics)

    def test_outline_copied_from_website(self):
        text = '編章節\n第 一 編 總則 § 1\n　　第 八 章之一 限制出境、出海 § 93-2\n第 二 編 （刪除） § 100\n第 三 編 第一審 § 228\n 第 十 一 章 之 後 § 230'
        entries, unknown = parse_outline(text)
        self.assertEqual(unknown, ['編章節'])
        self.assertEqual([entry['label'] for entry in entries], ['第一編', '第八章之一', '第二編', '第三編', '第十一章'])
        topics = outline_topics(entries, '某法', 1)
        self.assertEqual([title for title, _ in topics], ['第一編 總則（前段條文）', '第一編 總則－第八章之一 限制出境、出海', '第三編 第一審（前段條文）', '第三編 第一審－第十一章 之 後'])
        self.assertEqual(len(parse_outline('第 一 編 總則 § 1 第 一 章 法例 § 1 第 二 章 管轄 § 4')[0]), 3)
        with self.assertRaises(UserError):
            read_outline('隨便的文字', '某法', 1)


class AppTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.folder, True)

    def open(self):
        store = Store(self.folder)
        root = tk.Tk()
        window = app.App(root, store, Runner(store, Browser(Path(self.folder) / 'browser')))
        root.update()
        return window

    def test_outline_window_fills_topics(self):
        window = self.open()
        window.open_outline()
        window.outline['level'].set(0)
        window.outline['show']()
        window.root.update()
        self.assertEqual(window.outline['list'].size(), 12)
        window.outline['list'].selection_clear(1, 'end')
        window.outline['add'](False)
        self.assertEqual(window.subject.get(), '刑事訴訟法')
        window.open_outline()
        window.outline['law'].set('某法')
        source = window.outline['source']
        window.root.clipboard_clear()
        window.root.clipboard_append('第 一 章 總則 § 1\n第 二 章 罰則 § 9')
        source.tag_add('sel', '1.0', 'end')
        source.delete('1.0', 'end')
        source.event_generate('<<Paste>>')
        window.root.update()
        self.assertEqual(window.outline['list'].size(), 2)
        window.outline['add'](False)
        self.assertEqual([title for title, _ in parse_topics(window.topics.get('1.0', 'end-1c'))], ['第一編 總則', '第一章 總則', '第二章 罰則'])
        window.open_outline()
        with mock.patch.object(app.messagebox, 'askyesno', return_value=True):
            window.outline['add'](True)
        self.assertEqual(len(parse_topics(window.topics.get('1.0', 'end-1c'))), 30)
        window.root.destroy()

    def test_prompts_are_remembered(self):
        window = self.open()
        window.subject.set('民法')
        window.topics.insert('1.0', '第 1 講')
        window.scope.insert('1.0', '大綱')
        window.thinking.set('高')
        window.model.set('思考程度')
        window.set_models(['自動', '全天候貼心協助（4 Hydrogen）'])
        self.assertEqual(window.model.get(), app.SAME_MODEL)
        window.model.set('全天候貼心協助')
        window.set_models(['自動', '全天候貼心協助（4 Hydrogen）'])
        self.assertEqual(window.model.get(), '全天候貼心協助（4 Hydrogen）')
        window.prompt.delete('1.0', 'end')
        window.prompt.insert('1.0', '我的提示詞\n第二行')
        window.add_step()
        window.step_name.set('第四步')
        window.step_field.set(FIELDS['personal_notes'])
        window.prompt.insert('1.0', '新步驟內容')
        window.repeat.set('4')
        window.move_step(-1)
        with mock.patch.object(app.simpledialog, 'askstring', return_value='物權用'):
            window.save_library()
        # 編輯後不需要按儲存，稍候即自動暫存。
        window.prompt.insert('end', '（修改）')
        for _ in range(15):
            time.sleep(0.1)
            window.root.update()
        saved = Store(self.folder).settings
        self.assertEqual([step['name'] for step in saved['steps']], ['講義', '簡介', '第四步', '隨堂測驗'])
        self.assertEqual((saved['thinking'], saved['model']), ('高', '全天候貼心協助（4 Hydrogen）'))
        self.assertEqual((saved['scope'], bool(saved['steps'][0]['check'])), ('大綱', True))
        self.assertEqual(saved['steps'][0]['prompt'], '我的提示詞\n第二行')
        self.assertEqual((saved['steps'][2]['prompt'], saved['steps'][2]['field']), ('新步驟內容（修改）', 'personal_notes'))
        self.assertEqual([step['repeat'] for step in saved['steps']], [40, 0, 4, 0])
        window.close()

        window = self.open()
        self.assertEqual((window.subject.get(), window.topics.get('1.0', 'end-1c'), window.prompt.get('1.0', 'end-1c')), ('民法', '第 1 講', '我的提示詞\n第二行'))
        with mock.patch.object(app.messagebox, 'askyesno', return_value=True):
            window.load_example()
            self.assertNotIn('我的提示詞', window.prompt.get('1.0', 'end'))
            window.library_name.set('物權用')
            window.load_library()
            self.assertEqual(window.prompt.get('1.0', 'end-1c'), '我的提示詞\n第二行')
            self.assertEqual(window.steps[2]['prompt'], '新步驟內容')
            for _ in range(5):
                window.remove_step()
            self.assertEqual([step['prompt'] for step in window.steps], [''])
            window.library_name.set('物權用')
            window.delete_library()
        self.assertEqual(Store(self.folder).settings['library'], {})
        with mock.patch.object(app.messagebox, 'showwarning') as warning:
            window.attempt(window.start)
            self.assertIn('沒有填寫提示詞', warning.call_args[0][1])
        window.close()

    def test_accounts_keep_their_own_models(self):
        window = self.open()
        window.set_models(['自動', 'Pro 模型'])
        window.model.set('Pro 模型')
        window.thinking.set('高')
        with mock.patch.object(app.simpledialog, 'askstring', return_value='免費帳號'):
            window.add_account()
        self.assertEqual((window.account['name'], window.model.get(), window.thinking.get(), window.model_box['values']), ('免費帳號', app.SAME_MODEL, app.SAME_THINKING, (app.SAME_MODEL,)))
        window.set_models(['自動'])
        with mock.patch.object(app.simpledialog, 'askstring', return_value='帳號 1'), mock.patch.object(app.messagebox, 'showwarning') as warning:
            window.add_account()
            warning.assert_called_once()
        folder = Path(self.folder) / window.account['folder']
        folder.mkdir()
        window.close()

        window = self.open()
        self.assertEqual((window.account['name'], window.account_box['values'], window.settings['modelList']), ('免費帳號', ('帳號 1', '免費帳號'), ['自動']))
        window.runner.models = ['自動', '新模型']  # 尚未取用的清單屬於原本的帳號
        window.account_name.set('帳號 1')
        window.choose_account()
        self.assertEqual((window.model.get(), window.thinking.get(), window.settings['modelList']), ('Pro 模型', '高', ['自動', 'Pro 模型']))
        window.account_name.set('免費帳號')
        window.choose_account()
        self.assertEqual(window.settings['modelList'], ['自動', '新模型'])
        with mock.patch.object(app.messagebox, 'askyesno', return_value=True), mock.patch.object(app.messagebox, 'showinfo') as info:
            window.delete_account()
            for _ in range(50):
                if not window.runner.running:
                    break
                time.sleep(0.1)
            self.assertFalse(folder.exists())
            window.delete_account()
            info.assert_called_once()
        self.assertEqual([account['name'] for account in Store(self.folder).settings['accounts']], ['帳號 1'])
        window.close()

    def test_old_settings_become_first_account(self):
        (Path(self.folder) / 'settings.json').write_text(json.dumps({'model': '舊模型', 'modelList': ['舊模型']}), 'utf-8')
        window = self.open()
        window.save()
        self.assertEqual((window.account['folder'], window.account['model'], window.account['modelList']), ('browser', '舊模型', ['舊模型']))
        window.close()

    def test_results(self):
        store = Store(self.folder)
        for topic in ('一', '二'):
            store.save_note({**new_note('民法', topic), 'summary': f'<h2>標題{topic}</h2>'})
        window = self.open()
        self.assertEqual(len(window.tree.get_children()), 2)
        path = Path(self.folder) / 'out.zip'
        window.tabs.select(3)  # Mac 不會對尚未顯示的元件送出選取事件
        window.root.update()
        window.tree.selection_set(window.tree.get_children()[1])
        for _ in range(30):
            window.root.update()
            if '標題二' in window.preview.get('1.0', 'end'):
                break
            time.sleep(0.1)
        self.assertIn('標題二', window.preview.get('1.0', 'end'))
        with mock.patch.object(app.filedialog, 'asksaveasfilename', return_value=str(path)) as dialog, mock.patch.object(app.messagebox, 'showinfo'):
            window.export()
        self.assertEqual(dialog.call_args.kwargs['initialfile'], '二.zip')
        self.assertEqual(Store(self.folder).export_folder(), Path(self.folder))
        self.assertEqual([row['topic'] for row in json.loads(zipfile.ZipFile(path).read('complete.json'))['course_notes']], ['二'])
        with mock.patch.object(app.messagebox, 'askyesno', return_value=True):
            window.delete_notes()
        self.assertEqual([note['topic'] for note in window.store.notes], ['一'])
        window.close()


class Site(BaseHTTPRequestHandler):
    def do_GET(self):
        body = self.server.page.encode()
        if self.server.signed_out:
            body = '<meta charset="utf-8"><a href="https://accounts.google.com/ServiceLogin">登入</a>'.encode()
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        # 與 Gemini 相同，禁止直接指定 innerHTML。
        self.send_header('Content-Security-Policy', "require-trusted-types-for 'script'; script-src 'nonce-t'")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *_):
        pass


class CaptureTest(unittest.TestCase):
    def setUp(self):
        try:
            path = find_browser(os.environ.get('TEST_BROWSER', ''))
        except UserError as error:
            self.skipTest(str(error))
        self.folder = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.folder, True)
        self.site = ThreadingHTTPServer(('127.0.0.1', 0), Site)
        self.site.page = (HERE / 'testdata/gemini.html').read_text('utf-8')
        self.site.signed_out = False
        threading.Thread(target=self.site.serve_forever, daemon=True).start()
        self.addCleanup(self.site.server_close)
        self.addCleanup(self.site.shutdown)
        self.store = Store(self.folder, allowed=lambda _: True)
        settings = self.store.settings
        settings.update(rest=0, exportFolder=self.folder, subject='民法物權', model='日常任務（Helium）', thinking='高', scope='範圍大綱', startUrl=f'http://127.0.0.1:{self.site.server_port}/app', browser=path)
        self.store.save_draft(settings)
        self.browser = Browser(Path(self.folder) / 'browser', ['--headless=new', '--no-sandbox'])
        self.addCleanup(self.browser.close)
        self.log = []
        self.runner = Runner(self.store, self.browser, self.log.append)
        self.runner.poll, self.runner.settle, self.runner.no_answer = 0.1, 0.7, 3
        self.runner.retry_wait = 0.2
        self.runner.gap = lambda _: 0

    def start(self, topics):
        settings = self.store.settings
        settings['topics'] = topics
        self.store.save_draft(settings)
        return self.runner.background(self.runner.process, *self.runner.prepare(True))

    def run_topics(self, topics):
        thread = self.start(topics)
        thread.join(120)
        self.assertFalse(thread.is_alive())
        return '\n'.join(self.log)

    def test_capture_and_export(self):
        log = self.run_topics('第 1 講 登記｜重點\n第 2 講 壞掉')
        self.assertNotIn('請在 Gemini 視窗確認', log)
        notes = self.store.notes
        self.assertEqual(len(notes), 2, log)
        self.assertTrue(notes[0]['summary'].startswith(
            '<h2>核心概念</h2><p>第 758 條 <b>登記生效</b> &lt;b&gt;不是標籤&lt;/b&gt; <a href="https://law.moj.gov.tw/">民法</a></p>'
            '<table><thead><tr><td>學說</td><td>內容</td></tr></thead><tbody><tr><td>甲說</td><td>肯定</td></tr></tbody></table>'
            '<ul><li><p>要件一</p></li></ul><code>a+b</code><p>Helium／思考高／引導式</p><p>第 2 單元</p><p>第 3 單元</p><p>補充單元</p>'), notes[0]['summary'])
        self.assertEqual((notes[0]['introduction'], len(notes[0]['quiz_questions']), notes[0]['warnings']), ('這是簡介。', 2, []))
        self.assertTrue(notes[1]['summary'] and notes[1]['warnings'] and not notes[1]['quiz_questions'])

        with self.assertRaisesRegex(UserError, '都已完成'):
            self.runner.prepare(True)
        self.runner.background(self.runner.capture_current, '第 1 講 登記', 'personal_notes').join(20)
        notes = self.store.notes
        self.assertEqual((len(notes), len(notes[0]['personal_notes'])), (2, 1))

        # 整個對話：講義、接續、檢查、簡介與測驗的每一則回答。
        self.runner.background(self.runner.capture_current, '整個對話', 'summary', True).join(20)
        whole = self.store.find('民法物權', '整個對話')
        self.assertTrue(whole['summary'].startswith('<h2>核心概念</h2>') and '<hr><p>第 2 單元</p><hr>' in whole['summary'] and '這是簡介' in whole['summary'], self.log)

        root = HERE.parent.parent
        if not (root / 'node_modules/papaparse').exists():
            self.skipTest('未安裝網站套件，略過匯入檢查')
        script = """import { parseCustomNotes } from './utils/customNoteImport.js';
            let text = ''; for await (const part of process.stdin) text += part;
            console.log(JSON.stringify(parseCustomNotes('notes.json', text)));"""
        result = subprocess.run(['node', '--input-type=module', '-e', script], cwd=root, input=export_json(export_rows(notes)), capture_output=True, encoding='utf-8', check=True)
        parsed = json.loads(result.stdout)
        first = parsed['notes'][0]
        self.assertEqual((len(parsed['notes']), parsed['warnings'], first['topic'], len(first['quiz_questions'])), (2, [], '第 1 講 登記', 2))
        self.assertIn('<table><thead><tr><td>學說</td>', first['summary'])
        self.assertIn('/app/chat', first['associated_urls'])

    def change(self, **values):
        settings = self.store.settings
        settings.update(values)
        self.store.save_draft(settings)

    def test_models_and_missing_choices(self):
        self.runner.background(self.runner.read_models).join(20)
        self.assertEqual(self.runner.models, ['自動（根據需求調整回覆）', '全天候貼心協助（4 Hydrogen）', '日常任務（Helium）'], self.log)
        self.assertIn('無法使用：深入分析（Neon）', '\n'.join(self.log))
        self.change(model='深入分析')
        self.assertIn('目前方案無法使用模型', self.run_topics('第 1 講'))
        self.change(model='不存在')
        self.assertIn('模型選單中沒有「不存在」', self.run_topics('第 1 講'))
        self.assertEqual(self.store.notes, [])
        # 不選模型與工具；接續次數不足時保留警告。
        self.runner.background(self.runner.diagnose).join(40)
        text = next(Path(self.folder).glob('診斷_*.txt')).read_text('utf-8')
        for word in ('全天候貼心協助', '詳盡', '引導式學習', '麥克風'):
            self.assertIn(word, text)
        steps = self.store.settings['steps'][:1]
        steps[0]['repeat'] = 1
        self.change(model='', thinking='', tool=NO_TOOL, steps=steps)
        self.run_topics('第 1 講')
        note = self.store.notes[0]
        self.assertTrue(note['summary'].endswith('<p>Hydrogen／思考低／一般</p><p>第 2 單元</p>'), note['summary'])
        self.assertIn('可能還沒講完', note['warnings'][0])

    def test_models_taken_by_window_while_reading(self):
        """畫面執行緒隨時會取走並清空模型清單，讀取過程不可再依賴它。"""
        class Taken(Runner):
            taken = []
            models = property(lambda self: None, lambda self, value: value is not None and self.taken.append(value))
        self.runner.__class__ = Taken
        self.runner.background(self.runner.read_models).join(20)
        log = '\n'.join(self.log)
        self.assertEqual(len(Taken.taken[0]), 3, log)
        self.assertIn('可選擇的模型：自動（根據需求調整回覆）、', log)
        self.assertNotIn('未預期', log)

    def test_model_button_appears_late(self):
        """換新對話後，輸入框先載入，模型按鈕較慢才出現。"""
        page = self.site.page
        self.site.page = page.replace('<button id="model"', '<button id="model" style="display:none"').replace('<script nonce="t">', '<script nonce="t">setTimeout(() => { document.querySelector("#model").style.display = ""; }, 6000);')
        self.assertNotEqual(self.site.page, page)
        log = self.run_topics('第 1 講')
        self.assertIn('全部完成', log)
        self.assertNotIn('無法開啟模型選單', log)

    def test_menu_failure_saves_what_appeared(self):
        self.site.page = self.site.page.replace("'思考程度'", "'別的選單'").replace("'更多模型'", "'別的項目'").replace("'check'", "'dot'")
        self.assertIn('無法開啟模型選單', self.run_topics('第 1 講'))
        text = next(Path(self.folder).glob('診斷_*.txt')).read_text('utf-8')
        self.assertIn('後 =====', text)
        self.assertIn('別的選單', text)

    def test_switching_accounts_uses_separate_logins(self):
        self.runner.background(self.runner.read_models).join(20)
        first = self.browser.profile
        self.assertIn('目前登入：stu…01@example.com', self.log)
        self.change(account='browser-ab12')
        self.runner.background(self.runner.read_models).join(30)
        self.assertEqual(self.browser.profile, Path(self.folder) / 'browser-ab12', self.log)
        self.assertTrue(self.browser.port())
        self.assertEqual(Browser(first).port(), 0)  # 原帳號的視窗已關閉
        self.assertIn('同一個 Google 帳號', '\n'.join(self.log))
        self.change(account='browser')
        self.runner.background(self.runner.forget_account, 'browser-ab12').join(30)
        self.assertFalse((Path(self.folder) / 'browser-ab12').exists(), self.log)
        self.runner.background(self.runner.forget_account, '../x').join(10)
        self.assertIn('名稱不正確', self.log[-1])
        self.assertIn('完成', self.run_topics('第 1 講'))
        self.assertEqual(self.browser.profile, first)

    def test_yes_is_pressed_before_follow_up(self):
        self.runner.no_reaction = 1.5
        steps = self.store.settings['steps'][:1]
        steps[0].update(prompt='{{主題}}', repeat=3, check='')
        self.runner.max_presses = 2
        self.change(steps=steps, model='', thinking='')
        self.run_topics('提供建議\n提供建議但沒反應')
        first, second = self.store.notes
        # 連續按「是」達上限後，改送接續提示詞。
        self.assertTrue(first['summary'].endswith('<p>按是取得的內容</p><p>按是取得的內容</p><p>第 2 單元</p>'), (first['summary'], self.log))
        self.assertTrue(second['summary'].endswith('引導式</p><p>第 2 單元</p><p>第 3 單元</p>'), (second['summary'], self.log))
        self.change(pressYes=False)
        self.store.delete_notes({first['id']})
        self.run_topics('提供建議')
        self.assertNotIn('按是', self.store.find('民法物權', '提供建議')['summary'])

    def test_quiz_panel_is_answered(self):
        steps = self.store.settings['steps'][:1]
        steps[0].update(prompt='{{主題}}', repeat=2, follow='出現測驗，請繼續', check='')
        self.change(steps=steps, model='', thinking='')
        self.runner.quiz_wait, self.runner.quiz_reveal = 0.1, 3
        log = self.run_topics('第 1 講')
        note = self.store.notes[0]
        # 第二次出現相同題目時不重複保存。
        self.assertEqual([(q['question_text'], q['opt_c'], q['answer'], q['exp_a_text'], q['exp_b_text'], q['exp_c_text']) for q in note['quiz_questions']],
                         [('甲入監，何人為監護人？', '戊', 'A', '理由A', '', ''), ('何者有效？', '清償稅捐', 'C', '理由A', '', '理由C')], log)
        self.assertTrue(note['summary'].startswith('<h2>核心概念</h2>'))
        self.assertIn('<h2>測驗重點分析</h2><ul><li>第 1096 條消極資格</li></ul>', note['summary'])
        self.assertNotIn('繼續學習', note['summary'])
        self.assertEqual(note['summary'].count('核心概念'), 1)

    def test_question_option_is_pressed(self):
        steps = self.store.settings['steps'][:1]
        steps[0].update(prompt='{{主題}}', repeat=2, check='')
        self.change(steps=steps, model='', thinking='')
        log = self.run_topics('問題選項')
        self.assertTrue(self.store.notes[0]['summary'].endswith('<p>選項取得的內容</p><p>第 2 單元</p>'), (self.store.notes[0]['summary'], log))

    def test_refusal_continues_in_new_chat(self):
        steps = self.store.settings['steps'][:1]
        steps[0].update(repeat=1, follow='會拒答，請繼續', check='')
        self.change(steps=steps, model='', thinking='')
        self.run_topics('第 1 講')
        note = self.store.notes[0]
        self.assertNotIn('語言模型', note['summary'])
        self.assertTrue(note['summary'].endswith('<p>新對話接續：有進度，有結束說明</p><p>引導式</p>'), (note['summary'], self.log))

    def test_quiz_refused_by_guided_learning(self):
        steps = self.store.settings['steps']
        steps = [{**steps[0], 'repeat': 0}, {**steps[2], 'prompt': '拒絕出題\n' + steps[2]['prompt']}]
        self.change(steps=steps, model='', thinking='')
        log = self.run_topics('第 1 講')
        self.assertIn('改用一般對話並附上講義', log)
        note = self.store.notes[0]
        self.assertEqual((len(note['quiz_questions']), note['warnings'], note['partial']), (2, [], False), log)

    def test_endless_thinking_is_stopped(self):
        steps = self.store.settings['steps'][:1]
        steps[0].update(repeat=1, follow='會卡住，請繼續', check='')
        self.change(steps=steps, model='', thinking='', stall=2)
        log = self.run_topics('第 1 講')
        self.assertIn('思考超過 2 秒仍沒有任何內容，已停止', log)
        self.assertTrue(self.store.notes[0]['summary'].endswith('<p>新對話接續：有進度，有結束說明</p><p>引導式</p>'), log)

    def test_refusal_falls_back_to_simple_request(self):
        steps = self.store.settings['steps'][:1]
        steps[0].update(prompt='{{主題}}要求太多', repeat=1, follow='請繼續', check='')
        self.change(steps=steps, model='', thinking='')
        log = self.run_topics('第 1 講')
        self.assertIn('改用簡單的學習請求', log)
        self.assertTrue(self.store.notes[0]['summary'].startswith('<h2>核心概念</h2>') and self.store.notes[0]['summary'].endswith('<p>第 2 單元</p>'), (self.store.notes[0]['summary'], log))

    def test_refusal_never_becomes_content(self):
        self.runner.new_chats = 1
        self.change(model='', thinking='')
        self.assertIn('一直無法回答', self.run_topics('永遠拒答'))
        self.assertEqual(self.store.notes, [])

    def test_unconfirmed_tool_pauses(self):
        """按下後沒有任何變化時，不可用錯誤的模式送出提示。"""
        page = (HERE / 'testdata/gemini.html').read_text('utf-8').replace("guided = true; $('#chip')", "return close(); $('#chip')")
        self.site.page = page
        self.assertIn('無法確認是否已選擇「引導式學習」', self.run_topics('第 1 講'))
        self.assertEqual(self.store.notes, [])

    def test_interrupted_topic_is_redone(self):
        steps = self.store.settings['steps'][:1]
        steps[0]['follow'] = '達到上限'
        self.change(steps=steps)
        self.assertRegex(self.run_topics('第 1 講'), '已暫停.*用量上限')
        self.assertTrue(self.store.notes[0]['partial'] and self.store.notes[0]['summary'])
        steps[0]['follow'] = '請繼續'
        self.change(steps=steps)
        self.assertIn('全部完成', self.run_topics('第 1 講'))
        self.assertEqual((len(self.store.notes), self.store.notes[0]['partial'], self.store.notes[0]['warnings']), (1, False, []))

    def test_pause_on_limit(self):
        log = self.run_topics('第 1 講\n達到上限\n第 3 講')
        self.assertEqual(len(self.store.notes), 1)
        self.assertRegex(log, '已暫停.*用量上限')

    def test_rests_between_topics(self):
        self.change(rest=4, steps=[{**self.store.settings['steps'][0], 'prompt': '{{主題}}', 'repeat': 0, 'check': ''}])
        started = time.monotonic()
        log = self.run_topics('第 1 講\n第 2 講')
        self.assertIn('全部完成，共 2 講', log)
        self.assertEqual(log.count('休息 4 秒'), 1)  # 只在兩個主題之間，最後不再等待
        self.assertLess(log.index('完成「第 1 講」'), log.index('休息 4 秒後開始「第 2 講」'))
        self.assertGreater(time.monotonic() - started, 4)
        # 休息時按「停止」立即生效，已完成的筆記保留。
        self.change(rest=3600)
        self.log.clear()
        thread = self.start('第 3 講\n第 4 講')
        for _ in range(300):
            if any('休息 3600 秒' in line for line in self.log):
                break
            time.sleep(0.1)
        self.runner.stop()
        thread.join(10)
        self.assertFalse(thread.is_alive())
        self.assertIn('第 3 講', [note['topic'] for note in self.store.notes])

    def test_login_is_a_plain_window(self):
        """登入視窗不可開啟自動操作；登入狀態要保留到自動操作的視窗。"""
        self.site.signed_out = True
        self.assertIn('尚未登入', self.run_topics('第 1 講'))
        commands, popen = [], subprocess.Popen
        with mock.patch('browser.subprocess.Popen', side_effect=lambda command, **options: commands.append(command) or popen(command, **options)):
            thread = self.runner.background(self.runner.login)
            for _ in range(100):
                if self.browser.login_open():
                    break
                time.sleep(0.1)
            time.sleep(1)
            self.assertFalse([option for option in commands[0] if 'remote-debugging' in option])
            self.assertEqual(self.browser.port(), 0)
            with self.assertRaisesRegex(UserError, '其他動作'):
                self.runner.background(self.runner.check)
            with self.assertRaisesRegex(UserError, '登入視窗還開著'):
                self.browser.open_page(self.store.settings['browser'], 'http://127.0.0.1/')
            self.browser.login.terminate()
            self.browser.login.wait(10)
            self.site.signed_out = False
            thread.join(40)
        self.assertEqual(len(self.runner.models), 3, self.log)
        self.assertFalse(thread.is_alive())
        self.site.signed_out = False
        time.sleep(1)
        self.assertIn('全部完成', self.run_topics('第 1 講'))

    def test_stop_and_closed_window(self):
        thread = self.start('第 1 講')
        time.sleep(3)
        self.runner.stop()
        thread.join(5)
        self.assertFalse(thread.is_alive())
        self.assertEqual(self.store.notes, [])
        self.browser.close()
        self.assertIn('全部完成', self.run_topics('第 1 講'))


if __name__ == '__main__':
    unittest.main()
