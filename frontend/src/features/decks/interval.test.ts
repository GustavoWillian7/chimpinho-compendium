import { describe, expect, it } from 'vitest';
import { formatInterval } from './interval';

const now = Date.parse('2026-12-01T12:00:00Z');
const at = (ms: number) => new Date(now + ms);
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

describe('formatInterval', () => {
  it.each([
    [0, '1 min'],
    [30_000, '1 min'],
    [10 * MIN, '10 min'],
    [3 * 60 * MIN, '3 h'],
    [4 * DAY, '4 d'],
    [30 * DAY, '30 d'],
    [45 * DAY, '2 meses'],
    [33 * DAY, '1 mês'],
    [400 * DAY, '1,1 ano'],
    [3 * 365 * DAY, '3 anos'],
  ])('%i ms → %s', (ms, text) => {
    expect(formatInterval(at(ms), now)).toBe(text);
  });

  it('vencimento no passado conta como 1 min', () => {
    expect(formatInterval(at(-DAY), now)).toBe('1 min');
  });
});
