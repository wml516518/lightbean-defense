import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('mobile layout respects WeChat and iPhone safe areas', () => {
  const css = readFileSync('src/style.css', 'utf8');
  assert.match(css, /--safe-top:max\(12px,env\(safe-area-inset-top,0px\)\)/);
  assert.match(css, /--safe-bottom:max\(12px,env\(safe-area-inset-bottom,0px\)\)/);
  const mobile = css.slice(css.indexOf('@media(max-width:700px)'));
  assert.match(mobile, /inset:calc\(var\(--safe-top\) \+ 14px\) 12px auto/);
  assert.match(mobile, /grid-column:1\/-1/);
  assert.match(mobile, /bottom:calc\(var\(--safe-bottom\) \+ 24px\)/);
});
