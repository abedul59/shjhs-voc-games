import { code } from './code.js';

const VITEST = ['afterAll', 'afterEach', 'beforeAll', 'beforeEach', 'expect', 'expectTypeOf', 'test', 'vi'];
export const used = (text, names) => names.filter((name) => new RegExp(`\\b${name}\\b`).test(text));
export const splitImports = (text) => {
  const imports = text.match(/^(?:import [^\n]*;\n)*/)[0];
  return [imports, text.slice(imports.length).trimStart()];
};
export const vitestImport = (body) => `import { ${used(body, VITEST).join(', ')} } from 'vitest';\n`;

/** 不需要畫面的測試：只匯入有用到的 Vitest 函式。 */
export const unitTest = (...args) => {
  const [imports, body] = splitImports(code(...args));
  return `${vitestImport(body)}${imports}\n${body}`;
};
