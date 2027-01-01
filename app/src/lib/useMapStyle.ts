import { useEffect, useState } from 'react';

import { type LoadedMap, loadMapStyle } from './mapStyle';
import { useColors } from './useTheme';
import { lang } from './words';

// 화면 테마가 바뀌면 지도를 비웠다가 새 색으로 다시 연다
export function useMapStyle() {
  const colors = useColors();
  const [map, setMap] = useState<LoadedMap | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let here = true;
    loadMapStyle(colors, lang).then((next) => here && setMap(next));
    return () => {
      here = false;
      setMap(null);
    };
  }, [colors, tries]);

  return { map, retry: () => setTries(tries + 1) };
}
