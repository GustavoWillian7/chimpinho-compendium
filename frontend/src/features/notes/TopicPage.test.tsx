import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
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
    const confirm = vi.spyOn(window, 'confirm');

    confirm.mockReturnValueOnce(false);
    await userEvent.click(await screen.findByRole('button', { name: 'Apagar nota: Katakana' }));
    expect(writes).toHaveLength(0);

    confirm.mockReturnValueOnce(true);
    await userEvent.click(screen.getByRole('button', { name: 'Apagar nota: Katakana' }));
    await waitFor(() => expect(writes).toEqual([{ method: 'DELETE', url: '/api/v1/items/b' }]));
    confirm.mockRestore();
  });
});
