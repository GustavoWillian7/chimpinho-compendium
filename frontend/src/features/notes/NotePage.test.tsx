import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearSnapshot, saveSnapshot } from '../../lib/offline/store';
import type { Note } from './api';
import { NotePage } from './NotePage';

const note: Note = {
  id: 'n1',
  nodeId: 't1',
  type: 'note',
  title: 'Escalas',
  position: 'V',
  createdAt: '2026-11-23T00:00:00Z',
  updatedAt: '2026-11-23T00:00:00Z',
  favorite: false,
  tags: [],
  content: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Dó maior' }] }],
  },
};

function mockApi(current: Note = note) {
  const writes: { method: string; url: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET' && url === '/api/v1/tags') return new Response('[]');
      if (method === 'GET' && url.endsWith('/backlinks')) return new Response('[]');
      if (method === 'GET') return new Response(JSON.stringify(current));
      writes.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : {} });
      return new Response(JSON.stringify(note));
    }),
  );
  return writes;
}

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/notes/n1']}>
        <Routes>
          <Route path="/notes/:id" element={<NotePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('NotePage: links [[...]]', () => {
  const linked: Note = {
    ...note,
    content: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Ver ' },
            { type: 'itemLink', attrs: { id: 'd1', label: 'Nome antigo' } },
            { type: 'text', text: ' e ' },
            { type: 'itemLink', attrs: { id: 'x1', label: 'Rascunho' } },
          ],
        },
      ],
    },
    links: [
      { id: 'd1', title: 'Kana', type: 'flashcard_deck', deleted: false },
      { id: 'x1', title: 'Rascunho', type: 'note', deleted: true },
    ],
  };

  it('mostra o título atual do destino e risca o que foi apagado', async () => {
    mockApi(linked);
    renderPage();
    const live = await screen.findByRole('link', { name: 'Kana' });
    expect(live).toHaveAttribute('href', '/decks/d1');
    const gone = await screen.findByText('Rascunho');
    expect(gone.tagName).toBe('S');
    expect(gone).toHaveAttribute('title', 'Item apagado ou na lixeira');
    expect(screen.queryByRole('link', { name: 'Rascunho' })).not.toBeInTheDocument();
  });

  it('mostra o painel "Mencionada em" vazio', async () => {
    mockApi();
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Mencionada em' })).toBeInTheDocument();
    expect(await screen.findByText(/Nenhuma nota cita esta nota ainda/)).toBeInTheDocument();
  });
});

describe('NotePage sem conexão', () => {
  afterEach(() => clearSnapshot());

  it('abre a nota da cópia offline, só para leitura', async () => {
    await saveSnapshot({
      version: 1,
      userId: 'u1',
      generatedAt: new Date().toISOString(),
      responses: {
        '/api/v1/items/n1': note,
        '/api/v1/items/n1/backlinks': [],
        '/api/v1/tags': [],
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    renderPage();
    expect(await screen.findByText('Dó maior')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Escalas')).toHaveAttribute('readonly');
    await waitFor(() => expect(screen.queryByRole('toolbar')).not.toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: 'Conteúdo da nota' })).toHaveAttribute(
      'contenteditable',
      'false',
    );
    expect(screen.getByRole('button', { name: 'Apagar nota' })).toBeDisabled();
  });
});

describe('NotePage', () => {
  it('carrega título e conteúdo da nota', async () => {
    mockApi();
    renderPage();
    expect(await screen.findByDisplayValue('Escalas')).toBeInTheDocument();
    expect(await screen.findByText('Dó maior')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Salvo');
  });

  it('restaura uma versão e mostra o conteúdo dela no editor', async () => {
    const old = { id: 'v1', title: 'Antiga', createdAt: '2026-11-20T12:00:00Z' };
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Texto de antes' }] }],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        let body: unknown = note;
        if (url === '/api/v1/tags') body = [];
        else if (url.endsWith('/restore')) body = { ...note, title: 'Antiga', content: doc };
        else if (url.endsWith('/versions')) body = [old];
        else if (url.endsWith('/versions/v1')) body = { ...old, text: 'prévia' };
        return new Response(JSON.stringify(body));
      }),
    );
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Histórico' }));
    await userEvent.click(await screen.findByRole('button', { name: /Antiga/ }));
    expect(await screen.findByText('prévia')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Restaurar esta versão' }));

    expect(await screen.findByDisplayValue('Antiga')).toBeInTheDocument();
    expect(await screen.findByText('Texto de antes')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Salvo');
  });

  it('salva o título sozinho depois de editar', async () => {
    const writes = mockApi();
    renderPage();
    const input = await screen.findByLabelText('Título da nota');
    await userEvent.type(input, ' maiores');
    expect(screen.getByRole('status')).toHaveTextContent('Alterações não salvas');
    await waitFor(() => expect(writes).toHaveLength(1), { timeout: 3000 });
    expect(writes[0]).toMatchObject({
      method: 'PATCH',
      url: '/api/v1/items/n1',
      body: { title: 'Escalas maiores' },
    });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Salvo'));
  });

  it('estrela continua acesa depois que o servidor salva o favorito', async () => {
    let favorite = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const method = init?.method ?? 'GET';
        if (method === 'GET' && url === '/api/v1/tags') return new Response('[]');
        if (method === 'PATCH') favorite = JSON.parse(String(init?.body)).favorite;
        return new Response(JSON.stringify({ ...note, favorite }));
      }),
    );
    renderPage();
    const star = await screen.findByRole('button', { name: /Escalas/ });
    await userEvent.click(star);
    await waitFor(() => expect(favorite).toBe(true));
    // Espera a mutação terminar e a página buscar a nota de novo.
    await new Promise((r) => setTimeout(r, 100));
    expect(star).toHaveAttribute('aria-pressed', 'true');
  });

  it('não envia título vazio', async () => {
    const writes = mockApi();
    renderPage();
    const input = await screen.findByLabelText('Título da nota');
    await userEvent.clear(input);
    await new Promise((r) => setTimeout(r, 1200));
    expect(writes).toHaveLength(0);
  });
});
