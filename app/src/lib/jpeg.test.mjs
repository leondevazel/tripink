import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mayHoldLocation } from './jpeg.ts';

const part = (marker, text) => [0xff, marker, (text.length + 2) >> 8, (text.length + 2) & 255, ...new TextEncoder().encode(text)];
const jpeg = (...parts) => new Uint8Array([0xff, 0xd8, ...parts.flat(), 0xff, 0xda, 0, 2, 1, 2, 3]);
const JFIF = part(0xe0, 'JFIF\0');

test('위치가 들어갈 수 있는 칸이 있으면 올리지 않는다', () => {
  assert.equal(mayHoldLocation(jpeg(JFIF, part(0xe1, 'Exif\0\0...'))), true);
  assert.equal(mayHoldLocation(jpeg(JFIF, part(0xe1, '<x:xmpmeta exif:GPSLatitude="34"/>'))), true);
  assert.equal(mayHoldLocation(jpeg(JFIF, part(0xe1, 'x'.repeat(9000)))), true);
});

test('줄여서 다시 저장한 사진은 올린다', () => {
  assert.equal(mayHoldLocation(jpeg(JFIF, part(0xe2, 'ICC_PROFILE'))), false);
  assert.equal(mayHoldLocation(jpeg(JFIF, part(0xe1, '<x:xmpmeta hdrgm:Version="1.0"/>'))), false);
});

test('JPEG가 아니거나 중간에 끊긴 파일은 올리지 않는다', () => {
  assert.equal(mayHoldLocation(new Uint8Array([0x89, 0x50, 0x4e, 0x47])), true);
  assert.equal(mayHoldLocation(new Uint8Array([0xff, 0xd8, ...JFIF])), true);
});
