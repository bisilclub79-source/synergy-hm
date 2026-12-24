/**
 * Lightweight SPA navigation helper so switching between Storefront ("/")
 * and Admin ("/admin") keeps the active Firebase Auth session in memory
 * without opening a new tab or forcing a full-page reload.
 */
export function navigateApp(path: string): void {
  if (typeof window === 'undefined') return;
  const target = path.startsWith('/') ? path : `/${path}`;
  if (window.location.pathname + window.location.search === target) return;
  window.history.pushState({}, '', target);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
}
