import React, { useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Platform,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PackageCard } from "../../../src/components/PackageCard";
import AddPackagePlan from "../../../src/components/modals/AddPackagePlan";
import TimerModal from "../../../src/components/modals/TimerModal";
import SuccessModal from "../../../src/components/modals/SuccessModal";
import ErrorModal from "../../../src/components/modals/ErrorModal";
import PagBankModal from "../../../src/components/modals/PagBankModal";
import FocusAwareStatusBar from "../../../src/components/FocusAwareStatusBar";
import VoiceRecorderButton from "../../../src/components/VoiceRecorderButton";
import { useAuth } from "../../../src/contexts/AuthContext";
import type { ProductExhibition } from "../../../src/models/products";
import {
  getProductsExhibitions,
  buyProductExhibition,
  desactivateProductExhibition,
} from "../../../src/constants/products";
import { queryKeys } from "../../../src/constants/queryKeys";

type PreparedProduct = ProductExhibition & {
  descricaoLista: string[];
};

const EMPTY_PRODUCTS: PreparedProduct[] = [];
const packageKeyExtractor = (item: PreparedProduct) => String(item.id);
const PackageSeparator = () => <View style={{ height: 20 }} />;

type ModalType =
  | "add"
  | "addAdditional"
  | "edit"
  | "editAdditional"
  | "delete"
  | "success"
  | "error"
  | "loadingPagBank"
  | null;

export default function PlansScreen() {
  const queryClient = useQueryClient();
  const { roles } = useAuth();
  const isAdmin = !!roles?.includes("admin");
  const isPersonal = !!roles?.includes("personal") && !isAdmin;

  const [activeTab, setActiveTab] = useState<"pacotes" | "adicionais">("pacotes");
  const [refreshing, setRefreshing] = useState(false);

  // Estados dos Modais
  const [openModal, setOpenModal] = useState<ModalType>(null);
  const [modalInfos, setModalInfos] = useState<{ title: string; content: string }>({
    title: "",
    content: "",
  });
  const [selectedPackageId, setSelectedPackageId] = useState<number | null>(null);

  const { data: productsData, isLoading, refetch } = useQuery({
    queryKey: queryKeys.productsExhibitions,
    queryFn: () => getProductsExhibitions(),
    select: (response: any) => {
      const list: PreparedProduct[] = (response.data || []).map((p: ProductExhibition) => ({
        ...p,
        descricaoLista: p.beneficios?.map((b) => b.valor) || [],
      }));
      return {
        pacotes: list.filter((p) => p.tipoProduto === "PACOTE" && p.status === "ATIVO"),
        adicionais: list.filter((p) => p.tipoProduto === "ADICIONAL" && p.status === "ATIVO"),
        all: list,
      };
    },
    staleTime: 2 * 60_000,
  });

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  const currentList = useMemo(
    () =>
      activeTab === "pacotes"
        ? (productsData?.pacotes ?? EMPTY_PRODUCTS)
        : (productsData?.adicionais ?? EMPTY_PRODUCTS),
    [activeTab, productsData]
  );

  // ─── AÇÕES E FLUXOS FUNCIONAIS ─────────────────────────────────────────────

  const handleBuy = useCallback(async (id: number) => {
    setOpenModal("loadingPagBank");
    try {
      await buyProductExhibition(id);
      setModalInfos({
        title: "Compra Concluída",
        content: "Seu pacote foi adquirido com sucesso!",
      });
      setOpenModal("success");
      void queryClient.invalidateQueries({ queryKey: queryKeys.productsExhibitions });
      void queryClient.invalidateQueries({ queryKey: queryKeys.overview });
    } catch {
      setModalInfos({
        title: "Erro na Compra",
        content: "Não foi possível concluir a compra do pacote. Tente novamente.",
      });
      setOpenModal("error");
    }
  }, [queryClient]);

  const handleOpenEdit = useCallback((id: number, isAdicional: boolean = false) => {
    setSelectedPackageId(id);
    setOpenModal(isAdicional ? "editAdditional" : "edit");
  }, []);

  const handleOpenDelete = useCallback((id: number) => {
    setSelectedPackageId(id);
    setOpenModal("delete");
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (selectedPackageId !== null) {
      try {
        await desactivateProductExhibition(selectedPackageId);
        setSelectedPackageId(null);
        setModalInfos({
          title: "Exclusão Concluída",
          content: "O pacote foi desativado com sucesso.",
        });
        setOpenModal("success");
        void queryClient.invalidateQueries({ queryKey: queryKeys.productsExhibitions });
      } catch {
        setModalInfos({
          title: "Erro ao excluir",
          content: "Não foi possível desativar o pacote.",
        });
        setOpenModal("error");
      }
    }
  }, [selectedPackageId, queryClient]);

  const handleCloseModal = useCallback(() => {
    setOpenModal(null);
    setSelectedPackageId(null);
  }, []);

  const selectedPackageData = useMemo(
    () => productsData?.all.find((p) => p.id === selectedPackageId),
    [productsData, selectedPackageId]
  );

  const isAdicionalTab = activeTab === "adicionais";

  const renderPackageItem = useCallback(
    ({ item: pkg }: { item: PreparedProduct }) => (
      <PackageCard
        titulo={pkg.titulo}
        subtitulo={pkg.subtitulo}
        preco={pkg.preco}
        duracaoMes={pkg.duracaoMes}
        tipoAula={pkg.tipoAula}
        quantidadeAula={pkg.quantidadeAula}
        descricao={pkg.descricaoLista}
        onClick={() => handleBuy(pkg.id!)}
        setHandleEdit={() => handleOpenEdit(pkg.id!, isAdicionalTab)}
        setHandleDelete={() => handleOpenDelete(pkg.id!)}
        isAdmin={isAdmin}
        isPersonal={isPersonal}
      />
    ),
    [handleBuy, handleOpenEdit, handleOpenDelete, isAdicionalTab, isAdmin, isPersonal]
  );

  const listEmptyComponent = useMemo(
    () =>
      isLoading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#093A5D" />
        </View>
      ) : (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>
            Nenhum {activeTab === "pacotes" ? "pacote" : "adicional"} ativo no momento.
          </Text>
        </View>
      ),
    [isLoading, activeTab]
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <FocusAwareStatusBar style="dark" />
      {/* Cabeçalho */}
      <View style={styles.headerContainer}>
        <View style={styles.headerTop}>
          <Text style={styles.screenTitle}>Pacotes e Adicionais</Text>
          {isAdmin ? (
            <TouchableOpacity
              style={styles.addBtnHeader}
              onPress={() => setOpenModal(activeTab === "pacotes" ? "add" : "addAdditional")}
              activeOpacity={0.8}
            >
              <Text style={styles.addBtnHeaderText}>+ Adicionar</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Abas */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === "pacotes" && styles.tabButtonActive]}
            onPress={() => setActiveTab("pacotes")}
          >
            <Text style={[styles.tabText, activeTab === "pacotes" && styles.tabTextActive]}>Pacotes</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === "adicionais" && styles.tabButtonActive]}
            onPress={() => setActiveTab("adicionais")}
          >
            <Text style={[styles.tabText, activeTab === "adicionais" && styles.tabTextActive]}>Adicionais</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Lista Virtualizada de Cards */}
      <FlatList
        data={isLoading ? EMPTY_PRODUCTS : currentList}
        keyExtractor={packageKeyExtractor}
        renderItem={renderPackageItem}
        ItemSeparatorComponent={PackageSeparator}
        ListEmptyComponent={listEmptyComponent}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#093A5D"]} />}
        initialNumToRender={5}
        maxToRenderPerBatch={5}
        windowSize={5}
      />

      {/* ─── INTEGRAÇÃO DOS MODAIS ───────────────────────────────────────────── */}

      {/* 1. Modal Adicionar / Editar Pacote Principal */}
      {(openModal === "add" || openModal === "edit") && (
        <AddPackagePlan
          typePackage="PACOTE"
          title={openModal === "edit" ? "Editar Pacote" : "Criar Novo Pacote"}
          isEdit={openModal === "edit"}
          packageValues={selectedPackageData}
          onClose={handleCloseModal}
          callSuccessModal={() => {
            setModalInfos({
              title: openModal === "edit" ? "Edição Concluída" : "Pacote Criado",
              content: openModal === "edit" ? "O pacote foi editado com sucesso." : "O pacote foi adicionado com sucesso.",
            });
            setOpenModal("success");
            void queryClient.invalidateQueries({ queryKey: queryKeys.productsExhibitions });
          }}
        />
      )}

      {/* 2. Modal Adicionar / Editar Adicional */}
      {(openModal === "addAdditional" || openModal === "editAdditional") && (
        <AddPackagePlan
          typePackage="ADICIONAL"
          title={openModal === "editAdditional" ? "Editar Adicional" : "Adicionar Pacote Adicional"}
          isEdit={openModal === "editAdditional"}
          packageValues={selectedPackageData}
          onClose={handleCloseModal}
          callSuccessModal={() => {
            setModalInfos({
              title: openModal === "editAdditional" ? "Edição Concluída" : "Adicional Criado",
              content: openModal === "editAdditional" ? "O adicional foi editado com sucesso." : "O adicional foi criado com sucesso.",
            });
            setOpenModal("success");
            void queryClient.invalidateQueries({ queryKey: queryKeys.productsExhibitions });
          }}
        />
      )}

      {/* 3. Modal de Confirmação de Exclusão */}
      {openModal === "delete" && (
        <TimerModal
          title="Confirmar Exclusão"
          content="Tem certeza de que deseja excluir este pacote?"
          buttonTitle="Excluir Pacote"
          closeThen={handleCloseModal}
          callSuccessModal={handleDeleteConfirm}
        />
      )}

      {/* 4. Modal de Sucesso */}
      {openModal === "success" && (
        <SuccessModal
          visible={true}
          title={modalInfos.title}
          content={modalInfos.content}
          onClose={handleCloseModal}
        />
      )}

      {/* 5. Modal de Erro */}
      {openModal === "error" && (
        <ErrorModal
          title={modalInfos.title}
          content={modalInfos.content}
          closeThen={handleCloseModal}
        />
      )}

      {/* 6. Modal de Carregamento / PagBank */}
      {openModal === "loadingPagBank" && <PagBankModal />}

      {/* Botão de gravação de áudio para agendamento com IA */}
      <VoiceRecorderButton />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#f8f9fa",
  },
  headerContainer: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 8 : 16,
    paddingBottom: 12,
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  screenTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#111827",
  },
  addBtnHeader: {
    backgroundColor: "#093A5D",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addBtnHeaderText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "600",
  },
  tabContainer: {
    flexDirection: "row",
    backgroundColor: "#f3f4f6",
    borderRadius: 8,
    padding: 4,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 6,
  },
  tabButtonActive: {
    backgroundColor: "#ffffff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  tabText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#4b5563",
  },
  tabTextActive: {
    color: "#111827",
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 100,
  },
  loadingContainer: {
    marginTop: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  cardsContainer: {
    gap: 16,
  },
  emptyContainer: {
    marginTop: 60,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontSize: 14,
    color: "#6b7280",
    textAlign: "center",
  },
});