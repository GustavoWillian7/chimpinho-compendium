// A Vercel acha a entrada do Fastify pelo import: este arquivo precisa citar o pacote.
import 'fastify';
import { buildApp } from './build-app.js';
import { loadEnv } from './config/env.js';
import { createDb } from './db/client.js';

const env = loadEnv();
const { db, close } = await createDb({ url: env.DATABASE_URL });
const { app } = await buildApp(env, db);

// Fechar o banco ao encerrar: o PGlite interrompido no meio pode não abrir mais.
let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  try {
    await app.close();
    await close();
  } finally {
    process.exit(0);
  }
}
// SIGHUP e SIGBREAK: janela do terminal fechada e Ctrl+Break no Windows.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'] as const) {
  process.on(signal, () => void shutdown());
}

// Sem await: a Vercel intercepta o listen e, esperando por ele, a função nunca termina de subir.
app.listen({ port: env.PORT, host: '0.0.0.0' }, (error) => {
  if (!error) return;
  app.log.error(error);
  process.exit(1);
});
