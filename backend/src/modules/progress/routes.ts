import type { FastifyInstance } from 'fastify';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { ProgressService } from './service.js';

export async function progressRoutes(
  app: FastifyInstance,
  opts: { db: Database; auth: Auth; clock?: () => Date },
) {
  const service = new ProgressService(opts.db, opts.auth, opts.clock);

  app.get('/api/v1/progress', async (request) => {
    const headers = new Headers();
    for (const [k, v] of Object.entries(request.headers)) if (typeof v === 'string') headers.set(k, v);
    return service.get(headers);
  });
}
