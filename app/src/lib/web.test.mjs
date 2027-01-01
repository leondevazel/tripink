import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { pages } from '../../scripts/web.mjs';

test('공유 페이지에 둔 노선 코드가 앱 코드와 같다', () => {
  for (const { file, code } of pages) {
    assert.equal(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'), code.replaceAll('\r\n', '\n'), 'npm run web을 돌려야 한다');
  }
});
