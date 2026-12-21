import { useEffect, useState } from 'react';
import { Check, CloudUpload, Copy, CreditCard, Database, ExternalLink, HardDrive, PlugZap, ShieldCheck } from 'lucide-react';
import type { FullShopSettings, StoreFaq } from '../types';
import { FIREBASE_CONFIG_SUMMARY } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { adminApi } from './api';
import {
  fetchAllProductsAdmin,
  fetchCatalogMeta,
  fetchShopSettings,
  migrateProductImagesToStorage,
  saveShopSettingsFirestore,
  seedCatalogToFirestore,
  type CatalogMeta,
  type StorageMigrationProgress,
} from '../lib/firestoreStore';
import { DEFAULT_PRICING_DISPLAY } from '../lib/pricing';
import { isFirebaseStorageUrl, STORAGE_RULES_SNIPPET } from '../lib/firebaseStorage';
import { FirebaseSyncPanel } from '../components/FirebaseSyncPanel';

const inputCls = 'w-full h-10 px-3 rounded-lg border border-gray-300 text-sm bg-white outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';
const textareaCls = 'w-full p-3 rounded-lg border border-gray-300 text-sm bg-white outline-none focus:border-brand focus:ring-2 focus:ring-brand/20';

export type SettingsTab = 'firebase' | 'pricing' | 'portone' | 'shop' | 'assistant';

interface PortOneForm {
  storeId: string;
  channelKey: string;
  tossChannelKey: string;
  paycoChannelKey: string;
  identityChannelKey: string;
  apiSecret: string;
  webhookSecret: string;
  live: boolean;
  fromEnv: boolean;
}

interface SocialAuthForm {
  kakaoClientId: string;
  kakaoClientSecret: string;
  naverClientId: string;
  naverClientSecret: string;
}

export function SettingsPage({ initialTab = 'firebase' }: { initialTab?: SettingsTab }) {
  const { user } = useAuth();
  const [s, setS] = useState<FullShopSettings | null>(null);
  const [meta, setMeta] = useState<CatalogMeta | null>(null);
  const [stats, setStats] = useState({ total: 0, storage: 0 });
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedRedirect, setCopiedRedirect] = useState(false);
  const [migProgress, setMigProgress] = useState<StorageMigrationProgress | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [portone, setPortone] = useState<PortOneForm>({
    storeId: '',
    channelKey: '',
    tossChannelKey: '',
    paycoChannelKey: '',
    identityChannelKey: '',
    apiSecret: '',
    webhookSecret: '',
    live: false,
    fromEnv: false,
  });
  const [socialAuth, setSocialAuth] = useState<SocialAuthForm>({
    kakaoClientId: '',
    kakaoClientSecret: '',
    naverClientId: '',
    naverClientSecret: '',
  });

  const loadAll = () => {
    Promise.all([
      fetchShopSettings(),
      fetchAllProductsAdmin(),
      fetchCatalogMeta(),
      adminApi.getSettings().catch(() => null),
    ])
      .then(([settings, products, m, res]) => {
        setS(settings);
        setMeta(m);
        setStats({
          total: products.length,
          storage: products.filter((p) => isFirebaseStorageUrl(p.imageUrl)).length,
        });

        const pub = settings.portonePublic;
        const storeId = res?.portone?.storeId || pub?.storeId || '';
        const channelKey = res?.portone?.channelKey || pub?.channelKey || '';
        const tossChannelKey = res?.portone?.tossChannelKey || pub?.tossChannelKey || '';
        const paycoChannelKey = res?.portone?.paycoChannelKey || pub?.paycoChannelKey || '';
        const identityChannelKey = res?.portone?.identityChannelKey || pub?.identityChannelKey || '';
        const live = Boolean(res?.portoneLive || (storeId && channelKey));
        setPortone({
          storeId,
          channelKey,
          tossChannelKey,
          paycoChannelKey,
          identityChannelKey,
          apiSecret: res?.portone?.apiSecret || '',
          webhookSecret: res?.portone?.webhookSecret || '',
          live,
          fromEnv: Boolean(res?.env?.portoneFromEnv),
        });
        setSocialAuth({
          kakaoClientId: res?.socialAuth?.kakaoClientId || '',
          kakaoClientSecret: res?.socialAuth?.kakaoClientSecret || '',
          naverClientId: res?.socialAuth?.naverClientId || '',
          naverClientSecret: res?.socialAuth?.naverClientSecret || '',
        });
      })
      .catch((e) => setMsg({ ok: false, text: e.message }));
  };

  useEffect(loadAll, []);

  if (!s) return <div className="p-6 text-sm text-gray-400">Firestore에서 설정 불러오는 중…</div>;

  const saveSettings = async (next: FullShopSettings, successText = '설정이 Firestore에 저장되었습니다.') => {
    setBusy(true);
    setMsg(null);
    try {
      const updated = await saveShopSettingsFirestore(next);
      setS(updated);
      setMsg({ ok: true, text: successText });
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const runSeed = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await seedCatalogToFirestore((done, total) => {
        setMsg({ ok: true, text: `Firestore 제품 동기화 중… (${done}/${total})` });
      });
      setMsg({ ok: true, text: `Firestore 동기화 완료! 총 ${res.count}개 제품(신규 ${res.created} · 갱신 ${res.updated}) 및 기본 설정이 저장되었습니다.` });
      loadAll();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const runImageMigration = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const products = await fetchAllProductsAdmin();
      if (products.length === 0) {
        setMsg({ ok: false, text: '먼저 "1단계: 전체 제품 Firestore 동기화"를 실행해 주세요.' });
        return;
      }
      const res = await migrateProductImagesToStorage(products, (p) => setMigProgress(p));
      setMsg({
        ok: true,
        text: `Firebase Storage 이미지 일괄 이전 완료! (신규 업로드 ${res.migrated}건 · 기존 Storage ${res.skipped}건 · 실패 ${res.failed}건)`,
      });
      loadAll();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  const copyStorageRules = () => {
    navigator.clipboard.writeText(STORAGE_RULES_SNIPPET);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const updateFaq = (idx: number, patch: Partial<StoreFaq>) => {
    setS(cur => cur ? ({
      ...cur,
      assistant: {
        ...cur.assistant,
        faqs: cur.assistant.faqs.map((f, i) => (i === idx ? { ...f, ...patch } : f)),
      },
    }) : cur);
  };

  const savePortOne = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await adminApi.saveSettings({
        portone: {
          storeId: portone.storeId.trim(),
          channelKey: portone.channelKey.trim(),
          tossChannelKey: portone.tossChannelKey.trim(),
          paycoChannelKey: portone.paycoChannelKey.trim(),
          identityChannelKey: portone.identityChannelKey.trim(),
          apiSecret: portone.apiSecret.trim(),
          webhookSecret: portone.webhookSecret.trim(),
        },
        socialAuth: {
          kakaoClientId: socialAuth.kakaoClientId.trim(),
          kakaoClientSecret: socialAuth.kakaoClientSecret.trim(),
          naverClientId: socialAuth.naverClientId.trim(),
          naverClientSecret: socialAuth.naverClientSecret.trim(),
        },
      });
      const storeId = res.portone?.storeId || portone.storeId.trim();
      const channelKey = res.portone?.channelKey || portone.channelKey.trim();
      const tossChannelKey = res.portone?.tossChannelKey || portone.tossChannelKey.trim();
      const paycoChannelKey = res.portone?.paycoChannelKey || portone.paycoChannelKey.trim();
      const identityChannelKey = res.portone?.identityChannelKey || portone.identityChannelKey.trim();
      const clientLive = Boolean(storeId && channelKey);

      const updatedShop = await saveShopSettingsFirestore({
        ...s,
        paymentMode: clientLive ? 'portone' : 'mock',
        portonePublic: {
          storeId,
          channelKey,
          ...(tossChannelKey ? { tossChannelKey } : {}),
          ...(paycoChannelKey ? { paycoChannelKey } : {}),
          ...(identityChannelKey ? { identityChannelKey } : {}),
        },
      });
      setS(updatedShop);

      setPortone({
        storeId,
        channelKey,
        tossChannelKey,
        paycoChannelKey,
        identityChannelKey,
        apiSecret: res.portone?.apiSecret || '',
        webhookSecret: res.portone?.webhookSecret || '',
        live: Boolean(res.portoneLive || clientLive),
        fromEnv: Boolean(res.env?.portoneFromEnv),
      });
      setSocialAuth({
        kakaoClientId: res.socialAuth?.kakaoClientId || '',
        kakaoClientSecret: res.socialAuth?.kakaoClientSecret || '',
        naverClientId: res.socialAuth?.naverClientId || '',
        naverClientSecret: res.socialAuth?.naverClientSecret || '',
      });
      setMsg({
        ok: true,
        text:
          clientLive || identityChannelKey
            ? '결제 및 간편인증(PASS · 카카오 · 네이버 · 토스) 설정이 서버와 Firestore에 동기화되었습니다.'
            : '저장되었습니다. (Store ID와 Channel Key를 입력하면 결제·간편인증 창이 활성화됩니다.)',
      });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || 'PortOne · 간편인증 설정 저장에 실패했습니다.' });
    } finally {
      setBusy(false);
    }
  };

  const testPortOne = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await adminApi.testPortOne();
      setMsg({ ok: res.ok, text: res.message });
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || 'PortOne 연결 테스트 중 오류가 발생했습니다.' });
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: 'firebase', label: 'Firebase Firestore · Storage 연동' },
    { id: 'pricing', label: '회원 · 가격 표시 설정' },
    { id: 'portone', label: '결제 · 간편인증 (PortOne · SNS)' },
    { id: 'shop', label: '쇼핑몰 기본 정보' },
    { id: 'assistant', label: '제품 검색 · FAQ' },
  ];

  const pricingDisplay = s.pricingDisplay ?? DEFAULT_PRICING_DISPLAY;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">세팅 · Firebase</h1>
        <p className="text-sm text-gray-500 mt-0.5">Firebase Firestore 데이터베이스, Firebase Storage 이미지 보관, 쇼핑몰 정보 및 FAQ를 관리합니다.</p>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-gray-200">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => { setTab(t.id); setMsg(null); }}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${tab === t.id ? 'border-brand text-brand-dark' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && (
        <div className={`text-sm rounded-xl px-4 py-3 border font-medium ${msg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-700'}`}>
          {msg.text}
        </div>
      )}

      {tab === 'firebase' && (
        <div className="space-y-5">
          <FirebaseSyncPanel compact onCompleted={loadAll} />

          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-gray-900">Firebase 연결 현황</h2>
                <p className="text-xs text-gray-500 mt-0.5">모든 제품 정보, 주문, 회원 프로필, 장바구니 및 설정이 아래 Firebase 프로젝트에 직접 연동되어 있습니다.</p>
              </div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5" />
                Firebase Auth + Firestore + Storage 활성
              </span>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
                <div className="text-gray-400 font-semibold">Project ID</div>
                <div className="font-mono font-bold text-gray-900 mt-1">{FIREBASE_CONFIG_SUMMARY.projectId}</div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
                <div className="text-gray-400 font-semibold">Firestore DB ID</div>
                <div className="font-mono font-bold text-gray-900 mt-1 truncate" title={FIREBASE_CONFIG_SUMMARY.databaseId}>{FIREBASE_CONFIG_SUMMARY.databaseId}</div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
                <div className="text-gray-400 font-semibold">Storage Bucket</div>
                <div className="font-mono font-bold text-gray-900 mt-1 truncate" title={FIREBASE_CONFIG_SUMMARY.storageBucket}>{FIREBASE_CONFIG_SUMMARY.storageBucket}</div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
                <div className="text-gray-400 font-semibold">인증된 관리자</div>
                <div className="font-semibold text-gray-900 mt-1 truncate">{user?.email}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4 pt-2">
              <div className="border border-gray-200 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm text-gray-900">
                    <Database className="w-4 h-4 text-brand" />
                    1단계 · 전체 제품 Firestore 동기화
                  </div>
                  <span className="text-xs font-bold text-brand-dark">현재 {stats.total}개 보관중</span>
                </div>
                <p className="text-xs text-gray-500 leading-relaxed">
                  시너지 코리아 전체 제품 정보(가격, 법적 분류, 원료, 기능성, FAQ, 검색 키워드)와 기본 쇼핑몰 설정을 Firestore에 저장합니다. 이미 Storage에 업로드된 이미지는 유지됩니다.
                </p>
                <button
                  type="button"
                  onClick={runSeed}
                  disabled={busy}
                  className="w-full h-10 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <Database className="w-4 h-4" />
                  {busy ? '작업 진행 중…' : '전체 제품 · 설정 Firestore에 동기화'}
                </button>
              </div>

              <div className="border border-gray-200 rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-sm text-gray-900">
                    <HardDrive className="w-4 h-4 text-brand" />
                    2단계 · 제품 이미지 Firebase Storage 이전
                  </div>
                  <span className="text-xs font-bold text-emerald-700">Storage {stats.storage} / {stats.total}개</span>
                </div>
                <p className="text-xs text-gray-500 leading-relaxed">
                  외부 URL로 연결된 모든 제품 이미지를 다운로드해 Firebase Storage(<code>products/{'{id}'}/...</code>)에 보관하고, Firestore의 이미지 주소를 영구 Storage URL로 자동 교체합니다.
                </p>
                <button
                  type="button"
                  onClick={runImageMigration}
                  disabled={busy || stats.total === 0}
                  className="w-full h-10 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-50 flex items-center justify-center gap-1.5"
                >
                  <CloudUpload className="w-4 h-4" />
                  {busy ? '업로드 진행 중…' : '전체 제품 이미지 Firebase Storage로 일괄 이전'}
                </button>
              </div>
            </div>

            {migProgress && busy && (
              <div className="bg-brand-soft/60 border border-brand/25 rounded-xl p-4 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-gray-800">
                  <span>업로드 중: {migProgress.currentName}</span>
                  <span>{migProgress.done} / {migProgress.total} (신규 {migProgress.migrated} · 건너뜀 {migProgress.skipped} · 실패 {migProgress.failed})</span>
                </div>
                <div className="h-2 rounded-full bg-white overflow-hidden">
                  <div
                    className="h-full bg-brand transition-all duration-300"
                    style={{ width: `${migProgress.total > 0 ? Math.round((migProgress.done / migProgress.total) * 100) : 0}%` }}
                  />
                </div>
              </div>
            )}

            {meta?.updatedAt && (
              <div className="text-[11px] text-gray-400">
                마지막 동기화: {new Date(meta.updatedAt).toLocaleString('ko-KR')} (제품 {meta.productCount}건 · Storage 이미지 {meta.storageMigratedCount}건)
              </div>
            )}
          </div>

          <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-gray-900">Firebase Storage 보안 규칙 안내</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Firestore 보안 규칙은 자동 배포되었습니다. 만약 Storage 이미지 업로드 시 권한 오류가 발생하면 아래 규칙을 Firebase 콘솔의 Storage Rules에 게시해 주세요.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={copyStorageRules}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? '복사됨' : '규칙 복사'}
                </button>
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_CONFIG_SUMMARY.projectId}/storage/rules`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-gray-900 text-white text-xs font-semibold hover:bg-black"
                >
                  Storage 콘솔 열기 <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
            <pre className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-[11px] font-mono overflow-x-auto text-gray-800">
              {STORAGE_RULES_SNIPPET}
            </pre>
          </div>
        </div>
      )}

      {tab === 'pricing' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6">
          <div>
            <h2 className="text-base font-bold text-gray-900">회원 · 비회원 가격 표시 정책 설정</h2>
            <p className="text-xs text-gray-500 mt-1 leading-relaxed">
              관리자 → <b>고객관리</b>에서 부여한 <b>회원 / 비회원</b> 자격(정기구독 유무와 별개)에 따라 쇼핑몰 화면에 일반가와 회원가를 어떻게 표시할지 선택합니다. 실제 결제 단가는 항상 회원은 회원가, 비회원은 일반가로 적용됩니다.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            {/* 비회원 표시 설정 */}
            <div className="rounded-2xl border border-gray-200 p-5 space-y-3 bg-gray-50/50">
              <div>
                <div className="text-xs font-bold text-gray-400 uppercase tracking-wider">GUEST VIEW</div>
                <h3 className="text-sm font-bold text-gray-900 mt-0.5">비회원에게 표시할 가격</h3>
              </div>
              <div className="space-y-2.5">
                {([
                  {
                    value: 'retail_only' as const,
                    title: '일반가만 표시',
                    desc: '비회원(미로그인 또는 비회원 자격)에게는 일반가만 깔끔하게 노출합니다.',
                  },
                  {
                    value: 'both' as const,
                    title: '일반가 · 회원가 모두 표시',
                    desc: '비회원에게도 일반가와 함께 회원가를 표시해 회원 할인 혜택을 안내합니다.',
                  },
                ]).map((opt) => {
                  const selected = pricingDisplay.guestView === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`block rounded-xl border p-3.5 cursor-pointer transition-colors ${
                        selected
                          ? 'border-gray-900 bg-white ring-1 ring-gray-900/10'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="guestView"
                          checked={selected}
                          onChange={() =>
                            setS({
                              ...s,
                              pricingDisplay: { ...pricingDisplay, guestView: opt.value },
                            })
                          }
                          className="mt-1 accent-gray-900"
                        />
                        <div>
                          <div className="text-sm font-bold text-gray-900">{opt.title}</div>
                          <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{opt.desc}</p>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* 회원 표시 설정 */}
            <div className="rounded-2xl border border-brand/25 p-5 space-y-3 bg-brand-soft/20">
              <div>
                <div className="text-xs font-bold text-brand-dark uppercase tracking-wider">MEMBER VIEW</div>
                <h3 className="text-sm font-bold text-gray-900 mt-0.5">회원에게 표시할 가격</h3>
              </div>
              <div className="space-y-2.5">
                {([
                  {
                    value: 'member_only' as const,
                    title: '회원가만 표시',
                    desc: '회원 자격이 부여된 고객에게는 적용되는 회원가만 단독으로 표시합니다. (회원가 미설정 제품은 일반가 표시)',
                  },
                  {
                    value: 'both' as const,
                    title: '일반가 · 회원가 모두 표시',
                    desc: '회원에게 일반가(참고가)와 회원가를 함께 표시해 할인 혜택을 보여줍니다.',
                  },
                ]).map((opt) => {
                  const selected = pricingDisplay.memberView === opt.value;
                  return (
                    <label
                      key={opt.value}
                      className={`block rounded-xl border p-3.5 cursor-pointer transition-colors ${
                        selected
                          ? 'border-brand bg-white ring-1 ring-brand/20'
                          : 'border-gray-200 bg-white hover:border-brand/40'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="memberView"
                          checked={selected}
                          onChange={() =>
                            setS({
                              ...s,
                              pricingDisplay: { ...pricingDisplay, memberView: opt.value },
                            })
                          }
                          className="mt-1 accent-brand"
                        />
                        <div>
                          <div className="text-sm font-bold text-gray-900">{opt.title}</div>
                          <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{opt.desc}</p>
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Preview */}
          <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5 space-y-3">
            <div className="text-xs font-bold text-gray-500">쇼핑몰 화면 미리보기 (예: 일반가 100,000원 / 회원가 80,000원)</div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-1.5">
                <div className="text-xs font-semibold text-gray-500">비회원 고객 화면</div>
                {pricingDisplay.guestView === 'both' ? (
                  <div className="space-y-0.5 tabular-nums">
                    <div className="text-base font-extrabold text-gray-900">일반가 100,000원</div>
                    <div className="text-xs font-bold text-brand-dark">회원가 80,000원</div>
                  </div>
                ) : (
                  <div className="text-base font-extrabold text-gray-900 tabular-nums">일반가 100,000원</div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-brand/30 p-4 space-y-1.5">
                <div className="text-xs font-semibold text-brand-dark">회원 자격 고객 화면</div>
                {pricingDisplay.memberView === 'both' ? (
                  <div className="space-y-0.5 tabular-nums">
                    <div className="text-xs text-gray-400 line-through">일반가 100,000원</div>
                    <div className="text-base font-extrabold text-brand-dark">회원가 80,000원 (20%↓)</div>
                  </div>
                ) : (
                  <div className="text-base font-extrabold text-brand-dark tabular-nums">회원가 80,000원</div>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => saveSettings(s, '회원 · 가격 표시 설정이 Firestore에 저장되었습니다.')}
              disabled={busy}
              className="h-11 px-6 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50"
            >
              가격 표시 설정 저장
            </button>
          </div>
        </div>
      )}

      {tab === 'portone' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-brand" />
                PortOne(포트원) V2 결제 키 설정
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                포트원 콘솔에서 발급받은 V2 연동 키를 입력하면 장바구니 결제 시 테스트/실결제 PortOne 결제창이 바로 실행됩니다.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                portone.live
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
              }`}
            >
              {portone.live ? 'PortOne V2 연동 활성' : '현재 테스트 시뮬레이션(미연동)'}
            </span>
          </div>

          <div className="rounded-xl bg-gray-50 border border-gray-200 p-4 text-xs text-gray-600 space-y-1.5 leading-relaxed">
            <div className="font-bold text-gray-800">포트원 콘솔(admin.portone.io)에서 채널 키 추가 방법</div>
            <div>1. 왼쪽 메뉴 <b>결제 연동 → 연동 관리 → + 채널 추가</b>에서 <b>V2</b> 선택 후 기본 PG(KG이니시스 등) 채널을 추가합니다.</div>
            <div>2. <b>토스페이</b>나 <b>페이코(PAYCO)</b>를 전용 버튼으로 추가하려면, 같은 화면에서 <b>+ 채널 추가</b>로 각각 채널(V2)을 더 만든 뒤 아래 추가 채널 키 칸에 붙여넣으세요.</div>
            <div>3. <b>결제 연동 → 연동 정보</b> 화면의 <b>Store ID</b>와 <b>V2 API Secret</b>도 함께 입력하고 저장하세요.</div>
          </div>

          {portone.fromEnv && (
            <div className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-2.5 leading-relaxed">
              <b>Secrets(환경변수)가 최우선으로 적용 중입니다.</b> 아래 입력란에는 현재 적용된 키가 표시되며, 아래에서 수정·저장하더라도 Secrets에 등록된 항목은 Secrets 값이 우선 사용됩니다.
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Store ID (상점 아이디)">
              <input
                className={`${inputCls} font-mono`}
                value={portone.storeId}
                onChange={e => setPortone({ ...portone, storeId: e.target.value })}
                placeholder="store-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              />
            </Field>
            <Field label="기본 Channel Key (신용카드·계좌·KG이니시스 등)">
              <input
                className={`${inputCls} font-mono`}
                value={portone.channelKey}
                onChange={e => setPortone({ ...portone, channelKey: e.target.value })}
                placeholder="channel-key-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              />
            </Field>
            <Field label="토스페이 / 토스페이먼츠 Channel Key (선택)">
              <input
                className={`${inputCls} font-mono`}
                value={portone.tossChannelKey}
                onChange={e => setPortone({ ...portone, tossChannelKey: e.target.value })}
                placeholder="channel-key-... (토스 간편결제 채널 추가 시)"
              />
            </Field>
            <Field label="페이코(PAYCO) Channel Key (선택)">
              <input
                className={`${inputCls} font-mono`}
                value={portone.paycoChannelKey}
                onChange={e => setPortone({ ...portone, paycoChannelKey: e.target.value })}
                placeholder="channel-key-... (페이코 간편결제 채널 추가 시)"
              />
            </Field>
            <div className="sm:col-span-2 rounded-xl border border-brand/30 bg-brand-soft/40 p-4 space-y-2">
              <Field label="통합 간편인증 · 본인인증 Channel Key (PASS · 카카오톡 · 네이버 · 토스 일괄 활성화)">
                <input
                  className={`${inputCls} font-mono`}
                  value={portone.identityChannelKey}
                  onChange={e => setPortone({ ...portone, identityChannelKey: e.target.value })}
                  placeholder="channel-key-... (KG이니시스 통합인증 / 다날 본인인증 채널 키)"
                />
              </Field>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                포트원 콘솔 → <b>결제 연동 → 연동 관리 → + 채널 추가(V2)</b>에서 <b>KG이니시스(통합인증)</b> 또는 <b>다날(본인인증)</b> 채널 1개만 추가해 위 칸에 넣으면 <b>PASS · 카카오톡 · 네이버 · 토스</b> 앱 간편인증 가입·로그인이 한 번에 모두 켜집니다.
              </p>
            </div>
            <Field label="V2 API Secret">
              <input
                type="password"
                className={`${inputCls} font-mono`}
                value={portone.apiSecret}
                onChange={e => setPortone({ ...portone, apiSecret: e.target.value })}
                placeholder="포트원 V2 API Secret 입력"
              />
            </Field>
            <Field label="Webhook Secret (선택)">
              <input
                type="password"
                className={`${inputCls} font-mono`}
                value={portone.webhookSecret}
                onChange={e => setPortone({ ...portone, webhookSecret: e.target.value })}
                placeholder="whsec_... (웹훅 설정 시)"
              />
            </Field>
          </div>

          <div className="border-t border-gray-200 pt-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-gray-900">
                  카카오 로그인 · 네이버 로그인 직접 OAuth 연동 (선택)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  위 PortOne 통합인증 채널 대신(또는 함께) 카카오·네이버 개발자센터 OAuth 앱을 직접 연결할 때 입력합니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/auth/callback`);
                  setCopiedRedirect(true);
                  setTimeout(() => setCopiedRedirect(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-gray-200 bg-gray-50 text-xs font-semibold text-gray-700 hover:bg-gray-100"
              >
                {copiedRedirect ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedRedirect ? 'Redirect URI 복사됨' : `Redirect URI 복사 (${window.location.origin}/auth/callback)`}
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="카카오 REST API 키 (Client ID)">
                <input
                  className={`${inputCls} font-mono`}
                  value={socialAuth.kakaoClientId}
                  onChange={e => setSocialAuth({ ...socialAuth, kakaoClientId: e.target.value })}
                  placeholder="카카오 개발자센터 REST API 키"
                />
              </Field>
              <Field label="카카오 Client Secret (사용 시 선택)">
                <input
                  type="password"
                  className={`${inputCls} font-mono`}
                  value={socialAuth.kakaoClientSecret}
                  onChange={e => setSocialAuth({ ...socialAuth, kakaoClientSecret: e.target.value })}
                  placeholder="카카오 보안 Client Secret"
                />
              </Field>
              <Field label="네이버 Client ID">
                <input
                  className={`${inputCls} font-mono`}
                  value={socialAuth.naverClientId}
                  onChange={e => setSocialAuth({ ...socialAuth, naverClientId: e.target.value })}
                  placeholder="네이버 개발자센터 Client ID"
                />
              </Field>
              <Field label="네이버 Client Secret">
                <input
                  type="password"
                  className={`${inputCls} font-mono`}
                  value={socialAuth.naverClientSecret}
                  onChange={e => setSocialAuth({ ...socialAuth, naverClientSecret: e.target.value })}
                  placeholder="네이버 개발자센터 Client Secret"
                />
              </Field>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={testPortOne}
              disabled={busy}
              className="h-10 px-4 rounded-xl border border-gray-300 bg-white text-gray-800 text-xs font-bold hover:bg-gray-50 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              <PlugZap className="w-4 h-4 text-brand" />
              API Secret 연결 테스트
            </button>
            <button
              type="button"
              onClick={savePortOne}
              disabled={busy}
              className="h-11 px-6 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50"
            >
              결제 · 간편인증 설정 저장
            </button>
          </div>
        </div>
      )}

      {tab === 'shop' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="쇼핑몰 이름"><input className={inputCls} value={s.shop.name} onChange={e => setS({ ...s, shop: { ...s.shop, name: e.target.value } })} /></Field>
            <Field label="상호명"><input className={inputCls} value={s.shop.companyName} onChange={e => setS({ ...s, shop: { ...s.shop, companyName: e.target.value } })} /></Field>
            <Field label="대표자명"><input className={inputCls} value={s.shop.ceo} onChange={e => setS({ ...s, shop: { ...s.shop, ceo: e.target.value } })} /></Field>
            <Field label="사업자등록번호"><input className={inputCls} value={s.shop.businessNo} onChange={e => setS({ ...s, shop: { ...s.shop, businessNo: e.target.value } })} placeholder="000-00-00000" /></Field>
            <Field label="통신판매업 신고번호"><input className={inputCls} value={s.shop.mailOrderNo} onChange={e => setS({ ...s, shop: { ...s.shop, mailOrderNo: e.target.value } })} /></Field>
            <Field label="건강기능식품 일반판매업 신고번호"><input className={inputCls} value={s.shop.healthFoodNo} onChange={e => setS({ ...s, shop: { ...s.shop, healthFoodNo: e.target.value } })} /></Field>
            <Field label="고객센터 전화"><input className={inputCls} value={s.shop.csPhone} onChange={e => setS({ ...s, shop: { ...s.shop, csPhone: e.target.value } })} /></Field>
            <Field label="고객센터 이메일"><input className={inputCls} value={s.shop.csEmail} onChange={e => setS({ ...s, shop: { ...s.shop, csEmail: e.target.value } })} /></Field>
            <Field label="고객센터 운영시간"><input className={inputCls} value={s.shop.csHours} onChange={e => setS({ ...s, shop: { ...s.shop, csHours: e.target.value } })} /></Field>
            <Field label="개인정보보호책임자"><input className={inputCls} value={s.shop.privacyOfficer} onChange={e => setS({ ...s, shop: { ...s.shop, privacyOfficer: e.target.value } })} /></Field>
          </div>
          <Field label="사업장 주소"><input className={inputCls} value={s.shop.address} onChange={e => setS({ ...s, shop: { ...s.shop, address: e.target.value } })} /></Field>
          <div className="flex justify-end">
            <button onClick={() => saveSettings(s, '쇼핑몰 기본 정보가 Firestore에 저장되었습니다.')} disabled={busy} className="h-11 px-6 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50">
              쇼핑몰 정보 저장
            </button>
          </div>
        </div>
      )}

      {tab === 'assistant' && (
        <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6">
          <div>
            <h2 className="text-base font-bold text-gray-900">제품 검색 (상담창) 설정</h2>
            <p className="text-xs text-gray-500 mt-0.5">제품 질문은 Firestore의 제품 정보·키워드·FAQ를 사용하고, 배송·교환·결제 등 공통 질문은 아래 FAQ로 답합니다.</p>
          </div>

          <Field label="첫 인사말">
            <textarea rows={2} className={textareaCls} value={s.assistant.greeting} onChange={e => setS({ ...s, assistant: { ...s.assistant, greeting: e.target.value } })} />
          </Field>
          <Field label="추천 질문 버튼 (한 줄에 하나씩)">
            <textarea
              rows={4}
              className={textareaCls}
              value={s.assistant.suggestions.join('\n')}
              onChange={e => setS({ ...s, assistant: { ...s.assistant, suggestions: e.target.value.split('\n').map(v => v.trim()).filter(Boolean) } })}
            />
          </Field>

          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-xs font-bold text-gray-700">쇼핑몰 공통 FAQ</div>
                <div className="text-[11px] text-gray-400">답변에서 <code>{'{fee}'}</code>, <code>{'{threshold}'}</code>, <code>{'{jeju}'}</code>, <code>{'{returnFee}'}</code>, <code>{'{csPhone}'}</code> 변수를 쓸 수 있습니다.</div>
              </div>
              <button
                type="button"
                onClick={() => setS({ ...s, assistant: { ...s.assistant, faqs: [...s.assistant.faqs, { id: `faq-${Date.now()}`, q: '', a: '', keywords: [] }] } })}
                className="text-xs font-bold text-brand"
              >
                + FAQ 추가
              </button>
            </div>
            <div className="space-y-3">
              {s.assistant.faqs.map((f, idx) => (
                <div key={f.id || idx} className="border border-gray-200 rounded-xl p-4 bg-gray-50 space-y-2">
                  <div className="flex gap-2">
                    <input className={inputCls} placeholder="질문" value={f.q} onChange={e => updateFaq(idx, { q: e.target.value })} />
                    <button type="button" onClick={() => setS({ ...s, assistant: { ...s.assistant, faqs: s.assistant.faqs.filter((_, i) => i !== idx) } })} className="px-3 h-10 rounded-lg border border-gray-200 bg-white text-xs text-red-500 shrink-0">삭제</button>
                  </div>
                  <textarea rows={2} className={textareaCls} placeholder="답변" value={f.a} onChange={e => updateFaq(idx, { a: e.target.value })} />
                  <input
                    className={inputCls}
                    placeholder="매칭 키워드 (쉼표 구분)"
                    value={f.keywords.join(', ')}
                    onChange={e => updateFaq(idx, { keywords: e.target.value.split(',').map(v => v.trim()).filter(Boolean) })}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end">
            <button onClick={() => saveSettings(s, '제품 검색 FAQ 설정이 Firestore에 저장되었습니다.')} disabled={busy} className="h-11 px-6 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50">
              제품 검색 설정 저장
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-gray-600 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
