import { en } from './en.ts';
import { ko } from './ko.ts';

export type Lang = 'ko' | 'en';

// 폰이 한국어가 아니면 영어로 보여준다
export const phoneLang = (): Lang => (/^ko\b/.test(Intl.DateTimeFormat().resolvedOptions().locale) ? 'ko' : 'en');

export let lang = phoneLang();
export let t = lang === 'ko' ? ko : en;

export function speak(next: Lang) {
  lang = next;
  t = next === 'ko' ? ko : en;
}
