import { Link } from 'react-router-dom';
import { t } from '../../lib/strings';
import { useSummary } from './useDecks';

/** "Cartas para hoje" na tela inicial; some quando não há nada pendente. */
export function TodayPanel() {
  const summary = useSummary();
  const data = summary.data;
  if (!data || data.total === 0) return null;

  return (
    <aside className="flex items-center justify-between gap-4 rounded-panel border border-gray/30 bg-panel p-4">
      <div>
        <h2 className="text-sm text-gray">{t.today.title}</h2>
        <p className="font-topic text-3xl text-yellow">{data.total}</p>
        <p className="text-sm text-gray">{t.today.decks(data.decks.length)}</p>
      </div>
      <Link
        to="/review"
        className="flex min-h-11 items-center rounded-panel bg-red px-4 font-sub font-semibold text-white hover:bg-terracotta"
      >
        {t.today.reviewAll}
      </Link>
    </aside>
  );
}
