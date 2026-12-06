import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import RequestsScreen from "../requests";
import {
  findPersonalRequests,
  getScheduleData,
  acceptUserAppointment,
} from "../../../../src/constants/schedule";
import { useAuth } from "../../../../src/contexts/AuthContext";
import { useNotifications } from "../../../../src/contexts/NotificationContext";
import { queryKeys } from "../../../../src/constants/queryKeys";

jest.mock("../../../../src/constants/schedule", () => ({
  findPersonalRequests: jest.fn(), getScheduleData: jest.fn(),
  acceptUserAppointment: jest.fn(), refuseAppointment: jest.fn(),
  concludeAppointment: jest.fn(), reportAbsencePersonal: jest.fn(),
}));
jest.mock("../../../../src/contexts/AuthContext", () => ({ useAuth: jest.fn() }));
jest.mock("../../../../src/contexts/NotificationContext", () => ({ useNotifications: jest.fn() }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock("lucide-react-native", () => { const React = require("react"); return new Proxy({}, { get: () => () => { const { View } = require("react-native"); return React.createElement(View); } }); });
jest.mock("../../../../src/components/ScreenHeader", () => ({ title, subtitle, children }) => { const { View, Text } = require("react-native"); return <View><Text>{title}</Text><Text>{subtitle}</Text>{children}</View>; });
jest.mock("../../../../src/components/VoiceRecorderButton", () => () => null);
jest.mock("../../../../src/components/BottomTabBar", () => () => null);
jest.mock("../../../../src/components/FocusAwareStatusBar", () => () => null);
jest.mock("../../../../src/components/icons/ScheduleIcons", () => {
  const React = require("react");
  return new Proxy({}, { get: () => () => { const { View } = require("react-native"); return React.createElement(View); } });
});
jest.mock("../../../../src/components/modals/DateRangePickerModal", () => () => null);
jest.mock("../../../../src/components/modals/NotificationCenterModal", () => () => null);
jest.mock("../../../../src/components/modals/ConfirmModal", () => ({ visible, onConfirm }) => {
  const { Pressable, Text } = require("react-native");
  return visible ? <Pressable onPress={onConfirm}><Text>Confirmar solicitação</Text></Pressable> : null;
});
jest.mock("../../../../src/components/modals/SuccessModal", () => () => null);
jest.mock("../../../../src/components/modals/ConcludeAppointmentModal", () => () => null);
jest.mock("../../../../src/components/modals/QRCodeScannerModal", () => () => null);
jest.mock("../../../../src/components/modals/RegisterAbsenceModal", () => () => null);

const appointment = {
  agendamentoId: 7, status: "PENDENTE_PERSONAL_APROVACAO", nome: "João",
  tipoAula: "PRESENCIAL", dataInicio: "2026-10-10T10:00:00", dataFim: "2026-10-10T11:00:00",
  endereco: { cep: { logradouro: "Rua A", bairro: "Centro", localidade: "SP" }, numero: "1" },
};
let testQueryClient;
const renderScreen = () => {
  testQueryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={testQueryClient}>
      <RequestsScreen />
    </QueryClientProvider>
  );
};

describe("RequestsScreen", () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    useAuth.mockReturnValue({ roles: ["personal"] });
    useNotifications.mockReturnValue({
      unreadCount: 0,
      scheduleApprovalNotification: jest.fn(),
      scheduleCancellationNotification: jest.fn(),
      scheduleRescheduleNotification: jest.fn(),
    });
    findPersonalRequests.mockResolvedValue({ data: { content: [appointment], page: { number: 0, totalPages: 1 } } });
    getScheduleData.mockResolvedValue({ data: { totalPendente: 1, totalRespondido: 0, totalCanceladoPorMesAtual: 0 } });
    acceptUserAppointment.mockResolvedValue({});
    await renderScreen();
    await screen.findByText("João");
  });
  it("exibe solicitações e filtros no caminho feliz", async () => {
    expect(screen.getByText("Gerencie as solicitações de agendamentos")).toBeOnTheScreen();
    expect(screen.getByText("João")).toBeOnTheScreen();
  });
  it("mostra estado vazio quando API não retorna conteúdo", async () => {
    await cleanup();
    findPersonalRequests.mockResolvedValueOnce({ data: { content: [], page: { number: 0, totalPages: 0 } } });
    await renderScreen();
    expect(await screen.findByText("Nenhum agendamento encontrado")).toBeOnTheScreen();
  });
  it("permite aceitar uma solicitação", async () => {
    await fireEvent.press(await screen.findByText("Aceitar"));
    await fireEvent.press(await screen.findByText("Confirmar solicitação"));
    await waitFor(() => expect(acceptUserAppointment).toHaveBeenCalledWith(7));
  });
  it("invalida os detalhes do agendamento após aceitar a solicitação", async () => {
    const detailsKey = queryKeys.appointmentDetails(7);
    testQueryClient.setQueryDefaults(detailsKey, { gcTime: 60_000 });
    testQueryClient.setQueryData(detailsKey, appointment);

    await fireEvent.press(await screen.findByText("Aceitar"));
    await fireEvent.press(await screen.findByText("Confirmar solicitação"));

    await waitFor(() =>
      expect(testQueryClient.getQueryState(detailsKey)?.isInvalidated).toBe(true),
    );
  });
  it("aplica debounce na busca por nome sem refazer chamada de KPIs", async () => {
    const initialListCalls = findPersonalRequests.mock.calls.length;
    const initialKpiCalls = getScheduleData.mock.calls.length;
    const input = screen.getByPlaceholderText("Buscar aluno...");

    jest.useFakeTimers();
    try {
      await fireEvent.changeText(input, "J");
      await fireEvent.changeText(input, "Jo");
      await fireEvent.changeText(input, "João");

      expect(findPersonalRequests.mock.calls.length).toBe(initialListCalls);

      await act(async () => {
        jest.advanceTimersByTime(350);
      });
    } finally {
      jest.useRealTimers();
    }

    await waitFor(() => expect(findPersonalRequests.mock.calls.length).toBe(initialListCalls + 1));
    expect(getScheduleData.mock.calls.length).toBe(initialKpiCalls);
  });
});
