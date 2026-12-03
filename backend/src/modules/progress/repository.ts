import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { activityEvent, userPreferences } from '../../db/schema/index.js';

export function createProgressRepository(db: Database) {
  async function events(userId: string, types: string[]) {
    return db
      .select({
        type: activityEvent.type,
        occurredAt: activityEvent.occurredAt,
        itemId: activityEvent.itemId,
        data: activityEvent.data,
      })
      .from(activityEvent)
      .where(and(eq(activityEvent.userId, userId), inArray(activityEvent.type, types)));
  }

  async function getTimezone(userId: string): Promise<string | undefined> {
    const [row] = await db
      .select({ timezone: userPreferences.timezone })
      .from(userPreferences)
      .where(eq(userPreferences.userId, userId));
    return row?.timezone;
  }

  return { events, getTimezone };
}
