import { describe, expect, it } from 'vitest';
import { isValidTimezone, startOfStudyDay } from '../src/modules/cards/study-day.js';

describe('startOfStudyDay', () => {
  it('São Paulo (UTC-3): 10:00 local começa às 04:00 do mesmo dia', () => {
    const now = new Date('2026-12-01T13:00:00Z'); // 10:00 local
    expect(startOfStudyDay(now, 'America/Sao_Paulo').toISOString()).toBe('2026-12-01T07:00:00.000Z');
  });

  it('01:30 local ainda conta no dia anterior', () => {
    const now = new Date('2026-12-02T04:30:00Z'); // 01:30 local do dia 2
    expect(startOfStudyDay(now, 'America/Sao_Paulo').toISOString()).toBe('2026-12-01T07:00:00.000Z');
  });

  it('exatamente 04:00 local abre o dia novo', () => {
    const now = new Date('2026-12-02T07:00:00Z');
    expect(startOfStudyDay(now, 'America/Sao_Paulo').toISOString()).toBe('2026-12-02T07:00:00.000Z');
  });

  it('UTC', () => {
    expect(startOfStudyDay(new Date('2026-12-01T03:59:59Z'), 'UTC').toISOString()).toBe(
      '2026-11-30T04:00:00.000Z',
    );
  });

  it('horário de verão (Nova York): usa o offset certo de cada lado da troca', () => {
    // 2026-03-08: relógio pula de 02:00 para 03:00 (EST -5 → EDT -4).
    expect(startOfStudyDay(new Date('2026-03-08T12:00:00Z'), 'America/New_York').toISOString()).toBe(
      '2026-03-08T08:00:00.000Z', // 04:00 EDT
    );
    expect(startOfStudyDay(new Date('2026-03-08T06:00:00Z'), 'America/New_York').toISOString()).toBe(
      '2026-03-07T09:00:00.000Z', // 04:00 EST do dia anterior
    );
  });

  it('valida fusos', () => {
    expect(isValidTimezone('America/Sao_Paulo')).toBe(true);
    expect(isValidTimezone('Marte/Olympus')).toBe(false);
  });
});
