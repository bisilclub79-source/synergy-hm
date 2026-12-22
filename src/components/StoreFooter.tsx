import { useState } from 'react';
import { FileText, X } from 'lucide-react';
import type { ShopConfig } from '../types';
import type { GuideSectionId } from './StoreGuidePage';

type PolicyDoc = 'terms' | 'privacy' | null;

interface StoreFooterProps {
  shop: ShopConfig['shop'];
  shipping: ShopConfig['shipping'];
  footerNote?: string;
  onOpenGuide?: (section: GuideSectionId) => void;
}

export function StoreFooter({ shop, onOpenGuide }: StoreFooterProps) {
  const [policy, setPolicy] = useState<PolicyDoc>(null);

  const companyName = shop.companyName || '하라생활건강';
  const ceo = shop.ceo || '이건엽';
  const businessNo = shop.businessNo || '359-79-00460';
  const address = shop.address || '(08242) 서울 구로구 고척로33길 116, 102호';
  const csPhone = shop.csPhone || '0507-1364-8960';
  const csEmail = shop.csEmail || 'cellclinic1@naver.com';
  const csHours = shop.csHours || '평일 10:00~17:00 (점심 12:00~13:00)';
  const privacyOfficer = shop.privacyOfficer || '이건엽';

  return (
    <>
      <footer className="border-t border-gray-200 bg-gray-50/70 mt-10 px-4 sm:px-8 lg:px-10 py-8 text-xs text-gray-500">
        <div className="space-y-6">
          {/* 상단 브랜드 & 바로가기 링크 */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-200">
            <div className="flex items-center gap-3">
              <div className="font-bold text-gray-800 tracking-[0.18em] text-sm">
                SYNERGY <span className="text-brand font-light">HM</span>
              </div>
              <span className="text-[11px] text-gray-400">
                시너지에이치엠 · 운영사 {companyName}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <button
                type="button"
                onClick={() => setPolicy('terms')}
                className="text-gray-600 hover:text-gray-900 font-medium cursor-pointer"
              >
                이용약관
              </button>
              <button
                type="button"
                onClick={() => setPolicy('privacy')}
                className="text-gray-700 hover:text-gray-900 font-bold cursor-pointer"
              >
                개인정보처리방침
              </button>
              <button
                type="button"
                onClick={() => onOpenGuide?.('shipping')}
                className="text-gray-600 hover:text-gray-900 font-medium cursor-pointer"
              >
                배송·물류·교환·환불
              </button>
              <button
                type="button"
                onClick={() => onOpenGuide?.('legal')}
                className="text-gray-600 hover:text-gray-900 font-medium cursor-pointer"
              >
                제품·거래 법적
              </button>
            </div>
          </div>

          {/* 사업자 정보 */}
          <div className="space-y-1.5 text-[11px] text-gray-500 leading-relaxed">
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <strong className="font-semibold text-gray-700">상호명:</strong> {companyName}
              </span>
              <span>
                <strong className="font-semibold text-gray-700">대표자:</strong> {ceo}
              </span>
              <span>
                <strong className="font-semibold text-gray-700">사업자등록번호:</strong> {businessNo}
              </span>
              {shop.mailOrderNo && (
                <span>
                  <strong className="font-semibold text-gray-700">통신판매업 신고번호:</strong> {shop.mailOrderNo}
                </span>
              )}
              {shop.healthFoodNo && (
                <span>
                  <strong className="font-semibold text-gray-700">건강기능식품 판매업 신고번호:</strong> {shop.healthFoodNo}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <strong className="font-semibold text-gray-700">업태:</strong> 도매 및 소매업, 협회 및 단체, 수리 및 기타 개인서비스업
              </span>
              <span>
                <strong className="font-semibold text-gray-700">종목:</strong> 전자상거래 소매업, 그 외 기타 달리 분류되지 않은 개인 서비스업
              </span>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <strong className="font-semibold text-gray-700">사업장 주소:</strong> {address}
              </span>
              <span>
                <strong className="font-semibold text-gray-700">고객센터:</strong> {csPhone} ({csHours})
              </span>
              <span>
                <strong className="font-semibold text-gray-700">이메일:</strong> {csEmail}
              </span>
            </div>
            <p className="text-gray-400 pt-1">
              Copyright © {new Date().getFullYear()} {companyName}. All rights reserved.
            </p>
          </div>
        </div>
      </footer>

      {/* 약관 · 정책 상세 모달 */}
      {policy && (
        <div
          className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setPolicy(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-gray-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-bold text-gray-900 text-sm">
                <FileText className="w-4 h-4 text-brand" />
                {policy === 'terms' && '전자상거래 표준 이용약관'}
                {policy === 'privacy' && '개인정보처리방침'}
              </div>
              <button
                type="button"
                onClick={() => setPolicy(null)}
                className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500"
                aria-label="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto text-xs text-gray-600 leading-relaxed space-y-4">
              {policy === 'terms' && (
                <>
                  <section className="space-y-1">
                    <h3 className="font-bold text-gray-900">제1조 (목적)</h3>
                    <p>
                      본 약관은 {companyName}(이하 “회사”)이 운영하는 인터넷 쇼핑몰(이하 “몰”)에서 제공하는 상품의 구매 및 관련 서비스 이용과 관련하여 회사와 이용자 간의 권리·의무 및 책임사항을 규정함을 목적으로 합니다.
                    </p>
                  </section>
                  <section className="space-y-1">
                    <h3 className="font-bold text-gray-900">제2조 (주문 및 계약의 성립)</h3>
                    <p>
                      이용자는 몰이 정한 절차에 따라 상품 선택, 배송지 입력, 결제수단 선택 후 구매를 신청하며, 회사가 결제를 확인하고 주문 접수 안내를 발송함으로써 매매계약이 성립합니다.
                    </p>
                  </section>
                  <section className="space-y-1">
                    <h3 className="font-bold text-gray-900">제3조 (대금 지급 방법 및 배송)</h3>
                    <p>
                      구매 대금은 신용·체크카드, 간편결제, 실시간 계좌이체, 가상계좌 등 몰에서 지원하는 결제수단으로 지급할 수 있습니다. 회사는 결제 확인 후 영업일 기준 1~3일 이내 출고 절차를 진행합니다.
                    </p>
                  </section>
                  <section className="space-y-1">
                    <h3 className="font-bold text-gray-900">제4조 (청약철회 및 환불)</h3>
                    <p>
                      이용자는 「전자상거래 등에서의 소비자보호에 관한 법률」에 따라 상품을 공급받은 날로부터 7일 이내에 청약철회를 요청할 수 있습니다. 단, 이용자의 책임 있는 사유로 상품이 멸실·훼손되거나 포장을 개봉하여 섭취·사용한 경우 청약철회가 제한됩니다.
                    </p>
                  </section>
                  <section className="space-y-1">
                    <h3 className="font-bold text-gray-900">제5조 (면책 및 소비자분쟁 해결)</h3>
                    <p>
                      회사는 건강기능식품 및 일반식품·화장품의 관련 법령과 표시·광고 기준을 준수하며, 상품·거래와 관련한 분쟁 발생 시 고객센터({csPhone} / {csEmail})를 통해 신속히 해결합니다.
                    </p>
                  </section>
                </>
              )}

              {policy === 'privacy' && (
                <>
                  <section className="space-y-1">
                    <h3 className="font-bold text-gray-900">1. 수집하는 개인정보 항목</h3>
                    <p>
                      {companyName}는 회원가입, 상품 주문, 배송 및 고객 상담을 위해 이름, 연락처(휴대폰 번호), 이메일, 배송지 주소, 결제 및 주문 기록을 수집합니다.
                    </p>
                  </section>
                  <section className="space-y-1">
                    <h3 className="font-bold text-gray-900">2. 개인정보의 이용 목적</h3>
                    <p>
                      수집된 정보는 본인 확인, 주문 상품 결제 및 배송 처리, 배송 현황 안내, 교환·반품·환불 민원 처리 및 법령상 의무 이행을 위해서만 사용됩니다.
                    </p>
                  </section>
                  <section className="space-y-1">
                    <h3 className="font-bold text-gray-900">3. 보유 및 이용 기간</h3>
                    <p>
                      회원 탈퇴 또는 목적 달성 시 지체 없이 파기하되, 「전자상거래법」 등 관계 법령에 따라 계약·청약철회·대금결제·재화공급 기록은 5년, 소비자 불만 및 분쟁처리 기록은 3년간 보관합니다.
                    </p>
                  </section>
                  <section className="space-y-1">
                    <h3 className="font-bold text-gray-900">4. 개인정보 제3자 제공 및 위탁</h3>
                    <p>
                      원활한 배송 및 결제를 위해 택배사(배송에 필요한 성명·연락처·주소) 및 결제대행사(PortOne 및 연동 PG사)에 필요한 최소한의 범위 내에서 업무를 위탁할 수 있습니다.
                    </p>
                  </section>
                  <section className="space-y-1">
                    <h3 className="font-bold text-gray-900">5. 개인정보보호책임자</h3>
                    <p>
                      책임자: {privacyOfficer} · 전화: {csPhone} · 이메일: {csEmail}
                    </p>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
