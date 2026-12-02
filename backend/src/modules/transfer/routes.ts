import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { MAX_IMPORT_BYTES, backupSchema } from './schemas.js';
import { TransferError, TransferService } from './service.js';

function makeHeaders(request: FastifyRequest) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(request.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((item) => headers.append(k, item));
    else headers.set(k, v);
  }
  return headers;
}

const day = () => new Date().toISOString().slice(0, 10);

export async function transferRoutes(app: FastifyInstance, opts: { db: Database; auth: Auth }) {
  const service = new TransferService(opts.db, opts.auth);

  app.get('/api/v1/export', async (request, reply) => {
    const backup = await service.exportJson(makeHeaders(request));
    reply.header('content-disposition', `attachment; filename="compendium-${day()}.json"`);
    return backup;
  });

  app.get('/api/v1/export/markdown', async (request, reply) => {
    const zip = await service.exportMarkdown(makeHeaders(request));
    reply.header('content-disposition', `attachment; filename="compendium-${day()}.zip"`);
    reply.type('application/zip');
    return reply.send(zip);
  });

  app.post(
    '/api/v1/import',
    {
      bodyLimit: MAX_IMPORT_BYTES,
      // Sem sessão não se aceita nem ler um corpo desse tamanho.
      onRequest: async (request) => service.authorize(makeHeaders(request)),
    },
    async (request) => {
      const parsed = backupSchema.safeParse(request.body);
      if (!parsed.success) throw new TransferError('invalid_backup', 400);
      return service.importJson(makeHeaders(request), parsed.data);
    },
  );
}
