export type Zoom = { scale: number; x: number; y: number };
type Size = { width: number; height: number };

const MOST = 4;

// 'worklet' 함수는 아래에 있는 함수를 부를 수 없어서 먼저 적는다
export function keepInside({ scale, x, y }: Zoom, { width, height }: Size): Zoom {
  'worklet';
  const [right, bottom] = [(width * (scale - 1)) / 2, (height * (scale - 1)) / 2];
  return { scale, x: Math.max(-right, Math.min(x, right)), y: Math.max(-bottom, Math.min(y, bottom)) };
}

// 손가락이 있는 자리(x, y)는 그대로 두고 by배로 키운다. 사진이 화면 밖으로 달아나지 않게 막는다
export function zoomAt(now: Zoom, by: number, at: { x: number; y: number }, { width, height }: Size): Zoom {
  'worklet';
  const scale = Math.max(1, Math.min(now.scale * by, MOST));
  const [dx, dy] = [at.x - width / 2, at.y - height / 2];
  const ratio = scale / now.scale;
  return keepInside({ scale, x: dx - (dx - now.x) * ratio, y: dy - (dy - now.y) * ratio }, { width, height });
}
