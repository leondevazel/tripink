import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/IconButton';
import { Text } from '@/components/Text';
import { TripCover } from '@/components/TripCover';
import { Welcome } from '@/components/Welcome';
import { WideButton } from '@/components/WideButton';
import { useAccount } from '@/lib/account';
import { hasServer } from '@/lib/api';
import { bringTrips } from '@/lib/sync';
import { useTrips } from '@/lib/trips';
import { themed } from '@/lib/useTheme';
import { t } from '@/lib/words';

export default function Home() {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const account = useAccount();
  const trips = useTrips();

  // 다른 폰에서 저장한 여행이 있으면 조용히 채워 넣는다
  useEffect(() => {
    bringTrips().catch(() => {});
  }, []);

  if (trips.length === 0) {
    return (
      <Welcome
        onStart={() => router.push('/new')}
        onPlan={hasServer ? () => router.push('/new?plan=1') : undefined}
        onLogin={hasServer && !account?.token ? () => router.push('/login') : undefined}
        onSettings={() => router.push('/settings')}
      />
    );
  }

  const years = [...new Set(trips.map((trip) => trip.start.slice(0, 4)))];

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 120 }}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            {t.home.trips}
          </Text>
          <IconButton icon="settings" label={t.home.settings} onPress={() => router.push('/settings')} />
        </View>
        {years.map((year) => (
          <View key={year} style={styles.year}>
            <Text style={styles.yearText}>{t.dates.year(year)}</Text>
            {trips
              .filter((trip) => trip.start.startsWith(year))
              .map((trip) => (
                <TripCover
                  key={trip.id}
                  trip={trip}
                  width={width - 40}
                  onPress={() => router.push({ pathname: '/trip/[id]', params: { id: trip.id } })}
                />
              ))}
          </View>
        ))}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        {hasServer && (
          <View style={styles.plan}>
            <WideButton quiet label={t.planTrip} onPress={() => router.push('/new?plan=1')} />
          </View>
        )}
        <View style={styles.make}>
          <WideButton label={t.newTrip} onPress={() => router.push('/new')} />
        </View>
      </View>
    </View>
  );
}

const useStyles = themed(({ PAPER, INK, SUB }) => ({
  screen: { flex: 1, backgroundColor: PAPER },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 24, paddingRight: 12 },
  title: { fontSize: 32, lineHeight: 44, fontWeight: '700', letterSpacing: -0.8, color: INK },
  year: { gap: 28, marginTop: 12, marginBottom: 20, paddingHorizontal: 20 },
  yearText: { marginLeft: 4, marginBottom: -16, fontSize: 16, lineHeight: 24, fontWeight: '500', color: SUB },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    paddingHorizontal: 20,
    backgroundColor: PAPER,
  },
  plan: { minWidth: '38%' },
  make: { flex: 1 },
}));
