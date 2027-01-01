import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { router } from 'expo-router';
import { Alert } from 'react-native';

import { currentAccount, signOut } from './account';
import { api, ApiError } from './api';
import { dayOf, fromKey } from './days';
import { mayHoldLocation } from './jpeg';
import type { Photo } from './photos';
import { moveStop, type Stop } from './stops';
import { createStore, useStore } from './store';
import { allTrips, changeTrip, deleteTrip, findTrip, isMine, saveTrip, type Trip } from './trips';
import { t } from './words';

const LARGE = { side: 1600, quality: 0.8 };
// 목록, 지도, 공유 페이지에 쓰는 작은 사진
const SMALL = { side: 720, quality: 0.7 };
const AT_ONCE = 6;
// 서버가 주는 사진 주소는 1시간 동안만 열린다
const LINK_LIFE = 50 * 60 * 1000;

type Remote = {
  id: number;
  app_id: string;
  title: string;
  start_date: string;
  end_date: string;
  share_code: string;
  visibility: 'link' | 'private';
};
type RemoteStop = {
  id: number;
  name: string;
  lat: number;
  lng: number;
  arrived_at: string | null;
  plan_day: number | null;
  plan_time: string | null;
  memo: string;
  is_private: boolean;
};
type RemotePhoto = {
  id: number;
  storage_key: string;
  taken_at: string;
  lat: number | null;
  lng: number | null;
  stop_id: number | null;
  location_estimated: boolean;
  is_hidden: boolean;
  url: string;
  small_url: string;
};
type RemoteDetail = Remote & { stops: RemoteStop[]; photos: RemotePhoto[] };
type Slot = { storage_key: string; url: string; small_url: string };

const uploads = createStore<Record<string, { done: number; total: number } | undefined>>({});
const running = new Map<string, { stop: AbortController; finished: Promise<void> }>();

export const useUpload = (id: string) => useStore(uploads)[id];

const report = (id: string, progress?: { done: number; total: number }) =>
  uploads.set({ ...uploads.get(), [id]: progress });

export function startSaving(id: string) {
  const trip = findTrip(id);
  if (!trip || !isMine(trip, currentAccount()) || running.has(id)) return;
  const stop = new AbortController();
  report(id, { done: 0, total: 0 });
  const finished = upload(id, stop.signal)
    .then((unreadable) => {
      if (unreadable) Alert.alert(t.saving.unreadable(unreadable), t.saving.unreadableText);
    })
    .catch((error) => {
      if (!stop.signal.aborted) Alert.alert(t.saving.stopped, messageOf(error));
    })
    .finally(() => {
      running.delete(id);
      report(id);
    });
  running.set(id, { stop, finished });
}

export async function stopSaving(id: string) {
  running.get(id)?.stop.abort();
  await running.get(id)?.finished;
}

export const stopAll = () => Promise.all([...running.keys()].map(stopSaving));

const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : t.checkInternet;

// 열 수 없어서 빼놓은 사진이 몇 장인지 돌려준다.
// 중간에 끊겨도 올린 사진은 적혀 있어서, 다시 누르면 남은 것부터 올린다
async function upload(id: string, signal: AbortSignal) {
  const serverId = await register(id);
  const waiting = findTrip(id)?.photos.filter((photo) => photo.uri && !photo.key) ?? [];
  let unreadable = 0;

  for (let i = 0; i < waiting.length; i += AT_ONCE) {
    if (signal.aborted) return 0;
    report(id, { done: i, total: waiting.length });
    const batch = waiting.slice(i, i + AT_ONCE);
    const keys = await sendBatch(serverId, batch, signal);
    unreadable += batch.length - keys.size;
    const photos = findTrip(id)?.photos.map((photo) =>
      keys.has(photo.id) ? { ...photo, key: keys.get(photo.id) } : photo
    );
    changeTrip(id, { photos });
  }
  if (signal.aborted) return 0;
  // 다 올린 다음에 서버가 가까운 사진끼리 장소로 묶는다
  await api('POST', `/trips/${serverId}/build`);
  await refresh(id);
  changeTrip(id, { saved: true });
  return unreadable;
}

async function register(id: string) {
  const { title, start, end, photos, serverId } = findTrip(id)!;
  const remote = await api<Remote>('POST', '/trips', { app_id: id, title, start_date: start, end_date: end });
  if (remote.title !== title) await api('PATCH', `/trips/${remote.id}`, { title });
  const { share_code: shareCode, visibility } = remote;
  changeTrip(id, { account: currentAccount()?.id, serverId: remote.id, saved: false, shareCode, visibility });
  if (serverId === undefined || serverId === remote.id) return remote.id;

  // 다른 폰에서 지운 여행이면 서버에 사진이 없으니 이 폰에 있는 사진을 처음부터 다시 올린다
  const onPhone = photos
    .filter((photo) => photo.uri)
    .map(({ id, uri, day, takenAt, latitude, longitude }) => ({ id, uri, day, takenAt, latitude, longitude }));
  if (onPhone.length === 0) {
    await api('DELETE', `/trips/${remote.id}`);
    deleteTrip(id);
    throw new ApiError(404, t.saving.removedElsewhere);
  }
  changeTrip(id, { photos: onPhone, stops: undefined });
  return remote.id;
}

async function sendBatch(serverId: number, photos: Photo[], signal: AbortSignal) {
  const made = await Promise.all(photos.map(async (photo) => ({ photo, files: await shrink(photo.uri) })));
  const ready = made.flatMap(({ photo, files }) => (files ? { photo, ...files } : []));
  try {
    if (ready.length === 0) return new Map<string, string>();
    const slots = await api<Slot[]>('POST', `/trips/${serverId}/upload-urls`, {
      photos: ready.map(({ large, small }) => ({ size: large.size, small_size: small.size })),
    });
    await Promise.all(
      ready.flatMap(({ large, small }, i) => [put(large, slots[i].url, signal), put(small, slots[i].small_url, signal)])
    );
    await api('POST', `/trips/${serverId}/photos`, {
      photos: ready.map(({ photo }, i) => ({
        storage_key: slots[i].storage_key,
        taken_at: new Date(photo.takenAt).toISOString(),
        lat: photo.latitude ?? null,
        lng: photo.longitude ?? null,
      })),
    });
    return new Map(ready.map(({ photo }, i) => [photo.id, slots[i].storage_key]));
  } finally {
    ready.forEach(({ large, small }) => {
      large.delete();
      small.delete();
    });
  }
}

async function shrink(uri: string) {
  const large = await redraw(uri, LARGE);
  const small = large && (await redraw(large.uri, SMALL));
  if (large && small) return { large, small };
  large?.delete();
  return null;
}

// 다시 그려서 저장하면 원본에 있던 위치, 기종 같은 정보가 빠진다
async function redraw(uri: string, { side, quality }: typeof LARGE) {
  try {
    const context = ImageManipulator.manipulate(uri, { maxWidth: side, maxHeight: side });
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ compress: quality, format: SaveFormat.JPEG });
    image.release();
    context.release();
    const file = new File(saved.uri);
    if (!mayHoldLocation(file.bytesSync())) return file;
    file.delete();
  } catch {}
  return null;
}

async function put(file: File, url: string, signal: AbortSignal) {
  const send = async () => {
    const { status } = await file.upload(url, { httpMethod: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, signal });
    if (status !== 200) throw new ApiError(status, t.saving.uploadFailed);
  };
  try {
    await send();
  } catch (error) {
    if (signal.aborted) throw error;
    await send();
  }
}

const toStop = ({ id, name, lat, lng, arrived_at, plan_day, plan_time, memo, is_private }: RemoteStop): Stop => ({
  id,
  name,
  latitude: lat,
  longitude: lng,
  arrivedAt: arrived_at === null ? undefined : Date.parse(arrived_at),
  planDay: plan_day ?? undefined,
  planTime: plan_time?.slice(0, 5),
  memo,
  isPrivate: is_private,
});

// 올라가기만 하고 아직 장소로 묶지 못한 사진
const unplaced = (photo: Photo) => photo.latitude !== undefined && !photo.hidden && photo.stopId === undefined;

// 서버에 있는 대로 맞춘다. 사진 파일은 폰에 있는 것을 계속 쓴다
function takeIn(detail: RemoteDetail, photos: Photo[]) {
  const start = fromKey(detail.start_date);
  const onPhone = new Map(photos.map((photo) => [photo.key, photo]));
  const saved = detail.photos.map((photo): Photo => {
    const takenAt = Date.parse(photo.taken_at);
    return {
      id: photo.storage_key,
      uri: '',
      day: dayOf(takenAt, start),
      takenAt,
      latitude: photo.lat ?? undefined,
      longitude: photo.lng ?? undefined,
      ...onPhone.get(photo.storage_key),
      key: photo.storage_key,
      serverId: photo.id,
      stopId: photo.stop_id ?? undefined,
      estimated: photo.location_estimated,
      hidden: photo.is_hidden,
    };
  });
  const keys = new Set(saved.map((photo) => photo.key));
  const others = photos.filter((photo) => !photo.key || !keys.has(photo.key));
  // 묶기 전이라 장소가 없는 것과 정말 없는 것을 구별한다
  const waiting = detail.stops.length === 0 && saved.some(unplaced);
  return {
    shareCode: detail.share_code,
    visibility: detail.visibility,
    stops: waiting ? undefined : detail.stops.map(toStop),
    photos: [...saved, ...others].sort((a, b) => a.takenAt - b.takenAt),
  };
}

const getDetail = async (serverId: number) => {
  const detail = await api<RemoteDetail>('GET', `/trips/${serverId}`);
  keepLinks(serverId, Promise.resolve(detail));
  return detail;
};

async function refresh(id: string) {
  const serverId = findTrip(id)?.serverId;
  if (serverId === undefined) return;
  const detail = await getDetail(serverId);
  const trip = findTrip(id);
  // 받는 사이에 또 고쳤으면 그걸 보낸 다음에 다시 받는다
  if (trip?.serverId === serverId && !editing.has(id)) changeTrip(id, takeIn(detail, trip.photos));
}

// 다른 폰에서 고친 것이 있으면 여행을 열 때 가져온다
export async function refreshTrip(id: string) {
  if (currentAccount()?.token && findTrip(id)?.saved && !running.has(id)) await refresh(id).catch(() => {});
}

// 아직 서버에 다 보내지 못한 여행과 고치기 전 모습
const editing = new Map<string, { left: number; before?: Trip }>();
let line: Promise<unknown> = Promise.resolve();

// 화면은 바로 바꾸고 서버에는 고친 순서대로 하나씩 보낸다. 다 보내면 서버에 있는 대로 다시 맞춘다
function edit<T>(id: string, send: () => Promise<T>, shown: Partial<Trip> = {}): Promise<T | undefined> {
  const now = editing.get(id) ?? { left: 0, before: findTrip(id) };
  now.left++;
  editing.set(id, now);
  changeTrip(id, shown);
  const sent = line.then(send).catch((error) => {
    const login = { text: t.logIn, onPress: () => router.push('/login') };
    const expired = error instanceof ApiError && error.status === 401;
    Alert.alert(t.saving.changeFailed, messageOf(error), expired ? [{ text: t.close }, login] : undefined);
    return undefined;
  });
  const done = sent.then(async (result) => {
    now.left--;
    if (now.left > 0) return result;
    editing.delete(id);
    await refresh(id).catch(() => result === undefined && now.before && putBack(now.before));
    return result;
  });
  line = done;
  return done;
}

// 인터넷이 끊겨 서버에 물어볼 수도 없으면 고치기 전 모습으로 돌린다
function putBack({ id, stops, photos: before }: Trip) {
  const old = new Map(before.map((photo) => [photo.id, photo]));
  const photos = findTrip(id)?.photos.map((photo) => {
    const { stopId, hidden } = old.get(photo.id) ?? photo;
    return { ...photo, stopId, hidden };
  });
  changeTrip(id, { stops, photos });
}

const isoOf = (time?: number) => (time === undefined ? null : new Date(time).toISOString());

export function changeStop(trip: Trip, stopId: number, changes: Partial<Stop>) {
  const { name, memo, isPrivate } = changes;
  const body = {
    name,
    memo,
    is_private: isPrivate,
    ...('planTime' in changes && { plan_time: changes.planTime ?? null }),
    ...('arrivedAt' in changes && { arrived_at: isoOf(changes.arrivedAt) }),
  };
  const stops = trip.stops?.map((stop) => (stop.id === stopId ? { ...stop, ...changes } : stop));
  return edit(trip.id, () => api('PATCH', `/stops/${stopId}`, body).then(() => true), { stops });
}

export function reorderStop(trip: Trip, stopId: number, day: number, order: number) {
  const stops = moveStop(trip, stopId, day, order);
  const { arrivedAt } = stops.find((stop) => stop.id === stopId)!;
  const when = arrivedAt === undefined ? { plan_day: day } : { arrived_at: isoOf(arrivedAt) };
  return edit(trip.id, () => api('PATCH', `/stops/${stopId}`, { ...when, order }).then(() => true), { stops });
}

export type NewStop = { name?: string; latitude?: number; longitude?: number; planDay?: number; arrivedAt?: number };

// 사진을 같이 주면 그 사진들을 떼어 내서 새 장소로 만든다
export const addStop = (trip: Trip, { name, latitude, longitude, planDay, arrivedAt }: NewStop, photos: Photo[] = []) =>
  edit(trip.id, () =>
    api<number>('POST', `/trips/${trip.serverId}/stops`, {
      name,
      lat: latitude,
      lng: longitude,
      plan_day: planDay,
      arrived_at: arrivedAt && isoOf(arrivedAt),
      photo_ids: photos.map((photo) => photo.serverId),
    })
  );

// 장소를 빼면 그 안의 사진도 여행에서 빠진다
export const removeStop = (trip: Trip, stopId: number) =>
  edit(trip.id, () => api('DELETE', `/stops/${stopId}`).then(() => true), {
    stops: trip.stops?.filter((stop) => stop.id !== stopId),
    photos: trip.photos.map((photo) => (photo.stopId === stopId ? { ...photo, stopId: undefined, hidden: true } : photo)),
  });

async function sendEach(photos: Photo[], body: object) {
  for (let i = 0; i < photos.length; i += AT_ONCE) {
    await Promise.all(photos.slice(i, i + AT_ONCE).map(({ serverId }) => api('PATCH', `/photos/${serverId}`, body)));
  }
  return true;
}

function changePhotos(trip: Trip, photos: Photo[], shown: Partial<Photo>, send: () => Promise<boolean>) {
  const ids = new Set(photos.map((photo) => photo.id));
  return edit(trip.id, send, { photos: trip.photos.map((photo) => (ids.has(photo.id) ? { ...photo, ...shown } : photo)) });
}

export const movePhotos = (trip: Trip, photos: Photo[], stopId: number) =>
  changePhotos(trip, photos, { stopId, estimated: false }, () => sendEach(photos, { stop_id: stopId }));

export const hidePhotos = (trip: Trip, photos: Photo[]) =>
  changePhotos(trip, photos, { hidden: true }, () => sendEach(photos, { is_hidden: true }));

// 장소까지 빠졌던 사진은 돌아온 다음 다시 묶어야 자리를 찾는다
export const showHidden = (trip: Trip) => {
  const hidden = trip.photos.filter((photo) => photo.hidden);
  return changePhotos(trip, hidden, { hidden: false }, async () => {
    await sendEach(hidden, { is_hidden: false });
    await api('POST', `/trips/${trip.serverId}/build`);
    return true;
  });
};

// 새 폰에서 로그인하면 서버에 있는 여행을 가져온다. 사진은 볼 때마다 서버에서 받는다
export async function bringTrips() {
  const account = currentAccount();
  if (!account?.token) return;
  const remote = await api<Remote[]>('GET', '/trips');

  // 다른 폰에서 지웠고 이 폰에 사진도 없으면 보여줄 게 없다
  for (const { id, serverId, account: owner, photos } of allTrips()) {
    const deleted = owner === account.id && serverId !== undefined && remote.every((trip) => trip.id !== serverId);
    if (deleted && photos.every((photo) => !photo.uri)) deleteTrip(id);
  }

  for (const { id, app_id } of remote) {
    if (findTrip(app_id)) continue;
    const detail = await getDetail(id);
    if (currentAccount()?.id !== account.id) return;
    // 만들다 만 빈 여행은 가져와도 보여줄 게 없다
    if (detail.photos.length === 0 && detail.stops.length === 0) continue;
    const inside = takeIn(detail, []);
    saveTrip({
      id: app_id,
      title: detail.title,
      start: detail.start_date,
      end: detail.end_date,
      limited: false,
      ...inside,
      account: account.id,
      serverId: id,
      // 올리다 멈춘 여행은 저장을 다시 누르면 장소로 묶인다
      saved: !inside.photos.some(unplaced),
    });
  }
}

export function renameTrip(id: string, title: string) {
  const serverId = findTrip(id)?.serverId;
  changeTrip(id, { title });
  if (serverId !== undefined) {
    api('PATCH', `/trips/${serverId}`, { title }).catch(() => changeTrip(id, { saved: false }));
  }
}

// 링크를 껐다고 보였는데 아직 열리면 안 되니, 서버가 바꾼 다음에 화면을 바꾼다
export async function setVisibility(id: string, visibility: 'link' | 'private') {
  await api('PATCH', `/trips/${findTrip(id)?.serverId}`, { visibility });
  changeTrip(id, { visibility });
}

// 서버에서 먼저 지운다. 실패하면 여행이 남아 있어서 다시 지울 수 있다
export async function removeTrip(id: string) {
  await stopSaving(id);
  const serverId = findTrip(id)?.serverId;
  if (serverId !== undefined) {
    try {
      await api('DELETE', `/trips/${serverId}`);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error;
    }
  }
  deleteTrip(id);
}

// 이 폰에만 있는 여행은 남긴다
export async function deleteAccount() {
  await stopAll();
  const id = currentAccount()?.id;
  await api('DELETE', '/me');
  for (const trip of allTrips()) if (trip.account === id) deleteTrip(trip.id);
  signOut();
}

type Links = Map<string, { large: string; small: string }>;

const links = new Map<number, { until: number; urls: Promise<Links> }>();

function keepLinks(serverId: number, detail: Promise<RemoteDetail>) {
  const urls = detail.then(
    ({ photos }) => new Map(photos.map(({ storage_key, url, small_url }) => [storage_key, { large: url, small: small_url }]))
  );
  const link = { until: Date.now() + LINK_LIFE, urls };
  links.set(serverId, link);
  urls.catch(() => links.delete(serverId));
  return link;
}

// 사진 이름은 trips/여행 번호/무작위.jpg 모양이다. 한 여행의 주소는 한 번에 받아 같이 쓴다
export async function photoLink(key: string, large = false) {
  const serverId = Number(key.split('/')[1]);
  let link = links.get(serverId);
  if (!link || link.until < Date.now()) link = keepLinks(serverId, api('GET', `/trips/${serverId}`));
  return (await link.urls).get(key)?.[large ? 'large' : 'small'];
}
