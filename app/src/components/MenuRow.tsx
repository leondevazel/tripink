import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/Text';
import { themed } from '@/lib/useTheme';

type Props = { label: string; hint?: string; danger?: boolean; right?: ReactNode; onPress?: () => void };

export function MenuRow({ label, hint, danger, right, onPress }: Props) {
  const styles = useStyles();
  const text = (
    <View style={styles.text}>
      <Text style={[styles.label, danger && styles.danger]}>{label}</Text>
      {hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
  if (!onPress) {
    return (
      <View style={styles.row}>
        {text}
        {right}
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {text}
      {right}
    </Pressable>
  );
}

const useStyles = themed(({ INK, SUB, DANGER, LAND }) => ({
  row: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 24, paddingVertical: 8 },
  pressed: { backgroundColor: LAND },
  text: { flex: 1 },
  label: { fontSize: 17, lineHeight: 24, fontWeight: '500', color: INK },
  danger: { color: DANGER },
  hint: { fontSize: 14, lineHeight: 20, color: SUB },
}));
