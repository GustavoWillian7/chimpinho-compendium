import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TopicNode } from '../tree/api';
import type { NoteSummary } from './api';
import { TopicPage } from './TopicPage';

const topic = (id: string, title: string, children: TopicNode[] = []): TopicNode => ({
  id,
  parentId: null,
  title,
  icon: null,
  color: null,
  position: 'V',
  children,
});

const tree = [topic('t1', 'Japonês', [topic('t2', 'Kanji')]), topic('t3', 'Xadrez')];

const summary = (id: string, title: string): NoteSummary => ({
  id,
  nodeId: 't1',
  type: 'note',
  title,
  position: 'V',
  createdAt: '2026-11-23T00:00:00Z',
  updatedAt: '2026-11-23T00:00:00Z',
  favorite: false,
  tags: [],
});

const notes = [summary('a', 'Hiragana'), summary('b', 'Katakana'), summary('c', 'Partículas')];

type Call = { method: string; url: string; body?: unknown };

function setup(onWrite: (c: Call) => Response = () => new Response('{}')) {
  const writes: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        if (url === '/api/v1/nodes') return new Response(JSON.stringify(tree));
        return new Response(JSON.stringify(notes));
      }
      const call = { method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined };
      writes.push(call);
      return onWrite(call);
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/topics/t1']}>
        <Routes>
          <Route path="/topics/:nodeId" element={<TopicPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return writes;
}

afterEach(() => vi.unstubAllGlobals());

describe('TopicPage — ações nas notas', () => {
  it('sobe e desce notas e desabilita nas pontas', async () => {
    const writes = setup();
    const up = await screen.findByRole('button', { name: 'Subir: Katakana' });
    expect(screen.getByRole('button', { name: 'Subir: Hiragana' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descer: Partículas' })).toBeDisabled();

    await userEvent.click(up);
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'POST',
      url: '/api/v1/items/b/move',
      body: { beforeId: 'a' },
    });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Descer: Katakana' })).toBeEnabled(),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Descer: Katakana' }));
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[1]?.body).toEqual({ afterId: 'c' });
  });

  it('move para outro tópico, sem oferecer o tópico atual', async () => {
    const writes = setup();
    await userEvent.click(
      await screen.findByRole('button', { name: 'Mover para outro tópico: Hiragana' }),
    );
    const select = screen.getByLabelText('Tópico de destino');
    const labels = [...(select as HTMLSelectElement).options].map((o) => o.value);
    expect(labels).toEqual(['t2', 't3']);

    await userEvent.selectOptions(select, 't3');
    await userEvent.click(screen.getByRole('button', { name: 'Mover' }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'POST',
      url: '/api/v1/items/a/move',
      body: { nodeId: 't3' },
    });
  });

  it('avisa quando o destino está arquivado', async () => {
    setup(() => new Response(JSON.stringify({ error: 'node_archived' }), { status: 409 }));
    await userEvent.click(
      await screen.findByRole('button', { name: 'Mover para outro tópico: Hiragana' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Mover' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('arquivado');
  });

  it('apaga com confirmação', async () => {
    const writes = setup();
    const del = await screen.findByRole('button', { name: 'Apagar nota: Katakana' });

    // Esc cancela.
    await userEvent.click(del);
    expect(screen.getByRole('alertdialog')).toHaveTextContent('A nota “Katakana” será apagada.');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(writes).toHaveLength(0);

    await userEvent.click(del);
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Apagar' }),
    );
    await waitFor(() => expect(writes).toEqual([{ method: 'DELETE', url: '/api/v1/items/b' }]));
  });
});

describe('TopicPage — checklists e links', () => {
  function setupWith(items: NoteSummary[]) {
    const writes: Call[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET';
        if (method === 'GET') {
          if (url === '/api/v1/nodes') return new Response(JSON.stringify(tree));
          return new Response(JSON.stringify(items));
        }
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        writes.push({ method, url, body });
        return new Response(JSON.stringify({ ...summary('n', 'x'), ...body }), { status: 201 });
      }),
    );
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/topics/t1']}>
          <Routes>
            <Route path="/topics/:nodeId" element={<TopicPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    return writes;
  }

  it('mostra o progresso da checklist e abre o link direto da lista', async () => {
    setupWith([
      { ...summary('c', 'Deploy'), type: 'checklist', progress: { done: 2, total: 5 } },
      { ...summary('l', 'FSRS'), type: 'link', url: 'https://www.github.com/fsrs' },
    ]);
    expect(await screen.findByLabelText('checklist: 2 de 5')).toHaveTextContent('2/5');
    expect(screen.getByRole('link', { name: /Deploy/ })).toHaveAttribute('href', '/checklists/c');
    expect(screen.getByRole('link', { name: /FSRS/ })).toHaveAttribute('href', '/links/l');
    const open = screen.getByRole('link', { name: 'Abrir github.com' });
    expect(open).toHaveAttribute('href', 'https://www.github.com/fsrs');
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('cria link pelo formulário, usando o domínio quando não há título', async () => {
    const writes = setupWith([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Novo link' }));
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Endereço (URL)' }),
      'docs.rs/ts-fsrs',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Salvar link' }));

    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'POST',
      url: '/api/v1/nodes/t1/items',
      body: {
        type: 'link',
        title: 'docs.rs',
        content: { type: 'link', url: 'https://docs.rs/ts-fsrs' },
      },
    });
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Salvar link' })).not.toBeInTheDocument(),
    );
  });

  it('recusa URL inválida no formulário', async () => {
    const writes = setupWith([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Novo link' }));
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Endereço (URL)' }),
      'javascript:alert(1)',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Salvar link' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Endereço inválido');
    expect(writes).toHaveLength(0);
  });

  it('cria checklist com o tipo certo', async () => {
    const writes = setupWith([]);
    await userEvent.click(await screen.findByRole('button', { name: 'Nova checklist' }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]?.body).toEqual({ type: 'checklist', title: 'Nova checklist' });
  });
});
