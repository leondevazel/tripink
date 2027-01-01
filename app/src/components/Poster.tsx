import { forwardRef, useMemo } from 'react';
import Svg, { Circle, G, Path, Rect, Text } from 'react-native-svg';

import { formatSpan, fromKey } from '@/lib/days';
import { cut, drawPoster, HEIGHT, placesOf, WIDTH, widthOf } from '@/lib/poster';
import { countStops, openTrip } from '@/lib/stops';
import { BRAND, FONT, LIGHT } from '@/lib/theme';
import type { Trip } from '@/lib/trips';

// 포스터는 어두운 테마에서도 흰 종이로 그린다
const { INK, SUB, dayColor, dayText } = LIGHT;
const MARGIN = 26;

// 지도 배경 없이 노선과 역 이름만 남긴 세로 그림
export const Poster = forwardRef<Svg, { trip: Trip; width: number }>(function Poster({ trip: whole, width }, ref) {
  const trip = useMemo(() => openTrip(whole), [whole]);
  const { scale, nameSize, rowGap, lines, stations, labels, badges } = useMemo(() => drawPoster(placesOf(trip)), [trip]);
  const titleSize = Math.max(20, Math.min(38, (WIDTH - MARGIN * 2) / widthOf(trip.title, 1)));
  const text = { fontFamily: FONT };

  return (
    <Svg ref={ref} width={width} height={(width * HEIGHT) / WIDTH} viewBox={`0 0 ${WIDTH} ${HEIGHT}`}>
      <Rect width={WIDTH} height={HEIGHT} fill="#fff" />
      <Text {...text} x={MARGIN} y={64} fill={INK} fontSize={titleSize} fontWeight="700" letterSpacing={-0.8}>
        {cut(trip.title, titleSize, WIDTH - MARGIN * 2)}
      </Text>
      <Text {...text} x={MARGIN} y={88} fill={SUB} fontSize={14}>
        {formatSpan(fromKey(trip.start), fromKey(trip.end))}
      </Text>

      {[...lines].reverse().map(({ day, planned, points }, i) => {
        const d = points.map(({ x, y }, n) => `${n ? 'L' : 'M'}${x} ${y}`).join('');
        return (
          <G key={i} fill="none" strokeLinecap="round" strokeLinejoin="round">
            <Path d={d} stroke="#fff" strokeWidth={15} />
            <Path d={d} stroke={dayColor(day)} strokeWidth={10.5} strokeDasharray={planned ? '0.1 16' : undefined} />
          </G>
        );
      })}
      {stations.map(({ x, y, day }, i) => (
        <Circle key={i} cx={x} cy={y} r={8.5} fill="#fff" stroke={day ? dayColor(day) : INK} strokeWidth={5} />
      ))}
      {badges.map(({ x, y, day }) => (
        <G key={day}>
          <Circle cx={x} cy={y} r={11.5} fill={dayColor(day)} stroke="#fff" strokeWidth={2} />
          <Text {...text} x={x} y={y + 5} textAnchor="middle" fill={dayText(day)} fontSize={14} fontWeight="700">
            {day}
          </Text>
        </G>
      ))}
      {labels.map(({ left, right, top, anchor, rows, detail }, i) => {
        const x = anchor === 'start' ? left : anchor === 'end' ? right : (left + right) / 2;
        const place = { ...text, x, textAnchor: anchor };
        const name = rows.map((row, n) => ({ row, ...place, y: top + 13 * scale + n * rowGap, fontSize: nameSize, fontWeight: '700' }));
        const below = { ...place, y: top + 25.5 * scale + (rows.length - 1) * rowGap, fontSize: 10 * scale };
        // 선 위에 놓여도 읽히게 흰 테두리를 먼저 깐다
        const edge = { stroke: '#fff', strokeWidth: 4, strokeLinejoin: 'round' as const, fill: '#fff' };
        return (
          <G key={i}>
            {name.map(({ row, ...at }, n) => <Text key={n} {...at} {...edge}>{row}</Text>)}
            <Text {...below} {...edge}>{detail}</Text>
            {name.map(({ row, ...at }, n) => <Text key={n} {...at} fill={INK}>{row}</Text>)}
            <Text {...below} fill={SUB}>{detail}</Text>
          </G>
        );
      })}

      <Text {...text} x={MARGIN} y={HEIGHT - 28} fill={INK} fontSize={14} fontWeight="700">
        {countStops(trip)}
      </Text>
      <Text {...text} x={WIDTH - MARGIN} y={HEIGHT - 27} textAnchor="end" fill={BRAND} fontSize={19} fontWeight="700" letterSpacing={-0.6}>
        tripink
      </Text>
    </Svg>
  );
});
