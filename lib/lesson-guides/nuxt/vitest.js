import { code } from '../code.js';
import { splitImports, used, vitestImport } from '../vitest.js';

export { unitTest } from '../vitest.js';

/**
 * 需要多個檔案的測試，以「檔案：」標示檔名；最後一個檔案是測試。
 * 自動補上有用到的 Vitest 與 Testing Library 匯入；有元件時使用瀏覽器環境，並在每個測試後清除畫面。
 */
export const vueTest = (...args) => {
  const [, files, header, rest] = code(...args).match(/^([^]*)(\/\/ 檔案：[^\n]*\.test\.[jt]s\n)([^]*)$/);
  const [imports, source] = splitImports(rest);
  const rendered = /\brender\(/.test(source);
  const body = rendered ? `afterEach(cleanup);\n\n${source}` : source;
  const library = used(body, ['cleanup', 'render', 'screen']);
  return `${files}${header}${files.includes('.vue') || rendered ? '// @vitest-environment jsdom\n' : ''}${vitestImport(body)}${
    library.length ? `import { ${library.join(', ')} } from '@testing-library/vue';\n` : ''
  }${/\buserEvent\b/.test(body) ? "import userEvent from '@testing-library/user-event';\n" : ''}${imports}\n${body}`;
};
