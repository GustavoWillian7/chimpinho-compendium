import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../../lib/strings';

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** Tela cheia de capítulo, uma por patente. Fecha no botão ou com Esc. */
export function Chapter({ rankIndex, onClose }: { rankIndex: number; onClose: () => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const index = Math.min(rankIndex, t.profile.ranks.length - 1);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    button.current?.focus();
    return () => opener?.focus?.();
  }, []);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="chapter-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        // Só há um botão: o Tab não sai da tela.
        if (e.key === 'Tab') e.preventDefault();
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-black p-4 text-center"
    >
      <h2 id="chapter-title" className="flex flex-col gap-6">
        <span className="font-sub text-xl tracking-[0.5em] uppercase">
          {t.profile.chapter(NUMERALS[index]!)}
        </span>
        <span className="border-b-2 border-white/70 px-4 pb-3 font-script text-5xl md:text-7xl">
          {t.profile.ranks[index]}
        </span>
      </h2>
      <button
        ref={button}
        type="button"
        onClick={onClose}
        className="absolute bottom-10 min-h-11 px-4 font-sub font-semibold uppercase hover:text-yellow"
      >
        {t.profile.continue}
      </button>
    </div>,
    document.body,
  );
}
