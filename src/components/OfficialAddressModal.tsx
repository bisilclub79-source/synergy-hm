import { useEffect, useRef, useState } from 'react';
import { MapPin, RefreshCw, ShieldCheck, X } from 'lucide-react';
import type { OfficialAddressProof } from '../lib/koreanAddress';

export interface SelectedOfficialAddress {
  zip: string;
  address1: string;
  proof: OfficialAddressProof;
}

interface DaumPostcodeData {
  zonecode: string;
  address: string;
  roadAddress: string;
  jibunAddress: string;
  autoRoadAddress?: string;
  autoJibunAddress?: string;
  userSelectedType: 'R' | 'J';
  bname?: string;
  bcode?: string;
  buildingCode?: string;
  buildingName?: string;
  apartment?: 'Y' | 'N';
}

declare global {
  interface Window {
    daum?: {
      Postcode: new (options: {
        oncomplete: (data: DaumPostcodeData) => void;
        onresize?: (size: { width: number; height: number }) => void;
        width?: string | number;
        height?: string | number;
      }) => {
        embed: (element: HTMLElement, options?: { autoClose?: boolean }) => void;
      };
    };
  }
}

const DAUM_POSTCODE_SRC =
  'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';

let scriptPromise: Promise<void> | null = null;

function loadDaumPostcodeScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.daum?.Postcode) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${DAUM_POSTCODE_SRC}"]`,
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          scriptPromise = null;
          reject(new Error('주소 검색 스크립트를 불러오지 못했습니다.'));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement('script');
    script.src = DAUM_POSTCODE_SRC;
    script.async = true;
    script.onload = () => {
      if (window.daum?.Postcode) resolve();
      else {
        scriptPromise = null;
        reject(new Error('주소 검색 모듈 초기화에 실패했습니다.'));
      }
    };
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('주소 검색 서비스 연결에 실패했습니다.'));
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSelect: (result: SelectedOfficialAddress) => void;
}

/**
 * 인앱 임베드 방식의 대한민국 정식 우편번호/도로명주소 검색 모달 (window.open 미사용).
 * 행정안전부·우정사업본부 연계 다음(카카오) 우편번호 DB에서 정식 주소·우편번호·법정동코드·건물관리번호를 반환합니다.
 */
export function OfficialAddressModal({ open, onClose, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError('');

    loadDaumPostcodeScript()
      .then(() => {
        if (cancelled) return;
        const container = containerRef.current;
        if (!container || !window.daum?.Postcode) {
          setError('주소 검색 화면을 준비하지 못했습니다.');
          setLoading(false);
          return;
        }
        container.innerHTML = '';
        const postcode = new window.daum.Postcode({
          width: '100%',
          height: '100%',
          oncomplete: (data) => {
            const baseRoad = (data.roadAddress || data.autoRoadAddress || '').trim();
            const baseJibun = (data.jibunAddress || data.autoJibunAddress || '').trim();
            const primaryBase =
              data.userSelectedType === 'R'
                ? baseRoad || data.address || baseJibun
                : baseJibun || data.address || baseRoad;

            const extras: string[] = [];
            if (data.bname && /[동|로|가]$/.test(data.bname)) {
              extras.push(data.bname);
            }
            if (data.buildingName && data.apartment === 'Y') {
              extras.push(data.buildingName);
            }
            const extraSuffix =
              data.userSelectedType === 'R' && extras.length > 0
                ? ` (${extras.join(', ')})`
                : '';

            const finalAddress1 = `${primaryBase}${extraSuffix}`.trim();
            const proof: OfficialAddressProof = {
              source: 'daum_postcode',
              zonecode: data.zonecode,
              roadAddress: baseRoad || primaryBase,
              jibunAddress: baseJibun || undefined,
              bcode: data.bcode || undefined,
              buildingCode: data.buildingCode || undefined,
              buildingName: data.buildingName || undefined,
            };

            onSelectRef.current({
              zip: data.zonecode,
              address1: finalAddress1,
              proof,
            });
            onCloseRef.current();
          },
        });
        postcode.embed(container, { autoClose: false });
        setLoading(false);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setError(err?.message || '정식 주소 검색 서비스를 불러오지 못했습니다.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, retryTick]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-4">
      <div
        className="absolute inset-0 bg-black/55 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative bg-white rounded-2xl w-full max-w-lg h-[min(600px,88vh)] flex flex-col shadow-2xl overflow-hidden border border-gray-200">
        <div className="flex items-center justify-between px-4 sm:px-5 h-14 border-b border-gray-200 shrink-0 bg-white">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-brand-soft text-brand-dark flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-gray-900 truncate">
                대한민국 정식 주소 검색
              </h3>
              <p className="text-[11px] text-gray-500 truncate">
                도로명·건물명·지번으로 검색하여 정식 주소를 선택해 주세요
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2 bg-emerald-50/80 border-b border-emerald-100 flex items-center gap-1.5 text-[11px] text-emerald-800 shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span>
            행정안전부 도로명주소 DB와 연동된 공식 주소 선택 시 자동으로 정식 주소 인증이 완료됩니다.
          </span>
        </div>

        <div className="relative flex-1 bg-white overflow-hidden">
          {loading && !error && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-xs text-gray-500 bg-white z-10">
              <RefreshCw className="w-5 h-5 animate-spin text-brand" />
              <span>정식 우편번호 검색창을 불러오는 중입니다…</span>
            </div>
          )}
          {error ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center space-y-3 bg-white z-10">
              <p className="text-sm font-bold text-gray-800">{error}</p>
              <p className="text-xs text-gray-500">
                네트워크 상태를 확인한 뒤 다시 시도해 주세요.
              </p>
              <button
                type="button"
                onClick={() => setRetryTick((t) => t + 1)}
                className="h-9 px-4 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand-dark inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                다시 불러오기
              </button>
            </div>
          ) : (
            <div ref={containerRef} className="w-full h-full" />
          )}
        </div>
      </div>
    </div>
  );
}
