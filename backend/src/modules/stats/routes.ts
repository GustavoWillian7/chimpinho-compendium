import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { StatsError, StatsService } from './service.js';

export const STATS_PERIODS = [7, 30, 365] as const;

const querySchema = z
  .object({
    days: z.coerce
      .number()
      .refine((n) => (STATS_PERIODS as readonly number[]).includes(n), { message: 'invalid_period' })
      .default(30),
    deckId: z.string().uuid().optional(),
  })
  .strict();

function makeHeaders(request: FastifyRequest) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(request.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((item) => headers.append(k, item));
    else headers.set(k, v);
  }
  return headers;
}

export async function statsRoutes(app: FastifyInstance, opts: { db: Database; auth: Auth; clock?: () => Date }) {
  const service = new StatsService(opts.db, opts.auth, opts.clock);

  app.get('/api/v1/stats', async (request) => {
    const parsed = querySchema.safeParse(request.query);
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
      throw new StatsError(`invalid_input: ${issues}`, 400);
    }
    return service.get(makeHeaders(request), parsed.data);
  });
}
