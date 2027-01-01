import { fromKey } from './days.ts';
import { isPlanned, photosOf, stopDay, stopTime } from './stops.ts';
import type { Trip } from './trips.ts';
import { t } from './words.ts';

export const WIDTH = 360;
export const HEIGHT = 640;
// 역이 놓이는 칸. 위에는 제목, 아래에는 장소 수가 들어간다
const AREA = { left: 86, right: 274, top: 148, bottom: 552 };
const EDGE = 14;
const MOST = 12;
// 종이 한가운데 있는 역도 왼쪽이나 오른쪽에 이름이 들어가는 폭
const NAME = 150;
// 긴 이름이 있으면 글자를 여기까지 줄이고, 그래도 길면 자른다
const SMALLEST = 12;

type XY = { x: number; y: number };
type Box = { left: number; top: number; right: number; bottom: number };
type Visit = { station: number; day: number; planned: boolean };
type Seat = Box & { anchor: 'start' | 'middle' | 'end' };
// rows는 이름을 적을 한 줄이나 두 줄
type Label = Seat & { rows: string[] };

export type Poster = {
  scale: number;
  nameSize: number;
  rowGap: number;
  lines: { day: number; planned: boolean; points: XY[] }[];
  // day가 없으면 여러 날의 노선이 만나는 환승역
  stations: (XY & { day?: number })[];
  labels: (Label & { detail: string })[];
  badges: (XY & { day: number })[];
};

// 글자를 그려 보기 전에 어림한 폭
export function widthOf(text: string, size: number) {
  let width = 0;
  for (const c of text) width += c === ' ' ? 0.25 : c > '\u1100' ? 0.92 : c >= 'A' && c <= 'Z' ? 0.68 : 0.58;
  return width * size;
}

export function cut(text: string, size: number, most: number) {
  if (widthOf(text, size) <= most) return text;
  let end = text.length;
  while (end > 1 && widthOf(text.slice(0, end), size) > most - size) end--;
  return `${text.slice(0, end).trim()}…`;
}

const best = <T>(options: T[], cost: (option: T, i: number) => number) => {
  const costs = options.map(cost);
  return options[costs.indexOf(Math.min(...costs))];
};

// 이름을 띄어쓰기에서 두 줄로 나눈다. 폭이 가장 좁아지는 곳을 고른다
export function fold(name: string) {
  const words = name.split(' ');
  if (words.length < 2) return undefined;
  const ways = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
  return best(ways, (rows) => Math.max(...rows.map((row) => widthOf(row, 1))));
}

// 방향과 순서는 지키고 간격만 고르게 편다. 먼 도시 하나 때문에 나머지가 뭉치지 않는다
export function spread(values: number[], length: number, least: number) {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b]);
  const gaps = order.slice(1).map((at, i) => Math.sqrt(values[at] - values[order[i]]));
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  const room = length - least * gaps.length;
  const placed: number[] = [];
  let at = 0;
  order.forEach((index, i) => {
    if (i > 0) at += least + room * (total > 0 ? gaps[i - 1] / total : 1 / gaps.length);
    placed[index] = at;
  });
  return placed;
}

// 거의 같은 세로줄에 있는 역은 줄을 맞춰서 선이 곧게 내려가게 한다
export function lineUp(xs: number[], near: number) {
  const starts: number[] = [];
  for (const x of [...xs].sort((a, b) => a - b)) if (!starts.length || x - starts[starts.length - 1] >= near) starts.push(x);
  return xs.map((x) => starts.findLast((start) => start <= x) ?? x);
}

// 두 역을 가로, 세로, 45도로만 잇는 네 가지 방법
export function waysBetween(a: XY, b: XY): XY[][] {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const slant = Math.min(Math.abs(dx), Math.abs(dy));
  if (slant < 1 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 1) return [[a, b]];
  const [sx, sy] = [Math.sign(dx) * slant, Math.sign(dy) * slant];
  const [restX, restY] = [dx - sx, dy - sy];
  return [
    [a, { x: a.x + restX, y: a.y + restY }, b],
    [a, { x: a.x + sx, y: a.y + sy }, b],
    [a, { x: a.x + restX / 2, y: a.y + restY / 2 }, { x: b.x - restX / 2, y: b.y - restY / 2 }, b],
    [a, { x: a.x + sx / 2, y: a.y + sy / 2 }, { x: b.x - sx / 2, y: b.y - sy / 2 }, b],
  ];
}

const STEP = 6;
// 이름이 선에 걸린 점 하나마다 매기는 벌점
const ON_LINE = 9;

function dotsOn(line: XY[]) {
  const dots = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const count = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / STEP));
    for (let n = 1; n <= count; n++) dots.push({ x: a.x + ((b.x - a.x) * n) / count, y: a.y + ((b.y - a.y) * n) / count });
  }
  return dots;
}

type Way = { points: XY[]; dots: XY[]; box: Box };

function wayOf(points: XY[]): Way {
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const box = { left: Math.min(...xs) - 4, right: Math.max(...xs) + 4, top: Math.min(...ys) - 4, bottom: Math.max(...ys) + 4 };
  return { points, dots: dotsOn(points), box };
}

const far = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);
const near = (a: XY, b: XY, gap: number) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < gap * gap;
const inside = ({ x, y }: XY, box: Box, room: number) =>
  x > box.left - room && x < box.right + room && y > box.top - room && y < box.bottom + room;
const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// 역 이름을 놓을 수 있는 자리. 앞에 있을수록 보기 좋다
function seatsOf({ x, y }: XY, width: number, height: number): Seat[] {
  const seat = (anchor: Seat['anchor'], gap: number, top: number): Seat => {
    const left = anchor === 'start' ? x + gap : anchor === 'end' ? x - gap - width : x - width / 2;
    return { anchor, left, top, right: left + width, bottom: top + height };
  };
  const middle = y - height / 2;
  return [
    seat('start', 14, middle),
    seat('end', 14, middle),
    seat('start', 11, y + 5),
    seat('end', 11, y + 5),
    seat('start', 11, y - height - 5),
    seat('end', 11, y - height - 5),
    seat('middle', 0, y + 13),
    seat('middle', 0, y - height - 13),
  ];
}

type Place = { name: string; time?: string; day: number; planned: boolean; latitude: number; longitude: number; photos: number };

// 같은 곳에 여러 번 갔으면 역은 하나만 둔다. 호텔이 대표적이다
function mergePlaces(places: Place[]) {
  const stations: { place: Place; days: number[]; photos: number }[] = [];
  const visits = places.map((place): Visit => {
    let station = stations.findIndex(
      ({ place: p }) => p.name === place.name && Math.hypot(p.latitude - place.latitude, p.longitude - place.longitude) < 0.01
    );
    if (station < 0) station = stations.push({ place, days: [], photos: 0 }) - 1;
    const found = stations[station];
    if (!found.days.includes(place.day)) found.days.push(place.day);
    found.photos += place.photos;
    return { station, day: place.day, planned: place.planned };
  });
  if (stations.length <= MOST) return { stations, visits };

  // 처음과 마지막은 남기고, 나머지는 사진이 많은 곳부터 고른다
  const ends = [visits[0].station, visits[visits.length - 1].station];
  const kept = stations
    .map((_, i) => i)
    .sort((a, b) => Number(ends.includes(b)) - Number(ends.includes(a)) || stations[b].photos - stations[a].photos)
    .slice(0, MOST)
    .sort((a, b) => a - b);
  return {
    stations: kept.map((i) => stations[i]),
    visits: visits.flatMap((v) => (kept.includes(v.station) ? { ...v, station: kept.indexOf(v.station) } : [])),
  };
}

export function placesOf(trip: Trip): Place[] {
  const start = fromKey(trip.start);
  return (trip.stops ?? []).map((stop) => ({
    name: stop.name,
    time: stopTime(stop),
    day: stopDay(stop, start),
    planned: isPlanned(stop),
    latitude: stop.latitude,
    longitude: stop.longitude,
    photos: photosOf(trip, stop.id).length,
  }));
}

export function drawPoster(places: Place[]): Poster {
  const { stations, visits } = mergePlaces(places);
  const scale = stations.length <= 7 ? 1.2 : 1;
  const height = 28 * scale;
  const longest = Math.max(...stations.map(({ place }) => widthOf(place.name, 1)));
  const nameSize = Math.max(SMALLEST, Math.min(14 * scale, NAME / longest));
  const rowGap = nameSize * 1.15;

  const lats = stations.map(({ place }) => place.latitude);
  const lngs = stations.map(({ place }) => place.longitude);
  const wide = Math.max(...lngs) - Math.min(...lngs);
  const tall = Math.max(...lats) - Math.min(...lats);
  const room = AREA.right - AREA.left;
  // 줄을 하나씩 따로 쓰면 옆에 적은 이름끼리 겹치지 않는다
  const ys = spread(lats.map((lat) => -lat), AREA.bottom - AREA.top, 34 * scale);
  const xs = wide > tall * 0.04 ? lineUp(spread(lngs, room, 0), 14) : lngs.map(() => room / 2);
  const spots = stations.map((_, i) => ({ x: AREA.left + xs[i], y: stations.length > 1 ? AREA.top + ys[i] : HEIGHT / 2 }));

  const hops = visits
    .slice(1)
    .map((visit, i) => ({ ...visit, from: visits[i].station }))
    .filter((hop) => hop.from !== hop.station)
    .map((hop) => {
      const ways = waysBetween(spots[hop.from], spots[hop.station]).map(wayOf);
      return { ...hop, ways, way: ways[0] };
    });
  const details = stations.map(({ place, days }) => (days.length > 1 ? t.dates.list(days) : t.day(place.day, place.time)));
  // 앞의 여덟 자리는 한 줄, 뒤의 여덟 자리는 두 줄로 적은 이름이다
  const seats = stations.map(({ place }, i) =>
    [[place.name], fold(place.name)].flatMap((whole): Label[] => {
      if (!whole) return [];
      const rows = whole.map((row) => cut(row, nameSize, NAME));
      const width = Math.max(widthOf(details[i], 10 * scale), ...rows.map((row) => widthOf(row, nameSize)));
      return seatsOf(spots[i], width, height + (rows.length - 1) * rowGap).map((seat) => ({ ...seat, rows }));
    })
  );
  // 처음에는 종이 안에 들어오는 옆자리에 둔다. 줄이 다 달라서 이때는 겹치는 이름이 없다
  const firstSeats = seats.map(([right, left]) => (right.right <= WIDTH - EDGE ? right : left));
  let labels = firstSeats;

  const wayCost = (hop: (typeof hops)[number], { points, dots, box }: Way) => {
    let cost = points.length;
    for (const dot of dots) {
      spots.forEach((spot, i) => {
        if (i !== hop.from && i !== hop.station && near(dot, spot, 17)) cost += 20;
      });
      for (const label of labels) if (inside(dot, label, 6)) cost += ON_LINE;
    }
    for (const other of hops) {
      if (other === hop || !overlap(box, other.way.box)) continue;
      for (const dot of dots) {
        if (near(dot, points[0], 16) || near(dot, points[points.length - 1], 16)) continue;
        if (other.way.dots.some((d) => near(d, dot, 8))) cost += 3;
      }
    }
    return cost;
  };
  const seatCost = (own: number, seat: Label, order: number) => {
    let cost = [0, 0, 5, 5, 5, 5, 8, 8][order % 8] + (order < 8 ? 0 : 4);
    if (seat.rows.some((row) => row.endsWith('…'))) cost += 10;
    cost += 50 * (Math.max(0, EDGE - seat.left) + Math.max(0, seat.right - WIDTH + EDGE));
    cost += 50 * (Math.max(0, AREA.top - 40 - seat.top) + Math.max(0, seat.bottom - AREA.bottom - 22));
    labels.forEach((label, i) => {
      if (i !== own && overlap(seat, label)) cost += 5000;
    });
    spots.forEach((spot, i) => {
      if (i !== own && inside(spot, seat, 9)) cost += 120;
    });
    for (const { way } of hops) for (const dot of way.dots) if (inside(dot, seat, 6)) cost += ON_LINE;
    return cost;
  };

  // 선과 이름이 서로 비켜 가도록 번갈아 고른다. 처음 놓는 모양에 따라 결과가 달라서 네 번 해 보고 나은 것을 쓴다
  let chosen = { cost: Infinity, ways: hops.map((hop) => hop.way), labels };
  for (let start = 0; start < 4; start++) {
    hops.forEach((hop) => (hop.way = hop.ways[start % hop.ways.length]));
    labels = firstSeats;
    for (let round = 0; round < 3; round++) {
      seats.forEach((options, i) => {
        const seat = best(options, (option, order) => seatCost(i, option, order));
        labels = labels.with(i, seat);
      });
      hops.forEach((hop) => (hop.way = best(hop.ways, (way) => wayCost(hop, way))));
    }
    const cost =
      hops.reduce((sum, hop) => sum + wayCost(hop, hop.way), 0) +
      labels.reduce((sum, label, i) => sum + seatCost(i, label, seats[i].indexOf(label)), 0);
    if (cost < chosen.cost) chosen = { cost, ways: hops.map((hop) => hop.way), labels };
  }
  hops.forEach((hop, i) => (hop.way = chosen.ways[i]));
  labels = chosen.labels;

  const days = [...new Set(hops.map((hop) => hop.day))].sort((a, b) => a - b);
  const badges: Poster['badges'] = [];
  if (new Set(visits.map((visit) => visit.day)).size > 1) {
    for (const day of days) {
      const dots = hops.filter((hop) => hop.day === day).flatMap((hop) => hop.way.dots);
      const clear = (dot: XY) =>
        Math.min(
          ...spots.map((spot) => far(spot, dot) - 10),
          ...badges.map((badge) => far(badge, dot) - 12),
          ...labels.map((label) => Math.max(label.left - dot.x, dot.x - label.right, label.top - dot.y, dot.y - label.bottom)),
          // 다른 날 노선 위에 놓으면 어느 날 번호인지 헷갈린다
          ...hops.filter((hop) => hop.day !== day).flatMap((hop) => hop.way.dots.map((d) => far(d, dot))),
          24
        );
      badges.push({ day, ...best(dots, (dot) => -clear(dot)) });
    }
  }

  return {
    scale,
    nameSize,
    rowGap,
    lines: hops.map(({ day, planned, way }) => ({ day, planned, points: way.points })),
    stations: spots.map((spot, i) => {
      const touched = new Set(hops.filter((hop) => hop.from === i || hop.station === i).map((hop) => hop.day));
      return { ...spot, day: touched.size > 1 ? undefined : ([...touched][0] ?? stations[i].place.day) };
    }),
    labels: labels.map((label, i) => ({ ...label, detail: details[i] })),
    badges,
  };
}
