import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SecuritySection } from './SecuritySection';

vi.mock('qrcode', () => ({ toDataURL: async () => 'data:image/png;base64,x' }));

afterEach(() => vi.unstubAllGlobals());

describe('SecuritySection', () => {
  it('ativa o 2FA: senha, chave e códigos reserva, depois o código', async () => {
    let enabled = false;
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        calls.push(url);
        let body: unknown = {};
        if (url.endsWith('/get-session')) body = { user: { twoFactorEnabled: enabled } };
        if (url.endsWith('/enable')) {
          body = { totpURI: 'otpauth://totp/x?secret=ABC123', backupCodes: ['aaaa-1111'] };
        }
        if (url.endsWith('/verify-totp')) enabled = true;
        return new Response(JSON.stringify(body));
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <SecuritySection />
      </QueryClientProvider>,
    );

    await userEvent.type(await screen.findByLabelText('Sua senha'), 'senha-muito-segura');
    await userEvent.click(screen.getByRole('button', { name: 'Ativar 2FA' }));
    expect(await screen.findByText('ABC123')).toBeInTheDocument();
    expect(screen.getByText('aaaa-1111')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /QR/ })).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Código do autenticador'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByRole('button', { name: 'Desativar 2FA' })).toBeInTheDocument();
    expect(calls).toContain('/api/auth/two-factor/verify-totp');
  });
});
