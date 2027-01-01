import { Pressable, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { PhotoImage } from '@/components/PhotoImage';
import { StationBand } from '@/components/StationBand';
import { Text } from '@/components/Text';
import { WideButton } from '@/components/WideButton';
import { fromKey } from '@/lib/days';
import { describeStop, photosOf, type Stop } from '@/lib/stops';
import type { Trip } from '@/lib/trips';
import { themed } from '@/lib/useTheme';
import { t } from '@/lib/words';

type Props = { trip: Trip; stop: Stop; onMove: (stop: Stop) => void; onOpen: () => void; onClose: () => void };

export function StopCard({ trip, stop, onMove, onOpen, onClose }: Props) {
  const styles = useStyles();
  const stops = trip.stops ?? [];
  const now = stops.indexOf(stop);
  const start = fromKey(trip.start);
  const photos = photosOf(trip, stop.id);

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <Pressable accessibilityRole="button" onPress={onOpen} style={({ pressed }) => [styles.open, pressed && styles.pressed]}>
          {photos.length > 0 && <PhotoImage key={photos[0].id} photo={photos[0]} transition={150} style={styles.photo} />}
          <View style={styles.text}>
            <Text numberOfLines={2} style={styles.name}>
              {stop.name}
            </Text>
            <Text style={styles.detail}>{describeStop(stop, start, photos.length)}</Text>
          </View>
        </Pressable>
        <IconButton icon="close" label={t.close} onPress={onClose} />
      </View>
      <StationBand stop={stop} start={start} before={stops[now - 1]} after={stops[now + 1]} onMove={onMove} />
      <View style={styles.button}>
        <WideButton quiet label={t.trip.details} onPress={onOpen} />
      </View>
    </View>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, LAND }) => ({
  card: { borderRadius: 24, overflow: 'hidden', backgroundColor: PAPER },
  top: { flexDirection: 'row', padding: 12, paddingRight: 4 },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  pressed: { opacity: 0.6 },
  photo: { width: 88, height: 88, borderRadius: 14, backgroundColor: LAND },
  text: { flex: 1, minHeight: 60, justifyContent: 'center', paddingLeft: 2 },
  name: { fontSize: 21, lineHeight: 29, fontWeight: '700', letterSpacing: -0.4, color: INK },
  detail: { marginTop: 2, fontSize: 14, lineHeight: 21, color: SUB },
  button: { paddingHorizontal: 12, paddingBottom: 12 },
}));
