import assert from 'node:assert/strict';
import { test } from 'node:test';

import { toKey } from './days.ts';
import { findTrips, kilometers } from './findTrips.ts';
import { speak } from './words.ts';

speak('ko');

const SEOUL = { latitude: 37.56, longitude: 126.98 };
const SUWON = { latitude: 37.26, longitude: 127.03 };
const OSAKA = { latitude: 34.67, longitude: 135.5 };
const KYOTO = { latitude: 35.0, longitude: 135.77 };
const BUSAN = { latitude: 35.16, longitude: 129.16 };

const places = new Map();
let count = 0;
function shoot(date, place, hours = [9, 13, 18]) {
  return hours.map((hour, i) => {
    const shot = { id: String(++count), uri: `/${count}.jpg`, takenAt: new Date(`${date}T${String(hour).padStart(2, '0')}:00:00`).getTime() };
    places.set(shot.id, Array.isArray(place) ? place[i] : place);
    return shot;
  });
}
const locate = async (shot) => places.get(shot.id);
const daily = (month, days, place) => days.flatMap((day) => shoot(`2026-${month}-${String(day).padStart(2, '0')}`, place));
const show = (trips) => trips.map(({ start, end, city }) => `${toKey(start)} ${toKey(end)} ${city}`);

const life = [...daily('08', [3, 12, 20, 29], SEOUL), ...daily('09', [2, 11, 19, 27], SUWON), ...daily('10', [4, 13, 30], SEOUL)];

test('평소 지내는 곳에서 멀리 떨어진 날이 이어지면 여행이다', async () => {
  const osaka = [...daily('11', [20, 21], OSAKA), ...daily('11', [22], KYOTO), ...daily('11', [23], OSAKA)];
  const busan = daily('09', [5, 6], BUSAN);
  const trips = await findTrips([...life, ...osaka, ...busan], locate);
  assert.deepEqual(show(trips), ['2026-11-20 2026-11-23 오사카', '2026-09-05 2026-09-06 부산']);
  assert.equal(trips[0].photos, 12);
});

test('사진을 집에서만큼 많이 찍은 여행도 집으로 여기지 않는다', async () => {
  const long = daily('10', [15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28], OSAKA);
  assert.deepEqual(show(await findTrips([...life, ...long], locate)), ['2026-10-15 2026-10-28 오사카']);
});

test('떠난 날과 돌아온 날에 집에서도 찍었으면 그날까지 넣는다', async () => {
  const trip = [...shoot('2026-11-20', [SEOUL, SEOUL, OSAKA]), ...shoot('2026-11-21', OSAKA), ...shoot('2026-11-22', [OSAKA, SEOUL, SEOUL])];
  assert.deepEqual(show(await findTrips([...life, ...trip], locate)), ['2026-11-20 2026-11-22 오사카']);
});

test('사진이 없거나 위치가 없는 날이 이틀까지 끼어도 한 여행이다', async () => {
  const trip = [...daily('11', [10], OSAKA), ...daily('11', [11], undefined), ...daily('11', [13], OSAKA)];
  assert.deepEqual(show(await findTrips([...life, ...trip], locate)), ['2026-11-10 2026-11-13 오사카']);
  const apart = [...daily('11', [10, 11], OSAKA), ...daily('11', [16, 17], BUSAN)];
  assert.equal((await findTrips([...life, ...apart], locate)).length, 2);
});

test('당일치기, 한 달 넘게 지낸 곳, 위치 없는 사진첩은 여행으로 보지 않는다', async () => {
  assert.deepEqual(await findTrips([...life, ...daily('11', [7], BUSAN)], locate), []);
  const moved = Array.from({ length: 31 }, (_, i) => shoot(`2026-07-${String(i + 1).padStart(2, '0')}`, BUSAN)).flat();
  assert.deepEqual(await findTrips([...moved, ...life, ...daily('12', [1, 3], SEOUL)], locate), []);
  assert.deepEqual(await findTrips(daily('11', [1, 2, 3], undefined), locate), []);
  assert.deepEqual(await findTrips([], locate), []);
});

test('메신저로 받은 사진이 많은 날에는 카메라로 찍은 사진을 본다', async () => {
  const chat = (date) => shoot(date, undefined, [8, 9, 10, 11, 12, 14, 15, 16, 17]);
  const mine = (date) => shoot(date, OSAKA, [20]).map((shot) => ({ ...shot, camera: true }));
  const trip = ['2026-11-20', '2026-11-21'].flatMap((date) => [...chat(date), ...mine(date)]);
  assert.deepEqual(show(await findTrips([...life, ...trip], locate)), ['2026-11-20 2026-11-21 오사카']);
});

test('이름난 도시에서 멀면 도시 이름을 붙이지 않는다', async () => {
  const sea = { latitude: 30, longitude: 150 };
  assert.equal((await findTrips([...life, ...daily('11', [1, 2], sea)], locate))[0].city, undefined);
});

test('하루에 몇 장만 열어 보고, 그만두면 멈춘다', async () => {
  let opened = 0;
  const many = Array.from({ length: 200 }, (_, i) => ({ id: `m${i}`, uri: '', takenAt: new Date(2026, 10, 5, 10, 0, i).getTime() }));
  await findTrips(many, async () => (opened++, undefined));
  assert.equal(opened, 3);

  const stop = new AbortController();
  const result = await findTrips(life, async () => (stop.abort(), SEOUL), undefined, stop.signal);
  assert.equal(result, null);
});

test('두 도시 사이 거리', () => {
  assert.ok(Math.abs(kilometers(OSAKA, KYOTO) - 44) < 2);
});
