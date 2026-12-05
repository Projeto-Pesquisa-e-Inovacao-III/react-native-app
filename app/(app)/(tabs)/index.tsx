import React, { memo, useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import VoiceRecorderButton from "../../../src/components/VoiceRecorderButton";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../../src/contexts/AuthContext";
import { useNotifications } from "../../../src/contexts/NotificationContext";
import ScreenHeader from "../../../src/components/ScreenHeader";
import OverviewCardPackageStatus from "../../../src/components/OverviewCardPackageStatus";
import Calendar from "../../../src/components/Calendar";
import NewEvent, { type NewEventPayload } from "../../../src/components/NewEvent";
import NotificationCenterModal from "../../../src/components/modals/NotificationCenterModal";
import AiPanelModal from "../../../src/components/modals/AiPanelModal";
import QRCodeDisplayModal, { type AppointmentForQr } from "../../../src/components/modals/QRCodeDisplayModal";
import PopupModal, { type PopupAppointment } from "../../../src/components/modals/PopupModal";
import AppointmentCard from "../../../src/components/AppointmentCard";
import {
  findUserAppointments,
  appointmentAtCalendar,
  findAppointmentById,
  findPersonalRequests,
  disabledPersonalDays,
  getPersonalList,
} from "../../../src/constants/schedule";
import { getTotalByClassType } from "../../../src/constants/overview";
import { actualPlan as getActualPlan } from "../../../src/constants/products";
import { appoitmentsCount, getPersonalHours } from "../../../src/constants/personal";
import { queryKeys } from "../../../src/constants/queryKeys";
import { fetchUpcomingUnavailableDates, WEEKDAY_PT } from "../../../src/utils/availability";
import { devWarn } from "../../../src/utils/logger";
import type { AnaliseIa } from "../../../src/models/schedule";

type Role = "aluno" | "personal" | "admin";

type Plan = {
  nome: string;
  dataExpiracao: string;
};

type ClassBalance = {
  saldoPresencial: number;
  saldoFuncional: number;
  saldoResidencial: number;
};

type AppointmentItem = {
  agendamentoId: number;
  agendamentoStatus: string;
  data: string;
  datafim: string;
  personalNome: string;
  alunoNome: string;
  tipoAula: string;
  caminhoFoto?: string;
  descricao?: string;
  analiseIa?: AnaliseIa;
  endereco?: {
    logradouro?: string;
    bairro?: string;
    cidade?: string;
    uf?: string;
    numero?: string;
    complemento?: string;
    postalCode?: string;
  };
};

type CalendarEvent = {
  agendamentoId?: number;
  data: string;
  dataFim?: string;
  datafim?: string;
  status?: string;
  tipoAula?: string;
};

type DisabledDay = {
  ativo: boolean;
  diaSemana: string;
};

type PersonalSummary = {
  id: number;
};

type ApiResponse<T> = {
  data: T;
};

type OverviewNativeProps = {
  userRoles: Role[] | null;
  actualPlan?: Plan | null;
  classBalance?: ClassBalance;
  appointments?: AppointmentItem[];
  calendarEvents?: CalendarEvent[];
  disabledDays?: string[];
  pendingAppointments?: number;
  todayAppointments?: number;
  loading?: boolean;
  availableHours?: string[];
  onGoSchedule?: () => void;
  onGoPending?: () => void;
  onGoPackages?: () => void;
  onNewEvent?: (payload?: NewEventPayload) => void;
};

type ModalState = {
  visible: boolean;
  title: string;
  description: string;
};

const EMPTY_APPOINTMENTS: AppointmentItem[] = [];
const EMPTY_CALENDAR_EVENTS: CalendarEvent[] = [];
const EMPTY_STRINGS: string[] = [];

const DATE_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const HOUR_FORMATTER = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function formatDate(dateISO: string) {
  const date = new Date(dateISO);
  if (Number.isNaN(date.getTime())) return "-";
  return DATE_FORMATTER.format(date);
}

function formatHour(dateISO: string) {
  const date = new Date(dateISO);
  if (Number.isNaN(date.getTime())) return "--:--";
  return HOUR_FORMATTER.format(date);
}

function getApiList<T>(data: unknown): T[] {
  if (Array.isArray(data)) {
    return data as T[];
  }

  if (data && typeof data === "object" && "content" in data) {
    const content = (data as { content?: unknown }).content;
    if (Array.isArray(content)) {
      return content as T[];
    }
  }

  if (data && typeof data === "object" && "data" in data) {
    return getApiList((data as { data?: unknown }).data);
  }

  return [];
}

function normalizeAppointment(data: unknown): AppointmentItem | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  const item = data as Record<string, unknown>;
  const personal =
    item.personal && typeof item.personal === "object"
      ? (item.personal as { nome?: string })
      : undefined;
  const aluno =
    item.aluno && typeof item.aluno === "object"
      ? (item.aluno as { nome?: string })
      : undefined;
  const id = getNumericId(item.agendamentoId ?? item.id);
  const startDate = item.data ?? item.dataInicio;
  if (id === undefined || typeof startDate !== "string") {
    return null;
  }

  return {
    agendamentoId: id,
    agendamentoStatus: String(item.agendamentoStatus ?? item.status ?? ""),
    data: startDate,
    datafim: String(item.datafim ?? item.dataFim ?? item.dataFinal ?? item.data),
    personalNome: String(item.personalNome ?? personal?.nome ?? ""),
    alunoNome: String(item.alunoNome ?? aluno?.nome ?? ""),
    tipoAula: String(item.tipoAula ?? item.tipo ?? ""),
    caminhoFoto: typeof item.caminhoFoto === "string" ? item.caminhoFoto : undefined,
    descricao: typeof item.descricao === "string" ? item.descricao : undefined,
    analiseIa: item.analiseIa as AnaliseIa | undefined,
    endereco: (() => {
      const end = item.endereco as Record<string, unknown> | undefined;
      if (!end) return undefined;
      const cep = end.cep && typeof end.cep === 'object'
        ? (end.cep as Record<string, unknown>)
        : undefined;
      return {
        logradouro: String(cep?.logradouro ?? end.logradouro ?? ''),
        bairro: String(cep?.bairro ?? end.bairro ?? ''),
        cidade: String(cep?.localidade ?? end.localidade ?? end.cidade ?? ''),
        uf: String(cep?.uf ?? end.uf ?? ''),
        numero: String(end.numero ?? ''),
        complemento: String(end.complemento ?? ''),
        postalCode: String(cep?.id ?? cep?.cep ?? ''),
      };
    })(),
  };
}

function normalizeAppointments(data: unknown) {
  return getApiList<unknown>(data)
    .map(normalizeAppointment)
    .filter((item): item is AppointmentItem => item !== null);
}

function getNumericId(value: unknown) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

function normalizeClassBalance(data: unknown): ClassBalance {
  if (!data || typeof data !== "object") {
    return { saldoPresencial: 0, saldoFuncional: 0, saldoResidencial: 0 };
  }

  const balance = data as Partial<ClassBalance>;
  return {
    saldoPresencial: balance.saldoPresencial ?? 0,
    saldoFuncional: balance.saldoFuncional ?? 0,
    saldoResidencial: balance.saldoResidencial ?? 0,
  };
}

function normalizePlan(data: unknown): Plan | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  const plan = data as {
    nomeProduto?: string;
    nome?: string;
    dataExpiracao?: string;
    dataFim?: string;
  };

  return {
    nome: plan.nomeProduto || plan.nome || "Plano Ativo",
    dataExpiracao: plan.dataExpiracao || plan.dataFim || "",
  };
}

function getTodayDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDisabledDayNames(data: unknown) {
  return Array.from(
    new Set(
      getApiList<DisabledDay>(data)
        .filter((day) => !day.ativo)
        .map((day) => day.diaSemana.toLowerCase())
    )
  );
}

const AppointmentSeparator = () => <View style={styles.separator} />;

const AppointmentRow = memo(function AppointmentRow({
  item,
  isAluno,
  onOpenAi,
  onShowQrCode,
}: {
  item: AppointmentItem;
  isAluno: boolean;
  onOpenAi?: (item: AppointmentItem) => void;
  onShowQrCode?: (item: AppointmentItem) => void;
}) {
  const personName = isAluno ? item.personalNome : item.alunoNome;
  const addressParts = [
    item.endereco?.numero,
    item.endereco?.bairro,
    item.endereco?.cidade,
  ].filter(Boolean);
  const address =
    addressParts.length > 0
      ? addressParts.join(", ")
      : [item.endereco?.logradouro, item.endereco?.bairro, item.endereco?.cidade]
          .filter(Boolean)
          .join(", ") || "Endereço não informado";

  const time = `${formatHour(item.data)} - ${formatHour(item.datafim)}`;

  const handleOpenAiPress = useCallback(() => {
    onOpenAi?.(item);
  }, [onOpenAi, item]);

  const handleShowQrPress = useCallback(() => {
    onShowQrCode?.(item);
  }, [onShowQrCode, item]);

  return (
    <AppointmentCard
      agendamentoId={item.agendamentoId}
      status={item.agendamentoStatus}
      name={personName || "Sem nome"}
      photoUrl={item.caminhoFoto}
      date={formatDate(item.data)}
      time={time}
      type={item.tipoAula || "PRESENCIAL"}
      address={address}
      analiseIa={item.analiseIa}
      isAluno={isAluno}
      onOpenAi={item.analiseIa && onOpenAi ? handleOpenAiPress : undefined}
      onShowQrCode={onShowQrCode ? handleShowQrPress : undefined}
    />
  );
});

const appointmentKeyExtractor = (item: AppointmentItem) => String(item.agendamentoId);

export default function OverviewScreen({
  userRoles: propsUserRoles,
  actualPlan: propsActualPlan,
  classBalance: propsClassBalance,
  appointments: propsAppointments = EMPTY_APPOINTMENTS,
  calendarEvents: propsCalendarEvents = EMPTY_CALENDAR_EVENTS,
  disabledDays = EMPTY_STRINGS,
  pendingAppointments: propsPendingAppointments,
  todayAppointments: propsTodayAppointments,
  loading: propsLoading = false,
  availableHours = EMPTY_STRINGS,
  onGoPackages,
  onNewEvent,
}: Partial<OverviewNativeProps> = {}) {
  const { roles: authRoles, isAuthenticated } = useAuth();
  const userRoles = propsUserRoles ?? (authRoles as Role[] | null);
  const { unreadCount } = useNotifications();
  const queryClient = useQueryClient();
  const router = useRouter();

  const [notificationModalVisible, setNotificationModalVisible] = useState(false);
  const isAluno = userRoles ? userRoles.includes("aluno") : false;
  const [modal, setModal] = useState<ModalState>({
    visible: false,
    title: "",
    description: "",
  });
  const [selectedDate, setSelectedDate] = useState<string>();
  const [newEventVisible, setNewEventVisible] = useState(false);
  const [aiModalVisible, setAiModalVisible] = useState(false);
  const [selectedAiAppointment, setSelectedAiAppointment] = useState<AppointmentItem | null>(null);
  const [selectedQrAppointment, setSelectedQrAppointment] = useState<AppointmentForQr | null>(null);
  const [qrModalVisible, setQrModalVisible] = useState(false);
  const [popupModalVisible, setPopupModalVisible] = useState(false);
  const [popupDate, setPopupDate] = useState("");
  const [popupAppointments, setPopupAppointments] = useState<PopupAppointment[]>([]);

  const todayDate = useMemo(() => getTodayDate(), []);

  const appointmentsQuery = useQuery({
    queryKey: queryKeys.overviewAppointments,
    queryFn: () => findUserAppointments(),
    select: (response: ApiResponse<unknown>) => normalizeAppointments(response.data),
    enabled: isAuthenticated,
    staleTime: 60_000,
    retry: false,
  });

  const calendarQuery = useQuery({
    queryKey: queryKeys.overviewCalendar,
    queryFn: () => appointmentAtCalendar(),
    select: (response: ApiResponse<unknown>) => getApiList<CalendarEvent>(response.data),
    enabled: isAuthenticated,
    staleTime: 60_000,
    retry: false,
  });

  const calendarEventIds = useMemo(
    () =>
      (calendarQuery.data ?? [])
        .map((event) => event.agendamentoId)
        .filter((id): id is number => id !== undefined),
    [calendarQuery.data]
  );

  const calendarEventIdsKey = useMemo(
    () => calendarEventIds.join(","),
    [calendarEventIds]
  );

  const calendarAppointmentDetailsQuery = useQuery({
    queryKey: queryKeys.overviewCalendarDetails(calendarEventIdsKey),
    queryFn: async () => {
      const responses = await Promise.all(
        calendarEventIds.map((id) =>
          queryClient.fetchQuery({
            queryKey: queryKeys.appointmentDetails(id),
            queryFn: async () => (await findAppointmentById(id)).data,
            staleTime: 60_000,
          })
        )
      );
      return responses
        .map((response) => normalizeAppointment(response))
        .filter((item): item is AppointmentItem => item !== null);
    },
    enabled:
      isAuthenticated &&
      appointmentsQuery.isFetched &&
      (appointmentsQuery.data?.length ?? 0) === 0 &&
      calendarEventIds.length > 0,
    staleTime: 60_000,
    retry: false,
  });

  const planQuery = useQuery({
    queryKey: queryKeys.overviewActualPlan,
    queryFn: () => getActualPlan(),
    select: (response: ApiResponse<unknown>) => normalizePlan(response.data),
    enabled: isAuthenticated && isAluno && !propsActualPlan,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const classBalanceQuery = useQuery({
    queryKey: queryKeys.overviewClassBalance,
    queryFn: getTotalByClassType,
    select: (data: unknown) => normalizeClassBalance(data),
    enabled: isAuthenticated && isAluno && !propsClassBalance,
    staleTime: 60_000,
    retry: false,
  });

  const todayAppointmentsQuery = useQuery({
    queryKey: queryKeys.overviewTodayAppointments(todayDate),
    queryFn: () => appoitmentsCount({ status: "APROVADO", data: todayDate }),
    select: (response: ApiResponse<number>) => {
      const val = response?.data;
      return typeof val === "number" ? val : Number(val) || 0;
    },
    enabled: isAuthenticated && !isAluno,
    staleTime: 60_000,
    retry: false,
  });

  const pendingAppointmentsQuery = useQuery({
    queryKey: queryKeys.overviewPendingAppointments,
    queryFn: () => appoitmentsCount({ status: "PENDENTE_PERSONAL_APROVACAO" }),
    select: (response: ApiResponse<number>) => {
      const val = response?.data;
      return typeof val === "number" ? val : Number(val) || 0;
    },
    enabled: isAuthenticated && !isAluno,
    staleTime: 60_000,
    retry: false,
  });

  const personalQuery = useQuery({
    queryKey: queryKeys.personalList(isAluno),
    queryFn: getPersonalList,
    select: (response: ApiResponse<unknown>) => {
      return getNumericId(
        getApiList<PersonalSummary>(response.data)[0]?.id
      );
    },
    enabled: isAuthenticated && isAluno,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const disabledDaysQuery = useQuery({
    queryKey: queryKeys.disabledDays(personalQuery.data),
    queryFn: () => disabledPersonalDays(personalQuery.data!),
    select: (response: ApiResponse<unknown>) =>
      getDisabledDayNames(response.data),
    enabled: isAuthenticated && isAluno && personalQuery.data !== undefined,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const displayedAppointments = useMemo(
    () =>
      propsAppointments.length
        ? propsAppointments
        : appointmentsQuery.data?.length
          ? appointmentsQuery.data
          : calendarAppointmentDetailsQuery.data ?? EMPTY_APPOINTMENTS,
    [propsAppointments, appointmentsQuery.data, calendarAppointmentDetailsQuery.data]
  );
  // Usa SEMPRE o endpoint /agendamentos/calendario como fonte dos marcadores do
  // calendário (dots). Esse endpoint é controlado pelo backend e devolve apenas
  // os agendamentos que devem aparecer no calendário — sem histórico completo.
  const displayedCalendarEvents = useMemo(() => {
    if (propsCalendarEvents.length > 0) {
      return propsCalendarEvents;
    }

    const source: CalendarEvent[] = calendarQuery.data ?? EMPTY_CALENDAR_EVENTS;

    const seen = new Set<number>();
    return source.filter((ev) => {
      if (ev.agendamentoId !== undefined && ev.agendamentoId !== null) {
        if (seen.has(ev.agendamentoId)) return false;
        seen.add(ev.agendamentoId);
      }
      return true;
    });
  }, [propsCalendarEvents, calendarQuery.data]);
  const actualPlan = propsActualPlan ?? planQuery.data ?? null;
  const classBalance = propsClassBalance ?? classBalanceQuery.data;
  const todayAppointments =
    propsTodayAppointments ?? todayAppointmentsQuery.data ?? 0;
  const pendingAppointments =
    propsPendingAppointments ?? pendingAppointmentsQuery.data ?? 0;
  const isTodayLoading =
    propsTodayAppointments === undefined && todayAppointmentsQuery.isLoading;
  const isPendingLoading =
    propsPendingAppointments === undefined && pendingAppointmentsQuery.isLoading;
  const calendarDisabledDays = useMemo(
    () => (disabledDays.length ? disabledDays : disabledDaysQuery.data ?? EMPTY_STRINGS),
    [disabledDays, disabledDaysQuery.data]
  );

  const disabledDaysKey = useMemo(
    () => [...calendarDisabledDays].sort().join(","),
    [calendarDisabledDays]
  );

  // Checa disponibilidade dos próximos 14 dias (cacheado via React Query e compartilhado com Schedule)
  const upcomingAvailabilityQuery = useQuery({
    queryKey: queryKeys.upcomingAvailability(personalQuery.data, disabledDaysKey),
    queryFn: () => fetchUpcomingUnavailableDates(personalQuery.data!, calendarDisabledDays),
    enabled:
      isAuthenticated &&
      isAluno &&
      personalQuery.data !== undefined &&
      (disabledDays.length > 0 || disabledDaysQuery.isFetched),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const unavailableDates = upcomingAvailabilityQuery.data ?? EMPTY_STRINGS;
  const loading =
    propsLoading ||
    appointmentsQuery.isLoading ||
    calendarQuery.isLoading ||
    calendarAppointmentDetailsQuery.isLoading ||
    (isAluno
      ? planQuery.isLoading || classBalanceQuery.isLoading
      : todayAppointmentsQuery.isLoading || pendingAppointmentsQuery.isLoading);

  const handleOpenQr = useCallback((item: AppointmentItem) => {
    const address = [
      item.endereco?.logradouro,
      item.endereco?.numero,
      item.endereco?.complemento,
      item.endereco?.bairro,
      item.endereco?.cidade,
    ].filter(Boolean).join(", ");
    setSelectedQrAppointment({
      id: item.agendamentoId,
      name: item.personalNome || "Personal Trainer",
      type: item.tipoAula,
      start: item.data,
      end: item.datafim,
      address: address || "Local a combinar",
    });
    setQrModalVisible(true);
  }, []);
  const headerTitle = isAluno ? "Meu painel" : "Painel de agendamentos";
  const headerSubtitle = isAluno
    ? "Acompanhe seu plano e saldo disponível"
    : "Gerencie as aulas do dia e solicitações pendentes";

  const handleOpenAi = useCallback((item: AppointmentItem) => {
    setSelectedAiAppointment(item);
    setAiModalVisible(true);
  }, []);

  const openError = useCallback((title: string, description: string) => {
    setModal({ visible: true, title, description });
  }, []);

  const handleCalendarDayPress = useCallback(async (date: string) => {
    setSelectedDate(date);

    // 1. Busca agendamentos do dia em displayedAppointments
    let dayAppointments = displayedAppointments.filter(
      (appointment) => appointment.data?.split("T")[0] === date
    );

    // 2. Se não encontrou em displayedAppointments, verifica se há eventos no calendário (dots)
    const calendarEventsForDay = (calendarQuery.data ?? EMPTY_CALENDAR_EVENTS).filter(
      (ev: CalendarEvent) => ev.data?.split("T")[0] === date
    );

    // 3. Se há eventos no calendário para este dia, busca detalhes completos via React Query cache
    if (dayAppointments.length === 0 && calendarEventsForDay.length > 0) {
      const ids = calendarEventsForDay
        .map((ev) => ev.agendamentoId)
        .filter((id): id is number => id !== undefined);

      if (ids.length > 0) {
        try {
          const responses = await Promise.all(
            ids.map(async (id) => {
              try {
                const res = await queryClient.fetchQuery({
                  queryKey: queryKeys.appointmentDetails(id),
                  queryFn: async () => (await findAppointmentById(id)).data,
                  staleTime: 60_000,
                });
                return normalizeAppointment(res);
              } catch {
                return null;
              }
            })
          );
          const valid = responses.filter(
            (item): item is AppointmentItem => item !== null
          );
          if (valid.length > 0) {
            dayAppointments = valid;
          }
        } catch (e) {
          devWarn("Erro ao buscar detalhes dos agendamentos do dia:", e);
        }
      }

      // Fallback: se findAppointmentById não retornou dados completos, usa os dados do dot do calendário
      if (dayAppointments.length === 0) {
        dayAppointments = calendarEventsForDay.map((ev) => ({
          agendamentoId: ev.agendamentoId ?? 0,
          agendamentoStatus: ev.status ?? "APROVADO",
          data: ev.data,
          datafim: ev.dataFim ?? ev.datafim ?? ev.data,
          personalNome: "Personal Trainer",
          alunoNome: "Aluno",
          tipoAula: ev.tipoAula ?? "Presencial",
        }));
      }
    }

    // 4. Se for usuário Personal/Admin e ainda não encontrou agendamentos, tenta findPersonalRequests para a data
    if (dayAppointments.length === 0 && !isAluno) {
      try {
        const startOfDayStr = `${date}T00:00:00`;
        const endOfDayStr = `${date}T23:59:59`;
        const res = await queryClient.fetchQuery({
          queryKey: ["overview", "dayRequests", date],
          queryFn: () => findPersonalRequests(0, "10", startOfDayStr, endOfDayStr),
          staleTime: 60_000,
        });
        const content = res?.data?.content || res?.data || [];
        if (Array.isArray(content) && content.length > 0) {
          const mapped = content
            .map(normalizeAppointment)
            .filter((item): item is AppointmentItem => item !== null);
          if (mapped.length > 0) {
            dayAppointments = mapped;
          }
        }
      } catch (err) {
        devWarn("Erro ao buscar solicitações do personal para a data:", err);
      }
    }

    // 5. Se após todas as tentativas NÃO houver agendamentos para este dia:
    if (dayAppointments.length === 0) {
      if (!isAluno) {
        setPopupDate(date);
        setPopupAppointments([]);
        setPopupModalVisible(true);
        return;
      }

      // Aluno tentando marcar em dia sem agendamento:
      const parts = date.split("-").map(Number);
      if (parts.length === 3) {
        const clickedDateStart = new Date(parts[0], parts[1] - 1, parts[2]);
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        if (clickedDateStart.getTime() <= todayStart.getTime()) {
          openError(
            "Antecedência mínima",
            "Aulas só podem ser agendadas com pelo menos 24 horas de antecedência. Selecione uma data a partir de amanhã."
          );
          return;
        }

        const weekday = WEEKDAY_PT[clickedDateStart.getDay()];
        if (calendarDisabledDays.includes(weekday)) {
          openError(
            "Personal indisponível",
            "O personal não atende neste dia da semana. Selecione outro dia disponível no calendário."
          );
          return;
        }
      }

      if (!actualPlan) {
        openError("Erro", "Você precisa ter um plano ativo para agendar uma aula.");
        return;
      }

      const hasBalance =
        (classBalance?.saldoPresencial ?? 0) > 0 ||
        (classBalance?.saldoFuncional ?? 0) > 0 ||
        (classBalance?.saldoResidencial ?? 0) > 0;

      if (!hasBalance) {
        openError(
          "Aulas indisponíveis",
          "Você não possui aulas disponíveis para agendamento. Adquira um pacote ou plano para prosseguir."
        );
        return;
      }

      if (personalQuery.data) {
        getPersonalHours(personalQuery.data, date, "PRESENCIAL")
          .then((res) => {
            const hours = res.data;
            if (!Array.isArray(hours) || hours.length === 0) {
              openError(
                "Sem disponibilidade",
                "O personal não possui horários disponíveis para esta data. Selecione outro dia no calendário."
              );
              return;
            }
            setSelectedDate(date);
            setNewEventVisible(true);
          })
          .catch(() => {
            setSelectedDate(date);
            setNewEventVisible(true);
          });
        return;
      }

      setSelectedDate(date);
      setNewEventVisible(true);
      return;
    }

    // 6. Se o dia possuir agendamentos, abre o PopupModal com os detalhes oficiais
    const mappedAppointments: PopupAppointment[] = dayAppointments.map(
      (appointment) => {
        const personName =
          (isAluno ? appointment.personalNome : appointment.alunoNome) ||
          (isAluno ? "Personal Trainer" : "Aluno");
        const addr = [
          appointment.endereco?.logradouro,
          appointment.endereco?.numero,
          appointment.endereco?.complemento,
          appointment.endereco?.bairro,
          appointment.endereco?.cidade,
        ]
          .filter(Boolean)
          .join(", ") || "Local a combinar";

        return {
          id: appointment.agendamentoId,
          agendamentoId: appointment.agendamentoId,
          name: personName,
          type: appointment.tipoAula || "Personal",
          start: appointment.data,
          end: appointment.datafim || appointment.data,
          address: addr,
          status: appointment.agendamentoStatus,
          photoUrl: appointment.caminhoFoto,
        };
      }
    );

    setPopupDate(date);
    setPopupAppointments(mappedAppointments);
    setPopupModalVisible(true);
  }, [
    displayedAppointments,
    calendarQuery.data,
    queryClient,
    isAluno,
    calendarDisabledDays,
    actualPlan,
    classBalance,
    personalQuery.data,
    openError,
  ]);

  function handleModalAction() {
    setModal((previous) => ({ ...previous, visible: false }));
  }

  const handleNewEvent = useCallback(() => {
    if (!isAluno) {
      onNewEvent?.();
      return;
    }

    if (!actualPlan) {
      openError("Erro", "Você precisa ter um plano ativo para agendar uma aula.");
      return;
    }

    const hasBalance =
      (classBalance?.saldoPresencial ?? 0) > 0 ||
      (classBalance?.saldoFuncional ?? 0) > 0 ||
      (classBalance?.saldoResidencial ?? 0) > 0;

    if (!hasBalance) {
      openError(
        "Saldo insuficiente",
        "Você não possui saldo de aulas disponível para agendamento. Adquira um plano ou contate seu personal."
      );
      return;
    }

    setSelectedDate(undefined);
    setNewEventVisible(true);
  }, [isAluno, onNewEvent, actualPlan, classBalance, openError]);

  const handleScheduleSubmit = useCallback(
    (payload: NewEventPayload) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview });
      onNewEvent?.(payload);
    },
    [queryClient, onNewEvent]
  );

  const renderAppointmentItem = useCallback(
    ({ item }: { item: AppointmentItem }) => (
      <View style={styles.appointmentItemWrapper}>
        <AppointmentRow
          item={item}
          isAluno={isAluno}
          onOpenAi={handleOpenAi}
          onShowQrCode={handleOpenQr}
        />
      </View>
    ),
    [isAluno, handleOpenAi, handleOpenQr]
  );

  const listHeaderComponent = useMemo(
    () => (
      <View style={styles.headerContent}>
        {isAluno ? (
          <OverviewCardPackageStatus
            actualPlan={actualPlan}
            onPackages={onGoPackages}
          />
        ) : null}

        <Calendar
          selectedDate={selectedDate}
          calendarEvents={displayedCalendarEvents}
          disabledDays={calendarDisabledDays}
          disabledDates={unavailableDates}
          onDayPress={handleCalendarDayPress}
        />

        <View style={styles.sectionCardHeader}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Agendamentos</Text>
            {isAluno ? (
              <Pressable style={styles.primaryButton} onPress={handleNewEvent}>
                <Text style={styles.primaryButtonText}>+ Novo agendamento</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    ),
    [
      isAluno,
      actualPlan,
      onGoPackages,
      selectedDate,
      displayedCalendarEvents,
      calendarDisabledDays,
      unavailableDates,
      handleCalendarDayPress,
      handleNewEvent,
    ]
  );

  const listEmptyComponent = useMemo(
    () => (
      <View style={styles.emptyCardBody}>
        {loading ? (
          <ActivityIndicator size="small" color="#0f567f" style={{ marginVertical: 14 }} />
        ) : (
          <Text style={styles.emptyText}>Nenhum agendamento encontrado.</Text>
        )}
      </View>
    ),
    [loading]
  );

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={headerTitle}
        subtitle={headerSubtitle}
        unreadCount={unreadCount}
        onBellPress={() => setNotificationModalVisible(true)}
      >
        {isAluno ? (
          <View style={styles.headerStatsRow}>
            <View style={styles.headerStatCard}>
              <Text style={styles.headerStatValue}>
                {classBalance?.saldoPresencial ?? 0}
              </Text>
              <Text style={styles.headerStatLabel}>Presencial</Text>
            </View>
            <View style={styles.headerStatCard}>
              <Text style={styles.headerStatValue}>
                {classBalance?.saldoFuncional ?? 0}
              </Text>
              <Text style={styles.headerStatLabel}>Funcional</Text>
            </View>
            <View style={styles.headerStatCard}>
              <Text style={styles.headerStatValue}>
                {classBalance?.saldoResidencial ?? 0}
              </Text>
              <Text style={styles.headerStatLabel}>Residencial</Text>
            </View>
          </View>
        ) : (
          <View style={styles.headerStatsRow}>
            <View style={styles.headerStatCard}>
              {isTodayLoading ? (
                <ActivityIndicator size="small" color="#0f567f" style={styles.kpiLoader} />
              ) : (
                <Text style={styles.headerStatValue}>{todayAppointments}</Text>
              )}
              <Text style={styles.headerStatLabel}>Hoje</Text>
            </View>
            <View style={styles.headerStatCard}>
              {isPendingLoading ? (
                <ActivityIndicator size="small" color="#0f567f" style={styles.kpiLoader} />
              ) : (
                <Text style={styles.headerStatValue}>{pendingAppointments}</Text>
              )}
              <Text style={styles.headerStatLabel}>Pendentes</Text>
            </View>
          </View>
        )}
      </ScreenHeader>

      <FlatList
        data={loading ? EMPTY_APPOINTMENTS : displayedAppointments}
        keyExtractor={appointmentKeyExtractor}
        renderItem={renderAppointmentItem}
        ListHeaderComponent={listHeaderComponent}
        ListEmptyComponent={listEmptyComponent}
        ItemSeparatorComponent={AppointmentSeparator}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={5}
      />

      {/* Modal de detalhes simples de agendamento */}
      {modal.visible && (
        <Modal
          transparent
          animationType="fade"
          visible={modal.visible}
          onRequestClose={() => setModal((prev) => ({ ...prev, visible: false }))}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>{modal.title}</Text>
              <Text style={styles.modalDescription}>{modal.description}</Text>
              <Pressable style={styles.modalButton} onPress={handleModalAction}>
                <Text style={styles.modalButtonText}>Fechar</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}

      {/* Modal de Agendamento com API integrada - apenas para visão de aluno */}
      {isAluno && newEventVisible && (
        <NewEvent
          visible={newEventVisible}
          initialDate={selectedDate}
          availableHours={availableHours}
          onClose={() => setNewEventVisible(false)}
          onSubmit={handleScheduleSubmit}
        />
      )}

      {/* PopupModal para visualização de agendamentos do dia */}
      {popupModalVisible && (
        <PopupModal
          visible={popupModalVisible}
          date={popupDate}
          appointments={popupAppointments}
          canCreateNewEvent={isAluno}
          onClose={() => setPopupModalVisible(false)}
          onViewDetails={(item) => {
            setPopupModalVisible(false);
            router.push({
              pathname: "/(app)/(tabs)/schedule-details",
              params: {
                id: String(item.agendamentoId ?? item.id),
                returnTo: "home",
              },
            });
          }}
          onNewEvent={() => {
            setSelectedDate(popupDate);
            setNewEventVisible(true);
          }}
          onShowQrCode={(item) => {
            setSelectedQrAppointment({
              id: item.agendamentoId ?? item.id,
              name: item.name,
              type: item.type,
              start: item.start,
              end: item.end,
              address: item.address,
            });
            setPopupModalVisible(false);
            setQrModalVisible(true);
          }}
        />
      )}

      {/* Modal da Central de Notificações */}
      {notificationModalVisible && (
        <NotificationCenterModal
          visible={notificationModalVisible}
          onClose={() => setNotificationModalVisible(false)}
        />
      )}

      {/* Modal de Dica do Treinador IA */}
      {aiModalVisible && (
        <AiPanelModal
          visible={aiModalVisible}
          onClose={() => {
            setAiModalVisible(false);
            setSelectedAiAppointment(null);
          }}
          analiseIa={selectedAiAppointment?.analiseIa}
          note={selectedAiAppointment?.descricao}
          studentName={selectedAiAppointment?.alunoNome}
        />
      )}

      {/* Modal de QR Code para validação do treino pelo personal */}
      {qrModalVisible && (
        <QRCodeDisplayModal
          visible={qrModalVisible}
          appointment={selectedQrAppointment}
          onClose={() => {
            setQrModalVisible(false);
            setSelectedQrAppointment(null);
          }}
        />
      )}

      {/* Botão de gravação de áudio para agendamento com IA */}
      <VoiceRecorderButton />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#e8eef4",
  },
  content: {
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 120,
  },
  headerContent: {
    gap: 14,
    marginBottom: 10,
  },
  sectionCardHeader: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 14,
    shadowColor: "#001f33",
    shadowOpacity: 0.09,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  appointmentItemWrapper: {
    width: "100%",
  },
  emptyCardBody: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 14,
  },
  headerStatsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 12,
  },
  headerStatCard: {
    flex: 1,
    backgroundColor: "#ffffff",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  headerStatValue: {
    color: "#192633",
    fontSize: 22,
    fontWeight: "800",
  },
  headerStatLabel: {
    color: "#58667a",
    fontSize: 12,
    fontWeight: "600",
  },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
    width: "100%",
  },
  headerRightActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sparklesButton: {
    padding: 4,
    borderRadius: 8,
    backgroundColor: "#e0f2fe",
  },
  primaryButton: {
    backgroundColor: "#0f567f",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  primaryButtonText: {
    color: "#ffffff",
    fontWeight: "700",
    fontSize: 13,
  },
  appointmentCard: {
    backgroundColor: "#f7fbff",
    borderColor: "#d8e8f4",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    width: "100%",
    alignSelf: "stretch",
  },
  status: {
    fontSize: 12,
    color: "#3b6078",
    fontWeight: "700",
  },
  typeBadge: {
    fontSize: 11,
    color: "#0f567f",
    backgroundColor: "#e5f3fc",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: "hidden",
  },
  appointmentName: {
    marginTop: 6,
    marginBottom: 4,
    fontSize: 16,
    fontWeight: "700",
    color: "#173a52",
  },
  appointmentMeta: {
    color: "#4f6d80",
    fontSize: 13,
    marginBottom: 2,
  },
  aiHintBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#eff8ff",
    borderWidth: 1,
    borderColor: "#bee3f8",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 8,
  },
  aiHintBannerText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#0f567f",
  },
  separator: {
    height: 10,
  },
  emptyText: {
    color: "#4d6b80",
    textAlign: "center",
    paddingVertical: 14,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 14,
    shadowColor: "#001f33",
    shadowOpacity: 0.09,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
    gap: 10,
    width: "100%",
    alignSelf: "stretch",
  },
  appointmentList: {
    width: "100%",
    alignSelf: "stretch",
  },
  appointmentListContent: {
    width: "100%",
  },
  kpiLoader: {
    height: 27,
    alignSelf: "flex-start",
    justifyContent: "center",
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#173a52",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.35)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: "#ffffff",
    borderRadius: 14,
    padding: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#18384f",
    marginBottom: 8,
  },
  modalDescription: {
    color: "#3f6077",
    lineHeight: 21,
    marginBottom: 14,
  },
  modalButton: {
    alignSelf: "flex-end",
    backgroundColor: "#0f567f",
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 14,
  },
  modalButtonText: {
    color: "#ffffff",
    fontWeight: "700",
  },
  qrCodeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
    backgroundColor: "#EEF4FF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  qrCodeButtonHighlight: {
    backgroundColor: "#0f567f",
    borderColor: "#0f567f",
  },
  qrCodeButtonText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0f567f",
  },
  qrCodeButtonTextHighlight: {
    color: "#FFFFFF",
  },
});