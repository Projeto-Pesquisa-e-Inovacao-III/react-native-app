import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { devLog } from '../utils/logger';

function resolveBackendHost() {
  const envHost = typeof process !== 'undefined' ? process.env.EXPO_PUBLIC_API_HOST : undefined;
  if (envHost && envHost.trim()) {
    const host = envHost.trim();
    devLog('[API] Using backend host from EXPO_PUBLIC_API_HOST:', host);
    return host;
  }

  if (Platform.OS === 'android') {
    devLog('[API] EXPO_PUBLIC_API_HOST not set on Android; using emulator fallback 10.0.2.2');
    return '10.0.2.2';
  }

  devLog('[API] Falling back to localhost backend host');
  return 'localhost';
}

export const BACKEND_HOST = resolveBackendHost();
export const BASE_URL = `http://${BACKEND_HOST}:8080/api`;
export const AUTH_TOKEN_KEY = 'auth_token';

devLog('[API] Platform:', Platform.OS);
devLog('[API] BACKEND_HOST:', BACKEND_HOST);
devLog('[API] BASE_URL:', BASE_URL);

const exceptions = ['/login', '/register', '/forgot-password', '/logout'];

// In-memory auth token cache to avoid hitting AsyncStorage on every HTTP request.
// undefined = not yet hydrated from AsyncStorage; null = hydrated and absent.
let cachedAuthToken: string | null | undefined = undefined;
let tokenHydrationPromise: Promise<string | null> | null = null;

export async function setAuthToken(token: string | null) {
  tokenHydrationPromise = null;
  if (!token) {
    cachedAuthToken = null;
    await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
    return;
  }

  cachedAuthToken = token;
  await AsyncStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function getCachedAuthToken(): string | null {
  return cachedAuthToken ?? null;
}

export async function getAuthToken(): Promise<string | null> {
  if (cachedAuthToken !== undefined) {
    return cachedAuthToken;
  }

  if (!tokenHydrationPromise) {
    tokenHydrationPromise = AsyncStorage.getItem(AUTH_TOKEN_KEY)
      .then((value) => {
        cachedAuthToken = value;
        return value;
      })
      .finally(() => {
        tokenHydrationPromise = null;
      });
  }

  return tokenHydrationPromise;
}

export async function clearAuthToken() {
  tokenHydrationPromise = null;
  cachedAuthToken = null;
  await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
}

export function resetAuthTokenCache() {
  tokenHydrationPromise = null;
  cachedAuthToken = undefined;
}

export const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
  timeout: 8000,
});

api.interceptors.request.use(async (config) => {
  const token = await getAuthToken();

  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

type UnauthorizedHandler = () => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setOnUnauthorized(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler;
}

export function triggerUnauthorized() {
  unauthorizedHandler?.();
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response &&
      (error.response.status === 401 || error.response.status === 403)
    ) {
      const url: string = error.response.config?.url ?? '';
      const isException = exceptions.some((path) => url.includes(path));

      if (!isException) {
        triggerUnauthorized();
      }
    }

    return Promise.reject(error);
  },
);