import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/IconButton';
import { PhotoImage } from '@/components/PhotoImage';
import { Text } from '@/components/Text';
import { formatDate, formatTime } from '@/lib/days';
import type { Photo } from '@/lib/photos';
import { isPlanned, type Stop, stopTime } from '@/lib/stops';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

const THUMB = 104;
const GAP = 6;

type Props = {
  day: number;
  last: boolean;
  date: Date;
  // 그날 사진. 장소로 묶은 여행이면 아직 장소에 들어가지 못한 사진만
  photos: Photo[];
  stops?: { stop: Stop; photos: Photo[] }[];
  open: boolean;
  onPress: () => void;
  onPick: (photo: Photo) => void;
  onStop: (stop: Stop) => void;
  onLoose: () => void;
  onAdd: () => void;
};

export function DayRow({ day, last, date, photos, stops, open, onPress, onPick, onStop, onLoose, onAdd }: Props) {
  const { dayColor } = useColors();
  const styles = useStyles();
  const color = dayColor(day);

  if (!stops && photos.length === 0) {
    return (
      <View style={[styles.row, styles.empty]}>
        <View style={styles.line}>
          <View style={[styles.track, styles.quietTrack]} />
          <View style={[styles.ring, styles.quietRing]} />
        </View>
        <Text style={[styles.text, styles.date]}>
          {t.day(day)} {formatDate(date)}
        </Text>
        <Text style={styles.time}>{t.trip.noPhotos}</Text>
      </View>
    );
  }

  const about = stops ? stops.map(({ stop }) => stop.name).join(', ') || t.trip.noPlaces : hoursOf(photos);
  const count = stops ? t.places(stops.length) : t.photos(photos.length);
  const covers = stops ? stops.flatMap(({ photos }) => photos.slice(0, 1)).slice(0, 3) : photos.slice(0, 1);

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${t.day(day)} ${formatDate(date)}, ${about}, ${count}`}
        onPress={onPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <View style={styles.line}>
          <View style={[styles.track, day === 1 && styles.start, last && !open && styles.end, { backgroundColor: color }]} />
          <View style={[styles.ring, { borderColor: color }]} />
        </View>
        <View style={styles.text}>
          <Text style={styles.day}>
            {t.day(day)} <Text style={styles.date}>{formatDate(date)}</Text>
          </Text>
          <Text numberOfLines={1} style={styles.time}>
            {about}
          </Text>
        </View>
        {!open && covers.length > 0 && (
          <View style={styles.covers}>
            {covers.map((photo, i) => (
              <PhotoImage key={photo.id} photo={photo} style={[styles.cover, i > 0 && styles.behind]} />
            ))}
          </View>
        )}
      </Pressable>
      {open && stops && (
        <View>
          {stops.map(({ stop, photos }) => (
            <StopRow key={stop.id} stop={stop} photos={photos} color={color} onPress={() => onStop(stop)} />
          ))}
          <View style={styles.row}>
            <View style={styles.line}>
              {!last && <View style={[styles.thin, { backgroundColor: color }]} />}
            </View>
            <View style={styles.extra}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t.day(day)}, ${t.trip.addPlace}`}
                onPress={onAdd}
                style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
                <Icon name="plus" size={18} />
                <Text style={styles.addText}>{t.trip.addPlace}</Text>
              </Pressable>
              {photos.length > 0 && (
                <Pressable accessibilityRole="button" onPress={onLoose} style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
                  <Text style={styles.addText}>{t.trip.loose(photos.length)}</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      )}
      {open && !stops && (
        <FlatList
          horizontal
          data={photos}
          keyExtractor={(photo) => photo.id}
          getItemLayout={(_, i) => ({ length: THUMB + GAP, offset: (THUMB + GAP) * i, index: i })}
          initialNumToRender={5}
          windowSize={5}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.strip}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.trip.photoAt(formatTime(item.takenAt))}
              onPress={() => onPick(item)}
              style={({ pressed }) => pressed && styles.photoPressed}>
              <PhotoImage photo={item} style={styles.thumb} />
              <Text style={styles.photoTime}>{formatTime(item.takenAt)}</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

function hoursOf(photos: Photo[]) {
  const [first, last] = [formatTime(photos[0].takenAt), formatTime(photos[photos.length - 1].takenAt)];
  return photos.length === 1 ? first : t.dates.hours(first, last);
}

type StopRowProps = { stop: Stop; photos: Photo[]; color: string; onPress: () => void };

function StopRow({ stop, photos, color, onPress }: StopRowProps) {
  const styles = useStyles();
  const planned = isPlanned(stop);
  const time = stopTime(stop);
  const about = [time, photos.length > 0 && t.photos(photos.length), planned && t.planned].filter(Boolean).join(', ');
  const more = photos.length - 3;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${stop.name}, ${about}`}
      onPress={onPress}
      style={({ pressed }) => [styles.stop, pressed && styles.pressed]}>
      <View style={styles.line}>
        <View style={planned ? [styles.dots, { borderColor: color }] : [styles.thin, { backgroundColor: color }]} />
        <View style={[styles.ring, styles.smallRing, { borderColor: color }]} />
      </View>
      <View style={styles.stopText}>
        <View style={styles.head}>
          <Text numberOfLines={1} style={styles.name}>
            {stop.name}
          </Text>
          <Text style={styles.clock}>{time ?? (planned ? t.planned : '')}</Text>
        </View>
        {stop.memo !== '' && (
          <Text numberOfLines={2} style={styles.time}>
            {stop.memo}
          </Text>
        )}
        {photos.length > 0 && (
          <View style={styles.pictures}>
            {photos.slice(0, 3).map((photo, i) => (
              <View key={photo.id} style={styles.picture}>
                <PhotoImage photo={photo} style={styles.pictureImage} />
                {i === 2 && more > 0 && (
                  <View style={styles.more}>
                    <Text style={styles.moreText}>+{more}</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        )}
      </View>
    </Pressable>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, TRACK, SOFT, LAND }) => ({
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingRight: 24 },
  empty: { minHeight: 48 },
  quietTrack: { backgroundColor: TRACK },
  quietRing: { width: 16, height: 16, borderWidth: 4, borderColor: TRACK },
  pressed: { backgroundColor: LAND },
  line: { width: 64, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  track: { position: 'absolute', top: 0, bottom: 0, width: 8 },
  start: { top: '50%' },
  end: { bottom: '50%' },
  thin: { position: 'absolute', top: 0, bottom: 0, width: 4 },
  dots: { position: 'absolute', top: 0, bottom: 0, width: 0, borderLeftWidth: 4, borderStyle: 'dotted' },
  ring: { width: 24, height: 24, borderRadius: 12, borderWidth: 5, backgroundColor: PAPER },
  smallRing: { position: 'absolute', top: 10, width: 16, height: 16, borderRadius: 8, borderWidth: 4 },
  text: { flex: 1 },
  day: { fontSize: 18, lineHeight: 26, fontWeight: '700', letterSpacing: -0.3, color: INK },
  date: { fontSize: 15, lineHeight: 23, fontWeight: '400', letterSpacing: 0, color: SUB },
  time: { fontSize: 14, lineHeight: 21, color: SUB },
  covers: { flexDirection: 'row', marginLeft: 12 },
  cover: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: PAPER, backgroundColor: LAND },
  behind: { marginLeft: -16 },
  stop: { flexDirection: 'row', paddingRight: 24 },
  stopText: { flex: 1, paddingTop: 5, paddingBottom: 18 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: 12 },
  name: { flex: 1, fontSize: 17, lineHeight: 26, fontWeight: '700', letterSpacing: -0.3, color: INK },
  clock: { fontSize: 15, lineHeight: 23, fontWeight: '500', color: SUB, fontVariant: ['tabular-nums'] },
  pictures: { flexDirection: 'row', gap: GAP, height: 104, marginTop: 8 },
  picture: { flex: 1, borderRadius: 12, overflow: 'hidden', backgroundColor: LAND },
  pictureImage: { flex: 1 },
  more: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10, 18, 34, 0.45)' },
  moreText: { fontSize: 19, lineHeight: 26, fontWeight: '700', color: '#fff' },
  extra: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 14 },
  add: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 12, backgroundColor: SOFT },
  addText: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: INK },
  strip: { gap: GAP, paddingLeft: 64, paddingRight: 24, paddingBottom: 16 },
  photoPressed: { opacity: 0.7 },
  thumb: { width: THUMB, height: THUMB, borderRadius: 12, backgroundColor: LAND },
  photoTime: { marginTop: 5, fontSize: 13, lineHeight: 18, color: SUB, fontVariant: ['tabular-nums'] },
}));
