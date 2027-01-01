import { Pressable } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { themed, useColors } from '@/lib/useTheme';

const ICONS = {
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6L6 18',
  more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
  edit: 'M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19 4 20zM14.5 6l3.5 3.5',
  plus: 'M12 5v14M5 12h14',
  share: 'M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V20h14v-7.5',
  settings: 'M4 7h9.5M18 7h2M4 17h2M10.5 17H20M13.6 7a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 0 0-4.4 0M6 17a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 0 0-4.4 0',
  pin: 'M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21zM14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  street: 'M14.2 5a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0zM8.5 15v-3a3.5 3.5 0 0 1 7 0v3M10.5 14.5V21M13.5 14.5V21',
};

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 24, color }: { name: IconName; size?: number; color?: string }) {
  const { INK } = useColors();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={ICONS[name]}
        fill="none"
        stroke={color ?? INK}
        strokeWidth={name === 'more' ? 3.2 : 2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

type Props = {
  icon: IconName;
  label: string;
  color?: string;
  // 지도나 사진 위에 뜨는 동그라미
  floating?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

export function IconButton({ icon, label, color, floating, disabled, onPress }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        floating && styles.floating,
        pressed && (floating ? styles.floatingPressed : styles.pressed),
        disabled && styles.disabled,
      ]}>
      <Icon name={icon} color={color} />
    </Pressable>
  );
}

const useStyles = themed(({ PAPER, SOFT, LIFT }) => ({
  button: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  floating: { borderRadius: 24, backgroundColor: PAPER, boxShadow: LIFT },
  pressed: { opacity: 0.5 },
  floatingPressed: { backgroundColor: SOFT },
  disabled: { opacity: 0.25 },
}));
