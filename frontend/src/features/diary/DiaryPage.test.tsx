import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Note, NoteSummary } from '../notes/api';
import { DiaryPage } from './DiaryPage';

const tree = [
  {
    id: 't1',
    parentId: null,
    title: 'Viagem',
    icon: null,
    color: null,
    position: 'V',
    children: [],
  },
];

const summary = (id: string, title: string, type = 'note'): NoteSummary => ({
  id,
  nodeId: 't1',
  type: type as NoteSummary['type'],
  title,
  position: 'V',
  createdAt: '2026-11-23T12:00:00Z',
  updatedAt: '2026-11-23T12:00:00Z',
  favorite: false,
  tags: [],
});

const content: Record<string, Note['content']> = {
  a: {
    type: 'doc',
    content: [
      {
        type: 'paragraph',
        content: [
          { type: 'text', text: 'Saí para ' },
          { type: 'text', text: 'caçar', marks: [{ type: 'bold' }] },
          { type: 'text', text: ' cedo.' },
        ],
      },
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Montanhas' }] },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'perigoso',
            marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
          },
        ],
      },
    ],
  },
  b: { type: 'doc', content: [{ type: 'paragraph' }] },
};

function setup(items: NoteSummary[], url = '/topics/t1/diary', fail = false) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (u: string) => {
      if (u === '/api/v1/nodes') return new Response(JSON.stringify(tree));
      if (u === '/api/v1/nodes/t1/items') return new Response(JSON.stringify(items));
      const id = u.split('/').pop()!;
      if (fail) return new Response('{"error":"x"}', { status: 500 });
      const s = items.find((i) => i.id === id)!;
      return new Response(JSON.stringify({ ...s, content: content[id] }));
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/topics/:nodeId/diary" element={<DiaryPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('DiaryPage', () => {
  it('mostra as notas do tópico como entradas, sem os outros tipos', async () => {
    setup([
      summary('a', 'Dia de folga'),
      summary('d', 'Cartas', 'flashcard_deck'),
      summary('b', ''),
    ]);
    expect(await screen.findByRole('heading', { name: 'Dia de folga' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Viagem' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sem título' })).toBeInTheDocument();
    expect(screen.queryByText('Cartas')).not.toBeInTheDocument();
    expect(screen.getByText('caçar').tagName).toBe('STRONG');
    // Título da nota desce um nível abaixo do título da entrada.
    expect(screen.getByRole('heading', { level: 3, name: 'Montanhas' })).toBeInTheDocument();
    expect(screen.getAllByText('23 de novembro de 2026')).toHaveLength(2);
    expect(screen.getByText('Página 1 de 1')).toBeInTheDocument();
  });

  it('não transforma link inseguro em link', async () => {
    setup([summary('a', 'Dia de folga')]);
    expect(await screen.findByText('perigoso')).toBeInTheDocument();
    expect(screen.getByText('perigoso').closest('a')).toBeNull();
  });

  it('sem nota de origem, editar leva à primeira da página', async () => {
    setup([summary('a', 'Dia de folga'), summary('b', 'Outro')]);
    const edit = await screen.findByRole('link', { name: 'Editar “Dia de folga”' });
    expect(edit).toHaveAttribute('href', '/notes/a');
  });

  it('aberto pela nota, editar volta a ela; numa página só as setas ficam desativadas', async () => {
    setup([summary('a', 'Dia de folga'), summary('b', 'Outro')], '/topics/t1/diary?note=b');
    const edit = await screen.findByRole('link', { name: 'Editar “Outro”' });
    expect(edit).toHaveAttribute('href', '/notes/b');
    expect(screen.getByRole('button', { name: 'Página anterior' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Próxima página' })).toBeDisabled();
  });

  it('avisa quando não há notas', async () => {
    setup([summary('d', 'Cartas', 'flashcard_deck')]);
    expect(await screen.findByText('Nenhuma nota para ler neste tópico.')).toBeInTheDocument();
  });

  it('avisa quando uma nota não carrega', async () => {
    setup([summary('a', 'Dia de folga')], '/topics/t1/diary', true);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível abrir o diário');
  });
});
