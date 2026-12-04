import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AUTH_TOKEN_KEY,
  clearAuthToken,
  getAuthToken,
  getCachedAuthToken,
  resetAuthTokenCache,
  setAuthToken,
} from '../api';

describe('api auth token in-memory cache', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    resetAuthTokenCache();
    await AsyncStorage.clear();
  });

  it('hydrates from AsyncStorage once and serves subsequent reads from memory', async () => {
    await AsyncStorage.setItem(AUTH_TOKEN_KEY, 'jwt-abc');
    const getItemSpy = jest.spyOn(AsyncStorage, 'getItem');
    getItemSpy.mockClear();

    const first = await getAuthToken();
    const second = await getAuthToken();
    const third = await getAuthToken();

    expect(first).toBe('jwt-abc');
    expect(second).toBe('jwt-abc');
    expect(third).toBe('jwt-abc');
    expect(getCachedAuthToken()).toBe('jwt-abc');
    expect(getItemSpy).toHaveBeenCalledTimes(1);
  });

  it('keeps memory cache synchronized on setAuthToken and clearAuthToken', async () => {
    const getItemSpy = jest.spyOn(AsyncStorage, 'getItem');
    getItemSpy.mockClear();

    await setAuthToken('jwt-new');
    expect(getCachedAuthToken()).toBe('jwt-new');
    expect(await getAuthToken()).toBe('jwt-new');
    expect(getItemSpy).not.toHaveBeenCalled();

    await clearAuthToken();
    expect(getCachedAuthToken()).toBeNull();
    expect(await getAuthToken()).toBeNull();
    expect(getItemSpy).not.toHaveBeenCalled();
  });
});
