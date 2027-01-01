import { File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { shareAsync } from 'expo-sharing';
import { useRef, useState } from 'react';
import { Alert, Platform, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type Svg from 'react-native-svg';

import { IconButton } from '@/components/IconButton';
import { Poster } from '@/components/Poster';
import { Text } from '@/components/Text';
import { WideButton } from '@/components/WideButton';
import { HEIGHT, WIDTH } from '@/lib/poster';
import { hasOpenStop } from '@/lib/stops';
import { useTrips } from '@/lib/trips';
import { themed } from '@/lib/useTheme';
import { t } from '@/lib/words';

// 인스타 스토리 크기인 1080 x 1920으로 저장한다
const SHARP = 3;

export default function PosterPage() {
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const trip = useTrips().find((one) => one.id === id);
  const router = useRouter();
  const poster = useRef<Svg>(null);
  const [width, setWidth] = useState(0);
  const [busy, setBusy] = useState<'save' | 'send' | null>(null);
  const [saved, setSaved] = useState(false);

  async function draw() {
    const size = { width: WIDTH * SHARP, height: HEIGHT * SHARP };
    const png = await new Promise<string>((done) => poster.current?.toDataURL(done, size));
    const file = new File(Paths.cache, `tripink-${trip?.start}.png`);
    await file.write(png, { encoding: 'base64' });
    return file.uri;
  }

  async function run(what: 'save' | 'send') {
    setBusy(what);
    try {
      const uri = await draw();
      if (what === 'send') {
        await shareAsync(uri, { mimeType: 'image/png', dialogTitle: t.sharing.sharePoster });
      } else {
        // 안드로이드 10까지는 사진첩에 넣을 때도 허락이 필요하다
        if (Platform.OS !== 'android' || Platform.Version < 30) await requestPermissionsAsync(true);
        await Asset.create(uri);
        setSaved(true);
      }
    } catch {
      Alert.alert(what === 'save' ? t.sharing.saveFailed : t.sharing.shareFailed, t.tryLater);
    }
    setBusy(null);
  }

  if (!trip || !hasOpenStop(trip)) return null;
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <IconButton icon="back" label={t.back} onPress={() => router.back()} />
        <Text accessibilityRole="header" style={styles.title}>
          {t.sharing.poster}
        </Text>
      </View>
      <View
        style={styles.middle}
        onLayout={({ nativeEvent: { layout } }) => setWidth(Math.min(layout.width - 48, ((layout.height - 32) * WIDTH) / HEIGHT))}>
        {width > 0 && (
          <View accessible accessibilityRole="image" accessibilityLabel={t.sharing.posterOf(trip.title)} style={styles.paper}>
            <Poster ref={poster} trip={trip} width={width} />
          </View>
        )}
      </View>
      <View style={styles.bottom}>
        <View style={styles.button}>
          <WideButton
            quiet
            label={saved ? t.saved : t.sharing.saveImage}
            disabled={busy !== null || saved}
            onPress={() => run('save')}
          />
        </View>
        <View style={styles.button}>
          <WideButton label={t.share} disabled={busy !== null} onPress={() => run('send')} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = themed(({ INK, LAND }) => ({
  screen: { flex: 1, backgroundColor: LAND },
  top: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 18, lineHeight: 26, fontWeight: '700', color: INK },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  paper: { backgroundColor: '#fff', borderRadius: 4, boxShadow: '0 12px 40px rgba(20, 33, 58, 0.18)' },
  bottom: { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 14 },
  button: { flex: 1 },
}));
