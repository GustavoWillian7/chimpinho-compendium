import { useIsMutating } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { pendingWrites, subscribeWrites } from '../lib/api';
import { t } from '../lib/strings';

/**
 * Aviso de operação em andamento, com um tambor de revólver girando.
 * Cobre a requisição e também a recarga da lista que vem depois dela.
 */
export function BusyIndicator() {
  const writes = useSyncExternalStore(subscribeWrites, pendingWrites);
  const mutating = useIsMutating();
  const busy = writes > 0 || mutating > 0;
  return (
    <div role="status" className="pointer-events-none fixed top-3 right-3 z-60">
      {busy && (
        <p className="busy-badge flex items-center gap-2 border border-gray/40 bg-panel px-3 py-2 font-sub font-semibold">
          <svg aria-hidden viewBox="0 0 24 24" className="size-6 animate-spin text-yellow">
            <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <circle
                key={deg}
                cx="12"
                cy="6"
                r="2"
                fill="currentColor"
                transform={`rotate(${deg} 12 12)`}
              />
            ))}
          </svg>
          {t.working}
        </p>
      )}
    </div>
  );
}
