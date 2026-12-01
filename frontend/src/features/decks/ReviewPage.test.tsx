import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { QueueCard } from './api';
import { ReviewPage } from './ReviewPage';

const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

const qcard = (id: string, front: string, back: string): QueueCard => ({
  id,
  deckId: 'd1',
  front,
  back,
  position: 'a0',
  state: 0,
  dueAt: new Date().toISOString(),
  reps: 0,
  lapses: 0,
  lastReviewAt: null,
  next: {
    again: inMinutes(1),
    hard: inMinutes(6),
    good: inMinutes(10),
    easy: inMinutes(60 * 24 * 4),
  },
});

function setup(queues: QueueCard[][]) {
  const reviews: { url: string; body: { rating: number; elapsedMs: number } }[] = [];
  const queueUrls: string[] = [];
  let fetches = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url.startsWith('/api/v1/review/queue')) {
        queueUrls.push(url);
        const cards = queues[Math.min(fetches, queues.length - 1)];
        fetches += 1;
        return new Response(JSON.stringify({ cards }));
      }
      if (method === 'POST') {
        reviews.push({ url, body: JSON.parse(String(init?.body)) });
        return new Response('{}');
      }
      return new Response(JSON.stringify({ total: 0, decks: [] }));
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/review?deckId=d1']}>
        <Routes>
          <Route path="/review" element={<ReviewPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { reviews, queueUrls };
}

afterEach(() => vi.unstubAllGlobals());

describe('ReviewPage', () => {
  it('mostra a frente, revela o verso e responde com os intervalos', async () => {
    const { reviews, queueUrls } = setup([[qcard('c1', 'あ', 'a'), qcard('c2', 'い', 'i')], []]);

    expect(await screen.findByText('あ')).toBeInTheDocument();
    expect(queueUrls[0]).toBe('/api/v1/review/queue?deckId=d1');
    expect(screen.queryByText('a')).not.toBeInTheDocument();
    expect(screen.getByText('2 cartas na fila')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Mostrar resposta' }));
    expect(screen.getByText('a')).toBeInTheDocument();
    const good = screen.getByRole('button', { name: /Bom/ });
    expect(good).toHaveTextContent('10 min');
    expect(screen.getByRole('button', { name: /Fácil/ })).toHaveTextContent('4 d');

    await userEvent.click(good);
    expect(await screen.findByText('い')).toBeInTheDocument();
    expect(reviews[0]?.url).toBe('/api/v1/cards/c1/review');
    expect(reviews[0]?.body.rating).toBe(3);
    expect(reviews[0]?.body.elapsedMs).toBeGreaterThanOrEqual(0);

    await userEvent.click(screen.getByRole('button', { name: 'Mostrar resposta' }));
    await userEvent.click(screen.getByRole('button', { name: /Errei/ }));

    // Fila local vazia: busca de novo; sem mais cartas, encerra.
    expect(await screen.findByText('Nada para revisar agora.')).toBeInTheDocument();
    expect(screen.getByText('Você revisou 2 cartas.')).toBeInTheDocument();
    expect(reviews.map((r) => r.body.rating)).toEqual([3, 1]);
    expect(queueUrls).toHaveLength(2);
  });

  it('carta errada que vence logo volta depois da nova busca', async () => {
    const c1 = qcard('c1', 'う', 'u');
    const { reviews } = setup([[c1], [c1], []]);
    await screen.findByText('う');
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar resposta' }));
    await userEvent.click(screen.getByRole('button', { name: /Errei/ }));

    // Volta a mesma carta (aprendizado), com a frente escondida de novo.
    await waitFor(() => expect(reviews).toHaveLength(1));
    expect(await screen.findByText('う')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mostrar resposta' })).toBeInTheDocument();
  });

  it('atalhos de teclado: espaço revela, 1–4 respondem', async () => {
    const { reviews } = setup([[qcard('c1', 'え', 'e')], []]);
    await screen.findByText('え');
    await userEvent.keyboard(' ');
    expect(screen.getByText('e')).toBeInTheDocument();
    await userEvent.keyboard('4');
    await waitFor(() => expect(reviews[0]?.body.rating).toBe(4));
  });

  it('sem cartas, mostra que não há nada para revisar', async () => {
    setup([[]]);
    expect(await screen.findByText('Nada para revisar agora.')).toBeInTheDocument();
    expect(screen.queryByText(/Você revisou/)).not.toBeInTheDocument();
  });
});
