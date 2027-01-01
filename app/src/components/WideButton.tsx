import { Pressable } from 'react-native';

import { Text } from '@/components/Text';
import { themed } from '@/lib/useTheme';

type Props = { label: string; quiet?: boolean; disabled?: boolean; onPress: () => void };

export function WideButton({ label, quiet, disabled, onPress }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        quiet && styles.quiet,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}>
      <Text style={[styles.label, quiet && styles.quietLabel, disabled && styles.disabledLabel]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, TRACK, SOFT }) => ({
  button: { minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 16, backgroundColor: INK },
  quiet: { backgroundColor: SOFT },
  disabled: { backgroundColor: TRACK },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  label: { textAlign: 'center', fontSize: 17, lineHeight: 24, fontWeight: '700', color: PAPER },
  quietLabel: { color: INK },
  disabledLabel: { color: SUB },
}));
