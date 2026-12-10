import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { z, ZodTypeAny } from 'zod';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { deckParamsSchema } from '../cards/schemas.js';
import { MAX_CARD_IMPORT_BYTES, importDeckSchema, importTreeSchema } from './schemas.js';
import { CardImportError, CardImportService } from './service.js';

function makeHeaders(request: FastifyRequest) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(request.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((item) => headers.append(k, item));
    else headers.set(k, v);
  }
  return headers;
}

function parse<T extends ZodTypeAny>(schema: T, data: unknown): z.output<T> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
    throw new CardImportError(`invalid_input: ${issues}`, 400);
  }
  return parsed.data;
}

/** Importação de cartões de arquivos de texto (P:/R:, exportação do Anki). */
export async function cardImportRoutes(app: FastifyInstance, opts: { db: Database; auth: Auth }) {
  const service = new CardImportService(opts.db, opts.auth);
  const options = {
    bodyLimit: MAX_CARD_IMPORT_BYTES,
    // Sem sessão não se aceita nem ler um corpo desse tamanho.
    onRequest: async (request: FastifyRequest) => service.authorize(makeHeaders(request)),
  };

  app.post('/api/v1/import/cards', options, async (request) => {
    const body = parse(importTreeSchema, request.body);
    return service.importTree(makeHeaders(request), body);
  });

  app.post('/api/v1/items/:deckId/cards/import', options, async (request) => {
    const { deckId } = parse(deckParamsSchema, request.params);
    const body = parse(importDeckSchema, request.body);
    return service.importIntoDeck(makeHeaders(request), deckId, body);
  });
}
