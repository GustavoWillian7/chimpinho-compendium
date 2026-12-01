import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { createItemRepository } from '../items/repository.js';
import { createTagRepository } from './repository.js';

export class TagError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

/** Sem repetir nomes que só diferem em maiúsculas (vale a primeira grafia). */
export function uniqueNames(names: string[]) {
  const seen = new Set<string>();
  return names.filter((n) => {
    const key = n.toLocaleLowerCase('pt-BR');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export class TagService {
  private tags: ReturnType<typeof createTagRepository>;
  private items: ReturnType<typeof createItemRepository>;

  constructor(
    db: Database,
    private auth: Auth,
  ) {
    this.tags = createTagRepository(db);
    this.items = createItemRepository(db);
  }

  private async requireSession(headers: Headers) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new TagError('unauthorized', 401);
    return session.user;
  }

  async list(headers: Headers) {
    const user = await this.requireSession(headers);
    return this.tags.listWithCounts(user.id);
  }

  async setItemTags(headers: Headers, itemId: string, names: string[]) {
    const user = await this.requireSession(headers);
    if (!(await this.items.findById(itemId, user.id))) throw new TagError('not_found', 404);
    return this.tags.setItemTags(user.id, itemId, uniqueNames(names));
  }

  async favorites(headers: Headers) {
    const user = await this.requireSession(headers);
    return this.tags.favorites(user.id);
  }
}
