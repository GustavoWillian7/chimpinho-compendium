import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
import { LoginPage } from '../features/auth/LoginPage';
import { expireSession } from '../features/auth/useSession';
import { setUnauthorizedHandler } from '../lib/api';
import { NotePage } from '../features/notes/NotePage';
import { SearchPage } from '../features/search/SearchPage';
import { TopicPage } from '../features/notes/TopicPage';
import { TreePage } from '../features/tree/TreePage';
import { Shell } from './Shell';

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false } },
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
      { path: 'search', element: <SearchPage /> },
      { path: 'notes/:id', element: <NotePage /> },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
