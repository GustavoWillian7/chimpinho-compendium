import { z } from 'zod';

// NUL e outros controles não existem em texto do Postgres; sem este filtro viraria erro 500.
const noControl = (v: string) => !/[\u0000-\u001f]/.test(v);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine(noControl, { message: 'invalid_characters' })
    .optional()
    .transform((v) => (v ? v : undefined));

export const searchQuerySchema = z
  .object({
    q: optionalText(200),
    // Filtro por nome de tag (sem diferenciar maiúsculas).
    tag: optionalText(50),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict()
  .refine((v) => v.q !== undefined || v.tag !== undefined, { message: 'q_or_tag_required' });
