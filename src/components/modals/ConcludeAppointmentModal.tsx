import { useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  TextInput,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import ConfirmModal from './ConfirmModal';

import {
  getMuscleGroupsByCategory,
  MUSCLE_GROUP_SEARCH_TERMS,
} from '@constants/muscleGroups';
import type { MuscleGroupKey } from '@models/trainingMetrics';

type Props = {
  visible: boolean;
  onClose: () => void;
  onSubmit: (data: { resumo: string; grupoMuscular: string[] }) => void | Promise<void>;
};

type ConclusionData = {
  resumo: string;
  grupoMuscular: string[];
};

/** Remove diacritics for accent-insensitive filtering */
function stripAccents(str: string): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export default function ConcludeAppointmentModal({ visible, onClose, onSubmit }: Props) {
  const [resumo, setResumo] = useState('');
  const [selectedMuscles, setSelectedMuscles] = useState<MuscleGroupKey[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmationVisible, setConfirmationVisible] = useState(false);
  const [pendingConclusion, setPendingConclusion] =
    useState<ConclusionData | null>(null);

  const categorizedGroups = useMemo(() => getMuscleGroupsByCategory(), []);

  const filteredCategories = useMemo(() => {
    if (!searchQuery.trim()) return categorizedGroups;

    const q = stripAccents(searchQuery.trim().toLowerCase());

    return categorizedGroups
      .map((cat) => ({
        ...cat,
        groups: cat.groups.filter((m) => {
          const labelMatch = stripAccents(m.label.toLowerCase()).includes(q);
          const rawKey = m.value.toLowerCase();
          const keyMatch = rawKey.includes(q) || rawKey.replace(/_/g, ' ').includes(q);
          const aliasMatch = MUSCLE_GROUP_SEARCH_TERMS[m.value].some((term) =>
            stripAccents(term.toLowerCase()).includes(q),
          );
          return labelMatch || keyMatch || aliasMatch;
        }),
      }))
      .filter((cat) => cat.groups.length > 0);
  }, [searchQuery, categorizedGroups]);

  function reset() {
    setResumo('');
    setSelectedMuscles([]);
    setError('');
    setLoading(false);
    setSearchQuery('');
    setConfirmationVisible(false);
    setPendingConclusion(null);
  }

  function toggleMuscle(value: MuscleGroupKey) {
    setError('');
    setSelectedMuscles((prev) =>
      prev.includes(value) ? prev.filter((m) => m !== value) : [...prev, value],
    );
  }

  function handleSubmit() {
    if (!resumo.trim()) {
      setError('O resumo é obrigatório.');
      return;
    }
    if (selectedMuscles.length === 0) {
      setError('Selecione pelo menos um grupo muscular.');
      return;
    }
    setPendingConclusion({
      resumo: resumo.trim(),
      grupoMuscular: selectedMuscles,
    });
    setConfirmationVisible(true);
  }

  async function handleConfirmSubmit() {
    if (!pendingConclusion) return;

    setLoading(true);
    try {
      await onSubmit(pendingConclusion);
      reset();
      onClose();
    } catch {
      setError('Erro ao concluir agendamento. Tente novamente.');
      setLoading(false);
    }
  }

  return (
    <>
      <Modal
        visible={visible}
        transparent
        animationType="slide"
        onRequestClose={() => { reset(); onClose(); }}
      >
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.card}>
            <Text style={styles.title}>Conclusão de Agendamento</Text>

            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Resumo */}
              <Text style={styles.label}>
                Resumo da Aula <Text style={styles.required}>*</Text>
              </Text>
              <TextInput
                style={styles.textarea}
                placeholder="Descreva brevemente como foi a aula, desempenho do aluno, etc."
                placeholderTextColor="#9ca3af"
                value={resumo}
                onChangeText={(v) => { setResumo(v); setError(''); }}
                multiline
                numberOfLines={4}
                maxLength={200}
                textAlignVertical="top"
              />
              <Text style={styles.charCount}>{resumo.length}/200</Text>

              {/* Grupos musculares */}
              <Text style={[styles.label, { marginTop: 16 }]}>
                Grupos Musculares Trabalhados
                {selectedMuscles.length > 0 ? (
                  <Text style={styles.selectedCount}>
                    {` (${selectedMuscles.length} ${selectedMuscles.length === 1 ? 'selecionado' : 'selecionados'})`}
                  </Text>
                ) : null}{' '}
                <Text style={styles.required}>*</Text>
              </Text>

              {/* Search field */}
              <TextInput
                style={styles.searchInput}
                placeholder="Buscar grupo muscular..."
                placeholderTextColor="#9ca3af"
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCorrect={false}
              />

              {filteredCategories.length === 0 ? (
                <Text style={styles.noResults}>Nenhum grupo encontrado</Text>
              ) : (
                filteredCategories.map((cat) => (
                  <View key={cat.category} style={styles.categorySection}>
                    <Text style={styles.categoryLabel}>{cat.categoryLabel}</Text>
                    <View style={styles.muscleGrid}>
                      {cat.groups.map((m) => {
                        const selected = selectedMuscles.includes(m.value);
                        return (
                          <TouchableOpacity
                            key={m.value}
                            style={[styles.muscleChip, selected && styles.muscleChipSelected]}
                            onPress={() => toggleMuscle(m.value)}
                          >
                            <Text style={[styles.muscleChipText, selected && styles.muscleChipTextSelected]}>
                              {m.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))
              )}

              {error ? <Text style={styles.error}>{error}</Text> : null}
            </ScrollView>

            {/* Buttons */}
            <View style={styles.buttons}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => { reset(); onClose(); }}
                disabled={loading}
              >
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitBtn, loading && styles.disabled]}
                onPress={handleSubmit}
                disabled={loading || confirmationVisible}
              >
                <Text style={styles.submitText}>{loading ? 'Salvando…' : 'Concluir'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <ConfirmModal
        visible={visible && confirmationVisible}
        title="Concluir agendamento"
        content="Tem certeza de que deseja concluir este agendamento?"
        confirmText="Concluir agendamento"
        confirmColor="#16A34A"
        onConfirm={handleConfirmSubmit}
        onClose={() => setConfirmationVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    maxHeight: '90%',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 16,
    textAlign: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 6,
  },
  required: {
    color: '#dc2626',
  },
  selectedCount: {
    color: '#093a5d',
    fontWeight: '700',
  },
  textarea: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: '#111827',
    minHeight: 100,
  },
  charCount: {
    fontSize: 11,
    color: '#9ca3af',
    textAlign: 'right',
    marginTop: 4,
  },
  searchInput: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#111827',
    marginBottom: 12,
  },
  noResults: {
    fontSize: 13,
    color: '#9ca3af',
    textAlign: 'center',
    marginVertical: 12,
    fontStyle: 'italic',
  },
  categorySection: {
    marginBottom: 12,
  },
  categoryLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6b7280',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  muscleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  muscleChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#f9fafb',
  },
  muscleChipSelected: {
    backgroundColor: '#093a5d',
    borderColor: '#093a5d',
  },
  muscleChipText: {
    fontSize: 13,
    color: '#374151',
    fontWeight: '500',
  },
  muscleChipTextSelected: {
    color: '#fff',
    fontWeight: '700',
  },
  error: {
    color: '#dc2626',
    fontSize: 13,
    marginTop: 10,
    textAlign: 'center',
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#374151',
  },
  submitBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 10,
    backgroundColor: '#16a34a',
    alignItems: 'center',
  },
  disabled: { opacity: 0.5 },
  submitText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
  },
});
