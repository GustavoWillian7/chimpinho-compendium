import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  smallint,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth.js';
import { item } from './items.js';

/** Flashcard de um deck (item `flashcard_deck`). Estado de agendamento do FSRS. */
export const card = pgTable(
  'cards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    deckId: uuid('deck_id')
      .notNull()
      .references(() => item.id, { onDelete: 'cascade' }),
    front: text('front').notNull(),
    back: text('back').notNull(),
    position: text('position').notNull().default('0'),
    // FSRS: 0 New, 1 Learning, 2 Review, 3 Relearning.
    state: smallint('state').notNull().default(0),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull().defaultNow(),
    stability: real('stability').notNull().default(0),
    difficulty: real('difficulty').notNull().default(0),
    scheduledDays: integer('scheduled_days').notNull().default(0),
    learningSteps: integer('learning_steps').notNull().default(0),
    reps: integer('reps').notNull().default(0),
    lapses: integer('lapses').notNull().default(0),
    lastReviewAt: timestamp('last_review_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('cards_state_check', sql`${t.state} between 0 and 3`),
    index('cards_user_due_idx').on(t.userId, t.dueAt),
    index('cards_deck_position_idx').on(t.deckId, t.position),
  ],
);

/**
 * Eventos de atividade: só inserção. XP, metas e conquistas (Fase 4) são
 * calculados a partir daqui, nunca guardados como contador solto.
 * As referências viram null se o alvo for apagado de vez: o histórico fica.
 */
export const activityEvent = pgTable(
  'activity_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
    itemId: uuid('item_id').references(() => item.id, { onDelete: 'set null' }),
    cardId: uuid('card_id').references(() => card.id, { onDelete: 'set null' }),
    data: jsonb('data').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('activity_events_user_time_idx').on(t.userId, t.occurredAt),
    index('activity_events_item_idx').on(t.itemId),
  ],
);

/** Preferências por usuário (fora da tabela do Better Auth). */
export const userPreferences = pgTable('user_preferences', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  timezone: text('timezone').notNull().default('UTC'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
});
