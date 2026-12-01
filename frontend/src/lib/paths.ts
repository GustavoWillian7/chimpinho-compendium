/** Página de um item conforme o tipo: deck abre a página do deck, nota abre o editor. */
export const itemPath = (item: { id: string; type: string }) =>
  item.type === 'flashcard_deck' ? `/decks/${item.id}` : `/notes/${item.id}`;
