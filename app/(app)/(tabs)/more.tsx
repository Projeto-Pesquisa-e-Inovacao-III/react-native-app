import React, { memo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import {
  Banknote,
  Boxes,
  Clock,
  History as HistoryIcon,
  IdCard,
  LogOut,
  MapPin,
  User,
  ChevronRight,
  Calendar,
  Bell,
  ChartLine,
} from "lucide-react-native";
import { useAuth } from "../../../src/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { findUserData } from "../../../src/constants/user";
import { queryKeys } from "../../../src/constants/queryKeys";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import NotificationCenterModal from "../../../src/components/modals/NotificationCenterModal";
import UserAvatar from "../../../src/components/UserAvatar";
import FocusAwareStatusBar from "../../../src/components/FocusAwareStatusBar";
import VoiceRecorderButton from "../../../src/components/VoiceRecorderButton";

const OptionItem = memo(function OptionItem({
  icon,
  title,
  onClick,
  danger,
  isLast,
}: {
  icon: React.ReactNode;
  title: string;
  onClick: () => void;
  danger?: boolean;
  isLast?: boolean;
}) {
  return (
    <TouchableOpacity
      style={[styles.optionItem, isLast && styles.optionItemLast]}
      onPress={onClick}
      activeOpacity={0.7}
    >
      <View style={styles.optionContent}>
        <View style={styles.optionIconContainer}>{icon}</View>
        <Text style={[styles.optionTitle, danger && styles.dangerOptionTitle]}>
          {title}
        </Text>
      </View>
      {!danger && <ChevronRight color="#9CA3AF" size={20} />}
    </TouchableOpacity>
  );
});

export default function MoreRoute() {
  const router = useRouter();
  const { roles, logout } = useAuth();
  const insets = useSafeAreaInsets();
  const [isNotificationModalOpen, setIsNotificationModalOpen] =
    React.useState(false);

  const { data: userData } = useQuery({
    queryKey: queryKeys.currentUser,
    queryFn: async () => {
      const response = await findUserData();
      return response.data;
    },
    staleTime: 2 * 60_000,
    retry: false,
  });

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        <FocusAwareStatusBar style="light" />
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 40) }]}>
          <View style={styles.profileInfo}>
            <View style={styles.avatarWrapper}>
              <UserAvatar
                userName={userData?.nome}
                foto={userData?.caminhoFoto}
                size={136}
              />
            </View>
            <View style={styles.userDetails}>
              <Text style={styles.userName}>{userData?.nome || "Usuário"}</Text>
              <Text style={styles.userRole}>
                {roles?.includes("admin")
                  ? "Administrador"
                  : roles?.includes("personal")
                    ? "Personal Trainer"
                    : "Aluno"}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.content}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Minha Conta</Text>
            <View style={styles.card}>
              <OptionItem
                icon={<IdCard size={22} color="#192633" />}
                title="Suas informações"
                onClick={() => router.push("/(app)/(edit-user)/edit-user")}
                isLast={false}
              />
              {roles?.includes("aluno") && (
                <OptionItem
                  icon={<MapPin size={22} color="#192633" />}
                  title="Endereços"
                  onClick={() => router.push("/(app)/(tabs)/addresses")}
                  isLast={false}
                />
              )}
              <OptionItem
                icon={<Bell size={22} color="#192633" />}
                title="Notificações"
                onClick={() => setIsNotificationModalOpen(true)}
                isLast={true}
              />
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Ações e Configurações</Text>
            <View style={styles.card}>
              {roles?.includes("aluno") && (
                <>
                  <OptionItem
                    icon={<Banknote size={22} color="#192633" />}
                    title="Histórico de compras"
                    onClick={() => router.push("/(app)/(tabs)/plans-history")}
                  />
                  <OptionItem
                    icon={<HistoryIcon size={22} color="#192633" />}
                    title="Histórico de agendamentos"
                    onClick={() =>
                      router.push("/(app)/(tabs)/schedule-history")
                    }
                    isLast={true}
                  />
                </>
              )}

              {/* personal não admin */}
              {roles?.includes("personal") && !roles?.includes("admin") && (
                <>
                  <OptionItem
                    icon={<Clock size={22} color="#192633" />}
                    title="Ajustar disponibilidade"
                    onClick={() =>
                      router.push("/(app)/(tabs)/set-availability")
                    }
                    isLast={true}
                  />
                </>
              )}

              {/* personal e admin */}
              {roles?.includes("personal") && roles?.includes("admin") && (
                <>
                  <OptionItem
                    icon={<ChartLine size={22} color="#192633" />}
                    title="Dashboard"
                    onClick={() => router.push("/(app)/(tabs)/dashboard")}
                  />
                  <OptionItem
                    icon={<Calendar size={22} color="#192633" />}
                    title="Agenda"
                    onClick={() =>
                      router.push("/(app)/(tabs)/personal-schedule")
                    }
                  />
                  <OptionItem
                    icon={<Boxes size={22} color="#192633" />}
                    title="Pacotes"
                    onClick={() => router.push("/(app)/(tabs)/plans")}
                  />
                  <OptionItem
                    icon={<Clock size={22} color="#192633" />}
                    title="Ajustar disponibilidade"
                    onClick={() =>
                      router.push("/(app)/(tabs)/set-availability")
                    }
                  />
                  <OptionItem
                    icon={<User size={22} color="#192633" />}
                    title="Criar personal"
                    onClick={() => router.push("/(app)/(tabs)/create-personal")}
                    isLast={true}
                  />
                </>
              )}

              {/* apenas admin */}
              {roles?.includes("admin") && !roles?.includes("personal") && (
                <>
                  <OptionItem
                    icon={<Boxes size={22} color="#192633" />}
                    title="Pacotes"
                    onClick={() => router.push("/(app)/(tabs)/plans")}
                  />
                  <OptionItem
                    icon={<User size={22} color="#192633" />}
                    title="Criar personal"
                    onClick={() => router.push("/(app)/(tabs)/create-personal")}
                    isLast={true}
                  />
                </>
              )}
            </View>
          </View>

          <View style={styles.section}>
            <View style={styles.card}>
              <OptionItem
                icon={<LogOut size={22} color="#EF4444" />}
                title="Sair"
                onClick={() => logout()}
                danger={true}
                isLast={true}
              />
            </View>
          </View>
        </View>

        {isNotificationModalOpen && (
          <NotificationCenterModal
            visible={isNotificationModalOpen}
            onClose={() => setIsNotificationModalOpen(false)}
          />
        )}
      </ScrollView>

      {/* Botão de gravação de áudio para agendamento com IA */}
      <VoiceRecorderButton />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#F3F4F6",
  },
  container: {
    flex: 1,
    backgroundColor: "#F3F4F6",
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    alignItems: "center",
    backgroundColor: "#192633", // var(--indigo) from web
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
    marginBottom: 24,
  },
  profileInfo: {
    alignItems: "center",
    marginTop: 10,
  },
  avatarWrapper: {
    borderRadius: 72,
    borderWidth: 4,
    borderColor: "#ffffff",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 15,
    elevation: 5,
  },
  userDetails: {
    alignItems: "center",
    marginTop: 12,
  },
  userName: {
    color: "#ffffff",
    fontSize: 22,
    fontWeight: "600",
    lineHeight: 26,
  },
  userRole: {
    color: "#E0E7FF", // var(--carol-light) equivalent
    fontSize: 14,
    fontWeight: "400",
    marginTop: 4,
    textTransform: "capitalize",
  },
  content: {
    paddingHorizontal: 16,
    gap: 24,
  },
  section: {
    gap: 8,
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#6B7280",
    paddingLeft: 8,
    textTransform: "uppercase",
    letterSpacing: 0.7,
  },
  card: {
    backgroundColor: "#ffffff",
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },
  optionItem: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    backgroundColor: "transparent",
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  optionItemLast: {
    borderBottomWidth: 0,
  },
  optionContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  optionIconContainer: {
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: "500",
    color: "#1F2937",
  },
  dangerOptionTitle: {
    color: "#EF4444",
  },
});
