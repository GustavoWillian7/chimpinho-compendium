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

describe('tags e favoritos', () => {
  let handle: DbHandle;
  let app: FastifyInstance;
  let base: string;
  const ownerJar = new Jar();
  const otherJar = new Jar();
  let jar = ownerJar;

  const owner: TestUser = { email: 'dono-tags@example.com', name: 'Dono', password: 'senha-muito-segura-123' };
  const other: TestUser = { email: 'outro-tags@example.com', name: 'Outro', password: 'senha-muito-segura-456' };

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
  const patch = (url: string, payload: object) => call('PATCH', url, payload);
  const put = (url: string, payload: object) => call('PUT', url, payload);
  const del = (url: string) => call('DELETE', url);
  const names = (list: { name: string }[]) => list.map((t) => t.name);

  async function login(user: TestUser, target: Jar) {
    const res = await fetch(`${base}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: user.email, password: user.password }),
    });
    target.absorb(res.headers.getSetCookie());
    expect(res.status).toBe(200);
  }

  async function newNode(title: string) {
    const res = await post('/api/v1/nodes', { title });
    expect(res.statusCode).toBe(201);
    return res.json() as { id: string };
  }

  async function newItem(nodeId: string, title: string, text = '', type = 'note') {
    const content = {
      type: 'doc',
      content: [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }],
    };
    const res = await post(`/api/v1/nodes/${nodeId}/items`, {
      title,
      type,
      ...(type === 'note' && { content }),
    });
    expect(res.statusCode).toBe(201);
    return res.json() as { id: string };
  }

  const setTags = (id: string, list: string[]) => put(`/api/v1/items/${id}/tags`, { names: list });

  beforeAll(async () => {
    handle = await createDb({ inMemory: true });
    ({ app } = await buildApp(env, handle.db));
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

  it('rejeita sem sessão', async () => {
    jar = new Jar();
    expect((await get('/api/v1/tags')).statusCode).toBe(401);
    expect((await get('/api/v1/favorites')).statusCode).toBe(401);
    jar = ownerJar;
  });

  it('define tags, reaproveita sem diferenciar maiúsculas e devolve nos items', async () => {
    const node = await newNode('Japonês');
    const a = await newItem(node.id, 'Partículas');
    const b = await newItem(node.id, 'Kana', '', 'flashcard_deck');

    const r1 = await setTags(a.id, ['gramática', ' JLPT ', 'jlpt', 'Gramática']);
    expect(r1.statusCode).toBe(200);
    expect(names(r1.json())).toEqual(['gramática', 'JLPT']);

    // Mesma tag com outra grafia: reaproveita a existente.
    expect(names((await setTags(b.id, ['Jlpt'])).json())).toEqual(['JLPT']);

    const detail = (await get(`/api/v1/items/${a.id}`)).json();
    expect(names(detail.tags)).toEqual(['gramática', 'JLPT']);
    const list = (await get(`/api/v1/nodes/${node.id}/items`)).json();
    expect(names(list.find((i: { id: string }) => i.id === b.id).tags)).toEqual(['JLPT']);

    const all = (await get('/api/v1/tags')).json();
    expect(all.map((t: { name: string; count: number }) => [t.name, t.count])).toEqual([
      ['gramática', 1],
      ['JLPT', 2],
    ]);
  });

  it('remove tags e apaga as que ficam sem item', async () => {
    const node = await newNode('Órfãs');
    const a = await newItem(node.id, 'Nota');
    await setTags(a.id, ['efêmera', 'fica']);
    const b = await newItem(node.id, 'Outra');
    await setTags(b.id, ['fica']);

    expect(names((await setTags(a.id, [])).json())).toEqual([]);
    const all = names((await get('/api/v1/tags')).json());
    expect(all).toContain('fica');
    expect(all).not.toContain('efêmera');
  });

  it('valida nomes e limite', async () => {
    const node = await newNode('Validação');
    const a = await newItem(node.id, 'Nota');
    expect((await setTags(a.id, ['   '])).statusCode).toBe(400);
    expect((await setTags(a.id, ['x'.repeat(51)])).statusCode).toBe(400);
    expect((await setTags(a.id, Array.from({ length: 21 }, (_, i) => `t${i}`))).statusCode).toBe(400);
    expect((await setTags(a.id, ['a' + String.fromCharCode(0) + 'b'])).statusCode).toBe(400);
  });

  it('busca por tag, sozinha ou com texto', async () => {
    const node = await newNode('Xadrez');
    const sic = await newItem(node.id, 'Siciliana', 'Defesa com c5 contra e4');
    const fr = await newItem(node.id, 'Francesa', 'Defesa com e6');
    await newItem(node.id, 'Italiana', 'Abertura com Bc4');
    await setTags(sic.id, ['aberturas', 'preto']);
    await setTags(fr.id, ['Aberturas']);

    const byTag = (await get('/api/v1/search?tag=ABERTURAS')).json();
    const titles = byTag.map((h: { title: string }) => h.title).sort();
    expect(titles).toEqual(['Francesa', 'Siciliana']);
    const sicHit = byTag.find((h: { title: string }) => h.title === 'Siciliana');
    expect(sicHit.snippet).toBe('Defesa com c5 contra e4');
    expect(names(sicHit.tags)).toEqual(['aberturas', 'preto']);

    const both = (await get('/api/v1/search?tag=aberturas&q=e6')).json();
    expect(both.map((h: { title: string }) => h.title)).toEqual(['Francesa']);

    expect((await get('/api/v1/search?tag=inexistente')).json()).toEqual([]);
    expect((await get('/api/v1/search')).statusCode).toBe(400);
    expect((await get('/api/v1/search?q=&tag=')).statusCode).toBe(400);
  });

  it('favorita e desfavorita notas, decks e tópicos', async () => {
    const node = await newNode('Favoritos');
    const note = await newItem(node.id, 'Nota favorita');
    const deck = await newItem(node.id, 'Deck favorito', '', 'flashcard_deck');

    const n1 = await patch(`/api/v1/items/${note.id}`, { favorite: true });
    expect(n1.json().favorite).toBe(true);
    await new Promise((r) => setTimeout(r, 10)); // ordem por favoritedAt: evita empate no mesmo ms
    await patch(`/api/v1/items/${deck.id}`, { favorite: true });
    const t1 = await patch(`/api/v1/nodes/${node.id}`, { favorite: true });
    expect(t1.json().favorite).toBe(true);

    const favs = (await get('/api/v1/favorites')).json();
    expect(favs.nodes.map((n: { title: string }) => n.title)).toEqual(['Favoritos']);
    // Mais recente primeiro.
    expect(favs.items.map((i: { title: string }) => i.title)).toEqual(['Deck favorito', 'Nota favorita']);
    expect(favs.items[0]).toMatchObject({ type: 'flashcard_deck', nodeId: node.id });

    expect((await patch(`/api/v1/items/${note.id}`, { favorite: false })).json().favorite).toBe(false);
    const tree = (await get('/api/v1/nodes')).json();
    expect(tree.find((n: { id: string }) => n.id === node.id).favorite).toBe(true);

    // Apagado some dos favoritos.
    await del(`/api/v1/items/${deck.id}`);
    expect((await get('/api/v1/favorites')).json().items).toEqual([]);
  });

  it('acesso cruzado: outro usuário não vê tags nem favoritos e não mexe em items alheios', async () => {
    const node = await newNode('Privado');
    const a = await newItem(node.id, 'Segredo');
    await setTags(a.id, ['secreta']);
    await patch(`/api/v1/items/${a.id}`, { favorite: true });

    jar = otherJar;
    expect((await get('/api/v1/tags')).json()).toEqual([]);
    expect((await get('/api/v1/favorites')).json()).toEqual({ nodes: [], items: [] });
    expect((await setTags(a.id, ['invasão'])).statusCode).toBe(404);
    expect((await get('/api/v1/search?tag=secreta')).json()).toEqual([]);
    expect((await patch(`/api/v1/items/${a.id}`, { favorite: false })).statusCode).toBe(404);
    // Mesmo nome de tag em outro usuário é independente.
    const mine = await post('/api/v1/nodes', { title: 'Meu' });
    const item = await post(`/api/v1/nodes/${mine.json().id}/items`, { title: 'Minha' });
    expect(names((await setTags(item.json().id, ['SECRETA'])).json())).toEqual(['SECRETA']);
    jar = ownerJar;
    expect(names((await get(`/api/v1/items/${a.id}`)).json().tags)).toEqual(['secreta']);
  });
});
