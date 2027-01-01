import { addDays, atTime, dayOf, formatTime, fromKey, startOfDay } from './days.ts';
import { located, type Photo } from './photos.ts';
import type { Point } from './route.ts';
import type { Trip } from './trips.ts';
import { t } from './words.ts';

export type Stop = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  // 다녀온 곳에만 있다
  arrivedAt?: number;
  // 계획했던 곳에만 있다
  planDay?: number;
  planTime?: string;
  memo: string;
  // 링크와 포스터에 넣지 않는 곳
  isPrivate?: boolean;
};

export const stopDay = (stop: Stop, start: Date) =>
  stop.arrivedAt === undefined ? (stop.planDay ?? 1) : dayOf(stop.arrivedAt, start);

export const isPlanned = (stop: Stop) => stop.arrivedAt === undefined;

export const photosOf = (trip: Trip, stopId?: number) =>
  trip.photos.filter((photo) => photo.stopId === stopId && !photo.hidden);

// 다른 사람에게 보여주는 여행. 숨긴 곳은 사진까지 뺀다
export function openTrip(trip: Trip): Trip {
  const hidden = new Set(trip.stops?.flatMap((stop) => (stop.isPrivate ? [stop.id] : [])));
  return {
    ...trip,
    stops: trip.stops?.filter((stop) => !hidden.has(stop.id)),
    photos: trip.photos.filter((photo) => !photo.stopId || !hidden.has(photo.stopId)),
  };
}

export const hasOpenStop = (trip: Trip) => trip.stops?.some((stop) => !stop.isPrivate) ?? false;

// 지도에 놓는 점. 장소가 있으면 장소를, 아직 묶기 전이면 위치 있는 사진을 쓴다
export type Station = Point & { id: string; stop?: Stop; photo?: Photo };

export function stationsOf(trip: Trip): Station[] {
  const start = fromKey(trip.start);
  if (!trip.stops) return located(trip.photos).map((photo) => ({ ...photo, photo }));
  return trip.stops.map((stop) => ({
    id: String(stop.id),
    day: stopDay(stop, start),
    planned: isPlanned(stop),
    latitude: stop.latitude,
    longitude: stop.longitude,
    stop,
    photo: photosOf(trip, stop.id)[0],
  }));
}

// 여행을 대표하는 사진. 사진을 가장 많이 찍은 곳의 첫 장이다
export function coverOf(trip: Trip) {
  const shown = trip.photos.filter((photo) => !photo.hidden);
  const counts = new Map<number, number>();
  for (const { stopId } of shown) if (stopId !== undefined) counts.set(stopId, (counts.get(stopId) ?? 0) + 1);
  const [most] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [];
  return shown.find((photo) => photo.stopId === most);
}

// 다녀온 곳은 도착한 시각, 계획만 한 곳은 적어 둔 시각
export const stopTime = (stop: Stop) => (stop.arrivedAt === undefined ? stop.planTime : formatTime(stop.arrivedAt));

// 사진 없이 다녀온 곳은 도착한 시각을 모른다. 오늘이면 지금, 아니면 그날 마지막으로 간 곳 바로 뒤로 잡는다
export function guessArrival(trip: Trip, day: number, planTime?: string, now = Date.now()) {
  const start = fromKey(trip.start);
  const date = addDays(start, day - 1);
  if (startOfDay(now).getTime() === date.getTime()) return now;
  if (planTime) return atTime(date, planTime);
  const been = (trip.stops ?? []).flatMap((s) => (s.arrivedAt && stopDay(s, start) === day ? [s.arrivedAt] : []));
  if (been.length === 0) return atTime(date, '12:00');
  return Math.min(Math.max(...been) + 60_000, atTime(date, '23:59'));
}

// 지난 날에 넣은 곳은 다녀온 곳, 오늘이나 앞으로 갈 날에 넣은 곳은 계획이다
export const isPast = (trip: Trip, day: number, now = Date.now()) =>
  addDays(fromKey(trip.start), day - 1) < startOfDay(now);

// 목록에서 끌어 놓은 자리로 옮긴다. 다녀온 곳은 시각은 그대로 두고 날짜만 바꾼다
export function moveStop(trip: Trip, id: number, day: number, order: number): Stop[] {
  const start = fromKey(trip.start);
  const stops = trip.stops ?? [];
  const moved = stops.find((stop) => stop.id === id);
  if (!moved) return stops;
  const date = addDays(start, day - 1);
  const next =
    moved.arrivedAt === undefined
      ? { ...moved, planDay: day }
      : { ...moved, arrivedAt: stopDay(moved, start) === day ? moved.arrivedAt : atTime(date, formatTime(moved.arrivedAt)) };
  const rest = stops.filter((stop) => stop.id !== id);
  const today = rest.filter((stop) => stopDay(stop, start) === day);
  today.splice(order, 0, next);
  const before = rest.filter((stop) => stopDay(stop, start) < day);
  return [...before, ...today, ...rest.filter((stop) => stopDay(stop, start) > day)];
}

export function describeStop(stop: Stop, start: Date, photos: number) {
  const when = t.day(stopDay(stop, start), stopTime(stop));
  return [when, isPlanned(stop) && t.planned, photos > 0 && t.photos(photos)].filter(Boolean).join(', ');
}

export function countStops(trip: Trip) {
  const stops = trip.stops ?? [];
  if (stops.every(isPlanned)) return t.plannedPlaces(stops.length);
  const photos = trip.photos.filter((photo) => !photo.hidden).length;
  return photos > 0 ? `${t.places(stops.length)}, ${t.photos(photos)}` : t.places(stops.length);
}

export function describeTrip(trip: Trip) {
  const stops = trip.stops ?? [];
  if (stops.length === 0) return t.noPlaces;
  const planned = stops.filter((stop) => stop.planDay !== undefined);
  const been = planned.filter((stop) => !isPlanned(stop)).length;
  if (been > 0 && planned.length > 0) return t.trip.visited(been, planned.length);
  return countStops(trip);
}
