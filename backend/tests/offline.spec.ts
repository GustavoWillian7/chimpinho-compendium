import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/build-app.js';
import { createAuth } from '../src/auth.js';
import { loadEnv } from '../src/config/env.js';
import { createDb, type DbHandle } from '../src/db/client.js';

const env = loadEnv({
  NODE_ENV: 'test',
  AUTH_SECRET: 'x'.repeat(40),
  ALLOW_SIGNUP: 'false',
  FRONTEND_ORIGIN: 'http://localhost:5173',
  BASE_URL: 'http://localhost:3333',
});

const JSON_HEADERS = { 'content-type': 'application/json', origin: env.FRONTEND_ORIGIN };

class Jar {
  private cookies = new Map<string, string>();
  absorb(list: string[]) {
    for (const c of list) {
      const [pair] = c.split(';');
      const idx = pair!.indexOf('=');
      const name = pair!.slice(0, idx);
      const value = pair!.slice(idx + 1);
      if (value === '' || /max-age=0/i.test(c)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
  }
}

interface TestUser {
  email: string;
  name: string;
  password: string;
}

const docWith = (text: string, ...targets: { id: string; title: string }[]) => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text },
        ...targets.map((t) => ({ type: 'itemLink', attrs: { id: t.id, label: t.title } })),
      ],
    },
  ],
});

describe('cópia offline', () => {
  let handle: DbHandle;
  let app: FastifyInstance;
  let base: string;
  const ownerJar = new Jar();
  const otherJar = new Jar();
  let jar = ownerJar;

  const owner: TestUser = { email: 'dono-off@example.com', name: 'Dono', password: 'senha-muito-segura-123' };
  const other: TestUser = { email: 'outro-off@example.com', name: 'Outro', password: 'senha-muito-segura-456' };

  const call = async (method: string, url: string, payload?: object) => {
    const res = await fetch(base + url, {
      method,
      headers: { ...(payload ? JSON_HEADERS : {}), cookie: jar.header() },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    jar.absorb(res.headers.getSetCookie());
    const text = await res.text();
    return { statusCode: res.status, headers: res.headers, json: () => JSON.parse(text) as any };
  };
  const get = (url: string) => call('GET', url);
  const post = (url: string, payload: object = {}) => call('POST', url, payload);
  const put = (url: string, payload: object) => call('PUT', url, payload);
  const patch = (url: string, payload: object) => call('PATCH', url, payload);
  const del = (url: string) => call('DELETE', url);

  async function login(user: TestUser, target: Jar) {
    const res = await fetch(`${base}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: user.email, password: user.password }),
    });
    target.absorb(res.headers.getSetCookie());
    expect(res.status).toBe(200);
  }

  async function created(res: Awaited<ReturnType<typeof call>>) {
    expect(res.statusCode).toBe(201);
    return res.json();
  }

  beforeAll(async () => {
    handle = await createDb({ inMemory: true });
    ({ app } = await buildApp(env, handle.db));
    base = await app.listen({ port: 0, host: '127.0.0.1' });

    const auth = createAuth({ env, db: handle.db, allowSignup: true });
    await auth.api.signUpEmail({ body: owner });
    await auth.api.signUpEmail({ body: other });
    await login(owner, ownerJar);
    await login(other, otherJar);
  });

  afterAll(async () => {
    await app.close();
    await handle.close();
  });

  it('cada resposta da cópia é igual à da rota correspondente', async () => {
    // Árvore com subtópico, um tópico arquivado e um apagado.
    const topic = await created(await post('/api/v1/nodes', { title: 'Viagem' }));
    const sub = await created(await post('/api/v1/nodes', { title: 'Mapas', parentId: topic.id }));
    const archived = await created(await post('/api/v1/nodes', { title: 'Antigo' }));
    await patch(`/api/v1/nodes/${archived.id}`, { archived: true });
    const gone = await created(await post('/api/v1/nodes', { title: 'Some' }));
    const goneNote = await created(await post(`/api/v1/nodes/${gone.id}/items`, { title: 'Perdida' }));
    await del(`/api/v1/nodes/${gone.id}`);

    // Itens de todos os tipos, com tags, favorito, links e backlinks.
    const horses = await created(await post(`/api/v1/nodes/${topic.id}/items`, { title: 'Cavalos' }));
    const deck = await created(
      await post(`/api/v1/nodes/${topic.id}/items`, { title: 'Kana', type: 'flashcard_deck' }),
    );
    const trashed = await created(await post(`/api/v1/nodes/${topic.id}/items`, { title: 'Rascunho' }));
    const stable = await created(
      await post(`/api/v1/nodes/${sub.id}/items`, {
        title: 'Estábulo',
        content: docWith('Ver ', horses, deck, trashed, goneNote),
      }),
    );
    await post(`/api/v1/nodes/${sub.id}/items`, {
      title: 'Bagagem',
      type: 'checklist',
      content: { type: 'checklist', entries: [{ id: 'a', text: 'Mapa', done: true }, { id: 'b', text: 'Água', done: false }] },
    });
    await post(`/api/v1/nodes/${sub.id}/items`, {
      title: 'Guia',
      type: 'link',
      content: { type: 'link', url: 'https://example.com/guia' },
    });
    await post(`/api/v1/nodes/${archived.id}/items`, { title: 'Guardada' });
    await put(`/api/v1/items/${horses.id}/tags`, { names: ['fauna', 'Animais'] });
    await patch(`/api/v1/items/${horses.id}`, { favorite: true });
    await del(`/api/v1/items/${trashed.id}`);

    await created(await post(`/api/v1/items/${deck.id}/cards`, { front: 'か', back: 'ka' }));
    const dropped = await created(await post(`/api/v1/items/${deck.id}/cards`, { front: 'き', back: 'ki' }));
    await created(await post(`/api/v1/items/${deck.id}/cards`, { front: 'く', back: 'ku' }));
    await del(`/api/v1/cards/${dropped.id}`);

    const res = await get('/api/v1/offline/snapshot');
    expect(res.statusCode).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const snap = res.json();
    expect(snap.version).toBe(1);

    // Tudo o que as telas de leitura pedem está na cópia...
    const expected = [
      '/api/v1/me',
      '/api/v1/nodes',
      '/api/v1/tags',
      '/api/v1/favorites',
      '/api/v1/review/summary',
      '/api/v1/preferences',
      `/api/v1/nodes/${topic.id}/items`,
      `/api/v1/nodes/${sub.id}/items`,
      `/api/v1/nodes/${archived.id}/items`,
      `/api/v1/items/${stable.id}`,
      `/api/v1/items/${horses.id}`,
      `/api/v1/items/${horses.id}/backlinks`,
      `/api/v1/items/${deck.id}`,
      `/api/v1/items/${deck.id}/backlinks`,
      `/api/v1/items/${deck.id}/cards`,
    ];
    for (const url of expected) expect(Object.keys(snap.responses)).toContain(url);

    // ...e cada resposta é idêntica à da rota de verdade.
    for (const [url, body] of Object.entries(snap.responses)) {
      const live = await get(url);
      expect(live.statusCode, url).toBe(200);
      expect(body, url).toEqual(live.json());
    }

    // Apagados ficam de fora.
    const keys = Object.keys(snap.responses).join('\n');
    expect(keys).not.toContain(trashed.id);
    expect(keys).not.toContain(gone.id);
    expect(keys).not.toContain(goneNote.id);
    expect(snap.responses[`/api/v1/items/${deck.id}/cards`]).toHaveLength(2);
  });

  it('não traz nada de outro usuário', async () => {
    const mine = (await get('/api/v1/offline/snapshot')).json();
    jar = otherJar;
    try {
      const theirs = (await get('/api/v1/offline/snapshot')).json();
      expect(theirs.userId).not.toBe(mine.userId);
      expect(theirs.responses['/api/v1/nodes']).toEqual([]);
      expect(Object.keys(theirs.responses).filter((k) => k.startsWith('/api/v1/items/'))).toEqual([]);
    } finally {
      jar = ownerJar;
    }
  });

  it('exige sessão', async () => {
    const res = await fetch(`${base}/api/v1/offline/snapshot`);
    expect(res.status).toBe(401);
  });
});
