import { Pressable, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { Icon } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { isPlanned, type Stop, stopDay } from '@/lib/stops';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

type Props = { stop: Stop; start: Date; before?: Stop; after?: Stop; onMove: (stop: Stop) => void };

// 일본 역명판의 띠. 가운데가 이 장소, 양옆이 앞뒤 장소라서 누르면 그리로 간다
export function StationBand({ stop, start, before, after, onMove }: Props) {
  const { dayColor } = useColors();
  const styles = useStyles();
  const day = stopDay(stop, start);
  return (
    <View>
      <View style={styles.band}>
        <Half color={before && dayColor(day)} planned={isPlanned(stop)} />
        <Half color={after && dayColor(stopDay(after, start))} planned={after && isPlanned(after)} />
        <View style={[styles.here, { borderColor: dayColor(day) }]} />
      </View>
      <View style={styles.sides}>
        <Side stop={before} label={t.trip.before} onMove={onMove} />
        <Side stop={after} label={t.trip.after} right onMove={onMove} />
      </View>
    </View>
  );
}

// 지도처럼 아직 안 간 길은 점선이다
const Half = ({ color, planned }: { color?: string; planned?: boolean }) => (
  <Svg width="50%" height={8}>
    {color && (
      <Line
        x1={planned ? 8 : 0}
        x2="100%"
        y1={4}
        y2={4}
        stroke={color}
        strokeWidth={8}
        strokeLinecap={planned ? 'round' : 'butt'}
        strokeDasharray={planned ? '0.1 14' : undefined}
      />
    )}
  </Svg>
);

type SideProps = { stop?: Stop; label: string; right?: boolean; onMove: (stop: Stop) => void };

function Side({ stop, label, right, onMove }: SideProps) {
  const { SUB } = useColors();
  const styles = useStyles();
  if (!stop) return <View style={styles.side} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${stop.name}`}
      onPress={() => onMove(stop)}
      style={({ pressed }) => [styles.side, right && styles.right, pressed && styles.pressed]}>
      <Icon name={right ? 'next' : 'back'} size={16} color={SUB} />
      <Text numberOfLines={1} style={[styles.name, right && styles.rightName]}>
        {stop.name}
      </Text>
    </Pressable>
  );
}

const useStyles = themed(({ PAPER, INK }) => ({
  band: { height: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  here: { position: 'absolute', width: 22, height: 22, borderRadius: 11, borderWidth: 5, backgroundColor: PAPER },
  sides: { flexDirection: 'row', justifyContent: 'space-between' },
  side: { flexShrink: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16 },
  right: { flexDirection: 'row-reverse' },
  pressed: { opacity: 0.5 },
  name: { flexShrink: 1, fontSize: 15, lineHeight: 22, fontWeight: '500', color: INK },
  rightName: { textAlign: 'right' },
}));
