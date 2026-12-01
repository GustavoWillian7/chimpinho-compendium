import { t } from './strings';

export type ItemType = 'note' | 'flashcard_deck' | 'checklist' | 'link';

const PAGE: Record<ItemType, string> = {
  note: 'notes',
  flashcard_deck: 'decks',
  checklist: 'checklists',
  link: 'links',
};

/** Página de um item conforme o tipo (nota abre o editor, deck a página do deck etc.). */
export const itemPath = (item: { id: string; type: string }) =>
  `/${PAGE[item.type as ItemType] ?? 'notes'}/${item.id}`;

/** Rótulo curto do tipo, para selos e listas. */
export const itemKind = (type: string): string =>
  ({
    note: t.tags.note,
    flashcard_deck: t.decks.deck,
    checklist: t.checklists.kind,
    link: t.links.kind,
  })[type] ?? t.tags.note;
