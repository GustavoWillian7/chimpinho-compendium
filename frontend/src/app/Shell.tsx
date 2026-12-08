import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { Emblem } from '../components/Emblem';
import { signOut } from '../features/auth/api';
import { MilestoneToasts } from '../features/profile/MilestoneToasts';
import { RankUpWatcher } from '../features/profile/RankUpWatcher';
import { syncTimezone } from '../features/decks/timezone';
import { QuickCreate } from '../features/quick-create/QuickCreate';
import { sessionKey, useSession } from '../features/auth/useSession';
import { t } from '../lib/strings';
import { isOfflineError } from '../lib/api';
import { clearSnapshot } from '../lib/offline/store';
import { syncIfStale, useOffline, useSnapshot } from '../lib/offline/sync';
import { savedWhen } from '../lib/offline/when';

const tabs = [
  { to: '/', label: t.nav.topics },
  { to: '/search', label: t.nav.search },
  { to: '/profile', label: t.nav.profile },
  { to: '/trash', label: t.nav.trash },
  { to: '/settings', label: t.nav.settings },
];

/** Faixa no topo enquanto o app está sem conexão com o servidor. */
function OfflineBanner() {
  const offline = useOffline();
  const snapshot = useSnapshot();
  if (!offline) return null;
  return (
    <p role="status" className="mb-4 rounded-panel border border-yellow/60 px-3 py-2 text-yellow">
      {snapshot ? t.offline.bannerSaved(savedWhen(snapshot.generatedAt)) : t.offline.bannerNone}
    </p>
  );
}

export function Shell() {
  const qc = useQueryClient();
  const session = useSession();
  const location = useLocation();
  const loggedIn = Boolean(session.data);

  useEffect(() => {
    if (loggedIn) void syncTimezone();
  }, [loggedIn]);

  // Cópia offline: atualiza ao abrir (se velha) e assim que a internet volta.
  const userId = session.data?.id;
  useEffect(() => {
    if (!userId) return;
    void syncIfStale(userId);
    const onOnline = () => void syncIfStale(userId, 0);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [userId]);

  if (session.isPending) return <p className="p-6 text-gray">{t.loading}</p>;
  if (!session.data) {
    // Guarda onde estava, para voltar depois do login.
    const from = location.pathname + location.search;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  const logout = async () => {
    // A cópia offline sai do aparelho antes de tudo, mesmo se a saída falhar no servidor.
    await clearSnapshot();
    try {
      await signOut();
    } catch (e) {
      // Sem conexão: a sessão no servidor expira sozinha; aqui o app sai mesmo assim.
      if (!isOfflineError(e)) throw e;
    }
    // Não usar qc.clear(): ele remove a própria sessão sem avisar quem a observa.
    qc.setQueryData(sessionKey, null);
    qc.removeQueries({ predicate: (q) => q.queryKey[0] !== sessionKey[0] });
  };

  const tabClass = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center max-md:flex-1 max-md:justify-center max-md:px-2 max-md:font-sub max-md:font-semibold md:font-menu md:text-4xl md:tracking-wide md:uppercase md:focus-visible:outline-white ${
      isActive
        ? 'max-md:border-t-2 max-md:border-yellow max-md:text-yellow md:text-white'
        : 'max-md:text-gray md:text-black md:hover:text-white'
    }`;

  // A página do tópico usa duas colunas no desktop; as demais ficam numa coluna de leitura.
  const wide = location.pathname.startsWith('/topics/');

  return (
    <div className="flex min-h-dvh flex-col md:pl-72">
      <header className="flex items-center justify-between gap-4 max-md:border-b max-md:border-gray/30 max-md:px-4 max-md:py-2 md:menu-panel md:fixed md:inset-y-0 md:left-0 md:z-10 md:w-72 md:flex-col md:items-start md:justify-start md:overflow-y-auto md:py-8 md:pr-12 md:pl-8">
        {/* Emblema e nome num bloco só, para ficarem no mesmo eixo, no meio da parte vermelha. */}
        <div className="md:-ml-2 md:flex md:w-48 md:flex-col md:items-center md:gap-4 md:text-center">
          <Emblem className="size-32 text-black max-md:hidden" />
          <span className="font-topic text-xl tracking-wide uppercase md:text-3xl md:text-black">
            {t.appName}
          </span>
        </div>
        <nav
          aria-label="Principal"
          className="max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:flex max-md:border-t max-md:border-gray/30 max-md:bg-black md:mt-auto md:flex md:flex-col"
        >
          {tabs.map((tab, i) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              end
              className={(state) => `${tabClass(state)} ${i % 2 ? 'md:ml-6' : ''}`}
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => void logout()}
          className="min-h-11 px-2 font-sub font-semibold hover:text-yellow md:px-0 md:font-menu md:text-4xl md:font-normal md:tracking-wide md:text-black md:uppercase md:hover:text-white md:focus-visible:outline-white"
        >
          {t.auth.signOut}
        </button>
      </header>
      <main
        className={`mx-auto w-full flex-1 p-4 pb-36 md:p-8 md:pb-24 ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}
      >
        <OfflineBanner />
        <Outlet />
      </main>
      <QuickCreate />
      <RankUpWatcher userId={session.data.id} />
      <MilestoneToasts userId={session.data.id} />
    </div>
  );
}
