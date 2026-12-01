const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Distância até `due`, curta, para os botões de resposta: "1 min", "10 min", "3 h", "4 d", "2 meses". */
export function formatInterval(due: string | Date, now: number = Date.now()): string {
  const ms = Math.max(0, new Date(due).getTime() - now);
  if (ms < HOUR) return `${Math.max(1, Math.round(ms / MIN))} min`;
  if (ms < DAY) return `${Math.round(ms / HOUR)} h`;
  const days = Math.round(ms / DAY);
  if (days < 31) return `${days} d`;
  if (days < 365) {
    const months = Math.round(days / 30);
    return months === 1 ? '1 mês' : `${months} meses`;
  }
  const years = Math.round((days / 365) * 10) / 10;
  return `${String(years).replace('.', ',')} ${years < 2 ? 'ano' : 'anos'}`;
}
