/** Regras de XP e nível. Mudar aqui recalcula todo o histórico: nada é guardado. */
export const XP_BY_EVENT: Record<string, number> = {
  card_reviewed: 10,
  checklist_completed: 30,
};
export const DAILY_XP_CAP = 500;
/** Uma patente nova a cada tantos níveis. */
export const LEVELS_PER_RANK = 5;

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
