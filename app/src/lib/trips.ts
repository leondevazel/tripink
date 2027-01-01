import { Directory, File, Paths } from 'expo-file-system';

import { type Account, useAccount } from './account';
import type { Photo } from './photos';
import type { Stop } from './stops';
import { createStore, useStore } from './store';

export type Trip = {
  id: string;
  title: string;
  start: string;
  end: string;
  // 위치 없는 사진까지 센 수. 서버에서 가져온 여행은 모른다
  total?: number;
  limited: boolean;
  photos: Photo[];
  // 여기부터는 서버에 저장한 여행에만 있다
  account?: number;
  serverId?: number;
  saved?: boolean;
  shareCode?: string;
  visibility?: 'link' | 'private';
  // 가는 순서대로. 서버가 사진을 묶어 준다
  stops?: Stop[];
};

// 사진은 옮기지 않고 사진첩에 있는 위치만 적어 둔다
const folder = new Directory(Paths.document, 'trips');
const fileOf = (id: string) => new File(folder, `${id}.json`);

function parse(file: File): Trip | null {
  try {
    return JSON.parse(file.textSync());
  } catch {
    return null;
  }
}

const load = () =>
  folder.exists ? folder.list().flatMap((item) => (item instanceof File ? (parse(item) ?? []) : [])) : [];

const newestFirst = (a: Trip, b: Trip) => b.start.localeCompare(a.start) || b.id.localeCompare(a.id);

const store = createStore(load().sort(newestFirst));

export const allTrips = store.get;
export const findTrip = (id: string) => store.get().find((trip) => trip.id === id);

// 다른 계정으로 저장한 여행은 그 계정으로 로그인해야 보인다
export const isMine = (trip: Trip, account: Account | null) =>
  trip.account === undefined || trip.account === account?.id;

export function useTrips() {
  const account = useAccount();
  return useStore(store).filter((trip) => isMine(trip, account));
}

export function saveTrip(trip: Trip) {
  folder.create({ intermediates: true, idempotent: true });
  fileOf(trip.id).writeSync(JSON.stringify(trip));
  store.set([...store.get().filter(({ id }) => id !== trip.id), trip].sort(newestFirst));
}

// 올리는 동안 이름을 바꾸는 것처럼 두 곳에서 같이 고쳐도, 늘 마지막 상태에 덧붙인다
export function changeTrip(id: string, changes: Partial<Trip>) {
  const trip = findTrip(id);
  if (trip) saveTrip({ ...trip, ...changes });
}

export function deleteTrip(id: string) {
  const file = fileOf(id);
  if (file.exists) file.delete();
  store.set(store.get().filter((trip) => trip.id !== id));
}
