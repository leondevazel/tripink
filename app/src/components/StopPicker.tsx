import { FlatList, Pressable, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Text } from '@/components/Text';
import { fromKey } from '@/lib/days';
import { describeStop, photosOf, type Stop, stopDay } from '@/lib/stops';
import type { Trip } from '@/lib/trips';
import { themed, useColors } from '@/lib/useTheme';

type Props = { trip: Trip; title: string; except?: number; onPick: (stop: Stop) => void; onClose: () => void };

export function StopPicker({ trip, title, except, onPick, onClose }: Props) {
  const { dayColor } = useColors();
  const styles = useStyles();
  const start = fromKey(trip.start);
  return (
    <BottomSheet title={title} onClose={onClose}>
        <FlatList
          data={trip.stops?.filter((stop) => stop.id !== except)}
          keyExtractor={(stop) => String(stop.id)}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => onPick(item)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
              <View style={[styles.ring, { borderColor: dayColor(stopDay(item, start)) }]} />
              <View style={styles.text}>
                <Text numberOfLines={1} style={styles.name}>
                  {item.name}
                </Text>
                <Text style={styles.detail}>{describeStop(item, start, photosOf(trip, item.id).length)}</Text>
              </View>
            </Pressable>
          )}
        />
    </BottomSheet>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, LAND }) => ({
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 24 },
  pressed: { backgroundColor: LAND },
  ring: { width: 20, height: 20, borderRadius: 10, borderWidth: 5, backgroundColor: PAPER },
  text: { flex: 1 },
  name: { fontSize: 16, lineHeight: 23, fontWeight: '500', color: INK },
  detail: { fontSize: 14, lineHeight: 20, color: SUB },
}));
