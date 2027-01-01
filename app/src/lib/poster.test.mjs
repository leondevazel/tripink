import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

mock.module('expo-media-library/legacy', { namedExports: {} });
const { cut, drawPoster, fold, HEIGHT, lineUp, spread, waysBetween, WIDTH, widthOf } = await import('./poster.ts');
const { speak } = await import('./words.ts');
speak('ko');

const place = (name, latitude, longitude, day, photos = 1) => ({ name, latitude, longitude, day, photos, planned: false, time: '10:00' });
// 오사카 시내에 여섯 곳이 몰려 있고 교토는 멀다
const TRIP = [
  place('신사이바시역', 34.6748, 135.5006, 1),
  place('도톤보리', 34.6687, 135.5013, 1),
  place('오사카성', 34.6873, 135.5262, 2),
  place('우메다 스카이 빌딩', 34.7053, 135.4902, 2),
  place('구로몬 시장', 34.6654, 135.5063, 3),
  place('통천각', 34.6525, 135.5063, 3),
  place('기요미즈데라', 34.9949, 135.785, 4),
  place('후시미 이나리 신사', 34.9671, 135.7727, 4),
];
const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

function check(places) {
  const { labels, lines, stations } = drawPoster(places);
  labels.forEach((a, i) => {
    assert.ok(a.left >= 0 && a.right <= WIDTH && a.top > 106 && a.bottom < HEIGHT - 60, `${a.rows}이 종이 밖으로 나간다`);
    labels.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${a.rows}과 ${b.rows}이 겹친다`));
  });
  for (const { points } of lines) {
    points.slice(1).forEach((p, i) => {
      const angle = (Math.atan2(p.y - points[i].y, p.x - points[i].x) * 180) / Math.PI;
      assert.ok(Math.abs(angle / 45 - Math.round(angle / 45)) < 0.05, `${angle}도로 꺾인다`);
    });
  }
  return { labels, lines, stations };
}

test('역 이름이 겹치지 않고, 북쪽은 위에 동쪽은 오른쪽에 놓인다', () => {
  const { stations } = check(TRIP);
  const [umeda, tower, kiyomizu] = [stations[3], stations[5], stations[6]];
  assert.ok(kiyomizu.y < umeda.y && umeda.y < tower.y);
  assert.ok(umeda.x < tower.x && tower.x < kiyomizu.x);
});

test('여러 모양의 여행에서도 이름이 겹치지 않는다', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let n = 1; n <= 60; n++) {
    const count = 1 + (n % 20);
    const wide = n % 3 === 0 ? 1.5 : 0.05;
    const places = Array.from({ length: count }, (_, i) =>
      place(['역', '도톤보리 시장', '아주 긴 이름을 가진 박물관 별관'][i % 3] + i, 34 + random() * wide, 135 + random() * wide, 1 + Math.floor(i / 4))
    );
    check(places);
  }
});

test('같은 호텔에 여러 번 가도 역은 하나고, 열두 곳이 넘으면 사진 많은 곳만 남긴다', () => {
  const hotel = (day) => place('호텔', 34.69, 135.5, day);
  const back = check([hotel(1), TRIP[1], hotel(1), TRIP[2], hotel(2), TRIP[5]]);
  assert.equal(back.stations.length, 4);
  assert.equal(back.labels[0].detail, '1, 2일차');
  assert.equal(back.stations[0].day, undefined);

  const many = Array.from({ length: 20 }, (_, i) => place(`곳${i}`, 34 + i / 100, 135 + (i % 5) / 100, 1, i === 0 || i === 19 ? 0 : i));
  const names = check(many).labels.map((label) => label.rows.join(' '));
  assert.equal(names.length, 12);
  assert.ok(names.includes('곳0') && names.includes('곳19') && names.includes('곳18') && !names.includes('곳1'));
});

test('간격을 펴도 순서가 그대로고, 거의 같은 자리는 한 줄로 맞춘다', () => {
  const spots = spread([0, 1, 100, 1.5], 100, 10);
  assert.ok(spots[0] < spots[1] && spots[1] < spots[3] && spots[3] < spots[2]);
  assert.ok(Math.abs(spots[2] - 100) < 1e-9 && spots[1] - spots[0] >= 10);
  assert.deepEqual(spread([5, 5], 100, 10), [0, 100]);
  assert.deepEqual(lineUp([40, 0, 9, 18, 60], 14), [40, 0, 0, 18, 60]);
  assert.equal(waysBetween({ x: 0, y: 0 }, { x: 30, y: 30 }).length, 1);
});

test('영어처럼 긴 이름이 있으면 자르기 전에 글자를 줄인다', () => {
  const long = TRIP.map((spot, i) => ({ ...spot, name: ['Shinsaibashi Station', 'Umeda Sky Building'][i] ?? spot.name }));
  assert.ok(check(long).labels.every(({ rows }) => !rows.join().includes('…')));
  assert.ok(drawPoster(long).nameSize < drawPoster(TRIP).nameSize);
});

test('긴 이름이 노선에 걸리면 두 줄로 나눠서 비켜 놓는다', () => {
  const names = ['Shinsaibashi Station', 'Dōtonbori', 'Osaka Castle', 'Umeda Sky Building', 'Kuromon Market', 'Tsūtenkaku'];
  const osaka = TRIP.slice(0, 6).map((spot, i) => ({ ...spot, name: names[i] }));
  const { labels, lines } = check([...osaka.slice(0, 4), place('Osaka', 34.6609, 135.4971, 3), ...osaka.slice(4)]);
  const crossed = labels.filter(({ left, right, top, bottom }) =>
    lines.some(({ points }) =>
      points.slice(1).some((b, i) => {
        const a = points[i];
        return Array.from({ length: 101 }, (_, n) => n / 100).some((at) => {
          const [x, y] = [a.x + (b.x - a.x) * at, a.y + (b.y - a.y) * at];
          return x > left && x < right && y > top && y < bottom;
        });
      })
    )
  );
  assert.deepEqual(crossed.map(({ rows }) => rows.join(' ')), []);
  assert.deepEqual(labels[0].rows, ['Shinsaibashi', 'Station']);
  assert.deepEqual(fold('Fushimi Inari-taisha Shrine'), ['Fushimi', 'Inari-taisha Shrine']);
  assert.equal(fold('도톤보리'), undefined);

  const shrine = check([TRIP[6], { ...TRIP[7], name: 'Fushimi Inari-taisha Shrine' }]).labels[1];
  assert.deepEqual(shrine.rows, ['Fushimi', 'Inari-taisha Shrine']);
});

test('긴 이름은 줄이고 어디까지가 이름인지 알 수 있게 한다', () => {
  assert.equal(cut('도톤보리', 14, 130), '도톤보리');
  const short = cut('이름이 아주 길어서 두 줄이 넘어가는 가게', 14, 130);
  assert.ok(short.endsWith('…') && widthOf(short, 14) <= 132);
});
