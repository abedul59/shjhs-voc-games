import assert from 'node:assert/strict';
import { test } from 'node:test';
import { displayLawNotes, readLawNotes, sanitizeLawNote, writeLawNotes } from '../utils/lawNotes.js';

test('plain and older criminal-law notes retain their original interpretation', () => {
  const plain = '首段 <b>字面文字</b>\n次段';
  const expected = '首段 &lt;b&gt;字面文字&lt;/b&gt;<br />次段';
  assert.deepEqual(readLawNotes(plain), [expected]);
  assert.deepEqual(readLawNotes('law-notes:v1\n' + JSON.stringify([plain, '第二則'])), [expected, '第二則']);
  const oldCriminal = JSON.stringify(['<p><em>舊刑法筆記</em></p>']);
  assert.deepEqual(readLawNotes(oldCriminal, true), ['<p><em>舊刑法筆記</em></p>']);
  assert.deepEqual(readLawNotes(oldCriminal), ['["&lt;p&gt;&lt;em&gt;舊刑法筆記&lt;/em&gt;&lt;/p&gt;"]']);
});

test('multiple formatted notes round-trip and are searchable by visible text', () => {
  const html = sanitizeLawNote('<h2 style="color:#123456">法律見解</h2><ol start="2"><li><strong>甲&amp;乙</strong></li></ol><table><tr><td colspan="2">要件</td></tr></table>');
  assert.match(html, /<h2 style="color:#123456">/);
  assert.match(html, /<ol start="2">/);
  assert.match(html, /<td colspan="2">要件<\/td>/);
  const saved = writeLawNotes([html, '<br />', '<div>&nbsp;</div>', '<p>第二則</p>']);
  assert.deepEqual(readLawNotes(saved), [html, '<p>第二則</p>']);
  assert.match(displayLawNotes(saved), /甲&乙/);
});

test('stored rich notes are filtered before being rendered', () => {
  const html = '<p style="color:red;position:fixed">說明</p><a href="https://example.com">參考</a><a href="javascript:void(0)">文字</a><script>test</script>';
  const [rendered] = readLawNotes('law-notes:v2\n' + JSON.stringify([html]));
  assert.match(rendered, /<p style="color:red">/);
  assert.match(rendered, /href="https:\/\/example.com"/);
  assert.doesNotMatch(rendered, /position|javascript:|script/);
});
