import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/build-app.js';
import { createAuth } from '../src/auth.js';
import { loadEnv } from '../src/config/env.js';
import { createDb, type DbHandle } from '../src/db/client.js';
import { activityEvent } from '../src/db/schema/index.js';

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

const entry = (id: string, text: string, done = false) => ({ id, text, done });
const checklist = (...entries: ReturnType<typeof entry>[]) => ({ type: 'checklist', entries });

describe('checklists e links', () => {
  let handle: DbHandle;
  let app: FastifyInstance;
  let base: string;
  const ownerJar = new Jar();
  const otherJar = new Jar();
  let jar = ownerJar;

  const owner: TestUser = { email: 'dono-check@example.com', name: 'Dono', password: 'senha-muito-segura-123' };
  const other: TestUser = { email: 'outro-check@example.com', name: 'Outro', password: 'senha-muito-segura-456' };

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

  const completedEvents = (itemId: string) =>
    handle.db
      .select()
      .from(activityEvent)
      .where(and(eq(activityEvent.itemId, itemId), eq(activityEvent.type, 'checklist_completed')));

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

  it('cria checklist vazia por padrão e mostra o progresso na lista', async () => {
    const node = await newNode('Rotina');
    const created = await post(`/api/v1/nodes/${node.id}/items`, { title: 'Deploy', type: 'checklist' });
    expect(created.statusCode).toBe(201);
    const item = created.json();
    expect(item).toMatchObject({ type: 'checklist', content: { type: 'checklist', entries: [] } });
    expect(item.progress).toEqual({ done: 0, total: 0 });

    const content = checklist(entry('a', 'Rodar testes', true), entry('b', 'Subir versão'), entry('c', 'Avisar'));
    const updated = await patch(`/api/v1/items/${item.id}`, { content });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().progress).toEqual({ done: 1, total: 3 });

    const list = (await get(`/api/v1/nodes/${node.id}/items`)).json();
    expect(list[0]).toMatchObject({ type: 'checklist', progress: { done: 1, total: 3 } });
    expect(list[0].content).toBeUndefined();
  });

  it('grava checklist_completed só quando fica completa, e de novo após recomeçar', async () => {
    const node = await newNode('Treino');
    const item = (await post(`/api/v1/nodes/${node.id}/items`, { title: 'Treino A', type: 'checklist' })).json();
    const url = `/api/v1/items/${item.id}`;

    await patch(url, { content: checklist(entry('a', 'Agachamento', true), entry('b', 'Supino')) });
    expect(await completedEvents(item.id)).toHaveLength(0);

    await patch(url, { content: checklist(entry('a', 'Agachamento', true), entry('b', 'Supino', true)) });
    const events = await completedEvents(item.id);
    expect(events).toHaveLength(1);
    expect(events[0]!.data).toMatchObject({ entries: 2 });

    // Continuar completa (ex.: renomear) não repete o evento.
    await patch(url, { title: 'Treino A2' });
    await patch(url, { content: checklist(entry('a', 'Agachamento livre', true), entry('b', 'Supino', true)) });
    expect(await completedEvents(item.id)).toHaveLength(1);

    // "Desmarcar tudo" e completar de novo conta outra vez.
    await patch(url, { content: checklist(entry('a', 'Agachamento livre'), entry('b', 'Supino')) });
    await patch(url, { content: checklist(entry('a', 'Agachamento livre', true), entry('b', 'Supino', true)) });
    expect(await completedEvents(item.id)).toHaveLength(2);
  });

  it('checklist vazia não conta como completa', async () => {
    const node = await newNode('Vazia');
    const item = (await post(`/api/v1/nodes/${node.id}/items`, { title: 'Nada', type: 'checklist' })).json();
    await patch(`/api/v1/items/${item.id}`, { content: checklist() });
    expect(await completedEvents(item.id)).toHaveLength(0);
  });

  it('valida as entradas da checklist', async () => {
    const node = await newNode('Validação checklist');
    const item = (await post(`/api/v1/nodes/${node.id}/items`, { title: 'X', type: 'checklist' })).json();
    const url = `/api/v1/items/${item.id}`;
    expect((await patch(url, { content: checklist(entry('a', '   ')) })).statusCode).toBe(400);
    expect((await patch(url, { content: checklist(entry('a', 'linha\nquebrada')) })).statusCode).toBe(400);
    expect((await patch(url, { content: checklist(entry('a', 'x'.repeat(501))) })).statusCode).toBe(400);
    expect((await patch(url, { content: checklist(entry('a', 'um'), entry('a', 'dois')) })).statusCode).toBe(400);
    const many = Array.from({ length: 501 }, (_, i) => entry(String(i), `item ${i}`));
    expect((await patch(url, { content: checklist(...many) })).statusCode).toBe(400);
  });

  it('não aceita conteúdo de outro tipo', async () => {
    const node = await newNode('Tipos');
    const items = `/api/v1/nodes/${node.id}/items`;
    const note = (await post(items, { title: 'Nota' })).json();
    const list = (await post(items, { title: 'Lista', type: 'checklist' })).json();

    const mismatch = await patch(`/api/v1/items/${note.id}`, { content: checklist(entry('a', 'x')) });
    expect(mismatch.statusCode).toBe(400);
    expect(mismatch.json().error).toBe('content_type_mismatch');
    expect((await patch(`/api/v1/items/${list.id}`, { content: { type: 'doc', content: [] } })).statusCode).toBe(400);
    expect(
      (await post(items, { title: 'Y', type: 'note', content: { type: 'link', url: 'https://a.com' } })).statusCode,
    ).toBe(400);
  });

  it('cria, lista e edita um link', async () => {
    const node = await newNode('Leituras');
    const items = `/api/v1/nodes/${node.id}/items`;
    const created = await post(items, {
      title: 'Documentação do FSRS',
      type: 'link',
      content: { type: 'link', url: 'https://github.com/open-spaced-repetition', description: 'algoritmo' },
    });
    expect(created.statusCode).toBe(201);
    const item = created.json();
    expect(item).toMatchObject({ type: 'link', url: 'https://github.com/open-spaced-repetition' });

    const list = (await get(items)).json();
    expect(list[0]).toMatchObject({ type: 'link', url: 'https://github.com/open-spaced-repetition' });

    const updated = await patch(`/api/v1/items/${item.id}`, {
      content: { type: 'link', url: 'https://example.com/novo' },
    });
    expect(updated.json()).toMatchObject({ url: 'https://example.com/novo', content: { url: 'https://example.com/novo' } });

    // A busca acha pela descrição e pela URL.
    await patch(`/api/v1/items/${item.id}`, {
      content: { type: 'link', url: 'https://example.com/novo', description: 'repetição espaçada' },
    });
    const found = (await get(`/api/v1/search?q=${encodeURIComponent('espaçada')}`)).json();
    expect(found.items ?? found).toEqual(expect.arrayContaining([expect.objectContaining({ id: item.id })]));
  });

  it('link exige URL http(s) válida', async () => {
    const node = await newNode('URLs');
    const items = `/api/v1/nodes/${node.id}/items`;
    const linkWith = (url: string) => post(items, { title: 'L', type: 'link', content: { type: 'link', url } });

    const missing = await post(items, { title: 'Sem URL', type: 'link' });
    expect(missing.statusCode).toBe(400);
    expect(missing.json().error).toBe('url_required');
    expect((await linkWith('javascript:alert(1)')).statusCode).toBe(400);
    expect((await linkWith('data:text/html,oi')).statusCode).toBe(400);
    expect((await linkWith('ftp://example.com')).statusCode).toBe(400);
    expect((await linkWith('não é url')).statusCode).toBe(400);
    expect((await linkWith('https://' + 'a'.repeat(2100) + '.com')).statusCode).toBe(400);
    expect((await linkWith('  https://example.com  ')).json().url).toBe('https://example.com');
  });

  it('não deixa outro usuário ver nem alterar checklist ou link', async () => {
    const node = await newNode('Privado');
    const item = (await post(`/api/v1/nodes/${node.id}/items`, { title: 'Minha', type: 'checklist' })).json();
    jar = otherJar;
    expect((await get(`/api/v1/items/${item.id}`)).statusCode).toBe(404);
    const res = await patch(`/api/v1/items/${item.id}`, { content: checklist(entry('a', 'invadir', true)) });
    expect(res.statusCode).toBe(404);
    jar = ownerJar;
    expect(await completedEvents(item.id)).toHaveLength(0);
  });
});
