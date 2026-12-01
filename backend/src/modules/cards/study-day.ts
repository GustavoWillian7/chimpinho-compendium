/** Hora local em que o "dia de estudo" vira (como no Anki: 01:00 ainda é ontem). */
export const DAY_ROLLOVER_HOUR = 4;

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Data e hora de parede de `instant` no fuso `tz`. */
function wallClock(instant: Date, tz: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

/** Diferença (ms) entre a hora de parede em `tz` e UTC, no instante dado. */
function offsetMs(instant: Date, tz: string): number {
  const w = wallClock(instant, tz);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** Instante em que a hora de parede `y-m-d h:00` acontece em `tz`. */
function zonedTime(y: number, m: number, d: number, h: number, tz: string): Date {
  const guess = Date.UTC(y, m - 1, d, h);
  // Duas passadas: a segunda corrige quando o offset muda entre o palpite e o resultado (horário de verão).
  let t = guess - offsetMs(new Date(guess), tz);
  t = guess - offsetMs(new Date(t), tz);
  return new Date(t);
}

/** Início do dia de estudo (04:00 local) que contém `now`. */
export function startOfStudyDay(now: Date, tz: string): Date {
  const shifted = new Date(now.getTime() - DAY_ROLLOVER_HOUR * 3600_000);
  const w = wallClock(shifted, tz);
  return zonedTime(w.year, w.month, w.day, DAY_ROLLOVER_HOUR, tz);
}
