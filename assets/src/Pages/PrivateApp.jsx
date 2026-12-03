import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { Layout } from './Layout';
import { TreeLayout } from './TreeLayout';
import ErrorPage from './Error';
import Loading from '../Components/Loading';

// Keep these imports dynamic: browsing owners must not download the graph engine.
const loadTree = async () => {
  const module = await import('./Tree/Tree');
  return { Component: module.default, loader: module.loader, shouldRevalidate: module.shouldRevalidateTree };
};

const router = createBrowserRouter([
  {
    path: '/',
    Component: Layout,
    ErrorBoundary: ErrorPage,
    HydrateFallback: Loading,
    children: [
      { index: true, lazy: async () => ({ Component: (await import('./Home')).default }) },
      { path: 'config', lazy: () => import('./Config') },
      { path: 'help', lazy: () => import('./Help') },
    ],
  },
  {
    path: '/',
    Component: TreeLayout,
    ErrorBoundary: ErrorPage,
    HydrateFallback: Loading,
    children: [
      { path: 'tree', lazy: async () => {
        const module = await import('./Tree/OwnersList');
        return { Component: module.default, loader: module.ownersLoader };
      } },
      { path: 'tree/:owner', lazy: async () => {
        const module = await import('./Tree/OwnerRepos');
        return { Component: module.default, loader: module.ownerReposLoader };
      } },
      { path: 'tree/:owner/:repo', lazy: loadTree },
      { path: 'tree/:owner/:repo/*', lazy: loadTree },
    ],
  },
]);

export default function PrivateApp() {
  return <RouterProvider router={router} />;
}
