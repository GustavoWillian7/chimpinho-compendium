import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button } from '../components/Button';
import { signOut } from '../features/auth/api';
import { syncTimezone } from '../features/decks/timezone';
import { QuickCreate } from '../features/quick-create/QuickCreate';
import { sessionKey, useSession } from '../features/auth/useSession';
import { t } from '../lib/strings';

const tabs = [
  { to: '/', label: t.nav.topics },
  { to: '/search', label: t.nav.search },
  { to: '/trash', label: t.nav.trash },
  { to: '/settings', label: t.nav.settings },
];

export function Shell() {
  const qc = useQueryClient();
  const session = useSession();
  const location = useLocation();
  const loggedIn = Boolean(session.data);

  useEffect(() => {
    if (loggedIn) void syncTimezone();
  }, [loggedIn]);

  if (session.isPending) return <p className="p-6 text-gray">{t.loading}</p>;
  if (!session.data) {
    // Guarda onde estava, para voltar depois do login.
    const from = location.pathname + location.search;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  const logout = async () => {
    await signOut();
    // Não usar qc.clear(): ele remove a própria sessão sem avisar quem a observa.
    qc.setQueryData(sessionKey, null);
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== sessionKey[0] });
  };

  const tabClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 flex-1 items-center justify-center px-4 font-sub font-semibold md:flex-none ${
      isActive
        ? 'border-yellow text-yellow max-md:border-t-2 md:border-b-2'
        : 'text-gray hover:text-white'
    }`;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-gray/30 px-4 py-2">
        <span className="font-topic text-xl tracking-wide uppercase">{t.appName}</span>
        <nav
          aria-label="Principal"
          className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:flex max-md:border-t max-md:border-gray/30 max-md:bg-black md:flex md:flex-1"
        >
          {tabs.map((tab) => (
            <NavLink key={tab.to} to={tab.to} end className={tabClass}>
              {tab.label}
            </NavLink>
          ))}
        </nav>
        <Button variant="ghost" onClick={() => void logout()}>
          {t.auth.signOut}
        </Button>
      </header>
      <main className="mx-auto w-full max-w-3xl flex-1 p-4 pb-36 md:pb-24">
        <Outlet />
      </main>
      <QuickCreate />
    </div>
  );
}
