export type MuscleGroupKey =
  | 'ABDOMINALS'
  | 'ABDUCTORS'
  | 'ADDUCTORS'
  | 'ANKLE_STABILIZERS'
  | 'BICEPS'
  | 'BRACHIALIS'
  | 'CALVES'
  | 'DELTOIDS'
  | 'GLUTES'
  | 'GRIP_MUSCLES'
  | 'HAMSTRINGS'
  | 'HIP_FLEXORS'
  | 'LATISSIMUS_DORSI'
  | 'LEVATOR_SCAPULAE'
  | 'LOWER_ABS'
  | 'LOWER_BACK'
  | 'OBLIQUES'
  | 'PECTORALS'
  | 'QUADRICEPS'
  | 'REAR_DELTOIDS'
  | 'RHOMBOIDS'
  | 'ROTATOR_CUFF'
  | 'SERRATUS_ANTERIOR'
  | 'SOLEUS'
  | 'STERNOCLEIDOMASTOID'
  | 'TRAPEZIUS'
  | 'TRICEPS'
  | 'UPPER_CHEST'
  | 'WRIST_EXTENSORS'
  | 'WRIST_FLEXORS';

export type MuscleDistributionItem = {
  grupoMuscular: MuscleGroupKey | string;
  quantidade: number;
  percentual: number;
};

export type StudentTrainingMetrics = {
  alunoId: number;
  periodoDias: number;
  dataInicio: string; // YYYY-MM-DD
  dataFim: string;    // YYYY-MM-DD
  totalTreinosConcluidos: number;
  frequenciaSemanal: number;
  maxTreinosGrupo: number;
  distribuicaoMuscular: MuscleDistributionItem[];
};
