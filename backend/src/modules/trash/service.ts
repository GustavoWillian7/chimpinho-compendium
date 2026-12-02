import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import type { Storage } from '../attachments/storage.js';
import { createItemRepository } from '../items/repository.js';
import { keyBetween } from '../nodes/fractional-index.js';
import { createNodeRepository } from '../nodes/repository.js';
import { createTrashRepository } from './repository.js';

export const RETENTION_DAYS = 30;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;

export type TrashKind = 'node' | 'item' | 'card';

export class TrashError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

type Repo = ReturnType<typeof createTrashRepository>;
type NodeRow = Awaited<ReturnType<Repo['allNodes']>>[number];

/** Raiz de uma exclusão: o tópico que o usuário mandou apagar. */
const isTrashRoot = (n: NodeRow) => n.deletedAt !== null && n.trashId === n.id;

/** O tópico e todos os descendentes, pais antes dos filhos (por `parentId`). */
function subtree(all: NodeRow[], rootId: string): NodeRow[] {
  const result = all.filter((n) => n.id === rootId);
  for (let i = 0; i < result.length; i++) {
    result.push(...all.filter((n) => n.parentId === result[i]!.id));
  }
  return result;
}

export class TrashService {
  private repo: Repo;
  private nodes: ReturnType<typeof createNodeRepository>;
  private items: ReturnType<typeof createItemRepository>;

  constructor(
    db: Database,
    private auth: Auth,
    private storage: Storage | undefined,
    private clock: () => Date = () => new Date(),
  ) {
    this.repo = createTrashRepository(db);
    this.nodes = createNodeRepository(db);
    this.items = createItemRepository(db);
  }

  private async requireSession(headers: Headers) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new TrashError('unauthorized', 401);
    return session.user;
  }

  private async entries(userId: string) {
    const all = await this.repo.allNodes(userId);
    const byId = new Map(all.map((n) => [n.id, n]));
    const entry = (
      kind: TrashKind,
      row: { id: string; title: string; deletedAt: Date | null },
      extra: { type?: string; location: string | null; blockedBy: string | null },
    ) => ({
      kind,
      id: row.id,
      title: row.title,
      ...extra,
      deletedAt: row.deletedAt!,
      expiresAt: new Date(row.deletedAt!.getTime() + RETENTION_MS),
    });
    /** Nome do tópico apagado que precisa voltar antes. */
    const blocker = (nodeId: string | null) => {
      const parent = nodeId ? byId.get(nodeId) : undefined;
      if (!parent?.deletedAt) return null;
      return byId.get(parent.trashId ?? parent.id)?.title ?? parent.title;
    };

    const topics = all.filter(isTrashRoot).map((n) =>
      entry('node', n, {
        location: (n.parentId && byId.get(n.parentId)?.title) || null,
        blockedBy: blocker(n.parentId),
      }),
    );
    const items = (await this.repo.trashedItems(userId)).map((i) =>
      entry('item', i, {
        type: i.type,
        location: byId.get(i.nodeId)?.title ?? null,
        blockedBy: blocker(i.nodeId),
      }),
    );
    const cards = (await this.repo.trashedCards(userId)).map((c) =>
      entry('card', c, { location: c.deckTitle, blockedBy: null }),
    );
    return [...topics, ...items, ...cards].sort(
      (a, b) => b.deletedAt.getTime() - a.deletedAt.getTime(),
    );
  }

  /** Lista a lixeira, apagando antes de vez o que passou do prazo. */
  async list(headers: Headers) {
    const user = await this.requireSession(headers);
    const limit = this.clock().getTime() - RETENTION_MS;
    const expired = (await this.entries(user.id)).filter((e) => e.deletedAt.getTime() <= limit);
    const attachments = (await this.repo.deletedAttachments(user.id)).filter(
      (a) => a.deletedAt!.getTime() <= limit,
    );
    if (expired.length || attachments.length) {
      await this.destroy(
        user.id,
        expired,
        attachments.map((a) => a.id),
      );
    }
    return this.entries(user.id);
  }

  private async requireEntry(userId: string, kind: TrashKind, id: string) {
    const found = (await this.entries(userId)).find((e) => e.kind === kind && e.id === id);
    if (!found) throw new TrashError('not_found', 404);
    return found;
  }

  async restore(headers: Headers, kind: TrashKind, id: string) {
    const user = await this.requireSession(headers);
    const found = await this.requireEntry(user.id, kind, id);
    if (found.blockedBy !== null) throw new TrashError('parent_in_trash', 409);

    // Tópicos e items voltam para o fim da lista: a posição antiga pode ter sido ocupada.
    if (kind === 'card') {
      await this.repo.restoreCard(user.id, id);
    } else if (kind === 'item') {
      const nodeId = (await this.repo.trashedItems(user.id)).find((i) => i.id === id)!.nodeId;
      const siblings = await this.items.findByNode(user.id, nodeId);
      const last = siblings[siblings.length - 1]?.position ?? null;
      await this.repo.restoreItem(user.id, id, keyBetween(last, null));
    } else {
      await this.restoreNode(user.id, id);
    }
    return { id };
  }

  private async restoreNode(userId: string, id: string) {
    const all = await this.repo.allNodes(userId);
    const root = all.find((n) => n.id === id)!;
    const parent = all.find((n) => n.id === root.parentId);
    const siblings = await this.nodes.findChildren(userId, root.parentId);
    const rootPosition = keyBetween(siblings[siblings.length - 1]?.position ?? null, null);

    const paths = new Map<string, string>();
    if (parent) paths.set(parent.id, parent.path);
    const restored = [];
    for (const n of subtree(all, id)) {
      const parentPath = n.parentId ? paths.get(n.parentId) : undefined;
      const path = parentPath ? `${parentPath}/${n.id}` : n.id;
      paths.set(n.id, path);
      // Subtópicos apagados antes, por conta própria, continuam na lixeira.
      if (n.trashId === id) {
        restored.push({ id: n.id, path, position: n.id === id ? rootPosition : n.position });
      }
    }
    await this.repo.restoreTree(userId, id, restored);
  }

  async remove(headers: Headers, kind: TrashKind, id: string) {
    const user = await this.requireSession(headers);
    await this.destroy(user.id, [await this.requireEntry(user.id, kind, id)]);
    return { id };
  }

  async empty(headers: Headers) {
    const user = await this.requireSession(headers);
    const attachments = await this.repo.deletedAttachments(user.id);
    await this.destroy(
      user.id,
      await this.entries(user.id),
      attachments.map((a) => a.id),
    );
    return { ok: true };
  }

  private async destroy(
    userId: string,
    entries: { kind: TrashKind; id: string }[],
    attachmentIds: string[] = [],
  ) {
    const ids = (kind: TrashKind) => entries.filter((e) => e.kind === kind).map((e) => e.id);
    const all = await this.repo.allNodes(userId);
    // Um tópico leva tudo que está dentro, inclusive o que foi apagado antes.
    const nodes = [...new Set(ids('node').flatMap((id) => subtree(all, id).map((n) => n.id)))];
    const items = [...new Set([...ids('item'), ...(await this.repo.itemIdsOfNodes(userId, nodes))])];

    // Arquivos primeiro: se o armazenamento falhar, os registros ficam e dá para tentar de novo.
    const keys = await this.repo.attachmentKeys(userId, items, attachmentIds);
    if (this.storage) for (const key of keys) await this.storage.delete(key);

    await this.repo.purge(userId, {
      nodes,
      items,
      cards: ids('card'),
      attachments: attachmentIds,
    });
  }
}
