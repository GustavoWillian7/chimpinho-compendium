import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FavoriteButton } from './FavoriteButton';
import { TagEditor } from './TagEditor';

type Put = { url: string; names: string[] };

function setup({ fail = false } = {}) {
  const puts: Put[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/v1/tags') {
        return new Response(JSON.stringify([{ id: 't1', name: 'JLPT', count: 3 }]));
      }
      const { names } = JSON.parse(String(init?.body)) as { names: string[] };
      puts.push({ url, names });
      if (fail) return new Response(JSON.stringify({ error: 'internal_error' }), { status: 500 });
      return new Response(JSON.stringify(names.map((name, i) => ({ id: `n${i}`, name }))));
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <TagEditor itemId="i1" tags={[{ id: 'a', name: 'gramática' }]} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return puts;
}

const chips = () =>
  within(screen.getByRole('list', { name: 'Tags' }))
    .queryAllByRole('link')
    .map((l) => l.textContent);

afterEach(() => vi.unstubAllGlobals());

describe('TagEditor', () => {
  it('adiciona com Enter, reaproveita a grafia existente e ignora repetidas', async () => {
    const puts = setup();
    const input = screen.getByLabelText('Adicionar tag');
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/v1/tags', expect.anything()));

    await userEvent.type(input, 'jlpt{Enter}');
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ url: '/api/v1/items/i1/tags', names: ['gramática', 'JLPT'] });
    await waitFor(() => expect(chips()).toEqual(['#gramática', '#JLPT']));

    await userEvent.type(input, 'GRAMÁTICA{Enter}');
    expect(puts).toHaveLength(1);
    expect(input).toHaveValue('');
  });

  it('vírgula também adiciona; backspace no campo vazio remove a última', async () => {
    const puts = setup();
    const input = screen.getByLabelText('Adicionar tag');
    await userEvent.type(input, 'verbos,');
    await waitFor(() => expect(chips()).toEqual(['#gramática', '#verbos']));
    await userEvent.type(input, '{Backspace}');
    await waitFor(() => expect(puts.at(-1)?.names).toEqual(['gramática']));
  });

  it('remove pelo botão e cada tag leva à busca filtrada', async () => {
    const puts = setup();
    expect(screen.getByRole('link', { name: '#gramática' })).toHaveAttribute(
      'href',
      '/search?tag=gram%C3%A1tica',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Remover tag: gramática' }));
    await waitFor(() => expect(puts[0]?.names).toEqual([]));
  });

  it('desfaz e avisa se o servidor recusar', async () => {
    setup({ fail: true });
    await userEvent.type(screen.getByLabelText('Adicionar tag'), 'nova{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar as tags.');
    expect(chips()).toEqual(['#gramática']);
  });
});

describe('FavoriteButton', () => {
  it('alterna na hora e volta se falhar', async () => {
    let reject: (e: Error) => void = () => {};
    const onChange = vi.fn(
      () =>
        new Promise((_, rej) => {
          reject = rej;
        }),
    );
    render(<FavoriteButton favorite={false} title="Kana" onChange={onChange} />);
    const button = screen.getByRole('button', { name: 'Favorito: Kana' });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(button);
    expect(onChange).toHaveBeenCalledWith(true);
    expect(button).toHaveAttribute('aria-pressed', 'true');

    reject(new Error('x'));
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
  });
});
