import { Switch } from 'react-native';

import { useColors } from '@/lib/useTheme';

type Props = { label: string; value: boolean; disabled?: boolean; onChange: (value: boolean) => void };

export function Toggle({ label, value, disabled, onChange }: Props) {
  const { dark, PAPER, INK, SUB, WAITING } = useColors();
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      disabled={disabled}
      onValueChange={onChange}
      trackColor={{ true: INK, false: WAITING }}
      // 어두운 바탕에서는 꺼진 손잡이가 바탕에 묻혀서 밝게 칠한다
      thumbColor={dark && !value ? SUB : PAPER}
    />
  );
}
