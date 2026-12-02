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

describe('lixeira', () => {
  let now = new Date();
  let handle: DbHandle;
  let app: FastifyInstance;
  let base: string;
  const ownerJar = new Jar();
  const otherJar = new Jar();
  let jar = ownerJar;

  const owner: TestUser = { email: 'dono-trash@example.com', name: 'Dono', password: 'senha-muito-segura-123' };
  const other: TestUser = { email: 'outro-trash@example.com', name: 'Outro', password: 'senha-muito-segura-456' };

  const call = async (method: string, url: string, payload?: object) => {
    const res = await fetch(base + url, {
      method,
      headers: { ...(payload ? JSON_HEADERS : {}), cookie: jar.header() },
      body: payload ? JSON.stringify(payload) : undefined,
    });
    jar.absorb(res.headers.getSetCookie());
    const text = await res.text();
    return { statusCode: res.status, json: () => JSON.parse(text) as any };
  };
  const get = (url: string) => call('GET', url);
  const post = (url: string, payload: object) => call('POST', url, payload);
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

  beforeAll(async () => {
    handle = await createDb({ inMemory: true });
    ({ app } = await buildApp(env, handle.db, { clock: () => now }));
    base = await app.listen({ port: 0, host: '127.0.0.1' });
    const auth = createAuth({ env, db: handle.db, allowSignup: true });
    await auth.api.signUpEmail({ body: owner });
    await auth.api.signUpEmail({ body: other });
    await login(owner, ownerJar);
    await login(other, otherJar);
    jar = ownerJar;
  });

  afterAll(async () => {
    await app.close();
    await handle.close();
  });

  const newTopic = async (title: string, parentId: string | null = null) =>
    (await post('/api/v1/nodes', { title, parentId })).json().id as string;
  const newNote = async (nodeId: string, title: string) =>
    (await post(`/api/v1/nodes/${nodeId}/items`, { title })).json().id as string;
  const trash = async () =>
    (await get('/api/v1/trash')).json() as {
      id: string;
      title: string;
      blockedBy: string | null;
    }[];
  const titles = async () => (await trash()).map((e) => e.title).sort();
  const restore = (kind: string, id: string) => post(`/api/v1/trash/${kind}/${id}/restore`, {});
  const clear = () => del('/api/v1/trash');

  it('rejeita sem sessão', async () => {
    jar = new Jar();
    expect((await get('/api/v1/trash')).statusCode).toBe(401);
    expect((await clear()).statusCode).toBe(401);
    jar = ownerJar;
  });

  it('restaurar um tópico traz o que foi apagado junto, não o apagado antes', async () => {
    await clear();
    const root = await newTopic('Japonês');
    const child = await newTopic('Kanji', root);
    const kept = await newNote(child, 'Radicais');
    const before = await newNote(root, 'Rascunho');
    await del(`/api/v1/items/${before}`);
    await del(`/api/v1/nodes/${root}`);

    expect(await titles()).toEqual(['Japonês', 'Rascunho']);
    expect((await trash()).find((e) => e.id === before)!.blockedBy).toBe('Japonês');
    expect((await restore('item', before)).statusCode).toBe(409);

    expect((await restore('node', root)).statusCode).toBe(200);
    expect((await get(`/api/v1/nodes/${child}`)).statusCode).toBe(200);
    expect((await get(`/api/v1/items/${kept}`)).statusCode).toBe(200);
    expect((await get(`/api/v1/items/${before}`)).statusCode).toBe(404);
    expect(await titles()).toEqual(['Rascunho']);
    expect((await restore('item', before)).statusCode).toBe(200);
    expect(await titles()).toEqual([]);
  });

  it('restaurado vai para o fim e recebe o path atual do pai', async () => {
    await clear();
    const b = await newTopic('B');
    const parent = await newTopic('Pai', await newTopic('A'));
    const gone = await newTopic('Filho', parent);
    await del(`/api/v1/nodes/${gone}`);
    const newer = await newTopic('Novo', parent);
    await post(`/api/v1/nodes/${parent}/move`, { parentId: b });
    await restore('node', gone);

    const restored = (await get(`/api/v1/nodes/${gone}`)).json();
    const sibling = (await get(`/api/v1/nodes/${newer}`)).json();
    expect(restored.path).toBe(`${b}/${parent}/${gone}`);
    expect(restored.position > sibling.position).toBe(true);
  });

  it('cartas apagadas voltam para o deck', async () => {
    await clear();
    const topic = await newTopic('Cartas');
    const deck = (
      await post(`/api/v1/nodes/${topic}/items`, { title: 'Deck', type: 'flashcard_deck' })
    ).json().id;
    const card = (
      await post(`/api/v1/items/${deck}/cards`, { front: 'frente', back: 'verso' })
    ).json();
    await del(`/api/v1/cards/${card.id}`);
    expect(await titles()).toEqual(['frente']);
    expect((await restore('card', card.id)).statusCode).toBe(200);
    expect((await get(`/api/v1/items/${deck}/cards`)).json()).toHaveLength(1);
  });

  it('apaga de vez, à mão e depois de 30 dias', async () => {
    await clear();
    const topic = await newTopic('Some');
    const sub = await newTopic('Sub', topic);
    await newNote(sub, 'Dentro');
    await del(`/api/v1/nodes/${sub}`);
    await del(`/api/v1/nodes/${topic}`);
    expect((await del(`/api/v1/trash/node/${topic}`)).statusCode).toBe(200);
    expect(await titles()).toEqual([]);
    expect((await restore('node', sub)).statusCode).toBe(404);

    const note = await newNote(await newTopic('Prazo'), 'Velha');
    await del(`/api/v1/items/${note}`);
    now = new Date(Date.now() + 29 * 86_400_000);
    expect(await titles()).toEqual(['Velha']);
    now = new Date(Date.now() + 31 * 86_400_000);
    expect(await titles()).toEqual([]);
    now = new Date();
    expect((await restore('item', note)).statusCode).toBe(404);
  });

  it('acesso cruzado: outro usuário não vê, restaura nem esvazia a lixeira alheia', async () => {
    await clear();
    const topic = await newTopic('Privado');
    await del(`/api/v1/nodes/${topic}`);
    jar = otherJar;
    expect(await titles()).toEqual([]);
    expect((await restore('node', topic)).statusCode).toBe(404);
    expect((await del(`/api/v1/trash/node/${topic}`)).statusCode).toBe(404);
    await clear();
    jar = ownerJar;
    expect(await titles()).toEqual(['Privado']);
  });
});
