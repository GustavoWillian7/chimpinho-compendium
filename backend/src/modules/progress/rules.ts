/** Regras de XP e nível. Mudar aqui recalcula todo o histórico: nada é guardado. */
export const XP_BY_EVENT: Record<string, number> = {
  card_reviewed: 10,
  checklist_completed: 30,
};
export const DAILY_XP_CAP = 500;
/** Uma patente nova a cada tantos níveis. */
export const LEVELS_PER_RANK = 5;

/** Conquistas do app: degraus de cada total desde o início. */
export const BUILTIN_ACHIEVEMENTS = {
  cards: [10, 100, 500, 1000],
  checklists: [1, 10, 50, 100],
  xp: [500, 2500, 10000],
  days: [3, 7, 30, 100],
} as const;

/** Do nível `n` para o `n + 1` são `100 * n` XP. */
export function levelFor(totalXp: number) {
  let level = 1;
  let xp = totalXp;
  while (xp >= 100 * level) {
    xp -= 100 * level;
    level += 1;
  }
  return { level, xpInLevel: xp, xpForNext: 100 * level };
}
