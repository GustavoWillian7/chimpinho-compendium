/* global process, URL, document, console */
// Capturas das telas num ambiente descartável (portas 3999 e 5999).
// Uso: npm run screenshot [-- <tela> ...]   Saída: screenshots/atual/<tela>-<viewport>.png
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = fileURLToPath(new URL('../../screenshots/atual/', import.meta.url));
const base = 'http://localhost:5999';
const viewports = { desktop: { width: 1920, height: 1080 }, mobile: { width: 360, height: 800 } };
const only = process.argv.slice(2);

const backend = spawn(process.execPath, ['--import', 'tsx', 'src/scripts/demo-server.ts'], {
  cwd: fileURLToPath(new URL('../../backend/', import.meta.url)),
  stdio: ['ignore', 'pipe', 'inherit'],
});
let vite;
let browser;
try {
  await new Promise((resolve, reject) => {
    backend.stdout.on('data', (d) => String(d).includes('pronto') && resolve());
    backend.on('exit', () => reject(new Error('o servidor de demonstração não subiu')));
  });
  vite = await createServer({
    root,
    server: { port: 5999, strictPort: true, proxy: { '/api': 'http://127.0.0.1:3999' } },
  });
  await vite.listen();
  // Usa o Chrome já instalado, sem baixar navegador.
  browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({ baseURL: base, reducedMotion: 'reduce' });
  const page = await context.newPage();
  mkdirSync(out, { recursive: true });

  const shoot = async (name, path, prepare, fullPage = false) => {
    if (only.length && !only.includes(name)) return;
    for (const [size, viewport] of Object.entries(viewports)) {
      await page.setViewportSize(viewport);
      await page.goto(path, { waitUntil: 'networkidle' });
      await prepare?.();
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `${out}${name}-${size}.png`, animations: 'disabled', fullPage });
    }
  };

  await shoot('login', '/login');

  const send = async (method, url, data) => {
    const res = await context.request.fetch(url, { method, data, headers: { origin: base } });
    if (!res.ok()) throw new Error(`${method} ${url}: ${res.status()}`);
    return res.json();
  };
  await send('POST', '/api/auth/sign-in/email', {
    email: 'demo@example.com',
    password: 'senha-de-demonstracao',
  });

  // Conteúdo de exemplo.
  const topic = (title, parentId = null) => send('POST', '/api/v1/nodes', { title, parentId });
  const japones = await topic('Japonês');
  await topic('Kanji', japones.id);
  await topic('Vocabulário', japones.id);
  await topic('Xadrez');
  await topic('Flauta');
  const item = (body) => send('POST', `/api/v1/nodes/${japones.id}/items`, body);
  const paragraph = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  const note = await item({
    title: 'Partículas',
    content: {
      type: 'doc',
      content: [
        paragraph('A partícula は marca o tema da frase; が marca o sujeito.'),
        paragraph('Revisar os exemplos da lição 4 antes da próxima aula.'),
      ],
    },
  });
  const deck = await item({ title: 'Hiragana', type: 'flashcard_deck' });
  await send('POST', `/api/v1/items/${deck.id}/cards`, { front: 'あ', back: 'a' });
  await item({
    title: 'Rotina de estudo',
    type: 'checklist',
    content: {
      type: 'checklist',
      entries: [
        { id: '1', text: 'Revisar cartas', done: true },
        { id: '2', text: 'Ler um texto curto', done: false },
      ],
    },
  });
  await item({
    title: 'Dicionário',
    type: 'link',
    content: { type: 'link', url: 'https://jisho.org' },
  });
  await send('PATCH', `/api/v1/nodes/${japones.id}`, { favorite: true });

  await shoot('topicos', '/');
  await shoot('topico', `/topics/${japones.id}`);
  await shoot('roda', `/topics/${japones.id}`, () =>
    page
      .getByRole('button', { name: 'Criar', exact: true })
      .click()
      .then(() => page.getByRole('dialog').waitFor()),
  );
  await shoot('nota', `/notes/${note.id}`);

  // Estatísticas: algumas cartas revisadas hoje (o servidor usa o relógio real).
  for (const [front, back, rating] of [
    ['い', 'i', 3],
    ['う', 'u', 1],
    ['え', 'e', 4],
    ['お', 'o', 3],
  ]) {
    const c = await send('POST', `/api/v1/items/${deck.id}/cards`, { front, back });
    await send('POST', `/api/v1/cards/${c.id}/review`, { rating, elapsedMs: 8000 });
  }
  await shoot('estatisticas', '/stats', undefined, true);
  await shoot('estatisticas-ano', '/stats?days=365', undefined, true);
  console.log(`Capturas em ${out}`);
} finally {
  await browser?.close();
  await vite?.close();
  backend.kill();
}
