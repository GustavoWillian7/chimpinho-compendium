import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RankUpWatcher } from './RankUpWatcher';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function show(rankIndex: number) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ rankIndex }))),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <RankUpWatcher userId="u" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('RankUpWatcher', () => {
  it('na primeira vez só anota a patente', async () => {
    show(2);
    await waitFor(() => expect(localStorage.getItem('rank-seen:u')).toBe('2'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('volta a anotação quando a patente cai', async () => {
    localStorage.setItem('rank-seen:u', '2');
    show(1);
    await waitFor(() => expect(localStorage.getItem('rank-seen:u')).toBe('1'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('mostra o capítulo quando a patente sobe, até continuar', async () => {
    localStorage.setItem('rank-seen:u', '0');
    show(1);
    expect(await screen.findByRole('dialog', { name: /Capítulo II.*Peão/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(localStorage.getItem('rank-seen:u')).toBe('1');
  });
});
