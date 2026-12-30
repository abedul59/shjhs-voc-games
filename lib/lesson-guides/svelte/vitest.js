import { code } from '../code.js';
import { splitImports, used, vitestImport } from '../vitest.js';

export { unitTest } from '../vitest.js';

/**
 * 需要多個檔案的測試，以「檔案：」標示檔名；最後一個檔案是測試。
 * 自動補上有用到的 Vitest 與 Testing Library 匯入；.svelte 檔案需要瀏覽器環境，$effect 才會執行。
 */
export const svelteTest = (...args) => {
  const [, files, header, rest] = code(...args).match(/^([^]*)(\/\/ 檔案：[^\n]*\.test\.[jt]s\n)([^]*)$/);
  const [imports, body] = splitImports(rest);
  const library = used(body, ['render', 'screen']);
  return `${files}${header}${files.includes('.svelte') ? '// @vitest-environment jsdom\n' : ''}${vitestImport(body)}${
    library.length ? `import { ${library.join(', ')} } from '@testing-library/svelte';\n` : ''
  }${/\buserEvent\b/.test(body) ? "import userEvent from '@testing-library/user-event';\n" : ''}${imports}\n${body}`;
};
