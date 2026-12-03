import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuth } from '../src/auth.js';
import { buildApp } from '../src/build-app.js';
import { loadEnv } from '../src/config/env.js';
import { createDb, type DbHandle } from '../src/db/client.js';
import { activityEvent, userPreferences } from '../src/db/schema/index.js';
import { historyFrom } from '../src/modules/progress/history.js';
import { levelFor } from '../src/modules/progress/rules.js';
import { medalFor, periodStart } from '../src/modules/progress/stats.js';

const env = loadEnv({
  NODE_ENV: 'test',
  AUTH_SECRET: 'x'.repeat(40),
  ALLOW_SIGNUP: 'false',
  FRONTEND_ORIGIN: 'http://localhost:5173',
  BASE_URL: 'http://localhost:3333',
});

describe('níveis', () => {
  it('cada nível pede 100 XP a mais que o anterior', () => {
    expect(levelFor(0)).toEqual({ level: 1, xpInLevel: 0, xpForNext: 100 });
    expect(levelFor(99).level).toBe(1);
    expect(levelFor(100)).toEqual({ level: 2, xpInLevel: 0, xpForNext: 200 });
    expect(levelFor(350)).toEqual({ level: 3, xpInLevel: 50, xpForNext: 300 });
  });
});

describe('períodos e medalhas', () => {
  it('a semana começa na segunda e o mês no dia 1', () => {
    expect(periodStart('2026-12-02', 'day')).toBe('2026-12-02');
    expect(periodStart('2026-12-02', 'week')).toBe('2026-11-30');
    expect(periodStart('2026-12-06', 'week')).toBe('2026-11-30');
    expect(periodStart('2026-12-02', 'month')).toBe('2026-12-01');
  });

  it('a medalha depende de quantos objetivos faltam', () => {
    expect([0, 1, 2, 3].map((done) => medalFor(done, 3))).toEqual([null, 'bronze', 'silver', 'gold']);
    expect(medalFor(1, 2)).toBe('silver');
    expect(medalFor(1, 1)).toBe('gold');
  });
});

describe('histórico', () => {
  const day = (cards: number) => ({ cards, checklists: 0, xp: cards * 10 });

  it('data cada marco e guarda só a melhor medalha de cada período', () => {
    const history = historyFrom({
      days: new Map([
        ['2026-11-30', day(5)],
        ['2026-12-01', day(6)],
        ['2026-12-07', day(2)],
      ]),
      achievements: [{ id: 'u1', title: 'Doze', metric: 'cards', target: 12 }],
      goals: [
        {
          id: 'g',
          title: 'Semana',
          period: 'week',
          createdOn: '2026-12-01',
          objectives: [
            { metric: 'cards', target: 2 },
            { metric: 'xp', target: 100 },
          ],
        },
      ],
    });
    const keys = Object.fromEntries(history.map((e) => [e.key, e.date]));
    expect(keys).toEqual({
      'achievement:cards-1': '2026-12-01',
      'level:2': '2026-12-01',
      'achievement:days-1': '2026-12-07',
      'achievement:u1': '2026-12-07',
      // Na primeira semana a prata vira ouro; na segunda fica na prata.
      'medal:g:2026-11-30:gold': '2026-12-01',
      'medal:g:2026-12-07:silver': '2026-12-07',
    });
    expect(history[0]!.date).toBe('2026-12-07');
  });
});

describe('progresso', () => {
  let handle: DbHandle;
  let app: FastifyInstance;
  let base = '';
  let cookie = '';
  let userId = '';

  beforeAll(async () => {
    handle = await createDb({ inMemory: true });
    ({ app } = await buildApp(env, handle.db, { clock: () => new Date('2026-12-02T15:00:00Z') }));
    const body = { email: 'progresso@example.com', name: 'Dono', password: 'senha-muito-segura-123' };
    const auth = createAuth({ env, db: handle.db, allowSignup: true });
    userId = (await auth.api.signUpEmail({ body })).user.id;
    base = await app.listen({ port: 0, host: '127.0.0.1' });
    const res = await fetch(`${base}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: env.FRONTEND_ORIGIN },
      body: JSON.stringify({ email: body.email, password: body.password }),
    });
    cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    await handle.db.insert(userPreferences).values({ userId, timezone: 'America/Sao_Paulo' });
  });

  afterAll(async () => {
    await app.close();
    await handle.close();
  });

  const progress = () => fetch(`${base}/api/v1/progress`, { headers: { cookie } });

  const events = (type: string, at: string, n: number, data: Record<string, unknown> = {}) =>
    handle.db
      .insert(activityEvent)
      .values(Array.from({ length: n }, () => ({ userId, type, occurredAt: new Date(at), data })));

  it('exige sessão', async () => {
    expect((await fetch(`${base}/api/v1/progress`)).status).toBe(401);
  });

  it('soma por evento, com teto por dia de estudo no fuso do usuário', async () => {
    // 60 revisões num dia passam do teto: contam 500.
    await events('card_reviewed', '2026-12-01T15:00:00Z', 60);
    // 03:00 em São Paulo ainda é o dia 1: não rende nada.
    await events('checklist_completed', '2026-12-02T06:00:00Z', 1);
    // Hoje: uma revisão e uma checklist.
    await events('card_reviewed', '2026-12-02T14:00:00Z', 1);
    await events('checklist_completed', '2026-12-02T14:00:00Z', 1);

    expect(await (await progress()).json()).toMatchObject({
      totalXp: 540,
      level: 3,
      xpInLevel: 240,
      xpForNext: 300,
      rankIndex: 0,
      todayXp: 40,
      dailyCap: 500,
    });
  });

  it('a mesma checklist rende uma vez por dia', async () => {
    const before = (await (await progress()).json()) as { totalXp: number };
    // Remarcada três vezes hoje, outra checklist hoje, e a primeira de novo em outro dia.
    await events('checklist_completed', '2026-12-02T14:00:00Z', 3, { checklistId: 'a' });
    await events('checklist_completed', '2026-12-02T14:00:00Z', 1, { checklistId: 'b' });
    await events('checklist_completed', '2026-11-28T14:00:00Z', 1, { checklistId: 'a' });

    expect(await (await progress()).json()).toMatchObject({ totalXp: before.totalXp + 90 });
  });

  it('metas: andamento do período, medalha e exclusão', async () => {
    const send = (method: string, path: string, body?: object) =>
      fetch(base + path, {
        method,
        headers: {
          cookie,
          origin: env.FRONTEND_ORIGIN,
          ...(body && { 'content-type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
      });
    const objective = { metric: 'cards', target: 1 };
    const invalid = { title: 'x', period: 'day', objectives: [objective, objective] };
    expect((await send('POST', '/api/v1/goals', invalid)).status).toBe(400);

    const created = await send('POST', '/api/v1/goals', {
      title: 'Ronda do dia',
      period: 'day',
      objectives: [objective, { metric: 'checklists', target: 99 }],
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };

    expect(await (await send('GET', '/api/v1/goals')).json()).toMatchObject([
      { id, medal: 'silver', objectives: [{ current: 1 }, { current: 3 }] },
    ]);

    const backup = (await (await send('GET', '/api/v1/export')).json()) as { goals: object[] };
    expect(backup.goals).toHaveLength(1);

    expect((await send('DELETE', `/api/v1/goals/${id}`)).status).toBe(200);
    expect((await send('DELETE', `/api/v1/goals/${id}`)).status).toBe(404);
  });

  it('conquistas: fixas pelo total e as do usuário, com backup e exclusão', async () => {
    const send = (method: string, path: string, body?: object) =>
      fetch(base + path, {
        method,
        headers: {
          cookie,
          origin: env.FRONTEND_ORIGIN,
          ...(body && { 'content-type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
      });
    const invalid = { title: 'x', metric: 'days', target: 1 };
    expect((await send('POST', '/api/v1/achievements', invalid)).status).toBe(400);
    const created = await send('POST', '/api/v1/achievements', {
      title: 'Mil cartas',
      metric: 'cards',
      target: 1000,
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };

    const list = (await (await send('GET', '/api/v1/achievements')).json()) as {
      builtin: { id: string }[];
      custom: object[];
    };
    const find = (key: string) => list.builtin.find((a) => a.id === key);
    expect(list.builtin).toHaveLength(15);
    expect(find('cards-1')).toMatchObject({ target: 10, current: 61, unlocked: true });
    expect(find('cards-2')).toMatchObject({ target: 100, unlocked: false });
    // Dias 28/11, 01/12 e 02/12.
    expect(find('days-1')).toMatchObject({ current: 3, unlocked: true });
    expect(list.custom).toMatchObject([{ id, current: 61, unlocked: false }]);

    const backup = (await (await send('GET', '/api/v1/export')).json()) as {
      achievements: object[];
    };
    expect(backup.achievements).toHaveLength(1);

    expect((await send('DELETE', `/api/v1/achievements/${id}`)).status).toBe(200);
    expect((await send('DELETE', `/api/v1/achievements/${id}`)).status).toBe(404);
  });

  it('histórico: exige sessão e traz os marcos', async () => {
    expect((await fetch(`${base}/api/v1/history`)).status).toBe(401);
    const res = await fetch(`${base}/api/v1/history`, { headers: { cookie } });
    const { history } = (await res.json()) as { history: { key: string }[] };
    expect(history.map((e) => e.key)).toContain('achievement:cards-1');
  });

  it('modo de teste: o descarte tira só o que foi estudado durante o teste', async () => {
    const mode = (method: string) =>
      fetch(`${base}/api/v1/xp-test`, { method, headers: { cookie, origin: env.FRONTEND_ORIGIN } });
    const read = async () =>
      (await (await progress()).json()) as { totalXp: number; testing: boolean };
    const pause = () => new Promise((resolve) => setTimeout(resolve, 20));
    const before = await read();
    await pause();

    expect((await mode('POST')).status).toBe(200);
    await pause();
    await events('card_reviewed', '2026-12-02T14:00:00Z', 2);
    expect(await read()).toMatchObject({ totalXp: before.totalXp + 20, testing: true });
    await pause();

    expect((await mode('DELETE')).status).toBe(200);
    expect(await read()).toMatchObject({ totalXp: before.totalXp, testing: false });

    await pause();
    await events('card_reviewed', '2026-12-02T14:00:00Z', 1);
    expect((await read()).totalXp).toBe(before.totalXp + 10);
  });
});
