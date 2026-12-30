import { code } from '../code.js';
import { splitImports, used, vitestImport } from '../vitest.js';

export { unitTest } from '../vitest.js';

/** 元件測試：自動補上共用匯入，並在每個測試後清除畫面，避免互相影響。 */
export const uiTest = (...args) => {
  const [imports, rest] = splitImports(code(...args));
  const body = `afterEach(cleanup);\n\n${rest}`;
  // 課程自己的匯入（例如 act、renderHook）與共用的合併成一行。
  const extra = imports.match(/import \{ (.+) \} from '@testing-library\/react';\n/);
  const library = [...(extra ? extra[1].split(', ') : []), ...used(body, ['cleanup', 'render', 'screen'])].sort();
  return `// @vitest-environment jsdom\n${vitestImport(body)}import { ${library.join(', ')} } from '@testing-library/react';\n${
    /\buserEvent\b/.test(rest) ? "import userEvent from '@testing-library/user-event';\n" : ''
  }${extra ? imports.replace(extra[0], '') : imports}\n${body}`;
};
