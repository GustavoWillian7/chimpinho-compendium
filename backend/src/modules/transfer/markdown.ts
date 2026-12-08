/** Documento Tiptap (StarterKit) para Markdown. Nó desconhecido vira o texto dos filhos. */

interface PmNode {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type?: string; attrs?: Record<string, unknown> }[];
  content?: PmNode[];
}

const escapeText = (s: string) => s.replace(/[\\`*_[\]<>]/g, '\\$&');

function inline(node: PmNode): string {
  if (node.type === 'hardBreak') return '\\\n';
  // Link [[...]] no formato de wiki (Obsidian e afins).
  if (node.type === 'itemLink') {
    const label = typeof node.attrs?.label === 'string' ? node.attrs.label : '';
    return `[[${label.replace(/[[\]|\s]+/g, ' ').trim()}]]`;
  }
  if (typeof node.text !== 'string') return (node.content ?? []).map(inline).join('');
  const marks = node.marks ?? [];
  const has = (type: string) => marks.some((m) => m.type === type);
  let out = has('code') ? `\`${node.text}\`` : escapeText(node.text);
  if (has('bold')) out = `**${out}**`;
  if (has('italic')) out = `*${out}*`;
  if (has('strike')) out = `~~${out}~~`;
  const href = marks.find((m) => m.type === 'link')?.attrs?.href;
  if (typeof href === 'string') out = `[${out}](${href.replace(/[()\s]/g, encodeURIComponent)})`;
  return out;
}

const indent = (text: string, first: string) =>
  text
    .split('\n')
    .map((line, i) => (i === 0 ? first + line : line && ' '.repeat(first.length) + line))
    .join('\n');

/** `#`, `-`, `1.` no começo de um parágrafo não podem virar título ou lista. */
const escapeStart = (s: string) => s.replace(/^(\s*)(#|-|\+)/, '$1\\$2').replace(/^(\d+)\./, '$1\\.');

function block(node: PmNode): string {
  const children = node.content ?? [];
  switch (node.type) {
    case 'paragraph':
      return escapeStart(children.map(inline).join(''));
    case 'heading': {
      const level = Math.min(6, Math.max(1, Number(node.attrs?.level) || 1));
      return `${'#'.repeat(level)} ${children.map(inline).join('')}`;
    }
    case 'bulletList':
      return children.map((li) => indent(blocks(li.content ?? []), '- ')).join('\n');
    case 'orderedList': {
      const start = Number(node.attrs?.start) || 1;
      return children.map((li, i) => indent(blocks(li.content ?? []), `${start + i}. `)).join('\n');
    }
    case 'blockquote':
      return blocks(children)
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
        .join('\n');
    case 'codeBlock':
      return `\`\`\`\n${children.map((c) => c.text ?? '').join('')}\n\`\`\``;
    case 'horizontalRule':
      return '---';
    default:
      return inline(node);
  }
}

function blocks(nodes: PmNode[]): string {
  return nodes.map(block).join('\n\n');
}

export function docToMarkdown(doc: unknown): string {
  return blocks((doc as PmNode)?.content ?? []).trim();
}
