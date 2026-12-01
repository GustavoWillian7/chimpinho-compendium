import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { createTagRepository } from '../tags/repository.js';
import { createSearchRepository } from './repository.js';

export class SearchError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

export class SearchService {
  private repo: ReturnType<typeof createSearchRepository>;
  private tags: ReturnType<typeof createTagRepository>;

  constructor(
    db: Database,
    private auth: Auth,
  ) {
    this.repo = createSearchRepository(db);
    this.tags = createTagRepository(db);
  }

  async search(headers: Headers, input: { q?: string; tag?: string; limit: number }) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new SearchError('unauthorized', 401);
    const userId = session.user.id;
    const rows = await this.repo.searchItems(userId, { q: input.q, tag: input.tag }, input.limit);
    const tags = await this.tags.tagsForItems(userId, rows.map((r) => r.id));
    return rows.map((r) => ({ ...r, tags: tags.get(r.id) ?? [] }));
  }
}
