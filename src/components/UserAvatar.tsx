import React, { memo, useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Platform } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { api, BASE_URL, getAuthToken, getCachedAuthToken } from '../services/api';
import { devWarn } from '../utils/logger';

interface UserAvatarProps {
  foto?: string;
  userName?: string;
  customImageUrl?: string;
  size?: number;
}

const MAX_AVATAR_CACHE_SIZE = 80;

// Bounded LRU-style memory cache (used for local preview overrides after upload & web blob URLs)
export const avatarCache = new Map<string, string>();
const inFlightWebRequests = new Map<string, Promise<string | null>>();

function getInitials(name: string): string {
  return name ? name.charAt(0).toUpperCase() : '?';
}

export function setCachedAvatar(filename: string, uri: string) {
  if (avatarCache.has(filename)) {
    avatarCache.delete(filename);
  }
  avatarCache.set(filename, uri);
  if (avatarCache.size > MAX_AVATAR_CACHE_SIZE) {
    const oldestKey = avatarCache.keys().next().value;
    if (oldestKey !== undefined) {
      avatarCache.delete(oldestKey);
    }
  }
}

export function clearCachedAvatar(filename?: string) {
  if (filename) {
    avatarCache.delete(filename);
  } else {
    avatarCache.clear();
    void ExpoImage.clearMemoryCache?.();
  }
}

async function fetchWebAvatarBlobUrl(filename: string): Promise<string | null> {
  const cached = avatarCache.get(filename);
  if (cached) return cached;

  const existingPromise = inFlightWebRequests.get(filename);
  if (existingPromise) return existingPromise;

  const promise = api
    .get(`/usuarios/foto/${filename}`, { responseType: 'blob' })
    .then(
      (response) =>
        new Promise<string | null>((resolve) => {
          if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && response.data instanceof Blob) {
            const objectUrl = URL.createObjectURL(response.data);
            setCachedAvatar(filename, objectUrl);
            resolve(objectUrl);
            return;
          }
          const reader = new FileReader();
          reader.onloadend = () => {
            const dataUrl = typeof reader.result === 'string' ? reader.result : null;
            if (dataUrl) setCachedAvatar(filename, dataUrl);
            resolve(dataUrl);
          };
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(response.data);
        })
    )
    .catch((err) => {
      devWarn('[UserAvatar] Erro ao buscar foto via API:', err?.response?.status, err?.message);
      return null;
    })
    .finally(() => {
      inFlightWebRequests.delete(filename);
    });

  inFlightWebRequests.set(filename, promise);
  return promise;
}

const UserAvatar = memo(function UserAvatar({
  foto,
  userName = '',
  customImageUrl,
  size = 50,
}: UserAvatarProps) {
  const [imageError, setImageError] = useState(false);

  const isLocalUri =
    !!customImageUrl &&
    (customImageUrl.startsWith('file://') ||
      customImageUrl.startsWith('content://') ||
      customImageUrl.startsWith('data:') ||
      customImageUrl.startsWith('blob:'));

  const rawFoto = foto || (customImageUrl && !isLocalUri ? customImageUrl : '');
  const cleanFoto = rawFoto.replace(/^"|"$/g, '').split('?')[0];
  const fotoFilename = cleanFoto ? cleanFoto.split('/').pop() ?? null : null;
  const isValidFilename =
    !!fotoFilename &&
    fotoFilename !== 'null' &&
    fotoFilename !== 'undefined' &&
    fotoFilename.length > 3;

  const cachedOverride = isValidFilename ? avatarCache.get(fotoFilename!) ?? null : null;

  const [authToken, setAuthTokenState] = useState<string | null>(() => getCachedAuthToken());
  const [webUri, setWebUri] = useState<string | null>(() =>
    Platform.OS === 'web' && isValidFilename ? cachedOverride : null
  );
  const [loading, setLoading] = useState<boolean>(false);

  // Hydrate auth token once on native if not yet in memory cache
  useEffect(() => {
    if (Platform.OS === 'web' || isLocalUri || !isValidFilename || cachedOverride || authToken) {
      return;
    }
    let mounted = true;
    void getAuthToken().then((token) => {
      if (mounted && token) {
        setAuthTokenState(token);
      }
    });
    return () => {
      mounted = false;
    };
  }, [isLocalUri, isValidFilename, cachedOverride, authToken]);

  // Web fallback: browsers don't send Authorization headers via <img>, so fetch deduplicated blob URL
  useEffect(() => {
    setImageError(false);
    if (Platform.OS !== 'web') return;

    if (isLocalUri || !isValidFilename) {
      setWebUri(null);
      setLoading(false);
      return;
    }

    if (cachedOverride) {
      setWebUri(cachedOverride);
      setLoading(false);
      return;
    }

    let mounted = true;
    setLoading(true);
    void fetchWebAvatarBlobUrl(fotoFilename!).then((uri) => {
      if (!mounted) return;
      if (uri) {
        setWebUri(uri);
      } else {
        setImageError(true);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [isLocalUri, isValidFilename, fotoFilename, cachedOverride]);

  const imageSource = useMemo(() => {
    if (isLocalUri && customImageUrl) {
      return { uri: customImageUrl };
    }
    if (!isValidFilename || !fotoFilename) {
      return null;
    }
    if (cachedOverride) {
      return { uri: cachedOverride };
    }
    if (Platform.OS === 'web') {
      return webUri ? { uri: webUri } : null;
    }
    return {
      uri: `${BASE_URL}/usuarios/foto/${fotoFilename}`,
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
    };
  }, [isLocalUri, customImageUrl, isValidFilename, fotoFilename, cachedOverride, webUri, authToken]);

  const sizeStyle = useMemo(
    () => ({ width: size, height: size, borderRadius: size / 2 }),
    [size]
  );

  const hasValidImage = !!imageSource && !imageError;
  const initialFontSize = size >= 80 ? Math.round(size * 0.38) : 18;
  const recyclingKey = isLocalUri ? customImageUrl : fotoFilename ?? undefined;

  return (
    <View style={[styles.avatarContainer, sizeStyle]}>
      {loading && !hasValidImage && (
        <View style={[styles.userWithoutAvatar, sizeStyle]}>
          <ActivityIndicator size="small" color="#093A5D" />
        </View>
      )}

      {hasValidImage ? (
        <ExpoImage
          source={imageSource}
          recyclingKey={recyclingKey}
          cachePolicy="memory-disk"
          contentFit="cover"
          transition={120}
          style={[styles.image, sizeStyle]}
          onError={(e) => {
            devWarn('[UserAvatar] Erro ao carregar imagem:', e.error);
            setImageError(true);
          }}
        />
      ) : !loading ? (
        <View style={[styles.userWithoutAvatar, sizeStyle]}>
          <Text style={[styles.initialText, { fontSize: initialFontSize }]}>
            {getInitials(userName)}
          </Text>
        </View>
      ) : null}
    </View>
  );
});

export default UserAvatar;

const styles = StyleSheet.create({
  avatarContainer: {
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#E5E7EB',
  },
  image: {
    backgroundColor: '#CCCCCC',
  },
  userWithoutAvatar: {
    backgroundColor: '#B6D0DD', // --color-carol-light
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: {
    fontWeight: 'bold',
    color: '#093A5D', // --color-indigo
    textAlign: 'center',
  },
});
