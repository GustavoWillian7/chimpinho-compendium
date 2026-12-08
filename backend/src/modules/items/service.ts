import { isDeepStrictEqual } from 'node:util';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { keyBetween } from '../nodes/fractional-index.js';
import { createNodeRepository } from '../nodes/repository.js';
import { extractItemText } from './extract-text.js';
import { createItemRepository, type ItemRow, type ItemSummaryRow } from './repository.js';
import { createVersionRepository, VERSION_INTERVAL_MS } from './versions.js';
import { createTagRepository, type TagRef } from '../tags/repository.js';
import { createLinkRepository, extractLinkIds } from './links.js';
import type { ChecklistContent, ItemContent, ItemSettings } from '../../db/schema/index.js';
import { CONTENT_KIND, DEFAULT_NEW_PER_DAY, type ItemType } from './schemas.js';

const EMPTY_DOC = { type: 'doc' as const, content: [] };
const EMPTY_CHECKLIST: ChecklistContent = { type: 'checklist', entries: [] };

const isComplete = (c: ItemContent | undefined) =>
  c?.type === 'checklist' && c.entries.length > 0 && c.entries.every((e) => e.done);

/** Campos derivados do conteúdo que a lista mostra sem trazer o `content` inteiro. */
type SummaryExtras = Pick<ItemSummaryRow, 'linkUrl' | 'checklistDone' | 'checklistTotal'>;

export function extrasFromContent(content: ItemContent): SummaryExtras {
  return {
    linkUrl: content.type === 'link' ? content.url : null,
    checklistDone: content.type === 'checklist' ? content.entries.filter((e) => e.done).length : null,
    checklistTotal: content.type === 'checklist' ? content.entries.length : null,
  };
}

export class ItemError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

export class ItemService {
  private repo: ReturnType<typeof createItemRepository>;
  private nodes: ReturnType<typeof createNodeRepository>;
  private tags: ReturnType<typeof createTagRepository>;
  private versions: ReturnType<typeof createVersionRepository>;
  private links: ReturnType<typeof createLinkRepository>;

  constructor(
    db: Database,
    private auth: Auth,
    private clock: () => Date = () => new Date(),
  ) {
    this.repo = createItemRepository(db);
    this.nodes = createNodeRepository(db);
    this.tags = createTagRepository(db);
    this.versions = createVersionRepository(db);
    this.links = createLinkRepository(db);
  }

  private async requireSession(headers: Headers) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new ItemError('unauthorized', 401);
    return session.user;
  }

  private async requireNode(nodeId: string, userId: string) {
    const target = await this.nodes.findById(nodeId, userId);
    if (!target) throw new ItemError('node_not_found', 404);
    return target;
  }

  async list(headers: Headers, nodeId: string) {
    const user = await this.requireSession(headers);
    await this.requireNode(nodeId, user.id);
    const rows = await this.repo.findByNode(user.id, nodeId);
    const tags = await this.tags.tagsForItems(user.id, rows.map((r) => r.id));
    return rows.map((r) => this.toSummary(r, tags.get(r.id)));
  }

  private defaultContent(type: ItemType): ItemContent {
    switch (CONTENT_KIND[type]) {
      case 'checklist':
        return EMPTY_CHECKLIST;
      case 'link':
        throw new ItemError('url_required', 400);
      default:
        return EMPTY_DOC;
    }
  }

  private requireKind(type: string, content: ItemContent) {
    if (CONTENT_KIND[type as ItemType] !== content.type) throw new ItemError('content_type_mismatch', 400);
  }

  async create(headers: Headers, nodeId: string, input: { title: string; type: ItemType; content?: ItemContent }) {
    const user = await this.requireSession(headers);
    if (input.content) this.requireKind(input.type, input.content);
    const content = input.content ?? this.defaultContent(input.type);
    const target = await this.requireNode(nodeId, user.id);
    if (target.archivedAt) throw new ItemError('node_archived', 409);

    const siblings = await this.repo.findByNode(user.id, nodeId);
    const position = keyBetween(siblings[siblings.length - 1]?.position ?? null, null);

    const row = await this.repo.insert({
      userId: user.id,
      nodeId,
      type: input.type,
      title: input.title,
      content,
      contentText: extractItemText(content),
      position,
    });
    return this.toItem(row);
  }

  async get(headers: Headers, id: string) {
    const user = await this.requireSession(headers);
    const row = await this.repo.findById(id, user.id);
    if (!row) throw new ItemError('not_found', 404);
    const result = await this.withTags(user.id, row);
    if (row.content.type !== 'doc') return result;
    // Situação dos itens citados com [[...]], para o link aparecer riscado se o destino foi apagado.
    const links = await this.links.targetStates(user.id, extractLinkIds(row.content));
    return { ...result, links };
  }

  /** Itens que citam este com [[...]]. */
  async backlinks(headers: Headers, id: string) {
    const user = await this.requireSession(headers);
    const row = await this.repo.findById(id, user.id);
    if (!row) throw new ItemError('not_found', 404);
    return this.links.backlinks(user.id, id);
  }

  /** Destinos possíveis para um link [[...]]: notas e decks, filtrados pelo título. */
  async linkTargets(headers: Headers, input: { q?: string; exclude?: string; limit: number }) {
    const user = await this.requireSession(headers);
    return this.links.searchTargets(user.id, input.q, input.exclude, input.limit);
  }

  async update(
    headers: Headers,
    id: string,
    input: { title?: string; content?: ItemContent; settings?: ItemSettings; favorite?: boolean },
  ) {
    const user = await this.requireSession(headers);
    let settings: ItemSettings | undefined;
    let current: ItemRow | undefined;
    if (input.settings !== undefined || input.content !== undefined || input.title !== undefined) {
      current = await this.repo.findById(id, user.id);
      if (!current) throw new ItemError('not_found', 404);
    }
    if (current && input.settings !== undefined) {
      if (current.type !== 'flashcard_deck') throw new ItemError('settings_not_allowed', 400);
      settings = { ...current.settings, ...input.settings };
    }
    if (current && input.content !== undefined) this.requireKind(current.type, input.content);

    const changes = {
      ...(settings !== undefined && { settings }),
      ...(input.favorite !== undefined && { favoritedAt: input.favorite ? new Date() : null }),
      ...(input.title !== undefined && { title: input.title }),
      ...(input.content !== undefined && { content: input.content, contentText: extractItemText(input.content) }),
    };
    if (current) await this.keepVersion(user.id, current, input);
    // Checklist que acabou de ficar completa: registra o evento (reutilizável, pode repetir após desmarcar).
    const completed = isComplete(input.content) && !isComplete(current?.content);
    const row = completed
      ? await this.repo.updateWithEvent(id, user.id, changes, {
          type: 'checklist_completed',
          // `checklistId` sobrevive à exclusão definitiva (a coluna `itemId` vira null).
          data: { checklistId: id, entries: (input.content as ChecklistContent).entries.length },
        })
      : await this.repo.update(id, user.id, changes);
    if (!row) throw new ItemError('not_found', 404);
    return this.withTags(user.id, row);
  }

  async move(headers: Headers, id: string, input: { nodeId?: string; beforeId?: string | null; afterId?: string | null }) {
    const user = await this.requireSession(headers);
    const current = await this.repo.findById(id, user.id);
    if (!current) throw new ItemError('not_found', 404);

    const nodeId = input.nodeId ?? current.nodeId;
    const target = await this.requireNode(nodeId, user.id);
    if (nodeId !== current.nodeId && target.archivedAt) throw new ItemError('node_archived', 409);

    const siblings = (await this.repo.findByNode(user.id, nodeId)).filter((s) => s.id !== id);
    let beforePos: string | null = null;
    let afterPos: string | null = null;

    if (input.beforeId) {
      const before = siblings.find((s) => s.id === input.beforeId);
      if (!before) throw new ItemError('before_not_found', 404);
      afterPos = before.position;
      beforePos = siblings[siblings.indexOf(before) - 1]?.position ?? null;
    } else if (input.afterId) {
      const after = siblings.find((s) => s.id === input.afterId);
      if (!after) throw new ItemError('after_not_found', 404);
      beforePos = after.position;
      afterPos = siblings[siblings.indexOf(after) + 1]?.position ?? null;
    } else {
      beforePos = siblings[siblings.length - 1]?.position ?? null;
    }

    const row = await this.repo.update(id, user.id, { nodeId, position: keyBetween(beforePos, afterPos) });
    if (!row) throw new ItemError('not_found', 404);
    return this.withTags(user.id, row);
  }

  async delete(headers: Headers, id: string) {
    const user = await this.requireSession(headers);
    const row = await this.repo.softDelete(id, user.id);
    if (!row) throw new ItemError('not_found', 404);
    return { id: row.id, deletedAt: row.deletedAt };
  }

  /**
   * Antes de uma edição de nota, guarda o estado anterior, no máximo uma vez
   * por intervalo (ou sempre, com `force`). Nota ainda vazia não gera versão.
   */
  private async keepVersion(
    userId: string,
    current: ItemRow,
    next: { title?: string; content?: ItemContent },
    force = false,
  ) {
    if (current.type !== 'note' || current.contentText === '') return;
    const changed =
      (next.title !== undefined && next.title !== current.title) ||
      (next.content !== undefined && !isDeepStrictEqual(next.content, current.content));
    if (!changed) return;
    const now = this.clock();
    const [last] = await this.versions.list(userId, current.id);
    if (!force && last && now.getTime() - last.createdAt.getTime() < VERSION_INTERVAL_MS) return;
    await this.versions.add({
      userId,
      itemId: current.id,
      title: current.title,
      content: current.content,
      createdAt: now,
    });
  }

  private async requireNote(userId: string, id: string) {
    const row = await this.repo.findById(id, userId);
    if (!row || row.type !== 'note') throw new ItemError('not_found', 404);
    return row;
  }

  private async requireVersion(userId: string, id: string, versionId: string) {
    const version = await this.versions.find(userId, id, versionId);
    if (!version) throw new ItemError('not_found', 404);
    return version;
  }

  async listVersions(headers: Headers, id: string) {
    const user = await this.requireSession(headers);
    await this.requireNote(user.id, id);
    return this.versions.list(user.id, id);
  }

  async getVersion(headers: Headers, id: string, versionId: string) {
    const user = await this.requireSession(headers);
    await this.requireNote(user.id, id);
    const v = await this.requireVersion(user.id, id, versionId);
    return { id: v.id, title: v.title, createdAt: v.createdAt, text: extractItemText(v.content) };
  }

  /** O estado atual vira uma versão antes, então restaurar pode ser desfeito. */
  async restoreVersion(headers: Headers, id: string, versionId: string) {
    const user = await this.requireSession(headers);
    const current = await this.requireNote(user.id, id);
    const v = await this.requireVersion(user.id, id, versionId);
    const next = { title: v.title, content: v.content };
    await this.keepVersion(user.id, current, next, true);
    const row = await this.repo.update(id, user.id, {
      ...next,
      contentText: extractItemText(v.content),
    });
    if (!row) throw new ItemError('not_found', 404);
    return this.withTags(user.id, row);
  }

  private async withTags(userId: string, row: ItemRow) {
    const tags = await this.tags.tagsForItems(userId, [row.id]);
    return this.toItem(row, tags.get(row.id));
  }

  private toSummary(row: ItemSummaryRow, tags: TagRef[] = []) {
    return toItemSummary(row, tags);
  }

  private toItem(row: ItemRow, tags?: TagRef[]) {
    return toItemDetail(row, tags);
  }
}

/** Formato de um item na lista do tópico (sem `content`). */
export function toItemSummary(row: ItemSummaryRow, tags: TagRef[] = []) {
  return {
    id: row.id,
    nodeId: row.nodeId,
    type: row.type,
    title: row.title,
    position: row.position,
    ...(row.type === 'flashcard_deck' && {
      settings: { newPerDay: row.settings.newPerDay ?? DEFAULT_NEW_PER_DAY },
    }),
    ...(row.type === 'link' && row.linkUrl !== null && { url: row.linkUrl }),
    ...(row.type === 'checklist' && {
      progress: { done: row.checklistDone ?? 0, total: row.checklistTotal ?? 0 },
    }),
    favorite: row.favoritedAt !== null,
    tags,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Formato de um item aberto (com `content`). */
export function toItemDetail(row: ItemRow, tags?: TagRef[]) {
  return { ...toItemSummary({ ...row, ...extrasFromContent(row.content) }, tags), content: row.content };
}
