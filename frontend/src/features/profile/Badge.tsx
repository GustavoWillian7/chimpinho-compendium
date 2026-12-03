import type { Achievement } from './api';

const SYMBOL: Record<Achievement['metric'] | 'custom', string> = {
  cards: 'M39 30h24v32H39zM39 36h-6v30h22v-4',
  checklists: 'M34 44l11 11 21-23',
  xp: 'M50 26l6 13 15 2-11 10 3 15-13-8-13 8 3-15-11-10 15-2z',
  days: 'M50 28a18 18 0 100 36 18 18 0 000-36zM50 20v6M50 66v6M24 46h6M70 46h6',
  custom: 'M36 66V28M36 30h30l-8 10 8 10H36',
};

const ROMAN = ['I', 'II', 'III', 'IV'];

/** Emblema em escudo: o símbolo diz o que conta, o número romano diz o degrau. */
export function Badge({ metric, tier }: { metric: keyof typeof SYMBOL; tier?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" className="size-full">
      <path fill="currentColor" d="M14 14Q50 0 86 14Q90 62 50 98Q10 62 14 14Z" />
      <path
        d={SYMBOL[metric]}
        fill="none"
        stroke="var(--color-black)"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      {tier && (
        <text
          x="50"
          y="84"
          textAnchor="middle"
          fontSize="14"
          fontWeight="bold"
          fill="var(--color-black)"
        >
          {ROMAN[tier - 1]}
        </text>
      )}
    </svg>
  );
}
