/**
 * Leitura de cartões em texto, feita no navegador. Dois formatos:
 * - anotações `P: pergunta` / `R: resposta` (aceita `;` no lugar de `:`,
 *   respostas em várias linhas e um título solto antes da primeira pergunta);
 * - "Notas em texto simples" exportadas do Anki: campos separados por tab
 *   (ou pelo `#separator:` do cabeçalho), com ou sem HTML.
 */

export type ParsedCard = { front: string; back: string };
export type ParseResult = {
  format: 'qa' | 'anki' | 'unknown';
  cards: ParsedCard[];
  /** Trechos que não viraram cartão, com a linha de onde vieram. */
  problems: { line: number; text: string }[];
};

const MAX_SIDE = 10_000;
const QUESTION = /^\s*P\s*[:;]\s?(.*)$/i;
const ANSWER = /^\s*R\s*[:;]\s?(.*)$/i;

const tidy = (s: string) => s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

function parseQa(lines: string[]): ParseResult {
  const cards: ParsedCard[] = [];
  const problems: ParseResult['problems'] = [];
  let current: { line: number; front: string; back: string | null } | null = null;

  const close = () => {
    if (!current) return;
    const front = tidy(current.front);
    const back = tidy(current.back ?? '');
    if (front && back) cards.push({ front, back });
    else problems.push({ line: current.line, text: front || back || '(vazio)' });
    current = null;
  };

  lines.forEach((raw, i) => {
    const q = QUESTION.exec(raw);
    const a = q ? null : ANSWER.exec(raw);
    if (q) {
      close();
      current = { line: i + 1, front: q[1] ?? '', back: null };
    } else if (a) {
      if (current && current.back === null) current.back = a[1] ?? '';
      else {
        // Resposta sem pergunta antes (ou segunda resposta seguida).
        close();
        problems.push({ line: i + 1, text: (a[1] ?? '').trim() || '(vazio)' });
      }
    } else if (current && raw.trim()) {
      // Continuação da pergunta ou da resposta. Antes da 1ª pergunta: título, ignorado.
      if (current.back === null) current.front += `\n${raw}`;
      else current.back += `\n${raw}`;
    }
  });
  close();
  return { format: 'qa', cards, problems };
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** HTML simples do Anki para texto: quebras viram linhas, o resto das tags some. */
export function htmlToText(html: string) {
  return tidy(
    html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(div|p|li)>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, code: string) => {
        if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? m;
        const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) ? String.fromCodePoint(n) : m;
      }),
  );
}

const SEPARATORS: Record<string, string> = {
  tab: '\t',
  comma: ',',
  semicolon: ';',
  pipe: '|',
  space: ' ',
  colon: ':',
};

/** Registros no estilo CSV: campo entre aspas pode ter separador e quebra de linha. */
function records(text: string, sep: string, firstLine: number) {
  const out: { line: number; fields: string[] }[] = [];
  let fields: string[] = [];
  let field = '';
  let quoted = false;
  let line = firstLine;
  let start = firstLine;
  let atFieldStart = true;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else {
        if (ch === '\n') line++;
        field += ch;
      }
    } else if (ch === '"' && atFieldStart) {
      quoted = true;
      atFieldStart = false;
    } else if (ch === sep) {
      fields.push(field);
      field = '';
      atFieldStart = true;
    } else if (ch === '\n') {
      fields.push(field);
      if (fields.some((f) => f.trim())) out.push({ line: start, fields });
      fields = [];
      field = '';
      atFieldStart = true;
      line++;
      start = line;
    } else {
      field += ch;
      atFieldStart = false;
    }
  }
  fields.push(field);
  if (fields.some((f) => f.trim())) out.push({ line: start, fields });
  return out;
}

function parseAnki(lines: string[]): ParseResult {
  let sep = '\t';
  let html = false;
  const skip = new Set<number>();
  let body = 0;
  for (; body < lines.length; body++) {
    const header = /^#([a-z ]+):(.*)$/i.exec(lines[body]!);
    if (!header) break;
    const key = header[1]!.trim().toLowerCase();
    const value = header[2]!.trim();
    if (key === 'separator') sep = SEPARATORS[value.toLowerCase()] ?? (value[0] || '\t');
    else if (key === 'html') html = value.toLowerCase() === 'true';
    else if (key.endsWith(' column')) skip.add(Number(value) - 1);
  }

  const cards: ParsedCard[] = [];
  const problems: ParseResult['problems'] = [];
  for (const rec of records(lines.slice(body).join('\n'), sep, body + 1)) {
    const fields = rec.fields
      .filter((_, i) => !skip.has(i))
      .map((f) => (html ? htmlToText(f) : tidy(f)));
    const [front = '', back = ''] = fields;
    if (front && back) cards.push({ front, back });
    else problems.push({ line: rec.line, text: front || back || '(vazio)' });
  }
  return { format: 'anki', cards, problems };
}

export function parseCardText(text: string): ParseResult {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  let result: ParseResult;
  if (lines.some((l) => QUESTION.test(l))) result = parseQa(lines);
  else if (lines.some((l) => /^#separator:/i.test(l) || l.includes('\t'))) result = parseAnki(lines);
  else return { format: 'unknown', cards: [], problems: [] };

  // Lado grande demais não passa no servidor: vira problema aqui, com aviso.
  const ok: ParsedCard[] = [];
  for (const c of result.cards) {
    if (c.front.length > MAX_SIDE || c.back.length > MAX_SIDE) {
      result.problems.push({ line: 0, text: `${c.front.slice(0, 60)}… (texto grande demais)` });
    } else ok.push(c);
  }
  return { ...result, cards: ok };
}

// ---- Arquivos → grupos (tópicos + deck) ----

export type SourceFile = { path: string; text: string };
export type ImportGroup = { topics: string[]; deck: string; cards: ParsedCard[]; files: string[] };
export type FileReport = { path: string; format: ParseResult['format']; cards: number; problems: ParseResult['problems'] };

const TEXT_FILE = /\.(txt|tsv|csv)$/i;
export const isCardFile = (path: string) => TEXT_FILE.test(path);
const baseName = (path: string) => path.split('/').pop()!.replace(/\.[^.]+$/, '');
const naturalSort = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { numeric: true });

/**
 * Pasta escolhida: cada pasta vira um tópico (dentro dos tópicos das pastas de
 * cima) com um deck do mesmo nome juntando os arquivos dela.
 * Arquivos soltos: cada um vira um deck com o nome do arquivo.
 */
export function groupFiles(files: SourceFile[]) {
  const groups = new Map<string, ImportGroup>();
  const reports: FileReport[] = [];
  for (const file of [...files].sort((a, b) => naturalSort(a.path, b.path))) {
    const parsed = parseCardText(file.text);
    reports.push({ path: file.path, format: parsed.format, cards: parsed.cards.length, problems: parsed.problems });
    if (parsed.cards.length === 0) continue;
    const dirs = file.path.split('/').slice(0, -1).map((d) => d.trim()).filter(Boolean);
    const topics = dirs;
    const deck = dirs[dirs.length - 1] ?? baseName(file.path);
    const key = [...topics, deck].join('/').toLowerCase();
    const group = groups.get(key) ?? { topics, deck, cards: [], files: [] };
    group.cards.push(...parsed.cards);
    group.files.push(file.path);
    groups.set(key, group);
  }
  return { groups: [...groups.values()], reports };
}
