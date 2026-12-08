import {
  InputRule,
  mergeAttributes,
  Node,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from '@tiptap/react';
import { ItemLinkLabel } from './ItemLinkLabel';

function ItemLinkView({ node }: NodeViewProps) {
  return (
    <NodeViewWrapper as="span" className="item-link-wrap" contentEditable={false}>
      <ItemLinkLabel id={String(node.attrs.id)} label={String(node.attrs.label ?? '')} />
    </NodeViewWrapper>
  );
}

export type LinkTrigger = {
  /** Onde estavam os colchetes (já removidos): o link entra aqui. */
  pos: number;
  /** Canto inferior esquerdo do cursor na tela; null se não deu para medir. */
  anchor: { top: number; left: number } | null;
};

export type ItemLinkOptions = {
  /** Chamado ao digitar `[[`. */
  onTrigger: (trigger: LinkTrigger) => void;
};

/**
 * Nó `itemLink` do Tiptap: cita outro item pelo id (renomear o destino não quebra o link).
 * `label` guarda o título na hora de ligar, para a busca e a exportação.
 */
export const ItemLink = Node.create<ItemLinkOptions>({
  name: 'itemLink',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return { onTrigger: () => {} };
  },

  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (el) => el.getAttribute('data-item-link'),
        renderHTML: (attrs) => ({ 'data-item-link': attrs.id }),
      },
      label: {
        default: '',
        parseHTML: (el) => el.textContent ?? '',
        renderHTML: () => ({}),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-item-link]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes, { class: 'item-link' }), String(node.attrs.label)];
  },

  renderText({ node }) {
    return `[[${String(node.attrs.label)}]]`;
  },

  addNodeView() {
    return ReactNodeViewRenderer(ItemLinkView);
  },

  addInputRules() {
    return [
      new InputRule({
        find: /\[\[$/,
        handler: ({ state, range }) => {
          state.tr.delete(range.from, range.to);
          // Depois do dispatch, para medir o cursor no documento já sem os colchetes.
          queueMicrotask(() => {
            let anchor: LinkTrigger['anchor'] = null;
            try {
              const c = this.editor.view.coordsAtPos(range.from);
              anchor = { top: c.bottom, left: c.left };
            } catch {
              // Sem layout (testes) o seletor abre na posição padrão.
            }
            this.options.onTrigger({ pos: range.from, anchor });
          });
        },
      }),
    ];
  },
});
