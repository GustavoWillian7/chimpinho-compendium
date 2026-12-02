import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataSection } from './DataSection';

function renderSection() {
  const fetch = vi.fn(
    async () => new Response(JSON.stringify({ nodes: 2, items: 1, cards: 0, inTrash: 3 })),
  );
  vi.stubGlobal('fetch', fetch);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DataSection />
    </QueryClientProvider>,
  );
  return fetch;
}

const upload = (text: string) => {
  const file = new File([text], 'b.json', { type: 'application/json' });
  // O jsdom não implementa Blob.text(), que os navegadores têm.
  file.text = async () => text;
  return userEvent.upload(screen.getByLabelText('Importar um backup (.json)'), file);
};

afterEach(() => vi.unstubAllGlobals());

describe('DataSection', () => {
  it('envia o arquivo e resume o que entrou', async () => {
    const fetch = renderSection();
    await upload('{"app":"x"}');
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Importados: 2 tópicos, 1 itens e 0 cartas. 3 estão na lixeira: restaure por lá.',
    );
    expect(fetch).toHaveBeenCalledWith(
      '/api/v1/import',
      expect.objectContaining({ method: 'POST', body: '{"app":"x"}' }),
    );
  });

  it('avisa quando o arquivo não é JSON, sem enviar nada', async () => {
    const fetch = renderSection();
    await upload('isto não é json');
    expect(await screen.findByRole('alert')).toHaveTextContent('não é um backup válido');
    expect(fetch).not.toHaveBeenCalled();
  });
});
