import * as MediaLibrary from 'expo-media-library/legacy';
import { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Linking } from 'react-native';

import { loadPhotos, type Photo, type Progress } from '@/lib/photos';
import { t } from '@/lib/words';

export type Found = { total: number; photos: Photo[]; limited: boolean };

export const usePhotoSearch = (start: Date, end: Date, onFound: (found: Found) => void) =>
  usePhotoAccess<Progress, Omit<Found, 'limited'>>(
    (report, signal) => loadPhotos(start, end, report, signal),
    (found, limited) => onFound({ ...found, limited })
  );

// 권한 확인, 이유 설명, 사진 읽기까지의 순서. 읽다가 그만두면 read가 null을 돌려준다
export function usePhotoAccess<P, T>(
  read: (report: (progress: P) => void, signal: AbortSignal) => Promise<T | null>,
  onDone: (result: T, limited: boolean) => void,
  onStop?: () => void
) {
  const [step, setStep] = useState<'idle' | 'access' | 'search'>('idle');
  const [progress, setProgress] = useState<P | null>(null);
  const running = useRef<AbortController | null>(null);

  function stop() {
    running.current?.abort();
    setStep('idle');
    onStop?.();
  }

  useEffect(() => () => running.current?.abort(), []);

  useEffect(() => {
    if (step === 'idle') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      stop();
      return true;
    });
    return () => back.remove();
  });

  async function open() {
    const permission = await MediaLibrary.getPermissionsAsync(false, ['photo']);
    if (permission.granted) await search(permission);
    else setStep('access');
  }

  // 일부만 허용한 상태에서 다시 물으면 안드로이드가 사진 고르는 창을 띄운다
  async function ask() {
    const permission = await MediaLibrary.requestPermissionsAsync(false, ['photo']);
    if (permission.granted) return search(permission);
    if (permission.canAskAgain) return;
    Alert.alert(t.access.off, t.access.turnOn, [
      { text: t.close },
      { text: t.home.settings, onPress: () => Linking.openSettings() },
    ]);
  }

  async function search(permission: MediaLibrary.PermissionResponse) {
    const controller = new AbortController();
    running.current = controller;
    setProgress(null);
    setStep('search');
    try {
      const result = await read((value) => setProgress(() => value), controller.signal);
      if (!result) return;
      setStep('idle');
      onDone(result, permission.accessPrivileges === 'limited');
    } catch {
      if (controller.signal.aborted) return;
      setStep('idle');
      Alert.alert(t.access.failed, t.tryLater);
    }
  }

  return { step, progress, open, ask, stop };
}
