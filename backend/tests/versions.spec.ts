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

describe('histórico de versões', () => {
  let now = new Date();
  let handle: DbHandle;
  let app: FastifyInstance;
  let base: string;
  const ownerJar = new Jar();
  const otherJar = new Jar();
  let jar = ownerJar;

  const owner: TestUser = { email: 'dono-versions@example.com', name: 'Dono', password: 'senha-muito-segura-123' };
  const other: TestUser = { email: 'outro-versions@example.com', name: 'Outro', password: 'senha-muito-segura-456' };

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

  const doc = (text: string) => ({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
  });
  const newNote = async () => {
    const node = (await post('/api/v1/nodes', { title: 'T' })).json();
    return (await post(`/api/v1/nodes/${node.id}/items`, { title: 'Nota' })).json().id as string;
  };
  const write = (id: string, text: string) => patch(`/api/v1/items/${id}`, { content: doc(text) });
  const versions = async (id: string) =>
    (await get(`/api/v1/items/${id}/versions`)).json() as { id: string }[];
  const textOf = async (id: string, v: string) =>
    (await get(`/api/v1/items/${id}/versions/${v}`)).json().text as string;
  const later = (minutes: number) => (now = new Date(now.getTime() + minutes * 60_000));

  it('guarda o estado anterior no máximo a cada 10 minutos', async () => {
    const id = await newNote();
    await write(id, 'um');
    expect(await versions(id)).toHaveLength(0); // nota vazia não vira versão

    await write(id, 'dois');
    later(5);
    await write(id, 'três');
    expect(await versions(id)).toHaveLength(1);

    later(6);
    await write(id, 'três'); // sem mudança
    expect(await versions(id)).toHaveLength(1);
    await write(id, 'quatro');
    const list = await versions(id);
    expect(await Promise.all(list.map((v) => textOf(id, v.id)))).toEqual(['três', 'um']);
  });

  it('restaurar guarda o atual antes, então dá para voltar', async () => {
    const id = await newNote();
    await write(id, 'antigo');
    await write(id, 'novo');
    const [old] = await versions(id);
    later(1);

    const res = await post(`/api/v1/items/${id}/versions/${old!.id}/restore`, {});
    expect(res.json().content).toEqual(doc('antigo'));
    const [previous] = await versions(id);
    expect(await textOf(id, previous!.id)).toBe('novo');
  });

  it('mantém só as 50 mais recentes', async () => {
    const id = await newNote();
    for (let i = 0; i < 53; i++) {
      later(11);
      await write(id, `v${i}`);
    }
    const list = await versions(id);
    expect(list).toHaveLength(50);
    expect(await textOf(id, list.at(-1)!.id)).toBe('v2');
  });

  it('acesso cruzado: outro usuário não vê nem restaura versões', async () => {
    const id = await newNote();
    await write(id, 'a');
    await write(id, 'b');
    const [v] = await versions(id);
    jar = otherJar;
    expect((await get(`/api/v1/items/${id}/versions`)).statusCode).toBe(404);
    expect((await get(`/api/v1/items/${id}/versions/${v!.id}`)).statusCode).toBe(404);
    expect((await post(`/api/v1/items/${id}/versions/${v!.id}/restore`, {})).statusCode).toBe(404);
    jar = ownerJar;
  });
});
