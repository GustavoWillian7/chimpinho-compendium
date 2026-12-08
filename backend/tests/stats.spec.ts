import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/build-app.js';
import { createAuth } from '../src/auth.js';
import { loadEnv } from '../src/config/env.js';
import { createDb, type DbHandle } from '../src/db/client.js';
import { addDays, computeStats, stageOf, streaks } from '../src/modules/stats/compute.js';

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

describe('cálculo das estatísticas', () => {
  // 15:00 UTC = 12:00 em São Paulo: o dia de estudo é 08/12.
  const now = new Date('2026-12-08T15:00:00Z');
  const tz = 'America/Sao_Paulo';
  const at = (iso: string, rating = 3, elapsedMs = 10_000) => ({
    occurredAt: new Date(iso),
    data: { rating, elapsedMs },
  });

  it('addDays atravessa mês e ano', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('sequência: atual vale até ontem; melhor é a maior já feita', () => {
    const days = new Set(['2026-11-01', '2026-11-02', '2026-11-03', '2026-12-06', '2026-12-07']);
    expect(streaks(days, '2026-12-08')).toEqual({ current: 2, best: 3 });
    expect(streaks(new Set([...days, '2026-12-08']), '2026-12-08')).toEqual({ current: 3, best: 3 });
    expect(streaks(new Set(['2026-12-05']), '2026-12-08')).toEqual({ current: 0, best: 1 });
  });

  it('estágios: novo, aprendendo (e reaprendendo), jovem e maduro', () => {
    const due = new Date();
    expect(stageOf({ state: 0, scheduledDays: 0, dueAt: due })).toBe('new');
    expect(stageOf({ state: 1, scheduledDays: 0, dueAt: due })).toBe('learning');
    expect(stageOf({ state: 3, scheduledDays: 2, dueAt: due })).toBe('learning');
    expect(stageOf({ state: 2, scheduledDays: 20, dueAt: due })).toBe('young');
    expect(stageOf({ state: 2, scheduledDays: 21, dueAt: due })).toBe('mature');
  });

  it('soma o período no dia de estudo local (vira às 04:00) e calcula acerto e tempo', () => {
    const stats = computeStats({
      reviews: [
        at('2026-12-08T12:00:00Z'), // 09:00 local de 08/12
        at('2026-12-08T06:30:00Z', 1), // 03:30 local: ainda é 07/12; "Errei"
        at('2026-12-02T12:00:00Z'), // 02/12: fora dos últimos 7 dias
        at('2025-01-01T12:00:00Z'), // fora do calendário de 1 ano
      ],
      checklistDates: ['2026-12-08', '2026-12-01'],
      cards: [],
      tz,
      now,
      days: 7,
    });
    expect(stats.period).toEqual({ days: 7, from: '2026-12-02', to: '2026-12-08' });
    expect(stats.perDay).toHaveLength(7);
    expect(stats.perDay.at(-1)).toEqual({ date: '2026-12-08', reviews: 1, correct: 1, timeMs: 10_000 });
    expect(stats.perDay.at(-2)).toEqual({ date: '2026-12-07', reviews: 1, correct: 0, timeMs: 10_000 });
    expect(stats.summary).toEqual({
      reviews: 3,
      accuracy: 2 / 3,
      timeMs: 30_000,
      studiedDays: 3,
      checklists: 1,
    });
    expect(stats.calendar).toHaveLength(365);
    expect(stats.calendar.at(-1)).toEqual({ date: '2026-12-08', reviews: 1 });
    expect(stats.calendar.reduce((s, d) => s + d.reviews, 0)).toBe(3);
    expect(stats.streak).toEqual({ current: 2, best: 2 });
  });

  it('sem revisões, o acerto é null (não 0%)', () => {
    const stats = computeStats({ reviews: [], checklistDates: [], cards: [], tz, now, days: 30 });
    expect(stats.summary.accuracy).toBeNull();
    expect(stats.perDay).toHaveLength(30);
  });

  it('previsão: atrasados contam hoje; novos não entram; 14 dias', () => {
    const stats = computeStats({
      reviews: [],
      checklistDates: [],
      cards: [
        { state: 2, scheduledDays: 30, dueAt: new Date('2026-12-01T12:00:00Z') }, // atrasado
        { state: 2, scheduledDays: 5, dueAt: new Date('2026-12-08T20:00:00Z') }, // hoje
        { state: 1, scheduledDays: 0, dueAt: new Date('2026-12-10T12:00:00Z') },
        { state: 2, scheduledDays: 40, dueAt: new Date('2027-02-01T12:00:00Z') }, // além dos 14 dias
        { state: 0, scheduledDays: 0, dueAt: new Date('2026-12-08T12:00:00Z') }, // novo
      ],
      tz,
      now,
      days: 30,
    });
    expect(stats.forecast).toHaveLength(14);
    expect(stats.forecast[0]).toEqual({ date: '2026-12-08', due: 2 });
    expect(stats.forecast[2]).toEqual({ date: '2026-12-10', due: 1 });
    expect(stats.forecast.reduce((s, d) => s + d.due, 0)).toBe(3);
    expect(stats.cards).toEqual({ new: 1, learning: 1, young: 1, mature: 2, total: 5 });
  });
});

describe('GET /api/v1/stats', () => {
  let handle: DbHandle;
  let app: FastifyInstance;
  let base: string;
  const jar = new Jar();
  let now = new Date('2026-12-08T15:00:00Z');
  const owner = { email: 'dono-stats@example.com', name: 'Dono', password: 'senha-muito-segura-123' };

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

  beforeAll(async () => {
    handle = await createDb({ inMemory: true });
    ({ app } = await buildApp(env, handle.db, { clock: () => now }));
    base = await app.listen({ port: 0, host: '127.0.0.1' });
    const auth = createAuth({ env, db: handle.db, allowSignup: true });
    await auth.api.signUpEmail({ body: owner });
    const res = await fetch(`${base}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ email: owner.email, password: owner.password }),
    });
    jar.absorb(res.headers.getSetCookie());
    await call('PUT', '/api/v1/preferences', { timezone: 'America/Sao_Paulo' });
  });

  afterAll(async () => {
    await app.close();
    await handle.close();
  });

  it('junta revisões, cartões e acervo, com filtro por deck', async () => {
    const topic = (await post('/api/v1/nodes', { title: 'Japonês' })).json();
    const kana = (await post(`/api/v1/nodes/${topic.id}/items`, { title: 'Kana', type: 'flashcard_deck' })).json();
    const kanji = (await post(`/api/v1/nodes/${topic.id}/items`, { title: 'Kanji', type: 'flashcard_deck' })).json();
    await post(`/api/v1/nodes/${topic.id}/items`, { title: 'Gramática' });
    const a = (await post(`/api/v1/items/${kana.id}/cards`, { front: 'か', back: 'ka' })).json();
    await post(`/api/v1/items/${kana.id}/cards`, { front: 'き', back: 'ki' });
    const c = (await post(`/api/v1/items/${kanji.id}/cards`, { front: '日', back: 'sol' })).json();

    now = new Date('2026-12-07T15:00:00Z');
    await post(`/api/v1/cards/${a.id}/review`, { rating: 1, elapsedMs: 4000 });
    now = new Date('2026-12-08T15:00:00Z');
    await post(`/api/v1/cards/${a.id}/review`, { rating: 3, elapsedMs: 6000 });
    await post(`/api/v1/cards/${c.id}/review`, { rating: 4, elapsedMs: 2000 });

    const all = await get('/api/v1/stats?days=7');
    expect(all.statusCode).toBe(200);
    const s = all.json();
    expect(s.summary).toMatchObject({ reviews: 3, timeMs: 12_000, studiedDays: 2 });
    expect(s.summary.accuracy).toBeCloseTo(2 / 3);
    expect(s.streak).toEqual({ current: 2, best: 2 });
    expect(s.cards).toMatchObject({ new: 1, total: 3 });
    expect(s.collection).toEqual({ notes: 1, decks: 2, checklists: 0, links: 0, tags: 0 });
    expect(s.decks.map((d: any) => d.title)).toEqual(['Kana', 'Kanji']);
    expect(s.deckId).toBeNull();

    const one = (await get(`/api/v1/stats?days=30&deckId=${kana.id}`)).json();
    expect(one.summary.reviews).toBe(2);
    expect(one.cards.total).toBe(2);
    expect(one.perDay).toHaveLength(30);
    expect(one.deckId).toBe(kana.id);
  });

  it('valida período e deck', async () => {
    expect((await get('/api/v1/stats?days=10')).statusCode).toBe(400);
    expect((await get('/api/v1/stats?outro=1')).statusCode).toBe(400);
    expect((await get('/api/v1/stats?deckId=11111111-1111-4111-8111-111111111111')).statusCode).toBe(404);
    expect((await get('/api/v1/stats')).json().perDay).toHaveLength(30);
  });

  it('exige sessão', async () => {
    expect((await fetch(`${base}/api/v1/stats`)).status).toBe(401);
  });
});
