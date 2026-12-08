import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Stats } from './api';
import { heatLevel } from './charts';
import { formatDuration, StatsPage } from './StatsPage';

function days(n: number, to = '2026-12-08') {
  const out = [];
  const end = new Date(`${to}T00:00:00Z`);
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(end);
    d.setUTCDate(d.getUTCDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function stats(period: number, deckId: string | null = null): Stats {
  const perDay = days(period).map((date) => ({ date, reviews: 0, correct: 0, timeMs: 0 }));
  perDay[perDay.length - 1] = { date: '2026-12-08', reviews: 10, correct: 9, timeMs: 65 * 60_000 };
  return {
    period: { days: period, from: perDay[0]!.date, to: '2026-12-08' },
    summary: { reviews: 10, accuracy: 0.9, timeMs: 65 * 60_000, studiedDays: 1, checklists: 2 },
    streak: { current: 3, best: 12 },
    perDay,
    calendar: days(365).map((date) => ({ date, reviews: date === '2026-12-08' ? 10 : 0 })),
    forecast: days(14, '2026-12-21').map((date, i) => ({ date, due: i === 0 ? 5 : 1 })),
    cards: { new: 4, learning: 2, young: 6, mature: 8, total: 20 },
    collection: { notes: 12, decks: 2, checklists: 3, links: 4, tags: 5 },
    decks: [
      { id: 'd1', title: 'Kana' },
      { id: 'd2', title: 'Kanji' },
    ],
    deckId,
  };
}

function setup(path = '/stats', override?: Partial<Stats>) {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      urls.push(url);
      const q = new URL(url, 'http://x').searchParams;
      const body = { ...stats(Number(q.get('days')), q.get('deckId')), ...override };
      return new Response(JSON.stringify(body));
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/stats" element={<StatsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return urls;
}

afterEach(() => vi.unstubAllGlobals());

describe('StatsPage', () => {
  it('mostra os números do estudo, o acervo e os estágios', async () => {
    const urls = setup();
    expect(await screen.findByText('90%')).toBeInTheDocument();
    expect(urls[0]).toBe('/api/v1/stats?days=30');
    expect(screen.getByText('1 h 05 min')).toBeInTheDocument();
    expect(screen.getByText('3 dias')).toBeInTheDocument();
    expect(screen.getByText('Recorde: 12 dias')).toBeInTheDocument();
    expect(screen.getByText('2 checklists concluídas')).toBeInTheDocument();
    expect(screen.getByText('Maduros').closest('li')).toHaveTextContent('8');
    expect(screen.getByText('Notas').closest('div')).toHaveTextContent('12');
    expect(screen.getByRole('img', { name: 'Estudou em 1 dia no último ano.' })).toBeInTheDocument();
  });

  it('30 dias: uma barra por dia, hoje em destaque; previsão destaca o primeiro dia', async () => {
    setup();
    await screen.findByText('90%');
    const [history, forecast] = [
      screen.getByRole('region', { name: 'Revisões por dia' }),
      screen.getByRole('region', { name: 'Cartões a vencer (próximos 14 dias)' }),
    ];
    const bars = within(history).getAllByTestId('bar');
    expect(bars).toHaveLength(30);
    expect(bars.at(-1)!.firstElementChild).toHaveClass('bg-yellow');
    expect(bars.at(-1)!.firstElementChild).toHaveStyle({ height: '100%' });
    expect(within(forecast).getAllByTestId('bar')[0]!.firstElementChild).toHaveClass('bg-yellow');
    expect(within(forecast).getByText('Hoje: 5 cartões')).toBeInTheDocument();
  });

  it('a dica mostra o dia sob o cursor', async () => {
    setup();
    await screen.findByText('90%');
    const history = screen.getByRole('region', { name: 'Revisões por dia' });
    await userEvent.hover(within(history).getAllByTestId('bar').at(-1)!);
    expect(within(history).getByText('08/12: 10 revisões, 90% de acerto')).toBeInTheDocument();
  });

  it('1 ano: agrupa por semana; a última termina hoje', async () => {
    setup('/stats?days=365');
    await screen.findByText('90%');
    const history = screen.getByRole('region', { name: 'Revisões por semana' });
    const bars = within(history).getAllByTestId('bar');
    expect(bars).toHaveLength(53);
    await userEvent.hover(bars.at(-1)!);
    // 365 = 52 semanas + 1 dia: a primeira barra é o dia que sobra.
    expect(within(history).getByText('semana de 02/12: 10 revisões, 90% de acerto')).toBeInTheDocument();
  });

  it('filtros mudam a consulta e ficam na URL', async () => {
    const urls = setup();
    await screen.findByText('90%');
    await userEvent.click(screen.getByRole('radio', { name: '7 dias' }));
    await waitFor(() => expect(urls).toContain('/api/v1/stats?days=7'));
    expect(screen.getByRole('radio', { name: '7 dias' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Deck' }), 'd2');
    await waitFor(() => expect(urls).toContain('/api/v1/stats?days=7&deckId=d2'));
  });

  it('sem revisões, o acerto aparece como traço', async () => {
    setup('/stats', {
      summary: { reviews: 0, accuracy: null, timeMs: 0, studiedDays: 0, checklists: 0 },
    });
    expect(await screen.findByText('–')).toBeInTheDocument();
    expect(screen.getByText('0 s')).toBeInTheDocument();
  });

  it('avisa quando falha', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"x"}', { status: 500 })));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/stats']}>
          <StatsPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByText('Não foi possível carregar as estatísticas.')).toBeInTheDocument();
  });
});

describe('auxiliares', () => {
  it('formatDuration', () => {
    expect(formatDuration(45_000)).toBe('45 s');
    expect(formatDuration(12 * 60_000)).toBe('12 min');
    expect(formatDuration(125 * 60_000)).toBe('2 h 05 min');
  });

  it('heatLevel: zero é 0; o dia mais cheio é 4', () => {
    expect(heatLevel(0, 10)).toBe(0);
    expect(heatLevel(1, 10)).toBe(1);
    expect(heatLevel(5, 10)).toBe(2);
    expect(heatLevel(10, 10)).toBe(4);
  });
});
