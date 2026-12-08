const BLOCK_TYPES = new Set([
  'paragraph',
  'heading',
  'blockquote',
  'codeBlock',
  'listItem',
  'taskItem',
  'bulletList',
  'orderedList',
  'taskList',
  'horizontalRule',
  'hardBreak',
  'tableRow',
  'tableCell',
  'tableHeader',
]);

/** Extrai o texto puro de um documento Tiptap/ProseMirror (para busca). */
export function extractText(doc: unknown): string {
  const parts: string[] = [];

  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return;
    const node = n as { type?: unknown; text?: unknown; content?: unknown; attrs?: { label?: unknown } };
    if (typeof node.text === 'string') parts.push(node.text);
    // Link [[...]]: o nome do destino entra na busca.
    if (node.type === 'itemLink' && typeof node.attrs?.label === 'string') parts.push(node.attrs.label);
    if (Array.isArray(node.content)) node.content.forEach(walk);
    if (typeof node.type === 'string' && BLOCK_TYPES.has(node.type)) parts.push('\n');
  };

  walk(doc);
  return parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Texto para a busca conforme o formato do conteúdo (nota/deck, checklist ou link). */
export function extractItemText(content: unknown): string {
  const c = content as { type?: unknown; entries?: unknown; url?: unknown; description?: unknown };
  if (c?.type === 'checklist' && Array.isArray(c.entries)) {
    return c.entries
      .map((e) => (e && typeof e === 'object' && typeof e.text === 'string' ? e.text : ''))
      .filter(Boolean)
      .join('\n');
  }
  if (c?.type === 'link') {
    return [c.url, c.description].filter((s): s is string => typeof s === 'string' && s !== '').join('\n');
  }
  return extractText(content);
}
