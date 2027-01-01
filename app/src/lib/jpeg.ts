// 사진 파일 안에 위치가 들어갈 수 있는 칸(EXIF, XMP)이 남았는지 본다.
// 올리기 직전에 확인해서, 위치가 든 파일은 폰 밖으로 나가지 않게 한다
export function mayHoldLocation(bytes: Uint8Array) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return true;
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    if (marker === 0xda) return false;
    const length = bytes[at + 2] * 256 + bytes[at + 3];
    if (marker === 0xe1) {
      const text = String.fromCharCode(...bytes.subarray(at + 4, at + 2 + Math.min(length, 8000)));
      if (length > 8000 || text.startsWith('Exif') || /gps|location/i.test(text)) return true;
    }
    at += 2 + length;
  }
  return true;
}
