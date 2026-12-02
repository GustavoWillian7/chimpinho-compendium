/** Emblema próprio do app: rosa dos ventos dentro de um medalhão serrilhado. */
export function Emblem({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" fill="none" stroke="currentColor" className={className}>
      <circle cx="50" cy="50" r="46" strokeWidth="3" />
      <circle cx="50" cy="50" r="40" strokeWidth="5" strokeDasharray="1.5 3" />
      <circle cx="50" cy="50" r="33" strokeWidth="1.5" />
      <path fill="currentColor" stroke="none" d="M50 14l7 29 29 7-29 7-7 29-7-29-29-7 29-7z" />
      <path strokeWidth="2.5" d="M28 28l44 44M72 28L28 72" />
      <circle cx="50" cy="50" r="5" fill="var(--color-red)" stroke="none" />
    </svg>
  );
}
