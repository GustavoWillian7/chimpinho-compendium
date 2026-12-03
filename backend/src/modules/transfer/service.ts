import { strToU8, zipSync } from 'fflate';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import type { ChecklistContent, ItemContent, LinkContent } from '../../db/schema/index.js';
import { extractItemText } from '../items/extract-text.js';
import { keyBetween } from '../nodes/fractional-index.js';
import { docToMarkdown } from './markdown.js';
import { createTransferRepository } from './repository.js';
import { BACKUP_APP, BACKUP_VERSION, type Backup } from './schemas.js';

export class TransferError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

type Snapshot = Awaited<ReturnType<ReturnType<typeof createTransferRepository>['snapshot']>>;

/** Nome de arquivo válido em Windows, macOS e Linux. */
function safeName(title: string) {
  const clean = title
    .replace(/[\u0000-\u001f<>:"/\\|?*]/g, '-')
    .replace(/^\.+|[. ]+$/g, '')
    .slice(0, 80)
    .trim();
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(clean) ? `${clean}_` : clean || 'sem-titulo';
}

/** `nome`, `nome (2)`...: sem repetir dentro da pasta, ignorando maiúsculas. */
function unique(used: Set<string>, folder: string, name: string, ext = '') {
  let path = `${folder}${name}${ext}`;
  for (let n = 2; used.has(path.toLowerCase()); n++) path = `${folder}${name} (${n})${ext}`;
  used.add(path.toLowerCase());
  return path;
}

function itemMarkdown(
  row: Snapshot['items'][number],
  cards: Snapshot['cards'],
  tags: string[],
): string {
  const parts = [`# ${row.title}`];
  if (tags.length) parts.push(`Tags: ${tags.join(', ')}`);
  const content = row.content as ItemContent;
  if (row.type === 'checklist') {
    const { entries } = content as ChecklistContent;
    parts.push(entries.map((e) => `- [${e.done ? 'x' : ' '}] ${e.text}`).join('\n'));
  } else if (row.type === 'link') {
    const { url, description } = content as LinkContent;
    parts.push(`<${url}>`, description ?? '');
  } else {
    parts.push(docToMarkdown(content));
    for (const c of cards.filter((c) => c.deckId === row.id)) {
      parts.push(`## ${c.front.replace(/\s*\n\s*/g, ' ')}\n\n${c.back}`);
    }
  }
  return parts.filter(Boolean).join('\n\n') + '\n';
}

export class TransferService {
  private repo: ReturnType<typeof createTransferRepository>;

  constructor(
    db: Database,
    private auth: Auth,
  ) {
    this.repo = createTransferRepository(db);
  }

  private async requireSession(headers: Headers) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new TransferError('unauthorized', 401);
    return session.user;
  }

  /** Sessão conferida antes de a rota validar um corpo grande. */
  async authorize(headers: Headers) {
    await this.requireSession(headers);
  }

  async exportJson(headers: Headers) {
    const user = await this.requireSession(headers);
    const data = await this.repo.snapshot(user.id);
    const strip = <T extends object>(row: T) => {
      const { userId, deletedAt, trashId, contentText, searchVector, path, ...rest } = row as T &
        Record<string, unknown>;
      return rest;
    };
    return {
      app: BACKUP_APP,
      version: BACKUP_VERSION,
      exportedAt: new Date(),
      timezone: data.timezone,
      nodes: data.nodes.map(strip),
      items: data.items.map(strip),
      cards: data.cards.map(strip),
      tags: data.tags,
      events: data.events.map(strip),
      goals: data.goals.map(strip),
      achievements: data.achievements.map(strip),
    };
  }

  /** Uma pasta por tópico, um .md por item. */
  async exportMarkdown(headers: Headers) {
    const user = await this.requireSession(headers);
    const data = await this.repo.snapshot(user.id);
    const used = new Set<string>();
    const files: Record<string, Uint8Array> = {};
    const walk = (parentId: string | null, folder: string) => {
      for (const n of data.nodes.filter((n) => n.parentId === parentId)) {
        const dir = `${unique(used, folder, safeName(n.title))}/`;
        files[dir] = new Uint8Array();
        for (const row of data.items.filter((i) => i.nodeId === n.id)) {
          const tags = data.tags.filter((t) => t.itemId === row.id).map((t) => t.name);
          files[unique(used, dir, safeName(row.title), '.md')] = strToU8(
            itemMarkdown(row, data.cards, tags),
          );
        }
        walk(n.id, dir);
      }
    };
    walk(null, '');
    return Buffer.from(zipSync(files));
  }

  /** Traz só o que ainda não existe; nada do que já está no app é alterado. */
  async importJson(headers: Headers, backup: Backup) {
    const user = await this.requireSession(headers);
    const have = await this.repo.existing(user.id);
    const nodeById = new Map(have.nodes.map((n) => [n.id, n]));
    const itemById = new Map(have.items.map((i) => [i.id, i]));
    const cardIds = new Set(have.cards.map((c) => c.id));
    const eventIds = new Set(have.events.map((e) => e.id));
    let inTrash = 0;

    const lastPositions = new Map<string, string | null>();
    const nextPosition = async (key: string, load: () => Promise<string | null>) => {
      const last = lastPositions.has(key) ? lastPositions.get(key)! : await load();
      const position = keyBetween(last, null);
      lastPositions.set(key, position);
      return position;
    };

    // Pais antes dos filhos. Um tópico na lixeira não recebe nada.
    const paths = new Map<string, string>();
    for (const n of have.nodes) if (!n.deletedAt) paths.set(n.id, n.path);
    const pending = [...backup.nodes].sort((a, b) => a.position.localeCompare(b.position));
    const nodes = [];
    for (let progressed = true; progressed; ) {
      progressed = false;
      for (const n of pending.splice(0)) {
        const known = nodeById.get(n.id);
        if (known) {
          if (known.deletedAt) inTrash++;
        } else if (n.parentId === null || paths.has(n.parentId)) {
          const path = n.parentId ? `${paths.get(n.parentId)}/${n.id}` : n.id;
          paths.set(n.id, path);
          const position = await nextPosition(`node:${n.parentId}`, () =>
            this.repo.lastNodePosition(user.id, n.parentId),
          );
          nodes.push({ ...n, userId: user.id, path, position });
          progressed = true;
        } else {
          pending.push(n);
        }
      }
    }

    const items = [];
    const liveDecks = new Set(
      have.items.filter((i) => !i.deletedAt && i.type === 'flashcard_deck').map((i) => i.id),
    );
    for (const row of [...backup.items].sort((a, b) => a.position.localeCompare(b.position))) {
      const known = itemById.get(row.id);
      if (known) {
        if (known.deletedAt) inTrash++;
        continue;
      }
      if (!paths.has(row.nodeId)) continue;
      if (row.type === 'flashcard_deck') liveDecks.add(row.id);
      const position = await nextPosition(`item:${row.nodeId}`, () =>
        this.repo.lastItemPosition(user.id, row.nodeId),
      );
      const content = row.content as ItemContent;
      items.push({
        ...row,
        content,
        contentText: extractItemText(content),
        userId: user.id,
        position,
      });
    }

    const count = await this.repo.insertAll(user.id, {
      nodes,
      items,
      cards: backup.cards
        .filter((c) => !cardIds.has(c.id) && liveDecks.has(c.deckId))
        .map((c) => ({ ...c, userId: user.id })),
      tags: backup.tags,
      events: backup.events
        .filter((e) => !eventIds.has(e.id))
        .map((e) => ({ ...e, userId: user.id })),
      timezone: backup.timezone,
      goals: backup.goals.map((g) => ({ ...g, userId: user.id })),
      achievements: backup.achievements.map((a) => ({ ...a, userId: user.id })),
    });
    return { ...count, inTrash };
  }
}
