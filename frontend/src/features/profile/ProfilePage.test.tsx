import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProfilePage } from './ProfilePage';

afterEach(() => vi.unstubAllGlobals());

describe('ProfilePage', () => {
  it('mostra patente, nível e XP, escondendo as patentes futuras', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url === '/api/v1/achievements'
          ? new Response('{"builtin":[],"custom":[]}')
          : url === '/api/v1/goals' ? new Response('[]') : new Response(
          JSON.stringify(
            url === '/api/v1/progress'
              ? {
                  totalXp: 1550,
                  level: 6,
                  xpInLevel: 50,
                  xpForNext: 600,
                  rankIndex: 1,
                  levelsPerRank: 5,
                  todayXp: 40,
                  dailyCap: 500,
                }
              : { id: 'u', email: 'a@b.c', name: 'Dono' },
          ),
        ),
      ),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <ProfilePage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('50/600 XP para o próximo nível')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    expect(screen.getAllByText('Peão')).toHaveLength(2);
    expect(screen.getAllByText('Desconhecida')).toHaveLength(5);
    expect(screen.queryByText('Xerife')).not.toBeInTheDocument();
  });
});
