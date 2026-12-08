import { useState } from 'react';
import { Button } from '../../components/Button';
import { syncSnapshot, useSnapshot } from '../../lib/offline/sync';
import { savedWhen } from '../../lib/offline/when';
import { t } from '../../lib/strings';

/** Ajustes > Leitura offline: quando a cópia foi salva e botão para atualizar. */
export function OfflineSection() {
  const snapshot = useSnapshot();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const update = async () => {
    setBusy(true);
    setMessage(null);
    try {
      await syncSnapshot();
      setMessage({ ok: true, text: t.offline.updated });
    } catch {
      setMessage({ ok: false, text: t.offline.error });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="offline-title" className="flex flex-col gap-3">
      <h2 id="offline-title" className="font-sub text-xl font-semibold">
        {t.offline.title}
      </h2>
      <p className="font-text text-gray">{t.offline.hint}</p>
      <p className="font-text">
        {snapshot ? t.offline.savedAt(savedWhen(snapshot.generatedAt)) : t.offline.none}
      </p>
      <div>
        <Button variant="ghost" onClick={() => void update()} disabled={busy}>
          {busy ? t.offline.updating : t.offline.update}
        </Button>
      </div>
      {message && (
        <p role="status" className={message.ok ? 'text-gray' : 'text-yellow'}>
          {message.text}
        </p>
      )}
    </section>
  );
}
