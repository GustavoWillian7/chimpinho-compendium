import { getPreferences, setPreferences } from './api';

let synced = false;

/**
 * Manda o fuso do navegador para as preferências (uma vez por carregamento),
 * para o "dia de estudo" virar às 04:00 locais. Falha em silêncio: o servidor
 * continua com o fuso anterior.
 */
export async function syncTimezone() {
  if (synced) return;
  synced = true;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz) return;
    const prefs = await getPreferences();
    if (prefs.timezone !== tz) await setPreferences(tz);
  } catch {
    synced = false;
  }
}
