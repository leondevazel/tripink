import {
  Camera,
  type CameraRef,
  GeoJSONSource,
  Layer,
  Map,
  Marker,
} from '@maplibre/maplibre-react-native';
import { useIsFocused, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DayRow } from '@/components/DayRow';
import { IconButton } from '@/components/IconButton';
import { MapSheet } from '@/components/MapSheet';
import { PhotoCard } from '@/components/PhotoCard';
import { PhotoImage } from '@/components/PhotoImage';
import { PhotoViewer } from '@/components/PhotoViewer';
import { RouteLine } from '@/components/RouteLine';
import { StopCard } from '@/components/StopCard';
import { Text } from '@/components/Text';
import { addDays, dayOf, formatTime, fromKey } from '@/lib/days';
import { FIRST_VIEW } from '@/lib/mapStyle';
import { located } from '@/lib/photos';
import { boundsOf, pickCovers, plansOfDay, positionOf, routeOfDay } from '@/lib/route';
import { describeTrip, photosOf, type Station, stationsOf } from '@/lib/stops';
import { stopSaving } from '@/lib/sync';
import type { Trip } from '@/lib/trips';
import { useMapStyle } from '@/lib/useMapStyle';
import { themed, useColors } from '@/lib/useTheme';
import { t } from '@/lib/words';

const COVER_GAP = 80;
const NAME_GAP = 100;
const ROUTE_GAP = 20;
const MAP_WAIT = 4000;
// 처음 열었을 때 목록이 차지하는 만큼
const HALF = 0.42;

const pointsOf = (stations: Station[], dayColor: (day: number) => string): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: stations.map((station) => ({
    type: 'Feature',
    properties: { id: station.id, color: dayColor(station.day) },
    geometry: { type: 'Point', coordinates: positionOf(station) },
  })),
});

type Props = {
  trip: Trip;
  upload?: { done: number; total: number };
  onSave: () => void;
  onPickMore: () => void;
  onShare?: () => void;
  onMenu: () => void;
  onBack: () => void;
};

export function MapScreen({ trip, upload, onSave, onPickMore, onShare, onMenu, onBack }: Props) {
  const { PAPER, dayColor } = useColors();
  const styles = useStyles();
  const stations = stationsOf(trip);
  const photos = located(trip.photos);
  const start = fromKey(trip.start);
  const router = useRouter();
  const camera = useRef<CameraRef>(null);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { map, retry } = useMapStyle();
  const [zoom, setZoom] = useState<number | null>(null);
  const [bounds, setBounds] = useState<[number, number, number, number] | null>(null);
  // 빈 계획은 첫날을 펼쳐 둬서 장소 추가가 바로 보이게 한다
  const [focusedDay, setFocusedDay] = useState<number | null>(trip.stops?.length === 0 ? 1 : null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [enlarged, setEnlarged] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [shownDay, setShownDay] = useState(0);
  const [at, setAt] = useState(1);
  const [headerHeight, setHeaderHeight] = useState(72);
  const [cardHeight, setCardHeight] = useState(0);

  useEffect(() => {
    // 인터넷이 느려서 지도가 늦게 떠도 노선은 먼저 그린다
    const timer = setTimeout(() => setMapReady(true), MAP_WAIT);
    return () => clearTimeout(timer);
  }, []);

  const days = Array.from({ length: dayOf(fromKey(trip.end), start) }, (_, i) => i + 1);
  const heights = [
    24 + headerHeight + insets.bottom,
    Math.max(Math.round(height * HALF), 24 + headerHeight + insets.bottom + 80),
    height - insets.top - 72,
  ];
  const selected = stations.find((station) => station.id === selectedId);

  const lines = days
    .flatMap((day) => [
      { day, planned: false, points: routeOfDay(stations, day, zoom ?? 12, trip.stops ? 0 : ROUTE_GAP) },
      ...plansOfDay(stations, day).map((points) => ({ day, planned: true, points })),
    ])
    .filter(({ points }) => points.length > 1);
  // 사진은 노선이 그날까지 그려진 다음에 나타난다
  const shown = lines.length === 0 ? stations : stations.filter((station) => station.day <= shownDay);

  const covers = zoom === null ? [] : pickCovers(shown, zoom, trip.stops ? NAME_GAP : COVER_GAP);
  const visibleCovers = covers.filter(
    ({ longitude, latitude }) =>
      bounds &&
      longitude >= bounds[0] &&
      latitude >= bounds[1] &&
      longitude <= bounds[2] &&
      latitude <= bounds[3]
  );

  // 사진은 수백 장이라 대표만, 장소는 몇 곳 안 되니 모두 역으로 그린다
  const rings = trip.stops ? shown : selected ? [...visibleCovers, selected] : visibleCovers;

  // 위의 단추와 아래 목록이 가리는 만큼 비우고 그 사이에 노선을 맞춘다
  const paddingAt = (at: number) => ({ top: insets.top + 150, right: 60, bottom: heights[Math.min(at, 1)] + 36, left: 60 });

  function focus(day: number) {
    const next = day === focusedDay ? null : day;
    setFocusedDay(next);
    fit(next);
  }

  function fit(day: number | null, sheet = at) {
    const ofDay = stations.filter((station) => station.day === day);
    const target = ofDay.length > 0 ? ofDay : stations;
    if (target.length > 0) camera.current?.fitBounds(boundsOf(target), { padding: paddingAt(sheet), duration: 700 });
  }

  function moveSheet(next: number) {
    setAt(next);
    // 다 올리면 지도가 가려지니 그대로 둔다
    if (next < 2 && next !== at) fit(focusedDay, next);
  }

  function close() {
    setSelectedId(null);
    fit(focusedDay);
  }

  // 장소를 넣거나 빼고 돌아오면 바뀐 노선에 지도를 다시 맞춘다. 다른 화면에 가려진 동안에는 지도가 움직이지 않는다
  const focused = useIsFocused();
  const spots = stations.map((station) => station.id).join();
  const seen = useRef(spots);
  useEffect(() => {
    if (!focused || seen.current === spots) return;
    seen.current = spots;
    fit(focusedDay);
  });

  function open(station: Station | undefined) {
    if (!station) return;
    setSelectedId(station.id);
    camera.current?.easeTo({ center: positionOf(station), duration: 400 });
  }

  // 카드가 열려 있으면 뒤로 가기는 카드부터 닫는다
  useEffect(() => {
    if (selectedId === null) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
  });

  const openId = (id: string | number) => open(stations.find((station) => station.id === String(id)));

  // 장소는 서버에 저장하니, 아직 저장하지 않은 여행이면 저장부터 한다
  const add = (day: number) =>
    trip.serverId === undefined
      ? onSave()
      : router.push({ pathname: '/trip/[id]/add', params: { id: trip.id, day } });

  return (
    <GestureHandlerRootView style={styles.screen}>
      {map && (
        <Map
          style={styles.map}
          mapStyle={map.style}
          touchPitch={false}
          logo={false}
          attributionPosition={{ bottom: (selected ? cardHeight + insets.bottom + 12 : heights[Math.min(at, 1)]) + 8, right: 12 }}
          onDidFinishRenderingMapFully={() => setMapReady(true)}
          onRegionDidChange={({ nativeEvent }) => {
            setZoom(Math.round(nativeEvent.zoom * 2) / 2);
            setBounds(nativeEvent.bounds);
          }}>
          <Camera
            ref={camera}
            maxZoom={18}
            initialViewState={stations.length > 0 ? { bounds: boundsOf(stations), padding: paddingAt(1) } : { bounds: FIRST_VIEW }}
          />
          <RouteLine lines={lines} ready={mapReady} numbers={days.length > 1 && !map.offline} onReachDay={setShownDay} />
          <GeoJSONSource
            id="photos"
            data={pointsOf(shown, dayColor)}
            onPress={(event) => openId(event.nativeEvent.features[0]?.properties?.id)}>
            <Layer
              id="photo-dots"
              type="circle"
              paint={{
                'circle-color': ['get', 'color'],
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 11, 1.5, 16, 5],
                'circle-stroke-color': PAPER,
                'circle-stroke-width': ['step', ['zoom'], 0, 14, 1.5],
              }}
            />
          </GeoJSONSource>
          <GeoJSONSource id="stations" data={pointsOf(rings, dayColor)}>
            <Layer
              id="station-rings"
              type="circle"
              paint={{
                'circle-color': PAPER,
                'circle-radius': ['case', ['==', ['get', 'id'], selectedId ?? ''], 10, 6],
                'circle-stroke-color': ['get', 'color'],
                'circle-stroke-width': 4,
              }}
            />
          </GeoJSONSource>
          {visibleCovers.map((station) => (
            // 자리나 사진이 바뀌면 표시를 새로 만든다
            <Marker
              key={`${station.id} ${positionOf(station)} ${station.photo?.id}`}
              id={station.id}
              lngLat={positionOf(station)}
              anchor="bottom"
              offset={[0, -8]}>
              <Cover station={station} first={station.id === stations[0].id && stations.length > 1} onPress={() => open(station)} />
            </Marker>
          ))}
        </Map>
      )}

      <View pointerEvents="box-none" style={[styles.top, { top: insets.top + 12 }]}>
        <IconButton floating icon="back" label={t.home.trips} onPress={onBack} />
        <View style={styles.topRight}>
          {onShare && <IconButton floating icon="share" label={t.share} onPress={onShare} />}
          <IconButton floating icon="more" label={t.more} onPress={onMenu} />
        </View>
      </View>

      <MapSheet
        stops={heights}
        at={selected ? -1 : at}
        onMove={moveSheet}
        header={
          <View onLayout={({ nativeEvent }) => setHeaderHeight(Math.round(nativeEvent.layout.height))} style={styles.header}>
            <Text accessibilityRole="header" numberOfLines={1} style={styles.title}>
              {trip.title}
            </Text>
            <Text numberOfLines={2} style={styles.count}>
              {trip.stops
                ? describeTrip(trip)
                : trip.total === undefined
                  ? t.trip.located(photos.length)
                  : t.trip.counts(trip.total, photos.length)}
            </Text>
            {map?.offline && <Notice text={t.trip.offline} action={t.retry} onPress={retry} />}
            {upload ? (
              <Notice
                text={t.trip.saving(upload.done, upload.total)}
                action={t.trip.stop}
                onPress={() => stopSaving(trip.id)}
              />
            ) : (
              (trip.serverId !== undefined || trip.stops) &&
              !trip.saved && <Notice text={t.trip.unsaved} action={t.save} onPress={onSave} />
            )}
            {trip.limited && <Notice text={t.trip.limited} action={t.addPhotos} onPress={onPickMore} />}
          </View>
        }>
        {(below) => (
          <ScrollView contentContainerStyle={{ paddingTop: 4, paddingBottom: insets.bottom + 24 + below }}>
            {days.map((day) => (
              <DayRow
                key={day}
                day={day}
                last={day === days.length}
                date={addDays(start, day - 1)}
                photos={(trip.stops ? photosOf(trip) : photos).filter((photo) => photo.day === day)}
                stops={
                  trip.stops &&
                  stations.flatMap(({ stop, day: stopDay }) =>
                    stop && stopDay === day ? { stop, photos: photosOf(trip, stop.id) } : []
                  )
                }
                open={day === focusedDay}
                onPress={() => focus(day)}
                onPick={(photo) => openId(photo.id)}
                onStop={(stop) => openId(stop.id)}
                onLoose={() => router.push({ pathname: '/trip/[id]/stop', params: { id: trip.id, day } })}
                onAdd={() => add(day)}
              />
            ))}
          </ScrollView>
        )}
      </MapSheet>

      {selected && (
        <Animated.View
          entering={SlideInDown.duration(240)}
          onLayout={({ nativeEvent }) => setCardHeight(nativeEvent.layout.height)}
          style={[styles.card, { bottom: insets.bottom + 12 }]}>
          {selected.stop ? (
            <StopCard
              trip={trip}
              stop={selected.stop}
              onMove={(stop) => openId(stop.id)}
              onOpen={() => router.push({ pathname: '/trip/[id]/stop', params: { id: trip.id, stop: selected.id } })}
              onClose={close}
            />
          ) : (
            selected.photo && (
              <PhotoCard
                photo={selected.photo}
                order={stations.indexOf(selected) + 1}
                count={stations.length}
                onStep={(by) => open(stations[stations.indexOf(selected) + by])}
                onEnlarge={() => setEnlarged(true)}
                onClose={close}
              />
            )
          )}
        </Animated.View>
      )}

      {enlarged && selected && (
        <PhotoViewer
          photos={photos}
          first={stations.indexOf(selected)}
          onClose={(photo) => {
            setEnlarged(false);
            openId(photo.id);
          }}
        />
      )}
    </GestureHandlerRootView>
  );
}

function Cover({ station, first, onPress }: { station: Station; first: boolean; onPress: () => void }) {
  const styles = useStyles();
  const { day, planned, stop, photo } = station;
  const time = photo && formatTime(photo.takenAt);
  const label = stop?.name ?? (first ? t.trip.first(time!) : time);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t.day(day)}, ${stop?.name ?? t.trip.photoAt(time!)}`}
      onPress={onPress}
      style={styles.cover}>
      {photo && <PhotoImage photo={photo} style={styles.coverImage} />}
      <View style={[styles.coverName, photo && styles.coverUnder]}>
        <Text numberOfLines={2} style={[styles.coverText, planned && styles.coverPlanned]}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

function Notice({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{text}</Text>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.noticeButton}>
        <Text style={styles.noticeAction}>{action}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, LAND, LIFT }) => ({
  screen: { flex: 1, backgroundColor: LAND },
  map: { flex: 1 },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  topRight: { flexDirection: 'row', gap: 10 },
  header: { paddingHorizontal: 24, paddingBottom: 12 },
  title: { fontSize: 25, lineHeight: 34, fontWeight: '700', letterSpacing: -0.6, color: INK },
  count: { fontSize: 15, lineHeight: 22, color: SUB },
  card: { position: 'absolute', left: 12, right: 12, borderRadius: 24, backgroundColor: PAPER, boxShadow: LIFT },
  // 그림자가 잘리지 않게 둘레를 조금 비운다
  cover: { alignItems: 'center', maxWidth: 128, paddingHorizontal: 8, paddingTop: 8, paddingBottom: 4 },
  coverImage: { width: 60, height: 60, borderRadius: 14, borderWidth: 3, borderColor: PAPER, backgroundColor: LAND, boxShadow: LIFT },
  coverName: { maxWidth: '100%', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: PAPER, boxShadow: LIFT },
  coverUnder: { marginTop: -9 },
  coverText: { textAlign: 'center', fontSize: 12, lineHeight: 17, fontWeight: '700', color: INK },
  coverPlanned: { color: SUB },
  notice: { marginTop: 10, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 4, borderRadius: 14, backgroundColor: LAND },
  noticeText: { flex: 1, paddingVertical: 8, fontSize: 14, lineHeight: 20, color: SUB },
  noticeButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12 },
  noticeAction: { fontSize: 15, fontWeight: '700', color: INK },
}));
