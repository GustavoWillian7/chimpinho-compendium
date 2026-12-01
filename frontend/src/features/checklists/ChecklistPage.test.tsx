import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Checklist, ChecklistEntry } from './api';
import { ChecklistPage } from './ChecklistPage';

const entry = (id: string, text: string, done = false): ChecklistEntry => ({ id, text, done });

const checklist = (entries: ChecklistEntry[]): Checklist => ({
  id: 'c1',
  nodeId: 't1',
  type: 'checklist',
  title: 'Deploy',
  position: 'a0',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
  favorite: false,
  tags: [],
  content: { type: 'checklist', entries },
});

type Call = { method: string; url: string; body?: { content?: { entries: ChecklistEntry[] } } };

/** `respond` decide a resposta de cada escrita (pode segurar a promise para simular rede lenta). */
function setup(
  entries: ChecklistEntry[],
  respond: (c: Call) => Promise<Response> | Response = () => new Response('{}'),
) {
  const writes: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        if (url === '/api/v1/items/c1') return new Response(JSON.stringify(checklist(entries)));
        return new Response('[]');
      }
      const call = { method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined };
      writes.push(call);
      return respond(call);
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/checklists/c1']}>
        <Routes>
          <Route path="/checklists/:id" element={<ChecklistPage />} />
          <Route path="/topics/:nodeId" element={<p>página do tópico</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return writes;
}

const sentEntries = (c: Call | undefined) => c?.body?.content?.entries;

afterEach(() => vi.unstubAllGlobals());

describe('ChecklistPage', () => {
  it('mostra o progresso e salva a lista inteira ao marcar', async () => {
    const writes = setup([entry('a', 'Rodar testes', true), entry('b', 'Subir versão')]);
    expect(await screen.findByText('1 de 2')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Subir versão' }));
    expect(screen.getByText('2 de 2')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Checklist completa!');

    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]).toMatchObject({ method: 'PATCH', url: '/api/v1/items/c1' });
    expect(sentEntries(writes[0])).toEqual([
      entry('a', 'Rodar testes', true),
      entry('b', 'Subir versão', true),
    ]);
  });

  it('adiciona entradas pelo campo e limpa para a próxima', async () => {
    const writes = setup([]);
    expect(await screen.findByText(/Nenhuma entrada ainda/)).toBeInTheDocument();

    const input = screen.getByRole('textbox', { name: 'Nova entrada' });
    await userEvent.type(input, '  Avisar o time  {Enter}');
    expect(input).toHaveValue('');
    expect(screen.getByRole('checkbox', { name: 'Avisar o time' })).not.toBeChecked();

    await waitFor(() => expect(writes).toHaveLength(1));
    expect(sentEntries(writes[0])).toEqual([
      expect.objectContaining({ text: 'Avisar o time', done: false }),
    ]);
  });

  it('edita e apaga entradas', async () => {
    const writes = setup([entry('a', 'Rodar tetes'), entry('b', 'Subir versão')]);
    await userEvent.click(
      await screen.findByRole('button', { name: 'Editar entrada: Rodar tetes' }),
    );
    const field = screen.getByRole('textbox', { name: 'Texto da entrada' });
    await userEvent.clear(field);
    await userEvent.type(field, 'Rodar testes{Enter}');
    expect(screen.getByRole('checkbox', { name: 'Rodar testes' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Apagar entrada: Subir versão' }));
    await waitFor(() =>
      expect(sentEntries(writes[writes.length - 1])).toEqual([entry('a', 'Rodar testes')]),
    );
  });

  it('não manda duas gravações ao mesmo tempo e envia o estado mais recente', async () => {
    let release!: () => void;
    const firstDone = new Promise<void>((r) => (release = r));
    const writes = setup([entry('a', 'Um'), entry('b', 'Dois'), entry('c', 'Três')], async (c) => {
      // A primeira gravação fica presa até liberar.
      if (sentEntries(c)?.filter((e) => e.done).length === 1) await firstDone;
      return new Response('{}');
    });

    await userEvent.click(await screen.findByRole('checkbox', { name: 'Um' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Dois' }));
    await userEvent.click(screen.getByRole('checkbox', { name: 'Três' }));
    expect(writes).toHaveLength(1);

    release();
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(sentEntries(writes[1])?.every((e) => e.done)).toBe(true);
  });

  it('"Desmarcar tudo" pede confirmação e recomeça a lista', async () => {
    const writes = setup([entry('a', 'Um', true), entry('b', 'Dois', true)]);
    const reset = await screen.findByRole('button', { name: 'Desmarcar tudo' });

    await userEvent.click(reset);
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }),
    );
    expect(writes).toHaveLength(0);

    await userEvent.click(reset);
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Desmarcar' }),
    );
    expect(screen.getByText('0 de 2')).toBeInTheDocument();
    expect(reset).toBeDisabled();
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(sentEntries(writes[0])?.some((e) => e.done)).toBe(false);
  });

  it('avisa quando não consegue salvar e mantém o que foi marcado', async () => {
    setup([entry('a', 'Um')], () => new Response('{"error":"x"}', { status: 500 }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Um' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar');
    expect(screen.getByRole('checkbox', { name: 'Um' })).toBeChecked();
  });
});
