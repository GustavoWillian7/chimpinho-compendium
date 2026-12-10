import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/build-app.js';
import { createAuth } from '../src/auth.js';
import { loadEnv } from '../src/config/env.js';
import { createDb, type DbHandle } from '../src/db/client.js';
import { frontKey } from '../src/modules/card-import/service.js';

const env = loadEnv({
  NODE_ENV: 'test',
  AUTH_SECRET: 'x'.repeat(40),
  ALLOW_SIGNUP: 'false',
  FRONTEND_ORIGIN: 'http://localhost:5173',
  BASE_URL: 'http://localhost:3333',
});

describe('frontKey', () => {
  it('ignora caixa e espaços extras', () => {
    expect(frontKey('  O que é  CI?\n')).toBe(frontKey('o que é ci?'));
  });
});

describe('importar cartões', () => {
  let handle: DbHandle;
  let app: FastifyInstance;
  let base: string;
  const cookies = { owner: '', other: '' };
  let cookie = '';

  const raw = (method: string, url: string, payload?: unknown) =>
    fetch(base + url, {
      method,
      headers: {
        origin: env.FRONTEND_ORIGIN,
        cookie,
        ...(payload ? { 'content-type': 'application/json' } : {}),
      },
      body: payload ? JSON.stringify(payload) : undefined,
    });
  const call = async (method: string, url: string, payload?: unknown) => {
    const res = await raw(method, url, payload);
    return { status: res.status, body: (await res.json()) as any };
  };
  const post = async (url: string, payload: unknown) => (await call('POST', url, payload)).body;
  const get = async (url: string) => (await call('GET', url)).body;

  const devops = [
    { front: 'O que é CI?', back: 'Integração contínua.' },
    { front: 'O que é CD?', back: 'Entrega contínua.' },
  ];
  const lgpd = [{ front: 'Lei da LGPD?', back: '13.709/2018' }];

  beforeAll(async () => {
    handle = await createDb({ inMemory: true });
    ({ app } = await buildApp(env, handle.db));
    base = await app.listen({ port: 0, host: '127.0.0.1' });
    const auth = createAuth({ env, db: handle.db, allowSignup: true });
    for (const who of ['owner', 'other'] as const) {
      const user = { email: `${who}-card-import@example.com`, password: 'senha-muito-segura-123' };
      await auth.api.signUpEmail({ body: { ...user, name: who } });
      cookie = '';
      const res = await raw('POST', '/api/auth/sign-in/email', user);
      cookies[who] = res.headers
        .getSetCookie()
        .map((c) => c.split(';')[0])
        .join('; ');
    }
    cookie = cookies.owner;
  });

  afterAll(async () => {
    await app.close();
    await handle.close();
  });

  it('exige sessão', async () => {
    cookie = '';
    expect((await call('POST', '/api/v1/import/cards', {})).status).toBe(401);
    cookie = cookies.owner;
  });

  it('a prévia conta tudo e não grava nada', async () => {
    const preview = await post('/api/v1/import/cards', {
      dryRun: true,
      groups: [
        { topics: ['TCE-GO', 'DevOps'], deck: 'DevOps', cards: devops },
        { topics: ['TCE-GO', 'LGPD'], deck: 'LGPD', cards: lgpd },
      ],
    });
    expect(preview).toMatchObject({ topicsCreated: 3, decksCreated: 2, added: 3, skipped: 0 });
    expect(preview.groups[0]).toMatchObject({ deckId: null, newDeck: true, added: 2 });
    expect(await get('/api/v1/nodes')).toHaveLength(0);
  });

  it('cria tópicos e decks, e numa nova importação só acrescenta o que falta', async () => {
    const first = await post('/api/v1/import/cards', {
      groups: [
        { topics: ['TCE-GO', 'DevOps'], deck: 'DevOps', cards: devops },
        { topics: ['TCE-GO', 'LGPD'], deck: 'LGPD', cards: lgpd },
      ],
    });
    expect(first).toMatchObject({ topicsCreated: 3, decksCreated: 2, added: 3, skipped: 0 });

    const nodes = await get('/api/v1/nodes');
    const root = nodes.find((n: any) => n.title === 'TCE-GO');
    expect(root.children.map((n: any) => n.title)).toEqual(['DevOps', 'LGPD']);
    const child = root.children[0];
    expect(child.parentId).toBe(root.id);
    expect(child.path).toBe(`${root.id}/${child.id}`);

    const deckId = first.groups[0].deckId;
    const cards = await get(`/api/v1/items/${deckId}/cards`);
    expect(cards.map((c: any) => c.front)).toEqual(['O que é CI?', 'O que é CD?']);
    expect(cards[0].state).toBe(0);

    // Mesmo nome com outra caixa: reaproveita; repetidos (inclusive no próprio envio) são pulados.
    const again = await post('/api/v1/import/cards', {
      groups: [
        {
          topics: ['tce-go', 'devops'],
          deck: 'devops',
          cards: [...devops, { front: 'o que é  ci?', back: 'x' }, { front: 'Novo?', back: 'Sim.' }],
        },
      ],
    });
    expect(again).toMatchObject({ topicsCreated: 0, decksCreated: 0, added: 1, skipped: 3 });
    expect(again.groups[0].deckId).toBe(deckId);
    expect(await get(`/api/v1/items/${deckId}/cards`)).toHaveLength(3);
  });

  it('sem tópicos, o deck vai para o tópico escolhido', async () => {
    const parent = await post('/api/v1/nodes', { title: 'Anki' });
    const done = await post('/api/v1/import/cards', {
      parentId: parent.id,
      groups: [{ topics: [], deck: 'Meu deck', cards: lgpd }],
    });
    expect(done).toMatchObject({ topicsCreated: 0, decksCreated: 1, added: 1 });
    const items = await get(`/api/v1/nodes/${parent.id}/items`);
    expect(items.map((i: any) => [i.title, i.type])).toEqual([['Meu deck', 'flashcard_deck']]);
  });

  it('importa para um deck existente, pulando repetidos', async () => {
    const parent = await post('/api/v1/nodes', { title: 'Inglês' });
    const deck = await post(`/api/v1/nodes/${parent.id}/items`, {
      title: 'Vocabulário',
      type: 'flashcard_deck',
    });
    await post(`/api/v1/items/${deck.id}/cards`, { front: 'cat', back: 'gato' });
    const url = `/api/v1/items/${deck.id}/cards/import`;
    const cards = [
      { front: 'Cat', back: 'gato' },
      { front: 'dog', back: 'cachorro' },
    ];
    expect(await post(url, { dryRun: true, cards })).toEqual({ added: 1, skipped: 1 });
    expect(await get(`/api/v1/items/${deck.id}/cards`)).toHaveLength(1);
    expect(await post(url, { cards })).toEqual({ added: 1, skipped: 1 });
    expect(await get(`/api/v1/items/${deck.id}/cards`)).toHaveLength(2);
  });

  it('não mexe no que é de outro usuário e valida a entrada', async () => {
    const parent = await post('/api/v1/nodes', { title: 'Meu' });
    const deck = await post(`/api/v1/nodes/${parent.id}/items`, {
      title: 'Deck',
      type: 'flashcard_deck',
    });
    cookie = cookies.other;
    expect((await call('POST', `/api/v1/items/${deck.id}/cards/import`, { cards: lgpd })).status).toBe(404);
    expect(
      (await call('POST', '/api/v1/import/cards', { parentId: parent.id, groups: [{ topics: [], deck: 'X', cards: lgpd }] }))
        .status,
    ).toBe(404);
    // Os tópicos do dono com o mesmo nome não são reaproveitados por outro usuário.
    const other = await post('/api/v1/import/cards', {
      groups: [{ topics: ['TCE-GO'], deck: 'LGPD', cards: lgpd }],
    });
    expect(other).toMatchObject({ topicsCreated: 1, decksCreated: 1, added: 1 });
    cookie = cookies.owner;

    expect((await call('POST', '/api/v1/import/cards', { groups: [] })).status).toBe(400);
    expect(
      (await call('POST', '/api/v1/import/cards', { groups: [{ topics: [], deck: 'X', cards: [{ front: ' ', back: 'a' }] }] }))
        .status,
    ).toBe(400);
  });
});
