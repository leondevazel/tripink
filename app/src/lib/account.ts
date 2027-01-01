import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';

import { api, API_URL } from './api';
import { createStore, useStore } from './store';

// token이 없으면 로그인이 만료된 상태다. 누구 여행인지는 알아야 해서 id는 남겨 둔다
export type Account = { id: number; nickname: string; token: string | null };

const KEY = 'account';
const WAITING = 'login-waiting';

// 폰의 보안 열쇠가 바뀌면 예전 값을 못 읽는다. 그때는 다시 로그인하면 된다
function load(): Account | null {
  try {
    return JSON.parse(SecureStore.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

const store = createStore(load());

export const currentAccount = store.get;
export const useAccount = () => useStore(store);

function setAccount(account: Account | null) {
  if (account) SecureStore.setItem(KEY, JSON.stringify(account));
  else SecureStore.deleteItemAsync(KEY);
  store.set(account);
}

export const signOut = () => setAccount(null);

export function expireLogin() {
  const account = store.get();
  if (account?.token) setAccount({ ...account, token: null });
}

// 여행을 저장하려다 로그인하러 온 거면 그 여행도 적어 둔다. 취소하고 다시 해도 이어진다
const waiting = (): { verifier?: string; tripId?: string } => JSON.parse(SecureStore.getItem(WAITING) ?? '{}');
export const waitingTrip = () => waiting().tripId;

// 비밀 문자열은 폰에 두고 해시만 보낸다. 다른 앱이 로그인 표를 가로채도 쓸 수 없다
export async function openKakaoLogin(tripId?: string) {
  const verifier = [...Crypto.getRandomBytes(32)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  const challenge = hash.replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  SecureStore.setItem(WAITING, JSON.stringify({ verifier, tripId }));
  // 같은 작업 안에서 열어야 앱으로 돌아올 때 로그인 창이 닫힌다
  await WebBrowser.openBrowserAsync(`${API_URL}/auth/kakao/start?challenge=${challenge}`, { createTask: false });
}

export async function finishLogin(ticket: string): Promise<string | undefined> {
  const { verifier = '', tripId } = waiting();
  const { token, user_id, nickname } = await api<{ token: string; user_id: number; nickname: string }>(
    'POST',
    '/auth/kakao',
    { ticket, verifier }
  );
  SecureStore.deleteItemAsync(WAITING);
  setAccount({ id: user_id, nickname, token });
  return tripId;
}
