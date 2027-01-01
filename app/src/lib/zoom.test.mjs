import assert from 'node:assert/strict';
import { test } from 'node:test';

import { keepInside, zoomAt } from './zoom.ts';

const size = { width: 400, height: 800 };
const whole = { scale: 1, x: 0, y: 0 };
// 화면의 한 점에 사진의 어느 자리가 보이는지
const under = ({ scale, x, y }, at) => [(at.x - 200 - x) / scale, (at.y - 400 - y) / scale];

test('손가락 아래 있던 자리는 확대해도 그대로 있다', () => {
  const at = { x: 260, y: 500 };
  const zoomed = zoomAt(zoomAt(whole, 1.5, at, size), 1.4, at, size);
  under(zoomed, at).forEach((value, i) => assert.ok(Math.abs(value - under(whole, at)[i]) < 1e-9));
});

test('1배보다 작아지거나 4배를 넘지 않고, 사진이 화면 밖으로 나가지 않는다', () => {
  const small = zoomAt({ scale: 2, x: 150, y: 0 }, 0.1, { x: 0, y: 0 }, size);
  assert.ok(small.scale === 1 && small.x === 0 && small.y === 0);
  assert.equal(zoomAt(whole, 9, { x: 200, y: 400 }, size).scale, 4);
  assert.deepEqual(keepInside({ scale: 2, x: 999, y: -999 }, size), { scale: 2, x: 200, y: -400 });
});
