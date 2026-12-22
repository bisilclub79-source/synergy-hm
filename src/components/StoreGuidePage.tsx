import { ArrowLeft, Building2, Clock, Mail, Phone, ShieldCheck, Truck } from 'lucide-react';
import type { ShopConfig } from '../types';

export type GuideSectionId = 'shipping' | 'legal';

export const GUIDE_PATH_MAP: Record<GuideSectionId, string> = {
  shipping: '/guide/shipping',
  legal: '/guide/legal',
};

export function parseGuideSectionFromPath(pathname: string): GuideSectionId | null {
  if (pathname === '/guide/shipping' || pathname === '/guide/returns') return 'shipping';
  if (pathname === '/guide/legal') return 'legal';
  return null;
}

const fmtWon = (n: number) => `₩${(n || 0).toLocaleString('ko-KR')}`;

interface StoreGuidePageProps {
  section: GuideSectionId;
  shop: ShopConfig['shop'];
  shipping: ShopConfig['shipping'];
  onSelectSection: (section: GuideSectionId) => void;
  onBack: () => void;
}

const TABS: { id: GuideSectionId; title: string; icon: typeof Truck }[] = [
  { id: 'shipping', title: '배송·물류·교환·환불', icon: Truck },
  { id: 'legal', title: '제품·거래 법적', icon: ShieldCheck },
];

export function StoreGuidePage({
  section,
  shop,
  shipping,
  onSelectSection,
  onBack,
}: StoreGuidePageProps) {
  const companyName = shop.companyName || '하라생활건강';
  const address = shop.address || '(08242) 서울 구로구 고척로33길 116, 102호';
  const csPhone = shop.csPhone || '0507-1364-8960';
  const csEmail = shop.csEmail || 'cellclinic1@naver.com';
  const csHours = shop.csHours || '평일 10:00~17:00 (점심 12:00~13:00)';

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-gray-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700 hover:text-gray-950 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>쇼핑몰로 돌아가기</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="font-bold text-gray-800 tracking-[0.18em] text-sm cursor-pointer"
          >
            SYNERGY <span className="text-brand font-light">HM</span>
          </button>
        </div>
      </header>

      {/* Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Section Switcher */}
        <div className="grid sm:grid-cols-2 gap-2.5">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = section === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectSection(t.id)}
                className={`flex items-center gap-2.5 px-4 py-3.5 rounded-2xl border text-left text-sm font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-white border-brand text-brand-dark shadow-xs ring-1 ring-brand/20'
                    : 'bg-white/70 border-gray-200 text-gray-600 hover:bg-white hover:border-gray-300 hover:text-gray-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-brand' : 'text-gray-400'}`} />
                <span className="truncate">{t.title}</span>
              </button>
            );
          })}
        </div>

        {/* Detail Card */}
        <article className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs">
          {section === 'shipping' && (
            <>
              <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
                <div className="w-10 h-10 rounded-xl bg-brand-soft flex items-center justify-center text-brand-dark shrink-0">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-xl font-extrabold text-gray-900">배송·물류·교환·환불</h1>
                  <p className="text-xs text-gray-500 mt-0.5">출고 일정, 배송비 기준 및 전자상거래법에 따른 교환·반품·환불 안내입니다.</p>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3.5">
                <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4">
                  <div className="text-xs font-semibold text-gray-500">기본 배송비</div>
                  <div className="text-lg font-extrabold text-gray-900 mt-1 tabular-nums">{fmtWon(shipping.fee)}</div>
                </div>
                <div className="rounded-xl border border-brand/25 bg-brand-soft/40 p-4">
                  <div className="text-xs font-semibold text-brand-dark">무료배송 기준</div>
                  <div className="text-lg font-extrabold text-brand-dark mt-1 tabular-nums">{fmtWon(shipping.freeThreshold)} 이상</div>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4">
                  <div className="text-xs font-semibold text-gray-500">제주 · 도서산간 추가</div>
                  <div className="text-lg font-extrabold text-gray-900 mt-1 tabular-nums">+{fmtWon(shipping.jejuExtraFee)}</div>
                </div>
              </div>

              <div className="space-y-5 text-sm text-gray-700 leading-relaxed">
                <section className="space-y-1.5">
                  <h2 className="font-bold text-gray-900">1. 배송 및 물류 안내</h2>
                  <ul className="list-disc pl-5 space-y-1 text-gray-600">
                    <li><b>배송 방법:</b> 택배 배송 (CJ대한통운 등 국내 주요 지정 택배사)</li>
                    <li><b>출고 일정:</b> 결제 완료 확인 후 영업일 기준 1~3일 이내 순차 출고되며, 출고 후 보통 1~2영업일 내 수령하실 수 있습니다. (주말·공휴일 제외)</li>
                    <li><b>배송 조회:</b> 출고 완료 시 상단 <b>주문조회</b> 메뉴에서 실시간 배송 상태 및 운송장 번호를 확인하실 수 있습니다.</li>
                    <li><b>배송지 변경:</b> 상품 출고 전(결제완료·배송준비중 단계)에 한해 고객센터를 통해 변경 가능합니다.</li>
                  </ul>
                </section>

                <section className="space-y-1.5">
                  <h2 className="font-bold text-gray-900">2. 교환 · 반품 · 청약철회 안내</h2>
                  <ul className="list-disc pl-5 space-y-1 text-gray-600">
                    <li><b>접수 기한:</b> 「전자상거래 등에서의 소비자보호에 관한 법률」에 따라 상품 수령일로부터 <b>7일 이내</b> 청약철회 및 교환·반품 요청이 가능합니다. (표시·광고와 다른 경우 수령 후 3개월 또는 인지 후 30일 이내)</li>
                    <li><b>단순 변심 / 주문 착오:</b> 미개봉·미사용 상태에 한해 가능하며, 왕복 배송비 <b>{fmtWon(shipping.returnFee)}</b>이 부과됩니다. (제주·도서산간 추가 운임 별도)</li>
                    <li><b>상품 불량 · 파손 · 오배송:</b> 판매자({companyName})가 왕복 배송비를 전액 부담합니다.</li>
                  </ul>
                </section>

                <section className="space-y-1.5">
                  <h2 className="font-bold text-gray-900">3. 교환 · 반품이 제한되는 경우</h2>
                  <ul className="list-disc pl-5 space-y-1 text-gray-600">
                    <li>건강기능식품·일반식품·화장품의 외부 포장 또는 봉인 라벨을 개봉·훼손하였거나 일부 섭취·사용한 경우</li>
                    <li>고객 부주의로 상품이 파손·변질되거나 수령 후 7일이 경과하여 재판매가 곤란한 경우</li>
                  </ul>
                </section>

                <section className="space-y-1.5">
                  <h2 className="font-bold text-gray-900">4. 환불 처리 기간 및 반품 주소</h2>
                  <p className="text-gray-600">
                    반품 상품 회수 및 검수 완료 후 신용·체크카드는 카드사 영업일 기준 3~5일 이내 승인 취소되며, 계좌이체·가상계좌 환불은 영업일 기준 2~3일 이내 지정 계좌로 입금됩니다.
                  </p>
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs text-gray-600 space-y-1 mt-2">
                    <div><b className="text-gray-800">반품처:</b> {companyName}</div>
                    <div><b className="text-gray-800">반품 주소:</b> {address}</div>
                    <div><b className="text-gray-800">고객센터:</b> {csPhone} ({csHours}) / {csEmail}</div>
                  </div>
                </section>
              </div>
            </>
          )}

          {section === 'legal' && (
            <>
              <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
                <div className="w-10 h-10 rounded-xl bg-brand-soft flex items-center justify-center text-brand-dark shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-xl font-extrabold text-gray-900">제품·거래 법적</h1>
                  <p className="text-xs text-gray-500 mt-0.5">건강기능식품·화장품 관련 법적 표시사항 및 결제 취소·환불 기준입니다.</p>
                </div>
              </div>

              <div className="space-y-5 text-sm text-gray-700 leading-relaxed">
                <section className="space-y-1.5">
                  <h2 className="font-bold text-gray-900">1. 건강기능식품 및 제품 표시 안내</h2>
                  <ul className="list-disc pl-5 space-y-1 text-gray-600">
                    <li>건강기능식품은 질병의 예방 및 치료를 위한 의약품이 아닙니다.</li>
                    <li>전 제품은 시너지월드와이드코리아(주) 공식 제품 기준 정보를 바탕으로 안내되며, 실제 섭취·사용 전 제품 실물 라벨의 원재료명·섭취량·섭취방법 및 주의사항을 반드시 확인하시기 바랍니다.</li>
                    <li>특이체질·알레르기 체질이거나 임산부·수유부, 질환 치료 및 의약품 복용 중인 경우 섭취 전 전문가와 상담하시기 바랍니다.</li>
                  </ul>
                </section>

                <section className="space-y-1.5">
                  <h2 className="font-bold text-gray-900">2. 결제 취소 및 환불 처리 기간</h2>
                  <ul className="list-disc pl-5 space-y-1 text-gray-600">
                    <li><b>신용·체크카드 결제:</b> 반품 회수 및 검수 완료(또는 출고 전 취소) 후 카드사 영업일 기준 3~5일 이내 승인 취소됩니다.</li>
                    <li><b>계좌이체 · 가상계좌 환불:</b> 검수 완료 후 영업일 기준 2~3일 이내 지정하신 환불 계좌로 입금됩니다.</li>
                    <li><b>간편결제:</b> 각 간편결제사(토스페이·페이코 등) 정책에 따라 영업일 기준 2~5일 이내 환불 처리됩니다.</li>
                  </ul>
                </section>

                <section className="space-y-1.5">
                  <h2 className="font-bold text-gray-900">3. 소비자 분쟁 해결 기준</h2>
                  <p className="text-gray-600">
                    본 몰에서 거래되는 상품과 관련한 분쟁은 「전자상거래 등에서의 소비자보호에 관한 법률」 및 공정거래위원회 고시 「소비자분쟁해결기준」에 따라 공정하고 신속하게 처리됩니다.
                  </p>
                </section>
              </div>
            </>
          )}

          {/* Customer Support Footer Box */}
          <div className="pt-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-gray-400" />
                {companyName}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-gray-400" />
                {csPhone}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
                {csHours}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-gray-400" />
                {csEmail}
              </span>
            </div>
          </div>
        </article>
      </main>
    </div>
  );
}
