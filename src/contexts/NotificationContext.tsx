import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { QueryClientContext } from '@tanstack/react-query';
import {
  registerNotificationHandler,
  registerForPushNotificationsAsync,
  subscribeToNotifications,
  subscribeToNotificationResponses,
  getLastNotificationResponseAsync,
  getPresentedNotificationsAsync,
  mapExpoNotificationToAppItem,
  deduplicateNotifications,
  storePushToken,
  getStoredPushToken,
  getSavedNotifications,
  saveNotificationLocally,
  saveNotificationsLocally,
  markNotificationAsReadLocally,
  markAllNotificationsAsReadLocally,
  clearSavedNotificationsLocally,
  migrateGuestNotifications,
  isBackendNumericId,
  normalizeNotificationType,
  mapBackendToAppNotificationItem,
  formatNotificationTimestamp,
  notifyAppointmentScheduled,
  notifyAppointmentApproved,
  notifyAppointmentCancelled,
  notifyAppointmentRescheduled,
  type AppNotificationItem,
  type NotificationRecipient,
  type BackendNotificacaoDTO,
} from '../services/notificationService';
import { api, BASE_URL } from '../services/api';
import { useWebSocket } from '../services/webSocketService';
import { useAuth } from './AuthContext';
import { savePushToken } from '../constants/user';
import { queryKeys } from '../constants/queryKeys';
import { devWarn } from '../utils/logger';

export type NotifParams = {
  studentName?: string;
  personalName?: string;
  classType?: string;
  date?: string;
  time?: string;
};

export type NotificationActionsType = {
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  clearAll: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  scheduleAppointmentNotification: (params: NotifParams) => Promise<void>;
  scheduleApprovalNotification: (params: NotifParams) => Promise<void>;
  scheduleCancellationNotification: (params: NotifParams) => Promise<void>;
  scheduleRescheduleNotification: (params: NotifParams) => Promise<void>;
};

export type NotificationContextType = NotificationActionsType & {
  notifications: AppNotificationItem[];
  pushToken: string | null;
  unreadCount: number;
  isLoading: boolean;
};

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);
const UnreadNotificationCountContext = createContext<number>(0);
const NotificationActionsContext = createContext<NotificationActionsType | undefined>(undefined);

const APPOINTMENT_EVENT_PREFIXES = ['APPOINTMENT_', 'AGENDAMENTO_', 'AULA_'];

function isAppointmentNotificationType(type: string | undefined): boolean {
  if (!type) return false;
  const upper = type.toUpperCase();
  return APPOINTMENT_EVENT_PREFIXES.some((prefix) => upper.startsWith(prefix));
}

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useContext(QueryClientContext);
  const [notifications, setNotifications] = useState<AppNotificationItem[]>([]);
  const [pushToken, setPushToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const { isAuthenticated, user, roles } = useAuth();
  const userId = user?.id ?? null;
  const userEmail = user?.email ?? null;

  const rolesRef = useRef(roles);
  rolesRef.current = roles;
  const notificationsRef = useRef(notifications);
  notificationsRef.current = notifications;
  const migratedUserIdRef = useRef<string | number | null>(null);
  const migrationPromiseRef = useRef<Promise<void> | null>(null);
  const hasSyncedForUserRef = useRef<string | number | null>(null);
  const wsPersistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncTimeRef = useRef<number>(0);

  // Register Expo foreground notification handler once after provider mounts
  useEffect(() => {
    registerNotificationHandler();
    return () => {
      if (wsPersistTimerRef.current) {
        clearTimeout(wsPersistTimerRef.current);
      }
    };
  }, []);

  const isNotificationForCurrentUser = useCallback(
    (item: AppNotificationItem): boolean => {
      if (!isAuthenticated) return false;
      const targetEmail = item.data?.targetEmail as string | undefined;
      if (targetEmail && userEmail && targetEmail.toLowerCase() !== userEmail.toLowerCase()) {
        return false;
      }
      const currentRoles = rolesRef.current;
      if (!currentRoles || currentRoles.length === 0) return true;
      const normalizedRoles = currentRoles.map((r) => r.toLowerCase());
      const hasAluno = normalizedRoles.includes('aluno');
      const hasPersonal = normalizedRoles.includes('personal');
      const hasAdmin = normalizedRoles.includes('admin');
      if (hasAdmin || (hasAluno && hasPersonal)) return true;

      const cat = item.recipientCategory || item.recipient;
      if (cat === 'aluno' && !hasAluno) return false;
      if (cat === 'personal' && !hasPersonal) return false;
      return true;
    },
    [isAuthenticated, userEmail]
  );

  const ensureGuestMigrated = useCallback(async (uid: string | number) => {
    if (migratedUserIdRef.current === uid) {
      if (migrationPromiseRef.current) {
        await migrationPromiseRef.current;
      }
      return;
    }
    migratedUserIdRef.current = uid;
    const promise = migrateGuestNotifications(uid).finally(() => {
      if (migrationPromiseRef.current === promise) {
        migrationPromiseRef.current = null;
      }
    });
    migrationPromiseRef.current = promise;
    await promise;
  }, []);

  // 1. Initial Load from AsyncStorage whenever user changes or on mount
  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    if (!isAuthenticated || !userId) {
      migratedUserIdRef.current = null;
      migrationPromiseRef.current = null;
      hasSyncedForUserRef.current = null;
      setNotifications([]);
      setIsLoading(false);
      return () => {
        isMounted = false;
      };
    }

    const loadInitial = async () => {
      try {
        await ensureGuestMigrated(userId);
        const saved = (await getSavedNotifications(userId)).filter(isNotificationForCurrentUser);
        if (isMounted) {
          if (hasSyncedForUserRef.current !== userId) {
            setNotifications(saved);
          }
          setIsLoading(false);
        }
      } catch (error) {
        devWarn('[NotificationContext] Error loading initial notifications:', error);
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void loadInitial();

    return () => {
      isMounted = false;
    };
  }, [isAuthenticated, userId, ensureGuestMigrated, isNotificationForCurrentUser]);

  // 2. Fetch historical notifications from Backend REST API & OS tray on authentication / foreground
  const syncWithBackend = useCallback(async () => {
    if (!isAuthenticated || !userId) {
      setNotifications([]);
      return;
    }

    try {
      await ensureGuestMigrated(userId);

      // Run OS tray reads, backend fetch, and local storage read in parallel
      const [presented, lastResponse, remoteRes, currentLocal] = await Promise.all([
        getPresentedNotificationsAsync(),
        getLastNotificationResponseAsync(),
        api.get<BackendNotificacaoDTO[]>('/notificacoes'),
        getSavedNotifications(userId),
      ]);

      const trayItems: AppNotificationItem[] = [];
      if (Array.isArray(presented)) {
        for (const notif of presented) {
          if (notif?.request) {
            trayItems.push(mapExpoNotificationToAppItem(notif, false));
          }
        }
      }

      if (lastResponse?.notification?.request) {
        trayItems.push(mapExpoNotificationToAppItem(lastResponse.notification, false));
      }

      const remoteItems: AppNotificationItem[] = Array.isArray(remoteRes?.data)
        ? remoteRes.data.map(mapBackendToAppNotificationItem)
        : [];

      // Merge remote + OS tray + local (deduplicating once) and filter by user role
      const merged = deduplicateNotifications([...remoteItems, ...trayItems, ...currentLocal]).filter(
        isNotificationForCurrentUser
      );

      lastSyncTimeRef.current = Date.now();
      hasSyncedForUserRef.current = userId;
      setNotifications(merged);
      await saveNotificationsLocally(merged, userId, { skipDedupe: true });
    } catch (error) {
      devWarn('[NotificationContext] Failed to sync notifications with backend:', error);
    }
  }, [isAuthenticated, userId, ensureGuestMigrated, isNotificationForCurrentUser]);

  useEffect(() => {
    void syncWithBackend();
  }, [isAuthenticated, syncWithBackend]);

  // 2b. Re-sync when app returns from true background (throttled to avoid redundant calls)
  const appStateRef = useRef<AppStateStatus>((AppState.currentState as AppStateStatus | null) ?? 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const wasBackground = appStateRef.current === 'background';
      appStateRef.current = nextState;
      if (wasBackground && nextState === 'active' && Date.now() - lastSyncTimeRef.current > 15_000) {
        void syncWithBackend();
      }
    });
    return () => {
      sub.remove();
    };
  }, [syncWithBackend]);

  // 3. Live WebSocket STOMP listener (coalesced persistence + React Query cache invalidation)
  const scheduleCoalescedPersist = useCallback(
    (uid: string | number | null) => {
      if (wsPersistTimerRef.current) {
        clearTimeout(wsPersistTimerRef.current);
      }
      wsPersistTimerRef.current = setTimeout(() => {
        wsPersistTimerRef.current = null;
        void saveNotificationsLocally(notificationsRef.current, uid, { skipDedupe: true });
      }, 200);
    },
    []
  );

  const handleWebSocketMessage = useCallback(
    (data: unknown) => {
      if (!data || typeof data !== 'object') return;

      const payload = data as Record<string, unknown>;
      const id = String(payload.id || `ws-${Date.now()}`);
      const title = String(payload.titulo || payload.title || 'Notificação');
      const body = String(payload.mensagem || payload.message || '');
      const createdAt = String(payload.createdAt || payload.criadoEm || new Date().toISOString());

      let rawData: Record<string, unknown> = {};
      if (typeof payload.dadosAdicionais === 'string') {
        try {
          rawData = JSON.parse(payload.dadosAdicionais);
        } catch {
          rawData = {};
        }
      } else if (payload.dadosAdicionais && typeof payload.dadosAdicionais === 'object') {
        rawData = payload.dadosAdicionais as Record<string, unknown>;
      } else if (payload.dados || payload.data) {
        rawData = (payload.dados || payload.data || {}) as Record<string, unknown>;
      }

      const recipient = (rawData.recipient as NotificationRecipient) || 'geral';
      const recipientCategory: 'aluno' | 'personal' | 'geral' =
        recipient === 'aluno' ? 'aluno' : recipient === 'personal' ? 'personal' : 'geral';

      const normalizedType = normalizeNotificationType((payload.tipo || payload.type) as string);

      const newItem: AppNotificationItem = {
        id,
        title,
        body,
        recipient,
        recipientCategory,
        timestamp: formatNotificationTimestamp(createdAt),
        createdAt,
        read: false,
        data: {
          recipient,
          type: normalizedType,
          ...rawData,
        },
      };

      if (!isNotificationForCurrentUser(newItem)) return;
      setNotifications((prev) => {
        const next = deduplicateNotifications([newItem, ...prev.filter((n) => n.id !== newItem.id)]);
        notificationsRef.current = next;
        return next;
      });
      scheduleCoalescedPersist(userId);

      // Keep active appointment/schedule screens fresh in real time without polling/focus hammers
      if (queryClient && isAppointmentNotificationType(normalizedType)) {
        void Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.overview }),
          queryClient.invalidateQueries({ queryKey: queryKeys.personalWeeklySchedulePrefix }),
          queryClient.invalidateQueries({ queryKey: queryKeys.personalRequestsPrefix }),
          queryClient.invalidateQueries({ queryKey: queryKeys.scheduleKpis }),
          queryClient.invalidateQueries({ queryKey: queryKeys.scheduleHistoryPrefix }),
        ]);
      }
    },
    [userId, isNotificationForCurrentUser, scheduleCoalescedPersist, queryClient]
  );

  useWebSocket({
    url: BASE_URL,
    isAuthenticated,
    onMessage: handleWebSocketMessage,
  });

  // 4. Mark as read handler definition before listeners
  const markAsRead = useCallback(
    async (id: string) => {
      setNotifications((prev) =>
        prev.map((item) => (item.id === id ? { ...item, read: true } : item))
      );
      await markNotificationAsReadLocally(id, userId);

      if (isAuthenticated && isBackendNumericId(id)) {
        try {
          await api.patch(`/notificacoes/${id}/lida`);
        } catch (error) {
          devWarn(`[NotificationContext] Failed to sync read status for ${id} with server:`, error);
        }
      }
    },
    [isAuthenticated, userId]
  );

  const markAllAsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    await markAllNotificationsAsReadLocally(userId);

    if (isAuthenticated) {
      try {
        await api.patch('/notificacoes/todas-lidas');
      } catch (error) {
        devWarn('[NotificationContext] Failed to sync mark-all-read with server:', error);
      }
    }
  }, [isAuthenticated, userId]);

  const clearAll = useCallback(async () => {
    setNotifications([]);
    await clearSavedNotificationsLocally(userId);
  }, [userId]);

  const refreshNotifications = useCallback(async () => {
    await syncWithBackend();
  }, [syncWithBackend]);

  // 5. Remote Expo Notification Reception Listener
  useEffect(() => {
    const subscription = subscribeToNotifications((notificationEvent) => {
      const newItem = mapExpoNotificationToAppItem(notificationEvent, false);
      if (!isNotificationForCurrentUser(newItem)) return;
      setNotifications((prev) => {
        const next = deduplicateNotifications([newItem, ...prev]);
        notificationsRef.current = next;
        return next;
      });
      scheduleCoalescedPersist(userId);
    });

    const responseSubscription = subscribeToNotificationResponses(async (response) => {
      if (response?.notification?.request) {
        const tappedItem = mapExpoNotificationToAppItem(response.notification, true);
        if (!isNotificationForCurrentUser(tappedItem)) return;
        let resolvedId = tappedItem.id;
        let updatedList: AppNotificationItem[] = [];
        setNotifications((prev) => {
          const merged = deduplicateNotifications([tappedItem, ...prev]);
          const matched = merged.find(
            (n) =>
              n.id === tappedItem.id ||
              (n.title.trim() === tappedItem.title.trim() &&
                n.body.trim() === tappedItem.body.trim())
          );
          if (matched) {
            resolvedId = matched.id;
          }
          updatedList = merged.map((n) => (n.id === resolvedId ? { ...n, read: true } : n));
          notificationsRef.current = updatedList;
          return updatedList;
        });
        await saveNotificationsLocally(updatedList, userId, { skipDedupe: true });
        if (isAuthenticated && resolvedId && isBackendNumericId(resolvedId)) {
          try {
            await api.patch(`/notificacoes/${resolvedId}/lida`);
          } catch (error) {
            devWarn(`[NotificationContext] Failed to sync read status for ${resolvedId}:`, error);
          }
        }
      }
    });

    return () => {
      subscription?.remove();
      responseSubscription?.remove();
    };
  }, [isAuthenticated, userId, isNotificationForCurrentUser, scheduleCoalescedPersist]);

  // 6. Push Token Registration (skips redundant backend POST when token hasn't changed)
  useEffect(() => {
    let active = true;

    if (!isAuthenticated) {
      setPushToken(null);
      return;
    }

    Promise.all([registerForPushNotificationsAsync(), getStoredPushToken()])
      .then(async ([token, storedToken]) => {
        if (!token || !active) return;
        setPushToken(token);
        if (token !== storedToken) {
          await Promise.all([savePushToken(token), storePushToken(token)]);
        }
      })
      .catch((err) => {
        devWarn('[NotificationContext] Push registration error:', err);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, userId]);

  // Derived unread counter
  const unreadCount = useMemo(
    () => notifications.reduce((acc, n) => acc + (n.read ? 0 : 1), 0),
    [notifications]
  );

  // Local appointment scheduling helpers
  const scheduleAppointmentNotification = useCallback(
    async ({
      studentName = 'Aluno',
      personalName = 'Personal Trainer',
      classType = 'Presencial',
      date = '',
      time = '',
    }: NotifParams) => {
      await notifyAppointmentScheduled({ studentName, classType, date, time });

      const createdAt = new Date().toISOString();
      const now = formatNotificationTimestamp(createdAt);
      const item: AppNotificationItem = {
        id: `personal-sched-${Date.now()}`,
        title: '🏋️ Nova aula solicitada!',
        body: `O aluno ${studentName} solicitou uma aula de ${classType} para ${date} às ${time}.`,
        recipient: 'personal',
        recipientCategory: 'personal',
        timestamp: now,
        createdAt,
        read: false,
        data: { recipient: 'personal', type: 'APPOINTMENT_SCHEDULED', studentName, personalName, classType, date, time },
      };
      setNotifications((prev) => [item, ...prev]);
      await saveNotificationLocally(item, userId);
    },
    [userId]
  );

  const scheduleApprovalNotification = useCallback(
    async ({
      studentName = 'Aluno',
      personalName = 'Personal',
      classType = 'Aula',
      date = '',
      time = '',
    }: NotifParams) => {
      await notifyAppointmentApproved({ studentName, personalName, classType, date, time });

      const createdAt = new Date().toISOString();
      const now = formatNotificationTimestamp(createdAt);
      const item: AppNotificationItem = {
        id: `aluno-appr-${Date.now()}`,
        title: '✅ Aula confirmada!',
        body: `${personalName} confirmou sua aula de ${classType} para ${date} às ${time}.`,
        recipient: 'aluno',
        recipientCategory: 'aluno',
        timestamp: now,
        createdAt,
        read: false,
        data: { recipient: 'aluno', type: 'APPOINTMENT_APPROVED', studentName, personalName, classType, date, time },
      };
      setNotifications((prev) => [item, ...prev]);
      await saveNotificationLocally(item, userId);
    },
    [userId]
  );

  const scheduleCancellationNotification = useCallback(
    async ({
      studentName = 'Aluno',
      personalName = 'Personal',
      classType = 'Aula',
      date = '',
      time = '',
    }: NotifParams) => {
      await notifyAppointmentCancelled({ studentName, personalName, classType, date, time });

      const createdAt = new Date().toISOString();
      const now = formatNotificationTimestamp(createdAt);
      const item: AppNotificationItem = {
        id: `aluno-cancel-${Date.now()}`,
        title: '❌ Aula cancelada',
        body: `${personalName} cancelou sua aula de ${classType} que estava agendada para ${date} às ${time}.`,
        recipient: 'aluno',
        recipientCategory: 'aluno',
        timestamp: now,
        createdAt,
        read: false,
        data: { recipient: 'aluno', type: 'APPOINTMENT_CANCELLED', studentName, personalName, classType, date, time },
      };
      setNotifications((prev) => [item, ...prev]);
      await saveNotificationLocally(item, userId);
    },
    [userId]
  );

  const scheduleRescheduleNotification = useCallback(
    async ({
      studentName = 'Aluno',
      personalName = 'Personal',
      classType = 'Aula',
      date = '',
      time = '',
    }: NotifParams) => {
      await notifyAppointmentRescheduled({ studentName, personalName, classType, date, time });

      const createdAt = new Date().toISOString();
      const now = formatNotificationTimestamp(createdAt);
      const item: AppNotificationItem = {
        id: `aluno-resched-${Date.now()}`,
        title: '🔄 Aula reagendada',
        body: `${personalName} reagendou sua aula de ${classType} para ${date} às ${time}.`,
        recipient: 'aluno',
        recipientCategory: 'aluno',
        timestamp: now,
        createdAt,
        read: false,
        data: { recipient: 'aluno', type: 'APPOINTMENT_RESCHEDULED', studentName, personalName, classType, date, time },
      };
      setNotifications((prev) => [item, ...prev]);
      await saveNotificationLocally(item, userId);
    },
    [userId]
  );

  const actionsValue = useMemo<NotificationActionsType>(
    () => ({
      markAsRead,
      markAllAsRead,
      clearAll,
      refreshNotifications,
      scheduleAppointmentNotification,
      scheduleApprovalNotification,
      scheduleCancellationNotification,
      scheduleRescheduleNotification,
    }),
    [
      markAsRead,
      markAllAsRead,
      clearAll,
      refreshNotifications,
      scheduleAppointmentNotification,
      scheduleApprovalNotification,
      scheduleCancellationNotification,
      scheduleRescheduleNotification,
    ]
  );

  const contextValue = useMemo<NotificationContextType>(
    () => ({
      notifications,
      pushToken,
      unreadCount,
      isLoading,
      ...actionsValue,
    }),
    [notifications, pushToken, unreadCount, isLoading, actionsValue]
  );

  return (
    <NotificationActionsContext.Provider value={actionsValue}>
      <UnreadNotificationCountContext.Provider value={unreadCount}>
        <NotificationContext.Provider value={contextValue}>
          {children}
        </NotificationContext.Provider>
      </UnreadNotificationCountContext.Provider>
    </NotificationActionsContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications deve ser utilizado dentro de um NotificationProvider');
  }
  return context;
}

export function useUnreadNotificationCount() {
  return useContext(UnreadNotificationCountContext);
}

export function useNotificationActions() {
  const context = useContext(NotificationActionsContext);
  if (!context) {
    throw new Error('useNotificationActions deve ser utilizado dentro de um NotificationProvider');
  }
  return context;
}
