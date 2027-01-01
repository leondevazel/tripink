import Svg, { Circle, Path } from 'react-native-svg';

import { type Point, sketchRoute } from '@/lib/route';
import { useColors } from '@/lib/useTheme';

const GAP = 12;

type Props = { stations: Point[]; width: number; height: number; large?: boolean };

// 여행마다 다르게 생긴 노선을 그림처럼 보여준다
export function RouteSketch({ stations, width, height, large }: Props) {
  const { PAPER, dayColor } = useColors();
  const [line, ring, inset] = large ? [9, 7.5, 18] : [5.5, 4.5, 16];
  const sketch = sketchRoute(stations, width - inset * 2, height - inset * 2, GAP);
  const lines = sketch.map(({ day, planned, points }) => ({
    day,
    planned,
    d: points.map(({ x, y }, i) => `${i ? 'L' : 'M'}${x + inset} ${y + inset}`).join(''),
  }));
  const ends = sketch.map(({ day, points }) => ({ day, ...points[points.length - 1] }));
  const first = sketch[0] && { day: sketch[0].day, ...sketch[0].points[0] };

  return (
    <Svg width={width} height={height}>
      {lines.map(({ d }, i) => (
        <Path key={i} d={d} fill="none" stroke={PAPER} strokeWidth={line + 4} strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {[...lines].reverse().map(({ day, planned, d }, i) => (
        <Path
          key={i}
          strokeDasharray={planned ? `0.1 ${line * 1.7}` : undefined}
          d={d}
          fill="none"
          stroke={dayColor(day)}
          strokeWidth={line}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {[...ends].reverse().map(({ day, x, y }, i) => (
        <Circle key={i} cx={x + inset} cy={y + inset} r={ring} fill={PAPER} stroke={dayColor(day)} strokeWidth={ring * 0.65} />
      ))}
      {first && (
        <Circle
          cx={first.x + inset}
          cy={first.y + inset}
          r={ring}
          fill={PAPER}
          stroke={dayColor(first.day)}
          strokeWidth={ring * 0.65}
        />
      )}
    </Svg>
  );
}
