/**
 * Servidor descartável para as capturas de tela: banco em memória e um usuário
 * de exemplo. Não lê o .env nem toca em backend/.data.
 */
import { buildApp } from '../build-app.js';
import { createAuth } from '../auth.js';
import { loadEnv } from '../config/env.js';
import { createDb } from '../db/client.js';

const env = loadEnv({
  NODE_ENV: 'test',
  AUTH_SECRET: 'somente-para-capturas-'.repeat(2),
  ALLOW_SIGNUP: 'false',
  FRONTEND_ORIGIN: 'http://localhost:5999',
  BASE_URL: 'http://localhost:3999',
});

const { db } = await createDb({ inMemory: true });
const { app } = await buildApp(env, db);
await createAuth({ env, db, allowSignup: true }).api.signUpEmail({
  body: { email: 'demo@example.com', name: 'Demo', password: 'senha-de-demonstracao' },
});
await app.listen({ port: 3999, host: '127.0.0.1' });
console.log('pronto');
