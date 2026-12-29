import { useEffect } from 'react';
import { ChevronRight, LogIn, Package, X } from 'lucide-react';

interface OrderAuthGatewayModalProps {
  open: boolean;
  onClose: () => void;
  onSelectOrders: () => void;
  onSelectLogin: () => void;
}

export function OrderAuthGatewayModal({
  open,
  onClose,
  onSelectOrders,
  onSelectLogin,
}: OrderAuthGatewayModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-gray-100 overflow-hidden">
        <div className="flex items-center justify-between px-6 h-15 border-b border-gray-100">
          <h2 className="text-base font-extrabold text-gray-900">
            주문 / 배송 / 로그인
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs text-gray-500 leading-relaxed">
            원하시는 메뉴를 선택해 주세요. 회원가입 없이 구매하신 비회원도 주문내역과 배송과정을 바로 확인할 수 있습니다.
          </p>

          <div className="grid sm:grid-cols-2 gap-3.5">
            <button
              type="button"
              onClick={onSelectOrders}
              className="group flex flex-col justify-between text-left rounded-2xl border-2 border-gray-200 hover:border-brand bg-white hover:bg-brand-soft/30 p-5 min-h-[168px] transition-all cursor-pointer shadow-xs hover:shadow-md"
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-12 h-12 rounded-2xl bg-brand-soft text-brand flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Package className="w-6 h-6" />
                </div>
                <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-brand group-hover:translate-x-0.5 transition-all" />
              </div>

              <div className="mt-5 space-y-1">
                <div className="text-base font-extrabold text-gray-900 group-hover:text-brand-dark">
                  주문내역/배송과정
                </div>
                <p className="text-xs text-gray-500 leading-relaxed">
                  비회원·회원 주문 조회, 배송 단계 확인, 출고 전 배송지 변경·취소
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onSelectLogin}
              className="group flex flex-col justify-between text-left rounded-2xl border-2 border-gray-900 bg-gray-900 hover:bg-black text-white p-5 min-h-[168px] transition-all cursor-pointer shadow-xs hover:shadow-md"
            >
              <div className="flex items-center justify-between w-full">
                <div className="w-12 h-12 rounded-2xl bg-white/12 text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                  <LogIn className="w-6 h-6" />
                </div>
                <ChevronRight className="w-5 h-5 text-white/40 group-hover:text-white group-hover:translate-x-0.5 transition-all" />
              </div>

              <div className="mt-5 space-y-1">
                <div className="text-base font-extrabold text-white">
                  로그인
                </div>
                <p className="text-xs text-gray-300 leading-relaxed">
                  회원 로그인 · 간편가입 · 등급별 회원 할인 및 내 주문 자동 조회
                </p>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
