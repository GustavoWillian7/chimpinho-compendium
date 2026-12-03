import { index, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth.js';

/** Conquista criada pelo usuário. O desbloqueio vem dos eventos, não é guardado. */
export const achievement = pgTable(
  'achievements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    metric: text('metric').$type<'cards' | 'checklists' | 'xp'>().notNull(),
    target: integer('target').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('achievements_user_idx').on(t.userId)],
);
