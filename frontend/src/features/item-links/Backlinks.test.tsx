import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Backlinks } from './Backlinks';

function setup(body: unknown, status = 200, deck = false) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <Backlinks itemId="n1" deck={deck} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('Backlinks', () => {
  it('lista quem cita, com tipo e tópico, levando à página certa', async () => {
    setup([
      { id: 'n2', type: 'note', title: 'Estábulo', nodeId: 't1', nodeTitle: 'Fauna' },
      { id: 'd1', type: 'flashcard_deck', title: 'Kana', nodeId: 't2', nodeTitle: 'Japonês' },
    ]);
    expect(await screen.findByRole('heading', { name: 'Mencionada em (2)' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Estábulo/ })).toHaveAttribute('href', '/notes/n2');
    expect(screen.getByRole('link', { name: /Kana/ })).toHaveAttribute('href', '/decks/d1');
    expect(screen.getByRole('link', { name: /Estábulo/ })).toHaveTextContent('nota · Fauna');
  });

  it('no deck o texto vai no masculino', async () => {
    setup([], 200, true);
    expect(await screen.findByRole('heading', { name: 'Mencionado em' })).toBeInTheDocument();
    expect(await screen.findByText(/cita este deck/)).toBeInTheDocument();
  });

  it('avisa quando falha', async () => {
    setup({ error: 'internal_error' }, 500);
    expect(await screen.findByText('Não foi possível carregar as menções.')).toBeInTheDocument();
  });
});
