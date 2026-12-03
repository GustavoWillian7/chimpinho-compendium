import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MilestoneToasts } from './MilestoneToasts';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const level = (n: number) => ({ key: `level:${n}`, kind: 'level', level: n, date: '2026-12-03' });

function show(history: object[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ history }))),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <MilestoneToasts userId="u" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('MilestoneToasts', () => {
  it('na primeira vez só anota', async () => {
    show([level(2)]);
    await waitFor(() => expect(localStorage.getItem('milestones-seen:u')).toBe('["level:2"]'));
    expect(screen.queryByText('Nível 2 alcançado')).not.toBeInTheDocument();
  });

  it('avisa só do que é novo, até fechar', async () => {
    localStorage.setItem('milestones-seen:u', '["level:2"]');
    show([level(3), level(2)]);
    expect(await screen.findByText('Nível 3 alcançado')).toBeInTheDocument();
    expect(screen.queryByText('Nível 2 alcançado')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(screen.queryByText('Nível 3 alcançado')).not.toBeInTheDocument();
  });
});
