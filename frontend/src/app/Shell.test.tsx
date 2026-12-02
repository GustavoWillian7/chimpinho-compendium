import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Shell } from './Shell';

afterEach(() => vi.unstubAllGlobals());

describe('Shell', () => {
  it('Sair leva ao login na hora', async () => {
    let signedIn = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url === '/api/auth/sign-out') signedIn = false;
        if (url === '/api/v1/me' && !signedIn) return new Response('{}', { status: 401 });
        return new Response(JSON.stringify({ id: 'u', email: 'a@b.c', name: 'A' }));
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Routes>
            <Route path="/login" element={<p>tela de login</p>} />
            <Route path="/" element={<Shell />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await userEvent.click(await screen.findByRole('button', { name: 'Sair' }));
    expect(await screen.findByText('tela de login')).toBeInTheDocument();
  });
});
