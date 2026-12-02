import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { t } from '../lib/strings';
import { Button } from './Button';

export type ConfirmOptions = {
  title: string;
  message: ReactNode;
  confirmLabel: string;
};

/**
 * Modal de confirmação no estilo cartaz (substitui o window.confirm).
 * O foco começa em "Cancelar" para um Enter apressado não apagar nada;
 * Esc e clique fora cancelam. Ao fechar, o foco volta para quem abriu.
 */
function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onClose,
}: ConfirmOptions & { onClose: (ok: boolean) => void }) {
  const titleId = useId();
  const messageId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose(false);
    } else if (e.key === 'Tab') {
      // Só há dois botões: o Tab alterna entre eles sem sair do modal.
      e.preventDefault();
      const next = document.activeElement === cancelRef.current ? confirmRef : cancelRef;
      next.current?.focus();
    }
  };

  return createPortal(
    <div
      className="confirm-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose(false);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        onKeyDown={onKeyDown}
        className="confirm-panel poster-panel w-full max-w-md rounded-panel border-2 border-terracotta p-1.5"
      >
        <div className="rounded-panel border border-terracotta/60 px-6 py-5">
          <h2
            id={titleId}
            className="title-frame px-3 py-2 text-center font-topic text-3xl tracking-wide text-white uppercase"
          >
            {title}
          </h2>
          <div aria-hidden className="mx-auto my-3 flex items-center gap-2 text-terracotta">
            <span className="h-px flex-1 bg-terracotta/60" />
            <span className="text-xs">◆</span>
            <span className="h-px flex-1 bg-terracotta/60" />
          </div>
          <p id={messageId} className="text-center font-text break-words text-white/90">
            {message}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button ref={cancelRef} variant="ghost" onClick={() => onClose(false)}>
              {t.cancel}
            </Button>
            <Button ref={confirmRef} className="uppercase" onClick={() => onClose(true)}>
              {confirmLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * `const { confirm, dialog } = useConfirm()`: renderize `dialog` no componente
 * e use `if (await confirm({...}))` no lugar de `window.confirm`.
 */
export function useConfirm() {
  const [open, setOpen] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback((options: ConfirmOptions) => {
    resolver.current?.(false);
    setOpen(options);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  // Se o componente sair da tela com o modal aberto, conta como cancelado.
  useEffect(() => () => resolver.current?.(false), []);

  const close = (ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setOpen(null);
  };

  const dialog = open ? <ConfirmDialog {...open} onClose={close} /> : null;
  return { confirm, dialog };
}
