import { and, asc, desc, eq, ilike, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { item, node } from '../../db/schema/index.js';
import { escapeLike } from '../search/repository.js';

/**
 * Links entre itens (`[[nota]]`): ficam no próprio conteúdo, como nós `itemLink`
 * do Tiptap com `attrs.id`. Não há tabela: os backlinks são procurados no JSON.
 */
export const ITEM_LINK = 'itemLink';

/** Tipos que podem ser destino de um link (os que usam o editor de texto). */
export const LINK_TARGET_TYPES = ['note', 'flashcard_deck'] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Ids distintos dos itens citados num documento (ids inválidos são ignorados). */
export function extractLinkIds(doc: unknown): string[] {
  const ids = new Set<string>();
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    const cur = n as { type?: unknown; attrs?: { id?: unknown }; content?: unknown };
    if (cur.type === ITEM_LINK && typeof cur.attrs?.id === 'string' && UUID.test(cur.attrs.id)) {
      ids.add(cur.attrs.id.toLowerCase());
    }
    if (Array.isArray(cur.content)) cur.content.forEach(walk);
  };
  walk(doc);
  return [...ids];
}

export type LinkTargetState = {
  id: string;
  title: string | null;
  type: string | null;
  /** Na lixeira, apagado de vez ou num tópico apagado: o link aparece riscado. */
  deleted: boolean;
};

export function createLinkRepository(db: Database) {
  /** Situação de cada destino citado; id que não existe mais volta como apagado. */
  async function targetStates(userId: string, ids: string[]): Promise<LinkTargetState[]> {
    if (ids.length === 0) return [];
    const rows = await db
      .select({
        id: item.id,
        title: item.title,
        type: item.type,
        deleted: sql<boolean>`(${item.deletedAt} is not null or ${node.deletedAt} is not null)`,
      })
      .from(item)
      .innerJoin(node, eq(node.id, item.nodeId))
      .where(and(eq(item.userId, userId), inArray(item.id, ids)));
    const byId = new Map(rows.map((r) => [r.id, r]));
    return ids.map((id) => byId.get(id) ?? { id, title: null, type: null, deleted: true });
  }

  /** Itens vivos que citam `targetId` no conteúdo. */
  async function backlinks(userId: string, targetId: string) {
    return db
      .select({
        id: item.id,
        type: item.type,
        title: item.title,
        nodeId: item.nodeId,
        nodeTitle: node.title,
      })
      .from(item)
      .innerJoin(node, eq(node.id, item.nodeId))
      .where(
        and(
          eq(item.userId, userId),
          isNull(item.deletedAt),
          isNull(node.deletedAt),
          ne(item.id, targetId),
          sql`jsonb_path_exists(${item.content}, '$.** ? (@.type == "itemLink" && @.attrs.id == $id)', jsonb_build_object('id', ${targetId}::text))`,
        ),
      )
      .orderBy(asc(item.title));
  }

  /** Candidatos para o seletor do `[[`: notas e decks vivos, por título. */
  async function searchTargets(userId: string, q: string | undefined, exclude: string | undefined, limit: number) {
    return db
      .select({
        id: item.id,
        type: item.type,
        title: item.title,
        nodeId: item.nodeId,
        nodeTitle: node.title,
      })
      .from(item)
      .innerJoin(node, eq(node.id, item.nodeId))
      .where(
        and(
          eq(item.userId, userId),
          isNull(item.deletedAt),
          isNull(node.deletedAt),
          inArray(item.type, [...LINK_TARGET_TYPES]),
          exclude ? ne(item.id, exclude) : undefined,
          q ? ilike(item.title, `%${escapeLike(q)}%`) : undefined,
        ),
      )
      .orderBy(desc(item.updatedAt))
      .limit(limit);
  }

  return { targetStates, backlinks, searchTargets };
}
