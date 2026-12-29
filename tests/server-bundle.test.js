import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('ESM-only HTML parser packages are bundled for the server', () => {
  const config = readFileSync(new URL('../nuxt.config.ts', import.meta.url), 'utf8');
  const inline = /inline: \[([^\]]*)\]/.exec(config)?.[1] || '';
  for (const name of ['sanitize-html', 'htmlparser2', 'entities']) assert.ok(inline.includes(`'${name}'`), name);
});
