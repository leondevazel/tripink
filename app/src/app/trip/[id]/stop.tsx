import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, BackHandler, Linking, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet } from '@/components/BottomSheet';
import { EditSheet } from '@/components/EditSheet';
import { Icon, IconButton, type IconName } from '@/components/IconButton';
import { MenuRow } from '@/components/MenuRow';
import { PhotoGrid } from '@/components/PhotoGrid';
import { PhotoViewer } from '@/components/PhotoViewer';
import { StationBand } from '@/components/StationBand';
import { StopPicker } from '@/components/StopPicker';
import { Text } from '@/components/Text';
import { Toggle } from '@/components/Toggle';
import { WideButton } from '@/components/WideButton';
import { addDays, atTime, formatTime, fromKey, readTime } from '@/lib/days';
import type { Photo } from '@/lib/photos';
import { findPlaces, mapLink, type Place, streetLink } from '@/lib/places';
import { describeStop, guessArrival, isPast, isPlanned, photosOf, type Stop, stopDay } from '@/lib/stops';
import { addStop, changeStop, hidePhotos, movePhotos, removeStop } from '@/lib/sync';
import { type Trip, useTrips } from '@/lib/trips';
import { themed } from '@/lib/useTheme';
import { t } from '@/lib/words';

type Sheet = 'menu' | 'name' | 'memo' | 'time' | 'split' | 'move';

// stop이 있으면 그 장소, day만 있으면 그날 어디인지 모르는 사진들
export default function StopPage() {
  const { id, stop: stopId, day } = useLocalSearchParams<{ id: string; stop?: string; day?: string }>();
  const router = useRouter();
  const trip = useTrips().find((one) => one.id === id);
  const stop = trip?.stops?.find((s) => String(s.id) === stopId);
  const photos = !trip
    ? []
    : stopId
      ? photosOf(trip, stop?.id)
      : photosOf(trip).filter((photo) => photo.day === Number(day));
  // 장소를 뺐거나 사진을 모두 옮겨서 장소가 없어지면 지도로 돌아간다
  const gone = !trip || (stopId ? !stop : photos.length === 0);

  useEffect(() => {
    if (gone) router.back();
  }, [gone, router]);

  return gone ? null : <StopView trip={trip} stop={stop} photos={photos} day={Number(day)} />;
}

function StopView({ trip, stop, photos, day }: { trip: Trip; stop?: Stop; photos: Photo[]; day: number }) {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [enlarged, setEnlarged] = useState<number | null>(null);
  const [nearby, setNearby] = useState<Place[]>([]);
  const chosen = photos.filter((photo) => picked?.has(photo.id));

  useEffect(() => {
    if (!picked) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicked(null);
      return true;
    });
    return () => back.remove();
  }, [picked]);

  function toggle(photo: Photo) {
    // 아직 서버에 올리지 않은 사진은 옮길 수 없다
    if (photo.serverId === undefined) {
      Alert.alert(t.stop.unsaved, t.stop.unsavedText);
      return;
    }
    const next = new Set(picked);
    if (!next.delete(photo.id)) next.add(photo.id);
    setPicked(next);
  }

  function openName(kind: 'name' | 'split') {
    setSheet(kind);
    const spot = kind === 'name' ? stop : (chosen.find((photo) => photo.latitude !== undefined) ?? stop);
    const { latitude, longitude } = spot ?? {};
    if (latitude === undefined || longitude === undefined) return;
    findPlaces('', { latitude, longitude })
      .then(setNearby)
      .catch(() => {});
  }

  function finish(work: () => Promise<unknown>) {
    setSheet(null);
    setPicked(null);
    work();
  }

  function confirmHide() {
    Alert.alert(t.stop.excludeAsk(chosen.length), t.stop.excludeText, [
      { text: t.cancel },
      { text: t.stop.exclude, style: 'destructive', onPress: () => finish(() => hidePhotos(trip, chosen)) },
    ]);
  }

  const allPicked = chosen.length === photos.length;

  return (
    <View style={styles.screen}>
      <PhotoGrid
        lead={stop !== undefined}
        photos={photos}
        picked={picked}
        onPress={(photo) => (picked ? toggle(photo) : setEnlarged(photos.indexOf(photo)))}
        onHold={toggle}
        header={
          stop ? (
            <StopHeader trip={trip} stop={stop} photos={photos.length} onMemo={() => setSheet('memo')} />
          ) : (
            <View style={styles.header}>
              <Text accessibilityRole="header" style={styles.title}>
                {t.stop.looseTitle(day)}
              </Text>
              <Text style={styles.detail}>{t.stop.looseText}</Text>
            </View>
          )
        }
        footer={<View style={{ height: insets.bottom + 40 }} />}
      />

      <View pointerEvents="box-none" style={[styles.top, picked && styles.picking, { paddingTop: insets.top + 16 }]}>
        <IconButton
          floating={!picked}
          icon={picked ? 'close' : 'back'}
          label={picked ? t.stop.stopPicking : t.back}
          onPress={() => (picked ? setPicked(null) : router.back())}
        />
        {picked && <Text style={styles.count}>{t.stop.selected(chosen.length)}</Text>}
        {photos.length > 0 && (
          <Pressable
            accessibilityRole="button"
            onPress={() => setPicked(new Set(picked && !allPicked ? photos.flatMap((p) => (p.serverId ? p.id : [])) : []))}
            style={({ pressed }) => [styles.pick, !picked && styles.floating, pressed && styles.pressed]}>
            <Text style={styles.pickText}>{!picked ? t.stop.select : allPicked ? t.stop.clear : t.stop.selectAll}</Text>
          </Pressable>
        )}
        {stop && !picked && (
          <View style={photos.length === 0 && styles.pushed}>
            <IconButton floating icon="more" label={t.more} onPress={() => setSheet('menu')} />
          </View>
        )}
      </View>

      {picked && (
        <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
          <BarButton label={t.stop.move} disabled={chosen.length === 0} onPress={() => setSheet('move')} />
          <BarButton
            label={t.stop.split}
            // 위치 없는 사진만으로는 새 장소가 어디인지 알 수 없다
            disabled={chosen.length === 0 || (!stop && chosen.every((photo) => photo.latitude === undefined))}
            onPress={() => openName('split')}
          />
          <BarButton label={t.stop.exclude} disabled={chosen.length === 0} onPress={confirmHide} />
        </View>
      )}

      {sheet === 'menu' && stop && (
        <StopMenu
          trip={trip}
          stop={stop}
          photos={photos.length}
          onName={() => openName('name')}
          onTime={() => setSheet('time')}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'name' && stop && (
        <EditSheet
          title={t.stop.name}
          value={stop.name}
          maxLength={60}
          suggestions={nearby.map(({ name, kind }) => ({ name, detail: kind }))}
          onDone={(name) => finish(() => changeStop(trip, stop.id, { name }))}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'memo' && stop && (
        <EditSheet
          canClear
          title={t.stop.memo}
          value={stop.memo}
          maxLength={200}
          onDone={(memo) => finish(() => changeStop(trip, stop.id, { memo }))}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'time' && stop && (
        <EditSheet
          canClear={isPlanned(stop)}
          title={isPlanned(stop) ? t.stop.planTime : t.stop.arrival}
          hint={isPlanned(stop) ? t.stop.planTimeHint : t.stop.timeHint}
          value={isPlanned(stop) ? (stop.planTime ?? '') : formatTime(stop.arrivedAt!)}
          maxLength={5}
          keyboard="number-pad"
          read={readTime}
          onDone={(time) => finish(() => changeStop(trip, stop.id, timeOf(trip, stop, time)))}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'split' && (
        <EditSheet
          title={t.stop.newName}
          hint={t.stop.newHint(chosen.length)}
          value={stop?.name ?? ''}
          maxLength={60}
          suggestions={nearby.map(({ name, kind }) => ({ name, detail: kind }))}
          onDone={(name) => finish(() => addStop(trip, { name }, chosen))}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'move' && (
        <StopPicker
          trip={trip}
          title={t.stop.moveTo}
          except={stop?.id}
          onPick={(to) => finish(() => movePhotos(trip, chosen, to.id))}
          onClose={() => setSheet(null)}
        />
      )}
      {enlarged !== null && photos.length > 0 && (
        <PhotoViewer photos={photos} first={enlarged} onClose={() => setEnlarged(null)} />
      )}
    </View>
  );
}

function timeOf(trip: Trip, stop: Stop, time: string): Partial<Stop> {
  if (isPlanned(stop)) return { planTime: time || undefined };
  const start = fromKey(trip.start);
  return { arrivedAt: atTime(addDays(start, stopDay(stop, start) - 1), time) };
}

type HeaderProps = { trip: Trip; stop: Stop; photos: number; onMemo: () => void };

function StopHeader({ trip, stop, photos, onMemo }: HeaderProps) {
  const styles = useStyles();
  const router = useRouter();
  const start = fromKey(trip.start);
  const stops = trip.stops ?? [];
  const now = stops.indexOf(stop);
  const day = stopDay(stop, start);
  // 전날까지 지났으면 오늘이거나 이미 지난 날이다
  const canVisit = isPlanned(stop) && isPast(trip, day - 1);

  return (
    <View>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          {stop.name}
        </Text>
        <Text style={styles.detail}>{describeStop(stop, start, photos)}</Text>
        {stop.isPrivate && <Text style={styles.detail}>{t.stop.hiddenNote}</Text>}
      </View>
      <StationBand
        stop={stop}
        start={start}
        before={stops[now - 1]}
        after={stops[now + 1]}
        onMove={(next) => router.setParams({ stop: String(next.id) })}
      />
      {canVisit && (
        <View style={styles.visit}>
          <WideButton
            label={t.stop.visited}
            onPress={() => changeStop(trip, stop.id, { arrivedAt: guessArrival(trip, day, stop.planTime) })}
          />
        </View>
      )}
      {stop.memo !== '' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t.stop.memo}, ${stop.memo}`}
          onPress={onMemo}
          style={({ pressed }) => [styles.memo, pressed && styles.pressed]}>
          <Text style={styles.memoText}>{stop.memo}</Text>
        </Pressable>
      )}
      <View style={styles.actions}>
        {stop.memo === '' && <Action icon="edit" label={t.stop.memo} onPress={onMemo} />}
        <Action icon="pin" label={t.stop.maps} onPress={() => Linking.openURL(mapLink(stop))} />
        <Action icon="street" label={t.stop.street} onPress={() => Linking.openURL(streetLink(stop))} />
      </View>
    </View>
  );
}

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <Icon name={icon} size={20} />
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

type MenuProps = { trip: Trip; stop: Stop; photos: number; onName: () => void; onTime: () => void; onClose: () => void };

function StopMenu({ trip, stop, photos, onName, onTime, onClose }: MenuProps) {
  const router = useRouter();
  const canUndo = !isPlanned(stop) && stop.planDay !== undefined && photos === 0;

  function confirmRemove() {
    Alert.alert(t.stop.removeAsk(stop.name), photos > 0 ? t.stop.removeText(photos) : undefined, [
      { text: t.cancel },
      { text: t.remove, style: 'destructive', onPress: () => removeStop(trip, stop.id) },
    ]);
  }

  return (
    <BottomSheet onClose={onClose}>
      <MenuRow label={t.rename} onPress={onName} />
      <MenuRow label={t.stop.changeTime} onPress={onTime} />
      <MenuRow
        label={t.reorder}
        onPress={() => {
          onClose();
          router.push({ pathname: '/trip/[id]/order', params: { id: trip.id } });
        }}
      />
      <MenuRow
        label={t.stop.hide}
        hint={t.stop.hideHint}
        right={
          <Toggle
            label={t.stop.hide}
            value={stop.isPrivate ?? false}
            onChange={(isPrivate) => changeStop(trip, stop.id, { isPrivate })}
          />
        }
      />
      {canUndo && (
        <MenuRow
          label={t.stop.unvisit}
          onPress={() => {
            onClose();
            changeStop(trip, stop.id, { arrivedAt: undefined });
          }}
        />
      )}
      <MenuRow danger label={t.stop.remove} onPress={confirmRemove} />
    </BottomSheet>
  );
}

function BarButton({ label, disabled, onPress }: { label: string; disabled: boolean; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.barButton, (pressed || disabled) && styles.pressed]}>
      <Text style={styles.barText}>{label}</Text>
    </Pressable>
  );
}

const useStyles = themed(({ PAPER, INK, SUB, SOFT, LAND, LIFT }) => ({
  screen: { flex: 1, backgroundColor: PAPER },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20 },
  picking: { paddingHorizontal: 8, paddingBottom: 8, backgroundColor: PAPER },
  count: { fontSize: 18, lineHeight: 26, fontWeight: '700', color: INK },
  pick: { minHeight: 48, marginLeft: 'auto', justifyContent: 'center', paddingHorizontal: 16 },
  floating: { borderRadius: 24, backgroundColor: PAPER, boxShadow: LIFT },
  pushed: { marginLeft: 'auto' },
  pickText: { fontSize: 15, lineHeight: 22, fontWeight: '700', color: INK },
  pressed: { opacity: 0.45 },
  header: { paddingHorizontal: 24, paddingBottom: 18 },
  title: { fontSize: 32, lineHeight: 43, fontWeight: '700', letterSpacing: -0.8, color: INK },
  detail: { marginTop: 2, fontSize: 15, lineHeight: 23, color: SUB },
  visit: { marginTop: 8, marginHorizontal: 20 },
  memo: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 8 },
  memoText: { fontSize: 18, lineHeight: 29, color: INK },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 20 },
  action: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 12, backgroundColor: SOFT },
  actionText: { fontSize: 15, lineHeight: 22, fontWeight: '500', color: INK },
  bar: { flexDirection: 'row', backgroundColor: LAND },
  barButton: { flex: 1, minHeight: 64, alignItems: 'center', justifyContent: 'center' },
  barText: { fontSize: 16, lineHeight: 23, fontWeight: '700', color: INK },
}));
