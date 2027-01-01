// 새 API(expo-media-library)의 getLocation은 안드로이드 10 이상에서 위치가 가려진 파일을 읽는다.
// 원본 위치를 요청하는 건 legacy 쪽뿐이라 legacy를 쓴다. (SDK 58 기준)
import * as MediaLibrary from 'expo-media-library/legacy';

import { addDays, dayOf, startOfDay } from './days.ts';
import type { Shot } from './findTrips.ts';

export type Photo = {
  id: string;
  // 폰에 없고 서버에만 있는 사진은 비어 있다
  uri: string;
  // 서버에 올린 사진의 이름
  key?: string;
  day: number;
  takenAt: number;
  // 위치를 끄고 찍은 사진에는 없다
  latitude?: number;
  longitude?: number;
  // 여기부터는 서버에 저장한 사진에만 있다
  serverId?: number;
  stopId?: number;
  // 위치가 없어서 시간만 보고 장소에 넣은 사진
  estimated?: boolean;
  hidden?: boolean;
};

export type LocatedPhoto = Photo & { latitude: number; longitude: number };

export const located = (photos: Photo[]) =>
  photos.filter((photo): photo is LocatedPhoto => photo.latitude !== undefined && !photo.hidden);

export type Progress = {
  checked: number;
  total: number;
  located: number;
  lastTakenAt: number;
  perDay: Record<number, number>;
};

// 사진을 다시 찾았을 때, 이미 올린 사진을 또 올리지 않게 이름을 옮겨 붙인다.
// 폰에서 지운 사진은 서버에 있는 것으로 계속 보여준다
export function keepUploaded(old: Photo[], found: Photo[]): Photo[] {
  const markOf = (photo: Omit<Photo, 'id' | 'uri'>) => `${photo.takenAt} ${photo.latitude} ${photo.longitude}`;
  const uploaded = new Map<string, Photo[]>();
  for (const photo of old) {
    if (photo.key) uploaded.set(markOf(photo), [...(uploaded.get(markOf(photo)) ?? []), photo]);
  }
  // 사진첩에서 새로 읽은 건 파일 위치뿐이라, 서버에서 받은 나머지는 전에 알던 것을 쓴다
  const photos = found.map(({ id, uri, ...rest }) => ({ ...rest, ...uploaded.get(markOf(rest))?.shift(), id, uri }));
  const onlyOnServer = [...uploaded.values()].flat().map((photo) => ({ ...photo, uri: '' }));
  return [...photos, ...onlyOnServer].sort((a, b) => a.takenAt - b.takenAt);
}

// 스크린샷 폴더는 삼성은 DCIM, 픽셀은 Pictures 아래에 있지만 이름은 같다
const isScreenshot = (uri: string) => /\/screenshots?\//i.test(uri);

// GPS를 못 잡은 채 0, 0을 적어두는 카메라가 있다
const placeIn = (location?: MediaLibrary.Location | null) =>
  location && (location.latitude !== 0 || location.longitude !== 0)
    ? { latitude: location.latitude, longitude: location.longitude }
    : undefined;

// 위치는 파일을 하나씩 열어야 알 수 있어서, 먼저 날짜와 파일 이름만 훑는다
export async function listShots(since: Date, signal: AbortSignal): Promise<Shot[]> {
  const shots: Shot[] = [];
  let after: string | undefined;
  while (!signal.aborted) {
    const page = await MediaLibrary.getAssetsAsync({
      mediaType: 'photo',
      createdAfter: since.getTime(),
      sortBy: [['creationTime', true]],
      first: 1000,
      after,
    });
    for (const { id, uri, creationTime } of page.assets) {
      if (!isScreenshot(uri)) shots.push({ id, uri, takenAt: creationTime, camera: /\/DCIM\//.test(uri) });
    }
    if (!page.hasNextPage) break;
    after = page.endCursor;
  }
  return shots;
}

export async function locate(shot: Shot) {
  // 읽을 수 없는 사진 한 장 때문에 찾기를 멈추지 않는다
  const info = await MediaLibrary.getAssetInfoAsync(shot.id).catch(() => null);
  return placeIn(info?.location);
}

// 중간에 그만두면 null을 돌려준다
export async function loadPhotos(
  start: Date,
  end: Date,
  onProgress: (progress: Progress) => void,
  signal?: AbortSignal
) {
  const photos: Photo[] = [];
  let withPlace = 0;
  const perDay: Record<number, number> = {};
  let checked = 0;
  let screenshots = 0;
  let after: string | undefined;

  while (true) {
    const page = await MediaLibrary.getAssetsAsync({
      mediaType: 'photo',
      createdAfter: startOfDay(start).getTime() - 1, // 경계값은 포함되지 않아서 1ms 앞당긴다
      createdBefore: addDays(end, 1).getTime(),
      sortBy: [['creationTime', true]],
      first: 100,
      after,
      resolveWithFullInfo: true,
    });
    if (signal?.aborted) return null;

    for (const { id, uri, creationTime, location } of page.assets) {
      if (isScreenshot(uri)) {
        screenshots++;
        continue;
      }
      checked++;
      const day = dayOf(creationTime, start);
      perDay[day] = (perDay[day] ?? 0) + 1;
      const place = placeIn(location);
      if (place) withPlace++;
      photos.push({ id, uri, day, takenAt: creationTime, ...place });
    }

    const last = page.assets.at(-1);
    if (last) {
      onProgress({
        checked,
        total: page.totalCount - screenshots,
        located: withPlace,
        lastTakenAt: last.creationTime,
        perDay: { ...perDay },
      });
    }
    if (!page.hasNextPage) return { total: checked, photos };
    after = page.endCursor;
  }
}
