"""匯出壓縮檔：complete.json、course_notes.csv 與 notes.md。內容取自擷取的原文，不經 AI 改寫。"""
import csv
import html
import io
import json
import re
import zipfile
from html.parser import HTMLParser

from notes import UserError

FIELDS = ('subject', 'topic', 'introduction', 'summary', 'transcript', 'personal_notes', 'associated_urls', 'quiz_questions')
QUESTION_FIELDS = ('exam_year', 'question_text', 'opt_a', 'opt_b', 'opt_c', 'opt_d', 'answer', 'exp_a_text', 'exp_b_text', 'exp_c_text', 'exp_d_text')
BLOCKS = {'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'blockquote', 'pre', 'table', 'hr'}


def shift_headings(source):
    """標題整體往下移，讓最高層級為 h3（h1、h2 保留給科目與講次），層級關係不變。"""
    levels = [int(level) for level in re.findall(r'<h([1-6])>', source)]
    shift = max(0, 3 - min(levels, default=3))
    return re.sub(r'(</?h)([1-6])>', lambda match: f'{match[1]}{min(int(match[2]) + shift, 6)}>', source)


def export_rows(notes, save_link=True):
    if not notes:
        raise UserError('請先選取要匯出的筆記')
    if len({note['subject'] for note in notes}) > 1:
        raise UserError('一次只能匯出同一個科目')
    rows = []
    for note in notes:
        address = html.escape(note['url'])
        rows.append({
            'subject': note['subject'], 'topic': note['topic'], 'introduction': note['introduction'],
            'summary': shift_headings(note['summary']), 'transcript': shift_headings(note['transcript']),
            'personal_notes': json.dumps([shift_headings(text) for text in note['personal_notes']], ensure_ascii=False),
            'associated_urls': f'<p>Gemini 對話：<a href="{address}">{address}</a></p>' if save_link and address else '',
            'quiz_questions': [{key: question.get(key, '') for key in QUESTION_FIELDS} for question in note['quiz_questions']],
        })
    return rows


def export_name(rows):
    """以主題命名；去除 Windows 檔名不允許的字元。"""
    name = re.sub(r'[\\/:*?"<>|\x00-\x1f]', '_', rows[0]['topic'])[:80].strip(' .') or '筆記'
    return f'{name}等{len(rows)}講' if len(rows) > 1 else name


def export_json(rows):
    return json.dumps({'course_notes': rows}, ensure_ascii=False, indent=2)


def export_csv(rows):
    output = io.StringIO()
    writer = csv.DictWriter(output, FIELDS)
    writer.writeheader()
    for row in rows:
        writer.writerow({**row, 'quiz_questions': json.dumps(row['quiz_questions'], ensure_ascii=False)})
    return output.getvalue()


def export_zip(rows):
    output = io.BytesIO()
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as archive:
        archive.writestr('complete.json', export_json(rows))
        archive.writestr('course_notes.csv', '\ufeff' + export_csv(rows))  # Excel 需要 BOM 才能辨識中文
        archive.writestr('notes.md', export_markdown(rows))
    return output.getvalue()


# ---- Markdown ----

class _Tree(HTMLParser):
    """節點為 [標籤, 屬性, 子節點]；文字直接以字串表示。"""

    def __init__(self, source):
        super().__init__()
        self.stack = [['', {}, []]]
        self.feed(source)
        self.close()
        self.root = self.stack[0]

    def handle_starttag(self, tag, attrs):
        node = [tag, dict(attrs), []]
        self.stack[-1][2].append(node)
        if tag not in ('br', 'hr'):
            self.stack.append(node)

    def handle_endtag(self, tag):
        if any(node[0] == tag for node in self.stack[1:]):
            while self.stack.pop()[0] != tag:
                pass

    def handle_data(self, data):
        self.stack[-1][2].append(data)


def _html(node):
    if isinstance(node, str):
        return html.escape(node)
    tag, attrs, children = node
    if tag in ('br', 'hr'):
        return f'<{tag}>'
    text = ''.join(f' {key}="{html.escape(value or "")}"' for key, value in attrs.items())
    return f'<{tag}{text}>{"".join(map(_html, children))}</{tag}>'.replace('\n', '&#10;')


def _text(node):
    return node if isinstance(node, str) else ''.join(map(_text, node[2]))


def _escape(text):
    text = re.sub(r'([\\`*_\[\]<>|~])', r'\\\1', re.sub(r'\s*\n\s*', ' ', text))
    return re.sub(r'&(?=#?\w+;)', '&amp;', text)


def _inline(nodes, line_break='<br>'):
    result = ''
    for node in nodes:
        if isinstance(node, str):
            result += _escape(node)
            continue
        tag, attrs, children = node
        inner = _inline(children, line_break)
        lead, trail = inner[:len(inner) - len(inner.lstrip())], inner[len(inner.rstrip()):]
        body = inner.strip()
        if tag == 'br':
            result += line_break
        elif not body:
            result += inner
        elif tag in ('b', 'strong'):
            result += f'{lead}**{body}**{trail}'
        elif tag in ('i', 'em'):
            result += f'{lead}*{body}*{trail}'
        elif tag == 'code':
            code = _text(node)
            result += _html(node) if '`' in code or '\n' in code else f'`{code}`'
        elif tag == 'a' and attrs.get('href'):
            result += f'{lead}[{body}](<{attrs["href"]}>){trail}'
        elif tag in ('u', 's', 'del', 'sub', 'sup', 'mark'):
            result += f'{lead}<{tag}>{body}</{tag}>{trail}'
        else:
            result += inner
    return result


def _paragraph(nodes):
    # 段落開頭的符號不可被當成標題或清單。
    return re.sub(r'^(#{1,6}(?=\s)|[-+](?=\s)|\d+(?=[.)]\s))', lambda match: match[1] + '\\' if match[1].isdigit() else '\\' + match[1], _inline(nodes).strip())


def _table(node):
    rows = []

    def collect(item):
        for child in item[2]:
            if not isinstance(child, str):
                rows.append([cell for cell in child[2] if not isinstance(cell, str)]) if child[0] == 'tr' else collect(child)
    collect(node)
    cells = [cell for row in rows for cell in row]
    # Markdown 表格無法表示合併儲存格、清單與表格標題，這時保留 HTML。
    if not rows or re.search(r'<(?:ul|ol|pre|table|blockquote|caption|h\d)\b', ''.join(map(_html, node[2]))) or any({'colspan', 'rowspan'} & set(cell[1]) for cell in cells):
        return _html(node)
    width = max(map(len, rows))

    def line(row):
        texts = []
        for cell in row:
            parts = [child for child in cell[2] if not isinstance(child, str) and child[0] == 'p']
            texts.append('<br>'.join(_inline(part[2]).strip() for part in parts) if parts and len(parts) == len(cell[2]) else _inline(cell[2]).strip())
        return '| ' + ' | '.join(texts + [''] * (width - len(texts))) + ' |'
    return '\n'.join([line(rows[0]), '|' + ' --- |' * width, *map(line, rows[1:])])


def _blocks(nodes):
    """區塊元素逐一轉換；相鄰的行內內容合成一段。"""
    result, inline = [], []

    def flush():
        if text := _paragraph(inline):
            result.append(text)
        inline.clear()
    for node in nodes:
        tag = '' if isinstance(node, str) else node[0]
        if tag not in BLOCKS:
            inline.append(node)
            continue
        flush()
        children = node[2]
        if tag == 'hr':
            result.append('---')
        elif tag == 'p':
            result.append(_paragraph(children))
        elif tag[0] == 'h':
            result.append('#' * int(tag[1]) + ' ' + _inline(children, ' ').strip())
        elif tag == 'pre':
            code = _text(node).strip('\n')
            fence = '`' * max(3, *(len(mark) + 1 for mark in re.findall('`+', code)), 3)
            result.append(f'{fence}\n{code}\n{fence}')
        elif tag == 'table':
            result.append(_table(node))
        elif tag == 'blockquote':
            result.append('\n'.join(f'> {line}'.rstrip() for line in '\n\n'.join(_blocks(children)).split('\n')))
        else:
            number, items = int(node[1].get('start') or 1), []
            for item in children:
                if isinstance(item, str):
                    continue
                mark = '- ' if tag == 'ul' else f'{number}. '
                number += 1
                parts = _blocks(item[2])
                body = ''.join(('' if not index else '\n' if re.match(r'(?:- |\d+\. )', part) else '\n\n') + part for index, part in enumerate(parts))
                items.append(mark + body.replace('\n', '\n' + ' ' * len(mark)))
            result.append('\n'.join(re.sub(r'(?m)^ +$', '', item) for item in items))
    flush()
    return [text for text in result if text]


def to_markdown(source):
    return '\n\n'.join(_blocks(_Tree(source).root[2]))


def _one_line(text):
    return _escape(re.sub(r'\s+', ' ', text).strip())


def export_markdown(rows):
    parts = [f'# {_one_line(rows[0]["subject"])}']
    for row in rows:
        parts.append(f'## {_one_line(row["topic"])}')
        if row['introduction']:
            parts.append('> ' + _one_line(row['introduction']))
        parts.append(to_markdown(row['summary']))
        if row['transcript']:
            parts += ['### 逐字稿／補充', to_markdown(row['transcript'])]
        if personal := json.loads(row['personal_notes']):
            parts += ['### 個人筆記', *map(to_markdown, personal)]
        if row['associated_urls']:
            parts.append(to_markdown(row['associated_urls']))
        if row['quiz_questions']:
            parts.append('### 隨堂測驗')
        for number, question in enumerate(row['quiz_questions'], 1):
            stem = re.sub(r'^\s*\d+\s*[.．、)）]\s*', '', question['question_text'])
            options = [f'- ({letter}) {_one_line(question[f"opt_{letter.lower()}"])}' for letter in 'ABCD' if question[f'opt_{letter.lower()}']]
            reasons = [f'- 解析({letter})：{_one_line(question[f"exp_{letter.lower()}_text"])}' for letter in 'ABCD' if question[f'exp_{letter.lower()}_text']]
            parts.append('\n'.join([f'### {number}. {_one_line(stem)}', '', *options, '', f'**答案**：{question["answer"]}', '', *reasons]).strip())
    return '\n\n'.join(part for part in parts if part) + '\n'
