import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LogPage } from './LogPage';

afterEach(() => vi.unstubAllGlobals());

describe('LogPage', () => {
  it('troca entre tarefas, objetivos do dia e histórico', async () => {
    const bodies: Record<string, unknown> = {
      '/api/v1/goals': [
        {
          id: 'g',
          title: 'Ronda',
          period: 'day',
          medal: null,
          objectives: [{ metric: 'cards', target: 5, current: 2 }],
        },
      ],
      '/api/v1/review/summary': { total: 3, decks: [] },
      '/api/v1/progress': { todayXp: 20, dailyCap: 500 },
      '/api/v1/history': {
        history: [
          { key: 'm', kind: 'medal', title: 'Ronda', period: 'day', medal: 'gold', date: '2026-12-02' },
        ],
      },
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => new Response(JSON.stringify(bodies[url]))),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <LogPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('2/5')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Checklist' }));
    expect(await screen.findByText('Revisar as cartas de hoje (3)')).toBeInTheDocument();
    expect(screen.getByText('Ronda · Cartas revisadas: 2/5')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Histórico' }));
    expect(await screen.findByText('Medalha de ouro: Ronda')).toBeInTheDocument();
    expect(screen.getByText('02/12/2026')).toBeInTheDocument();
  });
});
