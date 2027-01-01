import { useSyncExternalStore } from 'react';

// 여러 화면이 같이 보는 값. 바뀌면 보고 있던 화면이 모두 다시 그려진다
export function createStore<T>(value: T) {
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

type Store<T> = ReturnType<typeof createStore<T>>;

export const useStore = <T>(store: Store<T>) => useSyncExternalStore(store.subscribe, store.get);
