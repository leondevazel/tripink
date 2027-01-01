import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { FlatList, Modal, StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { IconButton } from '@/components/IconButton';
import { PhotoImage } from '@/components/PhotoImage';
import { Text } from '@/components/Text';
import { formatDate, formatTime } from '@/lib/days';
import type { Photo } from '@/lib/photos';
import { DARK } from '@/lib/theme';
import { t } from '@/lib/words';
import { keepInside, type Zoom, zoomAt } from '@/lib/zoom';

// 사진은 밝은 테마에서도 어두운 바탕에 띄운다
const { dayColor, SUB } = DARK;

const WHOLE: Zoom = { scale: 1, x: 0, y: 0 };
const DOUBLE_TAP = 2.5;

type Props = { photos: Photo[]; first: number; onClose: (photo: Photo) => void };

export function PhotoViewer({ photos, first, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [index, setIndex] = useState(first);
  // 확대한 동안에는 옆 사진으로 넘어가지 않고 사진 안에서 움직인다
  const [zoomed, setZoomed] = useState(false);
  const photo = photos[index];

  return (
    <Modal animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => onClose(photo)}>
      <StatusBar style="light" />
      <GestureHandlerRootView style={styles.screen} onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}>
        {width > 0 && (
          <FlatList
            horizontal
            pagingEnabled
            scrollEnabled={!zoomed}
            data={photos}
            keyExtractor={(p) => p.id}
            initialScrollIndex={first}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            initialNumToRender={1}
            windowSize={3}
            showsHorizontalScrollIndicator={false}
            onScroll={({ nativeEvent }) => {
              const next = Math.round(nativeEvent.contentOffset.x / width);
              if (next >= 0 && next < photos.length) setIndex(next);
            }}
            renderItem={({ item }) => <Picture photo={item} width={width} height={height} onZoom={setZoomed} />}
          />
        )}
        <View style={[styles.top, { paddingTop: insets.top + 4 }]}>
          <IconButton icon="close" label={t.close} color="#fff" onPress={() => onClose(photo)} />
          <Text style={styles.order}>
            {index + 1} / {photos.length}
          </Text>
          <View style={styles.side} />
        </View>
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 20 }]}>
          <View style={[styles.ring, { borderColor: dayColor(photo.day) }]} />
          <Text style={styles.day}>{t.day(photo.day)}</Text>
          <Text style={styles.time}>
            {formatDate(new Date(photo.takenAt))} {formatTime(photo.takenAt)}
          </Text>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

type PictureProps = { photo: Photo; width: number; height: number; onZoom: (zoomed: boolean) => void };

function Picture({ photo, width, height, onZoom }: PictureProps) {
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const zoom = useSharedValue(WHOLE);

  function settle(next: boolean) {
    setZoomed(next);
    onZoom(next);
  }

  const pinch = usePinchGesture({
    onUpdate: ({ scaleChange, focalX, focalY }) => {
      'worklet';
      zoom.set(zoomAt(zoom.get(), scaleChange, { x: focalX, y: focalY }, { width, height }));
    },
    onFinalize: () => {
      'worklet';
      const close = zoom.get().scale < 1.05;
      if (close) zoom.set(WHOLE);
      scheduleOnRN(settle, !close);
    },
  });
  const pan = usePanGesture({
    enabled: zoomed,
    onUpdate: ({ changeX, changeY }) => {
      'worklet';
      const { scale, x, y } = zoom.get();
      zoom.set(keepInside({ scale, x: x + changeX, y: y + changeY }, { width, height }));
    },
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    // 정해 두지 않으면 빠르게 두 번 끈 것도 두 번 누른 걸로 친다
    maxDistance: 12,
    onActivate: ({ x, y }) => {
      'worklet';
      const close = zoom.get().scale > 1;
      zoom.set(withTiming(close ? WHOLE : zoomAt(WHOLE, DOUBLE_TAP, { x, y }, { width, height }), { duration: 200 }));
      scheduleOnRN(settle, !close);
    },
  });
  const gesture = useSimultaneousGestures(pinch, pan, doubleTap);
  const moved = useAnimatedStyle(() => {
    const { scale, x, y } = zoom.get();
    return { transform: [{ translateX: x }, { translateY: y }, { scale }] };
  });

  if (failed) {
    return (
      <View style={[styles.picture, { width, height }]}>
        <Text style={styles.failed}>
          {photo.key ? t.photo.noInternet : t.photo.gone}
        </Text>
      </View>
    );
  }
  return (
    <GestureDetector gesture={gesture}>
      <View testID="picture" style={[styles.picture, { width, height }]}>
        <Animated.View style={[StyleSheet.absoluteFill, moved]}>
          <PhotoImage
            large
            photo={photo}
            contentFit="contain"
            onGone={() => setFailed(true)}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const SHADE = 'rgba(10, 18, 34, 0.7)';

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0A1222' },
  picture: { justifyContent: 'center', overflow: 'hidden' },
  failed: { textAlign: 'center', fontSize: 16, lineHeight: 25, color: SUB },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: SHADE,
  },
  order: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: '#fff' },
  side: { width: 48 },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 18,
    paddingHorizontal: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: SHADE,
  },
  ring: { width: 20, height: 20, borderRadius: 10, borderWidth: 5, backgroundColor: '#fff' },
  day: { fontSize: 17, lineHeight: 24, fontWeight: '700', color: '#fff' },
  time: { fontSize: 15, lineHeight: 22, color: SUB },
});
