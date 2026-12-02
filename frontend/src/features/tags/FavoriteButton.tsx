import { Icon } from '../../components/Icon';
import { useState } from 'react';
import { t } from '../../lib/strings';

/**
 * Estrela de favorito. Mostra a mudança na hora e volta atrás se o servidor
 * recusar.
 */
export function FavoriteButton({
  favorite,
  onChange,
  title,
}: {
  favorite: boolean;
  onChange: (next: boolean) => Promise<unknown>;
  title: string;
}) {
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const on = optimistic ?? favorite;

  const toggle = async () => {
    const next = !on;
    setOptimistic(next);
    try {
      await onChange(next);
    } catch {
      // Recusado: a estrela volta ao valor do servidor (abaixo).
    } finally {
      setOptimistic(null);
    }
  };

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${t.tags.favorite}: ${title}`}
      onClick={() => void toggle()}
      className={`min-h-11 min-w-11 text-2xl ${on ? 'text-yellow' : 'text-gray hover:text-yellow'}`}
    >
      <Icon name="star" filled={on} />
    </button>
  );
}
