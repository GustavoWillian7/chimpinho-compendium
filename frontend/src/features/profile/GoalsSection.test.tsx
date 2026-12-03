import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoalsSection } from './GoalsSection';

afterEach(() => vi.unstubAllGlobals());

describe('GoalsSection', () => {
  it('mostra o andamento e cria uma meta só com os objetivos preenchidos', async () => {
    const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
      const goal = {
        id: 'g',
        title: 'Ronda',
        period: 'day',
        medal: 'gold',
        objectives: [{ metric: 'cards', target: 10, current: 14 }],
      };
      return new Response(JSON.stringify(init?.method === 'POST' ? { id: 'n' } : [goal]));
    });
    vi.stubGlobal('fetch', fetch);
    render(
      <QueryClientProvider client={new QueryClient()}>
        <GoalsSection />
      </QueryClientProvider>,
    );

    expect(await screen.findByText('10/10')).toBeInTheDocument();
    expect(screen.getByText('● Ouro')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Nova meta' }));
    await userEvent.type(screen.getByLabelText('Nome da meta'), 'Semana');
    await userEvent.selectOptions(screen.getByLabelText('Período'), 'week');
    await userEvent.type(screen.getByLabelText('XP ganho'), '300');
    await userEvent.click(screen.getByRole('button', { name: 'Criar meta' }));

    const post = fetch.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(post![1]!.body as string)).toEqual({
      title: 'Semana',
      period: 'week',
      objectives: [{ metric: 'xp', target: 300 }],
    });
  });
});
