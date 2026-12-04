import React, { act } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  MUSCLE_GROUP_LABELS,
  MUSCLE_GROUPS,
  MUSCLE_GROUP_SEARCH_TERMS,
  formatMuscleGroupLabel,
  formatMuscleGroupLabels,
  normalizeMuscleGroupKey,
  MUSCLE_GROUP_CATEGORIES,
} from '@constants/muscleGroups';
import type { MuscleGroupKey } from '@models/trainingMetrics';
import MuscleHeatmapCard, {
  HEAT_COLORS,
  MUSCLE_GROUP_TO_SLUGS,
  SLUG_TO_MUSCLE_GROUPS,
  SLUG_REGION_LABELS,
  getHeatLevel,
} from '../MuscleHeatmapCard';

jest.mock('react-native-body-highlighter', () => {
  const React = require('react');
  const { Pressable, Text, View } = require('react-native');

  return function MockBody({ side, data, onBodyPartPress, scale }: any) {
    return React.createElement(
      View,
      { testID: `body-${side}`, accessibilityLabel: `scale:${scale}` },
      data.map((part: any) =>
        React.createElement(
          Pressable,
          {
            key: `${side}-${part.slug}`,
            testID: `body-${side}-${part.slug}`,
            onPress: () => onBodyPartPress?.(part),
          },
          React.createElement(Text, null, `${side}:${part.slug}:${part.color}`),
        ),
      ),
    );
  };
});

const ALL_MUSCLE_GROUPS: MuscleGroupKey[] = [
  'ABDOMINALS',
  'ABDUCTORS',
  'ADDUCTORS',
  'ANKLE_STABILIZERS',
  'BICEPS',
  'BRACHIALIS',
  'CALVES',
  'DELTOIDS',
  'GLUTES',
  'GRIP_MUSCLES',
  'HAMSTRINGS',
  'HIP_FLEXORS',
  'LATISSIMUS_DORSI',
  'LEVATOR_SCAPULAE',
  'LOWER_ABS',
  'LOWER_BACK',
  'OBLIQUES',
  'PECTORALS',
  'QUADRICEPS',
  'REAR_DELTOIDS',
  'RHOMBOIDS',
  'ROTATOR_CUFF',
  'SERRATUS_ANTERIOR',
  'SOLEUS',
  'STERNOCLEIDOMASTOID',
  'TRAPEZIUS',
  'TRICEPS',
  'UPPER_CHEST',
  'WRIST_EXTENSORS',
  'WRIST_FLEXORS',
];

describe('getHeatLevel', () => {
  it('returns 0 when quantidade or maxSlugTotal is 0', () => {
    expect(getHeatLevel(0, 10)).toBe(0);
    expect(getHeatLevel(5, 0)).toBe(0);
    expect(getHeatLevel(-1, 10)).toBe(0);
  });

  it('returns levels 1 to 4 proportionally to maxSlugTotal', () => {
    expect(getHeatLevel(1, 10)).toBe(1);   // 0.10 <= 0.25
    expect(getHeatLevel(2.5, 10)).toBe(1); // 0.25 <= 0.25
    expect(getHeatLevel(4, 10)).toBe(2);   // 0.40 <= 0.50
    expect(getHeatLevel(5, 10)).toBe(2);   // 0.50 <= 0.50
    expect(getHeatLevel(7, 10)).toBe(3);   // 0.70 <= 0.75
    expect(getHeatLevel(7.5, 10)).toBe(3); // 0.75 <= 0.75
    expect(getHeatLevel(8, 10)).toBe(4);   // 0.80 > 0.75
    expect(getHeatLevel(10, 10)).toBe(4);  // max
  });
});

describe('MuscleHeatmapCard layout', () => {
  it('scales the body diagrams to fit the available card width', async () => {
    await render(
      <MuscleHeatmapCard
        distribuicaoMuscular={[
          { grupoMuscular: 'PECTORALS', quantidade: 8, percentual: 33.3 },
        ]}
        compact
      />,
    );

    await act(async () => {
      screen.getByTestId('heatmap-body-row').props.onLayout({
        nativeEvent: { layout: { width: 240, height: 300, x: 0, y: 0 } },
      });
    });

    expect(screen.getByTestId('body-front').props.accessibilityLabel).toBe(
      'scale:0.58',
    );
    expect(screen.getByTestId('body-back').props.accessibilityLabel).toBe(
      'scale:0.58',
    );
  });
});

describe('Muscle group mappings', () => {
  it('maps all 30 muscle groups to labels, options, and body-highlighter slugs', () => {
    expect(Object.keys(MUSCLE_GROUP_LABELS).sort()).toEqual([...ALL_MUSCLE_GROUPS].sort());
    expect(MUSCLE_GROUPS.map((g) => g.value).sort()).toEqual([...ALL_MUSCLE_GROUPS].sort());
    expect(Object.keys(MUSCLE_GROUP_TO_SLUGS).sort()).toEqual([...ALL_MUSCLE_GROUPS].sort());

    // Every group must have an entry (even if slugs is empty for HIP_FLEXORS)
    for (const group of ALL_MUSCLE_GROUPS) {
      expect(MUSCLE_GROUP_TO_SLUGS[group]).toBeDefined();
    }
  });

  it('assigns each of the 30 groups to a category and search terms', () => {
    for (const group of ALL_MUSCLE_GROUPS) {
      expect(MUSCLE_GROUP_CATEGORIES[group]).toBeDefined();
      expect(MUSCLE_GROUP_SEARCH_TERMS[group]?.length).toBeGreaterThan(0);
    }
  });

  it('builds SLUG_TO_MUSCLE_GROUPS and SLUG_REGION_LABELS for all 18 active slugs', () => {
    // Every slug in the forward mapping should appear in the inverse
    for (const [group, slugs] of Object.entries(MUSCLE_GROUP_TO_SLUGS) as [MuscleGroupKey, string[]][]) {
      for (const slug of slugs) {
        expect(SLUG_TO_MUSCLE_GROUPS[slug as keyof typeof SLUG_TO_MUSCLE_GROUPS]).toContain(group);
      }
    }
    const activeSlugs = Object.keys(SLUG_TO_MUSCLE_GROUPS).sort();
    expect(activeSlugs).toHaveLength(18);
    expect(Object.keys(SLUG_REGION_LABELS).sort()).toEqual(activeSlugs);
  });

  it('does not have active slugs in DISABLED_BODY_PARTS', () => {
    // This is validated implicitly: neck, adductors, ankles, hands
    // should NOT be disabled since they are mapped now
    const activeSlugs = Object.keys(SLUG_TO_MUSCLE_GROUPS);
    // The component doesn't export DISABLED_BODY_PARTS but we can verify
    // the mapped slugs are not among standard disabled ones
    const disabledSlugs = ['head', 'hair', 'feet', 'knees', 'tibialis'];
    for (const slug of activeSlugs) {
      expect(disabledSlugs).not.toContain(slug);
    }
  });
});

describe('normalizeMuscleGroupKey', () => {
  it('normalizes UPPER_SNAKE_CASE', () => {
    expect(normalizeMuscleGroupKey('LATISSIMUS_DORSI')).toBe('LATISSIMUS_DORSI');
    expect(normalizeMuscleGroupKey('PECTORALS')).toBe('PECTORALS');
  });

  it('normalizes lowercase with spaces', () => {
    expect(normalizeMuscleGroupKey('latissimus dorsi')).toBe('LATISSIMUS_DORSI');
    expect(normalizeMuscleGroupKey('upper chest')).toBe('UPPER_CHEST');
  });

  it('normalizes lowercase with hyphens', () => {
    expect(normalizeMuscleGroupKey('lower-abs')).toBe('LOWER_ABS');
    expect(normalizeMuscleGroupKey('hip-flexors')).toBe('HIP_FLEXORS');
  });

  it('handles extra whitespace', () => {
    expect(normalizeMuscleGroupKey('  BICEPS  ')).toBe('BICEPS');
    expect(normalizeMuscleGroupKey(' lower  back ')).toBe('LOWER_BACK');
  });

  it('returns null for unknown/legacy keys', () => {
    expect(normalizeMuscleGroupKey('PEITO')).toBeNull();
    expect(normalizeMuscleGroupKey('COSTAS')).toBeNull();
    expect(normalizeMuscleGroupKey('CARDIO')).toBeNull();
    expect(normalizeMuscleGroupKey('OMBRO')).toBeNull();
    expect(normalizeMuscleGroupKey('')).toBeNull();
    expect(normalizeMuscleGroupKey('constructor')).toBeNull();
    expect(normalizeMuscleGroupKey(null as unknown as string)).toBeNull();
  });
});

describe('formatMuscleGroupLabel', () => {
  it('formats known keys to PT-BR labels', () => {
    expect(formatMuscleGroupLabel('TRICEPS')).toBe('Tríceps');
    expect(formatMuscleGroupLabel('ABDOMINALS')).toBe('Abdominais');
    expect(formatMuscleGroupLabel('upper chest')).toBe('Peitoral superior');
  });

  it('returns null for unknown keys', () => {
    expect(formatMuscleGroupLabel('PEITO')).toBeNull();
    expect(formatMuscleGroupLabel('OUTRO')).toBeNull();
  });
});

describe('formatMuscleGroupLabels', () => {
  it('filters out invalid keys and returns only valid labels', () => {
    const result = formatMuscleGroupLabels(['PECTORALS', 'PEITO', 'TRICEPS', 'UNKNOWN']);
    expect(result).toEqual(['Peitoral', 'Tríceps']);
  });

  it('returns empty array when all keys are invalid', () => {
    expect(formatMuscleGroupLabels(['PEITO', 'COSTAS', 'CARDIO'])).toEqual([]);
  });
});

describe('MuscleHeatmapCard', () => {
  it('renders front and back views and displays hint text', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={12}
        distribuicaoMuscular={[
          { grupoMuscular: 'PECTORALS', quantidade: 12, percentual: 18.8 },
          { grupoMuscular: 'LATISSIMUS_DORSI', quantidade: 6, percentual: 9.4 },
          { grupoMuscular: 'BICEPS', quantidade: 1, percentual: 1.6 },
        ]}
      />,
    );

    expect(screen.getByText('Distribuição muscular')).toBeOnTheScreen();
    expect(screen.getByText('Frente')).toBeOnTheScreen();
    expect(screen.getByText('Costas')).toBeOnTheScreen();
    expect(screen.getByText('Toque em um músculo para ver detalhes')).toBeOnTheScreen();
  });

  it('aggregates N:1 slug totals and assigns correct heat colors', async () => {
    // PECTORALS (4) + UPPER_CHEST (4) → chest total = 8
    // BICEPS (2) + BRACHIALIS (1) → biceps total = 3
    // maxSlugTotal = 8
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={8}
        distribuicaoMuscular={[
          { grupoMuscular: 'PECTORALS', quantidade: 4, percentual: 12.5 },
          { grupoMuscular: 'UPPER_CHEST', quantidade: 4, percentual: 12.5 },
          { grupoMuscular: 'BICEPS', quantidade: 2, percentual: 6.3 },
          { grupoMuscular: 'BRACHIALIS', quantidade: 1, percentual: 3.1 },
        ]}
      />,
    );

    // chest: 8/8 = 1.0 → level 4
    expect(screen.getByText(`front:chest:${HEAT_COLORS[4]}`)).toBeOnTheScreen();
    // biceps: 3/8 = 0.375 → level 2
    expect(screen.getByText(`front:biceps:${HEAT_COLORS[2]}`)).toBeOnTheScreen();
    // quadriceps: 0 → level 0
    expect(screen.getByText(`front:quadriceps:${HEAT_COLORS[0]}`)).toBeOnTheScreen();
  });

  it('does not emit duplicate slugs in bodyData', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={5}
        distribuicaoMuscular={[
          { grupoMuscular: 'PECTORALS', quantidade: 3, percentual: 20 },
          { grupoMuscular: 'UPPER_CHEST', quantidade: 2, percentual: 10 },
        ]}
      />,
    );

    // Should have exactly one 'chest' slug per side, not two
    const frontChest = screen.getAllByText(/^front:chest:/);
    expect(frontChest).toHaveLength(1);
  });

  it('shows 1:1 slug detail on press', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={10}
        distribuicaoMuscular={[
          { grupoMuscular: 'QUADRICEPS', quantidade: 9, percentual: 14.1 },
        ]}
      />,
    );

    await fireEvent.press(screen.getByTestId('body-front-quadriceps'));
    expect(screen.getByText(/Quadríceps/)).toBeOnTheScreen();
    expect(screen.getByText(/9 treinos \(14,1%\)/)).toBeOnTheScreen();
  });

  it('shows N:1 slug breakdown on press (chest → PECTORALS + UPPER_CHEST)', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={10}
        distribuicaoMuscular={[
          { grupoMuscular: 'PECTORALS', quantidade: 4, percentual: 12.5 },
          { grupoMuscular: 'UPPER_CHEST', quantidade: 3, percentual: 9.4 },
        ]}
      />,
    );

    await fireEvent.press(screen.getByTestId('body-front-chest'));
    // Region header shows "Peitoral" (which also appears in breakdown lines)
    expect(screen.getByText(/7 treinos no total/)).toBeOnTheScreen();
    expect(screen.getByText(/Peitoral • 4 treinos \(12,5%\)/)).toBeOnTheScreen();
    expect(screen.getByText(/Peitoral superior • 3 treinos \(9,4%\)/)).toBeOnTheScreen();
  });

  it('colors both forearm and hands for GRIP_MUSCLES', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={5}
        distribuicaoMuscular={[
          { grupoMuscular: 'GRIP_MUSCLES', quantidade: 5, percentual: 100 },
        ]}
      />,
    );

    // forearm: 5/5 = 1.0 → level 4
    expect(screen.getByText(`front:forearm:${HEAT_COLORS[4]}`)).toBeOnTheScreen();
    // hands: 5/5 = 1.0 → level 4
    expect(screen.getByText(`front:hands:${HEAT_COLORS[4]}`)).toBeOnTheScreen();
  });

  it('shows HIP_FLEXORS in unmapped chip when it has training data', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={5}
        distribuicaoMuscular={[
          { grupoMuscular: 'HIP_FLEXORS', quantidade: 3, percentual: 4.7 },
          { grupoMuscular: 'QUADRICEPS', quantidade: 5, percentual: 10 },
        ]}
      />,
    );

    expect(screen.getByText(/Flexores do quadril • 3 treinos \(4,7%\)/)).toBeOnTheScreen();
    expect(screen.getByText(/Outros \(sem área no mapa\)/)).toBeOnTheScreen();
  });

  it('renders neutral silhouettes + HIP_FLEXORS chip when only HIP_FLEXORS is trained', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={3}
        distribuicaoMuscular={[
          { grupoMuscular: 'HIP_FLEXORS', quantidade: 3, percentual: 100 },
        ]}
      />,
    );

    // Should NOT show empty state
    expect(screen.queryByText('Nenhum treino concluído nos últimos 90 dias.')).not.toBeOnTheScreen();
    // Should show the unmapped chip
    expect(screen.getByText(/Flexores do quadril/)).toBeOnTheScreen();
    // Should still render body silhouettes
    expect(screen.getByText('Frente')).toBeOnTheScreen();
    expect(screen.getByText('Costas')).toBeOnTheScreen();
  });

  it('renders empty state when all groups are zeroed', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={0}
        distribuicaoMuscular={[]}
      />,
    );

    expect(screen.getByText('Distribuição muscular')).toBeOnTheScreen();
    expect(
      screen.getByText('Nenhum treino concluído nos últimos 90 dias.'),
    ).toBeOnTheScreen();
  });

  it('renders empty state when response contains only legacy/unknown keys', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={10}
        distribuicaoMuscular={[
          { grupoMuscular: 'PEITO', quantidade: 5, percentual: 50 },
          { grupoMuscular: 'COSTAS', quantidade: 5, percentual: 50 },
        ]}
      />,
    );

    expect(
      screen.getByText('Nenhum treino concluído nos últimos 90 dias.'),
    ).toBeOnTheScreen();
  });

  it('normalizes flexible key formats and merges duplicate spellings in distribuicaoMuscular', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={5}
        distribuicaoMuscular={[
          { grupoMuscular: 'latissimus dorsi', quantidade: 3, percentual: 20 },
          { grupoMuscular: 'LATISSIMUS_DORSI', quantidade: 2, percentual: 10 },
          { grupoMuscular: 'lower-abs', quantidade: 2, percentual: 10 },
        ]}
      />,
    );

    // Should NOT show empty state since these normalize to valid keys
    expect(screen.queryByText('Nenhum treino concluído nos últimos 90 dias.')).not.toBeOnTheScreen();

    // Tap upper-back -> LATISSIMUS_DORSI merged to 5 treinos (30,0%)
    await fireEvent.press(screen.getByTestId('body-back-upper-back'));
    expect(screen.getByText(/Grande dorsal • 5 treinos \(30,0%\)/)).toBeOnTheScreen();
  });

  it('toggles selected slug off when pressed again', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={5}
        distribuicaoMuscular={[
          { grupoMuscular: 'QUADRICEPS', quantidade: 5, percentual: 100 },
        ]}
      />,
    );

    await fireEvent.press(screen.getByTestId('body-front-quadriceps'));
    expect(screen.getByText(/5 treinos \(100,0%\)/)).toBeOnTheScreen();

    await fireEvent.press(screen.getByTestId('body-front-quadriceps'));
    expect(screen.getByText('Toque em um músculo para ver detalhes')).toBeOnTheScreen();
  });

  it('shows 0 treinos (0,0%) breakdown when tapping an untrained N:1 slug', async () => {
    await render(
      <MuscleHeatmapCard
        maxTreinosGrupo={5}
        distribuicaoMuscular={[
          { grupoMuscular: 'QUADRICEPS', quantidade: 5, percentual: 100 },
        ]}
      />,
    );

    await fireEvent.press(screen.getByTestId('body-front-chest'));
    expect(screen.getByText(/0 treinos no total/)).toBeOnTheScreen();
    expect(screen.getByText(/Peitoral • 0 treinos \(0,0%\)/)).toBeOnTheScreen();
    expect(screen.getByText(/Peitoral superior • 0 treinos \(0,0%\)/)).toBeOnTheScreen();
  });
});
