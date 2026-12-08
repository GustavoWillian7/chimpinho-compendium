import { fsrs, generatorParameters, Rating, type Card as FsrsCard, type Grade } from 'ts-fsrs';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { DEFAULT_NEW_PER_DAY } from '../items/schemas.js';
import { keyBetween } from '../nodes/fractional-index.js';
import { createCardRepository, type CardRow, type DeckRow } from './repository.js';
import { isValidTimezone, startOfStudyDay } from './study-day.js';

/** Teto por carta do tempo de estudo: uma pausa longa não vira "tempo estudado". */
export const MAX_ELAPSED_MS = 60_000;
/** Cartas em aprendizado que vencem logo entram no fim da fila (como o "learn ahead" do Anki). */
export const LEARN_AHEAD_MS = 20 * 60_000;
const DEFAULT_TZ = 'UTC';

const GRADES = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const;

export class CardError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

function toFsrs(row: CardRow): FsrsCard {
  return {
    due: row.dueAt,
    stability: row.stability,
    difficulty: row.difficulty,
    elapsed_days: 0, // obsoleto no ts-fsrs 5; calculado a partir de last_review
    scheduled_days: row.scheduledDays,
    learning_steps: row.learningSteps,
    reps: row.reps,
    lapses: row.lapses,
    state: row.state,
    last_review: row.lastReviewAt ?? undefined,
  };
}

export class CardService {
  private repo: ReturnType<typeof createCardRepository>;
  private scheduler = fsrs(generatorParameters({ enable_fuzz: true }));

  constructor(
    db: Database,
    private auth: Auth,
    private clock: () => Date = () => new Date(),
  ) {
    this.repo = createCardRepository(db);
  }

  private async requireSession(headers: Headers) {
    const session = await this.auth.api.getSession({ headers });
    if (!session) throw new CardError('unauthorized', 401);
    return session.user;
  }

  private async requireDeck(deckId: string, userId: string) {
    const deck = await this.repo.findDeck(deckId, userId);
    if (!deck) throw new CardError('deck_not_found', 404);
    return deck;
  }

  // ---- CRUD ----

  async list(headers: Headers, deckId: string) {
    const user = await this.requireSession(headers);
    await this.requireDeck(deckId, user.id);
    const rows = await this.repo.listByDeck(user.id, deckId);
    return rows.map((r) => this.toCard(r));
  }

  async create(headers: Headers, deckId: string, input: { front: string; back: string }) {
    const user = await this.requireSession(headers);
    await this.requireDeck(deckId, user.id);
    const position = keyBetween(await this.repo.lastPosition(user.id, deckId), null);
    const row = await this.repo.insert({ userId: user.id, deckId, ...input, position });
    return this.toCard(row);
  }

  async update(headers: Headers, id: string, input: { front?: string; back?: string }) {
    const user = await this.requireSession(headers);
    if (!(await this.repo.findCard(id, user.id))) throw new CardError('not_found', 404);
    const row = await this.repo.update(id, user.id, input);
    if (!row) throw new CardError('not_found', 404);
    return this.toCard(row);
  }

  async delete(headers: Headers, id: string) {
    const user = await this.requireSession(headers);
    if (!(await this.repo.findCard(id, user.id))) throw new CardError('not_found', 404);
    const row = await this.repo.softDelete(id, user.id);
    if (!row) throw new CardError('not_found', 404);
    return { id: row.id, deletedAt: row.deletedAt };
  }

  // ---- Revisão ----

  /** Quantas novas cada deck ainda pode mostrar hoje. */
  private async newRemaining(userId: string, decks: DeckRow[], now: Date) {
    const tz = (await this.repo.getTimezone(userId)) ?? DEFAULT_TZ;
    const studied = await this.repo.newStudiedSince(userId, startOfStudyDay(now, tz));
    return new Map(
      decks.map((d) => [
        d.id,
        Math.max(0, (d.settings.newPerDay ?? DEFAULT_NEW_PER_DAY) - (studied.get(d.id) ?? 0)),
      ]),
    );
  }

  private async decksFor(userId: string, deckId?: string) {
    return deckId ? [await this.requireDeck(deckId, userId)] : this.repo.listDecks(userId);
  }

  /** Fila: vencidas (mais antigas primeiro), depois novas do dia, depois aprendizado que vence logo. */
  async queue(headers: Headers, opts: { deckId?: string; limit: number }) {
    const user = await this.requireSession(headers);
    const now = this.clock();
    const decks = await this.decksFor(user.id, opts.deckId);
    const deckIds = decks.map((d) => d.id);
    const remaining = await this.newRemaining(user.id, decks, now);

    const due = await this.repo.dueCards(user.id, deckIds, now);
    const fresh = (
      await Promise.all(decks.map((d) => this.repo.newCards(user.id, d.id, remaining.get(d.id) ?? 0)))
    ).flat();
    const ahead = (
      await this.repo.dueCards(user.id, deckIds, new Date(now.getTime() + LEARN_AHEAD_MS), now)
    ).filter((c) => c.state === 1 || c.state === 3);

    const cards = [...due, ...fresh, ...ahead].slice(0, opts.limit);
    return { cards: cards.map((c) => ({ ...this.toCard(c), next: this.preview(c, now) })) };
  }

  /** Próximo vencimento de cada resposta, para mostrar nos botões. */
  private preview(row: CardRow, now: Date) {
    const record = this.scheduler.repeat(toFsrs(row), now);
    const out = {} as Record<keyof typeof GRADES, string>;
    for (const [name, grade] of Object.entries(GRADES) as [keyof typeof GRADES, Grade][]) {
      out[name] = record[grade].card.due.toISOString();
    }
    return out;
  }

  async review(headers: Headers, id: string, input: { rating: Grade; elapsedMs: number }) {
    const user = await this.requireSession(headers);
    const row = await this.repo.findCard(id, user.id);
    if (!row) throw new CardError('not_found', 404);

    const now = this.clock();
    const { card: next } = this.scheduler.next(toFsrs(row), now, input.rating);
    const updated = await this.repo.recordReview(
      id,
      user.id,
      {
        state: next.state,
        dueAt: next.due,
        stability: next.stability,
        difficulty: next.difficulty,
        scheduledDays: next.scheduled_days,
        learningSteps: next.learning_steps,
        reps: next.reps,
        lapses: next.lapses,
        lastReviewAt: next.last_review ?? now,
      },
      {
        itemId: row.deckId,
        occurredAt: now,
        data: {
          rating: input.rating,
          elapsedMs: Math.min(input.elapsedMs, MAX_ELAPSED_MS),
          stateBefore: row.state,
          stateAfter: next.state,
          scheduledDays: next.scheduled_days,
        },
      },
    );
    if (!updated) throw new CardError('not_found', 404);
    return this.toCard(updated);
  }

  /** "Cartas para hoje": vencidas + novas disponíveis, por deck e no total. */
  async summary(headers: Headers) {
    const user = await this.requireSession(headers);
    const now = this.clock();
    const decks = await this.repo.listDecks(user.id);
    const counts = await this.repo.countByDeck(user.id, decks.map((d) => d.id), now);
    const remaining = await this.newRemaining(user.id, decks, now);

    const perDeck = decks.map((d) => {
      const c = counts.get(d.id) ?? { due: 0, fresh: 0 };
      return {
        deckId: d.id,
        nodeId: d.nodeId,
        title: d.title,
        due: c.due,
        new: Math.min(c.fresh, remaining.get(d.id) ?? 0),
      };
    });
    const total = perDeck.reduce((s, d) => s + d.due + d.new, 0);
    return { total, decks: perDeck.filter((d) => d.due + d.new > 0) };
  }

  // ---- Preferências ----

  async getPreferences(headers: Headers) {
    const user = await this.requireSession(headers);
    return { timezone: (await this.repo.getTimezone(user.id)) ?? DEFAULT_TZ };
  }

  async setPreferences(headers: Headers, input: { timezone: string }) {
    const user = await this.requireSession(headers);
    if (!isValidTimezone(input.timezone)) throw new CardError('invalid_timezone', 400);
    await this.repo.setTimezone(user.id, input.timezone);
    return { timezone: input.timezone };
  }

  private toCard(row: CardRow) {
    return toCard(row);
  }
}

/** Formato de um cartão na lista do deck. */
export function toCard(row: CardRow) {
  return {
    id: row.id,
    deckId: row.deckId,
    front: row.front,
    back: row.back,
    position: row.position,
    state: row.state,
    dueAt: row.dueAt,
    reps: row.reps,
    lapses: row.lapses,
    lastReviewAt: row.lastReviewAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
