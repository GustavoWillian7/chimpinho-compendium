import type { JSONContent } from '@tiptap/react';

// Alterações da nota ainda não confirmadas pelo servidor. Ficam no
// sessionStorage (só esta aba, some ao fechá-la) para sobreviver a um 401,
// a uma falha de rede seguida de saída da página ou a um recarregamento.
export type Draft = { title?: string; content?: JSONContent };

const PREFIX = 'cc:draft:';

export function loadDraft(noteId: string): Draft | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + noteId);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

export function saveDraft(noteId: string, draft: Draft) {
  try {
    sessionStorage.setItem(PREFIX + noteId, JSON.stringify(draft));
  } catch {
    // Cota cheia ou storage indisponível: segue só com o estado em memória.
  }
}

export function clearDraft(noteId: string) {
  try {
    sessionStorage.removeItem(PREFIX + noteId);
  } catch {
    // idem
  }
}
