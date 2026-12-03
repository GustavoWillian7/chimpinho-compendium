/**
 * Modo de teste (temporário): o que for estudado entre o início e o descarte
 * não conta para XP nem metas. Nada é apagado, só entram duas marcações no
 * histórico. Compara `createdAt`, que vem sempre do relógio do banco.
 */
export const TEST_START = 'xp_test_start';
export const TEST_DISCARD = 'xp_test_discard';

export function applyTestMode<T extends { type: string; createdAt: Date }>(rows: T[]) {
  const sorted = [...rows].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const kept: T[] = [];
  let during: T[] = [];
  let testingSince: Date | null = null;
  for (const e of sorted) {
    if (e.type === TEST_START) {
      testingSince ??= e.createdAt;
    } else if (e.type === TEST_DISCARD) {
      during = [];
      testingSince = null;
    } else {
      (testingSince ? during : kept).push(e);
    }
  }
  // Teste ainda aberto: conta normalmente até ser descartado.
  return { events: [...kept, ...during], testingSince };
}
