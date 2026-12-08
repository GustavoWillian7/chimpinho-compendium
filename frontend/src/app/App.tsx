import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { BusyIndicator } from '../components/BusyIndicator';
import { InkFilter } from '../components/InkFilter';
import { LoginPage } from '../features/auth/LoginPage';
import { ChecklistPage } from '../features/checklists/ChecklistPage';
import { DeckPage } from '../features/decks/DeckPage';
import { LinkPage } from '../features/links/LinkPage';
import { ReviewPage } from '../features/decks/ReviewPage';
import { expireSession } from '../features/auth/useSession';
import { isOfflineError, setUnauthorizedHandler } from '../lib/api';
import { lazyPage } from '../lib/lazy-page';
import { AchievementsPage } from '../features/profile/AchievementsPage';
import { CompletionPage } from '../features/profile/CompletionPage';
import { HubPage } from '../features/profile/HubPage';
import { LogPage } from '../features/profile/LogPage';
import { ProfilePage } from '../features/profile/ProfilePage';
import { SearchPage } from '../features/search/SearchPage';
import { TopicPage } from '../features/notes/TopicPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { TreePage } from '../features/tree/TreePage';
import { TrashPage } from '../features/trash/TrashPage';
import { Shell } from './Shell';

const queryClient = new QueryClient({
  defaultOptions: {
    // networkMode 'always': sem internet a consulta roda mesmo assim e a leitura cai na cópia
    // offline (no padrão, o React Query pausaria tudo enquanto o navegador está offline).
    queries: {
      refetchOnWindowFocus: false,
      networkMode: 'always',
      retry: (count, error) => !isOfflineError(error) && count < 3,
    },
    mutations: { networkMode: 'always' },
  },
});

setUnauthorizedHandler(() => expireSession(queryClient));

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: <Shell />,
    children: [
      { index: true, element: <TreePage /> },
      { path: 'topics/:nodeId', element: <TopicPage /> },
      {
        path: 'topics/:nodeId/diary',
        lazy: lazyPage(() => import('../features/diary/DiaryPage').then((m) => m.DiaryPage)),
      },
      { path: 'profile', element: <ProfilePage /> },
      { path: 'achievements', element: <AchievementsPage /> },
      { path: 'log', element: <LogPage /> },
      { path: 'progress', element: <HubPage /> },
      { path: 'completion', element: <CompletionPage /> },
      {
        path: 'stats',
        lazy: lazyPage(() => import('../features/stats/StatsPage').then((m) => m.StatsPage)),
      },
      { path: 'search', element: <SearchPage /> },
      { path: 'trash', element: <TrashPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'decks/:id', element: <DeckPage /> },
      { path: 'review', element: <ReviewPage /> },
      { path: 'checklists/:id', element: <ChecklistPage /> },
      { path: 'links/:id', element: <LinkPage /> },
      // O editor (Tiptap/ProseMirror) é a maior parte do bundle: só carrega ao abrir uma nota.
      {
        path: 'notes/:id',
        lazy: lazyPage(() => import('../features/notes/NotePage').then((m) => m.NotePage)),
      },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <InkFilter />
      <BusyIndicator />
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
