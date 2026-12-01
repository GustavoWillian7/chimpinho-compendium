import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LinkItem } from './api';
import { LinkPage } from './LinkPage';

const link = (url: string, description?: string): LinkItem => ({
  id: 'l1',
  nodeId: 't1',
  type: 'link',
  title: 'FSRS',
  position: 'a0',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  favorite: false,
  tags: [],
  url,
  content: { type: 'link', url, ...(description && { description }) },
});

type Call = { method: string; url: string; body?: unknown };

function setup(item: LinkItem, respond: () => Response = () => new Response(JSON.stringify(item))) {
  const writes: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        if (url === '/api/v1/items/l1') return new Response(JSON.stringify(item));
        return new Response('[]');
      }
      writes.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return respond();
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/links/l1']}>
        <Routes>
          <Route path="/links/:id" element={<LinkPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return writes;
}

afterEach(() => vi.unstubAllGlobals());

describe('LinkPage', () => {
  it('abre o link em outra aba, sem passar referência', async () => {
    setup(link('https://www.github.com/open-spaced-repetition'));
    const open = await screen.findByRole('link', { name: /Abrir link/ });
    expect(open).toHaveAttribute('href', 'https://www.github.com/open-spaced-repetition');
    expect(open).toHaveAttribute('target', '_blank');
    expect(open).toHaveAttribute('rel', 'noopener noreferrer');
    expect(open).toHaveTextContent('github.com');
  });

  it('não vira link clicável se a URL não for http(s)', async () => {
    setup(link('javascript:alert(1)'));
    expect(await screen.findByRole('heading', { name: 'FSRS' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Abrir link/ })).not.toBeInTheDocument();
  });

  it('salva URL (completando o https://) e descrição', async () => {
    const writes = setup(link('https://example.com'));
    const url = await screen.findByRole('textbox', { name: 'Endereço (URL)' });
    const save = screen.getByRole('button', { name: 'Salvar' });
    expect(save).toBeDisabled();

    await userEvent.clear(url);
    await userEvent.type(url, 'docs.rs/ts-fsrs');
    await userEvent.type(screen.getByRole('textbox', { name: 'Descrição (opcional)' }), 'lib');
    await userEvent.click(save);

    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toEqual({
      method: 'PATCH',
      url: '/api/v1/items/l1',
      body: { content: { type: 'link', url: 'https://docs.rs/ts-fsrs', description: 'lib' } },
    });
  });

  it('recusa URL inválida sem chamar o servidor', async () => {
    const writes = setup(link('https://example.com'));
    const url = await screen.findByRole('textbox', { name: 'Endereço (URL)' });
    await userEvent.clear(url);
    await userEvent.type(url, 'javascript:alert(1)');
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Endereço inválido');
    expect(writes).toHaveLength(0);
  });
});
