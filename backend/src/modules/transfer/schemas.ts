import { z } from 'zod';
import { CONTENT_KIND, ITEM_TYPES, contentSchema, settingsSchema } from '../items/schemas.js';

export const BACKUP_APP = 'chimpinho-compendium';
export const BACKUP_VERSION = 1;
export const MAX_IMPORT_BYTES = 30 * 1024 * 1024;

const id = z.string().uuid();
const date = z.coerce.date();
const optionalDate = date.nullable();
const title = z.string().min(1).max(255);
const position = z.string().min(1).max(255);

const nodeSchema = z.object({
  id,
  parentId: id.nullable(),
  title,
  icon: z.string().max(50).nullable(),
  color: z.string().max(50).nullable(),
  position,
  archivedAt: optionalDate,
  favoritedAt: optionalDate,
  createdAt: date,
  updatedAt: date,
});

const itemSchema = z
  .object({
    id,
    nodeId: id,
    type: z.enum(ITEM_TYPES),
    title,
    content: contentSchema,
    settings: settingsSchema,
    position,
    favoritedAt: optionalDate,
    createdAt: date,
    updatedAt: date,
  })
  .refine((i) => CONTENT_KIND[i.type] === i.content.type, { message: 'content_type_mismatch' });

const cardSchema = z.object({
  id,
  deckId: id,
  front: z.string().min(1).max(10_000),
  back: z.string().min(1).max(10_000),
  position,
  state: z.number().int().min(0).max(3),
  dueAt: date,
  stability: z.number().min(0),
  difficulty: z.number().min(0),
  scheduledDays: z.number().int().min(0),
  learningSteps: z.number().int().min(0),
  reps: z.number().int().min(0),
  lapses: z.number().int().min(0),
  lastReviewAt: optionalDate,
  createdAt: date,
  updatedAt: date,
});

const eventSchema = z.object({
  id,
  type: z.string().min(1).max(64),
  occurredAt: date,
  itemId: id.nullable(),
  cardId: id.nullable(),
  data: z.record(z.string(), z.unknown()),
});

import { achievementSchema, goalSchema } from '../progress/schemas.js';

export const backupSchema = z.object({
  app: z.literal(BACKUP_APP),
  version: z.literal(BACKUP_VERSION),
  exportedAt: date,
  timezone: z.string().max(64).nullable(),
  nodes: z.array(nodeSchema),
  items: z.array(itemSchema),
  cards: z.array(cardSchema),
  tags: z.array(z.object({ itemId: id, name: z.string().trim().min(1).max(50) })),
  events: z.array(eventSchema),
  // Ausente nos backups anteriores às metas.
  goals: z.array(goalSchema.extend({ id, createdAt: date, updatedAt: date })).default([]),
  // Ausente nos backups anteriores às conquistas.
  achievements: z
    .array(achievementSchema.extend({ id, createdAt: date, updatedAt: date }))
    .default([]),
});

export type Backup = z.output<typeof backupSchema>;
