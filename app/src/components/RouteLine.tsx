import { GeoJSONSource, Layer } from '@maplibre/maplibre-react-native';
import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { FIRST_LABEL } from '@/lib/mapStyle';
import { drawnPart, type LngLat, middleOf } from '@/lib/route';
import { useColors } from '@/lib/useTheme';

const DAY_TIME = 900;
const MAX_TIME = 2700;

export type Line = { day: number; planned: boolean; points: LngLat[] };

type Props = {
  lines: Line[];
  ready: boolean;
  still?: boolean;
  // 색을 구별하기 어려운 사람도 알아보게 노선 가운데에 몇 일차인지 적는다
  numbers?: boolean;
  onReachDay?: (day: number) => void;
};

// 지도가 준비되면 첫째 날부터 노선을 한 번 그려 나간다. 그 뒤에 장소를 고치면 바로 바뀐다
export function RouteLine({ lines, ready, still: noMotion, numbers, onReachDay }: Props) {
  const { PAPER, dayColor, dayText } = useColors();
  const still = useReducedMotion() || noMotion;
  const [share, setShare] = useState(0);
  const finished = useRef(false);
  const count = lines.length;
  const drawn = share * count;
  const lastDay = lines.at(-1)?.day ?? 0;

  useEffect(() => {
    if (!ready || count === 0 || finished.current) return;
    const time = Math.min(count * DAY_TIME, MAX_TIME);
    const from = Date.now();
    const timer = setInterval(() => {
      const next = still ? 1 : Math.min((Date.now() - from) / time, 1);
      setShare(next);
      finished.current = next === 1;
      if (finished.current) clearInterval(timer);
    }, 33);
    return () => clearInterval(timer);
  }, [ready, still, count]);

  const reached = drawn >= count ? lastDay : (lines[Math.floor(drawn) - 1]?.day ?? 0);
  useEffect(() => onReachDay?.(reached), [reached, onReachDay]);

  const features = lines
    .map(({ points, ...line }, i) => ({ ...line, points: drawnPart(points, drawn - i) }))
    .filter(({ points }) => points.length > 1)
    // 첫째 날 선이 맨 위에 오게 뒤에서부터 그린다
    .reverse()
    .map(({ day, planned, points }) => ({
      type: 'Feature' as const,
      properties: { color: dayColor(day), planned },
      geometry: { type: 'LineString' as const, coordinates: points },
    }));

  const marks = lines
    .filter(({ day }, i) => numbers && i < drawn && day <= reached && lines.findIndex((line) => line.day === day) === i)
    .map(({ day, points }) => ({
      type: 'Feature' as const,
      properties: { day: String(day), color: dayColor(day), text: dayText(day) },
      geometry: { type: 'Point' as const, coordinates: middleOf(points) },
    }));

  return (
    <>
      <GeoJSONSource id="route" data={{ type: 'FeatureCollection', features }}>
        <Layer
          id="route-edge"
          type="line"
          beforeId={FIRST_LABEL}
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{ 'line-color': PAPER, 'line-width': 12 }}
        />
        <Layer
          id="route-line"
          type="line"
          beforeId={FIRST_LABEL}
          filter={['!', ['get', 'planned']]}
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{ 'line-color': ['get', 'color'], 'line-width': 7.5 }}
        />
        <Layer
          id="route-plan"
          type="line"
          beforeId={FIRST_LABEL}
          filter={['get', 'planned']}
          layout={{ 'line-cap': 'round', 'line-join': 'round' }}
          paint={{ 'line-color': ['get', 'color'], 'line-width': 7, 'line-dasharray': [0.01, 1.7] }}
        />
      </GeoJSONSource>
      <GeoJSONSource id="day-marks" data={{ type: 'FeatureCollection', features: marks }}>
        <Layer
          id="day-dots"
          type="circle"
          paint={{ 'circle-color': ['get', 'color'], 'circle-radius': 10, 'circle-stroke-color': PAPER, 'circle-stroke-width': 2 }}
        />
        {numbers && (
          <Layer
            id="day-numbers"
            type="symbol"
            layout={{
              'text-field': ['get', 'day'],
              'text-font': ['Noto Sans Bold'],
              'text-size': 13,
              'text-allow-overlap': true,
              'text-ignore-placement': true,
            }}
            paint={{ 'text-color': ['get', 'text'] }}
          />
        )}
      </GeoJSONSource>
    </>
  );
}
