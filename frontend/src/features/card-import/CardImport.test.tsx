import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardImportSection } from './CardImportSection';
import { DeckImport } from './DeckImport';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function file(path: string, text: string) {
  const f = new File([text], path.split('/').pop()!, { type: 'text/plain' });
  // O jsdom não implementa Blob.text() nem o caminho relativo da escolha de pasta.
  f.text = async () => text;
  Object.defineProperty(f, 'webkitRelativePath', { value: path.includes('/') ? path : '' });
  return f;
}

type Body = { dryRun: boolean; cards?: unknown[] };

function renderWith(ui: ReactNode, handler: (url: string, body: Body) => Response) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) =>
    handler(url, init?.body ? JSON.parse(init.body as string) : undefined),
  );
  vi.stubGlobal('fetch', fetch);
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
  return fetch;
}

const bodies = (fetch: ReturnType<typeof vi.fn>, url: string) =>
  fetch.mock.calls.filter(([u]) => u === url).map(([, init]) => JSON.parse(init.body));

afterEach(() => vi.unstubAllGlobals());

describe('CardImportSection', () => {
  const tree = [{ id: 'n1', parentId: null, title: 'Concursos', children: [] }];
  const result = (dryRun: boolean) => ({
    topicsCreated: 2,
    decksCreated: 1,
    added: 2,
    skipped: 1,
    groups: [
      { topics: ['TCE-GO', 'DevOps'], deck: 'DevOps', deckId: dryRun ? null : 'd1', newDeck: true, added: 2, skipped: 1 },
    ],
  });

  it('mostra a prévia da pasta e importa no tópico escolhido', async () => {
    const fetch = renderWith(<CardImportSection />, (url, body) =>
      url === '/api/v1/nodes' ? json(tree) : json(result(body.dryRun)),
    );
    await screen.findByRole('option', { name: 'Concursos' });
    await userEvent.selectOptions(screen.getByLabelText('Colocar dentro de'), 'n1');
    await userEvent.upload(screen.getByLabelText('Escolher pasta'), [
      file('TCE-GO/DevOps/devops-01.txt', 'Título\nP: a\nR: 1\nP: b\nR: 2\nR: solta'),
      file('TCE-GO/DevOps/devops-02.txt', 'P: c\nR: 3'),
      file('TCE-GO/apostila.pdf', '%PDF'),
    ]);

    expect(await screen.findByText('DevOps')).toBeInTheDocument();
    expect(screen.getByText(/2 novos, 1 já existiam/)).toBeInTheDocument();
    expect(screen.getByText('2 tópicos novos')).toBeInTheDocument();
    expect(screen.getByText(/devops-01.txt, linha 6: solta/)).toBeInTheDocument();
    expect(screen.getByText('TCE-GO/apostila.pdf')).toBeInTheDocument();
    const [preview] = bodies(fetch, '/api/v1/import/cards');
    expect(preview).toEqual({
      parentId: 'n1',
      dryRun: true,
      groups: [
        {
          topics: ['TCE-GO', 'DevOps'],
          deck: 'DevOps',
          cards: [
            { front: 'a', back: '1' },
            { front: 'b', back: '2' },
            { front: 'c', back: '3' },
          ],
        },
      ],
    });

    await userEvent.click(screen.getByRole('button', { name: 'Importar 2 cartões' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Importados: 2 cartões. 1 já existiam e foram pulados.',
    );
    expect(bodies(fetch, '/api/v1/import/cards').at(-1)).toMatchObject({ parentId: 'n1', dryRun: false });
  });

  it('avisa quando nenhum arquivo tem cartões, sem chamar o servidor', async () => {
    const fetch = renderWith(<CardImportSection />, () => json(tree));
    await userEvent.upload(screen.getByLabelText('Escolher arquivos'), [file('notas.txt', 'texto livre')]);
    expect(await screen.findByText('Nenhum cartão encontrado nesses arquivos.')).toBeInTheDocument();
    expect(bodies(fetch, '/api/v1/import/cards')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Importar 0 cartões' })).toBeDisabled();
  });
});

describe('DeckImport', () => {
  it('acrescenta ao deck o que a prévia mostrou', async () => {
    const fetch = renderWith(<DeckImport deckId="d1" />, () => json({ added: 1, skipped: 1 }));
    await userEvent.upload(screen.getByLabelText('Importar cartões de arquivo'), [
      file('anki.txt', '#separator:tab\n#html:false\ncat\tgato\ndog\tcachorro\n'),
    ]);
    expect(await screen.findByText('2 cartões: 1 novo, 1 já existiam')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Importar 1 cartão' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Importados: 1 cartão. 1 já existiam');
    const calls = bodies(fetch, '/api/v1/items/d1/cards/import');
    expect(calls.map((c) => c.dryRun)).toEqual([true, false]);
    expect(calls[1].cards).toEqual([
      { front: 'cat', back: 'gato' },
      { front: 'dog', back: 'cachorro' },
    ]);
  });
});
