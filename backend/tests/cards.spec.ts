import { eq } from 'drizzle-orm';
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

const HOUR = 3600_000;
const DAY = 24 * HOUR;

describe('cards e revisão', () => {
  let handle: DbHandle;
  let app: FastifyInstance;
  let base: string;
  // Relógio do serviço de cards, controlado pelo teste (a sessão usa o relógio real).
  let now = new Date('2026-12-01T13:00:00Z'); // 10:00 em São Paulo
  const ownerJar = new Jar();
  const otherJar = new Jar();
  let jar = ownerJar;

  const owner: TestUser = { email: 'dono-cards@example.com', name: 'Dono', password: 'senha-muito-segura-123' };
  const other: TestUser = { email: 'outro-cards@example.com', name: 'Outro', password: 'senha-muito-segura-456' };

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

  async function login(user: TestUser, target: Jar) {
    const res = await fetch(`${base}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: user.email, password: user.password }),
    });
    target.absorb(res.headers.getSetCookie());
    expect(res.status).toBe(200);
  }

  async function newDeck(title: string, newPerDay?: number) {
    const node = await post('/api/v1/nodes', { title: `Tópico ${title}` });
    expect(node.statusCode).toBe(201);
    const res = await post(`/api/v1/nodes/${node.json().id}/items`, { title, type: 'flashcard_deck' });
    expect(res.statusCode).toBe(201);
    const deck = res.json() as { id: string; nodeId: string };
    if (newPerDay !== undefined) {
      expect((await patch(`/api/v1/items/${deck.id}`, { settings: { newPerDay } })).statusCode).toBe(200);
    }
    return deck;
  }

  async function newCard(deckId: string, front: string, back = 'verso') {
    const res = await post(`/api/v1/items/${deckId}/cards`, { front, back });
    expect(res.statusCode).toBe(201);
    return res.json() as { id: string; state: number };
  }

  const queue = async (deckId?: string) => {
    const res = await get(`/api/v1/review/queue${deckId ? `?deckId=${deckId}` : ''}`);
    expect(res.statusCode).toBe(200);
    return res.json().cards as { id: string; state: number; next: Record<string, string> }[];
  };

  const review = (id: string, rating: number, elapsedMs = 5000) =>
    post(`/api/v1/cards/${id}/review`, { rating, elapsedMs });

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
    expect((await put('/api/v1/preferences', { timezone: 'America/Sao_Paulo' })).statusCode).toBe(200);
  });

  afterAll(async () => {
    await app.close();
    await handle.close();
  });

  it('rejeita sem sessão', async () => {
    jar = new Jar();
    expect((await get('/api/v1/review/summary')).statusCode).toBe(401);
    expect((await get('/api/v1/review/queue')).statusCode).toBe(401);
    jar = ownerJar;
  });

  it('deck é um item com ajuste de novas por dia (padrão 20)', async () => {
    const deck = await newDeck('Kana');
    const detail = (await get(`/api/v1/items/${deck.id}`)).json();
    expect(detail).toMatchObject({ type: 'flashcard_deck', settings: { newPerDay: 20 } });

    const updated = await patch(`/api/v1/items/${deck.id}`, { settings: { newPerDay: 5 } });
    expect(updated.json().settings).toEqual({ newPerDay: 5 });

    const list = (await get(`/api/v1/nodes/${deck.nodeId}/items`)).json();
    expect(list[0]).toMatchObject({ type: 'flashcard_deck', settings: { newPerDay: 5 } });

    const node = (await post('/api/v1/nodes', { title: 'Notas' })).json();
    const note = (await post(`/api/v1/nodes/${node.id}/items`, { title: 'Nota' })).json();
    expect(note.settings).toBeUndefined();
    expect((await patch(`/api/v1/items/${note.id}`, { settings: { newPerDay: 3 } })).statusCode).toBe(400);
    expect((await patch(`/api/v1/items/${deck.id}`, { settings: { newPerDay: -1 } })).statusCode).toBe(400);
  });

  it('CRUD de cartas', async () => {
    const deck = await newDeck('CRUD');
    const a = await newCard(deck.id, 'あ', 'a');
    await newCard(deck.id, 'い', 'i');
    expect(a.state).toBe(0);

    const list = (await get(`/api/v1/items/${deck.id}/cards`)).json();
    expect(list.map((c: { front: string }) => c.front)).toEqual(['あ', 'い']);

    const edited = await patch(`/api/v1/cards/${a.id}`, { back: 'a (vogal)' });
    expect(edited.json()).toMatchObject({ front: 'あ', back: 'a (vogal)' });

    expect((await post(`/api/v1/items/${deck.id}/cards`, { front: '   ', back: 'x' })).statusCode).toBe(400);

    expect((await del(`/api/v1/cards/${a.id}`)).statusCode).toBe(200);
    expect((await get(`/api/v1/items/${deck.id}/cards`)).json()).toHaveLength(1);
    expect((await patch(`/api/v1/cards/${a.id}`, { front: 'x' })).statusCode).toBe(404);
  });

  it('cartas só entram em deck: nota não aceita', async () => {
    const node = (await post('/api/v1/nodes', { title: 'Só notas' })).json();
    const note = (await post(`/api/v1/nodes/${node.id}/items`, { title: 'Nota' })).json();
    expect((await post(`/api/v1/items/${note.id}/cards`, { front: 'a', back: 'b' })).statusCode).toBe(404);
  });

  it('agenda com FSRS, mostra prévias e grava o evento com teto de tempo', async () => {
    const deck = await newDeck('Agenda');
    const again = await newCard(deck.id, 'Errei');
    const easy = await newCard(deck.id, 'Fácil');

    const q = await queue(deck.id);
    expect(q.map((c) => c.id)).toEqual([again.id, easy.id]);
    const t = (k: string) => new Date(q[0]!.next[k]!).getTime();
    expect(t('again')).toBeLessThan(t('good'));
    expect(t('good')).toBeLessThanOrEqual(t('easy'));

    const r1 = await review(again.id, 1, 999_999);
    expect(r1.statusCode).toBe(200);
    expect(r1.json().state).toBe(1); // Learning
    expect(new Date(r1.json().dueAt).getTime() - now.getTime()).toBeLessThan(HOUR);

    const r2 = await review(easy.id, 4);
    expect(r2.json().state).toBe(2); // Review
    expect(new Date(r2.json().dueAt).getTime() - now.getTime()).toBeGreaterThan(DAY);

    // O que errou volta no fim da fila (aprendizado que vence em minutos).
    expect((await queue(deck.id)).map((c) => c.id)).toEqual([again.id]);

    const events = await handle.db.select().from(activityEvent).where(eq(activityEvent.cardId, again.id));
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ type: 'card_reviewed', itemId: deck.id });
    expect(events[0]!.data).toMatchObject({ rating: 1, elapsedMs: 60_000, stateBefore: 0, stateAfter: 1 });

    // Dias depois, os dois estão vencidos: o mais atrasado (o que errou) vem primeiro.
    const saved = now;
    try {
      now = new Date(new Date(r2.json().dueAt).getTime() + HOUR);
      expect((await queue(deck.id)).map((c) => c.id)).toEqual([again.id, easy.id]);
    } finally {
      now = saved;
    }
  });

  it('limita novas por dia e vira o dia às 04:00 no fuso do usuário', async () => {
    const saved = now;
    try {
    const deck = await newDeck('Limite', 1);
    const c1 = await newCard(deck.id, 'um');
    await newCard(deck.id, 'dois');

    expect((await queue(deck.id)).map((c) => c.id)).toEqual([c1.id]);
    await review(c1.id, 4);
    expect(await queue(deck.id)).toHaveLength(0);

    const deckSummary = async () =>
      (await get('/api/v1/review/summary')).json().decks.find((d: { deckId: string }) => d.deckId === deck.id);
    expect(await deckSummary()).toBeUndefined();

    now = new Date('2026-12-02T04:30:00Z'); // 01:30 local: ainda é o mesmo dia de estudo
    expect(await queue(deck.id)).toHaveLength(0);

    now = new Date('2026-12-02T07:00:00Z'); // 04:00 local: dia novo
    expect(await queue(deck.id)).toHaveLength(1);
    expect(await deckSummary()).toMatchObject({ new: 1, due: 0, title: 'Limite' });
    } finally {
      now = saved;
    }
  });

  it('fila e resumo de "tudo" cobrem todos os decks', async () => {
    const all = await queue();
    const summary = (await get('/api/v1/review/summary')).json();
    expect(summary.total).toBeGreaterThan(0);
    const fromSummary = summary.decks.reduce((s: number, d: { due: number; new: number }) => s + d.due + d.new, 0);
    expect(summary.total).toBe(fromSummary);
    expect(all.length).toBeGreaterThanOrEqual(summary.total);
  });

  it('deck apagado some da fila e do resumo; cartas dele não são revisáveis', async () => {
    const deck = await newDeck('Apagado');
    const c = await newCard(deck.id, 'x');
    expect((await del(`/api/v1/items/${deck.id}`)).statusCode).toBe(200);
    expect((await queue()).some((q) => q.id === c.id)).toBe(false);
    expect((await get(`/api/v1/review/queue?deckId=${deck.id}`)).statusCode).toBe(404);
    expect((await review(c.id, 3)).statusCode).toBe(404);
    const summary = (await get('/api/v1/review/summary')).json();
    expect(summary.decks.some((d: { deckId: string }) => d.deckId === deck.id)).toBe(false);
  });

  it('preferências: fuso válido', async () => {
    expect((await get('/api/v1/preferences')).json()).toEqual({ timezone: 'America/Sao_Paulo' });
    expect((await put('/api/v1/preferences', { timezone: 'Marte/Olympus' })).statusCode).toBe(400);
    expect((await put('/api/v1/preferences', { rating: 1 })).statusCode).toBe(400);
  });

  it('acesso cruzado: outro usuário não vê nem mexe', async () => {
    const deck = await newDeck('Privado');
    const c = await newCard(deck.id, 'segredo');

    jar = otherJar;
    expect((await get(`/api/v1/items/${deck.id}/cards`)).statusCode).toBe(404);
    expect((await post(`/api/v1/items/${deck.id}/cards`, { front: 'a', back: 'b' })).statusCode).toBe(404);
    expect((await patch(`/api/v1/cards/${c.id}`, { front: 'x' })).statusCode).toBe(404);
    expect((await del(`/api/v1/cards/${c.id}`)).statusCode).toBe(404);
    expect((await review(c.id, 3)).statusCode).toBe(404);
    expect((await get(`/api/v1/review/queue?deckId=${deck.id}`)).statusCode).toBe(404);
    expect(await queue()).toHaveLength(0);
    expect((await get('/api/v1/review/summary')).json()).toEqual({ total: 0, decks: [] });
    expect((await get('/api/v1/preferences')).json()).toEqual({ timezone: 'UTC' });
    jar = ownerJar;
  });
});
