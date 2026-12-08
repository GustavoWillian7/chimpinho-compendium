import { useQueryClient } from '@tanstack/react-query';
import { EditorContent, useEditor, type Editor, type JSONContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../../components/Button';
import { useConfirm } from '../../components/ConfirmDialog';
import { itemPath } from '../../lib/paths';
import { t } from '../../lib/strings';
import { restoreVersion, updateNote, type Note } from './api';
import { clearDraft, loadDraft, saveDraft } from './drafts';
import { FavoriteButton } from '../tags/FavoriteButton';
import { TagEditor } from '../tags/TagEditor';
import { useItemFavorite } from '../tags/useTags';
import { notesKey, useNote, useNoteMutations } from './useNotes';
import { VersionHistory } from './VersionHistory';
import type { LinkedItem, LinkState } from '../item-links/api';
import { Backlinks } from '../item-links/Backlinks';
import { LinkStatesContext } from '../item-links/ItemLinkLabel';
import { ItemLink, type LinkTrigger } from '../item-links/ItemLinkNode';
import { LinkPicker } from '../item-links/LinkPicker';
import { useOffline } from '../../lib/offline/sync';

type Status = 'saved' | 'dirty' | 'saving' | 'error';
type Patch = { title?: string; content?: JSONContent };

const SAVE_DELAY_MS = 800;

function ToolbarButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`min-h-11 min-w-11 rounded-panel px-2 font-sub font-semibold ${
        active ? 'bg-red text-white' : 'text-gray hover:text-white'
      }`}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const chain = () => editor.chain().focus();
  return (
    <div
      role="toolbar"
      aria-label={t.notes.toolbar}
      className="flex flex-wrap gap-1 border-b border-gray/30 pb-2"
    >
      <ToolbarButton
        label={t.notes.bold}
        active={editor.isActive('bold')}
        onClick={() => chain().toggleBold().run()}
      >
        B
      </ToolbarButton>
      <ToolbarButton
        label={t.notes.italic}
        active={editor.isActive('italic')}
        onClick={() => chain().toggleItalic().run()}
      >
        I
      </ToolbarButton>
      <ToolbarButton
        label={t.notes.heading2}
        active={editor.isActive('heading', { level: 2 })}
        onClick={() => chain().toggleHeading({ level: 2 }).run()}
      >
        H2
      </ToolbarButton>
      <ToolbarButton
        label={t.notes.heading3}
        active={editor.isActive('heading', { level: 3 })}
        onClick={() => chain().toggleHeading({ level: 3 }).run()}
      >
        H3
      </ToolbarButton>
      <ToolbarButton
        label={t.notes.bullets}
        active={editor.isActive('bulletList')}
        onClick={() => chain().toggleBulletList().run()}
      >
        •
      </ToolbarButton>
      <ToolbarButton
        label={t.notes.numbered}
        active={editor.isActive('orderedList')}
        onClick={() => chain().toggleOrderedList().run()}
      >
        1.
      </ToolbarButton>
      <ToolbarButton
        label={t.notes.quote}
        active={editor.isActive('blockquote')}
        onClick={() => chain().toggleBlockquote().run()}
      >
        “
      </ToolbarButton>
    </div>
  );
}

function NoteEditor({ note }: { note: Note }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const m = useNoteMutations(note.nodeId);
  const favorite = useItemFavorite(note.id);
  const { confirm, dialog } = useConfirm();
  // Rascunho que não chegou ao servidor (sessão expirada, falha de rede):
  // tem prioridade sobre a versão buscada e é reenviado ao abrir.
  const [draft] = useState(() => loadDraft(note.id));
  const [title, setTitle] = useState(draft?.title ?? note.title);
  const [status, setStatus] = useState<Status>(draft ? 'dirty' : 'saved');
  const pending = useRef<Patch>(draft ?? {});
  const timer = useRef<number | undefined>(undefined);
  const [history, setHistory] = useState(false);

  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const patch = pending.current;
    if (Object.keys(patch).length === 0) return;
    pending.current = {};
    setStatus('saving');
    try {
      await updateNote(note.id, patch);
      if (Object.keys(pending.current).length === 0) {
        clearDraft(note.id);
        setStatus('saved');
      }
      void qc.invalidateQueries({ queryKey: notesKey(note.nodeId) });
    } catch {
      pending.current = { ...patch, ...pending.current };
      saveDraft(note.id, pending.current);
      setStatus('error');
    }
  }, [note.id, note.nodeId, qc]);

  const schedule = useCallback(
    (patch: Patch) => {
      pending.current = { ...pending.current, ...patch };
      saveDraft(note.id, pending.current);
      setStatus('dirty');
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush, note.id],
  );

  // Ao abrir com rascunho, reenvia já; ao sair da página, grava o pendente.
  useEffect(() => {
    if (Object.keys(pending.current).length > 0) {
      timer.current = window.setTimeout(() => void flush(), 0);
    }
    return () => void flush();
  }, [flush]);

  // Link [[...]]: onde o seletor abriu e a situação conhecida de cada destino.
  const [picker, setPicker] = useState<LinkTrigger | null>(null);
  const [linkStates, setLinkStates] = useState<ReadonlyMap<string, LinkState>>(
    () => new Map((note.links ?? []).map((l) => [l.id, l])),
  );

  const editor = useEditor({
    extensions: [StarterKit, ItemLink.configure({ onTrigger: setPicker })],
    content: draft?.content ?? note.content,
    editorProps: {
      attributes: { 'aria-label': t.notes.editor, role: 'textbox', 'aria-multiline': 'true' },
    },
    onUpdate: ({ editor: ed }) => schedule({ content: ed.getJSON() }),
  });

  // Sem conexão: só leitura (a edição volta sozinha quando a conexão voltar).
  const offline = useOffline();
  useEffect(() => {
    // false: sem evento de "update", que seria salvo como edição.
    if (editor && editor.isEditable === offline) editor.setEditable(!offline, false);
  }, [editor, offline]);

  const onTitle = (value: string) => {
    setTitle(value);
    // O backend exige título com 1+ caracteres: título vazio não é enviado.
    if (value.trim()) schedule({ title: value.trim() });
  };

  const remove = async () => {
    if (!(await confirm(t.notes.confirmDelete(title)))) return;
    pending.current = {};
    clearDraft(note.id);
    window.clearTimeout(timer.current);
    m.remove.mutate(note.id, { onSuccess: () => navigate(`/topics/${note.nodeId}`) });
  };

  const restore = async (versionId: string) => {
    // Grava o que falta antes, para essa edição também virar versão.
    await flush();
    if (Object.keys(pending.current).length > 0) throw new Error('unsaved');
    const restored = await restoreVersion(note.id, versionId);
    editor?.commands.setContent(restored.content, { emitUpdate: false });
    setTitle(restored.title);
    void qc.invalidateQueries({ queryKey: notesKey(note.nodeId) });
  };

  // O documento não muda com o seletor aberto, mas a posição é limitada por garantia.
  const pickerPos = () => Math.min(picker?.pos ?? 0, editor?.state.doc.content.size ?? 0);

  const pickLink = (target: LinkedItem) => {
    if (!editor || !picker) return;
    setLinkStates((prev) =>
      new Map(prev).set(target.id, { id: target.id, title: target.title, type: target.type, deleted: false }),
    );
    editor
      .chain()
      .focus()
      .insertContentAt(pickerPos(), [
        { type: 'itemLink', attrs: { id: target.id, label: target.title } },
        { type: 'text', text: ' ' },
      ])
      .run();
    setPicker(null);
  };

  // Cancelar devolve os colchetes digitados.
  const cancelLink = (refocus: boolean) => {
    if (editor && picker) {
      const chain = editor.chain();
      (refocus ? chain.focus() : chain).insertContentAt(pickerPos(), '[[').run();
    }
    setPicker(null);
  };

  // Grava o pendente antes: o diário busca a nota de novo no servidor.
  const openDiary = async () => {
    await flush();
    navigate(`/topics/${note.nodeId}/diary?note=${note.id}`);
  };

  const statusText = {
    saved: t.notes.saved,
    saving: t.notes.saving,
    dirty: t.notes.dirty,
    error: t.notes.saveError,
  }[status];

  return (
    <section className="flex flex-col gap-4">
      {dialog}
      <Link to={`/topics/${note.nodeId}`} className="min-h-11 py-2 text-gray hover:text-yellow">
        ← {t.notes.back}
      </Link>
      <div className="flex items-center gap-2">
        <input
          aria-label={t.notes.noteTitle}
          value={title}
          readOnly={offline}
          maxLength={255}
          onChange={(e) => onTitle(e.target.value)}
          className="min-h-11 min-w-0 flex-1 border-b border-gray/40 bg-transparent font-topic text-3xl tracking-wide uppercase focus:border-yellow"
        />
        <FavoriteButton
          favorite={note.favorite}
          title={title}
          onChange={(v) => favorite.mutateAsync(v)}
        />
      </div>
      <TagEditor itemId={note.id} tags={note.tags} />
      {editor && !offline && <Toolbar editor={editor} />}
      {picker && (
        <LinkPicker
          anchor={picker.anchor}
          excludeId={note.id}
          onPick={pickLink}
          onCancel={cancelLink}
        />
      )}
      <LinkStatesContext.Provider value={linkStates}>
        <EditorContent editor={editor} className="note-editor font-text" />
      </LinkStatesContext.Provider>
      <div className="flex items-center justify-between gap-2">
        <p role="status" className={status === 'error' ? 'text-yellow' : 'text-gray'}>
          {statusText}
        </p>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => void openDiary()}>
            {t.diary.short}
          </Button>
          <Button
            variant="ghost"
            aria-expanded={history}
            disabled={offline}
            onClick={() => setHistory(!history)}
          >
            {t.history.title}
          </Button>
          <Button variant="ghost" disabled={offline} onClick={() => void remove()}>
            {t.notes.delete}
          </Button>
        </div>
      </div>
      {history && (
        <VersionHistory noteId={note.id} disabled={status === 'saving'} onRestore={restore} />
      )}
      <Backlinks itemId={note.id} />
    </section>
  );
}

export function NotePage() {
  const { id = '' } = useParams();
  const note = useNote(id);
  if (note.isPending) return <p className="text-gray">{t.loading}</p>;
  if (note.isError) return <p className="text-gray">{t.notes.notFound}</p>;
  if (note.data.type !== 'note') return <Navigate to={itemPath(note.data)} replace />;
  return <NoteEditor key={note.data.id} note={note.data} />;
}
