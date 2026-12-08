import { and, asc, eq, isNull } from 'drizzle-orm';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { card, item, node } from '../../db/schema/index.js';
import { CardService, toCard } from '../cards/service.js';
import { createLinkRepository, extractLinkIds, LINK_TARGET_TYPES } from '../items/links.js';
import { extrasFromContent, toItemDetail, toItemSummary } from '../items/service.js';
import { NodeService } from '../nodes/service.js';
import { createTagRepository } from '../tags/repository.js';
import { TagService } from '../tags/service.js';

export class OfflineError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

const isLinkTarget = (type: string) => (LINK_TARGET_TYPES as readonly string[]).includes(type);

/**
 * Cópia para leitura offline: as respostas das rotas de leitura, pelo caminho exato
 * que o frontend pede (`/api/v1/items/:id` etc.). Montada com consultas em lote,
 * no mesmo formato das rotas (os testes comparam uma a uma).
 */
export class OfflineService {
  private nodes: NodeService;
  private tagService: TagService;
  private cards: CardService;
  private tags: ReturnType<typeof createTagRepository>;
  private links: ReturnType<typeof createLinkRepository>;

  constructor(
    private db: Database,
    private auth: Auth,
    clock?: () => Date,
  ) {
    this.nodes = new NodeService(db, auth);
    this.tagService = new TagService(db, auth);
    this.cards = new CardService(db, auth, clock);
    this.tags = createTagRepository(db);
    this.links = createLinkRepository(db);
  }

  async snapshot(headers: Headers) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new OfflineError('unauthorized', 401);
    const userId = session.user.id;
    const responses: Record<string, unknown> = {};

    responses['/api/v1/me'] = { id: userId, email: session.user.email, name: session.user.name };
    responses['/api/v1/nodes'] = await this.nodes.list(headers);
    responses['/api/v1/tags'] = await this.tagService.list(headers);
    responses['/api/v1/favorites'] = await this.tagService.favorites(headers);
    responses['/api/v1/review/summary'] = await this.cards.summary(headers);
    responses['/api/v1/preferences'] = await this.cards.getPreferences(headers);

    const liveNodes = await this.db
      .select({ id: node.id, title: node.title })
      .from(node)
      .where(and(eq(node.userId, userId), isNull(node.deletedAt)));
    const nodeTitle = new Map(liveNodes.map((n) => [n.id, n.title]));

    // Itens vivos em tópicos vivos, na ordem da lista.
    const rows = (
      await this.db
        .select()
        .from(item)
        .where(and(eq(item.userId, userId), isNull(item.deletedAt)))
        .orderBy(asc(item.position))
    ).filter((r) => nodeTitle.has(r.nodeId));
    const tagsByItem = await this.tags.tagsForItems(userId, rows.map((r) => r.id));

    // Situação de todos os destinos citados, numa consulta só.
    const linkIds = new Map(rows.map((r) => [r.id, r.content.type === 'doc' ? extractLinkIds(r.content) : []]));
    const states = new Map(
      (await this.links.targetStates(userId, [...new Set([...linkIds.values()].flat())])).map((s) => [s.id, s]),
    );

    const byNode = new Map<string, unknown[]>(liveNodes.map((n) => [n.id, []]));
    const backlinks = new Map<string, { id: string; type: string; title: string; nodeId: string; nodeTitle: string }[]>();
    for (const r of rows) {
      const tags = tagsByItem.get(r.id) ?? [];
      const detail = toItemDetail(r, tags);
      byNode.get(r.nodeId)!.push(toItemSummary({ ...r, ...extrasFromContent(r.content) }, tags));
      responses[`/api/v1/items/${r.id}`] =
        r.content.type === 'doc' ? { ...detail, links: linkIds.get(r.id)!.map((id) => states.get(id)!) } : detail;
      for (const target of linkIds.get(r.id)!) {
        if (target === r.id) continue;
        const list = backlinks.get(target) ?? [];
        list.push({ id: r.id, type: r.type, title: r.title, nodeId: r.nodeId, nodeTitle: nodeTitle.get(r.nodeId)! });
        backlinks.set(target, list);
      }
    }
    for (const [id, list] of byNode) responses[`/api/v1/nodes/${id}/items`] = list;
    for (const r of rows) {
      if (!isLinkTarget(r.type)) continue;
      const list = backlinks.get(r.id) ?? [];
      list.sort((a, b) => a.title.localeCompare(b.title));
      responses[`/api/v1/items/${r.id}/backlinks`] = list;
    }

    // Cartões de cada deck vivo.
    const decks = new Set(rows.filter((r) => r.type === 'flashcard_deck').map((r) => r.id));
    const cardRows = await this.db
      .select()
      .from(card)
      .where(and(eq(card.userId, userId), isNull(card.deletedAt)))
      .orderBy(asc(card.position));
    for (const id of decks) responses[`/api/v1/items/${id}/cards`] = [];
    for (const c of cardRows) {
      if (decks.has(c.deckId)) (responses[`/api/v1/items/${c.deckId}/cards`] as unknown[]).push(toCard(c));
    }

    return { version: 1, userId, generatedAt: new Date().toISOString(), responses };
  }
}
