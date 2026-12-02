import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TrashPage } from './TrashPage';

const base = { deletedAt: '2026-12-01T00:00:00Z', expiresAt: '2099-01-01T00:00:00Z' };
const entries = [
  { ...base, kind: 'node', id: 'n1', title: 'Japonês', location: null, blockedBy: null },
  {
    ...base,
    kind: 'item',
    id: 'i1',
    title: 'Rascunho',
    type: 'note',
    location: 'Japonês',
    blockedBy: 'Japonês',
  },
];

function renderPage(list: unknown[] = entries) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${url}`);
      return new Response(JSON.stringify(init?.method === 'GET' ? list : { ok: true }));
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <TrashPage />
    </QueryClientProvider>,
  );
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('TrashPage', () => {
  it('restaura, e bloqueia o que depende de um tópico apagado', async () => {
    const calls = renderPage();
    expect(await screen.findByRole('button', { name: 'Restaurar: Rascunho' })).toBeDisabled();
    expect(screen.getByText('Restaure antes o tópico “Japonês”.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Restaurar: Japonês' }));
    expect(calls).toContain('POST /api/v1/trash/node/n1/restore');
  });

  it('só apaga de vez depois de confirmar', async () => {
    const calls = renderPage();
    const button = await screen.findByRole('button', { name: 'Apagar de vez: Japonês' });

    await userEvent.click(button);
    await userEvent.keyboard('{Escape}');
    expect(calls.some((c) => c.startsWith('DELETE'))).toBe(false);

    await userEvent.click(button);
    const dialog = screen.getByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Apagar de vez' }));
    expect(calls).toContain('DELETE /api/v1/trash/node/n1');
  });

  it('mostra a lixeira vazia sem o botão de esvaziar', async () => {
    renderPage([]);
    expect(await screen.findByText('A lixeira está vazia.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Esvaziar' })).not.toBeInTheDocument();
  });
});
