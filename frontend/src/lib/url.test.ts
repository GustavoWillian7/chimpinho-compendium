import { describe, expect, it } from 'vitest';
import { hostname, normalizeUrl, safeHref } from './url';

describe('url', () => {
  it('safeHref aceita só http(s)', () => {
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
    expect(safeHref('http://example.com')).toBe('http://example.com/');
    expect(safeHref('javascript:alert(1)')).toBeUndefined();
    expect(safeHref('data:text/html,oi')).toBeUndefined();
    expect(safeHref('não é url')).toBeUndefined();
    expect(safeHref(undefined)).toBeUndefined();
  });

  it('normalizeUrl completa o https:// e respeita esquemas explícitos', () => {
    expect(normalizeUrl('  example.com/x ')).toBe('https://example.com/x');
    expect(normalizeUrl('http://example.com')).toBe('http://example.com');
    expect(normalizeUrl('javascript:alert(1)')).toBe('javascript:alert(1)');
    expect(normalizeUrl('')).toBe('');
  });

  it('hostname tira o www.', () => {
    expect(hostname('https://www.github.com/a')).toBe('github.com');
    expect(hostname('https://docs.rs')).toBe('docs.rs');
  });
});
