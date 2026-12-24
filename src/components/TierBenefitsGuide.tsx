import { useEffect } from 'react';
import { Award, Check, LogIn } from 'lucide-react';
import { formatKRW } from '../i18n';
import { useAuth } from '../lib/auth';
import {
  ALL_MEMBERSHIP_STAGES,
  formatTierRuleBenefit,
  getTierRules,
  MEMBERSHIP_STAGE_LABEL,
  previewTierSamplePrice,
  resolveEffectiveMemberRule,
} from '../lib/pricing';
import { useCatalog } from '../store/catalog';
import type { ActiveMembershipTier, MemberTier, PricingDisplaySettings } from '../types';

const STAGE_DESCRIPTIONS: Record<ActiveMembershipTier, string> = {
  guest: '비회원 주문 시 일반가 적용',
  basic: '회원가입 즉시 자동 부여되는 기본 멤버십',
  welcome: '베이직 다음 단계 웰컴 멤버십 혜택',
  premium: '우수 고객 전용 프리미엄 멤버십 혜택',
  vip: '최상위 VIP 멤버십 최대 할인 혜택',
};

interface TierBenefitsGuideProps {
  pricingDisplay?: PricingDisplaySettings;
  currentTier: ActiveMembershipTier;
  isLoggedIn: boolean;
  onRequestSignup?: () => void;
  compact?: boolean;
}

export function TierBenefitsGuide({
  pricingDisplay,
  currentTier,
  isLoggedIn,
  onRequestSignup,
  compact = false,
}: TierBenefitsGuideProps) {
  const tierRules = getTierRules(pricingDisplay);
  const sampleRetail = 100000;
  const activeTier: ActiveMembershipTier = isLoggedIn ? currentTier : 'guest';
  const activeRule = resolveEffectiveMemberRule(activeTier, pricingDisplay);

  return (
    <div className="space-y-4">
      {/* Current User Tier Summary */}
      <div className="rounded-xl border border-gray-200 bg-gray-50/90 p-4 flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="text-xs font-medium text-gray-500">
            {isLoggedIn ? '현재 적용 중인 나의 등급 혜택' : '현재 비회원 상태 · 회원가입 시 베이직 즉시 적용'}
          </div>
          <div className="text-sm sm:text-base font-extrabold text-gray-900 truncate">
            {activeRule.appliedLabel}
          </div>
        </div>
        {!isLoggedIn && onRequestSignup && (
          <button
            type="button"
            onClick={onRequestSignup}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-gray-900 text-white text-xs font-bold hover:bg-black transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>가입하고 혜택받기</span>
          </button>
        )}
      </div>

      {/* 5-Stage Progression Overview */}
      <div className="text-xs text-gray-500 flex flex-wrap items-center gap-1.5">
        <span className="font-semibold text-gray-700">등급 단계:</span>
        <span>비회원</span>
        <span aria-hidden="true">→</span>
        <span>회원(베이직)</span>
        <span aria-hidden="true">→</span>
        <span>회원(웰컴)</span>
        <span aria-hidden="true">→</span>
        <span>회원(프리미엄)</span>
        <span aria-hidden="true">→</span>
        <span>회원(VIP)</span>
      </div>

      {/* 5-Stage Discount Table */}
      <div className="rounded-xl border border-gray-200 overflow-hidden divide-y divide-gray-100 bg-white">
        {ALL_MEMBERSHIP_STAGES.map((stage, idx) => {
          const isCurrent = activeTier === stage;
          const isGuest = stage === 'guest';
          const rule = !isGuest ? tierRules[stage as MemberTier] : null;
          const benefitText = isGuest ? '일반가 (0%)' : formatTierRuleBenefit(rule!);
          const samplePrice = isGuest
            ? sampleRetail
            : previewTierSamplePrice(sampleRetail, rule!, 70000);

          return (
            <div
              key={stage}
              className={`px-4 ${compact ? 'py-3' : 'py-3.5'} flex items-center justify-between gap-3 transition-colors ${
                isCurrent ? 'bg-brand-soft/60' : 'bg-white'
              }`}
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono text-gray-400 tabular-nums shrink-0">
                    0{idx + 1}
                  </span>
                  <span
                    className={`text-sm font-bold whitespace-nowrap ${
                      isCurrent ? 'text-brand-dark' : 'text-gray-900'
                    }`}
                  >
                    {MEMBERSHIP_STAGE_LABEL[stage]}
                  </span>
                  {isCurrent && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-brand-dark whitespace-nowrap shrink-0">
                      <Check className="w-3 h-3" />
                      <span>현재 등급</span>
                    </span>
                  )}
                  {!isLoggedIn && stage === 'basic' && (
                    <span className="text-[11px] font-semibold text-brand-dark whitespace-nowrap shrink-0">
                      · 가입 즉시 적용
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 pl-6 truncate">
                  {STAGE_DESCRIPTIONS[stage]}
                </p>
              </div>

              <div className="text-right shrink-0 tabular-nums">
                <div
                  className={`text-sm font-extrabold whitespace-nowrap ${
                    isGuest ? 'text-gray-500' : isCurrent ? 'text-brand-dark' : 'text-gray-900'
                  }`}
                >
                  {benefitText}
                </div>
                <div className="text-[11px] text-gray-400 whitespace-nowrap">
                  10만원 기준 {formatKRW(samplePrice)}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-gray-500 leading-relaxed">
        신규 회원가입 즉시 회원(베이직) 등급이 부여되어 회원 할인가로 구매하실 수 있으며, 일부 특별 기획 상품은 상품별 개별 회원가가 우선 적용될 수 있습니다.
      </p>
    </div>
  );
}

/**
 * 최초 회원가입 / 첫 로그인 시 1회만 노출되는 등급별 할인율 안내 팝업 모달.
 * 하단 '닫기' 버튼을 누르면 localStorage + Firestore(users/{uid}.tierPopupSeen)에 영구 기록되어 다시 표시되지 않습니다.
 */
export function TierWelcomeModal() {
  const { user, profile, authReady, memberTier, showTierWelcomePopup, dismissTierWelcomePopup } = useAuth();
  const { config } = useCatalog();

  const isVisible = Boolean(
    authReady &&
      user &&
      profile &&
      profile.uid === user.uid &&
      showTierWelcomePopup &&
      !profile.tierPopupSeen,
  );

  useEffect(() => {
    if (!isVisible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissTierWelcomePopup();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isVisible, dismissTierWelcomePopup]);

  if (!isVisible) return null;

  const displayName = profile?.displayName || user?.displayName || '회원';

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tier-welcome-title"
    >
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={() => dismissTierWelcomePopup()}
      />
      <div className="relative w-full max-w-lg bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-gray-100">
          <div className="flex items-center gap-2 text-xs font-semibold text-brand-dark">
            <Award className="w-4 h-4 text-brand shrink-0" />
            <span>멤버십 등급별 할인 혜택 안내</span>
          </div>
          <h2
            id="tier-welcome-title"
            className="text-lg sm:text-xl font-extrabold text-gray-900 mt-1.5 tracking-tight"
          >
            {displayName}님, 환영합니다!
          </h2>
          <p className="text-xs text-gray-500 mt-1 leading-relaxed">
            회원가입과 동시에 <strong className="text-gray-800">{MEMBERSHIP_STAGE_LABEL[memberTier]}</strong> 혜택이 적용되었습니다. 단계별 할인율을 확인해 보세요.
          </p>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1">
          <TierBenefitsGuide
            pricingDisplay={config.pricingDisplay}
            currentTier={memberTier}
            isLoggedIn={true}
            compact
          />
        </div>

        {/* Bottom Close Button (One-time dismissal) */}
        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50/70 shrink-0">
          <button
            type="button"
            onClick={() => dismissTierWelcomePopup()}
            className="w-full h-11 rounded-xl bg-gray-900 text-white text-sm font-bold hover:bg-black transition-colors cursor-pointer whitespace-nowrap"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}
