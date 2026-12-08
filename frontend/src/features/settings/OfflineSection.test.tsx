import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearSnapshot } from '../../lib/offline/store';
import { OfflineSection } from './OfflineSection';

afterEach(async () => {
  await clearSnapshot();
  vi.unstubAllGlobals();
});

describe('OfflineSection', () => {
  it('sem cópia, avisa; "Atualizar agora" baixa e mostra quando foi salva', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ version: 1, userId: 'u1', generatedAt: new Date().toISOString(), responses: {} }),
          ),
      ),
    );
    render(<OfflineSection />);
    expect(screen.getByText('Ainda não há cópia neste aparelho.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar agora' }));
    expect(await screen.findByText('Cópia salva agora há pouco.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Cópia atualizada.');
  });

  it('avisa quando não consegue atualizar', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    render(<OfflineSection />);
    await userEvent.click(screen.getByRole('button', { name: 'Atualizar agora' }));
    expect(await screen.findByText('Não foi possível atualizar. Verifique a conexão.')).toBeInTheDocument();
  });
});
