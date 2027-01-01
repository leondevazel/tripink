import { Pressable, StyleSheet } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/components/Text';
import { t } from '@/lib/words';

// 색, 모서리, 문구는 카카오 로그인 디자인 안내를 따른다
export function KakaoButton({ disabled, onPress }: { disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.pressed]}>
      <Svg width={22} height={22} viewBox="0 0 24 24">
        <Path
          d="M12 3.5C6.5 3.5 2 7 2 11.3c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.3.3.6.6.4l4.2-2.8c.5 0 1 .1 1.5.1 5.5 0 10-3.5 10-7.9S17.5 3.5 12 3.5z"
          fill="#000"
        />
      </Svg>
      <Text style={styles.label}>{t.login.kakao}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 12,
    backgroundColor: '#FEE500',
  },
  pressed: { opacity: 0.6 },
  label: { fontSize: 17, lineHeight: 24, fontWeight: '700', color: 'rgba(0, 0, 0, 0.85)' },
});
