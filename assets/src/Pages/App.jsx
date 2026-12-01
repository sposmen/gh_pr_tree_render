import 'bootstrap/dist/css/bootstrap.min.css';
import { createRoot } from 'react-dom/client';
import {
  createBrowserRouter,
  RouterProvider,
} from "react-router-dom";

import { Layout } from "./Layout";
import { ThemeProvider } from '../Theme';
import { TreeLayout } from "./TreeLayout";
import ErrorPage from "./Error";
import Home from "./Home";

import { treeRoutes } from "./Tree/Tree";
import { configRoutes } from "./Config";

import { Account } from './Account';
const privateRouter = () => createBrowserRouter([
  {
    path: "/",
    element: <Layout />,
    errorElement: <ErrorPage />,
    children: [
      {
        path: "/",
        element: <Home />,
      },
      ...configRoutes,
    ],
  },
  {
    path: "/",
    element: <TreeLayout />,
    errorElement: <ErrorPage />,
    children: treeRoutes,
  },
]);

async function start() {
  if (['/login','/register','/terms'].includes(location.pathname)) { root.render(<ThemeProvider><Account /></ThemeProvider>); return; }
  try {
    const response = await fetch('/api/v1/session');
    if (response.status === 401) { location.replace('/login'); return; }
    if (!response.ok) { throw Error(); }
    root.render(<ThemeProvider><RouterProvider router={privateRouter()} /></ThemeProvider>);
  } catch { root.render(<p>No se pudo conectar al servidor.</p>); }
}

const root = createRoot(document.getElementById('root'));

start();
