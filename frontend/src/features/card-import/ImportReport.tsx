import { t } from '../../lib/strings';
import { isCardFile, type FileReport, type SourceFile } from './parse';

const MAX_SHOWN = 10;

/** Lê os arquivos escolhidos. Os que não são texto ficam de fora, listados. */
export async function readFiles(list: FileList | File[]) {
  const sources: SourceFile[] = [];
  const ignored: string[] = [];
  for (const file of Array.from(list)) {
    const path = file.webkitRelativePath || file.name;
    if (isCardFile(path)) sources.push({ path, text: await file.text() });
    else ignored.push(path);
  }
  return { sources, ignored };
}

function List({ title, lines }: { title: string; lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <div className="text-sm text-gray">
      <p>{title}</p>
      <ul className="ml-4 list-disc break-words">
        {lines.slice(0, MAX_SHOWN).map((l, i) => (
          <li key={i}>{l}</li>
        ))}
        {lines.length > MAX_SHOWN && <li>…</li>}
      </ul>
    </div>
  );
}

/** O que não entrou: arquivos ignorados, sem cartões e trechos com problema. */
export function ImportReport({ reports, ignored }: { reports: FileReport[]; ignored: string[] }) {
  const unreadable = reports.filter((r) => r.cards === 0 && r.problems.length === 0).map((r) => r.path);
  const problems = reports.flatMap((r) =>
    r.problems.map((p) => `${t.cardImport.line(r.path, p.line)}: ${p.text.slice(0, 80)}`),
  );
  return (
    <>
      <List title={t.cardImport.problems(problems.length)} lines={problems} />
      <List title={t.cardImport.unreadable(unreadable.length)} lines={unreadable} />
      <List title={t.cardImport.ignored(ignored.length)} lines={ignored} />
    </>
  );
}
