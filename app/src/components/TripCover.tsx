import { Pressable, StyleSheet, View } from 'react-native';

import { PhotoImage } from '@/components/PhotoImage';
import { RouteSketch } from '@/components/RouteSketch';
import { Text } from '@/components/Text';
import { formatDate, formatSpan, fromKey } from '@/lib/days';
import { coverOf, isPlanned, stationsOf } from '@/lib/stops';
import type { Trip } from '@/lib/trips';
import { themed } from '@/lib/useTheme';
import { t } from '@/lib/words';

const HEIGHT = 232;
const STAMP = 104;

type Props = { trip: Trip; width: number; onPress: () => void };

// 대표 사진 위에 그 여행의 노선을 우표처럼 붙인다. 사진이 없는 계획은 노선만 크게 보여준다
export function TripCover({ trip, width, onPress }: Props) {
  const styles = useStyles();
  const [start, end] = [fromKey(trip.start), fromKey(trip.end)];
  const stations = stationsOf(trip);
  const cover = coverOf(trip);
  const planning = trip.photos.length === 0 && (trip.stops ?? []).every(isPlanned);
  const photos = trip.photos.filter((photo) => !photo.hidden).length;
  const count = planning ? t.plannedPlaces(stations.length) : t.photos(photos);
  const when = trip.start === trip.end ? formatDate(start) : t.dates.fromTo(formatDate(start), formatDate(end));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${trip.title}, ${when}, ${count}`}
      onPress={onPress}
      style={({ pressed }) => [{ width }, pressed && styles.pressed]}>
      <View style={styles.picture}>
        {cover ? (
          <>
            <PhotoImage photo={cover} contentFit="cover" style={styles.photo} />
            {stations.length > 1 && (
              <View style={styles.stamp}>
                <RouteSketch stations={stations} width={STAMP} height={STAMP} />
              </View>
            )}
          </>
        ) : stations.length > 0 ? (
          <RouteSketch large stations={stations} width={width - 48} height={HEIGHT - 32} />
        ) : (
          <Text style={styles.empty}>{t.noPlaces}</Text>
        )}
      </View>
      <Text numberOfLines={1} style={styles.title}>
        {trip.title}
      </Text>
      <Text style={styles.about}>{t.dates.summary(formatSpan(start, end), count)}</Text>
    </Pressable>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, LAND, LIFT }) => ({
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  picture: { height: HEIGHT, alignItems: 'center', justifyContent: 'center', borderRadius: 20, overflow: 'hidden', backgroundColor: LAND },
  photo: { ...StyleSheet.absoluteFill },
  stamp: { position: 'absolute', right: 12, bottom: 12, width: STAMP, height: STAMP, borderRadius: 14, backgroundColor: PAPER, boxShadow: LIFT },
  empty: { fontSize: 15, lineHeight: 22, color: SUB },
  title: { marginTop: 12, marginHorizontal: 4, fontSize: 21, lineHeight: 29, fontWeight: '700', letterSpacing: -0.4, color: INK },
  about: { marginHorizontal: 4, fontSize: 15, lineHeight: 22, color: SUB },
}));
