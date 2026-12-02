import { eq } from 'drizzle-orm';
import type { Auth } from '../auth.js';
import type { Database } from '../db/client.js';
import { twoFactor, user } from '../db/schema/index.js';

/** Redefine a senha de quem tem acesso à máquina/banco e derruba as sessões. */
export async function resetPassword(
  auth: Auth,
  db: Database,
  input: { email: string; password: string; disable2fa?: boolean },
) {
  if (input.password.length < 12 || input.password.length > 128) {
    throw new Error('A senha precisa ter de 12 a 128 caracteres.');
  }
  const context = await auth.$context;
  const found = await context.internalAdapter.findUserByEmail(input.email.toLowerCase());
  if (!found) throw new Error('Usuário não encontrado.');
  const userId = found.user.id;

  await context.internalAdapter.updatePassword(userId, await context.password.hash(input.password));
  await context.internalAdapter.deleteUserSessions(userId);
  if (input.disable2fa) {
    await db.delete(twoFactor).where(eq(twoFactor.userId, userId));
    await db.update(user).set({ twoFactorEnabled: false }).where(eq(user.id, userId));
  }
}
