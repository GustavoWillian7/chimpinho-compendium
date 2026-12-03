import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { startOfStudyDay } from '../cards/study-day.js';
import { createProgressRepository } from './repository.js';
import { DAILY_XP_CAP, LEVELS_PER_RANK, XP_BY_EVENT, levelFor } from './rules.js';

export class ProgressError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

export class ProgressService {
  private repo: ReturnType<typeof createProgressRepository>;

  constructor(
    db: Database,
    private auth: Auth,
    private clock: () => Date = () => new Date(),
  ) {
    this.repo = createProgressRepository(db);
  }

  async get(headers: Headers) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new ProgressError('unauthorized', 401);
    const userId = session.user.id;
    const tz = (await this.repo.getTimezone(userId)) ?? 'UTC';

    // O teto vale por dia de estudo: soma por dia antes de somar tudo.
    const days = new Map<number, number>();
    // Cada checklist rende uma vez por dia: desmarcar e remarcar não dá XP de novo.
    const checklists = new Set<string>();
    for (const e of await this.repo.events(userId, Object.keys(XP_BY_EVENT))) {
      const day = startOfStudyDay(e.occurredAt, tz).getTime();
      if (e.type === 'checklist_completed') {
        const key = `${day} ${e.data.checklistId ?? e.itemId}`;
        if (checklists.has(key)) continue;
        checklists.add(key);
      }
      days.set(day, Math.min(DAILY_XP_CAP, (days.get(day) ?? 0) + XP_BY_EVENT[e.type]!));
    }
    const totalXp = [...days.values()].reduce((sum, xp) => sum + xp, 0);
    const level = levelFor(totalXp);

    return {
      totalXp,
      ...level,
      rankIndex: Math.floor((level.level - 1) / LEVELS_PER_RANK),
      levelsPerRank: LEVELS_PER_RANK,
      todayXp: days.get(startOfStudyDay(this.clock(), tz).getTime()) ?? 0,
      dailyCap: DAILY_XP_CAP,
    };
  }
}
