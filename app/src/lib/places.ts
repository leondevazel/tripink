import { api } from './api';
import { NAMES } from './mapStyle';
import type { Spot } from './route';
import { lang } from './words';

export type Place = { id: number; name: string; kind: string; area: string; lat: number; lng: number };

export function findPlaces(word: string, near?: Spot) {
  const where = near ? `&lat=${near.latitude.toFixed(4)}&lng=${near.longitude.toFixed(4)}` : '';
  return api<Place[]>('GET', `/places?q=${encodeURIComponent(word)}${where}`);
}

// 이름이 같은 가게가 많아서 구글맵은 늘 좌표로 연다. 키도 돈도 필요 없는 링크다
const MAPS = 'https://www.google.com/maps';
const at = ({ latitude, longitude }: Spot) => `${latitude},${longitude}`;

export const mapLink = (spot: Spot) => `${MAPS}/search/?api=1&query=${at(spot)}`;
export const streetLink = (spot: Spot) => `${MAPS}/@?api=1&map_action=pano&viewpoint=${at(spot)}`;

// 지도에 그려진 가게와 역. 누르면 이름을 바로 쓸 수 있다
export const SHOP_LAYERS = ['poi_r1', 'poi_r7', 'poi_r20', 'poi_transit'];

export function shopOf(features: GeoJSON.Feature[]) {
  for (const { properties, geometry } of features) {
    const name = NAMES[lang].map((key) => properties?.[key]).find(Boolean);
    if (!name || geometry.type !== 'Point') continue;
    const [longitude, latitude] = geometry.coordinates;
    return { name: String(name).slice(0, 60), latitude, longitude };
  }
  return null;
}
