import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { cCppLessons } from '../lib/c-cpp-course.js';
import { applyLessonGuides } from '../lib/lesson-guides/apply.js';
import { containerLessons } from '../lib/container-course.js';
import { gitLessons } from '../lib/git-course.js';
import { goLessons } from '../lib/go-course.js';
import { rustLessons } from '../lib/rust-course.js';
import { phpLessons } from '../lib/php-course.js';
import { javaKotlinLessons } from '../lib/java-kotlin-course.js';
import { pythonMojoLessons } from '../lib/python-mojo-course.js';
import { reactLessons } from '../lib/react-course.js';
import { svelteLessons } from '../lib/svelte-course.js';
import { nuxtLessons } from '../lib/nuxt-course.js';
import { csharpLessons } from '../lib/csharp-course.js';
import { dartFlutterLessons } from '../lib/dart-flutter-course.js';
import { cCppGuides } from '../lib/lesson-guides/c-cpp/index.js';
import { containerGuides } from '../lib/lesson-guides/container/index.js';
import { gitGuides } from '../lib/lesson-guides/git/index.js';
import { goGuides } from '../lib/lesson-guides/go/index.js';
import { rustGuides } from '../lib/lesson-guides/rust/index.js';
import { phpGuides } from '../lib/lesson-guides/php/index.js';
import { javaKotlinGuides } from '../lib/lesson-guides/java-kotlin/index.js';
import { pythonMojoGuides } from '../lib/lesson-guides/python-mojo/index.js';
import { reactGuides } from '../lib/lesson-guides/react/index.js';
import { svelteGuides } from '../lib/lesson-guides/svelte/index.js';
import { nuxtGuides } from '../lib/lesson-guides/nuxt/index.js';
import { csharpGuides } from '../lib/lesson-guides/csharp/index.js';
import { dartFlutterGuides } from '../lib/lesson-guides/dart-flutter/index.js';

const courses = [
  ['C／C++', cCppLessons, cCppGuides],
  ['Go', goLessons, goGuides],
  ['Rust', rustLessons, rustGuides],
  ['Python／Mojo', pythonMojoLessons, pythonMojoGuides],
  ['PHP', phpLessons, phpGuides],
  ['Java／Kotlin', javaKotlinLessons, javaKotlinGuides],
  ['Git', gitLessons, gitGuides],
  ['Container', containerLessons, containerGuides],
  ['React', reactLessons, reactGuides],
  ['Svelte', svelteLessons, svelteGuides],
  ['Nuxt', nuxtLessons, nuxtGuides],
  ['C#', csharpLessons, csharpGuides],
  ['Dart／Flutter', dartFlutterLessons, dartFlutterGuides]
];
const flat = (text) => text.replace(/\s+/g, ' ').trim();

for (const [name, original, guides] of courses) {
  const lessons = applyLessonGuides(original, guides);

  test(`${name}：每一課都套用專屬教材，且 id 與順序不變`, () => {
    assert.deepEqual(lessons.map((l) => [l.id, l.order, l.stage]), original.map((l) => [l.id, l.order, l.stage]));
    lessons.forEach((lesson, index) => assert.notEqual(lesson, original[index], `${lesson.id} 沒有專屬教材`));
    const ids = new Set(original.map((l) => l.id));
    Object.keys(guides).forEach((id) => assert.ok(ids.has(id), `${id} 對不到課程`));
  });

  test(`${name}：解答能通過檢查，起始碼不能直接通過`, () => {
    for (const { id, challenge } of lessons) {
      const passes = (code) => challenge.required.every((token) => flat(code).includes(flat(token)));
      assert.ok(passes(challenge.solution), `${id} 解答未通過`);
      assert.ok(!passes(challenge.starter), `${id} 起始碼直接通過`);
      assert.match(challenge.starter, /TODO/, `${id} 起始碼沒有 TODO`);
    }
  });

  test(`${name}：測驗題目不重複，答案沒有集中在同一選項`, () => {
    assert.equal(new Set(lessons.map((l) => l.quiz.question)).size, lessons.length);
    const counts = [0, 0, 0, 0];
    for (const { id, quiz } of lessons) {
      assert.equal(new Set(quiz.choices).size, 4, id);
      counts[quiz.answer] += 1;
    }
    assert.ok(Math.max(...counts) <= lessons.length * 0.45 && Math.min(...counts) >= lessons.length * 0.1, counts.join('/'));
  });
}

test('教材不含會被建置工具替換的文字，需以 ¤ 斷開', () => {
  const folder = new URL('../lib/lesson-guides/', import.meta.url);
  for (const file of readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.js') && name !== 'code.js')) {
    const found = readFileSync(new URL(file, folder), 'utf8').match(/typeof (?:window|document|navigator|location|XMLHttpRequest)\b|process\.env\.NODE_ENV|process\.(?:client|server|dev|browser)\b|import\.meta\b/);
    assert.equal(found?.[0], undefined, `${file} 請改寫 ${found?.[0]}`);
  }
});
