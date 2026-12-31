import { restoreText } from './code.js';

/**
 * 把專屬教材（guide）合併到課程資料。課程 id、順序、階段與網址都不變，學習進度不受影響。
 *
 * guide 格式：
 *   why   原理與使用時機（段落以空行分隔）
 *   code  可獨立執行的完整範例；out 執行結果；walk 逐點解說
 *   traps [[常見錯誤, 後果與修正]]
 *   task  [練習規格, 參考解答, 必要片段, 提示]
 *   starter 選填，自訂練習起始碼（預設由參考解答產生）
 *   quiz  [題目, 選項, 答案索引, 解釋]
 *   test  { cases: [正常, 邊界, 失敗], code, debug, quiz, required? }，供「測試深化」課使用
 */
const TESTING_SUFFIX = /-testing-\d+$/;
const CASE_LABELS = ['正常案例', '邊界案例', '失敗案例'];

/** 依課程 id 決定正確答案的位置，讓答案平均分散，且每次載入都相同。 */
function toQuiz([question, choices, answer, explanation], id) {
  const target = [...id].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7) % choices.length;
  const arranged = [...choices];
  [arranged[target], arranged[answer]] = [arranged[answer], arranged[target]];
  return { question, choices: arranged, answer: target, explanation };
}

/** Python、Mojo 以縮排表示區塊；首行（裝飾器之後）是以冒號結尾的定義。 */
const INDENTED = /^(?:@[^\n]*\n)*(?:async def|def|class|struct|trait) [^\n]*:\n/;
const HASH_COMMENT = /^(?:(?:dart|flutter|melos|bundle|adb|firebase) |name: |dependencies:|environment:|flutter:|jobs:|permissions:|services:|labels:|FROM |COPY |# |\[Container\]|[A-Z]+=\S+ (?:docker|podman) |SHA=|(?:docker|podman|buildah|skopeo|kubectl|cosign|trivy|openssl|devcontainer|ssh|sudo) |(?:git|gh|ssh-keygen) |\* @|add_library|cmake_|\[|from \S+ import )/;

/** 只有單一定義且沒有裝飾器時保留首行，其餘只留下說明，避免起始碼洩漏答案。 */
function buildIndentedStarter(spec, solution) {
  const [head, ...body] = solution.split('\n');
  const single = !head.startsWith('@') && body.every((line) => !line || line.startsWith(' '));
  return single ? `${head}\n    pass  # TODO：在這裡完成\n` : `# TODO：${spec}\n`;
}

/** Vue 元件：保留 import，其餘的邏輯與畫面留給學生完成。 */
function buildVueStarter(solution) {
  const imports = solution.match(/^import .*;$/gm) ?? [];
  const script = solution.match(/^<script[^>]*>/m)?.[0];
  return [...(script ? [script, ...imports, '// TODO：在這裡完成邏輯', '</script>', ''] : []), '<template>', '  <!-- TODO：在這裡完成畫面 -->', '</template>'].join('\n');
}

/** Svelte 元件：保留 import，其餘的邏輯與畫面留給學生完成。 */
function buildSvelteStarter(solution) {
  const script = solution.match(/^<script[^>]*>/m)?.[0] ?? '<script>';
  const imports = solution.match(/^ *import .*;$/gm) ?? [];
  return [script, ...imports, '  // TODO：在這裡完成邏輯', '</script>', '', '<!-- TODO：在這裡完成畫面 -->'].join('\n');
}

/** 保留解答的外框（函式簽名或類別宣告），內容改為待完成；無法安全保留時只留下說明。 */
export function buildTaskStarter(spec, solution) {
  if (/^<template/m.test(solution)) return buildVueStarter(solution);
  if (/^<script|^<!-- 檔案：.*\.svelte/m.test(solution)) return buildSvelteStarter(solution);
  if (INDENTED.test(solution)) return buildIndentedStarter(spec, solution);
  const lines = solution.split('\n');
  const open = lines.findIndex((line) => line.trimEnd().endsWith('{'));
  if (open >= 0 && lines.length - open > 2) {
    let depth = 0;
    let closedAt = -1;
    lines.some((line, index) => {
      depth += (line.match(/{/g) || []).length - (line.match(/}/g) || []).length;
      if (index >= open && depth === 0) closedAt = index;
      return closedAt >= 0;
    });
    if (closedAt === lines.length - 1) {
      return [...lines.slice(0, open + 1), '    // TODO：在這裡完成', lines.at(-1)].join('\n');
    }
  }
  const comment = HASH_COMMENT.test(solution) ? '#' : '//';
  return `${comment} TODO：${spec}\n`;
}

const isShellTest = (code) => code.startsWith('#!/usr/bin/env bash');
const isVitest = (code) => /from '(?:vitest|@playwright\/test)'/.test(code);
const vitestPackages = (code) => {
  const packages = [...code.matchAll(/^import .*? ?from '([^'.][^']*)'|^import '([^']+)'/gm)]
    .map((match) => match[1] ?? match[2])
    .filter((name) => !name.startsWith('node:'))
    .map((name) => name.split('/').slice(0, name.startsWith('@') ? 2 : 1).join('/'))
    .filter((name) => !['react', 'react-dom', 'svelte', '@sveltejs/kit', 'vue', 'h3'].includes(name) && !/^[$#]/.test(name));
  if (code.includes('@vitest-environment jsdom')) packages.push('jsdom');
  return [...new Set(packages)];
};
const vitestExtension = (code) => {
  const typed = /^(?:type|interface) |<\w+>\(|: (?:string|number)\b/m.test(code) ? 'ts' : 'js';
  return `.test.${typed}${code.includes('@vitest-environment jsdom') ? 'x' : ''}`;
};
const isGoTest = (code) => code.includes('*testing.T');
const isRustTest = (code) => /#\[(tokio::)?test\b/.test(code);
const isMojoTest = (code) => code.includes('std.testing');
const isPhpTest = (code) => /^<\?php/.test(code) && code.includes('extends TestCase');
const isJvmTest = (code) => /^import (?:static )?(?:org\.junit|kotlin\.test)\b/m.test(code);
const isKotlinTest = (code) => isJvmTest(code) && /^ +(?:@\w+ )?fun /m.test(code);
const isCSharpTest = (code) => /^using Xunit;/m.test(code);
const isPythonTest = (code) => !isMojoTest(code) && /^(?:async )?def test_/m.test(code);

/** 依測試使用的語言，回傳補上檢查後一定會出現的片段。 */
function testRequired(code) {
  if (isShellTest(code)) return ["\ncheck '"];
  if (isVitest(code)) return ['expect('];
  if (isGoTest(code)) return ['{ t.Errorf("'];
  if (isRustTest(code)) return [code.includes('assert_eq!(') ? 'assert_eq!(' : 'assert!('];
  if (isMojoTest(code)) return [code.match(/\bassert_(?!raises)\w+\(/)[0]];
  if (isPythonTest(code)) return ['assert '];
  if (isPhpTest(code)) return ['->assert'];
  if (isCSharpTest(code)) return ['Assert.'];
  if (isJvmTest(code)) return [code.match(/(?:\.andExpect|\bassert\w+)(?:<[\w.]+>)? ?[({]/)[0]];
  return ['assert('];
}

/** xUnit 測試除了範本內建的套件外，還要安裝哪些 NuGet 套件。 */
const NUGET_PACKAGES = [
  ['Microsoft.AspNetCore.Mvc.Testing', /^using Microsoft\.AspNetCore\.Mvc\.Testing;/m],
  ['Microsoft.AspNetCore.TestHost', /^using Microsoft\.AspNetCore\.TestHost;/m],
  ['Microsoft.AspNetCore.SignalR.Client', /^using Microsoft\.AspNetCore\.SignalR\.Client;/m],
  ['Microsoft.EntityFrameworkCore.Sqlite', /^using Microsoft\.EntityFrameworkCore;/m],
  ['Microsoft.Extensions.TimeProvider.Testing', /^using Microsoft\.Extensions\.Time\.Testing;/m],
  ['Microsoft.Extensions.Http.Resilience', /^using Polly;/m],
  ['Microsoft.CodeAnalysis.CSharp', /^using Microsoft\.CodeAnalysis\.CSharp;/m],
  ['Microsoft.Extensions.ServiceDiscovery', /^using Microsoft\.Extensions\.ServiceDiscovery;/m],
  ['NSubstitute', /^using NSubstitute;/m],
  ['bunit', /^using Bunit;/m]
];

function csharpCommand(code) {
  const packages = NUGET_PACKAGES.filter(([, pattern]) => pattern.test(code)).map(([name]) => name);
  const install = packages.length ? `，以 dotnet add package 加入 ${packages.join('、')}` : '';
  const web = /^using Microsoft\.(?:AspNetCore|Extensions\.(?:DependencyInjection|Hosting|Caching|Logging|Options))/m.test(code)
    ? '，並在 .csproj 的 ItemGroup 加入 <FrameworkReference Include="Microsoft.AspNetCore.App" />' : '';
  return `以 dotnet new xunit -o Tests 建立測試專案${install}${web}；把程式存成 .cs 檔，在 Tests 資料夾以 dotnet test 執行。檢查不成立時會顯示預期與實際的內容。`;
}

function testCommand(code) {
  if (isCSharpTest(code)) return csharpCommand(code);
  if (isShellTest(code) && /\b(?:docker|podman) /.test(code)) return '先確認 Docker 或 Podman 已啟動，再存成 test.sh，以 bash test.sh 執行（Windows 請在 WSL 中執行）。測試建立的內容都使用專屬名稱，結束時會自動清除，不會影響你的容器。';
  if (isShellTest(code)) return '存成 test.sh，以 bash test.sh 執行（Windows 請使用 Git Bash）；全程在暫存資料夾進行，不會影響你的專案。檢查不成立時會列出預期與實際的內容。';
  if (code.includes("'@playwright/test'")) return '先安裝 @playwright/test，存成 e2e 資料夾裡的 .spec.js 檔案，以 npx playwright test 執行；失敗時會列出預期與實際的畫面內容。';
  if (isVitest(code)) {
    const save = code.includes('檔案：') ? '依標示的檔名分別存檔' : `存成 ${vitestExtension(code)} 檔案`;
    const setup = code.includes("'@testing-library/svelte'") ? '，並在 vite.config.js 的 plugins 加入 @testing-library/svelte/vite 提供的 svelteTesting()'
      : code.includes('.vue') ? '，並在 vitest.config.js 的 plugins 加入 @vitejs/plugin-vue 提供的 vue()' : '';
    return `在專案安裝 ${vitestPackages(code).join('、')}${setup}；${save}，以 npx vitest run 執行。檢查不成立時會列出預期與實際的內容。`;
  }
  if (isGoTest(code)) return '以 go test 執行；檢查不成立時會列出是哪一項失敗。';
  if (isRustTest(code)) return '以 cargo test 執行；檢查不成立時會列出是哪一項失敗。';
  if (isMojoTest(code)) return '以 mojo run 檔名.mojo 執行；檢查不成立時會列出是哪一項失敗。';
  if (isPythonTest(code)) return '存成 test_ 開頭的檔案，以 pytest 執行；檢查不成立時會顯示兩邊的實際內容。';
  if (isPhpTest(code)) {
    const command = code.includes('Tests\\TestCase') ? 'php artisan test' : 'vendor/bin/phpunit tests';
    return `存成 tests 底下與類別同名的檔案，以 ${command} 執行；檢查不成立時會顯示預期與實際的內容。`;
  }
  if (isJvmTest(code)) {
    const extension = isKotlinTest(code) ? 'kt' : 'java';
    const folder = isKotlinTest(code) ? 'kotlin' : 'java';
    return `存成 src/test/${folder} 底下與類別同名的 .${extension} 檔案，以 ./gradlew test 執行；檢查不成立時會顯示預期與實際的內容。`;
  }
  return '檢查不成立時程式會立即失敗；全部通過才會執行到最後。';
}

const GO_CHECK = /^(\s*)if [^\n]*\{\n\s*t\.(?:Error|Fatal)f?\([^\n]*\n\s*\}/gm;

/** 依語言回傳待補檢查的佔位文字，以及檢查呼叫的開頭（括號範圍由掃描決定）。 */
function checkStyle(code) {
  if (isMojoTest(code)) return ['pass  # TODO：補上檢查', /\bassert_(?!raises)\w+\(/g];
  if (isPythonTest(code)) return ['pass  # TODO：補上檢查', /\b\w+\.testing\.assert_\w+\(/g];
  const todo = '/* TODO：補上檢查 */;';
  if (isVitest(code)) return ['// TODO：補上檢查', /(?:await )?\bexpect\(/g];
  if (isPhpTest(code)) return ['// TODO：補上檢查', /\$(?:this|response)->(?:artisan|assert|expectException)\w*\(/g];
  if (isCSharpTest(code)) return ['// TODO：補上檢查', /(?:(?:var|\w+) \w+ = )?(?:await )?\bAssert\.\w+(?:<[\w.<>]+>)?\(/g];
  if (isKotlinTest(code)) {
    return ['// TODO：補上檢查', /(?:(?:var|val) \w+ = )?\b(?:assert\w+|verify\w*(?:\([^)]*\))?|confirmVerified)(?:<[\w.]+>)? ?[({]|\s*\.andExpect \{/g];
  }
  if (isJvmTest(code)) return ['// TODO：補上檢查', /(?:var \w+ = )?\b(?:assert\w+|mvc\.perform|verify)\(/g];
  if (isRustTest(code)) return [todo, /\b(?:prop_)?assert(?:_eq|_ne)?!\(/g];
  return [todo, /\b(?:static_assert|_Static_assert|assert)\(|^ {4}check\(/gm];
}

/** 從完整測試移除檢查敘述，保留被測程式與資料準備。 */
export function buildTestStarter(code) {
  // 以「:」（不做事的指令）佔位，讓起始碼可以直接執行。
  if (isShellTest(code)) return code.replace(/^( *)check .*$(?:\n\1check .*$)*/gm, '$1: # TODO：補上檢查');
  if (isGoTest(code)) return code.replace(GO_CHECK, '$1// TODO：補上檢查，不符時呼叫 t.Errorf');
  const [todo, pattern] = checkStyle(code);
  if (isPythonTest(code)) code = code.replace(/^( +)assert .*$/gm, `$1${todo}`);
  let result = '';
  let cursor = 0;
  for (let match = pattern.exec(code); match; match = pattern.exec(code)) {
    let end = match.index + match[0].length;
    let quote = '';
    const braces = isJvmTest(code);
    // PHP 與 Java 的檢查可能接續呼叫多個方法，因此移除到分號為止。
    const wholeStatement = isPhpTest(code) || isVitest(code) || isCSharpTest(code) || (isJvmTest(code) && !isKotlinTest(code));
    for (let depth = 1; (depth > 0 || (wholeStatement && code[end] !== ';')) && end < code.length; end += 1) {
      const ch = code[end];
      if (quote) {
        if (ch === '\\') end += 1;
        else if (ch === quote) quote = '';
      } else if (ch === '"' || (ch === "'" && isVitest(code)) || (ch === "'" && /^'(?:\\.|[^\\'])+'/.test(code.slice(end)))) quote = ch;
      else if (ch === '(' || (braces && ch === '{')) depth += 1;
      else if (ch === ')' || (braces && ch === '}')) depth -= 1;
      // Kotlin 的 lambda 可寫在括號之後，或接著讀取結果的屬性。
      if (braces && !wholeStatement && depth === 0) {
        const rest = code.slice(end + 1);
        if (rest.startsWith(' {')) [end, depth] = [end + 2, 1];
        else end += rest.match(/^(?:\.\w+\b(?!\())*/)[0].length;
      }
    }
    if (code[end] === ';') end += 1;
    result += code.slice(cursor, match.index) + (match[0].startsWith(' ') ? '    ' : match[0].startsWith('.') ? ' ' : '') + todo;
    cursor = end;
    pattern.lastIndex = end;
  }
  const lines = (result + code.slice(cursor)).split('\n')
    .map((line) => line.replaceAll(`${todo} ${todo}`, todo));
  return lines.filter((line, index) => line.trim() !== todo || line !== lines[index - 1]).join('\n');
}

function applyMain(lesson, guide) {
  const [spec, solution, required, hint] = guide.task;
  return {
    ...lesson,
    legacyStarter: lesson.challenge.starter,
    objectives: [
      `理解「${lesson.title}」的原理，並知道何時使用`,
      '能執行完整範例，並說明每個關鍵步驟',
      `能避開 ${guide.traps.length} 個常見錯誤，並獨立完成練習`
    ],
    sections: [
      { title: '原理與使用時機', body: guide.why },
      {
        title: '完整範例', code: guide.code, output: guide.out,
        pointsTitle: '逐步解說', points: guide.walk.map((text) => ({ text }))
      },
      { title: '常見錯誤', points: guide.traps.map(([label, text]) => ({ label, text })) }
    ],
    challenge: {
      title: `練習：${lesson.title}`,
      description: spec,
      starter: guide.starter || buildTaskStarter(spec, solution),
      solution,
      required,
      expectedOutput: '關鍵語法都已出現。這裡只比對文字，不會真的編譯；請再到自己的電腦執行確認。',
      hints: [hint]
    },
    quiz: toQuiz(guide.quiz, lesson.id)
  };
}

function applyTesting(lesson, guide) {
  const { cases, code, debug, quiz } = guide.test;
  const required = guide.test.required || testRequired(code);
  return {
    ...lesson,
    legacyStarter: lesson.challenge.starter,
    objectives: [
      '能說出本主題的正常、邊界與失敗案例各是什麼',
      '能把案例寫成可重複執行的測試程式',
      '測試失敗時，能依順序找出原因'
    ],
    sections: [
      { title: '要驗證什麼', points: cases.map((text, index) => ({ label: CASE_LABELS[index], text })) },
      { title: '完整測試程式', body: testCommand(code), code },
      { title: '測試失敗時怎麼查', body: debug }
    ],
    challenge: {
      title: `補上檢查：${lesson.title.replace(/^測試深化：/, '')}`,
      description: '先不要看上方的測試程式，依三類案例把每個 TODO 換成檢查敘述。完成後再對照答案，看看漏了哪些情況。',
      starter: buildTestStarter(code),
      solution: code,
      required,
      expectedOutput: '已加入檢查。這裡只比對文字，不會真的執行；請在自己的電腦實際執行，並確認三類案例都有涵蓋。',
      hints: cases.map((text, index) => `${CASE_LABELS[index]}：${text}`)
    },
    quiz: toQuiz(quiz, lesson.id)
  };
}

const restoreAll = (value) => {
  if (typeof value === 'string') return restoreText(value);
  if (Array.isArray(value)) return value.map(restoreAll);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, restoreAll(item)]));
  return value;
};

export function applyLessonGuides(lessons, guides) {
  return lessons.map((lesson) => {
    if (guides[lesson.id]) return restoreAll(applyMain(lesson, guides[lesson.id]));
    const source = guides[lesson.id.replace(TESTING_SUFFIX, '')];
    return source && TESTING_SUFFIX.test(lesson.id) ? restoreAll(applyTesting(lesson, source)) : lesson;
  });
}
