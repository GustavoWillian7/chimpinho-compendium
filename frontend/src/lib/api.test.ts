import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, pendingWrites } from './api';

const stub = () => {
  const fetch = vi.fn(async () => new Response('{}'));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

afterEach(() => vi.unstubAllGlobals());

describe('api', () => {
  it('envia uma vez só a mesma escrita repetida enquanto está pendente', async () => {
    const fetch = stub();
    const send = () => api('POST', '/api/v1/nodes', { title: 'Teste' });
    const all = Promise.all([send(), send(), send()]);
    expect(pendingWrites()).toBe(1);
    await all;
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(pendingWrites()).toBe(0);

    // Depois da resposta, repetir é uma nova operação.
    await send();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('não descarta quando o valor vai e volta na mesma rota', async () => {
    const fetch = stub();
    await Promise.all(
      [true, false, true].map((favorite) => api('PATCH', '/api/v1/items/1', { favorite })),
    );
    expect(fetch).toHaveBeenCalledTimes(3);
  });
});
