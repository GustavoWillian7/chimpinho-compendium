import { z } from 'zod';

const MAX_SIDE = 10_000;
const side = z.string().trim().min(1).max(MAX_SIDE);

export const createCardSchema = z.object({ front: side, back: side });
export const updateCardSchema = z.object({ front: side.optional(), back: side.optional() });

export const reviewSchema = z.object({
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  // Tempo entre mostrar a carta e responder. O servidor aplica o teto.
  elapsedMs: z.number().int().min(0).max(24 * 3600_000).default(0),
});

export const queueQuerySchema = z.object({
  deckId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const preferencesSchema = z.object({ timezone: z.string().min(1).max(64) });

export const deckParamsSchema = z.object({ deckId: z.string().uuid() });
export const cardParamsSchema = z.object({ id: z.string().uuid() });
