import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z, type ZodTypeAny } from 'zod';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { TagError, TagService } from './service.js';

export const MAX_TAGS_PER_ITEM = 20;

const tagName = z
  .string()
  .trim()
  .min(1)
  .max(50)
  .refine((v) => !/[\u0000-\u001f]/.test(v), { message: 'invalid_characters' });

const setTagsSchema = z.object({ names: z.array(tagName).max(MAX_TAGS_PER_ITEM) });
const itemParams = z.object({ id: z.string().uuid() });

function parse<T extends ZodTypeAny>(schema: T, data: unknown): z.output<T> {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ');
    throw new TagError(`invalid_input: ${issues}`, 400);
  }
  return parsed.data;
}

function makeHeaders(request: FastifyRequest) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(request.headers)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
    else headers.set(k, v);
  }
  return headers;
}

export async function tagsRoutes(app: FastifyInstance, opts: { db: Database; auth: Auth }) {
  const service = new TagService(opts.db, opts.auth);

  app.get('/api/v1/tags', async (request) => service.list(makeHeaders(request)));

  app.put('/api/v1/items/:id/tags', async (request) => {
    const { id } = parse(itemParams, request.params);
    const { names } = parse(setTagsSchema, request.body);
    return service.setItemTags(makeHeaders(request), id, names);
  });

  app.get('/api/v1/favorites', async (request) => service.favorites(makeHeaders(request)));
}
