/** Contas da paginação por colunas CSS. Todas em pixels. */

/** Largura de uma página quando `perView` páginas dividem `width`, com `gap` entre elas. */
export const pageWidth = (width: number, perView: number, gap: number) =>
  (width - (perView - 1) * gap) / perView;

/** Quantas colunas (páginas) o conteúdo ocupa. */
export const pageCount = (scrollWidth: number, page: number, gap: number) =>
  page > 0 ? Math.max(1, Math.round((scrollWidth + gap) / (page + gap))) : 1;

/** Página em que começa um elemento, pelo `offsetLeft` dentro das colunas. */
export const pageAt = (offsetLeft: number, page: number, gap: number) =>
  page > 0 ? Math.max(0, Math.floor((offsetLeft + gap / 2) / (page + gap))) : 0;

/** Primeira página da vista (dupla no desktop) que contém `page`, limitada ao total. */
export function viewStart(page: number, perView: number, total: number) {
  const last = Math.max(0, total - 1);
  const p = Math.min(Math.max(0, page), last);
  return p - (p % perView);
}

/** Texto "Página 3 de 9" / "Páginas 3–4 de 9" (1-based). */
export function visibleRange(start: number, perView: number, total: number) {
  const from = start + 1;
  const to = Math.min(start + perView, total);
  return { from, to };
}

/** Entrada no topo da página: a primeira que começa nela; senão, a que vem continuando. */
export function entryAt(starts: number[], page: number) {
  const here = starts.indexOf(page);
  if (here >= 0) return here;
  let index = 0;
  starts.forEach((s, i) => {
    if (s < page) index = i;
  });
  return index;
}
