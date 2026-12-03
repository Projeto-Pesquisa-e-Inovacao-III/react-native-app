import React from 'react';
import { render, screen } from '@testing-library/react-native';

import SummaryCard from '../SummaryCard';

describe('SummaryCard', () => {
  it('renders PT-BR labels for valid v2 muscle groups and ignores unmapped/legacy ones', async () => {
    await render(
      <SummaryCard
        dateStr="25/11/2026"
        muscles={['PECTORALS', 'PEITO', 'upper chest', 'CARDIO']}
        resumo="Treino focado em peitoral."
      />,
    );

    expect(screen.getByText('25/11/2026')).toBeOnTheScreen();
    expect(screen.getByText('Peitoral, Peitoral superior')).toBeOnTheScreen();
    expect(screen.getByText('Treino focado em peitoral.')).toBeOnTheScreen();
  });

  it('hides the muscle badge when all muscle keys are unmapped or empty', async () => {
    await render(
      <SummaryCard
        dateStr="25/11/2026"
        muscles={['PEITO', 'COSTAS', 'INVALIDO']}
        resumo="Sem grupos válidos."
      />,
    );

    expect(screen.getByText('25/11/2026')).toBeOnTheScreen();
    expect(screen.getByText('Sem grupos válidos.')).toBeOnTheScreen();
    expect(screen.queryByText(/PEITO|COSTAS|INVALIDO/i)).toBeNull();
  });
});

