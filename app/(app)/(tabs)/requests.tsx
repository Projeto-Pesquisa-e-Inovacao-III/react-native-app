import React, { memo, useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Linking,
  Image,
  TextInput,
  ScrollView,
  useWindowDimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { statusProperties } from '../../../src/constants/cardStatus';
import { Calendar as CalendarIcon } from 'lucide-react-native';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import DateRangePickerModal, { type DateRange } from '../../../src/components/modals/DateRangePickerModal';
import { useNotifications } from '../../../src/contexts/NotificationContext';
import NotificationCenterModal from '../../../src/components/modals/NotificationCenterModal';
import ScreenHeader from '../../../src/components/ScreenHeader';
import {
  findPersonalRequests,
  getScheduleData,
  acceptUserAppointment,
  refuseAppointment,
  concludeAppointment,
  reportAbsencePersonal,
  findAppointmentById,
} from '../../../src/constants/schedule';
import { queryKeys } from '../../../src/constants/queryKeys';
import { devError } from '../../../src/utils/logger';
import type { CheckSchedule, AbsenceAppointment } from '../../../src/models/schedule';
import NewEvent from '../../../src/components/NewEvent';
import ConfirmModal from '../../../src/components/modals/ConfirmModal';
import SuccessModal from '../../../src/components/modals/SuccessModal';
import ErrorModal from '../../../src/components/modals/ErrorModal';
import ConcludeAppointmentModal from '../../../src/components/modals/ConcludeAppointmentModal';
import QRCodeScannerModal from '../../../src/components/modals/QRCodeScannerModal';
import RegisterAbsenceModal from '../../../src/components/modals/RegisterAbsenceModal';
import { useAuth } from '../../../src/contexts/AuthContext';
import { useRouter } from 'expo-router';
import {
  CircleCheckIcon,
  CircleXIcon,
  CalendarClockIcon,
  UserCheckIcon,
  UserXIcon,
  CalendarXIcon,
  RefreshIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  SlidersIcon,
  SearchIcon,
  MapPinIcon,
  CloseIcon,
} from '../../../src/components/icons/ScheduleIcons';

const EMPTY_ROLES: string[] = [];
const EMPTY_APPOINTMENTS: CheckSchedule[] = [];

const STATUS_PROP_MAP = new Map(statusProperties.map((s) => [s.cardStatus, s]));

function deduplicateSchedules(list: CheckSchedule[]): CheckSchedule[] {
  const seen = new Set<string | number>();
  return list.filter((item) => {
    const id = item?.agendamentoId ?? (item as any)?.idAgendamento ?? (item as any)?.id;
    if (id !== undefined && id !== null) {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    }
    const fallbackKey = `${item?.dataInicio ?? ''}_${item?.nome ?? ''}`;
    if (seen.has(fallbackKey)) return false;
    seen.add(fallbackKey);
    return true;
  });
}

const requestKeyExtractor = (item: CheckSchedule) => {
  const id = item?.agendamentoId ?? (item as any)?.idAgendamento ?? (item as any)?.id;
  if (id !== undefined && id !== null) {
    return `appointment-${id}`;
  }
  return `appointment-${item?.dataInicio ?? ''}-${item?.nome ?? ''}`;
};


function formatDate(iso?: string) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

function formatTime(iso?: string) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

function startOfDay(date: Date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

const KpiCard = memo(function KpiCard({
  title,
  value,
  color,
  style,
}: {
  title: string;
  value: number;
  color: string;
  style?: object;
}) {
  return (
    <View style={[styles.kpiCard, style]}>
      <Text style={styles.kpiTitle} numberOfLines={1}>
        {title}
      </Text>
      <Text style={[styles.kpiValue, { color }]}>{value}</Text>
    </View>
  );
});

const StatusBadge = memo(function StatusBadge({ status, isNarrow }: { status: string; isNarrow: boolean }) {
  const prop = STATUS_PROP_MAP.get(status);
  if (!prop) return null;
  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: prop.backgroundColor,
          borderColor: prop.borderColor,
          width: isNarrow ? '100%' : '60%',
        },
      ]}
    >
      <Text style={[styles.badgeText, { color: prop.textColor }]}>{prop.cardDescription}</Text>
    </View>
  );
});

type CardProps = {
  card: CheckSchedule;
  isNarrow: boolean;
  isTablet: boolean;
  onAccept: (id: number) => void;
  onDecline: (id: number) => void;
  onReschedule: (id: number, date: string) => void;
  onConclude: (id: number) => void;
  onAbsence: (id: number) => void;
  onPress: (id: number) => void;
};

const AppointmentCard = memo(function AppointmentCard({
  card,
  isNarrow,
  isTablet,
  onAccept,
  onDecline,
  onReschedule,
  onConclude,
  onAbsence,
  onPress,
}: CardProps) {
  const address = useMemo(
    () =>
      [
        card.endereco?.cep?.logradouro,
        card.endereco?.numero,
        card.endereco?.complemento,
        card.endereco?.cep?.bairro,
        card.endereco?.cep?.localidade,
      ].filter(Boolean).join(', ') ||
      [
        card.endereco?.cep?.logradouro,
        card.endereco?.numero,
        card.endereco?.cep?.bairro,
        card.endereco?.cep?.uf,
      ].filter(Boolean).join(' - ') ||
      'Endereço não informado',
    [card.endereco]
  );
  const isPendingApproval = card.status === 'PENDENTE_PERSONAL_APROVACAO';
  const isApproved = card.status === 'APROVADO';
  const isPendingConclusion = useMemo(
    () =>
      card.status === 'PENDENTE_PERSONAL_CONCLUIR' &&
      !!card.dataInicio &&
      startOfDay(new Date()) >= startOfDay(new Date(card.dataInicio)),
    [card.status, card.dataInicio]
  );

  const formattedDateTime = useMemo(
    () => `${formatDate(card.dataInicio)} – ${formatTime(card.dataFim)}`,
    [card.dataInicio, card.dataFim]
  );

  const openMap = useCallback(() => {
    const query = encodeURIComponent(address);
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`);
  }, [address]);

  return (
    <View style={[styles.cardWrapper, isTablet && styles.cardWrapperTablet]}>
      <TouchableOpacity
        style={styles.card}
        onPress={() => onPress(card.agendamentoId)}
        activeOpacity={0.85}
      >
        <View style={[styles.cardHeader, isNarrow && styles.cardHeaderNarrow]}>
          <StatusBadge status={card.status} isNarrow={isNarrow} />
          <View style={[styles.typeBadge, isNarrow && styles.typeBadgeNarrow]}>
            <Text style={styles.typeText}>{card.tipoAula}</Text>
          </View>
        </View>

        <View style={styles.userSection}>
          <View style={styles.avatarWrapper}>
            {card.foto ? (
              <Image source={{ uri: card.foto }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitial}>{card.nome?.charAt(0) ?? '?'}</Text>
              </View>
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{card.nome}</Text>
            <Text style={styles.dateText}>{formattedDateTime}</Text>
            <TouchableOpacity
              style={styles.addressWrapper}
              onPress={openMap}
              activeOpacity={0.7}
            >
              <MapPinIcon size={13} color="#4e5053" />
              <Text style={styles.addressText} numberOfLines={2}>
                {address}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.actionsRow}>
          {isPendingApproval && (
            <>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => onAccept(card.agendamentoId)}
                activeOpacity={0.7}
              >
                <CircleCheckIcon size={22} color="#22c55e" />
                <Text style={[styles.actionLabel, { color: '#22c55e' }]}>Aceitar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => onDecline(card.agendamentoId)}
                activeOpacity={0.7}
              >
                <CircleXIcon size={22} color="#ef4444" />
                <Text style={[styles.actionLabel, { color: '#ef4444' }]}>Recusar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => onReschedule(card.agendamentoId, card.dataInicio?.split('T')[0] ?? '')}
                activeOpacity={0.7}
              >
                <CalendarClockIcon size={22} color="#3b82f6" />
                <Text style={[styles.actionLabel, { color: '#3b82f6' }]}>Reagendar</Text>
              </TouchableOpacity>
            </>
          )}
          {isApproved && (
            <>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => onDecline(card.agendamentoId)}
                activeOpacity={0.7}
              >
                <CircleXIcon size={22} color="#ef4444" />
                <Text style={[styles.actionLabel, { color: '#ef4444' }]}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => onReschedule(card.agendamentoId, card.dataInicio?.split('T')[0] ?? '')}
                activeOpacity={0.7}
              >
                <CalendarClockIcon size={22} color="#3b82f6" />
                <Text style={[styles.actionLabel, { color: '#3b82f6' }]}>Reagendar</Text>
              </TouchableOpacity>
            </>
          )}
          {isPendingConclusion && (
            <>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => onConclude(card.agendamentoId)}
                activeOpacity={0.7}
              >
                <UserCheckIcon size={22} color="#16a34a" />
                <Text style={[styles.actionLabel, { color: '#16a34a' }]}>Concluir</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() => onAbsence(card.agendamentoId)}
                activeOpacity={0.7}
              >
                <UserXIcon size={22} color="#ef4444" />
                <Text style={[styles.actionLabel, { color: '#ef4444' }]}>Ausência</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </TouchableOpacity>
    </View>
  );
});

const STATUS_OPTIONS = [
  { label: 'Todos', value: '' },
  { label: 'Pendente resposta do personal', value: 'PENDENTE_PERSONAL_APROVACAO' },
  { label: 'Pendente resposta do aluno', value: 'PENDENTE_CLIENTE_APROVACAO' },
  { label: 'Aprovado', value: 'APROVADO' },
  { label: 'Pendente conclusão', value: 'PENDENTE_PERSONAL_CONCLUIR' },
  { label: 'Concluído', value: 'CONCLUIDO' },
  { label: 'Cancelado pelo personal', value: 'CANCELADO_PERSONAL' },
  { label: 'Cancelado pelo aluno', value: 'CANCELADO_CLIENTE' },
  { label: 'Ausência (aluno)', value: 'AUSENCIA_CLIENTE' },
  { label: 'Ausência (personal)', value: 'AUSENCIA_PERSONAL' },
];

type FilterBarProps = {
  name: string;
  onNameChange: (v: string) => void;
  filterStatus: string;
  onStatusChange: (v: string) => void;
  hasFilters: boolean;
  onClear: () => void;
  hasDateFilter?: boolean;
  activeDateLabel?: string;
  onClearDate?: () => void;
};

const FilterBar = memo(function FilterBar({
  name,
  onNameChange,
  filterStatus,
  onStatusChange,
  hasFilters,
  onClear,
  hasDateFilter,
  activeDateLabel,
  onClearDate,
}: FilterBarProps) {
  return (
    <View style={styles.filterContainer}>
      <View style={styles.searchWrapper}>
        <SearchIcon size={18} color="#9ca3af" />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar aluno..."
          placeholderTextColor="#9ca3af"
          value={name}
          onChangeText={onNameChange}
        />
        {name.length > 0 && (
          <TouchableOpacity onPress={() => onNameChange('')} hitSlop={8}>
            <CloseIcon size={16} color="#9ca3af" />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.statusScrollContent}
        style={styles.statusScroll}
      >
        {STATUS_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.value}
            style={[styles.filterChip, filterStatus === opt.value && styles.filterChipActive]}
            onPress={() => onStatusChange(opt.value)}
            activeOpacity={0.75}
          >
            <Text style={[styles.filterChipText, filterStatus === opt.value && styles.filterChipTextActive]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {hasDateFilter && (
        <View style={styles.dateFilterChipRow}>
          <View style={styles.dateFilterChip}>
            <CalendarIcon size={13} color="#f59e0b" />
            <Text style={styles.dateFilterChipText}>Data: {activeDateLabel}</Text>
            <TouchableOpacity onPress={onClearDate} hitSlop={6}>
              <CloseIcon size={13} color="#f59e0b" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {hasFilters && (
        <TouchableOpacity style={styles.clearBtn} onPress={onClear} activeOpacity={0.8}>
          <RefreshIcon size={14} color="#ffffff" />
          <Text style={styles.clearBtnText}>Limpar filtros</Text>
        </TouchableOpacity>
      )}
    </View>
  );
});

export default function CheckScheduleScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { roles } = useAuth();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isTablet = width >= 768;
  const isNarrow = width < 360;
  const isPersonal = !!roles?.includes('personal');

  const { unreadCount } = useNotifications();
  const [isNotificationModalVisible, setIsNotificationModalVisible] = useState(false);

  const [nameFilter, setNameFilter] = useState('');
  const [debouncedName, setDebouncedName] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedDateRange, setSelectedDateRange] = useState<DateRange>({ start: '', end: '' });
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(true);

  const flatListRef = useRef<FlatList<CheckSchedule>>(null);

  type ModalType = 'accept' | 'decline' | 'conclude' | 'absence' | 'qr_scanner' | null;
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [selectedId, setSelectedId] = useState<number>(0);
  const [successInfo, setSuccessInfo] = useState<{ title: string; content: string } | null>(null);
  const [errorInfo, setErrorInfo] = useState<{ title: string; content: string } | null>(null);
  const [rescheduleAppointmentData, setRescheduleAppointmentData] = useState<any>(null);
  const [isRescheduleModalOpen, setIsRescheduleModalOpen] = useState(false);
  const [rescheduleTargetId, setRescheduleTargetId] = useState<number | null>(null);
  const isLoadingRescheduleRef = useRef(false);

  // Debounce student search input (350ms) so typing doesn't hammer the API
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedName(nameFilter.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [nameFilter]);

  const kpisQuery = useQuery({
    queryKey: queryKeys.scheduleKpis,
    queryFn: async () => {
      const res = await getScheduleData();
      return {
        totalPendente: res?.data?.totalPendente ?? 0,
        totalRespondido: res?.data?.totalRespondido ?? 0,
        totalCanceladoPorMesAtual: res?.data?.totalCanceladoPorMesAtual ?? 0,
        totalAgendamentosHoje: res?.data?.totalAgendamentosHoje ?? 0,
      };
    },
    staleTime: 60_000,
    retry: false,
  });

  const kpis = kpisQuery.data ?? {
    totalPendente: 0,
    totalRespondido: 0,
    totalCanceladoPorMesAtual: 0,
    totalAgendamentosHoje: 0,
  };

  const requestsQuery = useInfiniteQuery({
    queryKey: queryKeys.personalRequests({
      status: statusFilter,
      name: debouncedName,
      startDate: selectedDateRange.start || null,
      endDate: selectedDateRange.end || null,
    }),
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      try {
        const initialDateParam = selectedDateRange.start
          ? `${selectedDateRange.start}T00:00:00`
          : undefined;
        const finalDateParam = selectedDateRange.end
          ? `${selectedDateRange.end}T23:59:59`
          : undefined;

        const res = await findPersonalRequests(
          pageParam,
          '10',
          initialDateParam,
          finalDateParam,
          statusFilter || undefined,
          undefined,
          debouncedName || undefined,
        );
        const data = res?.data;
        const items: CheckSchedule[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.content)
          ? data.content
          : [];
        const pageNumber = data?.page?.number ?? data?.number ?? pageParam;
        const totalPages = data?.page?.totalPages ?? data?.totalPages ?? 1;

        return {
          items,
          nextPage: pageNumber < totalPages - 1 ? pageNumber + 1 : undefined,
        };
      } catch (err) {
        devError('Erro ao carregar agendamentos:', err);
        return { items: EMPTY_APPOINTMENTS, nextPage: undefined };
      }
    },
    getNextPageParam: (lastPage) => lastPage.nextPage,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    retry: false,
  });

  const appointments = useMemo(() => {
    const pages = requestsQuery.data?.pages;
    if (!pages || pages.length === 0) return EMPTY_APPOINTMENTS;
    return deduplicateSchedules(pages.flatMap((p) => p.items));
  }, [requestsQuery.data]);

  const loading = requestsQuery.isPending;
  const refreshing = requestsQuery.isRefetching && !requestsQuery.isFetchingNextPage;
  const loadingMore = requestsQuery.isFetchingNextPage;

  const togglePanel = useCallback(() => {
    setIsPanelOpen((prev) => !prev);
  }, []);

  const openModal = useCallback((type: ModalType, id: number) => {
    setSelectedId(id);
    setActiveModal(type);
  }, []);

  const closeModal = useCallback(() => {
    setActiveModal(null);
  }, []);

  const handleAcceptOpen = useCallback((id: number) => openModal('accept', id), [openModal]);
  const handleDeclineOpen = useCallback((id: number) => openModal('decline', id), [openModal]);
  const handleConcludeOpen = useCallback((id: number) => openModal('qr_scanner', id), [openModal]);
  const handleAbsenceOpen = useCallback((id: number) => openModal('absence', id), [openModal]);

  const invalidateRelatedQueries = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.personalRequestsPrefix }),
      queryClient.invalidateQueries({ queryKey: queryKeys.scheduleKpis }),
      queryClient.invalidateQueries({ queryKey: queryKeys.overview }),
      queryClient.invalidateQueries({ queryKey: queryKeys.personalWeeklySchedulePrefix }),
    ]);
  }, [queryClient]);

  const onRefresh = useCallback(async () => {
    await Promise.all([requestsQuery.refetch(), kpisQuery.refetch()]);
  }, [requestsQuery, kpisQuery]);

  const onLoadMore = useCallback(() => {
    if (requestsQuery.hasNextPage && !requestsQuery.isFetchingNextPage) {
      void requestsQuery.fetchNextPage();
    }
  }, [requestsQuery]);

  const handleAcceptConfirm = useCallback(async () => {
    await acceptUserAppointment(selectedId);
    await Promise.all([
      invalidateRelatedQueries(),
      queryClient.invalidateQueries({
        queryKey: queryKeys.appointmentDetails(selectedId),
      }),
    ]);
    setSuccessInfo({ title: 'Agendamento Aceito', content: 'O agendamento foi aceito com sucesso.' });
  }, [selectedId, invalidateRelatedQueries, queryClient]);

  const handleDeclineConfirm = useCallback(async () => {
    await refuseAppointment(selectedId);
    await invalidateRelatedQueries();
    setSuccessInfo({ title: 'Agendamento Recusado', content: 'O agendamento foi recusado.' });
  }, [selectedId, invalidateRelatedQueries]);

  const handleConcludeSubmit = useCallback(async (data: { resumo: string; grupoMuscular: string[] }) => {
    await concludeAppointment(selectedId, data);
    await invalidateRelatedQueries();
    setSuccessInfo({ title: 'Agendamento Concluído', content: 'O agendamento foi concluído com sucesso.' });
  }, [selectedId, invalidateRelatedQueries]);

  const handleAbsenceSubmit = useCallback(async (data: { type: string; description: string }) => {
    const payload: AbsenceAppointment = {
      idAgendamento: selectedId,
      tipoUsuario: data.type.includes('PERSONAL') ? 'PERSONAL' : 'ALUNO',
      descricaoCancelamento: data.description || null,
    };
    await reportAbsencePersonal(payload);
    await invalidateRelatedQueries();
    setSuccessInfo({ title: 'Ausência Registrada', content: 'A ausência foi registrada com sucesso.' });
  }, [selectedId, invalidateRelatedQueries]);

  const handleReschedule = useCallback(async (id: number, _date: string) => {
    if (isLoadingRescheduleRef.current) return;
    isLoadingRescheduleRef.current = true;

    try {
      const res = await queryClient.fetchQuery({
        queryKey: queryKeys.appointmentDetails(id),
        queryFn: async () => (await findAppointmentById(id)).data,
        staleTime: 30_000,
      });
      setRescheduleAppointmentData(res);
      setRescheduleTargetId(id);
      setIsRescheduleModalOpen(true);
    } catch (err: any) {
      setRescheduleAppointmentData(null);
      setRescheduleTargetId(null);
      setErrorInfo({
        title: 'Reagendar',
        content: err?.response?.data?.message || 'Não foi possível carregar os dados para reagendamento.',
      });
    } finally {
      isLoadingRescheduleRef.current = false;
    }
  }, [queryClient]);

  const handleSuccessReschedule = useCallback(async () => {
    setIsRescheduleModalOpen(false);
    setRescheduleAppointmentData(null);
    setRescheduleTargetId(null);
    setSuccessInfo({
      title: 'Reagendado com sucesso',
      content: 'Horário reagendado com sucesso.',
    });
    await invalidateRelatedQueries();
  }, [invalidateRelatedQueries]);

  const handleCardPress = useCallback((id: number) => {
    router.push({
      pathname: '/(app)/(tabs)/schedule-details',
      params: { id },
    });
  }, [router]);

  const hasDateFilter = !!(selectedDateRange.start && selectedDateRange.end);
  const activeFiltersCount = (nameFilter ? 1 : 0) + (statusFilter ? 1 : 0) + (hasDateFilter ? 1 : 0);
  const hasFilters = activeFiltersCount > 0;

  const clearFilters = useCallback(() => {
    setNameFilter('');
    setDebouncedName('');
    setStatusFilter('');
    setSelectedDateRange({ start: '', end: '' });
  }, []);

  const clearDateFilter = useCallback(() => {
    setSelectedDateRange({ start: '', end: '' });
  }, []);

  const activeDateLabel = useMemo(() => {
    if (!hasDateFilter) return '';
    try {
      const s = format(parseISO(`${selectedDateRange.start}T00:00:00`), 'dd/MM/yy', { locale: ptBR });
      const e = format(parseISO(`${selectedDateRange.end}T00:00:00`), 'dd/MM/yy', { locale: ptBR });
      return `${s} até ${e}`;
    } catch {
      return `${selectedDateRange.start} - ${selectedDateRange.end}`;
    }
  }, [hasDateFilter, selectedDateRange]);

  const activeStatusLabel = useMemo(
    () => STATUS_OPTIONS.find((s) => s.value === statusFilter)?.label,
    [statusFilter]
  );

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetY = event.nativeEvent.contentOffset.y;

      if (isPersonal && isPanelOpen && offsetY > height) {
        setIsPanelOpen(false);
      }

      const shouldShow = offsetY > 200;
      if (shouldShow !== showScrollTop) {
        setShowScrollTop(shouldShow);
      }
    },
    [isPersonal, isPanelOpen, height, showScrollTop]
  );

  const scrollToTop = useCallback(() => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: CheckSchedule }) => (
      <AppointmentCard
        card={item}
        isNarrow={isNarrow}
        isTablet={isTablet}
        onAccept={handleAcceptOpen}
        onDecline={handleDeclineOpen}
        onReschedule={handleReschedule}
        onConclude={handleConcludeOpen}
        onAbsence={handleAbsenceOpen}
        onPress={handleCardPress}
      />
    ),
    [
      isNarrow,
      isTablet,
      handleAcceptOpen,
      handleDeclineOpen,
      handleReschedule,
      handleConcludeOpen,
      handleAbsenceOpen,
      handleCardPress,
    ]
  );

  const renderEmpty = useCallback(
    () => (
      <View style={[styles.emptyContainer, isTablet && styles.emptyContainerTablet]}>
        <View style={styles.emptyIconWrapper}>
          <CalendarXIcon size={48} color="#9ca3af" />
        </View>
        <Text style={styles.emptyTitle}>Nenhum agendamento encontrado</Text>
        <Text style={styles.emptyText}>
          Não encontramos solicitações com os filtros selecionados ou ainda não há agendamentos.
        </Text>
        {hasFilters && (
          <TouchableOpacity style={styles.clearBtn} onPress={clearFilters} activeOpacity={0.8}>
            <RefreshIcon size={14} color="#ffffff" />
            <Text style={styles.clearBtnText}>Limpar filtros</Text>
          </TouchableOpacity>
        )}
      </View>
    ),
    [isTablet, hasFilters, clearFilters]
  );

  const renderFooter = useCallback(() => {
    if (!loadingMore) return <View style={{ height: 80 }} />;
    return (
      <View style={{ paddingVertical: 20, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="small" color="#192633" />
      </View>
    );
  }, [loadingMore]);

  const selectedStudentName = useMemo(
    () =>
      activeModal === 'qr_scanner'
        ? appointments.find((a) => a.agendamentoId === selectedId)?.nome
        : undefined,
    [activeModal, appointments, selectedId]
  );

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Solicitações"
        subtitle="Gerencie as solicitações de agendamentos"
        unreadCount={unreadCount}
        onBellPress={() => setIsNotificationModalVisible(true)}
      >
        <View style={[styles.headerInner, isTablet && styles.headerInnerTablet]}>
          {!isPanelOpen && hasFilters && (
            <View style={styles.compactFilterSummary}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.compactFilterChips}>
                {nameFilter ? (
                  <View style={styles.compactChip}>
                    <Text style={styles.compactChipText}>Aluno: "{nameFilter}"</Text>
                  </View>
                ) : null}
                {statusFilter ? (
                  <View style={styles.compactChip}>
                    <Text style={styles.compactChipText}>{activeStatusLabel}</Text>
                  </View>
                ) : null}
                <TouchableOpacity style={styles.compactClearBtn} onPress={clearFilters} activeOpacity={0.7}>
                  <RefreshIcon size={12} color="#c6d4df" />
                  <Text style={styles.compactClearBtnText}>Limpar</Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          )}

          {!isPanelOpen && (
            <View style={styles.toggleRow}>
              <TouchableOpacity
                style={[styles.togglePanelBtn, styles.togglePanelBtnFlex]}
                onPress={togglePanel}
                activeOpacity={0.8}
              >
                <SlidersIcon size={16} color="#ffffff" />
                <Text style={styles.togglePanelBtnText}>Filtros e KPIs</Text>
                {hasFilters && (
                  <View style={styles.activeFilterBadge}>
                    <Text style={styles.activeFilterBadgeText}>{activeFiltersCount}</Text>
                  </View>
                )}
                <ChevronDownIcon size={16} color="#ffffff" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.calendarToggleBtn,
                  hasDateFilter && styles.calendarToggleBtnActive,
                ]}
                onPress={() => setIsCalendarModalOpen(true)}
                activeOpacity={0.8}
              >
                <CalendarIcon size={18} color="#ffffff" />
              </TouchableOpacity>
            </View>
          )}

          {isPanelOpen && (
            <View style={styles.collapsibleInner}>
              {isTablet ? (
                <View style={styles.kpiRowTablet}>
                  <KpiCard
                    title="TOTAL PENDENTE"
                    value={kpis.totalPendente}
                    color="#F59E0B"
                    style={styles.kpiCardTablet}
                  />
                  <KpiCard
                    title="RESPONDIDOS"
                    value={kpis.totalRespondido}
                    color="#009664"
                    style={styles.kpiCardTablet}
                  />
                  <KpiCard
                    title="CANCELADOS NO MÊS ATUAL"
                    value={kpis.totalCanceladoPorMesAtual}
                    color="#960000"
                    style={styles.kpiCardTablet}
                  />
                </View>
              ) : (
                <View style={styles.kpiGridMobile}>
                  <View style={styles.kpiMobileRowTop}>
                    <KpiCard
                      title="TOTAL PENDENTE"
                      value={kpis.totalPendente}
                      color="#F59E0B"
                      style={styles.kpiCardHalf}
                    />
                    <KpiCard
                      title="RESPONDIDOS"
                      value={kpis.totalRespondido}
                      color="#009664"
                      style={styles.kpiCardHalf}
                    />
                  </View>
                  <KpiCard
                    title="CANCELADOS NO MÊS ATUAL"
                    value={kpis.totalCanceladoPorMesAtual}
                    color="#960000"
                    style={styles.kpiCardFull}
                  />
                </View>
              )}

              <FilterBar
                name={nameFilter}
                onNameChange={setNameFilter}
                filterStatus={statusFilter}
                onStatusChange={setStatusFilter}
                hasFilters={hasFilters}
                onClear={clearFilters}
                hasDateFilter={hasDateFilter}
                activeDateLabel={activeDateLabel}
                onClearDate={clearDateFilter}
              />

              <View style={styles.toggleRow}>
                <TouchableOpacity
                  style={[styles.togglePanelBtn, styles.togglePanelBtnFlex, styles.togglePanelBtnActive]}
                  onPress={togglePanel}
                  activeOpacity={0.8}
                >
                  <SlidersIcon size={16} color="#1a1a1a" />
                  <Text style={[styles.togglePanelBtnText, styles.togglePanelBtnTextActive]}>
                    Filtros e KPIs
                  </Text>
                  <ChevronUpIcon size={16} color="#1a1a1a" />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.calendarToggleBtn,
                    styles.calendarToggleBtnPanelOpen,
                    hasDateFilter && styles.calendarToggleBtnActive,
                  ]}
                  onPress={() => setIsCalendarModalOpen(true)}
                  activeOpacity={0.8}
                >
                  <CalendarIcon size={18} color="#1a1a1a" />
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ScreenHeader>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#192633" />
        </View>
      ) : (
        <FlatList
          ref={flatListRef}
          data={appointments}
          keyExtractor={requestKeyExtractor}
          renderItem={renderItem}
          contentContainerStyle={appointments.length === 0 ? styles.emptyListContent : styles.listContent}
          ListEmptyComponent={renderEmpty}
          ListFooterComponent={renderFooter}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#192633']} />}
          onEndReached={onLoadMore}
          onEndReachedThreshold={0.3}
          onScroll={handleScroll}
          scrollEventThrottle={100}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={5}
        />
      )}

      {showScrollTop && (
        <View
          style={[
            styles.scrollTopBtnContainer,
            { bottom: Math.max(insets.bottom, 16) + 80 },
          ]}
        >
          <TouchableOpacity style={styles.scrollTopBtn} onPress={scrollToTop} activeOpacity={0.85}>
            <ChevronUpIcon size={22} color="#ffffff" />
          </TouchableOpacity>
        </View>
      )}

      {activeModal === 'accept' && (
        <ConfirmModal
          visible={true}
          title="Aceitar Agendamento"
          content="Tem certeza que deseja aceitar este agendamento?"
          confirmText="Aceitar agendamento"
          confirmColor="#16A34A"
          onConfirm={handleAcceptConfirm}
          onClose={closeModal}
        />
      )}

      {activeModal === 'decline' && (
        <ConfirmModal
          visible={true}
          title="Recusar Agendamento"
          content="Tem certeza que deseja recusar este agendamento?"
          confirmText="Recusar agendamento"
          isDestructive
          onConfirm={handleDeclineConfirm}
          onClose={closeModal}
        />
      )}

      {activeModal === 'qr_scanner' && (
        <QRCodeScannerModal
          visible={true}
          appointmentId={selectedId}
          studentName={selectedStudentName}
          onClose={closeModal}
          onSuccess={() => {
            setActiveModal('conclude');
          }}
        />
      )}

      {activeModal === 'conclude' && (
        <ConcludeAppointmentModal
          visible={true}
          onClose={closeModal}
          onSubmit={handleConcludeSubmit}
        />
      )}

      {activeModal === 'absence' && (
        <RegisterAbsenceModal
          visible={true}
          onClose={closeModal}
          onSubmit={handleAbsenceSubmit}
        />
      )}

      {successInfo && (
        <SuccessModal
          visible={true}
          title={successInfo.title}
          content={successInfo.content}
          onClose={() => setSuccessInfo(null)}
        />
      )}

      {errorInfo && (
        <ErrorModal
          visible={true}
          title={errorInfo.title}
          content={errorInfo.content}
          onClose={() => setErrorInfo(null)}
        />
      )}

      {isRescheduleModalOpen && rescheduleTargetId !== null && (
        <NewEvent
          visible={true}
          onClose={() => {
            setIsRescheduleModalOpen(false);
            setRescheduleAppointmentData(null);
            setRescheduleTargetId(null);
          }}
          isReschedule={true}
          rescheduleId={rescheduleTargetId}
          appoitmentData={rescheduleAppointmentData}
          title="Reagendar horário"
          buttonTitle={isPersonal ? 'Reagendar' : 'Avançar'}
          goToNextStep={!isPersonal}
          openModalExtern={handleSuccessReschedule}
          errorModal={(t, m) => setErrorInfo({ title: t, content: m })}
          typeUser={roles ?? EMPTY_ROLES}
        />
      )}

      {isNotificationModalVisible && (
        <NotificationCenterModal
          visible={true}
          onClose={() => setIsNotificationModalVisible(false)}
        />
      )}

      {isCalendarModalOpen && (
        <DateRangePickerModal
          visible={true}
          initialRange={selectedDateRange}
          onClose={() => setIsCalendarModalOpen(false)}
          onApply={(range) => {
            setSelectedDateRange(range);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },

  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 60,
  },

  headerInner: {
    width: '100%',
  },
  headerInnerTablet: {
    maxWidth: 960,
    alignSelf: 'center',
  },

  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    width: '100%',
  },
  togglePanelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#273c50',
    borderWidth: 1,
    borderColor: '#3c5a78',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    gap: 8,
    width: '100%',
  },
  togglePanelBtnFlex: {
    flex: 1,
    width: undefined,
    height: 42,
    paddingVertical: 0,
  },
  calendarToggleBtn: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: '#273c50',
    borderWidth: 1,
    borderColor: '#3c5a78',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  calendarToggleBtnPanelOpen: {
    marginTop: 12,
    backgroundColor: '#f59e0b',
    borderColor: '#d97706',
  },
  calendarToggleBtnActive: {
    backgroundColor: '#f59e0b',
    borderColor: '#d97706',
  },
  togglePanelBtnActive: {
    marginTop: 12,
    backgroundColor: '#f59e0b',
    borderColor: '#d97706',
  },
  togglePanelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#ffffff',
  },
  togglePanelBtnTextActive: {
    color: '#1a1a1a',
    fontWeight: '700',
  },
  activeFilterBadge: {
    backgroundColor: '#f59e0b',
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeFilterBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#1a1a1a',
  },

  compactFilterSummary: {
    marginTop: 10,
    marginBottom: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#273c50',
  },
  compactFilterChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 4,
    paddingBottom: 2,
  },
  compactChip: {
    backgroundColor: '#324d67',
    borderWidth: 1,
    borderColor: '#4b6986',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
  },
  compactChipText: {
    fontSize: 12,
    color: '#e2e8f0',
    fontWeight: '600',
  },
  compactClearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#273c50',
    borderWidth: 1,
    borderColor: '#43617e',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  compactClearBtnText: {
    fontSize: 12,
    color: '#c6d4df',
    fontWeight: '600',
  },

  collapsibleContent: {
    overflow: 'hidden',
  },
  collapsibleInner: {
    paddingTop: 12,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#273c50',
  },

  kpiRowTablet: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 14,
  },
  kpiCardTablet: {
    flex: 1,
  },

  kpiGridMobile: {
    gap: 10,
    marginBottom: 14,
  },
  kpiMobileRowTop: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiCardHalf: {
    flex: 1,
  },
  kpiCardFull: {
    width: '100%',
  },

  kpiCard: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d1d5db',
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  kpiTitle: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  kpiValue: {
    fontSize: 24,
    fontWeight: '800',
    marginTop: 4,
  },

  filterContainer: {
    gap: 10,
  },
  searchWrapper: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#324d67',
  },
  searchInput: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 8,
    fontSize: 14,
    color: '#111827',
  },
  statusScroll: {
    flexGrow: 0,
  },
  statusScrollContent: {
    paddingRight: 8,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#324d67',
    borderWidth: 1,
    borderColor: '#43617e',
  },
  filterChipActive: {
    backgroundColor: '#f59e0b',
    borderColor: '#d97706',
  },
  filterChipText: {
    fontSize: 12,
    color: '#cbd5e1',
    fontWeight: '500',
  },
  filterChipTextActive: {
    color: '#1a1a1a',
    fontWeight: '700',
  },

  dateFilterChipRow: {
    paddingTop: 8,
  },
  dateFilterChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    backgroundColor: '#fef3c7',
    borderWidth: 1,
    borderColor: '#f59e0b',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 16,
    alignSelf: 'flex-start' as const,
  },
  dateFilterChipText: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: '#92400e',
  },

  clearBtn: {
    width: '100%',
    textAlign: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: '#f59e0b',
    marginTop: 15,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  clearBtnText: {
    color: '#000000ff',
    fontSize: 13,
    fontWeight: '600',
  },

  listContent: {
    paddingTop: 8,
    paddingBottom: 80,
  },
  emptyListContent: {
    flexGrow: 1,
    paddingBottom: 80,
  },

  cardWrapper: {
    width: '100%',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  cardWrapperTablet: {
    maxWidth: 780,
    alignSelf: 'center',
  },

  card: {
    width: '100%',
    backgroundColor: '#ffffff',
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#f3f4f6',
    padding: 16,
  },

  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  cardHeaderNarrow: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },

  badge: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    textAlign: 'center',
  },

  typeBadge: {
    backgroundColor: '#4b5563',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  typeBadgeNarrow: {
    width: '100%',
    marginTop: 4,
  },
  typeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#ffffff',
    textAlign: 'center',
  },

  userSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  avatarWrapper: {
    borderWidth: 1,
    borderColor: '#9ca3af',
    borderRadius: 9999,
    width: 42,
    height: 42,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 42,
    height: 42,
  },
  avatarPlaceholder: {
    width: 42,
    height: 42,
    backgroundColor: '#192633',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
  },
  userName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  dateText: {
    fontSize: 12,
    color: '#4e5053',
    marginTop: 2,
  },
  addressWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  addressText: {
    fontSize: 12,
    color: '#4e5053',
    flex: 1,
  },

  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  actionBtn: {
    backgroundColor: 'transparent',
    paddingVertical: 6,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
    textAlign: 'center',
  },

  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    marginHorizontal: 16,
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  emptyContainerTablet: {
    maxWidth: 600,
    alignSelf: 'center',
    width: '100%',
  },
  emptyIconWrapper: {
    width: 96,
    height: 96,
    marginBottom: 16,
    borderRadius: 48,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    marginTop: 8,
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    textAlign: 'center',
  },
  emptyText: {
    marginTop: 6,
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    maxWidth: 320,
    lineHeight: 20,
  },

  scrollTopBtnContainer: {
    position: 'absolute',
    bottom: 75,
    right: 18,
    zIndex: 100,
  },
  scrollTopBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#192633',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 6,
  },
});
