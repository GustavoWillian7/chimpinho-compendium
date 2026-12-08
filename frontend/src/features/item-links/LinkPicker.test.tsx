import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LinkedItem } from './api';
import { LinkPicker } from './LinkPicker';

const targets: LinkedItem[] = [
  { id: 'n2', type: 'note', title: 'Cavalos', nodeId: 't1', nodeTitle: 'Fauna' },
  { id: 'd1', type: 'flashcard_deck', title: 'Kana', nodeId: 't2', nodeTitle: 'Japonês' },
];

function setup(result: LinkedItem[] | 'error' = targets) {
  const urls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      urls.push(url);
      if (result === 'error') return new Response('{"error":"internal_error"}', { status: 500 });
      return new Response(JSON.stringify(result));
    }),
  );
  const onPick = vi.fn();
  const onCancel = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <button type="button">fora</button>
      <LinkPicker anchor={null} excludeId="n1" onPick={onPick} onCancel={onCancel} />
    </QueryClientProvider>,
  );
  return { urls, onPick, onCancel };
}

afterEach(() => vi.unstubAllGlobals());

describe('LinkPicker', () => {
  it('abre com o foco na busca e lista notas e decks com o tópico', async () => {
    const { urls } = setup();
    const input = screen.getByRole('combobox', { name: 'Buscar nota ou deck pelo título' });
    expect(input).toHaveFocus();
    expect(await screen.findByRole('option', { name: /Cavalos/ })).toHaveTextContent('nota · Fauna');
    expect(screen.getByRole('option', { name: /Kana/ })).toHaveTextContent('deck · Japonês');
    expect(urls[0]).toBe('/api/v1/link-targets?exclude=n1');
  });

  it('busca pelo texto digitado', async () => {
    const { urls } = setup();
    await userEvent.type(screen.getByRole('combobox'), 'cav');
    await waitFor(() => expect(urls).toContain('/api/v1/link-targets?exclude=n1&q=cav'));
  });

  it('setas e Enter escolhem', async () => {
    const { onPick } = setup();
    await screen.findByRole('option', { name: /Kana/ });
    await userEvent.keyboard('{ArrowDown}');
    expect(screen.getByRole('option', { name: /Kana/ })).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Enter}');
    expect(onPick).toHaveBeenCalledWith(targets[1]);
  });

  it('clique escolhe', async () => {
    const { onPick } = setup();
    await userEvent.click(await screen.findByRole('option', { name: /Cavalos/ }));
    expect(onPick).toHaveBeenCalledWith(targets[0]);
  });

  it('Esc cancela devolvendo o foco; clicar fora cancela sem devolver', async () => {
    const { onCancel } = setup();
    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenLastCalledWith(true);
    await userEvent.click(screen.getByRole('button', { name: 'fora' }));
    expect(onCancel).toHaveBeenLastCalledWith(false);
  });

  it('avisa quando não acha nada', async () => {
    setup([]);
    expect(await screen.findByText('Nada encontrado.')).toBeInTheDocument();
  });

  it('avisa quando a busca falha', async () => {
    setup('error');
    expect(await screen.findByText('Não foi possível buscar. Tente de novo.')).toBeInTheDocument();
  });
});
