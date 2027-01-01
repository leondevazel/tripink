import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

const day = (d, h, m = 0) => new Date(2026, 2, d, h, m).getTime();
const tokyo = { latitude: 35.68, longitude: 139.76 };

const library = [
  { id: 'before', creationTime: day(1, 0) - 1, location: tokyo },
  { id: 'midnight', creationTime: day(1, 0), location: tokyo },
  { id: 'noGps', creationTime: day(1, 12), location: null },
  { id: 'zero', creationTime: day(2, 9), location: { latitude: 0, longitude: 0 } },
  { id: 'screenshot', creationTime: day(2, 10), location: null, uri: 'file:///storage/emulated/0/DCIM/Screenshots/Screenshot_20260302.jpg' },
  { id: 'lastMinute', creationTime: day(2, 23, 59), location: tokyo },
  { id: 'after', creationTime: day(3, 0), location: tokyo },
].map((p) => ({ uri: `file:///storage/emulated/0/DCIM/Camera/${p.id}.jpg`, ...p }));

// 안드로이드 구현처럼 경계값을 빼고, 커서는 다음 위치를 돌려준다
async function getAssetsAsync({ createdAfter, createdBefore, after }) {
  const found = library.filter((p) => p.creationTime > createdAfter && p.creationTime < createdBefore);
  const offset = Number(after ?? 0);
  const next = offset + 2;
  return {
    assets: found.slice(offset, next),
    endCursor: String(next),
    hasNextPage: next < found.length,
    totalCount: found.length,
  };
}

mock.module('expo-media-library/legacy', { namedExports: { getAssetsAsync } });
const { keepUploaded, loadPhotos, located } = await import('./photos.ts');
const { boundsOf } = await import('./route.ts');

const start = new Date(2026, 2, 1, 15);
const end = new Date(2026, 2, 2, 8);

test('시작일 0시부터 종료일 밤까지 모든 페이지를 읽고 스크린샷은 뺀다', async () => {
  const progress = [];
  const result = await loadPhotos(start, end, (p) => progress.push(p));

  assert.equal(result.total, 4);
  assert.deepEqual(
    located(result.photos).map((p) => [p.id, p.day]), [['midnight', 1], ['lastMinute', 2]]);
  assert.deepEqual(progress, [
    { checked: 2, total: 5, located: 1, lastTakenAt: day(1, 12), perDay: { 1: 2 } },
    { checked: 3, total: 4, located: 1, lastTakenAt: day(2, 10), perDay: { 1: 2, 2: 1 } },
    { checked: 4, total: 4, located: 2, lastTakenAt: day(2, 23, 59), perDay: { 1: 2, 2: 2 } },
  ]);
});

test('그만 찾기를 누르면 다음 페이지를 읽지 않는다', async () => {
  const stop = new AbortController();
  const progress = [];
  const result = await loadPhotos(start, end, (p) => { progress.push(p); stop.abort(); }, stop.signal);

  assert.equal(result, null);
  assert.equal(progress.length, 1);
});

test('모든 사진이 들어가는 지도 범위를 서쪽, 남쪽, 동쪽, 북쪽 순서로 돌려준다', () => {
  const osaka = { latitude: 34.69, longitude: 135.5 };
  assert.deepEqual(boundsOf([tokyo, osaka]), [135.5, 34.69, 139.76, 35.68]);
});

test('사진을 다시 찾아도 이미 올린 사진은 또 올리지 않고, 폰에서 지운 사진도 남긴다', () => {
  const photo = (id, takenAt, key) => ({ id, uri: `file:///${id}.jpg`, day: 1, takenAt, ...tokyo, key });
  const old = [photo('a', 1, 'k1'), photo('gone', 2, 'k2'), photo('burst', 3, 'k3')];
  const found = [photo('a', 1), photo('burst', 3), photo('burst2', 3), photo('new', 4)];

  assert.deepEqual(keepUploaded(old, found).map((p) => [p.id, p.uri && 'phone', p.key]), [
    ['a', 'phone', 'k1'],
    ['gone', '', 'k2'],
    ['burst', 'phone', 'k3'],
    ['burst2', 'phone', undefined],
    ['new', 'phone', undefined],
  ]);
});
