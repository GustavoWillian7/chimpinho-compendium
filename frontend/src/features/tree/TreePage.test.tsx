import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TopicNode } from './api';
import { TreePage } from './TreePage';

const node = (id: string, title: string, children: TopicNode[] = []): TopicNode => ({
  id,
  parentId: null,
  title,
  icon: null,
  color: null,
  position: 'a0',
  children,
});

const noSummary = { total: 0, decks: [] };

const noFavorites = { nodes: [], items: [] };

function mockApi(tree: TopicNode[], summary: object = noSummary, favorites: object = noFavorites) {
  const writes: { method: string; url: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url === '/api/v1/review/summary') {
        return new Response(JSON.stringify(summary));
      }
      if (method === 'GET' && url === '/api/v1/favorites') {
        return new Response(JSON.stringify(favorites));
      }
      if (method === 'GET') return new Response(JSON.stringify(tree));
      writes.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify({}), { status: method === 'POST' ? 201 : 200 });
    }),
  );
  return writes;
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <TreePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('TreePage', () => {
  it('mostra o estado vazio', async () => {
    mockApi([]);
    renderPage();
    expect(await screen.findByText('Nenhum tópico ainda. Crie o primeiro.')).toBeInTheDocument();
    expect(screen.queryByText('Cartas para hoje')).not.toBeInTheDocument();
  });

  it('mostra atalhos para favoritos', async () => {
    mockApi([node('1', 'Japonês')], noSummary, {
      nodes: [{ id: '1', title: 'Japonês' }],
      items: [
        { id: 'd1', nodeId: '1', type: 'flashcard_deck', title: 'Kana' },
        { id: 'n1', nodeId: '1', type: 'note', title: 'Partículas' },
      ],
    });
    renderPage();
    const nav = await screen.findByRole('navigation', { name: 'Favoritos' });
    const hrefs = [...nav.querySelectorAll('a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/topics/1', '/decks/d1', '/notes/n1']);
  });

  it('mostra "Cartas para hoje" quando há cartas pendentes', async () => {
    mockApi([node('1', 'Japonês')], {
      total: 18,
      decks: [
        { deckId: 'd1', nodeId: '1', title: 'Kana', due: 10, new: 5 },
        { deckId: 'd2', nodeId: '1', title: 'Kanji', due: 3, new: 0 },
      ],
    });
    renderPage();
    expect(await screen.findByText('Cartas para hoje')).toBeInTheDocument();
    expect(screen.getByText('18')).toBeInTheDocument();
    expect(screen.getByText('em 2 decks')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Revisar tudo' })).toHaveAttribute('href', '/review');
  });

  it('renderiza a hierarquia e recolhe subtópicos', async () => {
    mockApi([node('1', 'Música', [node('2', 'Violão')])]);
    renderPage();
    expect(await screen.findByText('Violão')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Recolher' }));
    expect(screen.queryByText('Violão')).not.toBeInTheDocument();
  });

  it('cria um tópico raiz', async () => {
    const writes = mockApi([]);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Novo tópico' }));
    await userEvent.type(screen.getByLabelText('Nome do tópico'), 'Estudos');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(writes[0]).toEqual({
      method: 'POST',
      url: '/api/v1/nodes',
      body: { title: 'Estudos', parentId: null },
    });
  });

  it('cria subtópico com o parentId do pai', async () => {
    const writes = mockApi([node('1', 'Música')]);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Novo subtópico: Música' }));
    await userEvent.type(screen.getByLabelText('Nome do tópico'), 'Teoria');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(writes[0]?.body).toEqual({ title: 'Teoria', parentId: '1' });
  });

  it('só apaga depois de confirmar', async () => {
    const writes = mockApi([node('1', 'Música')]);
    renderPage();
    const del = await screen.findByRole('button', { name: 'Apagar: Música' });
    await userEvent.click(del);
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }),
    );
    expect(writes).toHaveLength(0);
    await userEvent.click(del);
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Apagar' }),
    );
    await waitFor(() =>
      expect(writes[0]).toMatchObject({ method: 'DELETE', url: '/api/v1/nodes/1' }),
    );
  });
});

describe('TreePage: clique repetido', () => {
  it('cria um tópico só ao clicar várias vezes em Salvar', async () => {
    const writes = mockApi([]);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Novo tópico' }));
    await userEvent.type(screen.getByLabelText('Nome do tópico'), 'Teste');
    await userEvent.tripleClick(screen.getByRole('button', { name: 'Salvar' }));
    expect(writes).toHaveLength(1);
  });
});
