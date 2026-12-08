import { createContext, useContext } from 'react';
import { Link } from 'react-router-dom';
import { itemPath } from '../../lib/paths';
import { t } from '../../lib/strings';
import type { LinkState } from './api';

// Sem Tiptap aqui: o diário usa este arquivo e não deve carregar o editor.

/** Situação conhecida de cada destino, pelo id. Id ausente: tratado como vivo. */
export const LinkStatesContext = createContext<ReadonlyMap<string, LinkState>>(new Map());

/** Link para um item, ou o texto riscado se o destino foi apagado. */
export function ItemLinkLabel({ id, label }: { id: string; label: string }) {
  const state = useContext(LinkStatesContext).get(id);
  const text = state?.title ?? label;
  if (state?.deleted) {
    return (
      <s className="item-link is-deleted" title={t.itemLinks.deleted}>
        {text}
      </s>
    );
  }
  // Sem o tipo (link recém-criado), /notes/:id redireciona para a página certa.
  return (
    <Link to={itemPath({ id, type: state?.type ?? 'note' })} className="item-link">
      {text}
    </Link>
  );
}
