import { StyleSheet, useColorScheme } from 'react-native';

import { type Colors, DARK, LIGHT } from './theme';

type Styles = Parameters<typeof StyleSheet.create>[0];

export const useColors = (): Colors => (useColorScheme() === 'dark' ? DARK : LIGHT);

// 밝은 화면용과 어두운 화면용을 한 벌씩 만들어 두고, 지금 화면에 맞는 쪽을 쓴다
export function themed<T extends Styles>(make: (colors: Colors) => T & Styles) {
  const [light, dark] = [StyleSheet.create<T>(make(LIGHT)), StyleSheet.create<T>(make(DARK))];
  return function useStyles() {
    return useColorScheme() === 'dark' ? dark : light;
  };
}
