import type { ReactElement } from 'react';
import { FlatList, Pressable, type StyleProp, useWindowDimensions, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { PhotoImage } from '@/components/PhotoImage';
import { Text } from '@/components/Text';
import { formatTime } from '@/lib/days';
import type { Photo } from '@/lib/photos';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

const COLUMNS = 3;
const GAP = 3;

type Props = {
  photos: Photo[];
  // 고르는 중일 때만 있다
  picked: Set<string> | null;
  // 첫 사진을 맨 위에 크게 둔다
  lead?: boolean;
  header: ReactElement;
  footer: ReactElement;
  onPress: (photo: Photo) => void;
  onHold: (photo: Photo) => void;
};

export function PhotoGrid({ photos, picked, lead, header, footer, onPress, onHold }: Props) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const size = (width - GAP * (COLUMNS - 1)) / COLUMNS;

  const cell = (photo: Photo) => ({ photo, picked, onPress, onHold });
  const top = lead && photos.length > 0;

  return (
    <FlatList
      data={top ? photos.slice(1) : photos}
      extraData={picked}
      numColumns={COLUMNS}
      keyExtractor={(photo) => photo.id}
      contentContainerStyle={{ paddingTop: insets.top + (top ? 8 : 84) }}
      ListHeaderComponent={
        <>
          {top && <Cell {...cell(photos[0])} style={styles.lead} />}
          {header}
        </>
      }
      ListFooterComponent={footer}
      columnWrapperStyle={styles.line}
      renderItem={({ item }) => <Cell {...cell(item)} style={{ width: size, height: size }} />}
    />
  );
}

type CellProps = Pick<Props, 'picked' | 'onPress' | 'onHold'> & { photo: Photo; style: StyleProp<ViewStyle> };

function Cell({ photo, picked, style, onPress, onHold }: CellProps) {
  const { PAPER } = useColors();
  const styles = useStyles();
  const on = picked?.has(photo.id);
  return (
    <Pressable
      accessibilityRole={picked ? 'checkbox' : 'button'}
      accessibilityState={picked ? { checked: on } : undefined}
      accessibilityLabel={[t.trip.photoAt(formatTime(photo.takenAt)), photo.estimated && t.noLocation].filter(Boolean).join(', ')}
      onPress={() => onPress(photo)}
      onLongPress={() => onHold(photo)}
      style={({ pressed }) => [styles.cell, style, pressed && styles.pressed]}>
      <PhotoImage photo={photo} style={[styles.image, on && styles.shrunk]} />
      {photo.estimated && <Text style={styles.badge}>{t.noLocation}</Text>}
      {picked && (
        <View style={[styles.check, on && styles.checked]}>
          {on && (
            <Svg width={16} height={16} viewBox="0 0 24 24">
              <Path d="M5 12.5l5 5 9-11" fill="none" stroke={PAPER} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          )}
        </View>
      )}
    </Pressable>
  );
}

const useStyles = themed(({ PAPER, INK, LINK, LAND }) => ({
  line: { gap: GAP, marginBottom: GAP },
  cell: { overflow: 'hidden', backgroundColor: LAND },
  lead: { height: 320, marginHorizontal: 12, marginBottom: 20, borderRadius: 24 },
  pressed: { opacity: 0.75 },
  image: { flex: 1 },
  shrunk: { margin: 10, borderRadius: 6 },
  badge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    paddingHorizontal: 7,
    borderRadius: 8,
    overflow: 'hidden',
    fontSize: 11,
    lineHeight: 18,
    fontWeight: '500',
    color: INK,
    backgroundColor: PAPER,
  },
  check: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10, 18, 34, 0.35)',
  },
  checked: { backgroundColor: LINK },
}));
