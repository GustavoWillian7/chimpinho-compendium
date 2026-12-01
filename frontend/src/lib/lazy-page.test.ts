import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lazyPage } from './lazy-page';

const Page = () => null;

describe('lazyPage', () => {
  const reload = vi.fn();

  beforeEach(() => {
    sessionStorage.clear();
    vi.stubGlobal('location', { reload });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    reload.mockReset();
  });

  it('devolve o componente carregado', async () => {
    await expect(lazyPage(async () => Page)()).resolves.toEqual({ Component: Page });
    expect(reload).not.toHaveBeenCalled();
  });

  it('recarrega uma vez se o chunk falhar e depois desiste', async () => {
    const fail = lazyPage(() => Promise.reject(new Error('chunk 404')));

    void fail(); // fica pendente: a página está recarregando
    await Promise.resolve();
    expect(reload).toHaveBeenCalledTimes(1);

    await expect(fail()).rejects.toThrow('chunk 404');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('libera nova tentativa depois de um carregamento bem-sucedido', async () => {
    sessionStorage.setItem('cc:chunk-reload', '1');
    await lazyPage(async () => Page)();
    void lazyPage(() => Promise.reject(new Error('x')))();
    await Promise.resolve();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
