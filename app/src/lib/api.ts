import { currentAccount, expireLogin } from './account';
import { lang, t } from './words';

export const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');
// 서버를 인터넷에 올리기 전에는 주소가 없다. 그동안 로그인과 저장은 보이지 않는다
export const hasServer = Boolean(API_URL);
// 약관은 브라우저의 언어가 아니라 앱에서 고른 언어로 연다
export const paper = (name: 'terms' | 'privacy') => `${API_URL}/${name}?lang=${lang}`;

const TIMEOUT = 20000;

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T = void>(method: string, path: string, body?: object): Promise<T> {
  const token = currentAccount()?.token;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Accept-Language': lang,
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
      signal: controller.signal,
    });
    text = await response.text();
  } catch {
    throw new ApiError(0, t.checkInternet);
  } finally {
    clearTimeout(timer);
  }
  if (response.ok) return (text ? JSON.parse(text) : undefined) as T;
  if (response.status === 401 && token) expireLogin();
  throw new ApiError(response.status, messageOf(text));
}

function messageOf(text: string) {
  try {
    const { detail } = JSON.parse(text);
    if (typeof detail === 'string') return detail;
  } catch {}
  return t.serverTrouble;
}
