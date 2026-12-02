import { and, asc, eq, inArray, isNull, like, or, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { activityEvent, item, node, type ItemContent, type ItemSettings } from '../../db/schema/index.js';

export type ItemRow = typeof item.$inferSelect;
export type ItemSummaryRow = Omit<ItemRow, 'content' | 'contentText' | 'searchVector'> & {
  /** Só em links: a URL, para abrir direto da lista. */
  linkUrl: string | null;
  /** Só em checklists: entradas marcadas e total. */
  checklistDone: number | null;
  checklistTotal: number | null;
};

export interface CreateItemInput {
  userId: string;
  nodeId: string;
  type: string;
  title: string;
  content: ItemContent;
  contentText: string;
  position: string;
}

export interface UpdateItemInput {
  title?: string;
  content?: ItemContent;
  contentText?: string;
  settings?: ItemSettings;
  favoritedAt?: Date | null;
  nodeId?: string;
  position?: string;
}

export function createItemRepository(db: Database) {
  async function findById(id: string, userId: string): Promise<ItemRow | undefined> {
    const [row] = await db
      .select()
      .from(item)
      .where(and(eq(item.id, id), eq(item.userId, userId), isNull(item.deletedAt)));
    return row;
  }

  /** Lista sem `content`/`contentText` para não trafegar documentos grandes. */
  async function findByNode(userId: string, nodeId: string): Promise<ItemSummaryRow[]> {
    return db
      .select({
        id: item.id,
        userId: item.userId,
        nodeId: item.nodeId,
        type: item.type,
        title: item.title,
        position: item.position,
        settings: item.settings,
        favoritedAt: item.favoritedAt,
        deletedAt: item.deletedAt,
        trashId: item.trashId,
        createdAt: item.createdAt,
        updatedAt: item.updatedAt,
        linkUrl: sql<string | null>`case when ${item.type} = 'link' then ${item.content}->>'url' end`,
        checklistDone: sql<number | null>`case when ${item.type} = 'checklist' then (
          select count(*)::int from jsonb_array_elements(${item.content}->'entries') as e
          where (e->>'done')::boolean
        ) end`,
        checklistTotal: sql<number | null>`case when ${item.type} = 'checklist'
          then jsonb_array_length(${item.content}->'entries') end`,
      })
      .from(item)
      .where(and(eq(item.userId, userId), eq(item.nodeId, nodeId), isNull(item.deletedAt)))
      .orderBy(asc(item.position));
  }

  async function insert(input: CreateItemInput): Promise<ItemRow> {
    const [row] = await db.insert(item).values(input).returning();
    if (!row) throw new Error('Falha ao inserir item');
    return row;
  }

  async function update(id: string, userId: string, input: UpdateItemInput): Promise<ItemRow | undefined> {
    const [row] = await db
      .update(item)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(item.id, id), eq(item.userId, userId), isNull(item.deletedAt)))
      .returning();
    return row;
  }

  /** Atualiza e grava um evento de atividade na mesma transação. */
  async function updateWithEvent(
    id: string,
    userId: string,
    input: UpdateItemInput,
    event: { type: string; data: Record<string, unknown> },
  ): Promise<ItemRow | undefined> {
    return db.transaction(async (tx) => {
      const [row] = await tx
        .update(item)
        .set({ ...input, updatedAt: new Date() })
        .where(and(eq(item.id, id), eq(item.userId, userId), isNull(item.deletedAt)))
        .returning();
      if (!row) return undefined;
      await tx.insert(activityEvent).values({ userId, type: event.type, itemId: id, data: event.data });
      return row;
    });
  }

  async function softDelete(id: string, userId: string): Promise<ItemRow | undefined> {
    const [row] = await db
      .update(item)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(item.id, id), eq(item.userId, userId), isNull(item.deletedAt)))
      .returning();
    return row;
  }

  /** Apaga (soft) os items de um node e de todos os seus descendentes. */
  async function softDeleteByNodeTree(userId: string, nodeId: string, nodePath: string): Promise<void> {
    const treeNodeIds = db
      .select({ id: node.id })
      .from(node)
      .where(and(eq(node.userId, userId), or(eq(node.id, nodeId), like(node.path, `${nodePath}/%`))));
    await db
      .update(item)
      .set({ deletedAt: new Date(), trashId: nodeId, updatedAt: new Date() })
      .where(and(eq(item.userId, userId), isNull(item.deletedAt), inArray(item.nodeId, treeNodeIds)));
  }

  return { findById, findByNode, insert, update, updateWithEvent, softDelete, softDeleteByNodeTree };
}
