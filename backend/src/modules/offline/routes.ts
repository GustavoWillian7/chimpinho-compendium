import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { OfflineService } from './service.js';

function makeHeaders(request: FastifyRequest) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(request.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((item) => headers.append(k, item));
    else headers.set(k, v);
  }
  return headers;
}

export async function offlineRoutes(app: FastifyInstance, opts: { db: Database; auth: Auth; clock?: () => Date }) {
  const service = new OfflineService(opts.db, opts.auth, opts.clock);

  // Dados pessoais: nunca em cache compartilhado.
  app.get('/api/v1/offline/snapshot', async (request, reply) => {
    reply.header('cache-control', 'private, no-store');
    return service.snapshot(makeHeaders(request));
  });
}
