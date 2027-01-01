import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { WideButton } from '@/components/WideButton';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

const AnimatedPath = Animated.createAnimatedComponent(Path);

// 390 x 480 크기로 그린 사흘짜리 노선. 셋째 날은 화면 위로 계속 이어진다
const ART = { width: 390, height: 480 };
const DAYS = [
  { d: 'M58 400V332L142 248H180', length: 68 + 118.8 + 38, station: [58, 400], label: [84, 382] },
  { d: 'M180 248H214L282 180V126', length: 34 + 96.2 + 54, station: [180, 248], label: [150, 276] },
  { d: 'M282 126V78L202 -2V-540', length: 48 + 113.1 + 538, station: [282, 126], label: [188, 108] },
] as const;
const ROADS = 'M-20 96H410M-20 208H410M-20 330H410M-20 452H410M40 -200V520M128 -200V520M250 -200V520M350 -200V520';
const ALLEYS = 'M-20 40H410M-20 152H410M-20 268H410M-20 392H410M84 -200V520M196 -200V520M300 -200V520';

type Props = { onStart: () => void; onPlan?: () => void; onLogin?: () => void; onSettings: () => void };

export function Welcome({ onStart, onPlan, onLogin, onSettings }: Props) {
  const { PAPER, MAP, dayColor } = useColors();
  const styles = useStyles();
  const still = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [area, setArea] = useState({ width: 0, height: 0 });
  const drawn = useSharedValue(still ? DAYS.length : 0);
  const size = Math.max(area.width / ART.width, Math.min(area.height / ART.height, 1.2));
  const left = (area.width - ART.width * size) / 2;
  const top = area.height - ART.height * size;

  useEffect(() => {
    if (still) return;
    drawn.value = withDelay(250, withTiming(DAYS.length, { duration: 2400, easing: Easing.inOut(Easing.cubic) }));
  }, [drawn, still]);

  return (
    <View style={styles.screen}>
      <View style={styles.art} onLayout={({ nativeEvent }) => setArea(nativeEvent.layout)}>
        <Svg width={area.width} height={area.height}>
          <G transform={`translate(${left} ${top}) scale(${size})`}>
            <G transform="rotate(-9 195 240)">
              <Path d={ALLEYS} stroke={MAP.ROAD} strokeWidth={4} />
              <Path d={ROADS} stroke={MAP.ROAD} strokeWidth={10} />
              <Rect x={258} y={216} width={84} height={106} rx={10} fill={MAP.PARK} />
              <Rect x={48} y={-60} width={72} height={148} rx={10} fill={MAP.PARK} />
              <Path d="M-60 210C60 180 90 96 210 78S380 20 460 -40" fill="none" stroke={MAP.WATER} strokeWidth={42} />
            </G>
            {DAYS.map((_, i) => (
              <Stretch key={i} index={DAYS.length - 1 - i} drawn={drawn} />
            ))}
            {DAYS.map(({ station: [x, y] }, i) => (
              <Circle key={i} cx={x} cy={y} r={15} fill={PAPER} stroke={dayColor(i + 1)} strokeWidth={9} />
            ))}
          </G>
        </Svg>
        {DAYS.map(({ label: [x, y] }, i) => (
          <Label key={i} index={i} drawn={drawn} left={left + x * size} top={top + y * size} />
        ))}
      </View>
      <View style={[styles.settings, { top: insets.top + 12 }]}>
        <IconButton floating icon="settings" label={t.home.settings} onPress={onSettings} />
      </View>
      <View style={[styles.sheet, { paddingBottom: insets.bottom + (onPlan || onLogin ? 8 : 24) }]}>
        <Text accessibilityRole="header" style={styles.title}>
          {t.home.title}
        </Text>
        <Text style={styles.text}>{t.home.text}</Text>
        <WideButton label={t.newTrip} onPress={onStart} />
        <View style={styles.links}>
          {onPlan && (
            <Pressable accessibilityRole="button" onPress={onPlan} style={styles.link}>
              <Text style={styles.linkText}>{t.planTrip}</Text>
            </Pressable>
          )}
          {onLogin && (
            <Pressable accessibilityRole="button" onPress={onLogin} style={styles.link}>
              <Text style={styles.linkText}>{t.logIn}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

function Stretch({ index, drawn }: { index: number; drawn: SharedValue<number> }) {
  const { PAPER, dayColor } = useColors();
  const { d, length } = DAYS[index];
  const props = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - Math.min(Math.max(drawn.value - index, 0), 1)),
  }));
  const line = { d, fill: 'none', strokeDasharray: `${length} ${length}`, strokeLinejoin: 'round' as const };
  return (
    <>
      <AnimatedPath {...line} stroke={PAPER} strokeWidth={24} animatedProps={props} />
      <AnimatedPath {...line} stroke={dayColor(index + 1)} strokeWidth={16} animatedProps={props} />
    </>
  );
}

function Label({ index, drawn, left, top }: { index: number; drawn: SharedValue<number>; left: number; top: number }) {
  const styles = useStyles();
  const shown = useAnimatedStyle(() => ({ opacity: Math.min(Math.max((drawn.value - index) * 5, 0), 1) }));
  return (
    <Animated.View style={[styles.label, { left, top }, shown]}>
      <Text maxFontSizeMultiplier={1} style={styles.labelText}>
        {t.day(index + 1)}
      </Text>
    </Animated.View>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, LAND, LIFT }) => ({
  screen: { flex: 1, backgroundColor: LAND },
  art: { flex: 1, marginBottom: -28 },
  settings: { position: 'absolute', right: 16 },
  label: { position: 'absolute', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 14, backgroundColor: PAPER, boxShadow: LIFT },
  labelText: { fontSize: 15, lineHeight: 22, fontWeight: '700', color: INK },
  sheet: { paddingTop: 30, paddingHorizontal: 20, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: PAPER },
  title: { marginHorizontal: 4, fontSize: 34, lineHeight: 45, fontWeight: '700', letterSpacing: -1, color: INK },
  text: { marginTop: 10, marginBottom: 24, marginHorizontal: 4, fontSize: 16, lineHeight: 25, color: SUB },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 28 },
  link: { minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: 16, lineHeight: 24, fontWeight: '500', color: INK },
}));
