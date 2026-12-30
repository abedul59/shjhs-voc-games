import { code } from '../code.js';

const VITEST = ['afterAll', 'afterEach', 'beforeAll', 'beforeEach', 'expect', 'expectTypeOf', 'test', 'vi'];
const used = (text, names) => names.filter((name) => new RegExp(`\\b${name}\\b`).test(text));
const splitImports = (text) => {
  const imports = text.match(/^(?:import [^\n]*;\n)*/)[0];
  return [imports, text.slice(imports.length).trimStart()];
};
const vitestImport = (body) => `import { ${used(body, VITEST).join(', ')} } from 'vitest';\n`;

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

/** 不需要畫面的測試。 */
export const unitTest = (...args) => {
  const [imports, body] = splitImports(code(...args));
  return `${vitestImport(body)}${imports}\n${body}`;
};
