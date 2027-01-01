import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  scrollTo,
  type SharedValue,
  useAnimatedRef,
  useAnimatedStyle,
  useFrameCallback,
  useScrollOffset,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { addDays, dayOf, formatDate, fromKey } from '@/lib/days';
import { isPlanned, type Stop, stopDay, stopTime } from '@/lib/stops';
import { reorderStop } from '@/lib/sync';
import { type Trip, useTrips } from '@/lib/trips';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

const ROW = 60;
// 끌다가 화면 끝에 가까워지면 목록이 따라 움직인다
const EDGE = 90;
const SPEED = 9;

export default function OrderPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const trip = useTrips().find((one) => one.id === id);
  return trip?.stops ? <OrderView trip={trip} stops={trip.stops} /> : null;
}

type Row = { key: string; day: number; stop?: Stop };
type Dragging = { key: string; y: number };

function OrderView({ trip, stops }: { trip: Trip; stops: Stop[] }) {
  const styles = useStyles();
  const router = useRouter();
  const start = fromKey(trip.start);
  const days = Array.from({ length: dayOf(fromKey(trip.end), start) }, (_, i) => i + 1);
  // 날짜 제목과 장소를 한 줄로 세운다. 장소가 어느 제목 아래에 놓였는지로 날짜를 안다
  const rows: Row[] = days.flatMap((day) => [
    { key: `day${day}`, day },
    ...stops.filter((stop) => stopDay(stop, start) === day).map((stop) => ({ key: String(stop.id), day, stop })),
  ]);
  const keys = rows.map((row) => row.key);
  const joined = keys.join();

  const list = useAnimatedRef<Animated.ScrollView>();
  const scroll = useScrollOffset(list);
  const height = useSharedValue(0);
  const order = useSharedValue(keys);
  const dragging = useSharedValue<Dragging | null>(null);
  const finger = useSharedValue(0);

  useEffect(() => {
    order.set(joined.split(','));
  }, [joined, order]);

  function place(y: number) {
    'worklet';
    const now = dragging.get();
    if (!now) return;
    const top = Math.max(ROW, Math.min(y, (keys.length - 1) * ROW));
    dragging.set({ ...now, y: top });
    const from = order.get().indexOf(now.key);
    const to = Math.round(top / ROW);
    if (from === to) return;
    const next = order.get().filter((key) => key !== now.key);
    next.splice(to, 0, now.key);
    order.set(next);
  }

  useFrameCallback(() => {
    const now = dragging.get();
    if (!now) return;
    const most = Math.max(0, keys.length * ROW + 40 - height.get());
    const by = finger.get() < EDGE ? -SPEED : finger.get() > height.get() - EDGE ? SPEED : 0;
    const next = Math.max(0, Math.min(scroll.get() + by, most));
    if (next === scroll.get()) return;
    scrollTo(list, 0, next, false);
    place(now.y + next - scroll.get());
  });

  function drop(key: string, sorted: string[]) {
    const at = sorted.indexOf(key);
    const title = sorted.slice(0, at).findLastIndex((other) => other.startsWith('day'));
    const day = Number(sorted[title].slice(3));
    if (sorted.join() !== joined) reorderStop(trip, Number(key), day, at - title - 1);
  }

  // 끌기가 어려운 사람은 화면 읽기 기능의 위로, 아래로 동작으로 옮긴다
  function step(key: string, by: 1 | -1) {
    const from = keys.indexOf(key);
    if (from + by < 1 || from + by >= keys.length) return;
    const next = keys.filter((other) => other !== key);
    next.splice(from + by, 0, key);
    drop(key, next);
  }

  return (
    <SafeAreaView style={styles.screen}>
      <IconButton icon="back" label={t.back} onPress={() => router.back()} />
      <Text accessibilityRole="header" style={styles.title}>
        {t.reorder}
      </Text>
      <Text style={styles.hint}>{t.order.hint}</Text>
      <GestureHandlerRootView style={styles.screen}>
        <Animated.ScrollView ref={list} onLayout={({ nativeEvent }) => height.set(nativeEvent.layout.height)}>
          <View style={{ height: rows.length * ROW + 40 }}>
            {rows.map((row) => (
              <Line key={row.key} id={row.key} order={order} dragging={dragging} first={keys.indexOf(row.key)}>
                {row.stop ? (
                  <StopLine
                    stop={row.stop}
                    day={row.day}
                    onStart={(y) => {
                      'worklet';
                      finger.set(y - scroll.get());
                      dragging.set({ key: row.key, y: order.get().indexOf(row.key) * ROW });
                    }}
                    onMove={(by) => {
                      'worklet';
                      finger.set(finger.get() + by);
                      place((dragging.get()?.y ?? 0) + by);
                    }}
                    onDrop={() => {
                      'worklet';
                      if (!dragging.get()) return;
                      dragging.set(null);
                      scheduleOnRN(drop, row.key, order.get());
                    }}
                    onStep={(by) => step(row.key, by)}
                  />
                ) : (
                  <View style={styles.day}>
                    <Text style={styles.dayText}>
                      {t.day(row.day)} <Text style={styles.date}>{formatDate(addDays(start, row.day - 1))}</Text>
                    </Text>
                  </View>
                )}
              </Line>
            ))}
          </View>
        </Animated.ScrollView>
      </GestureHandlerRootView>
    </SafeAreaView>
  );
}

type LineProps = {
  id: string;
  first: number;
  order: SharedValue<string[]>;
  dragging: SharedValue<Dragging | null>;
  children: React.ReactNode;
};

function Line({ id, first, order, dragging, children }: LineProps) {
  const styles = useStyles();
  const style = useAnimatedStyle(() => {
    const now = dragging.get();
    if (now?.key === id) return { zIndex: 1, elevation: 8, transform: [{ translateY: now.y }, { scale: 1.02 }] };
    const at = order.get().indexOf(id);
    const top = withTiming((at < 0 ? first : at) * ROW, { duration: 180 });
    return { zIndex: 0, elevation: 0, transform: [{ translateY: top }, { scale: 1 }] };
  });
  return <Animated.View style={[styles.line, style]}>{children}</Animated.View>;
}

type StopLineProps = {
  stop: Stop;
  day: number;
  onStart: (y: number) => void;
  onMove: (by: number) => void;
  onDrop: () => void;
  onStep: (by: 1 | -1) => void;
};

function StopLine({ stop, day, onStart, onMove, onDrop, onStep }: StopLineProps) {
  const { SUB, dayColor } = useColors();
  const styles = useStyles();
  const time = stopTime(stop);
  const about = [time, isPlanned(stop) && t.planned].filter(Boolean).join(', ');
  const pan = usePanGesture({
    minDistance: 0,
    onActivate: (event) => {
      'worklet';
      onStart(event.absoluteY);
    },
    onUpdate: (event) => {
      'worklet';
      onMove(event.changeY);
    },
    onFinalize: () => {
      'worklet';
      onDrop();
    },
  });

  return (
    <View
      accessible
      accessibilityLabel={[t.day(day), stop.name, about].filter(Boolean).join(', ')}
      accessibilityActions={[
        { name: 'up', label: t.order.up },
        { name: 'down', label: t.order.down },
      ]}
      onAccessibilityAction={({ nativeEvent }) => onStep(nativeEvent.actionName === 'up' ? -1 : 1)}
      style={styles.stop}>
      <View style={[styles.ring, { borderColor: dayColor(day) }]} />
      <View style={styles.text}>
        <Text numberOfLines={1} style={styles.name}>
          {stop.name}
        </Text>
        {about !== '' && <Text style={styles.time}>{about}</Text>}
      </View>
      <GestureDetector gesture={pan}>
        <View testID={`handle-${stop.id}`} style={styles.handle}>
          <Svg width={24} height={24} viewBox="0 0 24 24">
            <Path d="M5 9h14M5 15h14" stroke={SUB} strokeWidth={2.4} strokeLinecap="round" />
          </Svg>
        </View>
      </GestureDetector>
    </View>
  );
}

const useStyles = themed(({ PAPER, INK, SUB }) => ({
  screen: { flex: 1, backgroundColor: PAPER },
  title: { marginTop: 4, marginHorizontal: 24, fontSize: 28, lineHeight: 38, fontWeight: '700', letterSpacing: -0.7, color: INK },
  hint: { marginTop: 4, marginBottom: 12, marginHorizontal: 24, fontSize: 15, lineHeight: 23, color: SUB },
  line: { position: 'absolute', top: 0, left: 0, right: 0, height: ROW },
  day: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 24, paddingBottom: 6, backgroundColor: PAPER },
  dayText: { fontSize: 18, lineHeight: 26, fontWeight: '700', color: INK },
  date: { fontSize: 15, lineHeight: 23, fontWeight: '400', color: SUB },
  stop: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 24, backgroundColor: PAPER },
  ring: { width: 20, height: 20, borderRadius: 10, borderWidth: 5, backgroundColor: PAPER },
  text: { flex: 1, marginLeft: 14 },
  name: { fontSize: 16, lineHeight: 23, fontWeight: '500', color: INK },
  time: { fontSize: 14, lineHeight: 20, color: SUB },
  handle: { width: 64, height: ROW, alignItems: 'center', justifyContent: 'center' },
}));
