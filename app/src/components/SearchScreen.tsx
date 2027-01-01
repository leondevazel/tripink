import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@/components/Text';
import { WideButton } from '@/components/WideButton';
import { dayOf, startOfDay } from '@/lib/days';
import type { Progress } from '@/lib/photos';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

type Point = [x: number, y: number];

// 어제 역, 오늘 역, 내일 역 순서로 이어지는 노선
const YESTERDAY: Point = [28, 28];
const TURN_1: Point = [28, 92];
const TODAY: Point = [86, 150];
const TURN_2: Point = [246, 150];
const TOMORROW: Point = [314, 218];
const TRAIN_START = 130;

type Props = { start: Date; days: number; progress: Progress | null; onStop: () => void };

export function SearchScreen({ start, days, progress, onStop }: Props) {
  const { WAITING, TRACK, dayColor } = useColors();
  const styles = useStyles();
  const day = progress ? dayOf(progress.lastTakenAt, start) : 1;
  // 다음 역까지 얼마나 왔는지는 마지막으로 본 사진의 시각으로 정한다
  const minutes = progress ? (progress.lastTakenAt - startOfDay(progress.lastTakenAt).getTime()) / 60000 : 0;
  const train = TRAIN_START + (TURN_2[0] - TRAIN_START) * Math.min(minutes / (24 * 60), 1);
  const countOf = (d: number) => progress?.perDay[d] ?? 0;

  return (
    <SafeAreaView style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        {progress ? t.search.day(day) : t.openingGallery}
      </Text>

      <View style={styles.route}>
        {day > 1 && (
          <>
            <Track from={YESTERDAY} to={TURN_1} color={dayColor(day - 1)} />
            <Track from={TURN_1} to={TODAY} color={dayColor(day - 1)} />
            <Ring at={YESTERDAY} color={dayColor(day - 1)} />
            <Text style={[styles.stop, { left: 64, top: 16 }]}>
              <Text style={styles.bold}>{t.day(day - 1)}</Text> {t.search.count(countOf(day - 1))}
            </Text>
          </>
        )}
        <Track from={TODAY} to={TURN_2} color={TRACK} />
        {day < days && (
          <>
            <Track from={TURN_2} to={TOMORROW} color={TRACK} />
            <Ring at={TOMORROW} color={WAITING} />
            <Text style={[styles.stop, styles.waiting]}>
              <Text style={styles.bold}>{t.day(day + 1)}</Text> {t.search.waiting}
            </Text>
          </>
        )}
        <Track from={TODAY} to={[train, TODAY[1]]} color={dayColor(day)} />
        <Ring at={TODAY} color={dayColor(day)} />
        <View style={[styles.train, { left: train - 21 }]}>
          <View style={styles.window} />
          <View style={styles.window} />
        </View>
        <Text style={[styles.stop, { left: 64, top: 182 }]}>
          <Text style={styles.bold}>{t.day(day)}</Text> {t.search.count(countOf(day))}
        </Text>
      </View>

      <View style={styles.counts}>
        <Count label={t.search.checked} value={progress ? t.search.checkedOf(progress.checked, progress.total) : t.search.count(0)} />
        <Count label={t.search.located} value={t.search.count(progress?.located ?? 0)} />
      </View>
      <WideButton label={t.cancel} quiet onPress={onStop} />
    </SafeAreaView>
  );
}

function Track({ from, to, color }: { from: Point; to: Point; color: string }) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy) + 12;
  return (
    <View
      style={{
        position: 'absolute',
        left: (from[0] + to[0] - length) / 2,
        top: (from[1] + to[1]) / 2 - 6,
        width: length,
        height: 12,
        borderRadius: 6,
        backgroundColor: color,
        transform: [{ rotate: `${Math.atan2(dy, dx)}rad` }],
      }}
    />
  );
}

function Ring({ at, color }: { at: Point; color: string }) {
  const styles = useStyles();
  return <View style={[styles.ring, { left: at[0] - 21, top: at[1] - 21, borderColor: color }]} />;
}

function Count({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.count}>
      <Text style={styles.countLabel}>{label}</Text>
      <Text style={styles.countValue}>{value}</Text>
    </View>
  );
}

const useStyles = themed(({ PAPER, INK, SUB }) => ({
  screen: { flex: 1, paddingHorizontal: 20, paddingTop: 40, paddingBottom: 24, backgroundColor: PAPER },
  title: { fontSize: 30, lineHeight: 40, fontWeight: '700', letterSpacing: -0.8, color: INK, marginLeft: 4 },
  route: { width: 342, height: 246, marginTop: 36, alignSelf: 'center' },
  ring: { position: 'absolute', width: 42, height: 42, borderRadius: 21, borderWidth: 9, backgroundColor: PAPER },
  train: {
    position: 'absolute',
    top: TODAY[1] - 13,
    width: 42,
    height: 26,
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 6,
    backgroundColor: INK,
  },
  window: { width: 11, height: 9, borderRadius: 2, backgroundColor: PAPER },
  stop: { position: 'absolute', fontSize: 16, lineHeight: 24, color: INK },
  waiting: { right: 62, top: 206, color: SUB },
  bold: { fontWeight: '700' },
  counts: {
    flexDirection: 'row',
    gap: 16,
    marginTop: 'auto',
    marginBottom: 32,
    marginHorizontal: 4,
  },
  count: { flexGrow: 1 },
  countLabel: { fontSize: 15, lineHeight: 22, color: SUB },
  countValue: { fontSize: 22, lineHeight: 32, fontWeight: '700', color: INK },
}));
