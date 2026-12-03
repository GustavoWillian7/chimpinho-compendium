import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth.js';

export type GoalObjective = { metric: 'cards' | 'checklists' | 'xp'; target: number };

/** Meta que se repete a cada período. O andamento vem dos eventos, não é guardado. */
export const goal = pgTable(
  'goals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    period: text('period').$type<'day' | 'week' | 'month'>().notNull(),
    objectives: jsonb('objectives').$type<GoalObjective[]>().notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('goals_user_idx').on(t.userId)],
);
