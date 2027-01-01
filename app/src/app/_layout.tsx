import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { useSettings } from '@/lib/settings';
import { useColors } from '@/lib/useTheme';
import { phoneLang } from '@/lib/words';

export default function RootLayout() {
  const { PAPER } = useColors();
  const { lang = phoneLang() } = useSettings();
  return (
    <>
      <StatusBar style="auto" />
      {/* 언어를 바꾸면 모든 화면을 새 말로 다시 그린다 */}
      <Stack
        key={lang}
        screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: PAPER } }}
      />
    </>
  );
}
