import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccessScreen } from '@/components/AccessScreen';
import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { WideButton } from '@/components/WideButton';
import { dayOf, formatSpan, startOfDay, toKey } from '@/lib/days';
import { findTrips, type FoundTrip, type Scan } from '@/lib/findTrips';
import { listShots, locate } from '@/lib/photos';
import { useTrips } from '@/lib/trips';
import { usePhotoAccess } from '@/lib/usePhotoSearch';
import { themed } from '@/lib/useTheme';
import { t } from '@/lib/words';

const YEARS = 2;

function since() {
  const today = startOfDay(new Date());
  return new Date(today.getFullYear() - YEARS, today.getMonth(), today.getDate());
}

// 날짜를 몰라도 사진첩에서 멀리 다녀온 날들을 찾아 준다. 모두 폰 안에서 계산한다
export default function Find() {
  const styles = useStyles();
  const router = useRouter();
  const trips = useTrips();
  const [result, setResult] = useState<{ found: FoundTrip[]; limited: boolean } | null>(null);
  const { step, progress, open, ask, stop } = usePhotoAccess<Scan, FoundTrip[]>(
    async (report, signal) => findTrips(await listShots(since(), signal), locate, report, signal),
    (found, limited) => setResult({ found, limited }),
    () => router.back()
  );

  useEffect(() => {
    open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (step === 'access') return <AccessScreen what={t.access.years(YEARS)} onContinue={ask} onBack={stop} />;
  if (!result) return <Scanning progress={progress} onStop={stop} />;

  // 이미 만든 여행은 다시 보여주지 않는다
  const made = (trip: FoundTrip) => trips.some(({ start, end }) => start <= toKey(trip.end) && end >= toKey(trip.start));
  const found = result.found.filter((trip) => !made(trip));

  return (
    <SafeAreaView style={styles.results}>
      <IconButton icon="back" label={t.back} onPress={() => router.back()} />
      {found.length > 0 ? (
        <ScrollView contentContainerStyle={styles.list}>
          <View>
            <Text accessibilityRole="header" style={styles.title}>
              {t.find.found(found.length)}
            </Text>
            {result.limited && <Text style={styles.text}>{t.find.limited}</Text>}
          </View>
          {found.map((trip) => (
            <FoundCard
              key={toKey(trip.start)}
              trip={trip}
              onPress={() =>
                router.dismissTo({
                  pathname: '/new',
                  params: { start: toKey(trip.start), end: toKey(trip.end), city: trip.city },
                })
              }
            />
          ))}
        </ScrollView>
      ) : (
        <View style={styles.none}>
          <Text accessibilityRole="header" style={styles.title}>
            {t.find.none}
          </Text>
          <Text style={styles.text}>{result.limited ? t.find.noneLimited : t.find.noneText}</Text>
          <View style={styles.bottom}>
            <WideButton label={t.find.pickDates} onPress={() => router.back()} />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

function FoundCard({ trip, onPress }: { trip: FoundTrip; onPress: () => void }) {
  const styles = useStyles();
  const { start, end, city, photos, cover } = trip;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      <Image source={cover.uri} style={styles.cover} contentFit="cover" />
      <Text style={styles.name}>{t.pick.tripName(city, start, dayOf(end, start))}</Text>
      <Text style={styles.about}>{t.dates.summary(formatSpan(start, end), t.photos(photos))}</Text>
    </Pressable>
  );
}

function Scanning({ progress, onStop }: { progress: Scan | null; onStop: () => void }) {
  const styles = useStyles();
  const share = progress ? progress.done / progress.total : 0;
  return (
    <SafeAreaView style={styles.scan}>
      <Text accessibilityRole="header" style={styles.title}>
        {progress ? t.find.month(progress.date) : t.openingGallery}
      </Text>
      <View style={styles.track}>
        <View style={[styles.done, { width: `${share * 100}%` }]} />
        <View style={[styles.train, { left: `${share * 100}%` }]}>
          <View style={styles.window} />
          <View style={styles.window} />
        </View>
      </View>
      <View style={styles.ends}>
        <Text style={styles.detail}>{t.find.today}</Text>
        <Text style={styles.detail}>{t.find.yearsAgo(YEARS)}</Text>
      </View>
      <View style={styles.bottom}>
        <WideButton label={t.cancel} quiet onPress={onStop} />
      </View>
    </SafeAreaView>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, TRACK, dayColor }) => ({
  results: { flex: 1, backgroundColor: PAPER },
  list: { paddingHorizontal: 20, paddingBottom: 32, gap: 28 },
  none: { flex: 1, paddingHorizontal: 20, paddingBottom: 24 },
  title: { marginHorizontal: 4, fontSize: 30, lineHeight: 40, fontWeight: '700', letterSpacing: -0.8, color: INK },
  text: { marginTop: 8, marginHorizontal: 4, marginBottom: 6, fontSize: 15, lineHeight: 23, color: SUB },
  pressed: { opacity: 0.85, transform: [{ scale: 0.985 }] },
  cover: { height: 196, borderRadius: 20, backgroundColor: TRACK },
  name: { marginTop: 12, marginHorizontal: 4, fontSize: 21, lineHeight: 29, fontWeight: '700', letterSpacing: -0.4, color: INK },
  about: { marginHorizontal: 4, fontSize: 15, lineHeight: 22, color: SUB },
  detail: { fontSize: 14, lineHeight: 21, color: SUB },
  scan: { flex: 1, paddingHorizontal: 20, paddingTop: 40, paddingBottom: 24, backgroundColor: PAPER },
  track: { height: 12, marginTop: 72, marginHorizontal: 24, borderRadius: 6, backgroundColor: TRACK },
  done: { height: 12, borderRadius: 6, backgroundColor: dayColor(1) },
  train: {
    position: 'absolute',
    top: -7,
    width: 42,
    height: 26,
    marginLeft: -21,
    borderRadius: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 6,
    backgroundColor: INK,
  },
  window: { width: 11, height: 9, borderRadius: 2, backgroundColor: PAPER },
  ends: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 18, marginHorizontal: 12 },
  bottom: { marginTop: 'auto' },
}));
