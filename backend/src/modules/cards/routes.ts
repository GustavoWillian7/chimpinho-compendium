import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { z, ZodTypeAny } from 'zod';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import {
  cardParamsSchema,
  createCardSchema,
  deckParamsSchema,
  preferencesSchema,
  queueQuerySchema,
  reviewSchema,
  updateCardSchema,
} from './schemas.js';
import { CardError, CardService } from './service.js';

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
    throw new CardError(`invalid_input: ${issues}`, 400);
  }
  return parsed.data;
}

function created(reply: FastifyReply, data: unknown) {
  reply.status(201);
  return data;
}

export async function cardsRoutes(
  app: FastifyInstance,
  opts: { db: Database; auth: Auth; clock?: () => Date },
) {
  const service = new CardService(opts.db, opts.auth, opts.clock);

  app.get('/api/v1/items/:deckId/cards', async (request) => {
    const { deckId } = parse(deckParamsSchema, request.params);
    return service.list(makeHeaders(request), deckId);
  });

  app.post('/api/v1/items/:deckId/cards', async (request, reply) => {
    const { deckId } = parse(deckParamsSchema, request.params);
    const body = parse(createCardSchema, request.body);
    return created(reply, await service.create(makeHeaders(request), deckId, body));
  });

  app.patch('/api/v1/cards/:id', async (request) => {
    const { id } = parse(cardParamsSchema, request.params);
    const body = parse(updateCardSchema, request.body);
    return service.update(makeHeaders(request), id, body);
  });

  app.delete('/api/v1/cards/:id', async (request) => {
    const { id } = parse(cardParamsSchema, request.params);
    return service.delete(makeHeaders(request), id);
  });

  app.post('/api/v1/cards/:id/review', async (request) => {
    const { id } = parse(cardParamsSchema, request.params);
    const body = parse(reviewSchema, request.body);
    return service.review(makeHeaders(request), id, body);
  });

  app.get('/api/v1/review/queue', async (request) => {
    const query = parse(queueQuerySchema, request.query);
    return service.queue(makeHeaders(request), query);
  });

  app.get('/api/v1/review/summary', async (request) => service.summary(makeHeaders(request)));

  app.get('/api/v1/preferences', async (request) => service.getPreferences(makeHeaders(request)));

  app.put('/api/v1/preferences', async (request) => {
    const body = parse(preferencesSchema, request.body);
    return service.setPreferences(makeHeaders(request), body);
  });
}
