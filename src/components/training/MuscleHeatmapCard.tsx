import React, { memo, useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Body from 'react-native-body-highlighter';
import type { ExtendedBodyPart, Slug } from 'react-native-body-highlighter';

import type { MuscleDistributionItem, MuscleGroupKey } from '@models/trainingMetrics';
import {
  MUSCLE_GROUP_LABELS,
  normalizeMuscleGroupKey,
} from '@constants/muscleGroups';

// ─── Heat level calculation ──────────────────────────────────────────
export function getHeatLevel(
  quantidade: number,
  maxSlugTotal: number,
): 0 | 1 | 2 | 3 | 4 {
  if (quantidade <= 0 || maxSlugTotal <= 0) return 0;
  const ratio = quantidade / maxSlugTotal;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export const HEAT_COLORS = [
  '#E2E8F0', // 0 - not trained
  '#FDE68A', // 1 - low
  '#FDBA74', // 2 - moderate
  '#F97316', // 3 - high
  '#DC2626', // 4 - max
] as const;

// ─── Muscle group → body-highlighter slug mapping (N:1) ──────────────
export const MUSCLE_GROUP_TO_SLUGS: Record<MuscleGroupKey, Slug[]> = {
  ABDOMINALS: ['abs'],
  ABDUCTORS: ['gluteal'],
  ADDUCTORS: ['adductors'],
  ANKLE_STABILIZERS: ['ankles'],
  BICEPS: ['biceps'],
  BRACHIALIS: ['biceps'],
  CALVES: ['calves'],
  DELTOIDS: ['deltoids'],
  GLUTES: ['gluteal'],
  GRIP_MUSCLES: ['forearm', 'hands'],
  HAMSTRINGS: ['hamstring'],
  HIP_FLEXORS: [],
  LATISSIMUS_DORSI: ['upper-back'],
  LEVATOR_SCAPULAE: ['trapezius'],
  LOWER_ABS: ['abs'],
  LOWER_BACK: ['lower-back'],
  OBLIQUES: ['obliques'],
  PECTORALS: ['chest'],
  QUADRICEPS: ['quadriceps'],
  REAR_DELTOIDS: ['deltoids'],
  RHOMBOIDS: ['upper-back'],
  ROTATOR_CUFF: ['deltoids'],
  SERRATUS_ANTERIOR: ['obliques'],
  SOLEUS: ['calves'],
  STERNOCLEIDOMASTOID: ['neck'],
  TRAPEZIUS: ['trapezius'],
  TRICEPS: ['triceps'],
  UPPER_CHEST: ['chest'],
  WRIST_EXTENSORS: ['forearm'],
  WRIST_FLEXORS: ['forearm'],
};

// ─── Inverse mapping: slug → MuscleGroupKey[] (derived) ──────────────
export const SLUG_TO_MUSCLE_GROUPS: Partial<Record<Slug, MuscleGroupKey[]>> = {};
for (const [group, slugs] of Object.entries(MUSCLE_GROUP_TO_SLUGS) as [MuscleGroupKey, Slug[]][]) {
  for (const slug of slugs) {
    if (!SLUG_TO_MUSCLE_GROUPS[slug]) {
      SLUG_TO_MUSCLE_GROUPS[slug] = [];
    }
    SLUG_TO_MUSCLE_GROUPS[slug]!.push(group);
  }
}

// ─── Region labels for tooltip header ────────────────────────────────
export const SLUG_REGION_LABELS: Partial<Record<Slug, string>> = {
  abs: 'Abdômen',
  adductors: 'Adutores',
  ankles: 'Tornozelos',
  biceps: 'Bíceps',
  calves: 'Panturrilhas',
  chest: 'Peitoral',
  deltoids: 'Ombros',
  forearm: 'Antebraços',
  gluteal: 'Glúteos e Abdutores',
  hamstring: 'Posterior de coxa',
  hands: 'Mãos / Pegada',
  'lower-back': 'Lombar',
  neck: 'Pescoço',
  obliques: 'Oblíquos e Serrátil',
  quadriceps: 'Quadríceps',
  trapezius: 'Trapézio',
  triceps: 'Tríceps',
  'upper-back': 'Costas superiores',
};

const DISABLED_BODY_PARTS: Slug[] = [
  'head',
  'hair',
  'feet',
  'knees',
  'tibialis',
];

const percentFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

// ─── Props ───────────────────────────────────────────────────────────
type MuscleHeatmapCardProps = {
  distribuicaoMuscular?: MuscleDistributionItem[];
  maxTreinosGrupo?: number;
  compact?: boolean;
};

const EMPTY_DISTRIBUTION: MuscleDistributionItem[] = [];

// ─── Component ───────────────────────────────────────────────────────
const MuscleHeatmapCard = memo(function MuscleHeatmapCard({
  distribuicaoMuscular = EMPTY_DISTRIBUTION,
  maxTreinosGrupo: _maxTreinosGrupoLegacy,
  compact = false,
}: MuscleHeatmapCardProps) {
  const [selectedSlug, setSelectedSlug] = useState<Slug | null>(null);
  const [bodyRowWidth, setBodyRowWidth] = useState(0);

  // 1. Build lookup from MuscleGroupKey → item (normalize + deduplicate)
  const distributionMap = useMemo(() => {
    const map = new Map<MuscleGroupKey, MuscleDistributionItem>();
    for (const item of distribuicaoMuscular) {
      const key = normalizeMuscleGroupKey(item.grupoMuscular);
      if (!key) continue; // discard unknown / legacy keys
      const existing = map.get(key);
      if (existing) {
        // merge duplicates (different spellings resolving to same key)
        map.set(key, {
          grupoMuscular: key,
          quantidade: existing.quantidade + item.quantidade,
          percentual: existing.percentual + item.percentual,
        });
      } else {
        map.set(key, { ...item, grupoMuscular: key });
      }
    }
    return map;
  }, [distribuicaoMuscular]);

  // 2. Aggregate totals per slug
  const slugTotals = useMemo(() => {
    const totals = new Map<Slug, number>();
    for (const [slug, groups] of Object.entries(SLUG_TO_MUSCLE_GROUPS) as [Slug, MuscleGroupKey[]][]) {
      const sum = groups.reduce(
        (acc, group) => acc + (distributionMap.get(group)?.quantidade ?? 0),
        0,
      );
      totals.set(slug, sum);
    }
    return totals;
  }, [distributionMap]);

  // 3. Calculate maxSlugTotal
  const maxSlugTotal = useMemo(
    () => Math.max(0, ...Array.from(slugTotals.values())),
    [slugTotals],
  );

  // Total valid training count (for empty state)
  const totalValido = useMemo(() => {
    let sum = 0;
    for (const item of distributionMap.values()) {
      sum += item.quantidade;
    }
    return sum;
  }, [distributionMap]);

  // Groups without SVG representation that have training data
  const unmappedGroups = useMemo(() => {
    const result: { key: MuscleGroupKey; item: MuscleDistributionItem }[] = [];
    for (const [key, item] of distributionMap) {
      if (MUSCLE_GROUP_TO_SLUGS[key].length === 0 && item.quantidade > 0) {
        result.push({ key, item });
      }
    }
    return result;
  }, [distributionMap]);

  // 4. Build body-highlighter data array (exactly 1 entry per active slug)
  const bodyData: ExtendedBodyPart[] = useMemo(() => {
    const parts: ExtendedBodyPart[] = [];
    for (const [slug, _groups] of Object.entries(SLUG_TO_MUSCLE_GROUPS) as [Slug, MuscleGroupKey[]][]) {
      const total = slugTotals.get(slug) ?? 0;
      const level = getHeatLevel(total, maxSlugTotal);
      const color = HEAT_COLORS[level];
      const isSelected = selectedSlug === slug;
      parts.push({
        slug,
        color,
        styles: {
          fill: color,
          stroke: isSelected ? '#093A5D' : '#CBD5E1',
          strokeWidth: isSelected ? 4 : 1,
        },
      });
    }
    return parts;
  }, [slugTotals, maxSlugTotal, selectedSlug]);

  const handleBodyPartPress = useCallback((part: ExtendedBodyPart) => {
    if (!part.slug) return;
    if (part.slug in SLUG_TO_MUSCLE_GROUPS) {
      setSelectedSlug((prev) => (prev === part.slug ? null : part.slug as Slug));
    }
  }, []);

  // Memoize tooltip breakdown for selected slug (avoids localeCompare sort every render)
  const selectedDetail = useMemo(() => {
    if (!selectedSlug) return null;

    const groups = SLUG_TO_MUSCLE_GROUPS[selectedSlug] ?? [];
    const regionLabel = SLUG_REGION_LABELS[selectedSlug] ?? selectedSlug;
    const slugTotal = slugTotals.get(selectedSlug) ?? 0;

    if (groups.length === 1) {
      const group = groups[0];
      const item = distributionMap.get(group);
      return {
        kind: 'single' as const,
        label: MUSCLE_GROUP_LABELS[group],
        count: item?.quantidade ?? 0,
        pct: item?.percentual ?? 0,
      };
    }

    const breakdown = groups
      .map((g) => ({
        group: g,
        label: MUSCLE_GROUP_LABELS[g],
        quantidade: distributionMap.get(g)?.quantidade ?? 0,
        percentual: distributionMap.get(g)?.percentual ?? 0,
      }))
      .sort((a, b) => {
        if (b.quantidade !== a.quantidade) return b.quantidade - a.quantidade;
        return a.label.localeCompare(b.label, 'pt-BR');
      });

    return {
      kind: 'multi' as const,
      regionLabel,
      slugTotal,
      breakdown,
    };
  }, [selectedSlug, slugTotals, distributionMap]);

  // isEmpty: no valid training at all
  const isEmpty = totalValido === 0 && unmappedGroups.length === 0;
  const maxScale = compact ? 0.72 : 0.82;
  const scale =
    bodyRowWidth > 0
      ? Math.min(maxScale, Math.max(0, (bodyRowWidth - 8) / 400))
      : maxScale;

  if (isEmpty) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Distribuição muscular</Text>
        <Text style={styles.subtitle}>Últimos 90 dias</Text>
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>
            Nenhum treino concluído nos últimos 90 dias.
          </Text>
        </View>
      </View>
    );
  }

  const renderDetailContent = () => {
    if (!selectedDetail) {
      return (
        <Text style={styles.detailHint}>
          Toque em um músculo para ver detalhes
        </Text>
      );
    }

    if (selectedDetail.kind === 'single') {
      return (
        <Text style={styles.detailText}>
          <Text style={styles.detailName}>{selectedDetail.label}</Text>
          {' • '}
          {selectedDetail.count} {selectedDetail.count === 1 ? 'treino' : 'treinos'} (
          {percentFormatter.format(selectedDetail.pct)}%)
        </Text>
      );
    }

    return (
      <View>
        <Text style={styles.detailText}>
          <Text style={styles.detailName}>{selectedDetail.regionLabel}</Text>
          {' '}({selectedDetail.slugTotal} {selectedDetail.slugTotal === 1 ? 'treino' : 'treinos'} no total)
        </Text>
        {selectedDetail.breakdown.map((item) => (
          <Text key={item.group} style={styles.breakdownText}>
            {item.label} • {item.quantidade} {item.quantidade === 1 ? 'treino' : 'treinos'} (
            {percentFormatter.format(item.percentual)}%)
          </Text>
        ))}
      </View>
    );
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Distribuição muscular</Text>
      <Text style={styles.subtitle}>Últimos 90 dias</Text>

      <View
        style={styles.bodyRow}
        testID="heatmap-body-row"
        onLayout={({ nativeEvent }) => setBodyRowWidth(nativeEvent.layout.width)}
      >
        <View style={styles.bodyCol}>
          <Body
            data={bodyData}
            side="front"
            scale={scale}
            border="#CBD5E1"
            defaultFill="#E2E8F0"
            disabledParts={DISABLED_BODY_PARTS}
            onBodyPartPress={handleBodyPartPress}
          />
          <Text style={styles.bodyLabel}>Frente</Text>
        </View>
        <View style={styles.bodyCol}>
          <Body
            data={bodyData}
            side="back"
            scale={scale}
            border="#CBD5E1"
            defaultFill="#E2E8F0"
            disabledParts={DISABLED_BODY_PARTS}
            onBodyPartPress={handleBodyPartPress}
          />
          <Text style={styles.bodyLabel}>Costas</Text>
        </View>
      </View>

      {/* Tooltip / selected slug detail */}
      <Pressable
        style={styles.detailBox}
        onPress={() => setSelectedSlug(null)}
        accessibilityRole="text"
      >
        {renderDetailContent()}
      </Pressable>

      {/* Unmapped groups chip (e.g. HIP_FLEXORS) */}
      {unmappedGroups.length > 0 && (
        <View style={styles.unmappedChip}>
          <Text style={styles.unmappedText}>
            Outros (sem área no mapa):{' '}
            {unmappedGroups
              .map(
                ({ key, item }) =>
                  `${MUSCLE_GROUP_LABELS[key]} • ${item.quantidade} ${item.quantidade === 1 ? 'treino' : 'treinos'} (${percentFormatter.format(item.percentual)}%)`,
              )
              .join('; ')}
          </Text>
        </View>
      )}

      {/* Legend */}
      <View style={styles.legend}>
        <Text style={styles.legendLabel}>0 / Menos</Text>
        {HEAT_COLORS.map((color, i) => (
          <View key={i} style={[styles.legendSwatch, { backgroundColor: color }]} />
        ))}
        <Text style={styles.legendLabel}>Mais</Text>
      </View>
    </View>
  );
});

export default MuscleHeatmapCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E5E7EB',
    borderRadius: 12,
    borderWidth: 1,
    padding: 16,
  },
  title: {
    color: '#111827',
    fontSize: 17,
    fontWeight: '600',
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 12,
    marginBottom: 8,
    marginTop: 2,
  },
  bodyRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  bodyCol: {
    alignItems: 'center',
    gap: 4,
  },
  bodyLabel: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '500',
  },
  detailBox: {
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    marginTop: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  detailText: {
    color: '#334155',
    fontSize: 14,
    textAlign: 'center',
  },
  detailName: {
    fontWeight: '700',
  },
  detailHint: {
    color: '#94A3B8',
    fontSize: 13,
    fontStyle: 'italic',
  },
  breakdownText: {
    color: '#475569',
    fontSize: 13,
    marginTop: 2,
    textAlign: 'center',
  },
  unmappedChip: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  unmappedText: {
    color: '#92400E',
    fontSize: 12,
    lineHeight: 18,
  },
  legend: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'center',
    marginTop: 10,
  },
  legendSwatch: {
    borderRadius: 3,
    height: 14,
    width: 14,
  },
  legendLabel: {
    color: '#94A3B8',
    fontSize: 11,
  },
  emptyState: {
    alignItems: 'center',
    backgroundColor: '#FAFAFA',
    borderColor: '#E0E0E0',
    borderRadius: 8,
    borderStyle: 'dashed',
    borderWidth: 1,
    marginTop: 8,
    padding: 28,
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 13,
    textAlign: 'center',
  },
});
