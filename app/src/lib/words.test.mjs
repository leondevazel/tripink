import assert from 'node:assert/strict';
import { test } from 'node:test';

import { en } from './en.ts';
import { fromKey } from './days.ts';
import { ko } from './ko.ts';

test('여행 날짜를 두 언어로 적는다', () => {
  const span = ({ dates }, start, end) => dates.span(fromKey(start), fromKey(end));
  assert.equal(span(ko, '2026-11-20', '2026-11-22'), '2026년 11월 20일 ~ 22일');
  assert.equal(span(ko, '2026-11-30', '2026-12-02'), '2026년 11월 30일 ~ 12월 2일');
  assert.equal(span(en, '2026-11-20', '2026-11-20'), 'Nov 20, 2026');
  assert.equal(span(en, '2026-11-20', '2026-11-22'), 'Nov 20 – 22, 2026');
  assert.equal(span(en, '2026-11-30', '2026-12-02'), 'Nov 30 – Dec 2, 2026');
  assert.equal(span(en, '2026-12-30', '2027-01-02'), 'Dec 30, 2026 – Jan 2, 2027');

  const day = fromKey('2026-11-30');
  assert.deepEqual([ko.dates.date(day), en.dates.date(day)], ['11월 30일 월', 'Mon, Nov 30']);
  assert.deepEqual([ko.dates.length(3), en.dates.length(3)], ['2박 3일', '3 days']);
  assert.deepEqual([ko.dates.length(1), en.dates.length(1)], ['당일치기', 'Day trip']);
});

test('영어는 하나와 여럿을 구별한다', () => {
  assert.deepEqual([en.photos(1), en.photos(2), en.photos(0)], ['1 photo', '2 photos', '0 photos']);
  assert.equal(en.trip.visited(1, 1), 'Visited 1 of 1 planned place');
  assert.equal(en.find.yearsAgo(1), '1 year ago');
});

const texts = (value) =>
  typeof value === 'string' ? [value] : typeof value === 'object' ? Object.values(value).flatMap(texts) : [];

test('앱 문구에 "공유하기" 같은 말투와 가운뎃점을 쓰지 않는다', () => {
  for (const text of texts(ko)) assert.doesNotMatch(text, /[하주]기$|·/);
  for (const text of texts(en)) assert.doesNotMatch(text, /[·가-힣]/);
});
