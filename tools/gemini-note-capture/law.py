"""把法規的編章節目錄（例如全國法規資料庫的「編章節」頁）轉成一批主題。"""
import re

from notes import UserError

LEVELS = ['編', '章', '節', '款', '目']
# 依全國法規資料庫的編章節目錄。
LAWS = {'刑事訴訟法': """第一編 總則 § 1
第一章 法例 § 1
第二章 法院之管轄 § 4
第三章 法院職員之迴避 § 17
第四章 辯護人、輔佐人及代理人 § 27
第五章 文書 § 39
第六章 送達 § 55
第七章 期日及期間 § 63
第八章 被告之傳喚及拘提 § 71
第八章之一 限制出境、出海 § 93-2
第九章 被告之訊問 § 94
第十章 被告之羈押 § 101
第十章之一 暫行安置 § 121-1
第十一章 搜索及扣押 § 122
第十一章之一 特殊強制處分 § 153-1
第十二章 證據 § 154
第一節 通則 § 154
第二節 人證 § 175
第三節 鑑定及通譯 § 197
第四節 勘驗 § 212
第五節 證據保全 § 219-1
第十三章 裁判 § 220
第二編 第一審 § 228
第一章 公訴 § 228
第一節 偵查 § 228
第二節 起訴 § 264
第三節 審判 § 271
第二章 自訴 § 319
第三編 上訴 § 344
第一章 通則 § 344
第二章 第二審 § 361
第三章 第三審 § 375
第四編 抗告 § 403
第五編 再審 § 420
第六編 非常上訴 § 441
第七編 簡易程序 § 449
第七編之一 協商程序 § 455-2
第七編之二 沒收特別程序 § 455-12
第七編之三 被害人訴訟參與 § 455-38
第八編 執行 § 456
第九編 附帶民事訴訟 § 487"""}
NUMBER = '[〇零一二三四五六七八九十百0-9]+'
ENTRY = re.compile(rf'第\s*({NUMBER}(?:\s+{NUMBER})*)\s*([編章節款目])(?:\s*之\s*({NUMBER})(?=\s|$))?\s*(.*?)\s*(?:§\s*(\d+(?:\s*-\s*\d+)?))?\s*$')


def parse_outline(text):
    """逐行讀取「第 一 編 總則 § 1」；回傳項目與看不懂的行。"""
    entries, unknown = [], []
    # 複製時可能整份黏成一行。
    for line in re.sub(r'(§\s*\d+(?:\s*-\s*\d+)?)[ \t\u3000]+(?=第)', r'\1\n', text).splitlines():
        line = line.replace('\u3000', ' ').strip()
        if not line:
            continue
        match = ENTRY.match(line)
        if not match:
            unknown.append(line)
            continue
        number, level, extra, name, start = match.groups()
        number = re.sub(r'\s', '', number)
        label = f'第{number}{level}' + (f'之{extra}' if extra else '')
        entries.append({'level': LEVELS.index(level), 'label': label, 'name': re.sub(r'\s*[|｜]\s*', ' ', name), 'start': re.sub(r'\s', '', start or '')})
    return entries, unknown


def article(number):
    return f'第 {number} 條'


def span(law, start, end):
    """下一單元的起點之前都屬於本單元；中間可能有增訂條號，所以不推算最後一條。"""
    if not start:
        return ''
    return f'{law}{article(start)}起，' + (f'{article(end)}之前（含增訂條號）' if end else '到最後一條')


def outline_topics(entries, law, level):
    """依指定層級拆成主題；沒有該層級的編、章直接使用上一層。回傳 [(主題, 補充)]。"""
    topics, parents = [], []
    for index, entry in enumerate(entries):
        parents = [item for item in parents if item['level'] < entry['level']] + [entry]
        if entry['level'] > level or '刪除' in entry['name']:
            continue
        below = []
        for item in entries[index + 1:]:
            if item['level'] <= entry['level']:
                break
            below.append(item)
        after = entries[index + 1 + len(below):]
        end = after[0]['start'] if after else ''
        split = [item for item in below if item['level'] <= level and '刪除' not in item['name']]
        title = '－'.join(f'{item["label"]} {item["name"]}'.strip() for item in parents)
        if split:
            # 章的開頭可能有不屬於任何一節的條文，不可遺漏。
            if entry['start'] and split[0]['start'] and entry['start'] != split[0]['start']:
                topics.append((f'{title}（前段條文）', f'條文範圍：{span(law, entry["start"], split[0]["start"])}'))
            continue
        if after and not end:
            extra = f'{law}{article(entry["start"])}起' if entry['start'] else ''
        else:
            extra = span(law, entry['start'], end)
        names = '、'.join(f'{item["label"]} {item["name"]}'.strip() for item in below if '刪除' not in item['name'])
        topics.append((title, '；'.join(part for part in (f'條文範圍：{extra}' if extra else '', f'包含：{names}' if names else '') if part)))
    return topics


def read_outline(text, law, level):
    entries, unknown = parse_outline(text)
    if not entries:
        raise UserError('沒有找到「第一編」「第一章」之類的目錄，請貼上法規的編章節目錄')
    return outline_topics(entries, law.strip(), level), unknown
