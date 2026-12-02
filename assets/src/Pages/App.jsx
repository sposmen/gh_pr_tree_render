import 'bootstrap/dist/css/bootstrap.min.css';
import { Component, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../Theme';
import { LanguageProvider, LanguageSelector, useLanguage } from '../Language';
import Loading from '../Components/Loading';
import ErrorPage from './Error';

const Account = lazy(() => import('./Account').then(module => ({ default: module.Account })));
const PrivateApp = lazy(() => import('./PrivateApp'));

// Suspense handles pending chunks; failed downloads need an error boundary too.
class ChunkBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <ErrorPage /> : this.props.children; }
}

function Providers({ children }) {
  return <LanguageProvider><ThemeProvider>
    <ChunkBoundary><Suspense fallback={<Loading />}>{children}</Suspense></ChunkBoundary>
  </ThemeProvider></LanguageProvider>;
}

function ConnectionError() {
  const { t } = useLanguage();
  return <main className="p-4"><LanguageSelector /><p role="alert">{t('No se pudo conectar al servidor.')}</p></main>;
}

async function start() {
  if (['/login','/register','/terms'].includes(location.pathname)) { root.render(<Providers><Account /></Providers>); return; }
  root.render(<Providers><Loading /></Providers>);
  try {
    const response = await fetch('/api/v1/session');
    if (response.status === 401) { location.replace('/login'); return; }
    if (!response.ok) { throw Error(); }
    root.render(<Providers><PrivateApp /></Providers>);
  } catch { root.render(<Providers><ConnectionError /></Providers>); }
}

const root = createRoot(document.getElementById('root'));

start();
