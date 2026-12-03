import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuth } from '../src/auth.js';
import { buildApp } from '../src/build-app.js';
import { loadEnv } from '../src/config/env.js';
import { createDb, type DbHandle } from '../src/db/client.js';
import { activityEvent, userPreferences } from '../src/db/schema/index.js';
import { levelFor } from '../src/modules/progress/rules.js';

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
});
