import type { MuscleGroupKey } from '../models/trainingMetrics';

// ─── Category types ──────────────────────────────────────────────────
export type MuscleGroupCategory =
  | 'PEITO_E_COSTAS'
  | 'OMBROS_E_PESCOCO'
  | 'BRACOS'
  | 'CORE'
  | 'PERNAS_E_GLUTEOS';

export const MUSCLE_GROUP_CATEGORY_LABELS: Record<MuscleGroupCategory, string> = {
  PEITO_E_COSTAS: 'Peito e Costas',
  OMBROS_E_PESCOCO: 'Ombros e Pescoço',
  BRACOS: 'Braços',
  CORE: 'Core',
  PERNAS_E_GLUTEOS: 'Pernas e Glúteos',
};

// ─── 30 Muscle Groups: Labels PT-BR ─────────────────────────────────
export const MUSCLE_GROUP_LABELS: Record<MuscleGroupKey, string> = {
  ABDOMINALS: 'Abdominais',
  ABDUCTORS: 'Abdutores',
  ADDUCTORS: 'Adutores',
  ANKLE_STABILIZERS: 'Estabilizadores do tornozelo',
  BICEPS: 'Bíceps',
  BRACHIALIS: 'Braquial',
  CALVES: 'Panturrilha',
  DELTOIDS: 'Deltoides',
  GLUTES: 'Glúteos',
  GRIP_MUSCLES: 'Músculos de pegada',
  HAMSTRINGS: 'Posterior de coxa',
  HIP_FLEXORS: 'Flexores do quadril',
  LATISSIMUS_DORSI: 'Grande dorsal',
  LEVATOR_SCAPULAE: 'Levantador da escápula',
  LOWER_ABS: 'Abdômen inferior',
  LOWER_BACK: 'Lombar',
  OBLIQUES: 'Oblíquos',
  PECTORALS: 'Peitoral',
  QUADRICEPS: 'Quadríceps',
  REAR_DELTOIDS: 'Deltoide posterior',
  RHOMBOIDS: 'Romboides',
  ROTATOR_CUFF: 'Manguito rotador',
  SERRATUS_ANTERIOR: 'Serrátil anterior',
  SOLEUS: 'Sóleo',
  STERNOCLEIDOMASTOID: 'Esternocleidomastoideo',
  TRAPEZIUS: 'Trapézio',
  TRICEPS: 'Tríceps',
  UPPER_CHEST: 'Peitoral superior',
  WRIST_EXTENSORS: 'Extensores do punho',
  WRIST_FLEXORS: 'Flexores do punho',
};

// ─── English & PT-BR search aliases ──────────────────────────────────
export const MUSCLE_GROUP_SEARCH_TERMS: Record<MuscleGroupKey, string[]> = {
  ABDOMINALS: ['abs', 'core', 'abdomen'],
  ABDUCTORS: ['abductors', 'hip abductors'],
  ADDUCTORS: ['adductors', 'inner thigh'],
  ANKLE_STABILIZERS: ['ankles', 'ankle'],
  BICEPS: ['biceps', 'arms'],
  BRACHIALIS: ['brachialis', 'arms'],
  CALVES: ['calves', 'calf', 'legs'],
  DELTOIDS: ['delts', 'shoulders', 'ombros'],
  GLUTES: ['glutes', 'gluteal'],
  GRIP_MUSCLES: ['grip', 'forearm', 'hands', 'antebraco'],
  HAMSTRINGS: ['hamstrings', 'hamstring', 'legs'],
  HIP_FLEXORS: ['hip flexors', 'iliopsoas'],
  LATISSIMUS_DORSI: ['lats', 'latissimus', 'back', 'costas'],
  LEVATOR_SCAPULAE: ['levator scapulae', 'neck', 'traps'],
  LOWER_ABS: ['abs', 'core', 'abdomen'],
  LOWER_BACK: ['lower back', 'back', 'costas', 'erectors'],
  OBLIQUES: ['obliques', 'core', 'abs'],
  PECTORALS: ['chest', 'pecs', 'peito'],
  QUADRICEPS: ['quads', 'quadriceps', 'legs'],
  REAR_DELTOIDS: ['rear delts', 'delts', 'shoulders', 'ombros'],
  RHOMBOIDS: ['rhomboids', 'upper back', 'back', 'costas'],
  ROTATOR_CUFF: ['rotator cuff', 'shoulders', 'ombros'],
  SERRATUS_ANTERIOR: ['serratus', 'core'],
  SOLEUS: ['soleus', 'calves', 'calf'],
  STERNOCLEIDOMASTOID: ['neck', 'pescoco'],
  TRAPEZIUS: ['traps', 'trapezius', 'upper back'],
  TRICEPS: ['triceps', 'arms'],
  UPPER_CHEST: ['chest', 'pecs', 'peito'],
  WRIST_EXTENSORS: ['forearm', 'forearms', 'wrist', 'antebraco'],
  WRIST_FLEXORS: ['forearm', 'forearms', 'wrist', 'antebraco'],
};

// ─── Category mapping ────────────────────────────────────────────────
export const MUSCLE_GROUP_CATEGORIES: Record<MuscleGroupKey, MuscleGroupCategory> = {
  PECTORALS: 'PEITO_E_COSTAS',
  UPPER_CHEST: 'PEITO_E_COSTAS',
  LATISSIMUS_DORSI: 'PEITO_E_COSTAS',
  RHOMBOIDS: 'PEITO_E_COSTAS',
  LOWER_BACK: 'PEITO_E_COSTAS',

  DELTOIDS: 'OMBROS_E_PESCOCO',
  REAR_DELTOIDS: 'OMBROS_E_PESCOCO',
  ROTATOR_CUFF: 'OMBROS_E_PESCOCO',
  TRAPEZIUS: 'OMBROS_E_PESCOCO',
  LEVATOR_SCAPULAE: 'OMBROS_E_PESCOCO',
  STERNOCLEIDOMASTOID: 'OMBROS_E_PESCOCO',

  BICEPS: 'BRACOS',
  BRACHIALIS: 'BRACOS',
  TRICEPS: 'BRACOS',
  GRIP_MUSCLES: 'BRACOS',
  WRIST_EXTENSORS: 'BRACOS',
  WRIST_FLEXORS: 'BRACOS',

  ABDOMINALS: 'CORE',
  LOWER_ABS: 'CORE',
  OBLIQUES: 'CORE',
  SERRATUS_ANTERIOR: 'CORE',

  QUADRICEPS: 'PERNAS_E_GLUTEOS',
  HAMSTRINGS: 'PERNAS_E_GLUTEOS',
  GLUTES: 'PERNAS_E_GLUTEOS',
  ABDUCTORS: 'PERNAS_E_GLUTEOS',
  ADDUCTORS: 'PERNAS_E_GLUTEOS',
  HIP_FLEXORS: 'PERNAS_E_GLUTEOS',
  CALVES: 'PERNAS_E_GLUTEOS',
  SOLEUS: 'PERNAS_E_GLUTEOS',
  ANKLE_STABILIZERS: 'PERNAS_E_GLUTEOS',
};

// ─── Flat list for iteration ─────────────────────────────────────────
export const MUSCLE_GROUPS = (
  Object.entries(MUSCLE_GROUP_LABELS) as [MuscleGroupKey, string][]
).map(([value, label]) => ({ value, label }));

// ─── Grouped list by category (for ConcludeAppointmentModal) ────────
export type MuscleGroupsByCategory = {
  category: MuscleGroupCategory;
  categoryLabel: string;
  groups: { value: MuscleGroupKey; label: string }[];
};

export function getMuscleGroupsByCategory(): MuscleGroupsByCategory[] {
  const categoryOrder: MuscleGroupCategory[] = [
    'PEITO_E_COSTAS',
    'OMBROS_E_PESCOCO',
    'BRACOS',
    'CORE',
    'PERNAS_E_GLUTEOS',
  ];

  return categoryOrder.map((category) => ({
    category,
    categoryLabel: MUSCLE_GROUP_CATEGORY_LABELS[category],
    groups: MUSCLE_GROUPS.filter((m) => MUSCLE_GROUP_CATEGORIES[m.value] === category),
  }));
}

// ─── Normalization ───────────────────────────────────────────────────
export function normalizeMuscleGroupKey(raw: string): MuscleGroupKey | null {
  if (typeof raw !== 'string') return null;

  const normalized = raw
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');

  if (Object.prototype.hasOwnProperty.call(MUSCLE_GROUP_LABELS, normalized)) {
    return normalized as MuscleGroupKey;
  }
  return null;
}

// ─── Formatting helpers ──────────────────────────────────────────────
export function formatMuscleGroupLabel(muscle: string): string | null {
  const key = normalizeMuscleGroupKey(muscle);
  if (!key) return null;
  return MUSCLE_GROUP_LABELS[key];
}

export function formatMuscleGroupLabels(muscles: string[]): string[] {
  return muscles
    .map(formatMuscleGroupLabel)
    .filter((label): label is string => label !== null);
}
