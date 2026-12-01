/** Devolve a URL só se for http(s); qualquer outra coisa (ex.: `javascript:`) vira undefined. */
export function safeHref(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** Domínio legível ("github.com"), sem o "www.". */
export function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Aceita "example.com" e completa com https://. */
export function normalizeUrl(input: string): string {
  const s = input.trim();
  if (s === '' || /^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
  return `https://${s}`;
}
