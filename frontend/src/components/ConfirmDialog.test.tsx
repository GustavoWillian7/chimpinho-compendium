import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useConfirm } from './ConfirmDialog';

function Harness() {
  const { confirm, dialog } = useConfirm();
  const [result, setResult] = useState('nenhum');
  return (
    <>
      <button
        type="button"
        onClick={async () => {
          const ok = await confirm({
            title: 'Apagar nota?',
            message: 'A nota “Kana” será apagada.',
            confirmLabel: 'Apagar',
          });
          setResult(ok ? 'sim' : 'não');
        }}
      >
        Abrir
      </button>
      <p>resultado: {result}</p>
      {dialog}
    </>
  );
}

const open = async () => {
  await userEvent.click(screen.getByRole('button', { name: 'Abrir' }));
  return screen.getByRole('alertdialog', { name: 'Apagar nota?' });
};

describe('useConfirm', () => {
  it('abre com título e mensagem, foco em Cancelar, e confirma', async () => {
    render(<Harness />);
    const dialog = await open();
    expect(dialog).toHaveAccessibleDescription('A nota “Kana” será apagada.');
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Apagar' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('resultado: sim')).toBeInTheDocument();
  });

  it('Enter com o foco inicial cancela; o foco volta para quem abriu', async () => {
    render(<Harness />);
    await open();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('resultado: não')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abrir' })).toHaveFocus();
  });

  it('Tab alterna entre os botões sem sair do modal', async () => {
    render(<Harness />);
    await open();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Apagar' })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole('button', { name: 'Apagar' })).toHaveFocus();
  });

  it('Esc e clique fora cancelam', async () => {
    render(<Harness />);
    await open();
    await userEvent.keyboard('{Escape}');
    expect(screen.getByText('resultado: não')).toBeInTheDocument();

    const dialog = await open();
    await userEvent.click(dialog.parentElement!);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByText('resultado: não')).toBeInTheDocument();
  });
});
