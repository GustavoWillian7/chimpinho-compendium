import { Icon } from '../../components/Icon';
import { Link } from 'react-router-dom';
import { itemKind, itemPath } from '../../lib/paths';
import { t } from '../../lib/strings';
import { useFavorites } from './useTags';

/** Atalhos para favoritos na tela inicial; some quando não há nenhum. */
export function FavoritesPanel() {
  const favorites = useFavorites();
  const data = favorites.data;
  if (!data || data.nodes.length + data.items.length === 0) return null;

  const links = [
    ...data.nodes.map((n) => ({
      key: n.id,
      to: `/topics/${n.id}`,
      title: n.title,
      kind: t.tags.topic,
    })),
    ...data.items.map((i) => ({
      key: i.id,
      to: itemPath(i),
      title: i.title,
      kind: itemKind(i.type),
    })),
  ];

  return (
    <nav aria-label={t.tags.favorites} className="ink-panel flex flex-col gap-2 p-4">
      <h2 className="text-sm text-gray">
        <Icon name="star" filled /> {t.tags.favorites}
      </h2>
      <ul className="flex flex-wrap gap-2">
        {links.map((l) => (
          <li key={l.key}>
            <Link
              to={l.to}
              className="flex min-h-11 items-center gap-2 bg-row px-3 font-sub font-semibold hover:text-yellow"
            >
              <span className="max-w-56 truncate">{l.title}</span>
              <span className="text-xs font-normal text-gray uppercase">{l.kind}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
