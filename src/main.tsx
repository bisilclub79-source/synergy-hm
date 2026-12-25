import { lazy, StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { I18nProvider } from './i18n.tsx';
import { CatalogProvider } from './store/catalog.tsx';
import { CartProvider } from './cart.tsx';
import { AuthProvider } from './lib/auth.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

const AdminApp = lazy(() =>
  import('./admin/AdminApp.tsx').then((m) => ({ default: m.AdminApp })),
);

function RootRouter() {
  const [isAdminRoute, setIsAdminRoute] = useState(() =>
    window.location.pathname.startsWith('/admin'),
  );

  useEffect(() => {
    const syncRoute = () => {
      setIsAdminRoute(window.location.pathname.startsWith('/admin'));
    };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);

  if (isAdminRoute) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
        <AdminApp />
      </Suspense>
    );
  }

  return (
    <I18nProvider>
      <CatalogProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </CatalogProvider>
    </I18nProvider>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <RootRouter />
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
