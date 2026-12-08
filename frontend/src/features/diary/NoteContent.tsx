import type { JSONContent } from '@tiptap/react';
import { useMemo, type ReactNode } from 'react';
import { safeHref } from '../../lib/url';
import type { LinkState } from '../item-links/api';
import { ItemLinkLabel, LinkStatesContext } from '../item-links/ItemLinkLabel';

/**
 * Conteúdo de nota (JSON do Tiptap) em elementos React, só para leitura.
 * Não usa innerHTML nem carrega o Tiptap. Tipos desconhecidos mostram só os filhos.
 */
export function NoteContent({ content, links }: { content: JSONContent | undefined; links?: LinkState[] }) {
  const states = useMemo(() => new Map((links ?? []).map((l) => [l.id, l])), [links]);
  return <LinkStatesContext.Provider value={states}>{children(content)}</LinkStatesContext.Provider>;
}

function children(node: JSONContent | undefined): ReactNode[] {
  return (node?.content ?? []).map((child, i) => renderNode(child, i));
}

function renderText(node: JSONContent, key: number): ReactNode {
  let el: ReactNode = node.text ?? '';
  for (const mark of node.marks ?? []) {
    if (mark.type === 'bold') el = <strong>{el}</strong>;
    else if (mark.type === 'italic') el = <em>{el}</em>;
    else if (mark.type === 'strike') el = <s>{el}</s>;
    else if (mark.type === 'underline') el = <u>{el}</u>;
    else if (mark.type === 'code') el = <code>{el}</code>;
    else if (mark.type === 'link') {
      const href = safeHref(String(mark.attrs?.href ?? ''));
      if (href)
        el = (
          <a href={href} target="_blank" rel="noopener noreferrer">
            {el}
          </a>
        );
    }
  }
  return <span key={key}>{el}</span>;
}

function renderNode(node: JSONContent, key: number): ReactNode {
  const kids = children(node);
  switch (node.type) {
    case 'text':
      return renderText(node, key);
    case 'paragraph':
      return <p key={key}>{kids}</p>;
    case 'heading': {
      // O título da entrada é h2; os títulos da nota descem um nível.
      const level = Math.min(Math.max(Number(node.attrs?.level ?? 2), 1) + 1, 6);
      const Tag = `h${level}` as 'h3';
      return <Tag key={key}>{kids}</Tag>;
    }
    case 'bulletList':
      return <ul key={key}>{kids}</ul>;
    case 'orderedList':
      return (
        <ol key={key} start={Number(node.attrs?.start ?? 1)}>
          {kids}
        </ol>
      );
    case 'listItem':
      return <li key={key}>{kids}</li>;
    case 'blockquote':
      return <blockquote key={key}>{kids}</blockquote>;
    case 'codeBlock':
      return (
        <pre key={key}>
          <code>{kids}</code>
        </pre>
      );
    case 'hardBreak':
      return <br key={key} />;
    case 'itemLink':
      return <ItemLinkLabel key={key} id={String(node.attrs?.id ?? '')} label={String(node.attrs?.label ?? '')} />;
    case 'horizontalRule':
      return <hr key={key} />;
    default:
      return <span key={key}>{kids}</span>;
  }
}

/** A nota tem algum texto? Nota vazia vira entrada só com título. */
export function hasText(node: JSONContent | undefined): boolean {
  if (!node) return false;
  if (node.text?.trim()) return true;
  return (node.content ?? []).some(hasText);
}
