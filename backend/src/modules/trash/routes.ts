import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import type { Storage } from '../attachments/storage.js';
import { TrashError, TrashService } from './service.js';

const paramsSchema = z.object({ kind: z.enum(['node', 'item', 'card']), id: z.string().uuid() });

function makeHeaders(request: FastifyRequest) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(request.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((item) => headers.append(k, item));
    else headers.set(k, v);
  }
  return headers;
}

function parseParams(params: unknown) {
  const parsed = paramsSchema.safeParse(params);
  if (!parsed.success) throw new TrashError('invalid_input', 400);
  return parsed.data;
}

export async function trashRoutes(
  app: FastifyInstance,
  opts: { db: Database; auth: Auth; storage: Storage | undefined; clock?: () => Date },
) {
  const service = new TrashService(opts.db, opts.auth, opts.storage, opts.clock);

  app.get('/api/v1/trash', async (request) => service.list(makeHeaders(request)));

  app.delete('/api/v1/trash', async (request) => service.empty(makeHeaders(request)));

  app.post('/api/v1/trash/:kind/:id/restore', async (request) => {
    const { kind, id } = parseParams(request.params);
    return service.restore(makeHeaders(request), kind, id);
  });

  app.delete('/api/v1/trash/:kind/:id', async (request) => {
    const { kind, id } = parseParams(request.params);
    return service.remove(makeHeaders(request), kind, id);
  });
}
