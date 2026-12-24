import { useState } from 'react';
import {
  Check,
  CloudUpload,
  Copy,
  Database,
  ExternalLink,
  HardDrive,
  LogIn,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { navigateApp } from '../lib/navigation';
import { BOOTSTRAPPED_ADMIN_EMAIL, FIREBASE_CONFIG_SUMMARY } from '../lib/firebase';
import { STORAGE_RULES_SNIPPET } from '../lib/firebaseStorage';
import {
  fetchAllProductsAdmin,
  migrateProductImagesToStorage,
  syncAllCatalogAndImagesToFirebase,
  type StorageMigrationProgress,
} from '../lib/firestoreStore';
import { batchGenerateSevenDetailPosters } from '../lib/detailPosterGenerator';

interface Props {
  onCompleted?: () => void;
  compact?: boolean;
}

export function FirebaseSyncPanel({ onCompleted, compact = false }: Props) {
  const { user, isAdmin, authReady, signInWithGoogle } = useAuth();
  const authLoading = !authReady;
  const [busy, setBusy] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [progress, setProgress] = useState<StorageMigrationProgress | null>(null);
  const [err, setErr] = useState('');
  const [needsStorageRules, setNeedsStorageRules] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const handleLogin = async () => {
    setAuthBusy(true);
    setErr('');
    try {
      await signInWithGoogle();
    } catch (e: any) {
      if (e?.code !== 'auth/popup-closed-by-user') {
        setErr(e?.message || 'Google 로그인에 실패했습니다.');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleFullSync = async () => {
    setBusy(true);
    setErr('');
    setDoneMsg('');
    setNeedsStorageRules(false);
    try {
      const res = await syncAllCatalogAndImagesToFirebase((p) => setProgress(p));
      setDoneMsg(
        `완료! 제품 ${res.seed.count}개가 Firestore에 저장되었고, 이미지 파일 ${res.storage.migrated + res.storage.skipped}개가 Firebase Storage에 실제 파일로 보관되었습니다.`,
      );
      onCompleted?.();
    } catch (e: any) {
      const msg = e?.message || 'Firebase 저장 중 오류가 발생했습니다.';
      setErr(msg);
      if (msg.includes('Storage') || msg.includes('권한') || msg.includes('storage/unauthorized')) {
        setNeedsStorageRules(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRetryImagesOnly = async () => {
    setBusy(true);
    setErr('');
    setDoneMsg('');
    setNeedsStorageRules(false);
    try {
      const products = await fetchAllProductsAdmin();
      const res = await migrateProductImagesToStorage(products, (p) => setProgress(p));
      setDoneMsg(
        `Firebase Storage 이미지 파일 업로드 완료! (신규 업로드 ${res.migrated}개 · 기존 완료 ${res.skipped}개 · 실패 ${res.failed}개)`,
      );
      onCompleted?.();
    } catch (e: any) {
      const msg = e?.message || 'Storage 업로드 중 오류가 발생했습니다.';
      setErr(msg);
      if (msg.includes('Storage') || msg.includes('권한') || msg.includes('storage/unauthorized')) {
        setNeedsStorageRules(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleBatchSevenPosters = async () => {
    setBusy(true);
    setErr('');
    setDoneMsg('');
    setNeedsStorageRules(false);
    try {
      const products = await fetchAllProductsAdmin();
      const res = await batchGenerateSevenDetailPosters(products, (p) =>
        setProgress({
          ...p,
          phase: 'storage',
        }),
      );
      setDoneMsg(
        `상세페이지 7장 이미지 파일 Firebase Storage 저장 완료! (신규·업데이트 ${res.migrated}개 제품 · 기존 7장 보유 ${res.skipped}개 · 실패 ${res.failed}개)`,
      );
      onCompleted?.();
    } catch (e: any) {
      const msg = e?.message || '상세페이지 7장 이미지 저장 중 오류가 발생했습니다.';
      setErr(msg);
      if (msg.includes('Storage') || msg.includes('권한') || msg.includes('storage/unauthorized')) {
        setNeedsStorageRules(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const copyRules = () => {
    navigator.clipboard.writeText(STORAGE_RULES_SNIPPET);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const pct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.done / progress.total) * 100))
      : 0;

  return (
    <div
      className={`bg-white border border-gray-200 rounded-2xl ${
        compact ? 'p-5' : 'max-w-2xl mx-auto p-6 sm:p-8 my-8'
      } space-y-5 shadow-sm`}
    >
      <div className="space-y-2">
        <div className="inline-flex items-center gap-2 text-xs font-bold text-brand-dark bg-brand-soft px-3 py-1 rounded-full">
          <Database className="w-3.5 h-3.5" />
          Firebase 실시간 데이터베이스 · 파일 저장소
        </div>
        <h2 className="text-xl font-bold text-gray-900">
          {compact
            ? '제품 정보 + 실제 이미지 파일 Firebase 일괄 저장'
            : 'Firebase에 아직 등록된 제품이 없습니다'}
        </h2>
        <p className="text-sm text-gray-500 leading-relaxed">
          이 쇼핑몰은 브라우저 메모리가 아닌 <b>Firebase Firestore</b>와{' '}
          <b>Firebase Storage</b>에서 직접 데이터를 불러와 모든 기기에서 동일하게 동기화합니다.
          아래 버튼 한 번으로 전체 제품 정보(103개)를 Firestore에 저장하고, 제품 이미지(93개)를
          실제 이미지 파일로 Firebase Storage에 업로드할 수 있습니다.
        </p>
      </div>

      {!authLoading && !user && (
        <div className="rounded-xl bg-gray-50 border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-gray-600">
            보안 규칙상 제품·이미지 저장은 관리자 계정(<b>{BOOTSTRAPPED_ADMIN_EMAIL}</b>) 로그인 후
            실행할 수 있습니다.
          </div>
          <button
            type="button"
            onClick={handleLogin}
            disabled={authBusy}
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-50"
          >
            <LogIn className="w-4 h-4" />
            {authBusy ? '로그인 중…' : '관리자 Google 로그인'}
          </button>
        </div>
      )}

      {!authLoading && user && !isAdmin && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-800">
          현재 로그인된 계정(<b>{user.email}</b>)은 일반 회원입니다. 초기 데이터 저장을 위해 관리자
          계정(<b>{BOOTSTRAPPED_ADMIN_EMAIL}</b>)으로 로그인해 주세요.
        </div>
      )}

      {!authLoading && isAdmin && (
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleFullSync}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-brand text-white text-sm font-bold hover:bg-brand-dark disabled:opacity-50 transition-colors"
          >
            <CloudUpload className="w-4 h-4" />
            {busy ? 'Firebase에 저장 중…' : '전체 제품 + 대표 이미지 Firebase 저장'}
          </button>
          <button
            type="button"
            onClick={handleBatchSevenPosters}
            disabled={busy}
            className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black disabled:opacity-50 transition-colors"
          >
            <HardDrive className="w-4 h-4" />
            {busy ? '7장씩 생성 중…' : '전체 상세페이지(7장씩) 제작 · Firebase 저장'}
          </button>
          <a
            href="/admin"
            onClick={(e) => {
              e.preventDefault();
              navigateApp('/admin');
            }}
            className="inline-flex items-center justify-center h-11 px-4 rounded-xl border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            관리자 콘솔 열기
          </a>
        </div>
      )}

      {busy && progress && (
        <div className="rounded-xl bg-brand-soft/60 border border-brand/25 p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-800 gap-2">
            <span className="inline-flex items-center gap-1.5 truncate">
              {progress.phase === 'firestore' ? (
                <Database className="w-3.5 h-3.5 text-brand shrink-0" />
              ) : (
                <HardDrive className="w-3.5 h-3.5 text-brand shrink-0" />
              )}
              {progress.phase === 'firestore' ? '1단계 Firestore 저장: ' : '2단계 Storage 파일 업로드: '}
              {progress.currentName}
            </span>
            <span className="shrink-0 font-mono">
              {progress.done}/{progress.total} ({pct}%)
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white overflow-hidden">
            <div
              className="h-full bg-brand transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          {progress.phase === 'storage' && (
            <div className="text-[11px] text-gray-500">
              실제 이미지 파일 업로드 완료 {progress.migrated}개 · 기존 Storage {progress.skipped}개
              {progress.failed > 0 ? ` · 실패 ${progress.failed}개` : ''}
            </div>
          )}
        </div>
      )}

      {doneMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-800">
          {doneMsg}
        </div>
      )}

      {err && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 space-y-3">
          <div>{err}</div>
          {needsStorageRules && (
            <div className="bg-white border border-red-200 rounded-xl p-4 space-y-3 text-gray-800">
              <div className="text-xs font-bold text-gray-900">
                1단계 Firestore 제품 저장은 완료되었으며, Firebase Storage 파일 업로드를 위해 아래 규칙을 한 번 게시해 주세요:
              </div>
              <pre className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-[11px] font-mono overflow-x-auto text-gray-800">
                {STORAGE_RULES_SNIPPET}
              </pre>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={copyRules}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-gray-200 text-xs font-semibold hover:bg-gray-50"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? '규칙 복사됨' : 'Storage 규칙 복사'}
                </button>
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_CONFIG_SUMMARY.projectId}/storage/rules`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-gray-900 text-white text-xs font-semibold hover:bg-black"
                >
                  Firebase Storage Rules 열기 <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={handleRetryImagesOnly}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-brand text-white text-xs font-bold hover:bg-brand-dark disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  게시 후 이미지 파일 업로드 재시도
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
