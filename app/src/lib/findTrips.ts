import { CITIES } from './cities.ts';
import { addDays, dayOf, startOfDay } from './days.ts';
import type { Spot } from './route.ts';
import { lang } from './words.ts';

// 카메라로 찍은 사진이 아니면(메신저로 받은 사진) 위치가 거의 없다
export type Shot = { id: string; uri: string; takenAt: number; camera?: boolean };
export type FoundTrip = { start: Date; end: Date; photos: number; cover: Shot; city?: string };
type Day = { date: Date; shots: Shot[]; place?: Spot };

const FAR = 50;
const CITY_RANGE = 60;
// 사진을 안 찍은 날이 이틀까지 끼어 있어도 같은 여행으로 본다
const GAP = 3;
// 한 달이 넘으면 여행보다는 이사나 출장이다
const LONGEST = 30;
const AT_ONCE = 4;

export function kilometers(a: Spot, b: Spot) {
  const rad = Math.PI / 180;
  const [dLat, dLng] = [(b.latitude - a.latitude) * rad, (b.longitude - a.longitude) * rad];
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function splitDays(shots: Shot[]): Day[] {
  const days = new Map<number, Day>();
  for (const shot of shots) {
    const date = startOfDay(shot.takenAt);
    const day = days.get(date.getTime()) ?? { date, shots: [] };
    day.shots.push(shot);
    days.set(date.getTime(), day);
  }
  return [...days.values()].sort((a, b) => a.date.getTime() - b.date.getTime());
}

function camera(shots: Shot[]) {
  const own = shots.filter((shot) => shot.camera);
  return own.length > 0 ? own : shots;
}

// 여러 주에 걸쳐 사진이 있는 곳이 평소 지내는 곳이다. 날 수로 세면 사진을 많이 찍은 긴 여행이 이길 수 있다
function homeOf(days: Day[]): Spot | undefined {
  let home: Spot | undefined;
  let most = 0;
  for (const { place } of days) {
    if (!place) continue;
    const near = days.filter((day) => day.place && kilometers(day.place, place) <= FAR);
    const weeks = new Set(near.map((day) => Math.floor(day.date.getTime() / (7 * 24 * 60 * 60 * 1000)))).size;
    if (weeks > most) [home, most] = [place, weeks];
  }
  return home;
}

function cityOf(days: Day[]) {
  const counts = new Map<string, number>();
  for (const { place } of days) {
    if (!place) continue;
    const away = CITIES.map(([ko, en, latitude, longitude]) => ({
      name: lang === 'ko' ? ko : en,
      km: kilometers(place, { latitude, longitude }),
    }));
    const { name, km } = away.reduce((a, b) => (b.km < a.km ? b : a));
    if (km <= CITY_RANGE) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
}

export type Scan = { done: number; total: number; date: Date };

// 하루에 사진 한 장만 위치를 본다. 다 열어 보면 몇 만 장이라 너무 오래 걸린다.
// 중간에 그만두면 null을 돌려준다
export async function findTrips(
  shots: Shot[],
  locate: (shot: Shot) => Promise<Spot | undefined>,
  onProgress: (scan: Scan) => void = () => {},
  signal?: AbortSignal
): Promise<FoundTrip[] | null> {
  const days = splitDays(shots);

  async function placeOf(tries: Shot[]) {
    for (const shot of new Set(tries)) {
      const place = await locate(shot);
      if (place) return place;
    }
  }

  let done = 0;
  const waiting = [...days].reverse();
  async function work() {
    for (let day = waiting.shift(); day && !signal?.aborted; day = waiting.shift()) {
      const shots = camera(day.shots);
      day.place = await placeOf([0.5, 0.25, 0.75].map((share) => shots[Math.floor(shots.length * share)]));
      onProgress({ done: ++done, total: days.length, date: day.date });
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, work));
  if (signal?.aborted) return null;

  const home = homeOf(days);
  if (!home) return [];
  const isFar = (place?: Spot) => place !== undefined && kilometers(place, home) > FAR;

  const runs: Day[][] = [];
  let run: Day[] = [];
  for (const day of days) {
    if (!day.place) continue;
    if (!isFar(day.place)) {
      run = [];
      continue;
    }
    if (run.length === 0 || dayOf(day.date, run[run.length - 1].date) - 1 > GAP) runs.push((run = []));
    run.push(day);
  }

  const dayAt = (date: Date) => days.find((day) => day.date.getTime() === date.getTime());
  const found = [];
  for (const away of runs) {
    let [first, last] = [away[0].date, away[away.length - 1].date];
    // 떠나는 날 아침과 돌아온 날 저녁에는 집에서도 사진을 찍는다. 그날의 반대쪽 끝도 본다
    const [before, after] = [dayAt(addDays(first, -1)), dayAt(addDays(last, 1))];
    if (before && isFar(await placeOf(camera(before.shots).slice(-1)))) first = before.date;
    if (after && isFar(await placeOf(camera(after.shots).slice(0, 1)))) last = after.date;
    const length = dayOf(last, first);
    if (length < 2 || length > LONGEST) continue;
    const inside = days.filter(({ date }) => date >= first && date <= last).flatMap((day) => day.shots);
    const shots = camera(away[Math.floor(away.length / 2)].shots);
    found.push({
      start: first,
      end: last,
      photos: inside.length,
      cover: shots[Math.floor(shots.length / 2)],
      city: cityOf(away),
    });
  }
  return signal?.aborted ? null : found.reverse();
}
