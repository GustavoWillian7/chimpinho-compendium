/** Ícones próprios, em traço de gravura. Decorativos: o nome acessível fica no botão. */
const paths = {
  plus: 'M12 4v16M4 12h16',
  edit: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  close: 'M5 5l14 14M19 5L5 19',
  move: 'M4 8h15l-4-4M20 16H5l4 4',
  up: 'M12 20V5M6 11l6-6 6 6',
  down: 'M12 4v15M6 13l6 6 6-6',
  star: 'M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3-5.6-3.1-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z',
  note: 'M6 3h9l4 4v14H6zM15 3v4h4M9 11h7M9 15h7',
  cards: 'M8 7h12v14H8zM16 7V3H4v14h4',
  checklist: 'M4 4h16v16H4zM8 12l3 3 5-6',
  link: 'M7 17L18 6M9 6h9v9',
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, filled = false }: { name: IconName; filled?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="square"
      className="inline-block size-[1.1em] shrink-0 align-[-0.15em]"
    >
      <path d={paths[name]} />
    </svg>
  );
}
