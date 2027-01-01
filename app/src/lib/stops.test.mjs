import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

mock.module('expo-media-library/legacy', { namedExports: {} });
const { guessArrival, isPast, moveStop, stationsOf, hasOpenStop, openTrip } = await import('./stops.ts');
const { plansOfDay, routeOfDay } = await import('./route.ts');
const { readTime } = await import('./days.ts');

const at = (d, h, m = 0) => new Date(2026, 10, d, h, m).getTime();
const stop = (id, rest) => ({ id, name: `곳${id}`, latitude: 34 + id, longitude: 135, memo: '', ...rest });
const trip = {
  start: '2026-11-20',
  end: '2026-11-22',
  photos: [],
  stops: [stop(1, { arrivedAt: at(20, 10) }), stop(2, { planDay: 1 }), stop(3, { planDay: 2 }), stop(4, { planDay: 2 })],
};
const ids = (stops) => stops.map(({ id }) => id);

test('다녀온 길은 실선, 갈 곳은 바로 앞 장소에서 이어지는 점선이다', () => {
  const stations = stationsOf(trip);
  assert.deepEqual(routeOfDay(stations, 1, 12, 0), [[135, 35]]);
  assert.deepEqual(plansOfDay(stations, 1), [[[135, 35], [135, 36]]]);
  assert.deepEqual(plansOfDay(stations, 2), [[[135, 36], [135, 37], [135, 38]]]);
});

test('장소를 다른 날로 끌어 옮기면 날짜와 순서가 같이 바뀐다', () => {
  assert.deepEqual(ids(moveStop(trip, 4, 1, 0)), [4, 1, 2, 3]);
  assert.equal(moveStop(trip, 4, 1, 0)[0].planDay, 1);
  const moved = moveStop(trip, 1, 2, 1);
  assert.deepEqual(ids(moved), [2, 3, 1, 4]);
  assert.equal(moved[2].arrivedAt, at(21, 10));
});

test('사진 없이 다녀온 곳은 그날 마지막 장소 바로 뒤에 온 것으로 본다', () => {
  assert.equal(guessArrival(trip, 1, undefined, at(25, 9)), at(20, 10, 1));
  assert.equal(guessArrival(trip, 2, undefined, at(25, 9)), at(21, 12));
  assert.equal(guessArrival(trip, 2, '14:30', at(25, 9)), at(21, 14, 30));
  assert.equal(guessArrival(trip, 2, undefined, at(21, 9)), at(21, 9));
  assert.ok(isPast(trip, 1, at(21, 0)) && !isPast(trip, 2, at(21, 23)));
});

test('시각은 여러 모양으로 적어도 알아듣는다', () => {
  assert.deepEqual(['14:30', '1430', '9:5', '930', '25:00', '12:60', '글자'].map(readTime), ['14:30', '14:30', '09:05', '09:30', null, null, null]);
});

test('숨긴 장소는 다른 사람에게 보여주는 여행에서 사진까지 빠진다', () => {
  const trip = {
    start: '2026-11-20',
    stops: [{ id: 1, name: '우리 집', isPrivate: true }, { id: 2, name: '도톤보리' }],
    photos: [{ id: 'a', stopId: 1 }, { id: 'b', stopId: 2 }, { id: 'c' }],
  };
  const open = openTrip(trip);
  assert.deepEqual(open.stops.map((stop) => stop.name), ['도톤보리']);
  assert.deepEqual(open.photos.map((photo) => photo.id), ['b', 'c']);
  assert.equal(trip.stops.length, 2);
  assert.ok(hasOpenStop(trip) && !hasOpenStop({ ...trip, stops: [trip.stops[0]] }));
});
