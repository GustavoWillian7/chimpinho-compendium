import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Shell } from '../../app/Shell';
import { setUnauthorizedHandler } from '../../lib/api';
import type { Note } from '../notes/api';
import { loadDraft } from '../notes/drafts';
import { NotePage } from '../notes/NotePage';
import { LoginPage } from './LoginPage';
import { clearSessionExpired, expireSession } from './useSession';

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
  content: { type: 'doc', content: [{ type: 'paragraph' }] },
};
const me = { id: 'u1', email: 'a@b.c', name: 'A' };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function setup() {
  const server = { loggedIn: true };
  const patches: Record<string, unknown>[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url === '/api/auth/sign-in/email') {
        server.loggedIn = true;
        return json({});
      }
      if (!server.loggedIn) return json({ error: 'unauthorized' }, 401);
      if (url === '/api/v1/me') return json(me);
      if (url === '/api/v1/tags') return json([]);
      if (method === 'PATCH') {
        patches.push(JSON.parse(String(init?.body)));
        return json(note);
      }
      return json(note);
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  setUnauthorizedHandler(() => expireSession(qc));
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/notes/n1']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<Shell />}>
            <Route path="notes/:id" element={<NotePage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { server, patches };
}

beforeEach(() => sessionStorage.clear());
afterEach(() => {
  vi.unstubAllGlobals();
  setUnauthorizedHandler(undefined);
  clearSessionExpired();
});

describe('sessão expirada no meio do uso', () => {
  it('volta ao login, guarda o rascunho e reenvia depois de entrar', async () => {
    const { server, patches } = setup();
    const input = await screen.findByLabelText('Título da nota');

    server.loggedIn = false; // a sessão expira enquanto a nota está aberta
    await userEvent.type(input, ' maiores');

    expect(
      await screen.findByText(/Sua sessão expirou/, {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(loadDraft('n1')).toMatchObject({ title: 'Escalas maiores' });
    expect(patches).toHaveLength(0);

    await userEvent.type(screen.getByLabelText('E-mail'), 'a@b.c');
    await userEvent.type(screen.getByLabelText('Senha'), 'senha-muito-longa');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    // De volta à nota, com o rascunho aplicado e salvo.
    expect(await screen.findByDisplayValue('Escalas maiores')).toBeInTheDocument();
    await waitFor(() => expect(patches).toEqual([{ title: 'Escalas maiores' }]));
    await waitFor(() => expect(loadDraft('n1')).toBeNull());
    expect(screen.queryByText(/Sua sessão expirou/)).not.toBeInTheDocument();
  });
});
