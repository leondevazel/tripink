import { File, Paths } from 'expo-file-system';
import { Appearance, AppState } from 'react-native';

import { createStore, useStore } from './store';
import { lang, type Lang, phoneLang, speak } from './words';

// 고르지 않은 것은 폰 설정을 따른다
type Settings = { lang?: Lang; look?: 'light' | 'dark' };

const file = new File(Paths.document, 'settings.json');

function load(): Settings {
  try {
    return JSON.parse(file.textSync());
  } catch {
    return {};
  }
}

function apply({ lang, look }: Settings) {
  speak(lang ?? phoneLang());
  Appearance.setColorScheme(look ?? 'auto');
}

const store = createStore(load());
apply(store.get());

export const useSettings = () => useStore(store);

export function changeSettings(changes: Settings) {
  const next = { ...store.get(), ...changes };
  apply(next);
  file.writeSync(JSON.stringify(next));
  store.set(next);
}

// 폰의 언어를 바꾸고 돌아오면 앱도 따라 바꾼다
AppState.addEventListener('change', (state) => {
  if (state !== 'active' || store.get().lang || phoneLang() === lang) return;
  speak(phoneLang());
  store.set({ ...store.get() });
});
