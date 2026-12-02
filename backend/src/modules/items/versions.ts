import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { itemVersion, type ItemContent } from '../../db/schema/index.js';

/** No máximo uma versão automática a cada intervalo de edição. */
export const VERSION_INTERVAL_MS = 10 * 60 * 1000;
export const MAX_VERSIONS = 50;

export function createVersionRepository(db: Database) {
  const ofItem = (userId: string, itemId: string) =>
    and(eq(itemVersion.userId, userId), eq(itemVersion.itemId, itemId));

  /** Mais recentes primeiro, sem o conteúdo. */
  async function list(userId: string, itemId: string) {
    return db
      .select({ id: itemVersion.id, title: itemVersion.title, createdAt: itemVersion.createdAt })
      .from(itemVersion)
      .where(ofItem(userId, itemId))
      .orderBy(desc(itemVersion.createdAt));
  }

  async function find(userId: string, itemId: string, id: string) {
    const [row] = await db
      .select()
      .from(itemVersion)
      .where(and(ofItem(userId, itemId), eq(itemVersion.id, id)));
    return row;
  }

  /** Guarda uma versão e descarta as mais antigas além do limite. */
  async function add(input: {
    userId: string;
    itemId: string;
    title: string;
    content: ItemContent;
    createdAt: Date;
  }) {
    await db.insert(itemVersion).values(input);
    const old = (await list(input.userId, input.itemId)).slice(MAX_VERSIONS);
    if (old.length) {
      await db.delete(itemVersion).where(
        and(
          ofItem(input.userId, input.itemId),
          inArray(
            itemVersion.id,
            old.map((v) => v.id),
          ),
        ),
      );
    }
  }

  return { list, find, add };
}
