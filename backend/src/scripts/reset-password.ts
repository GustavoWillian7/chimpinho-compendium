import { createInterface } from 'node:readline/promises';
import { createAuth } from '../auth.js';
import { loadEnv } from '../config/env.js';
import { createDb } from '../db/client.js';
import { resetPassword } from './reset-password-core.js';

const args = process.argv.slice(2);
const disable2fa = args.includes('--sem-2fa');
const email = args.find((a) => !a.startsWith('--'));
if (!email) {
  console.error('Uso: npm run user:password -- <email> [--sem-2fa]');
  process.exit(1);
}

// A senha é perguntada aqui, não passada como argumento: assim o shell não a
// altera (ex.: `&` no cmd.exe) e ela não fica no histórico. Ela aparece na tela.
const prompt = createInterface({ input: process.stdin, output: process.stdout });
const password = await prompt.question('Nova senha (12 a 128 caracteres): ');
prompt.close();

const env = loadEnv();
const { db, close } = await createDb({ url: env.DATABASE_URL });
try {
  await resetPassword(createAuth({ env, db }), db, { email, password, disable2fa });
  console.log('Senha redefinida. As sessões abertas foram encerradas.');
  if (disable2fa) console.log('O 2FA foi desativado; ative de novo em Ajustes.');
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await close();
}
