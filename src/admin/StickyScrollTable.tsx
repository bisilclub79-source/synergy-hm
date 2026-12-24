import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';

interface StickyScrollTableProps {
  children: React.ReactNode;
  /** 테이블 상하 스크롤 영역 최대 높이 클래스 */
  maxHeightClass?: string;
  /** 하단 고정 바 우측에 배치할 액션 버튼들 */
  footerActions?: React.ReactNode;
  /** 하단 고정 바 좌측 보조 안내 텍스트 */
  footerHint?: React.ReactNode;
}

/**
 * 상하(세로) 스크롤을 테이블 내부 영역으로 분리하고,
 * 항상 화면 하단에 고정된 좌우(가로) 스크롤 슬라이더·빠른 이동 버튼 및 액션 버튼을 제공합니다.
 */
export function StickyScrollTable({
  children,
  maxHeightClass = 'max-h-[calc(100vh-280px)] min-h-[300px]',
  footerActions,
  footerHint,
}: StickyScrollTableProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [scrollState, setScrollState] = useState({
    scrollLeft: 0,
    maxScrollLeft: 0,
    scrollTop: 0,
    maxScrollTop: 0,
  });

  const syncMetrics = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    const maxScrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
    setScrollState({
      scrollLeft: Math.min(maxScrollLeft, Math.round(el.scrollLeft)),
      maxScrollLeft: Math.round(maxScrollLeft),
      scrollTop: Math.min(maxScrollTop, Math.round(el.scrollTop)),
      maxScrollTop: Math.round(maxScrollTop),
    });
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    syncMetrics();

    const onScroll = () => syncMetrics();
    el.addEventListener('scroll', onScroll, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => syncMetrics());
      ro.observe(el);
      if (el.firstElementChild) {
        ro.observe(el.firstElementChild);
      }
    }
    window.addEventListener('resize', syncMetrics);

    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', syncMetrics);
      ro?.disconnect();
    };
  }, [syncMetrics, children]);

  const scrollHorizontallyTo = (left: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ left, behavior: 'smooth' });
  };

  const scrollHorizontallyBy = (delta: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = scrollRef.current;
    if (!el) return;
    const val = Number(e.target.value);
    el.scrollLeft = val;
    setScrollState((prev) => ({ ...prev, scrollLeft: val }));
  };

  const scrollVerticallyTo = (top: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top, behavior: 'smooth' });
  };

  const hasHorizontal = scrollState.maxScrollLeft > 4;
  const hasVertical = scrollState.maxScrollTop > 4;

  return (
    <div className="flex flex-col">
      {/* 상하 + 좌우 스크롤 뷰포트 (테이블 헤더는 sticky top-0 으로 상단 고정) */}
      <div ref={scrollRef} className={`overflow-auto ${maxHeightClass}`}>
        {children}
      </div>

      {/* 하단 고정 컨트롤 바: 좌우 스크롤 슬라이더 + 상하 빠른 이동 + 페이지 하단 버튼 */}
      {(hasHorizontal || hasVertical || footerActions || footerHint) && (
        <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur border-t border-gray-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-[0_-4px_12px_-4px_rgba(0,0,0,0.06)]">
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            {hasHorizontal && (
              <div className="flex items-center gap-1.5 flex-1 min-w-[240px] max-w-xl">
                <span className="text-[11px] font-bold text-gray-500 whitespace-nowrap mr-0.5">
                  좌우 스크롤
                </span>
                <button
                  type="button"
                  onClick={() => scrollHorizontallyTo(0)}
                  disabled={scrollState.scrollLeft <= 0}
                  title="맨 왼쪽으로"
                  className="h-7 w-7 rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-35 inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ChevronsLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollHorizontallyBy(-360)}
                  disabled={scrollState.scrollLeft <= 0}
                  title="왼쪽으로 이동"
                  className="h-7 px-2 rounded-md border border-gray-200 bg-white text-[11px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-35 inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>좌</span>
                </button>

                <input
                  type="range"
                  min={0}
                  max={Math.max(1, scrollState.maxScrollLeft)}
                  value={scrollState.scrollLeft}
                  onChange={handleSliderChange}
                  aria-label="테이블 좌우 스크롤 위치"
                  className="flex-1 min-w-[90px] h-2 bg-gray-200 rounded-lg accent-brand cursor-pointer"
                />

                <button
                  type="button"
                  onClick={() => scrollHorizontallyBy(360)}
                  disabled={scrollState.scrollLeft >= scrollState.maxScrollLeft - 1}
                  title="오른쪽으로 이동"
                  className="h-7 px-2 rounded-md border border-gray-200 bg-white text-[11px] font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-35 inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                >
                  <span>우</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollHorizontallyTo(scrollState.maxScrollLeft)}
                  disabled={scrollState.scrollLeft >= scrollState.maxScrollLeft - 1}
                  title="맨 오른쪽으로"
                  className="h-7 w-7 rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 disabled:opacity-35 inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <ChevronsRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {hasVertical && (
              <div className="inline-flex items-center gap-1 pl-1 border-l border-gray-200">
                <button
                  type="button"
                  onClick={() => scrollVerticallyTo(0)}
                  disabled={scrollState.scrollTop <= 0}
                  title="목록 맨 위로"
                  className="h-7 px-2 rounded-md border border-gray-200 bg-white text-[11px] font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <ArrowUpToLine className="w-3 h-3" />
                  <span>맨 위</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollVerticallyTo(scrollState.maxScrollTop)}
                  disabled={scrollState.scrollTop >= scrollState.maxScrollTop - 1}
                  title="목록 맨 아래로"
                  className="h-7 px-2 rounded-md border border-gray-200 bg-white text-[11px] font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <ArrowDownToLine className="w-3 h-3" />
                  <span>맨 아래</span>
                </button>
              </div>
            )}

            {footerHint && <div className="text-[11px] text-gray-500">{footerHint}</div>}
          </div>

          {footerActions && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">{footerActions}</div>
          )}
        </div>
      )}
    </div>
  );
}
