import type { MapProps } from '@maplibre/maplibre-react-native';

import type { Bounds } from './route.ts';
import type { Colors } from './theme.ts';
import type { Lang } from './words.ts';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const TIMEOUT = 8000;

// 노선이 지명을 가리지 않게 지도 글자 바로 아래에 그린다
export const FIRST_LABEL = 'water_name_point_label';

// 아직 아무 곳도 없는 여행은 한국과 일본이 다 보이게 연다
export const FIRST_VIEW: Bounds = [126, 31, 142, 43];

// 지도 자료에서 이름을 찾는 순서. 보는 언어로 적힌 이름이 없으면 현지어로 적는다
export const NAMES: Record<Lang, string[]> = {
  ko: ['name:ko', 'name'],
  en: ['name:en', 'name:latin', 'name'],
};

// 노선 색이 묻히지 않게 지도에서 덜 중요한 것들은 지운다
const HIDDEN = /natural_earth|shield|one_way|building-3d|boundary_3|wetland|pattern|waterway_line_label/;

// 인터넷이 안 될 때 노선만이라도 보여주는 빈 지도
const plain = (land: string): MapProps['mapStyle'] => ({
  version: 8,
  sources: {},
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': land } },
    { id: FIRST_LABEL, type: 'background', paint: { 'background-opacity': 0 } },
  ],
});

function fillColor(id: string, { LAND, MAP }: Colors) {
  if (id.startsWith('water')) return MAP.WATER;
  if (/park|wood|grass|pitch|cemetery/.test(id)) return MAP.PARK;
  return id === 'building' ? MAP.BUILDING : LAND;
}

function lineColor(id: string, { MAP }: Colors) {
  if (id.startsWith('waterway')) return MAP.WATER;
  if (id.startsWith('park')) return MAP.PARK;
  if (id.includes('rail')) return MAP.RAIL;
  if (id.startsWith('boundary')) return MAP.RAIL;
  return id.includes('casing') ? MAP.ROAD_EDGE : MAP.ROAD;
}

function restyle(style: any, colors: Colors, lang: Lang) {
  style.layers = style.layers.filter((layer: any) => !HIDDEN.test(layer.id));
  for (const layer of style.layers) {
    const { id, type, paint = {}, layout } = layer;
    if (type === 'background') layer.paint = { 'background-color': colors.LAND };
    if (type === 'fill') layer.paint = { 'fill-color': fillColor(id, colors) };
    if (type === 'line') layer.paint = { ...paint, 'line-color': lineColor(id, colors) };
    // 현지어로 적힌 길 이름은 골목까지 확대했을 때만 보여준다
    if (id.startsWith('highway-name')) layer.minzoom = 16;
    if (type === 'symbol') {
      layer.paint = { ...paint, 'text-color': colors.MAP.TEXT, 'text-halo-color': colors.PAPER };
      // 기본 스타일은 영어와 현지어를 같이 보여줘서, 보는 언어 하나만 나오게 바꾼다
      if (JSON.stringify(layout?.['text-field'] ?? '').includes('name')) {
        layer.layout = { ...layout, 'text-field': ['coalesce', ...NAMES[lang].map((name) => ['get', name])] };
      }
    }
  }
  return style;
}

export type LoadedMap = { style: MapProps['mapStyle']; offline: boolean };

export async function loadMapStyle(colors: Colors, lang: Lang): Promise<LoadedMap> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const response = await fetch(STYLE_URL, { signal: controller.signal });
    return { style: restyle(await response.json(), colors, lang), offline: false };
  } catch {
    return { style: plain(colors.LAND), offline: true };
  } finally {
    clearTimeout(timer);
  }
}
