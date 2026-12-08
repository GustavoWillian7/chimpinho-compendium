import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Card, Deck } from './api';
import { DeckPage } from './DeckPage';

const deck: Deck = {
  id: 'd1',
  nodeId: 't1',
  type: 'flashcard_deck',
  title: 'Kana',
  position: 'a0',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  favorite: false,
  tags: [],
  settings: { newPerDay: 20 },
};

const card = (id: string, front: string, back: string, extra: Partial<Card> = {}): Card => ({
  id,
  deckId: 'd1',
  front,
  back,
  position: 'a0',
  state: 0,
  dueAt: '2026-12-01T00:00:00Z',
  reps: 0,
  lapses: 0,
  lastReviewAt: null,
  ...extra,
});

type Call = { method: string; url: string; body?: unknown };

function setup(cards: Card[], pending = { due: 2, new: 3 }) {
  const writes: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        if (url === '/api/v1/items/d1') return new Response(JSON.stringify(deck));
        if (url === '/api/v1/items/d1/cards') return new Response(JSON.stringify(cards));
        if (url === '/api/v1/tags') return new Response('[]');
        if (url === '/api/v1/items/d1/backlinks') return new Response('[]');
        if (url === '/api/v1/review/summary') {
          return new Response(
            JSON.stringify({
              total: 5,
              decks: [{ deckId: 'd1', nodeId: 't1', title: 'Kana', ...pending }],
            }),
          );
        }
      }
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      writes.push({ method, url, body });
      return new Response(JSON.stringify(method === 'POST' ? card('new', 'x', 'y') : deck), {
        status: method === 'POST' ? 201 : 200,
      });
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/decks/d1']}>
        <Routes>
          <Route path="/decks/:id" element={<DeckPage />} />
          <Route path="/topics/:nodeId" element={<p>página do tópico</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return writes;
}

afterEach(() => vi.unstubAllGlobals());

describe('DeckPage', () => {
  it('lista cartas e leva à revisão com o total pendente', async () => {
    setup([
      card('c1', 'あ', 'a'),
      card('c2', 'い', 'i', { state: 2, dueAt: '2099-01-01T00:00:00Z' }),
    ]);
    expect(await screen.findByText('あ')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Kana' })).toBeInTheDocument();
    expect(screen.getByText('2 cartas')).toBeInTheDocument();
    expect(screen.getByText('nova')).toBeInTheDocument();
    expect(screen.getByText(/^revisão · próxima em/)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Revisar (5)' })).toHaveAttribute(
      'href',
      '/review?deckId=d1',
    );
  });

  it('adiciona carta e limpa o formulário para a próxima', async () => {
    const writes = setup([]);
    expect(await screen.findByText(/Nenhuma carta ainda/)).toBeInTheDocument();
    const add = screen.getByRole('button', { name: 'Adicionar carta' });
    expect(add).toBeDisabled();

    await userEvent.type(screen.getByLabelText('Frente'), '  お ');
    await userEvent.type(screen.getByLabelText('Verso'), 'o');
    await userEvent.click(add);

    await waitFor(() =>
      expect(writes).toEqual([
        { method: 'POST', url: '/api/v1/items/d1/cards', body: { front: 'お', back: 'o' } },
      ]),
    );
    await waitFor(() => expect(screen.getByLabelText('Frente')).toHaveValue(''));
    expect(screen.getByLabelText('Verso')).toHaveValue('');
  });

  it('edita e apaga carta com confirmação', async () => {
    const writes = setup([card('c1', 'か', 'ka')]);
    await userEvent.click(await screen.findByRole('button', { name: 'Editar carta: か' }));
    const back = screen.getByLabelText('Verso (editando)');
    await userEvent.clear(back);
    await userEvent.type(back, 'ka (k + a)');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar carta' }));
    await waitFor(() =>
      expect(writes[0]).toEqual({
        method: 'PATCH',
        url: '/api/v1/cards/c1',
        body: { front: 'か', back: 'ka (k + a)' },
      }),
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Apagar carta: か' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('A carta “か” será apagada.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(writes[1]).toEqual({ method: 'DELETE', url: '/api/v1/cards/c1' }));
  });

  it('ajusta novas por dia e renomeia o deck', async () => {
    const writes = setup([]);
    const input = await screen.findByLabelText('Cartas novas por dia');
    expect(input).toHaveValue(20);
    await userEvent.clear(input);
    await userEvent.type(input, '10');
    const settings = input.closest('form')!;
    await userEvent.click(within(settings).getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(writes[0]).toEqual({
        method: 'PATCH',
        url: '/api/v1/items/d1',
        body: { settings: { newPerDay: 10 } },
      }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Renomear' }));
    const title = screen.getByLabelText('Nome do deck');
    await userEvent.clear(title);
    await userEvent.type(title, 'Hiragana{Enter}');
    await waitFor(() =>
      expect(writes[1]).toEqual({
        method: 'PATCH',
        url: '/api/v1/items/d1',
        body: { title: 'Hiragana' },
      }),
    );
  });

  it('apaga o deck e volta ao tópico', async () => {
    const writes = setup([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar deck' }));
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Apagar' }),
    );
    expect(await screen.findByText('página do tópico')).toBeInTheDocument();
    expect(writes).toEqual([{ method: 'DELETE', url: '/api/v1/items/d1' }]);
  });
});
