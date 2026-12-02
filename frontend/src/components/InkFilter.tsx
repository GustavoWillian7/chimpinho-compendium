/** Filtro SVG que deixa irregulares as bordas de `.ink-panel`. Montado uma vez. */
export function InkFilter() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute">
      <filter id="ink-edge" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" seed="7" />
        <feDisplacementMap in="SourceGraphic" scale="9" />
      </filter>
    </svg>
  );
}
