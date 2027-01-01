import { t } from './words.ts';

const DAY_MS = 24 * 60 * 60 * 1000;

export function startOfDay(date: Date | number) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

// 서머타임이 있는 곳에서는 하루가 23시간이나 25시간일 수 있어서 반올림한다
export function dayOf(time: Date | number, start: Date) {
  return Math.round((startOfDay(time).getTime() - startOfDay(start).getTime()) / DAY_MS) + 1;
}

// 서버와 주고받는 날짜 모양 (2026-11-20)
export const toKey = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

export function fromKey(key: string) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

// 2026년 11월 20일 ~ 22일
export const formatSpan = (start: Date, end: Date) => t.dates.span(start, end);

export type Range = { start: Date; end: Date };

// 달력에서 누르는 순서대로 가는 날, 오는 날이 된다. 둘 다 정해진 뒤에 누르면 처음부터 다시 고른다
export function pickDay(range: Range | null, day: Date): Range {
  if (!range || range.end > range.start || day < range.start) return { start: day, end: day };
  return { start: range.start, end: day };
}

// 11월 20일 금
export const formatDate = (d: Date) => t.dates.date(d);

// 1430이나 9:5처럼 적어도 알아듣는다. 시각이 아니면 null
export function readTime(text: string) {
  const digits = text.replace(/\D/g, ' ').trim().split(/\s+/);
  const [hour, minute = '0'] = digits.length > 1 ? digits : [digits[0].slice(0, -2), digits[0].slice(-2)];
  if (!/^\d{1,2}$/.test(hour) || !/^\d{1,2}$/.test(minute) || Number(hour) > 23 || Number(minute) > 59) return null;
  return `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
}

export function atTime(day: Date, time: string) {
  const [hour, minute] = time.split(':').map(Number);
  return new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute).getTime();
}

export const formatTime = (ms: number) => {
  const d = new Date(ms);
  return [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':');
};
