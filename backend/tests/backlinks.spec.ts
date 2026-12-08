import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/build-app.js';
import { createAuth } from '../src/auth.js';
import { loadEnv } from '../src/config/env.js';
import { createDb, type DbHandle } from '../src/db/client.js';
import { extractLinkIds } from '../src/modules/items/links.js';
import { docToMarkdown } from '../src/modules/transfer/markdown.js';
import { extractText } from '../src/modules/items/extract-text.js';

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

/** Documento com um parágrafo de texto seguido de links [[...]]. */
const docWith = (text: string, ...targets: { id: string; label?: string; title?: string }[]) => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text },
        ...targets.map((t) => ({ type: 'itemLink', attrs: { id: t.id, label: t.label ?? t.title } })),
      ],
    },
  ],
});

describe('backlinks [[...]]', () => {
  let handle: DbHandle;
  let app: FastifyInstance;
  let base: string;
  const ownerJar = new Jar();
  const otherJar = new Jar();
  let jar = ownerJar;

  const owner: TestUser = { email: 'dono-links@example.com', name: 'Dono', password: 'senha-muito-segura-123' };
  const other: TestUser = { email: 'outro-links@example.com', name: 'Outro', password: 'senha-muito-segura-456' };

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
  const post = (url: string, payload: object = {}) => call('POST', url, payload);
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

  async function newNode(title: string) {
    const res = await post('/api/v1/nodes', { title });
    expect(res.statusCode).toBe(201);
    return res.json() as { id: string; title: string };
  }

  async function newItem(nodeId: string, title: string, type = 'note', content?: object) {
    const res = await post(`/api/v1/nodes/${nodeId}/items`, { title, type, ...(content && { content }) });
    expect(res.statusCode).toBe(201);
    return res.json() as { id: string; title: string };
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

  it('extractLinkIds pega ids válidos e distintos, em qualquer profundidade', () => {
    const a = '11111111-1111-4111-8111-111111111111';
    const doc = {
      type: 'doc',
      content: [
        { type: 'bulletList', content: [{ type: 'listItem', content: [docWith('x', { id: a, label: 'A' }).content[0]] }] },
        { type: 'paragraph', content: [{ type: 'itemLink', attrs: { id: a.toUpperCase(), label: 'A' } }] },
        { type: 'paragraph', content: [{ type: 'itemLink', attrs: { id: 'nao-e-uuid', label: 'B' } }] },
      ],
    };
    expect(extractLinkIds(doc)).toEqual([a]);
  });

  it('o nome do link entra na busca e vira [[...]] no Markdown', () => {
    const doc = docWith('Ver ', { id: '11111111-1111-4111-8111-111111111111', label: 'Cavalos [raros]' });
    expect(extractText(doc)).toBe('Ver Cavalos [raros]');
    expect(docToMarkdown(doc)).toBe('Ver [[Cavalos raros]]');
  });

  it('mostra quem cita a nota, sem o próprio item e sem itens apagados', async () => {
    const topic = await newNode('Fauna');
    const target = await newItem(topic.id, 'Cavalos');
    const deck = await newItem(topic.id, 'Raças', 'flashcard_deck');
    const source = await newItem(topic.id, 'Estábulo', 'note', docWith('Ver ', target, deck));
    const gone = await newItem(topic.id, 'Rascunho', 'note', docWith('Antigo ', target));
    // Cita a si mesma: não entra nos backlinks dela.
    await patch(`/api/v1/items/${target.id}`, { content: docWith('Eu ', target) });
    expect((await del(`/api/v1/items/${gone.id}`)).statusCode).toBe(200);

    const res = await get(`/api/v1/items/${target.id}/backlinks`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      { id: source.id, type: 'note', title: 'Estábulo', nodeId: topic.id, nodeTitle: 'Fauna' },
    ]);

    // O deck também é destino.
    expect((await get(`/api/v1/items/${deck.id}/backlinks`)).json().map((b: any) => b.id)).toEqual([source.id]);
  });

  it('a nota traz a situação dos destinos: apagado fica riscado e volta ao restaurar', async () => {
    const topic = await newNode('Mapas');
    const target = await newItem(topic.id, 'Rio Lannahechee');
    const missing = '22222222-2222-4222-8222-222222222222';
    const source = await newItem(topic.id, 'Rotas', 'note', docWith('Por ', target, { id: missing, label: 'Some' }));

    let links = (await get(`/api/v1/items/${source.id}`)).json().links;
    expect(links).toEqual([
      { id: target.id, title: 'Rio Lannahechee', type: 'note', deleted: false },
      { id: missing, title: null, type: null, deleted: true },
    ]);

    await del(`/api/v1/items/${target.id}`);
    links = (await get(`/api/v1/items/${source.id}`)).json().links;
    expect(links[0]).toMatchObject({ id: target.id, deleted: true });

    expect((await post(`/api/v1/trash/item/${target.id}/restore`)).statusCode).toBe(200);
    links = (await get(`/api/v1/items/${source.id}`)).json().links;
    expect(links[0]).toMatchObject({ id: target.id, deleted: false });
  });

  it('item de um tópico apagado conta como apagado', async () => {
    const topic = await newNode('Some');
    const target = await newItem(topic.id, 'Alvo');
    const home = await newNode('Fica');
    const source = await newItem(home.id, 'Fonte', 'note', docWith('', target));
    await del(`/api/v1/nodes/${topic.id}`);
    expect((await get(`/api/v1/items/${source.id}`)).json().links[0]).toMatchObject({ deleted: true });
  });

  it('o seletor busca notas e decks pelo título, sem checklists, sem o próprio item', async () => {
    const topic = await newNode('Seletor');
    const note = await newItem(topic.id, 'Arma de caça');
    const deck = await newItem(topic.id, 'Armas', 'flashcard_deck');
    await newItem(topic.id, 'Armadilhas', 'checklist');
    await newItem(topic.id, 'Armeiro', 'link', { type: 'link', url: 'https://example.com' });

    const res = await get(`/api/v1/link-targets?q=arm&exclude=${note.id}`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([
      { id: deck.id, type: 'flashcard_deck', title: 'Armas', nodeId: topic.id, nodeTitle: 'Seletor' },
    ]);

    // `%` é literal, não curinga.
    expect((await get('/api/v1/link-targets?q=%25')).json()).toEqual([]);
    // Sem texto: os mais recentes.
    expect((await get('/api/v1/link-targets?limit=1')).json()).toHaveLength(1);
    expect((await get('/api/v1/link-targets?outro=1')).statusCode).toBe(400);
  });

  it('não mostra nada de outro usuário', async () => {
    const topic = await newNode('Privado');
    const target = await newItem(topic.id, 'Segredo');
    await newItem(topic.id, 'Cita', 'note', docWith('', target));

    jar = otherJar;
    try {
      expect((await get(`/api/v1/items/${target.id}/backlinks`)).statusCode).toBe(404);
      expect((await get('/api/v1/link-targets?q=Segredo')).json()).toEqual([]);
      const mine = await newNode('Meu');
      // Citar o id de outro usuário: aparece como apagado, sem título.
      const spy = await newItem(mine.id, 'Espião', 'note', docWith('', target));
      expect((await get(`/api/v1/items/${spy.id}`)).json().links).toEqual([
        { id: target.id, title: null, type: null, deleted: true },
      ]);
    } finally {
      jar = ownerJar;
    }
    // E o dono não vê a nota do outro entre os backlinks.
    expect((await get(`/api/v1/items/${target.id}/backlinks`)).json()).toHaveLength(1);
  });

  it('exige sessão', async () => {
    const res = await fetch(`${base}/api/v1/link-targets`);
    expect(res.status).toBe(401);
  });
});
