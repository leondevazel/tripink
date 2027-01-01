import { Image, type ImageProps } from 'expo-image';
import { useEffect, useState } from 'react';

import type { Photo } from '@/lib/photos';
import { photoLink } from '@/lib/sync';

type Props = Omit<ImageProps, 'source' | 'onError'> & {
  photo: Photo;
  // 화면 가득 볼 때만. 작은 자리에는 작은 사진을 받아 온다
  large?: boolean;
  onGone?: () => void;
};

// 폰에 있는 사진을 먼저 보여주고, 지웠거나 새 폰이라 없으면 서버에 저장한 사진을 받아온다
export function PhotoImage({ photo: { uri, key }, large, onGone, ...props }: Props) {
  const [missing, setMissing] = useState(!uri);
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    if (!missing || !key) return;
    let here = true;
    photoLink(key, large)
      .then((link) => here && (link ? setUrl(link) : onGone?.()))
      .catch(() => here && onGone?.());
    return () => {
      here = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing, key, large]);

  function fail() {
    if (missing || !key) onGone?.();
    else setMissing(true);
  }

  // 주소는 받을 때마다 달라져서, 이미 받은 사진은 이름으로 찾아 다시 쓴다
  const source = missing ? url && { uri: url, cacheKey: large ? key : `${key} small` } : uri;
  return <Image {...props} source={source} onError={fail} />;
}
