import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareAnswer, makeCloze, speakableText } from '../lib/language/answers.js';
import { loadLanguageCourse } from '../lib/language/index.js';
import { isDue, isLessonDue, isMistake, recordWord, scheduleLesson } from '../lib/language/review.js';
import { pickNativeVoice } from '../utils/privateLanguageSpeech.js';

const DAY = 86400000;
const slugs = ['spanish', 'french', 'german', 'russian', 'korean'];
const courses = await Promise.all(slugs.map(loadLanguageCourse));

test('拼字比對忽略標點與大小寫，但會區分重音與 ñ', () => {
  assert.equal(compareAnswer('como estas', '¿Cómo estás?'), 'accent');
  assert.equal(compareAnswer('CÓMO ESTÁS', '¿Cómo estás?'), 'exact');
  assert.equal(compareAnswer("s’il vous plaît", "s'il vous plaît"), 'exact');
  assert.equal(compareAnswer('ano', 'año'), 'wrong');
  assert.equal(compareAnswer('strasse', 'Straße'), 'accent');
  assert.equal(compareAnswer('안녕하세요', '안녕하세요!'), 'exact');
  assert.equal(compareAnswer('아녕하세요', '안녕하세요'), 'wrong');
  assert.equal(compareAnswer('¿?', 'sí'), 'wrong');
});

test('朗讀不唸說話者，例句挖空只挖完整單字', () => {
  assert.equal(speakableText('A：merci\nB：oui'), 'merci\noui');
  assert.deepEqual(makeCloze({ term: 'pan', ex: 'El pantalón y el pan.' }), { sentence: 'El pantalón y el ____.', answer: 'pan' });
  assert.equal(makeCloze({ term: 'ir', ex: 'Voy a casa.' }), null);
});

test('答錯進錯題本並立刻到期，連續兩次答對才移出', () => {
  const words = {}; const now = Date.parse('2027-01-01T00:00:00Z');
  recordWord(words, 'pan', false, now);
  assert.ok(isMistake(words, 'pan') && isDue(words, 'pan', now));
  recordWord(words, 'pan', true, now);
  assert.ok(isMistake(words, 'pan') && !isDue(words, 'pan', now));
  recordWord(words, 'pan', true, now);
  assert.equal(words.pan.b, 1, '同一天重複答對不應拉長間隔');
  recordWord(words, 'pan', true, now + 2 * DAY);
  assert.ok(!isMistake(words, 'pan'));
});

test('課程複習依序拉長，舊資料的待複習狀態仍有效', () => {
  const now = Date.now();
  const first = scheduleLesson({ notes: 'x' }, 'completed', now);
  assert.equal(first.notes, 'x'); assert.ok(!isLessonDue(first, now) && isLessonDue(first, now + DAY));
  assert.ok(Date.parse(scheduleLesson(first, 'completed', now).reviewAt) > Date.parse(first.reviewAt));
  assert.ok(isLessonDue({ status: 'review' }) && !isLessonDue({ status: 'completed' }) && !isLessonDue(undefined));
});

test('優先選用指定地區的自然語音', () => {
  const voices = [{ name: 'Paulina', lang: 'es-MX', localService: true }, { name: 'Mónica (Enhanced)', lang: 'es-ES', localService: true }, { name: 'Samantha', lang: 'en-US' }];
  assert.equal(pickNativeVoice(voices, 'es-ES').name, 'Mónica (Enhanced)');
  assert.equal(pickNativeVoice(voices, 'ko-KR'), null);
});

test('各語言課程編號與進度鍵不變，答案位置分散', () => {
  courses.forEach((course, index) => {
    assert.equal(course.lessons.length, 100, course.name);
    assert.equal(course.ownerKey, `private-${slugs[index]}-owner`);
    course.lessons.forEach((lesson, order) => {
      assert.equal(lesson.id, `lesson-${String(order + 1).padStart(3, '0')}`);
      assert.ok(course.stages.find(stage => stage.id === lesson.stage).title.startsWith(lesson.level), `${course.name} ${lesson.id} 階段與程度不符`);
    });
    const answers = course.lessons.flatMap(lesson => lesson.exercises).filter(item => item.type === 'choice').map(item => item.answer);
    for (const position of [0, 1, 2, 3]) assert.ok(answers.filter(item => item === position).length > answers.length * 0.12, `${course.name} 答案集中`);
  });
});

test('韓語填空保留助詞、接受變化形，分寫不同仍算對', () => {
  assert.deepEqual(makeCloze({ term: '책', ex: '책상에 책을 놓았어요.' }), { sentence: '책상에 ____을 놓았어요.', answer: '책' });
  assert.deepEqual(makeCloze({ term: '덥다', inflected: ['더워요'], ex: '오늘은 더워요.' }), { sentence: '오늘은 ____.', answer: '더워요' });
  assert.equal(makeCloze({ term: '바', ex: '바다가 넓어요.' }), null);
  assert.equal(compareAnswer('할수 있어요', '할 수 있어요'), 'spacing');
  assert.equal(compareAnswer('할 수 없어요', '할 수 있어요'), 'wrong');
});

test('法語填空接受變化形，œ 可用 oe 輸入，標點前的空格不影響作答', () => {
  assert.deepEqual(makeCloze({ term: 'prêter', inflected: ['prêtes'], ex: 'Tu me prêtes ton vélo ?' }), { sentence: 'Tu me ____ ton vélo ?', answer: 'prêtes' });
  assert.equal(compareAnswer('soeur', 'sœur'), 'accent');
  assert.equal(compareAnswer("Où est l'école?", "Où est l’école\u202f?"), 'exact');
  const french = courses[slugs.indexOf('french')];
  const missing = french.lessons.flatMap(lesson => lesson.vocabulary).filter(word => !makeCloze(word)).map(word => word.term);
  assert.deepEqual(missing, [], '有單字無法出填空題');
  for (const lesson of french.lessons) for (const item of lesson.exercises.filter(item => item.type === 'order')) {
    assert.ok(item.tokens.every(token => /\p{L}/u.test(token)), `第 ${lesson.order} 課重組題有空字或單獨標點`);
  }
});

test('德語可用 ae／oe／ue／ss 輸入，填空接受字尾與可分動詞', () => {
  assert.equal(compareAnswer('schoene Gruesse', 'schöne Grüße'), 'accent');
  assert.equal(compareAnswer('schone Grusse', 'schöne Grüße'), 'accent');
  assert.equal(compareAnswer('Ich lese bevor ich schlafe', 'Ich lese, bevor ich schlafe.'), 'exact');
  assert.equal(compareAnswer('mit den Bus', 'mit dem Bus'), 'wrong');
  const german = courses[slugs.indexOf('german')];
  const words = german.lessons.flatMap(lesson => lesson.vocabulary);
  assert.equal(makeCloze(words.find(word => word.term === 'aufräumen')).answer, 'räume');
  assert.equal(makeCloze(words.find(word => word.term === 'hässlich')).answer, 'hässliches');
  assert.deepEqual(words.filter(word => !makeCloze(word)).map(word => word.term), [], '有單字無法出填空題');
  for (const lesson of german.lessons) for (const item of lesson.exercises.filter(item => item.type === 'order')) {
    assert.ok(item.tokens.every(token => /\p{L}|\d/u.test(token)), `第 ${lesson.order} 課重組題有空字或單獨標點`);
  }
});

test('俄語忽略重音符號，ё 可用 е 輸入，填空接受變化形', async () => {
  assert.equal(await loadLanguageCourse('klingon'), null);
  assert.equal(compareAnswer('вода', 'вода́'), 'exact');
  assert.equal(compareAnswer('еще', 'ещё'), 'accent');
  assert.equal(compareAnswer('мои', 'мой'), 'wrong');
  assert.equal(speakableText('вода́'), 'вода');
  const words = courses[slugs.indexOf('russian')].lessons.flatMap(lesson => lesson.vocabulary);
  assert.ok(words.every(word => !word.term.includes('\u0301')), '單字本體不應含重音符號');
  assert.equal(makeCloze(words.find(word => word.term === 'гордость')).answer, 'гордостью');
  assert.deepEqual(words.filter(word => !makeCloze(word)).map(word => word.term), [], '有單字無法出填空題');
  for (const lesson of courses[slugs.indexOf('russian')].lessons) for (const item of lesson.exercises.filter(item => item.type === 'order')) {
    assert.ok(item.tokens.every(token => /\p{L}|\d/u.test(token)), `第 ${lesson.order} 課重組題有空字或單獨標點`);
  }
});

for (const slug of slugs) test(`${slug} 教材完整、沒有重複單字`, () => {
  const course = courses[slugs.indexOf(slug)];
  const seen = new Map();
  for (const lesson of course.lessons) {
    const at = `第 ${lesson.order} 課`;
    assert.ok(lesson.objectives.length >= 2 && lesson.grammar.length >= 2 && lesson.traps.length >= 2, `${at} 說明不足`);
    assert.ok(lesson.vocabulary.length >= 10, `${at} 詞彙 ${lesson.vocabulary.length}`);
    assert.ok(lesson.dialogue?.lines.length >= 5 && lesson.reading?.lines.length >= 4 && lesson.practice?.model, `${at} 對話、短文或寫作不足`);
    assert.ok(lesson.exercises.length >= 5 && new Set(lesson.exercises.map(item => item.type)).size >= 4, `${at} 練習不足`);
    for (const word of lesson.vocabulary) {
      const key = word.term.toLowerCase();
      assert.ok(!seen.has(key), `${at} ${key} 與第 ${seen.get(key)} 課重複`);
      seen.set(key, lesson.order);
      for (const field of ['zh', 'pos', 'ex', 'exZh']) assert.ok(word[field], `${at} ${key} 缺 ${field}`);
    }
    for (const item of lesson.exercises) {
      if (item.type === 'choice') {
        assert.ok(item.choices.length === 4 && new Set(item.choices).size === 4, `${at} ${item.question} 選項`);
        assert.ok(item.explanation, `${at} ${item.question} 缺說明`);
      } else assert.ok(item.accept.every(Boolean), `${at} ${item.question} 缺答案`);
      if (item.type === 'fill') assert.match(item.question, /___/, `${at} 填空缺底線`);
    }
    const text = JSON.stringify(lesson);
    assert.doesNotMatch(text, /[这们说听读写词发为时对开关见问东爱亲习语错]/, `${at} 有簡體字`);
  }
  assert.ok(seen.size >= 1000, `不重複單字 ${seen.size}`);
});
