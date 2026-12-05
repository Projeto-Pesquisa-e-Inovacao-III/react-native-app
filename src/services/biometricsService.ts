import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { devError, devWarn } from '../utils/logger';

export type BiometricType = 'facial' | 'fingerprint' | 'biometrics' | null;

export interface BiometricCredentials {
  email: string;
  password: string;
  name?: string;
}

export interface BiometricsStatusSnapshot {
  isSupported: boolean;
  isEnrolled: boolean;
  biometricType: BiometricType;
  isEnabled: boolean;
  savedEmail: string | null;
  savedName: string | null;
}

const BIOMETRIC_ENABLED_KEY = 'csf_biometric_enabled';
const BIOMETRIC_EMAIL_KEY = 'csf_biometric_email';
const BIOMETRIC_PASSWORD_KEY = 'csf_biometric_password';
const BIOMETRIC_NAME_KEY = 'csf_biometric_name';

function resolveBiometricType(types: LocalAuthentication.AuthenticationType[]): BiometricType {
  if (Platform.OS === 'android') {
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
      return 'fingerprint';
    }
    return types.length > 0 ? 'biometrics' : null;
  }

  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return 'facial';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return 'fingerprint';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
    return 'facial';
  }
  if (types.length > 0) {
    return 'biometrics';
  }
  return null;
}

/**
 * Fetches the full biometrics status in 2 parallel native IPC batches instead
 * of 15 sequential calls on app startup.
 */
export async function getBiometricsStatusSnapshot(): Promise<BiometricsStatusSnapshot> {
  const empty: BiometricsStatusSnapshot = {
    isSupported: false,
    isEnrolled: false,
    biometricType: null,
    isEnabled: false,
    savedEmail: null,
    savedName: null,
  };

  if (Platform.OS === 'web') return empty;

  try {
    const [isSecureStoreAvailable, hasHardware] = await Promise.all([
      SecureStore.isAvailableAsync(),
      LocalAuthentication.hasHardwareAsync(),
    ]);

    if (!isSecureStoreAvailable || !hasHardware) {
      return empty;
    }

    const [isEnrolled, authTypes, isEnabledRaw, email, password, name] = await Promise.all([
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
      SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY),
      SecureStore.getItemAsync(BIOMETRIC_EMAIL_KEY),
      SecureStore.getItemAsync(BIOMETRIC_PASSWORD_KEY),
      SecureStore.getItemAsync(BIOMETRIC_NAME_KEY),
    ]);

    const biometricType = isEnrolled ? resolveBiometricType(authTypes) : null;
    const hasSaved = isEnrolled && isEnabledRaw === 'true' && Boolean(email && password);

    return {
      isSupported: true,
      isEnrolled,
      biometricType,
      isEnabled: hasSaved,
      savedEmail: hasSaved ? email : null,
      savedName: hasSaved ? name : null,
    };
  } catch (error) {
    devWarn('[BiometricsService] Erro ao obter status biométrico:', error);
    return empty;
  }
}

/**
 * Verifica se o dispositivo possui hardware biométrico e suporte ao SecureStore.
 */
export async function isBiometricsSupported(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const [isSecureStoreAvailable, hasHardware] = await Promise.all([
      SecureStore.isAvailableAsync(),
      LocalAuthentication.hasHardwareAsync(),
    ]);
    return isSecureStoreAvailable && hasHardware;
  } catch (error) {
    devWarn('[BiometricsService] Erro ao verificar suporte de hardware:', error);
    return false;
  }
}

/**
 * Verifica se o usuário tem biometria registrada/cadastrada no aparelho.
 */
export async function isBiometricsEnrolled(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const supported = await isBiometricsSupported();
    if (!supported) return false;

    return await LocalAuthentication.isEnrolledAsync();
  } catch (error) {
    devWarn('[BiometricsService] Erro ao verificar cadastro biométrico:', error);
    return false;
  }
}

/**
 * Identifica o tipo de biometria predominante no dispositivo (Face ID, Digital ou Genérico).
 */
export async function getBiometricType(): Promise<BiometricType> {
  if (Platform.OS === 'web') return null;
  try {
    const supported = await isBiometricsSupported();
    if (!supported) return null;

    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    return resolveBiometricType(types);
  } catch (error) {
    devWarn('[BiometricsService] Erro ao identificar tipo biométrico:', error);
    return null;
  }
}

/**
 * Dispara o prompt nativo do sistema para autenticação biométrica.
 */
export async function authenticateWithBiometrics(promptMessage?: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const isEnrolled = await isBiometricsEnrolled();
    if (!isEnrolled) return false;

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: promptMessage || 'Autentique-se para acessar o CSF',
      cancelLabel: 'Cancelar',
      fallbackLabel: 'Usar Senha',
      disableDeviceFallback: false,
    });

    return result.success;
  } catch (error) {
    devWarn('[BiometricsService] Falha na autenticação biométrica:', error);
    return false;
  }
}

/**
 * Salva as credenciais do usuário com segurança no SecureStore e ativa a biometria.
 */
export async function saveBiometricCredentials(credentials: BiometricCredentials): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Promise.all([
      SecureStore.setItemAsync(BIOMETRIC_ENABLED_KEY, 'true'),
      SecureStore.setItemAsync(BIOMETRIC_EMAIL_KEY, credentials.email.trim()),
      SecureStore.setItemAsync(BIOMETRIC_PASSWORD_KEY, credentials.password),
      credentials.name
        ? SecureStore.setItemAsync(BIOMETRIC_NAME_KEY, credentials.name.trim())
        : SecureStore.deleteItemAsync(BIOMETRIC_NAME_KEY).catch(() => {}),
    ]);
  } catch (error) {
    devError('[BiometricsService] Erro ao salvar credenciais biométricas:', error);
    throw error;
  }
}

/**
 * Recupera as credenciais biométricas armazenadas.
 */
export async function getBiometricCredentials(): Promise<BiometricCredentials | null> {
  if (Platform.OS === 'web') return null;
  try {
    const [isEnabled, email, password, name] = await Promise.all([
      SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY),
      SecureStore.getItemAsync(BIOMETRIC_EMAIL_KEY),
      SecureStore.getItemAsync(BIOMETRIC_PASSWORD_KEY),
      SecureStore.getItemAsync(BIOMETRIC_NAME_KEY),
    ]);

    if (isEnabled !== 'true' || !email || !password) return null;

    return {
      email,
      password,
      name: name || undefined,
    };
  } catch (error) {
    devWarn('[BiometricsService] Erro ao ler credenciais biométricas:', error);
    return null;
  }
}

/**
 * Checa se o usuário tem biometria ativa e credenciais salvas no aparelho.
 */
export async function hasSavedBiometrics(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const [isEnabled, email, password] = await Promise.all([
      SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY),
      SecureStore.getItemAsync(BIOMETRIC_EMAIL_KEY),
      SecureStore.getItemAsync(BIOMETRIC_PASSWORD_KEY),
    ]);

    return isEnabled === 'true' && Boolean(email && password);
  } catch (error) {
    devWarn('[BiometricsService] Erro ao checar credenciais salvas:', error);
    return false;
  }
}

/**
 * Retorna o email da conta vinculada à biometria para exibição na UI.
 */
export async function getSavedBiometricEmail(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const [isEnabled, email] = await Promise.all([
      SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY),
      SecureStore.getItemAsync(BIOMETRIC_EMAIL_KEY),
    ]);
    if (isEnabled !== 'true') return null;
    return email;
  } catch {
    return null;
  }
}

/**
 * Retorna o nome da conta vinculada à biometria para exibição na UI.
 */
export async function getSavedBiometricName(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const [isEnabled, name] = await Promise.all([
      SecureStore.getItemAsync(BIOMETRIC_ENABLED_KEY),
      SecureStore.getItemAsync(BIOMETRIC_NAME_KEY),
    ]);
    if (isEnabled !== 'true') return null;
    return name;
  } catch {
    return null;
  }
}

/**
 * Atualiza a senha salva caso o usuário troque de senha nas configurações.
 */
export async function updateSavedBiometricPassword(newPassword: string): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    const hasBiometrics = await hasSavedBiometrics();
    if (!hasBiometrics) return false;

    await SecureStore.setItemAsync(BIOMETRIC_PASSWORD_KEY, newPassword);
    return true;
  } catch (error) {
    devWarn('[BiometricsService] Erro ao atualizar senha biométrica:', error);
    return false;
  }
}

/**
 * Keeps biometric credentials tied to the account that just logged in.
 * Returns true when credentials for a different account were removed.
 */
export async function syncBiometricCredentialsAfterPasswordLogin(
  email: string,
  password: string
): Promise<boolean> {
  const savedEmail = await getSavedBiometricEmail();
  if (!savedEmail) return false;

  if (savedEmail.trim().toLowerCase() !== email.trim().toLowerCase()) {
    await clearBiometricCredentials();
    return true;
  }

  await updateSavedBiometricPassword(password);
  return false;
}

/**
 * Remove credenciais salvas e desativa o login por biometria.
 */
export async function clearBiometricCredentials(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Promise.all([
      SecureStore.deleteItemAsync(BIOMETRIC_ENABLED_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(BIOMETRIC_EMAIL_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(BIOMETRIC_PASSWORD_KEY).catch(() => {}),
      SecureStore.deleteItemAsync(BIOMETRIC_NAME_KEY).catch(() => {}),
    ]);
  } catch (error) {
    devWarn('[BiometricsService] Erro ao limpar credenciais biométricas:', error);
  }
}
