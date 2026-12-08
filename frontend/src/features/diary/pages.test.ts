import { describe, expect, it } from 'vitest';
import { entryAt, pageAt, pageCount, pageWidth, viewStart, visibleRange } from './pages';

describe('paginação do diário', () => {
  it('divide a largura entre as páginas visíveis', () => {
    expect(pageWidth(300, 1, 64)).toBe(300);
    expect(pageWidth(864, 2, 64)).toBe(400);
  });

  it('conta as colunas pelo scrollWidth', () => {
    expect(pageCount(400, 400, 64)).toBe(1);
    expect(pageCount(400 * 5 + 64 * 4, 400, 64)).toBe(5);
    expect(pageCount(0, 0, 64)).toBe(1); // sem layout (testes, aba escondida)
  });

  it('acha a página de um elemento pelo offsetLeft', () => {
    expect(pageAt(0, 400, 64)).toBe(0);
    expect(pageAt(464, 400, 64)).toBe(1);
    expect(pageAt(464 * 3 + 10, 400, 64)).toBe(3);
  });

  it('alinha a vista dupla em páginas pares e respeita o total', () => {
    expect(viewStart(3, 2, 9)).toBe(2);
    expect(viewStart(8, 2, 9)).toBe(8);
    expect(viewStart(20, 2, 9)).toBe(8);
    expect(viewStart(-1, 1, 9)).toBe(0);
  });

  it('mostra o intervalo visível sem passar do total', () => {
    expect(visibleRange(0, 2, 5)).toEqual({ from: 1, to: 2 });
    expect(visibleRange(4, 2, 5)).toEqual({ from: 5, to: 5 });
  });

  it('a entrada aberta é a que está no topo da página', () => {
    expect(entryAt([0, 0, 3, 6], 0)).toBe(0);
    expect(entryAt([0, 2, 2, 6], 2)).toBe(1);
    expect(entryAt([0, 2, 3, 6], 4)).toBe(2);
    expect(entryAt([0, 2, 3, 6], 9)).toBe(3);
  });
});
