import { useId, useState, type ReactNode } from 'react';
import { t } from '../../lib/strings';

/**
 * Gráficos desenhados no próprio app (HTML/CSS, sem biblioteca), com uma cor só:
 * barras vermelhas, a do período atual em amarelo. Cada gráfico tem dica ao passar
 * o mouse ou tocar e uma tabela equivalente para quem não vê o gráfico.
 */

export type Bar = {
  key: string;
  value: number;
  /** Rótulo curto do eixo (data). */
  label: string;
  /** Nome na tabela ("08/12", "semana de 01/12"). */
  name: string;
  /** Texto da dica e da tabela. */
  tip: string;
};

/** "08/12" a partir de "2026-12-08". */
export const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

function Panel({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="ink-panel flex flex-col gap-3 p-4">
      <h2 id={id} className="font-sub text-lg font-semibold">
        {title}
      </h2>
      {hint && <p className="-mt-2 text-sm text-gray">{hint}</p>}
      {children}
    </section>
  );
}

export { Panel as ChartPanel };

function DataTable({ rows }: { rows: { key: string; label: string; value: number }[] }) {
  return (
    <details className="text-sm">
      <summary className="min-h-11 cursor-pointer py-2 text-gray hover:text-yellow">{t.stats.table}</summary>
      <div className="max-h-64 overflow-y-auto">
        <table className="w-full tabular-nums">
          <thead>
            <tr className="text-left text-gray">
              <th className="py-1 font-normal">{t.stats.date}</th>
              <th className="py-1 text-right font-normal">{t.stats.count}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-gray/20">
                <td className="py-1">{r.label}</td>
                <td className="py-1 text-right">{r.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Colunas a partir de uma linha de base; a última (período atual) em destaque. */
export function BarChart({
  bars,
  idle,
  highlight = 'last',
}: {
  bars: Bar[];
  idle: string;
  /** Qual barra é "hoje": a última (histórico) ou a primeira (previsão). */
  highlight?: 'first' | 'last';
}) {
  const current = highlight === 'first' ? 0 : bars.length - 1;
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...bars.map((b) => b.value));
  const first = bars[0];
  const last = bars.at(-1);

  return (
    <div className="flex flex-col gap-2">
      {/* Dica: a barra sob o cursor; sem cursor, o resumo. */}
      <p aria-hidden className="min-h-6 text-sm text-gray">
        {active !== null ? bars[active]?.tip : idle}
      </p>
      <div className="relative">
        {max > 0 && (
          <span aria-hidden className="absolute -top-1 right-0 text-xs text-gray tabular-nums">
            {t.stats.max(max)}
          </span>
        )}
        <div
          aria-hidden
          className="flex h-40 items-end gap-[2px] border-b border-gray/30 pt-4"
          onMouseLeave={() => setActive(null)}
        >
          {bars.map((b, i) => (
            <div
              key={b.key}
              data-testid="bar"
              className="flex h-full min-w-0 flex-1 items-end justify-center"
              onMouseEnter={() => setActive(i)}
              onTouchStart={() => setActive(i)}
            >
              <div
                className={`w-full max-w-6 rounded-t-[4px] ${i === current ? 'bg-yellow' : 'bg-red'} ${
                  active === i ? 'opacity-80' : ''
                }`}
                style={{ height: max === 0 ? 0 : `${(b.value / max) * 100}%` }}
              />
            </div>
          ))}
        </div>
        {first && last && (
          <div aria-hidden className="mt-1 flex justify-between text-xs text-gray">
            <span>{first.label}</span>
            <span>{last.label}</span>
          </div>
        )}
      </div>
      <DataTable rows={bars.map((b) => ({ key: b.key, label: b.name, value: b.value }))} />
    </div>
  );
}

/** Barras horizontais com o valor na ponta (cartões por estágio). */
export function HBars({ rows }: { rows: { key: string; label: string; value: number }[] }) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[7rem_1fr] items-center gap-2">
          <span className="text-sm">{r.label}</span>
          <span className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-3 rounded-r-[4px] bg-red"
              style={{ width: max === 0 ? 0 : `calc((100% - 3rem) * ${r.value / max})` }}
            />
            <span className="text-sm tabular-nums">{r.value}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const HEAT_LEVELS = 5;

/** Nível 0 a 4 de um dia, em relação ao dia mais cheio do ano. */
export function heatLevel(value: number, max: number) {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(HEAT_LEVELS - 1, Math.ceil((value / max) * (HEAT_LEVELS - 1)));
}

/** Calendário do ano: uma coluna por semana (segunda a domingo), cor pela quantidade. */
export function Heatmap({ days }: { days: { date: string; reviews: number }[] }) {
  const [active, setActive] = useState<string | null>(null);
  const max = Math.max(0, ...days.map((d) => d.reviews));
  const studied = days.filter((d) => d.reviews > 0).length;
  // Células vazias antes do primeiro dia, para ele cair na linha do dia da semana certo.
  const firstWeekday = days[0] ? (new Date(`${days[0].date}T00:00:00Z`).getUTCDay() + 6) % 7 : 0;
  const byDate = new Map(days.map((d) => [d.date, d.reviews]));

  return (
    <div className="flex flex-col gap-2">
      <p className="min-h-6 text-sm text-gray">
        {active
          ? t.stats.dayTip(shortDate(active), byDate.get(active) ?? 0, null)
          : t.stats.calendarSummary(studied)}
      </p>
      {/* Rola para o fim (hoje) no celular. */}
      <div
        className="overflow-x-auto pb-1"
        dir="rtl"
        onMouseLeave={() => setActive(null)}
      >
        <div
          role="img"
          aria-label={t.stats.calendarSummary(studied)}
          dir="ltr"
          className="grid w-max grid-flow-col grid-rows-7 gap-[2px]"
        >
          {Array.from({ length: firstWeekday }, (_, i) => (
            <span key={`pad-${i}`} className="size-[11px]" />
          ))}
          {days.map((d) => (
            <span
              key={d.date}
              data-level={heatLevel(d.reviews, max)}
              className={`heat-cell size-[11px] rounded-[2px] heat-${heatLevel(d.reviews, max)}`}
              onMouseEnter={() => setActive(d.date)}
              onTouchStart={() => setActive(d.date)}
            />
          ))}
        </div>
      </div>
      <div aria-hidden className="flex items-center justify-end gap-1 text-xs text-gray">
        <span className="mr-1">{t.stats.less}</span>
        {Array.from({ length: HEAT_LEVELS }, (_, i) => (
          <span key={i} className={`size-[11px] rounded-[2px] heat-${i}`} />
        ))}
        <span className="ml-1">{t.stats.more}</span>
      </div>
    </div>
  );
}
