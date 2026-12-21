import { useEffect, useState } from 'react';
import { ExternalLink, LogIn, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { DashboardPage, type AdminTab } from './DashboardPage';
import { ProductsPage } from './ProductsPage';
import { OrdersPage } from './OrdersPage';
import { CustomersPage } from './CustomersPage';
import { ShippingPage } from './ShippingPage';
import { SettingsPage, type SettingsTab } from './SettingsPage';

const NAV: { id: AdminTab; label: string }[] = [
  { id: 'dashboard', label: '대시보드' },
  { id: 'products', label: '제품관리' },
  { id: 'orders', label: '주문관리' },
  { id: 'customers', label: '고객관리' },
  { id: 'shipping', label: '택배관리' },
  { id: 'settings', label: '세팅 · Firebase' },
];

export function AdminApp() {
  const { user, profile, isAdmin, authReady, busy, error, signInWithGoogle, signOut } = useAuth();
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('firebase');

  useEffect(() => {
    document.title = 'Synergy 관리자 · Firebase';
  }, []);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center text-sm text-gray-400">
        Firebase 인증 상태 확인 중…
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white border border-gray-200 rounded-2xl p-8 shadow-sm space-y-6">
          <div>
            <div className="text-sm font-extrabold tracking-[0.18em] text-gray-900">
              SYNERGY<span className="text-brand font-light">ADMIN</span>
            </div>
            <h1 className="text-xl font-bold text-gray-900 mt-3">관리자 Google 로그인</h1>
            <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">
              Firebase 인증을 통해 등록된 관리자 Google 계정으로 로그인하면 Firestore 제품·주문·설정 및 Firebase Storage 이미지를 관리할 수 있습니다.
            </p>
          </div>

          {error && (
            <div className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl p-3">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={() => signInWithGoogle()}
            disabled={busy}
            className="w-full h-11 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-black disabled:opacity-50 flex items-center justify-center gap-2 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            {busy ? '로그인 중…' : 'Google 계정으로 관리자 로그인'}
          </button>

          <div className="text-center">
            <a href="/" className="text-xs text-gray-400 hover:text-gray-700">
              ← 쇼핑몰로 돌아가기
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-gray-200 rounded-2xl p-8 shadow-sm text-center space-y-5">
          <div className="w-12 h-12 mx-auto rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900">관리자 권한이 없습니다</h1>
            <p className="text-xs text-gray-500 mt-2 leading-relaxed">
              현재 로그인된 계정(<b>{user.email}</b>)은 관리자 권한이 등록되어 있지 않습니다. 관리자 계정으로 다시 로그인해 주세요.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            <button
              onClick={async () => {
                await signOut();
                await signInWithGoogle();
              }}
              className="h-10 px-5 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black"
            >
              다른 Google 계정으로 로그인
            </button>
            <a
              href="/"
              className="h-10 px-5 rounded-xl border border-gray-200 text-gray-700 text-xs font-semibold flex items-center justify-center hover:bg-gray-50"
            >
              쇼핑몰로 돌아가기
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col md:flex-row">
      <aside className="w-full md:w-64 bg-white border-b md:border-b-0 md:border-r border-gray-200 shrink-0 flex flex-col">
        <div className="px-6 h-16 border-b border-gray-100 flex items-center justify-between">
          <div className="text-base font-extrabold tracking-[0.16em] text-gray-900">
            SYNERGY<span className="text-brand font-light">ADMIN</span>
          </div>
          <a href="/" target="_blank" rel="noreferrer" className="md:hidden text-xs font-semibold text-brand flex items-center gap-1">
            쇼핑몰 <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <nav className="p-3 flex md:flex-col gap-1 overflow-x-auto md:flex-1">
          {NAV.map(n => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={`px-4 py-2.5 rounded-xl text-sm font-semibold text-left whitespace-nowrap transition-colors ${
                tab === n.id ? 'bg-brand-soft text-brand-dark' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              {n.label}
            </button>
          ))}
        </nav>

        <div className="hidden md:flex flex-col gap-2.5 p-4 border-t border-gray-100">
          <div className="px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-100 flex items-center gap-2.5">
            {user.photoURL ? (
              <img src={user.photoURL} alt="" className="w-8 h-8 rounded-full shrink-0" referrerPolicy="no-referrer" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-brand-soft text-brand-dark flex items-center justify-center text-xs font-bold shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold text-gray-900 truncate">{profile?.displayName || user.displayName || '관리자'}</div>
              <div className="text-[11px] text-gray-400 truncate">{user.email}</div>
            </div>
          </div>

          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="h-9 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-1.5"
          >
            쇼핑몰 열기 <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <button
            onClick={() => signOut()}
            className="h-9 rounded-lg text-xs font-medium text-gray-500 hover:text-red-600 hover:bg-red-50/60 flex items-center justify-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            로그아웃
          </button>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-5 sm:p-8 max-w-7xl w-full mx-auto">
        {tab === 'dashboard' && <DashboardPage onNav={setTab} />}
        {tab === 'products' && <ProductsPage />}
        {tab === 'orders' && <OrdersPage />}
        {tab === 'customers' && (
          <CustomersPage
            onOpenPricingSettings={() => {
              setSettingsTab('pricing');
              setTab('settings');
            }}
          />
        )}
        {tab === 'shipping' && <ShippingPage />}
        {tab === 'settings' && <SettingsPage initialTab={settingsTab} key={settingsTab} />}
      </main>
    </div>
  );
}
