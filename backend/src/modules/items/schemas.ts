import { z } from 'zod';

export const MAX_CONTENT_BYTES = 1_000_000;

export const MAX_CHECKLIST_ENTRIES = 500;

const docContentSchema = z
  .object({ type: z.literal('doc'), content: z.array(z.unknown()).optional() })
  .passthrough()
  .refine((doc) => Buffer.byteLength(JSON.stringify(doc), 'utf8') <= MAX_CONTENT_BYTES, {
    message: 'content_too_large',
  });

// A entrada é uma linha só: nenhum caractere de controle, nem quebra de linha.
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

const checklistEntrySchema = z.object({
  id: z.string().min(1).max(64),
  text: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .refine((s) => !CONTROL_CHARS.test(s), { message: 'invalid_characters' }),
  done: z.boolean(),
});

const checklistContentSchema = z.object({
  type: z.literal('checklist'),
  entries: z
    .array(checklistEntrySchema)
    .max(MAX_CHECKLIST_ENTRIES)
    .refine((list) => new Set(list.map((e) => e.id)).size === list.length, {
      message: 'duplicate_entry_id',
    }),
});

/** Só http(s): um `javascript:` salvo viraria XSS ao ser aberto como link. */
export const urlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (s) => {
      try {
        const u = new URL(s);
        return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname !== '';
      } catch {
        return false;
      }
    },
    { message: 'invalid_url' },
  );

const linkContentSchema = z.object({
  type: z.literal('link'),
  url: urlSchema,
  description: z.string().max(5000).optional(),
});

export const contentSchema = z.discriminatedUnion('type', [
  docContentSchema,
  checklistContentSchema,
  linkContentSchema,
]);

export const ITEM_TYPES = ['note', 'flashcard_deck', 'checklist', 'link'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

/** Formato de `content` esperado para cada tipo de item. */
export const CONTENT_KIND: Record<ItemType, 'doc' | 'checklist' | 'link'> = {
  note: 'doc',
  flashcard_deck: 'doc',
  checklist: 'checklist',
  link: 'link',
};
export const DEFAULT_NEW_PER_DAY = 20;

export const settingsSchema = z.object({
  newPerDay: z.number().int().min(0).max(1000).optional(),
});

export const createItemSchema = z.object({
  title: z.string().min(1).max(255),
  type: z.enum(ITEM_TYPES).default('note'),
  content: contentSchema.optional(),
});

export const updateItemSchema = z.object({
  title: z.string().min(1).max(255).optional(),
  content: contentSchema.optional(),
  // Só para decks; em nota responde 400.
  settings: settingsSchema.optional(),
  favorite: z.boolean().optional(),
});

export const moveItemSchema = z.object({
  nodeId: z.string().uuid().optional(),
  beforeId: z.string().uuid().nullable().optional(),
  afterId: z.string().uuid().nullable().optional(),
});

export const linkTargetsQuerySchema = z
  .object({
    q: z
      .string()
      .trim()
      .max(200)
      .refine((v) => !CONTROL_CHARS.test(v), { message: 'invalid_characters' })
      .optional()
      .transform((v) => (v ? v : undefined)),
    // O próprio item não aparece como destino.
    exclude: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(20).default(8),
  })
  .strict();

export const itemParamsSchema = z.object({ id: z.string().uuid() });
export const nodeItemsParamsSchema = z.object({ nodeId: z.string().uuid() });
export const versionParamsSchema = z.object({ id: z.string().uuid(), versionId: z.string().uuid() });
