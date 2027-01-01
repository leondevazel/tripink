import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert } from 'react-native';

import { AccessScreen } from '@/components/AccessScreen';
import { EditSheet } from '@/components/EditSheet';
import { MapScreen } from '@/components/MapScreen';
import { SearchScreen } from '@/components/SearchScreen';
import { ShareSheet } from '@/components/ShareSheet';
import { TripMenu } from '@/components/TripMenu';
import { useAccount } from '@/lib/account';
import { ApiError, hasServer } from '@/lib/api';
import { dayOf, formatSpan, fromKey } from '@/lib/days';
import { keepUploaded, located } from '@/lib/photos';
import { refreshTrip, removeTrip, renameTrip, showHidden, startSaving, useUpload } from '@/lib/sync';
import { changeTrip, findTrip, type Trip, useTrips } from '@/lib/trips';
import { usePhotoSearch } from '@/lib/usePhotoSearch';
import { t } from '@/lib/words';

export default function TripPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const trip = useTrips().find((one) => one.id === id);
  const router = useRouter();
  const gone = !trip;

  // 지웠거나 없는 여행이면 첫 화면으로 보낸다
  useEffect(() => {
    if (gone) router.dismissTo('/');
  }, [gone, router]);

  return trip ? <TripView trip={trip} /> : null;
}

function TripView({ trip }: { trip: Trip }) {
  const router = useRouter();
  const account = useAccount();
  const upload = useUpload(trip.id);
  const [menu, setMenu] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [sharing, setSharing] = useState(false);
  const hidden = trip.photos.filter((photo) => photo.hidden).length;
  const start = fromKey(trip.start);
  const end = fromKey(trip.end);

  useEffect(() => {
    refreshTrip(trip.id);
  }, [trip.id]);

  const search = usePhotoSearch(start, end, (found) => {
    // 장소를 넣어 둔 여행이면 위치 없는 사진도 시간을 보고 장소에 넣을 수 있다
    if (found.photos.length === 0 || (!trip.stops?.length && located(found.photos).length === 0)) {
      Alert.alert(t.trip.noLocated);
      return;
    }
    const photos = keepUploaded(findTrip(trip.id)?.photos ?? [], found.photos);
    changeTrip(trip.id, { ...found, photos, saved: trip.saved && photos.every((photo) => photo.key) });
  });

  function save() {
    setMenu(false);
    if (account?.token) startSaving(trip.id);
    else router.push({ pathname: '/login', params: { trip: trip.id } });
  }

  // 링크로 공유하려면 여행이 서버에 있어야 한다
  function share() {
    if (upload) Alert.alert(t.trip.stillSaving, t.trip.shareLater);
    else if (trip.shareCode) setSharing(true);
    else save();
  }

  async function remove() {
    setMenu(false);
    try {
      await removeTrip(trip.id);
    } catch (error) {
      const { status = 0, message = t.tryLater } = error instanceof ApiError ? error : {};
      const login = { text: t.logIn, onPress: () => router.push('/login') };
      Alert.alert(t.tripMenu.removeFailed, message, status === 401 ? [{ text: t.close }, login] : undefined);
    }
  }

  if (search.step === 'access') {
    return (
      <AccessScreen what={t.access.period(formatSpan(start, end))} onContinue={search.ask} onBack={search.stop} />
    );
  }
  if (search.step === 'search') {
    return <SearchScreen start={start} days={dayOf(end, start)} progress={search.progress} onStop={search.stop} />;
  }
  return (
    <>
      <MapScreen
        trip={trip}
        upload={upload}
        onSave={save}
        onPickMore={search.ask}
        onShare={hasServer ? share : undefined}
        onMenu={() => setMenu(true)}
        onBack={() => router.dismissTo('/')}
      />
      {menu && (
        <TripMenu
          onServer={trip.serverId !== undefined}
          save={!hasServer || upload ? undefined : trip.saved ? 'done' : 'ready'}
          hidden={hidden}
          hasPhotos={trip.photos.length > 0}
          onSave={save}
          onOrder={
            trip.stops && trip.stops.length > 0
              ? () => {
                  setMenu(false);
                  router.push({ pathname: '/trip/[id]/order', params: { id: trip.id } });
                }
              : undefined
          }
          onRename={() => {
            setMenu(false);
            setRenaming(true);
          }}
          onShowHidden={() => {
            setMenu(false);
            showHidden(trip);
          }}
          onRefresh={() => {
            setMenu(false);
            search.open();
          }}
          onDelete={remove}
          onClose={() => setMenu(false)}
        />
      )}
      {sharing && <ShareSheet trip={trip} onClose={() => setSharing(false)} />}
      {renaming && (
        <EditSheet
          title={t.trip.name}
          value={trip.title}
          maxLength={30}
          onDone={(title) => {
            renameTrip(trip.id, title);
            setRenaming(false);
          }}
          onClose={() => setRenaming(false)}
        />
      )}
    </>
  );
}
