import { Pressable, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { PhotoImage } from '@/components/PhotoImage';
import { Text } from '@/components/Text';
import { formatDate, formatTime } from '@/lib/days';
import type { Photo } from '@/lib/photos';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

type Props = {
  photo: Photo;
  order: number;
  count: number;
  onStep: (by: 1 | -1) => void;
  onEnlarge: () => void;
  onClose: () => void;
};

export function PhotoCard({ photo, order, count, onStep, onEnlarge, onClose }: Props) {
  const { dayColor } = useColors();
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityLabel={t.photo.enlarge} onPress={onEnlarge}>
        <PhotoImage key={photo.id} photo={photo} transition={150} style={styles.image} />
      </Pressable>
      <View style={styles.body}>
        <View style={styles.top}>
          <View style={styles.text}>
            <View style={styles.day}>
              <View style={[styles.ring, { borderColor: dayColor(photo.day) }]} />
              <Text style={styles.title}>{t.day(photo.day)}</Text>
            </View>
            <Text style={styles.time}>
              {formatDate(new Date(photo.takenAt))} {formatTime(photo.takenAt)}
            </Text>
          </View>
          <IconButton icon="close" label={t.close} onPress={onClose} />
        </View>
        <View style={styles.steps}>
          <IconButton icon="back" label={t.photo.before} disabled={order === 1} onPress={() => onStep(-1)} />
          <Text style={styles.order}>
            {order} / {count}
          </Text>
          <IconButton icon="next" label={t.photo.after} disabled={order === count} onPress={() => onStep(1)} />
        </View>
      </View>
    </View>
  );
}

const useStyles = themed(({ INK, SUB, LAND }) => ({
  card: { flexDirection: 'row', gap: 14, padding: 12, paddingRight: 4 },
  image: { width: 116, height: 116, borderRadius: 14, backgroundColor: LAND },
  body: { flex: 1, justifyContent: 'space-between' },
  top: { flexDirection: 'row' },
  text: { flex: 1, paddingTop: 6 },
  day: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  ring: { width: 16, height: 16, borderRadius: 8, borderWidth: 4 },
  title: { fontSize: 18, lineHeight: 25, fontWeight: '700', color: INK },
  time: { fontSize: 14, lineHeight: 20, color: SUB },
  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  order: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: SUB },
}));
