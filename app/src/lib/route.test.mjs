import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayOf, formatTime, fromKey, pickDay, toKey } from './days.ts';
import { drawnPart, metroLine, pickCovers, routeOfDay, sketchRoute } from './route.ts';

const photo = (id, day, longitude, latitude) => ({ id, day, longitude, latitude });

test('일차를 날짜 기준으로 센다', () => {
  const start = new Date(2026, 10, 30, 18);
  assert.equal(dayOf(new Date(2026, 10, 30, 0, 1), start), 1);
  assert.equal(dayOf(new Date(2026, 11, 2, 23, 59), start), 3);
  assert.equal(formatTime(new Date(2026, 10, 30, 9, 5).getTime()), '09:05');
});

test('노선은 원래 점을 모두 지나고 가로, 세로, 45도로만 꺾인다', () => {
  const points = [[135.4897, 34.7053], [135.5259, 34.6873], [135.5013, 34.6687], [135.5013, 34.65]];
  const line = metroLine(points);

  for (const p of points) assert.ok(line.some(([x, y]) => x === p[0] && y === p[1]));
  for (let i = 1; i < line.length; i++) {
    const dx = Math.abs(line[i][0] - line[i - 1][0]);
    const dy = Math.abs(line[i][1] - line[i - 1][1]) / Math.cos((34.68 * Math.PI) / 180);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    assert.ok([0, 45, 90].some((a) => Math.abs(a - angle) < 0.5), `${angle}도`);
  }
  assert.deepEqual(metroLine([[1, 1], [1, 1]]), [[1, 1], [1, 1]]);
  assert.deepEqual(metroLine([]), []);
});

test('하루의 선은 전날 마지막 사진에서 시작하고, 사진이 없는 날은 비어 있다', () => {
  const photos = [photo('a', 1, 135, 34), photo('b', 1, 136, 34), photo('c', 3, 136, 35)];
  assert.deepEqual(routeOfDay(photos, 1, 12, 20), [[135, 34], [136, 34]]);
  assert.deepEqual(routeOfDay(photos, 2, 12, 20), []);
  assert.deepEqual(routeOfDay(photos, 3, 12, 20), [[136, 34], [136, 35]]);
});

test('한자리에서 찍은 사진은 선에서 건너뛰지만 마지막 사진까지는 잇는다', () => {
  const photos = [photo('a', 1, 135.5, 34), photo('b', 1, 135.5001, 34), photo('c', 1, 135.6, 34), photo('d', 1, 135.6001, 34)];
  assert.deepEqual(routeOfDay(photos, 1, 12, 20), [[135.5, 34], [135.6, 34], [135.6001, 34]]);
});

test('노선을 길이에 맞춰 앞에서부터 그린다', () => {
  const line = [[0, 0], [3, 0], [3, 1]];
  assert.deepEqual(drawnPart(line, 0), []);
  assert.deepEqual(drawnPart(line, 0.5), [[0, 0], [2, 0]]);
  assert.deepEqual(drawnPart(line, 0.875), [[0, 0], [3, 0], [3, 0.5]]);
  assert.deepEqual(drawnPart(line, 1), line);
  assert.deepEqual(drawnPart([[1, 1], [1, 1]], 0.5), [[1, 1], [1, 1]]);
});

test('겹치는 사진은 빼고, 지도를 확대하면 다시 나온다', () => {
  const photos = [photo('a', 1, 135.5, 34.67), photo('b', 1, 135.501, 34.67), photo('c', 1, 135.6, 34.67)];
  assert.deepEqual(pickCovers(photos, 12, 60).map((p) => p.id), ['a', 'c']);
  assert.deepEqual(pickCovers(photos, 17, 60).map((p) => p.id), ['a', 'b', 'c']);
});

test('달력에서 두 번 누르면 기간이 되고, 세 번째나 더 이른 날은 새로 시작한다', () => {
  const day = (d) => new Date(2026, 10, d);
  const one = pickDay(null, day(20));
  assert.deepEqual(one, { start: day(20), end: day(20) });
  assert.deepEqual(pickDay(one, day(22)), { start: day(20), end: day(22) });
  assert.deepEqual(pickDay(one, day(18)), { start: day(18), end: day(18) });
  assert.deepEqual(pickDay({ start: day(20), end: day(22) }, day(25)), { start: day(25), end: day(25) });
  assert.equal(toKey(day(3)), '2026-11-03');
  assert.deepEqual(fromKey('2026-11-03'), day(3));
});

test('승차권 노선은 북쪽이 위로 오고 칸 밖으로 나가지 않는다', () => {
  const photos = [photo('south', 1, 135.5, 34.6), photo('north', 1, 135.52, 34.7), photo('east', 2, 135.6, 34.65)];
  const sketch = sketchRoute(photos, 300, 120, 12);
  assert.deepEqual(sketch.map((s) => s.day), [1, 2]);
  const points = sketch.flatMap((s) => s.points);
  for (const { x, y } of points) assert.ok(x >= -0.01 && x <= 300.01 && y >= -0.01 && y <= 120.01, `${x}, ${y}`);
  assert.ok(sketch[0].points[0].y > sketch[0].points.at(-1).y);

  const [{ points: [only] }] = sketchRoute(photos.slice(0, 1), 300, 120, 12);
  assert.deepEqual(only, { x: 150, y: 60 });
  assert.deepEqual(sketchRoute([], 300, 120, 12), []);
});
