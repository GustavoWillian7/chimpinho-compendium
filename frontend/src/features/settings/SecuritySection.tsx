import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import { Field } from '../../components/Field';
import { ApiError } from '../../lib/api';
import { t } from '../../lib/strings';
import { disableTotp, enableTotp, getTwoFactorEnabled, verifyTotp } from '../auth/api';

type Setup = { totpURI: string; backupCodes: string[] };

const statusKey = ['two-factor'] as const;

/** QR code do endereço do autenticador; a biblioteca só carrega quando precisa. */
function QrCode({ value }: { value: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void import('qrcode')
      .then((qr) => qr.toDataURL(value, { margin: 2, width: 220 }))
      .then((url) => {
        if (active) setSrc(url);
      })
      // Sem o QR, ainda dá para digitar a chave.
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value]);
  return src ? <img src={src} alt={t.security.qr} width={220} height={220} /> : null;
}

export function SecuritySection() {
  const qc = useQueryClient();
  const enabled = useQuery({ queryKey: statusKey, queryFn: getTwoFactorEnabled, gcTime: 0 });
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) setError(t.auth.tooMany);
      else setError(e instanceof ApiError && e.status < 500 ? fallback : t.auth.generic);
    } finally {
      setBusy(false);
    }
  }

  const submitPassword = (ev: FormEvent) => {
    ev.preventDefault();
    void run(async () => {
      if (enabled.data) {
        await disableTotp(password);
        await qc.invalidateQueries({ queryKey: statusKey });
      } else {
        setSetup(await enableTotp(password));
      }
      setPassword('');
    }, t.security.wrongPassword);
  };

  const submitCode = (ev: FormEvent) => {
    ev.preventDefault();
    void run(async () => {
      await verifyTotp(code.trim());
      setSetup(null);
      setCode('');
      await qc.invalidateQueries({ queryKey: statusKey });
    }, t.auth.invalidCode);
  };

  const secret = setup && new URL(setup.totpURI).searchParams.get('secret');

  return (
    <section aria-labelledby="security-title" className="flex max-w-md flex-col gap-3">
      <h2 id="security-title" className="font-sub text-xl font-semibold">
        {t.security.title}
      </h2>
      {enabled.isPending && <p className="text-gray">{t.loading}</p>}
      {enabled.data !== undefined && (
        <p className="font-text text-gray">{enabled.data ? t.security.on : t.security.off}</p>
      )}
      {(error || enabled.isError) && (
        <p role="alert" className="text-yellow">
          {error ?? t.auth.generic}
        </p>
      )}

      {setup ? (
        <form onSubmit={submitCode} className="flex flex-col gap-3">
          <p className="font-text">{t.security.scan}</p>
          <QrCode value={setup.totpURI} />
          <p className="text-sm break-all text-gray">
            {t.security.secret} <code className="text-white">{secret}</code>
          </p>
          <p className="font-text">{t.security.backup}</p>
          <ul aria-label={t.security.backupList} className="grid grid-cols-2 gap-1 font-mono">
            {setup.backupCodes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <Field
            label={t.auth.code}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {t.security.confirm}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSetup(null)}>
              {t.cancel}
            </Button>
          </div>
        </form>
      ) : (
        enabled.data !== undefined && (
          <form onSubmit={submitPassword} className="flex flex-col gap-3">
            <Field
              label={t.security.password}
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button type="submit" disabled={busy} className="self-start">
              {enabled.data ? t.security.disable : t.security.enable}
            </Button>
          </form>
        )
      )}
    </section>
  );
}
