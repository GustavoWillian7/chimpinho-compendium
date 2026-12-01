import { Link } from 'react-router-dom';
import { t } from '../../lib/strings';
import { tagSearchPath, type TagRef } from './api';

const chip =
  'inline-flex items-center rounded-panel border border-gray/40 px-2 text-sm text-gray hover:border-yellow hover:text-yellow';

/** Tags só para leitura; cada uma abre a busca filtrada. */
export function TagChips({ tags }: { tags: TagRef[] }) {
  if (tags.length === 0) return null;
  return (
    <ul aria-label={t.tags.label} className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <li key={tag.id}>
          <Link to={tagSearchPath(tag.name)} className={`${chip} min-h-8`}>
            #{tag.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
