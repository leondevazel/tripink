import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  Map,
  type MapRef,
  type PressEvent,
} from '@maplibre/maplibre-react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, type NativeSyntheticEvent, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EditSheet } from '@/components/EditSheet';
import { IconButton } from '@/components/IconButton';
import { RouteLine } from '@/components/RouteLine';
import { Text } from '@/components/Text';
import { WideButton } from '@/components/WideButton';
import { ApiError } from '@/lib/api';
import { addDays, dayOf, formatDate, fromKey } from '@/lib/days';
import { FIRST_VIEW } from '@/lib/mapStyle';
import { findPlaces, type Place, SHOP_LAYERS, shopOf } from '@/lib/places';
import { plansOfDay, positionOf, routeOfDay, type Spot } from '@/lib/route';
import { guessArrival, isPast, stationsOf } from '@/lib/stops';
import { addStop } from '@/lib/sync';
import { FONT } from '@/lib/theme';
import { type Trip, useTrips } from '@/lib/trips';
import { useMapStyle } from '@/lib/useMapStyle';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

// 손가락은 화살표보다 굵어서 누른 점 둘레까지 본다
const TOUCH = 18;
const TYPING = 250;

export default function AddPage() {
  const { id, day } = useLocalSearchParams<{ id: string; day?: string }>();
  const trip = useTrips().find((one) => one.id === id);
  return trip ? <AddView trip={trip} first={Number(day ?? 1)} /> : null;
}

type Choice = Spot & { name: string; detail?: string };

function AddView({ trip, first }: { trip: Trip; first: number }) {
  const { PAPER, SUB, dayColor } = useColors();
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const view = useRef<MapRef>(null);
  const camera = useRef<CameraRef>(null);
  const { map } = useMapStyle();
  const [day, setDay] = useState(first);
  const [word, setWord] = useState('');
  const [found, setFound] = useState<{ word: string; places: Place[]; problem?: string } | null>(null);
  const [choice, setChoice] = useState<Choice | null>(null);
  const [naming, setNaming] = useState(false);
  const [done, setDone] = useState('');

  const start = fromKey(trip.start);
  const days = Array.from({ length: dayOf(fromKey(trip.end), start) }, (_, i) => i + 1);
  const stations = stationsOf(trip);
  const near = stations.findLast((station) => station.day <= day) ?? stations[0];
  const { latitude, longitude } = near ?? {};
  const typed = word.trim();

  // 글자를 칠 때마다 묻지 않고 잠깐 멈췄을 때 한 번 찾는다
  useEffect(() => {
    if (!typed) return;
    let here = true;
    const timer = setTimeout(() => {
      const spot = latitude === undefined || longitude === undefined ? undefined : { latitude, longitude };
      findPlaces(typed, spot)
        .then((places) => here && setFound({ word: typed, places }))
        .catch((error) => {
          const problem = error instanceof ApiError ? error.message : t.add.failed;
          if (here) setFound({ word: typed, places: [], problem });
        });
    }, TYPING);
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [typed, latitude, longitude]);

  function choose(next: Choice) {
    setWord('');
    setDone('');
    setChoice(next);
    camera.current?.easeTo({ center: positionOf(next), zoom: 15.5, duration: 500 });
  }

  async function tap({ nativeEvent }: NativeSyntheticEvent<PressEvent>) {
    const [x, y] = nativeEvent.point;
    const box: [[number, number], [number, number]] = [
      [x - TOUCH, y - TOUCH],
      [x + TOUCH, y + TOUCH],
    ];
    const shop = shopOf((await view.current?.queryRenderedFeatures(box, { layers: SHOP_LAYERS })) ?? []);
    setDone('');
    setChoice(shop);
  }

  // 지도에 없는 곳은 자리만 정해지니 이름을 바로 묻는다
  function hold({ nativeEvent }: NativeSyntheticEvent<PressEvent>) {
    const [longitude, latitude] = nativeEvent.lngLat;
    setDone('');
    setChoice({ name: '', latitude, longitude });
    setNaming(true);
  }

  function add() {
    if (!choice) return;
    const { name, latitude, longitude } = choice;
    const when = isPast(trip, day) ? { arrivedAt: guessArrival(trip, day) } : { planDay: day };
    setChoice(null);
    addStop(trip, { name, latitude, longitude, ...when }).then((id) => {
      if (id !== undefined) setDone(t.add.added(name, day));
    });
  }

  const lines = days
    .flatMap((day) => [
      { day, planned: false, points: routeOfDay(stations, day, 12, 0) },
      ...plansOfDay(stations, day).map((points) => ({ day, planned: true, points })),
    ])
    .filter(({ points }) => points.length > 1);
  const dots: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: [...stations, ...(choice ? [{ ...choice, day }] : [])].map((spot) => ({
      type: 'Feature',
      properties: { color: dayColor(spot.day), name: 'stop' in spot ? spot.stop?.name : '', chosen: !('stop' in spot) },
      geometry: { type: 'Point', coordinates: positionOf(spot) },
    })),
  };

  return (
    <View style={styles.screen}>
      <View style={styles.map}>
        {map && (
          <Map
            ref={view}
            style={styles.map}
            mapStyle={map.style}
            touchPitch={false}
            logo={false}
            attributionPosition={{ bottom: 36, right: 12 }}
            onPress={tap}
            onLongPress={hold}>
            <Camera
              ref={camera}
              maxZoom={18}
              initialViewState={near ? { center: positionOf(near), zoom: 14 } : { bounds: FIRST_VIEW }}
            />
            <RouteLine lines={lines} ready still />
            <GeoJSONSource id="stations" data={dots}>
              <Layer
                id="station-rings"
                type="circle"
                paint={{
                  'circle-color': ['case', ['get', 'chosen'], ['get', 'color'], PAPER],
                  'circle-radius': ['case', ['get', 'chosen'], 11, 6],
                  'circle-stroke-color': ['case', ['get', 'chosen'], PAPER, ['get', 'color']],
                  'circle-stroke-width': 4,
                }}
              />
            </GeoJSONSource>
          </Map>
        )}
      </View>

      <View pointerEvents="box-none" style={[styles.over, { paddingTop: insets.top }, typed !== '' && styles.full]}>
        <View style={styles.search}>
          <IconButton icon="back" label={t.back} onPress={() => router.back()} />
          <TextInput
            accessibilityLabel={t.add.search}
            placeholder={t.add.search}
            placeholderTextColor={SUB}
            value={word}
            onChangeText={setWord}
            returnKeyType="search"
            style={styles.input}
          />
          {word !== '' && <IconButton icon="close" label={t.add.clear} onPress={() => setWord('')} />}
        </View>

        {typed !== '' && found && (
          <View style={styles.results}>
            <FlatList
              keyboardShouldPersistTaps="handled"
              data={found.places}
              keyExtractor={(place) => String(place.id)}
              ListEmptyComponent={
                <Text style={styles.none}>{found.problem ?? `${t.add.none(found.word)}\n${t.add.noneHint}`}</Text>
              }
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    choose({ name: item.name, detail: t.add.where(item.area, item.kind), latitude: item.lat, longitude: item.lng })
                  }
                  style={({ pressed }) => [styles.result, pressed && styles.pressed]}>
                  <Text style={styles.resultName}>{item.name}</Text>
                  <Text style={styles.resultDetail}>{t.add.where(item.area, item.kind)}</Text>
                </Pressable>
              )}
            />
          </View>
        )}
      </View>

      {/* 지도 출처가 가려지지 않게 지도 위가 아니라 아래에 둔다 */}
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.days}>
          {days.map((d) => (
            <Pressable
              key={d}
              accessibilityRole="radio"
              accessibilityState={{ checked: d === day }}
              accessibilityLabel={`${t.day(d)}, ${formatDate(addDays(start, d - 1))}`}
              onPress={() => setDay(d)}
              style={[styles.day, d === day && { borderColor: dayColor(d), backgroundColor: PAPER }]}>
              <Text style={[styles.dayText, d === day && styles.dayOn]}>{t.day(d)}</Text>
              <Text style={styles.date}>{formatDate(addDays(start, d - 1))}</Text>
            </Pressable>
          ))}
        </ScrollView>
        {choice?.name ? (
          <View style={styles.choice}>
            <View style={styles.choiceText}>
              <Text numberOfLines={2} style={styles.choiceName}>
                {choice.name}
              </Text>
              {choice.detail && <Text style={styles.resultDetail}>{choice.detail}</Text>}
            </View>
            <IconButton icon="edit" label={t.rename} onPress={() => setNaming(true)} />
          </View>
        ) : (
          <Text accessibilityLiveRegion="polite" style={styles.hint}>
            {done || t.add.hint}
          </Text>
        )}
        {choice?.name ? <WideButton label={t.add.toDay(day)} onPress={add} /> : null}
      </View>

      {naming && choice && (
        <EditSheet
          title={t.stop.name}
          value={choice.name}
          button={t.confirm}
          maxLength={60}
          onDone={(name) => {
            setChoice({ ...choice, name });
            setNaming(false);
          }}
          onClose={() => {
            setNaming(false);
            if (!choice.name) setChoice(null);
          }}
        />
      )}
    </View>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, RULE, LAND, LIFT }) => ({
  screen: { flex: 1, backgroundColor: LAND },
  map: { flex: 1 },
  over: { position: 'absolute', top: 0, left: 0, right: 0 },
  // 찾은 곳 목록은 화면을 다 덮는다
  full: { bottom: 0, zIndex: 1 },
  search: {
    minHeight: 58,
    margin: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 29,
    backgroundColor: PAPER,
    boxShadow: LIFT,
  },
  input: { flex: 1, height: 54, fontFamily: FONT, fontSize: 17, color: INK },
  results: { flex: 1, backgroundColor: PAPER },
  result: { minHeight: 62, justifyContent: 'center', paddingHorizontal: 24, borderBottomWidth: 1, borderBottomColor: RULE },
  pressed: { backgroundColor: LAND },
  resultName: { fontSize: 16, lineHeight: 23, fontWeight: '500', color: INK },
  resultDetail: { fontSize: 14, lineHeight: 20, color: SUB },
  none: { padding: 24, fontSize: 15, lineHeight: 24, color: SUB },
  sheet: { gap: 16, marginTop: -28, paddingTop: 20, paddingHorizontal: 20, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: PAPER },
  days: { gap: 8 },
  day: { minHeight: 56, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 14, borderWidth: 3, borderColor: LAND, backgroundColor: LAND },
  dayText: { fontSize: 15, lineHeight: 21, fontWeight: '500', color: SUB },
  dayOn: { fontWeight: '700', color: INK },
  date: { fontSize: 12, lineHeight: 17, color: SUB },
  choice: { flexDirection: 'row', alignItems: 'center' },
  choiceText: { flex: 1 },
  choiceName: { fontSize: 20, lineHeight: 28, fontWeight: '700', color: INK },
  hint: { fontSize: 15, lineHeight: 23, color: SUB },
}));
