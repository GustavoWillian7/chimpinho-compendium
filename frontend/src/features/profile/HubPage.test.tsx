import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CompletionPage } from './CompletionPage';
import { HubPage } from './HubPage';

afterEach(() => vi.unstubAllGlobals());

describe('HubPage', () => {
  it('conta cada card e abre a conclusão total, com as patentes futuras escondidas', async () => {
    const bodies: Record<string, unknown> = {
      '/api/v1/achievements': {
        builtin: [
          { id: 'cards-1', metric: 'cards', unlocked: true },
          { id: 'cards-2', metric: 'cards', unlocked: false },
        ],
        custom: [{ id: 'u', metric: 'xp', unlocked: false }],
      },
      '/api/v1/progress': { rankIndex: 1 },
      '/api/v1/history': { history: [{ key: 'm', kind: 'medal', medal: 'gold' }] },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => new Response(JSON.stringify(bodies[url]))),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/progress']}>
          <Routes>
            <Route path="/progress" element={<HubPage />} />
            <Route path="/completion" element={<CompletionPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('1 de 3')).toBeInTheDocument();
    expect(screen.getByText('2 de 7')).toBeInTheDocument();
    expect(screen.getByText('1 medalha')).toBeInTheDocument();
    // 3 de 10: uma conquista e duas patentes.
    await userEvent.click(screen.getByRole('link', { name: /Conclusão total.*30%/ }));
    expect(await screen.findByText('1/2')).toBeInTheDocument();
    expect(screen.getByText('Peão')).toBeInTheDocument();
    expect(screen.getAllByText('Desconhecida')).toHaveLength(5);
  });
});
