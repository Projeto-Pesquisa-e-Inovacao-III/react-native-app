import React from 'react';
import { StyleSheet } from 'react-native';
import { render } from '@testing-library/react-native';
import ConfirmModal from '../ConfirmModal';

const renderModal = (props: Partial<React.ComponentProps<typeof ConfirmModal>> = {}) =>
  render(
    <ConfirmModal
      visible
      title="Confirmação"
      content="Deseja continuar?"
      onConfirm={jest.fn()}
      onClose={jest.fn()}
      {...props}
    />,
  );

describe('ConfirmModal', () => {
  it('uses the requested confirm color when provided', async () => {
    const result = await renderModal({ confirmText: 'Aceitar agendamento', confirmColor: '#16A34A' });

    const button = result.getByText('Aceitar agendamento').parent;
    expect(StyleSheet.flatten(button?.props.style).backgroundColor).toBe('#16A34A');
  });

  it('preserves the default and destructive colors when no custom color is provided', async () => {
    const { getByText, unmount } = await renderModal({ confirmText: 'Confirmar' });

    const defaultButton = getByText('Confirmar').parent;
    expect(StyleSheet.flatten(defaultButton?.props.style).backgroundColor).toBe('#192633');

    await unmount();
    const destructiveModal = await renderModal({ confirmText: 'Recusar', isDestructive: true });

    const destructiveButton = destructiveModal.getByText('Recusar').parent;
    expect(StyleSheet.flatten(destructiveButton?.props.style).backgroundColor).toBe('#dc2626');
  });
});
