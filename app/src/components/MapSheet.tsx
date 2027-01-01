import { type ReactNode, useEffect } from 'react';
import { type AccessibilityActionEvent, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { themed } from '@/lib/useTheme';
import { t } from '@/lib/words';

const FLING = 600;

type Props = {
  // 판이 멈추는 높이. 낮은 것부터 적는다
  stops: number[];
  // 몇 번째 높이에 있는지. -1이면 화면 아래로 숨는다
  at: number;
  onMove: (at: number) => void;
  header: ReactNode;
  // 지금 높이에서 화면 밖으로 내려간 만큼을 목록 끝에 비워 둬야 마지막 줄까지 볼 수 있다
  children: (below: number) => ReactNode;
};

export function MapSheet({ stops, at, onMove, header, children }: Props) {
  const styles = useStyles();
  const full = stops[stops.length - 1];
  const rest = at < 0 ? full + 40 : full - stops[at];
  const top = useSharedValue(rest);

  useEffect(() => {
    top.set(withTiming(rest, { duration: 260 }));
  }, [rest, top]);

  const pan = usePanGesture({
    activeOffsetY: [-6, 6],
    onUpdate: ({ changeY }) => {
      'worklet';
      top.set(Math.max(0, Math.min(top.get() + changeY, full - stops[0])));
    },
    onDeactivate: ({ velocityY }) => {
      'worklet';
      const height = full - top.get() - (Math.abs(velocityY) > FLING ? Math.sign(velocityY) * 160 : 0);
      let next = 0;
      stops.forEach((stop, i) => {
        if (Math.abs(stop - height) < Math.abs(stops[next] - height)) next = i;
      });
      top.set(withTiming(full - stops[next], { duration: 220 }));
      scheduleOnRN(onMove, next);
    },
  });
  const moved = useAnimatedStyle(() => ({ transform: [{ translateY: top.get() }] }));

  const step = ({ nativeEvent }: AccessibilityActionEvent) =>
    onMove(Math.max(0, Math.min(at + (nativeEvent.actionName === 'increment' ? 1 : -1), stops.length - 1)));

  return (
    <Animated.View style={[styles.sheet, { height: full }, moved]}>
      <GestureDetector gesture={pan}>
        <View>
          <View
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={t.trip.listHeight}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={step}
            style={styles.grab}>
            <View style={styles.grip} />
          </View>
          {header}
        </View>
      </GestureDetector>
      <View style={styles.body}>{children(at < 0 ? 0 : rest)}</View>
    </Animated.View>
  );
}

const useStyles = themed(({ PAPER, WAITING }) => ({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: PAPER,
    boxShadow: '0 -4px 24px rgba(20, 33, 58, 0.14)',
  },
  grab: { height: 24, alignItems: 'center', paddingTop: 10 },
  grip: { width: 40, height: 4, borderRadius: 2, backgroundColor: WAITING },
  body: { flex: 1, overflow: 'hidden' },
}));
