import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ConcludeAppointmentModal from '../ConcludeAppointmentModal';

describe('ConcludeAppointmentModal', () => {
  it('renders all 5 anatomical categories and filters without accents or case sensitivity', async () => {
    await render(
      <ConcludeAppointmentModal
        visible
        onClose={jest.fn()}
        onSubmit={jest.fn()}
      />,
    );

    expect(screen.getByText('Peito e Costas')).toBeOnTheScreen();
    expect(screen.getByText('Ombros e Pescoço')).toBeOnTheScreen();
    expect(screen.getByText('Braços')).toBeOnTheScreen();
    expect(screen.getByText('Core')).toBeOnTheScreen();
    expect(screen.getByText('Pernas e Glúteos')).toBeOnTheScreen();

    const searchInput = screen.getByPlaceholderText('Buscar grupo muscular...');

    // Search without accent in PT-BR: "biceps" -> "Bíceps"
    await fireEvent.changeText(searchInput, 'biceps');
    expect(screen.getByText('Bíceps')).toBeOnTheScreen();
    expect(screen.getByText('Braços')).toBeOnTheScreen();
    expect(screen.queryByText('Peito e Costas')).toBeNull();

    // Search by English alias: "lats" -> "Grande dorsal"
    await fireEvent.changeText(searchInput, 'lats');
    expect(screen.getByText('Grande dorsal')).toBeOnTheScreen();
    expect(screen.getByText('Peito e Costas')).toBeOnTheScreen();
    expect(screen.queryByText('Braços')).toBeNull();

    // Search by English term: "chest" -> "Peitoral" and "Peitoral superior"
    await fireEvent.changeText(searchInput, 'chest');
    expect(screen.getByText('Peitoral')).toBeOnTheScreen();
    expect(screen.getByText('Peitoral superior')).toBeOnTheScreen();

    // Search with no results
    await fireEvent.changeText(searchInput, 'inexistente');
    expect(screen.getByText('Nenhum grupo encontrado')).toBeOnTheScreen();
  });

  it('selects and deselects across categories and submits UPPER_SNAKE_CASE keys', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn();

    jest.useFakeTimers();
    try {
      await render(
        <ConcludeAppointmentModal
          visible
          onClose={onClose}
          onSubmit={onSubmit}
        />,
      );

      await fireEvent.changeText(
        screen.getByPlaceholderText('Descreva brevemente como foi a aula, desempenho do aluno, etc.'),
        '  Ótima evolução no treino superior.  ',
      );

      // Select across categories
      await fireEvent.press(screen.getByText('Peitoral superior'));
      expect(screen.getByText(/\(1 selecionado\)/)).toBeOnTheScreen();

      await fireEvent.press(screen.getByText('Tríceps'));
      expect(screen.getByText(/\(2 selecionados\)/)).toBeOnTheScreen();

      await fireEvent.press(screen.getByText('Flexores do quadril'));
      expect(screen.getByText(/\(3 selecionados\)/)).toBeOnTheScreen();

      // Deselect one
      await fireEvent.press(screen.getByText('Tríceps'));
      expect(screen.getByText(/\(2 selecionados\)/)).toBeOnTheScreen();

      await fireEvent.press(screen.getByText('Concluir'));
      expect(screen.getByText('Tem certeza de que deseja concluir este agendamento?')).toBeOnTheScreen();
      expect(onSubmit).not.toHaveBeenCalled();

      await act(async () => {
        jest.advanceTimersByTime(2000);
      });
      const confirmButtons = screen.getAllByText('Concluir agendamento');
      await fireEvent.press(confirmButtons[confirmButtons.length - 1]);

      expect(onSubmit).toHaveBeenCalledWith({
        resumo: 'Ótima evolução no treino superior.',
        grupoMuscular: ['UPPER_CHEST', 'HIP_FLEXORS'],
      });
      expect(onClose).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('validates required summary and at least one muscle group', async () => {
    const onSubmit = jest.fn();

    await render(
      <ConcludeAppointmentModal
        visible
        onClose={jest.fn()}
        onSubmit={onSubmit}
      />,
    );

    await fireEvent.press(screen.getByText('Concluir'));
    expect(screen.getByText('O resumo é obrigatório.')).toBeOnTheScreen();

    await fireEvent.changeText(
      screen.getByPlaceholderText('Descreva brevemente como foi a aula, desempenho do aluno, etc.'),
      'Aula concluída',
    );
    await fireEvent.press(screen.getByText('Concluir'));
    expect(screen.getByText('Selecione pelo menos um grupo muscular.')).toBeOnTheScreen();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

