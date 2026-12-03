import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { activityEvent, goal, userPreferences } from '../../db/schema/index.js';

import type { GoalInput } from './schemas.js';

export function createProgressRepository(db: Database) {
  async function events(userId: string, types: string[]) {
    return db
      .select({
        type: activityEvent.type,
        occurredAt: activityEvent.occurredAt,
        itemId: activityEvent.itemId,
        data: activityEvent.data,
        createdAt: activityEvent.createdAt,
      })
      .from(activityEvent)
      .where(and(eq(activityEvent.userId, userId), inArray(activityEvent.type, types)));
  }

  async function addMarker(userId: string, type: string) {
    await db.insert(activityEvent).values({ userId, type });
  }

  async function getTimezone(userId: string): Promise<string | undefined> {
    const [row] = await db
      .select({ timezone: userPreferences.timezone })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    return row?.timezone;
  }

  async function goals(userId: string) {
    return db.select().from(goal).where(eq(goal.userId, userId)).orderBy(asc(goal.createdAt));
  }

  async function insertGoal(userId: string, input: GoalInput) {
    const [row] = await db.insert(goal).values({ ...input, userId }).returning();
    return row!;
  }

  async function deleteGoal(userId: string, id: string) {
    const rows = await db
      .delete(goal)
      .where(and(eq(goal.id, id), eq(goal.userId, userId)))
      .returning({ id: goal.id });
    return rows.length > 0;
  }

  return { events, addMarker, getTimezone, goals, insertGoal, deleteGoal };
}
