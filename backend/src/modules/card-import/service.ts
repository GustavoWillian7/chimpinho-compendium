import { randomUUID } from 'node:crypto';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { card, item, node } from '../../db/schema/index.js';
import { keyBetween } from '../nodes/fractional-index.js';
import type { ImportCard, ImportTree } from './schemas.js';

export class CardImportError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

/** Chave de comparação: mesma frente com outra caixa ou outros espaços é repetida. */
export function frontKey(front: string) {
  return front.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
}

const sameTitle = (column: typeof node.title | typeof item.title, title: string) =>
  sql`lower(trim(${column})) = lower(${title.trim()})`;

/** Desfaz a transação de uma prévia sem tratar isso como erro. */
class DryRun extends Error {
  constructor(public result: unknown) {
    super('dry_run');
  }
}

export class CardImportService {
  constructor(
    private db: Database,
    private auth: Auth,
  ) {}

  private async requireSession(headers: Headers) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new CardImportError('unauthorized', 401);
    return session.user;
  }

  async authorize(headers: Headers) {
    await this.requireSession(headers);
  }

  /**
   * A prévia roda o mesmo código numa transação desfeita no fim: o que ela
   * conta é exatamente o que a importação faria.
   */
  private async run<T>(dryRun: boolean, work: (tx: Tx) => Promise<T>): Promise<T> {
    try {
      return await this.db.transaction(async (tx) => {
        const result = await work(tx);
        if (dryRun) throw new DryRun(result);
        return result;
      });
    } catch (err) {
      if (err instanceof DryRun) return err.result as T;
      throw err;
    }
  }

  /** Acrescenta ao deck o que ainda não existe nele. Os novos ficam no estado "novo". */
  private async addCards(tx: Tx, userId: string, deckId: string, cards: ImportCard[]) {
    const existing = await tx
      .select({ front: card.front, position: card.position })
      .from(card)
      .where(and(eq(card.userId, userId), eq(card.deckId, deckId), isNull(card.deletedAt)));
    const seen = new Set(existing.map((c) => frontKey(c.front)));
    const [last] = await tx
      .select({ position: card.position })
      .from(card)
      .where(and(eq(card.userId, userId), eq(card.deckId, deckId)))
      .orderBy(sql`${card.position} desc`)
      .limit(1);
    let position = last?.position ?? null;

    const rows = [];
    for (const c of cards) {
      const key = frontKey(c.front);
      if (seen.has(key)) continue;
      seen.add(key);
      position = keyBetween(position, null);
      rows.push({ userId, deckId, front: c.front, back: c.back, position });
    }
    for (let i = 0; i < rows.length; i += 500) await tx.insert(card).values(rows.slice(i, i + 500));
    return { added: rows.length, skipped: cards.length - rows.length };
  }

  async importIntoDeck(headers: Headers, deckId: string, input: { dryRun: boolean; cards: ImportCard[] }) {
    const user = await this.requireSession(headers);
    return this.run(input.dryRun, async (tx) => {
      const [deck] = await tx
        .select({ id: item.id })
        .from(item)
        .where(
          and(
            eq(item.id, deckId),
            eq(item.userId, user.id),
            eq(item.type, 'flashcard_deck'),
            isNull(item.deletedAt),
          ),
        );
      if (!deck) throw new CardImportError('deck_not_found', 404);
      return this.addCards(tx, user.id, deckId, input.cards);
    });
  }

  /** Cria (ou reaproveita, pelo nome) tópicos e decks e põe os cartões neles. */
  async importTree(headers: Headers, input: ImportTree) {
    const user = await this.requireSession(headers);
    const userId = user.id;
    return this.run(input.dryRun, async (tx) => {
      let parentPath: string | null = null;
      if (input.parentId) {
        const [parent] = await tx
          .select({ path: node.path, archivedAt: node.archivedAt })
          .from(node)
          .where(and(eq(node.id, input.parentId), eq(node.userId, userId), isNull(node.deletedAt)));
        if (!parent) throw new CardImportError('parent_not_found', 404);
        if (parent.archivedAt) throw new CardImportError('node_archived', 409);
        parentPath = parent.path;
      }

      const totals = { topicsCreated: 0, decksCreated: 0, added: 0, skipped: 0 };

      const findOrCreateTopic = async (parentId: string | null, path: string | null, title: string) => {
        const [found] = await tx
          .select({ id: node.id, path: node.path })
          .from(node)
          .where(
            and(
              eq(node.userId, userId),
              parentId === null ? isNull(node.parentId) : eq(node.parentId, parentId),
              isNull(node.deletedAt),
              isNull(node.archivedAt),
              sameTitle(node.title, title),
            ),
          )
          .orderBy(node.position)
          .limit(1);
        if (found) return found;
        const [last] = await tx
          .select({ position: node.position })
          .from(node)
          .where(
            and(
              eq(node.userId, userId),
              parentId === null ? isNull(node.parentId) : eq(node.parentId, parentId),
              isNull(node.deletedAt),
            ),
          )
          .orderBy(sql`${node.position} desc`)
          .limit(1);
        const id = randomUUID();
        const row = {
          id,
          userId,
          parentId,
          path: path ? `${path}/${id}` : id,
          title: title.trim(),
          position: keyBetween(last?.position ?? null, null),
        };
        await tx.insert(node).values(row);
        totals.topicsCreated++;
        return { id, path: row.path };
      };

      const findOrCreateDeck = async (nodeId: string, title: string) => {
        const [found] = await tx
          .select({ id: item.id })
          .from(item)
          .where(
            and(
              eq(item.userId, userId),
              eq(item.nodeId, nodeId),
              eq(item.type, 'flashcard_deck'),
              isNull(item.deletedAt),
              sameTitle(item.title, title),
            ),
          )
          .orderBy(item.position)
          .limit(1);
        if (found) return { id: found.id, created: false };
        const [last] = await tx
          .select({ position: item.position })
          .from(item)
          .where(and(eq(item.userId, userId), eq(item.nodeId, nodeId), isNull(item.deletedAt)))
          .orderBy(sql`${item.position} desc`)
          .limit(1);
        const id = randomUUID();
        await tx.insert(item).values({
          id,
          userId,
          nodeId,
          type: 'flashcard_deck',
          title: title.trim(),
          content: { type: 'doc', content: [] },
          contentText: '',
          position: keyBetween(last?.position ?? null, null),
        });
        totals.decksCreated++;
        return { id, created: true };
      };

      const groups = [];
      for (const group of input.groups) {
        let current = { id: input.parentId, path: parentPath };
        for (const title of group.topics) {
          current = await findOrCreateTopic(current.id, current.path, title);
        }
        // Um deck precisa de um tópico: sem nenhum, ele ganha um com o próprio nome.
        if (current.id === null) current = await findOrCreateTopic(null, null, group.deck);
        const deck = await findOrCreateDeck(current.id!, group.deck);
        const counts = await this.addCards(tx, userId, deck.id, group.cards);
        totals.added += counts.added;
        totals.skipped += counts.skipped;
        groups.push({
          topics: group.topics,
          deck: group.deck,
          deckId: input.dryRun ? null : deck.id,
          newDeck: deck.created,
          ...counts,
        });
      }
      return { ...totals, groups };
    });
  }
}
