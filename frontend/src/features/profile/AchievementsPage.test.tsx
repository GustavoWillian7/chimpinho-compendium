import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AchievementsPage } from './AchievementsPage';

afterEach(() => vi.unstubAllGlobals());

describe('AchievementsPage', () => {
  it('conta as conquistadas, mostra o detalhe e só deixa apagar as do usuário', async () => {
    const body = {
      builtin: [
        { id: 'cards-1', tier: 1, metric: 'cards', target: 10, current: 12, unlocked: true },
      ],
      custom: [
        { id: 'u1', title: 'Mil cartas', metric: 'cards', target: 1000, current: 12, unlocked: false },
      ],
    };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body))));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <AchievementsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('1 de 2 conquistadas')).toBeInTheDocument();
    expect(screen.getByText('Cartas revisadas: 10/10')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Apagar/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Mil cartas: Bloqueada' }));
    expect(screen.getByText('Cartas revisadas: 12/1000')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apagar: Mil cartas' })).toBeInTheDocument();
  });
});
