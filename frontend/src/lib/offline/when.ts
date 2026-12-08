/** "há 5 min", "há 2 h", "em 03/12 às 14:05": quando a cópia foi salva. */
export function savedWhen(iso: string, now = Date.now()): string {
  const at = Date.parse(iso);
  const minutes = Math.max(0, Math.round((now - at) / 60_000));
  if (minutes < 1) return 'agora há pouco';
  if (minutes < 60) return `há ${minutes} min`;
  if (minutes < 24 * 60) return `há ${Math.round(minutes / 60)} h`;
  const d = new Date(at);
  const date = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `em ${date} às ${time}`;
}
