import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AdminApp } from './admin/AdminApp.tsx';
import { I18nProvider } from './i18n.tsx';
import { CatalogProvider } from './store/catalog.tsx';
import { CartProvider } from './cart.tsx';
import { AuthProvider } from './lib/auth.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

const isAdmin = window.location.pathname.startsWith('/admin');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        {isAdmin ? (
          <AdminApp />
        ) : (
          <I18nProvider>
            <CatalogProvider>
              <CartProvider>
                <App />
              </CartProvider>
            </CatalogProvider>
          </I18nProvider>
        )}
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);
