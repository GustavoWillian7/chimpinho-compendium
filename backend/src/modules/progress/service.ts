import { z } from 'zod';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { historyFrom } from './history.js';
import { createProgressRepository } from './repository.js';
import { BUILTIN_ACHIEVEMENTS, DAILY_XP_CAP, LEVELS_PER_RANK, XP_BY_EVENT, levelFor } from './rules.js';
import { achievementSchema, goalSchema } from './schemas.js';
import { dailyTotals, medalFor, periodStart, studyDate, totalsSince } from './stats.js';
import { TEST_DISCARD, TEST_START, applyTestMode } from './test-mode.js';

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

  private async requireSession(headers: Headers) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new ProgressError('unauthorized', 401);
    return session.user.id;
  }

  private async days(userId: string) {
    const tz = (await this.repo.getTimezone(userId)) ?? 'UTC';
    const rows = await this.repo.events(userId, [
      ...Object.keys(XP_BY_EVENT),
      TEST_START,
      TEST_DISCARD,
    ]);
    const { events, testingSince } = applyTestMode(rows);
    return { tz, days: dailyTotals(events, tz), today: studyDate(this.clock(), tz), testingSince };
  }

  async get(headers: Headers) {
    const { days, today, testingSince } = await this.days(await this.requireSession(headers));
    const totalXp = [...days.values()].reduce((sum, day) => sum + day.xp, 0);
    const level = levelFor(totalXp);

    return {
      totalXp,
      ...level,
      rankIndex: Math.floor((level.level - 1) / LEVELS_PER_RANK),
      levelsPerRank: LEVELS_PER_RANK,
      todayXp: days.get(today)?.xp ?? 0,
      dailyCap: DAILY_XP_CAP,
      testing: testingSince !== null,
    };
  }

  /** Inicia ou descarta o teste. Repetir o mesmo pedido não faz nada. */
  async setTestMode(headers: Headers, on: boolean) {
    const userId = await this.requireSession(headers);
    const testing = (await this.days(userId)).testingSince !== null;
    if (testing !== on) await this.repo.addMarker(userId, on ? TEST_START : TEST_DISCARD);
    return { testing: on };
  }

  /** Metas com o andamento do período atual. */
  async listGoals(headers: Headers) {
    const userId = await this.requireSession(headers);
    const { days, today } = await this.days(userId);
    return (await this.repo.goals(userId)).map(({ id, title, period, objectives }) => {
      const totals = totalsSince(days, periodStart(today, period));
      const withCurrent = objectives.map((o) => ({ ...o, current: totals[o.metric] }));
      const done = withCurrent.filter((o) => o.current >= o.target).length;
      return { id, title, period, objectives: withCurrent, medal: medalFor(done, objectives.length) };
    });
  }

  async createGoal(headers: Headers, body: unknown) {
    const userId = await this.requireSession(headers);
    const parsed = goalSchema.safeParse(body);
    if (!parsed.success) throw new ProgressError('invalid_input', 400);
    const { id } = await this.repo.insertGoal(userId, parsed.data);
    return { id };
  }

  async deleteGoal(headers: Headers, id: string) {
    const userId = await this.requireSession(headers);
    const valid = z.string().uuid().safeParse(id).success;
    if (!valid || !(await this.repo.deleteGoal(userId, id))) {
      throw new ProgressError('not_found', 404);
    }
    return { id };
  }

  /** Marcos alcançados (conquistas, níveis e medalhas), do mais novo ao mais antigo. */
  async history(headers: Headers) {
    const userId = await this.requireSession(headers);
    const { days, tz } = await this.days(userId);
    const goals = (await this.repo.goals(userId)).map((g) => ({
      ...g,
      createdOn: studyDate(g.createdAt, tz),
    }));
    return { history: historyFrom({ days, goals, achievements: await this.repo.achievements(userId) }) };
  }

  /** Fixas e do usuário, com o total desde o início. */
  async listAchievements(headers: Headers) {
    const userId = await this.requireSession(headers);
    const { days } = await this.days(userId);
    const totals = {
      ...totalsSince(days, ''),
      // Dia estudado é dia que rendeu XP; não precisam ser seguidos.
      days: [...days.values()].filter((day) => day.xp > 0).length,
    };
    const state = (metric: keyof typeof totals, target: number) => ({
      metric,
      target,
      current: totals[metric],
      unlocked: totals[metric] >= target,
    });
    return {
      builtin: Object.entries(BUILTIN_ACHIEVEMENTS).flatMap(([metric, targets]) =>
        targets.map((target, i) => ({
          id: `${metric}-${i + 1}`,
          tier: i + 1,
          ...state(metric as keyof typeof totals, target),
        })),
      ),
      custom: (await this.repo.achievements(userId)).map(({ id, title, metric, target }) => ({
        id,
        title,
        ...state(metric, target),
      })),
    };
  }

  async createAchievement(headers: Headers, body: unknown) {
    const userId = await this.requireSession(headers);
    const parsed = achievementSchema.safeParse(body);
    if (!parsed.success) throw new ProgressError('invalid_input', 400);
    const { id } = await this.repo.insertAchievement(userId, parsed.data);
    return { id };
  }

  async deleteAchievement(headers: Headers, id: string) {
    const userId = await this.requireSession(headers);
    const valid = z.string().uuid().safeParse(id).success;
    if (!valid || !(await this.repo.deleteAchievement(userId, id))) {
      throw new ProgressError('not_found', 404);
    }
    return { id };
  }
}
