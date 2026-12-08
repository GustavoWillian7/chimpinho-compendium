import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, isOffline } from '../api';
import { clearSnapshot, currentSnapshot, saveSnapshot, type Snapshot } from './store';
import { syncIfStale } from './sync';
import { savedWhen } from './when';

const snap = (userId: string, generatedAt = new Date().toISOString()): Snapshot => ({
  version: 1,
  userId,
  generatedAt,
  responses: { '/api/v1/items/n1': { id: 'n1', title: 'Cavalos' } },
});

const networkDown = () =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    }),
  );

async function backOnline() {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')));
  await api('GET', '/api/v1/ping');
}

afterEach(async () => {
  await backOnline();
  await clearSnapshot();
  vi.unstubAllGlobals();
});

describe('leitura offline na api()', () => {
  it('sem rede, a leitura vem da cópia e o app fica offline', async () => {
    await saveSnapshot(snap('u1'));
    networkDown();
    const data = await api<{ title: string }>('GET', '/api/v1/items/n1');
    expect(data).toEqual({ id: 'n1', title: 'Cavalos' });
    expect(isOffline()).toBe(true);
    // Cópia: mexer no resultado não altera o que está guardado.
    data.title = 'x';
    expect((await api<{ title: string }>('GET', '/api/v1/items/n1')).title).toBe('Cavalos');
  });

  it('sem rede e fora da cópia: erro offline; escrita também', async () => {
    await saveSnapshot(snap('u1'));
    networkDown();
    await expect(api('GET', '/api/v1/search?q=x')).rejects.toMatchObject({ status: 0, code: 'offline' });
    await expect(api('PATCH', '/api/v1/items/n1', { title: 'y' })).rejects.toBeInstanceOf(ApiError);
  });

  it('com rede, ignora a cópia e sai do modo offline', async () => {
    await saveSnapshot(snap('u1'));
    networkDown();
    await api('GET', '/api/v1/items/n1');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"id":"n1","title":"Novo"}')));
    expect(await api('GET', '/api/v1/items/n1')).toEqual({ id: 'n1', title: 'Novo' });
    expect(isOffline()).toBe(false);
  });
});

describe('syncIfStale', () => {
  it('apaga a cópia de outro usuário e baixa a nova', async () => {
    await saveSnapshot(snap('outro'));
    const fresh = snap('u1');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(fresh)));
    vi.stubGlobal('fetch', fetchMock);
    await syncIfStale('u1');
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/offline/snapshot', expect.anything());
    expect(currentSnapshot()).toEqual(fresh);
  });

  it('cópia recente do mesmo usuário: não baixa de novo', async () => {
    await saveSnapshot(snap('u1'));
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await syncIfStale('u1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('cópia velha: baixa; se falhar, a antiga continua', async () => {
    const old = snap('u1', new Date(Date.now() - 60 * 60 * 1000).toISOString());
    await saveSnapshot(old);
    networkDown();
    await syncIfStale('u1');
    expect(currentSnapshot()).toEqual(old);
  });
});

describe('savedWhen', () => {
  const now = Date.parse('2026-12-08T15:00:00Z');
  it('fala em minutos, horas ou data', () => {
    expect(savedWhen('2026-12-08T14:59:50Z', now)).toBe('agora há pouco');
    expect(savedWhen('2026-12-08T14:35:00Z', now)).toBe('há 25 min');
    expect(savedWhen('2026-12-08T12:00:00Z', now)).toBe('há 3 h');
    expect(savedWhen('2026-12-03T17:05:00Z', now)).toMatch(/^em 03\/12 às \d{2}:05$/);
  });
});
