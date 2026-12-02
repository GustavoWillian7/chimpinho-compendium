import type { FastifyInstance } from 'fastify';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/build-app.js';
import { createAuth } from '../src/auth.js';
import { loadEnv } from '../src/config/env.js';
import { createDb, type DbHandle } from '../src/db/client.js';
import { docToMarkdown } from '../src/modules/transfer/markdown.js';

const env = loadEnv({
  NODE_ENV: 'test',
  AUTH_SECRET: 'x'.repeat(40),
  ALLOW_SIGNUP: 'false',
  FRONTEND_ORIGIN: 'http://localhost:5173',
  BASE_URL: 'http://localhost:3333',
});

describe('docToMarkdown', () => {
  it('converte blocos e marcas do editor', () => {
    const text = (value: string, ...marks: string[]) => ({
      type: 'text',
      text: value,
      marks: marks.map((type) => ({ type })),
    });
    const para = (...content: object[]) => ({ type: 'paragraph', content });
    const doc = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [text('Título')] },
        para(text('um '), text('dois', 'bold'), text(' '), text('três', 'italic')),
        para(text('# não é título')),
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                para(text('a')),
                { type: 'orderedList', content: [{ type: 'listItem', content: [para(text('b'))] }] },
              ],
            },
          ],
        },
        { type: 'blockquote', content: [para(text('citação'))] },
      ],
    };
    expect(docToMarkdown(doc)).toBe(
      '## Título\n\num **dois** *três*\n\n\\# não é título\n\n- a\n\n  1. b\n\n> citação',
    );
  });
});

describe('exportar e importar', () => {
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

  beforeAll(async () => {
    handle = await createDb({ inMemory: true });
    ({ app } = await buildApp(env, handle.db));
    base = await app.listen({ port: 0, host: '127.0.0.1' });
    const auth = createAuth({ env, db: handle.db, allowSignup: true });
    for (const who of ['owner', 'other'] as const) {
      const user = { email: `${who}-transfer@example.com`, password: 'senha-muito-segura-123' };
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
    expect((await call('GET', '/api/v1/export')).status).toBe(401);
    expect((await raw('GET', '/api/v1/export/markdown')).status).toBe(401);
    expect((await call('POST', '/api/v1/import', {})).status).toBe(401);
    cookie = cookies.owner;
  });

  it('recupera o que foi apagado de vez, sem duplicar nem sobrescrever', async () => {
    const root = await post('/api/v1/nodes', { title: 'Japonês' });
    const child = await post('/api/v1/nodes', { title: 'Kanji', parentId: root.id });
    const note = await post(`/api/v1/nodes/${child.id}/items`, { title: 'Radicais' });
    const deck = await post(`/api/v1/nodes/${root.id}/items`, {
      title: 'Kana',
      type: 'flashcard_deck',
    });
    await post(`/api/v1/items/${deck.id}/cards`, { front: 'あ', back: 'a' });
    await call('PUT', `/api/v1/items/${note.id}/tags`, { names: ['JLPT'] });
    const backup = await get('/api/v1/export');
    expect(backup.nodes).toHaveLength(2);
    expect(backup.nodes[0]).not.toHaveProperty('userId');

    // Na lixeira: não volta pela importação.
    await call('DELETE', `/api/v1/nodes/${root.id}`);
    expect(await post('/api/v1/import', backup)).toEqual({
      nodes: 0,
      items: 0,
      cards: 0,
      inTrash: 4,
    });

    await call('DELETE', '/api/v1/trash');
    expect(await post('/api/v1/import', backup)).toEqual({
      nodes: 2,
      items: 2,
      cards: 1,
      inTrash: 0,
    });
    expect((await get(`/api/v1/nodes/${child.id}`)).path).toBe(`${root.id}/${child.id}`);
    expect((await get(`/api/v1/items/${note.id}`)).tags.map((t: any) => t.name)).toEqual(['JLPT']);
    expect(await get(`/api/v1/items/${deck.id}/cards`)).toHaveLength(1);

    await call('PATCH', `/api/v1/items/${note.id}`, { title: 'Editada depois' });
    expect((await post('/api/v1/import', backup)).items).toBe(0);
    expect((await get(`/api/v1/items/${note.id}`)).title).toBe('Editada depois');
  });

  it('outro usuário não grava nada no conteúdo alheio', async () => {
    const backup = await get('/api/v1/export');
    cookie = cookies.other;
    expect(await post('/api/v1/import', backup)).toMatchObject({ nodes: 0, items: 0, cards: 0 });
    // Item novo apontando para o tópico do dono: ignorado.
    const forged = {
      ...backup,
      nodes: [],
      cards: [],
      items: [{ ...backup.items[0], id: crypto.randomUUID() }],
    };
    expect((await post('/api/v1/import', forged)).items).toBe(0);
    expect((await get('/api/v1/export')).items).toEqual([]);
    cookie = cookies.owner;
  });

  it('recusa arquivo que não é um backup válido', async () => {
    const backup = await get('/api/v1/export');
    const link = {
      ...backup.items[0],
      type: 'link',
      content: { type: 'link', url: 'javascript:alert(1)' },
    };
    for (const bad of [{}, { ...backup, version: 99 }, { ...backup, items: [link] }]) {
      expect((await call('POST', '/api/v1/import', bad)).status).toBe(400);
    }
  });

  it('gera um zip com uma pasta por tópico e um .md por item', async () => {
    const res = await raw('GET', '/api/v1/export/markdown');
    expect(res.headers.get('content-type')).toBe('application/zip');
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    expect(Object.keys(files)).toContain('Japonês/Kanji/Editada depois.md');
    expect(strFromU8(files['Japonês/Kana.md']!)).toContain('## あ\n\na');
  });
});
