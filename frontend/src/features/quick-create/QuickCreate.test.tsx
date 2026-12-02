import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuickCreate } from './QuickCreate';

const topic = (id: string, title: string) => ({ id, title, children: [] });

function renderAt(path: string) {
  const writes: { url: string; body: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'GET') {
        return new Response(JSON.stringify([topic('t1', 'Xadrez'), topic('t2', 'Flauta')]));
      }
      writes.push({ url, body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify({ id: 'novo', type: 'note' }));
    }),
  );
  const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <input aria-label="campo" />
        <Where />
        <QuickCreate />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return writes;
}

afterEach(() => vi.unstubAllGlobals());

describe('QuickCreate', () => {
  it('abre com N (menos digitando) e cria uma nota no tópico aberto', async () => {
    const writes = renderAt('/topics/t2');
    await userEvent.type(screen.getByLabelText('campo'), 'n');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.click(document.body);
    await userEvent.keyboard('n');
    await userEvent.keyboard('1');
    expect(await screen.findByRole('option', { name: 'Flauta' })).toHaveProperty('selected', true);
    await userEvent.type(screen.getByLabelText('Título (opcional)'), 'Escalas{Enter}');

    expect(writes).toEqual([
      { url: '/api/v1/nodes/t2/items', body: { type: 'note', title: 'Escalas' } },
    ]);
    expect(screen.getByTestId('where')).toHaveTextContent('/notes/novo');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('abre com o foco na primeira opção, mesmo no modo estrito', async () => {
    render(
      <StrictMode>
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter>
            <QuickCreate />
          </MemoryRouter>
        </QueryClientProvider>
      </StrictMode>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }));
    expect(screen.getByRole('button', { name: 'nota' })).toHaveFocus();
  });

  it('cria um tópico na raiz fora de um tópico; Esc fecha', async () => {
    const writes = renderAt('/');
    const button = screen.getByRole('button', { name: 'Criar' });
    await userEvent.click(button);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await userEvent.click(button);
    await userEvent.click(screen.getByRole('button', { name: 'tópico' }));
    await userEvent.type(screen.getByLabelText('Nome do tópico'), 'Japonês{Enter}');
    expect(writes).toEqual([{ url: '/api/v1/nodes', body: { title: 'Japonês', parentId: null } }]);
  });
});
