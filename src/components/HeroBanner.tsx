import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import unifiedProargiImg from '../assets/images/hero_unified_proargi_1797569509525.jpg';
import unifiedProguardImg from '../assets/images/hero_unified_proguard_1797569512531.jpg';
import unifiedSynerbeetImg from '../assets/images/hero_unified_synerbeet_1797569515486.jpg';
import unifiedMegaOnepackImg from '../assets/images/hero_unified_megaonepack_1797569517275.jpg';
import { displayName } from '../productNames';
import { Product } from '../types';
import { useI18n } from '../i18n';
import { useAuth } from '../lib/auth';
import { useCatalog } from '../store/catalog';
import { getVisiblePrices } from '../lib/pricing';

interface HeroBannerProps {
  products: Product[];
  onSelectCategory: (category: string | null) => void;
  onOpenProduct: (product: Product) => void;
  onScrollToCatalog: () => void;
}

interface HeroSlide {
  id: string;
  kicker: string;
  headline: string;
  description: string;
  primaryCta: string;
  secondaryCta: string;
  category: string;
  targetProductId: string;
  targetNameHints: string[];
  heroImage: string;
  surfaceHex: string;
  fallbackGradient: string;
  seamBlend: string;
  mobileTextGlaze: string;
  kickerClass: string;
  headlineClass: string;
  descriptionClass: string;
  primaryCtaClass: string;
  secondaryCtaClass: string;
  featuredLabelClass: string;
  featuredTextClass: string;
  featuredPriceClass: string;
}

const SWIPE_THRESHOLD_PX = 40;

export function HeroBanner({
  products,
  onSelectCategory,
  onOpenProduct,
  onScrollToCatalog,
}: HeroBannerProps) {
  const { lang } = useI18n();
  const { user, isMember, memberTier } = useAuth();
  const { config } = useCatalog();
  const isKo = lang === 'ko';

  const slides: HeroSlide[] = useMemo(
    () => [
      {
        id: 'proargi-plus',
        kicker: isKo
          ? 'SYNERGY BEST SELLER · 프로알지-9 플러스'
          : 'SYNERGY BEST SELLER · PROARGI-9+',
        headline: isKo
          ? '하루 한 포로 채우는 시너지 대표 멀티비타민'
          : 'Synergy Flagship Daily Multivitamin Stick',
        description: isKo
          ? '비타민C·B6·엽산·B12 4가지 기능성을 하루 한 포에 담은 시너지 베스트셀러 데일리 영양 루틴.'
          : 'Four essential vitamin functionalities packed into one convenient daily stick formula.',
        primaryCta: isKo ? '프로알지-9 플러스 보기' : 'View ProArgi-9+',
        secondaryCta: isKo ? '코어 뉴트리션 전체보기' : 'Explore Core Nutrition',
        category: 'Core Nutrition',
        targetProductId: '2',
        targetNameHints: ['프로알지-9 플러스 멀티비타민', '프로알지'],
        heroImage: unifiedProargiImg,
        surfaceHex: '#E5D9CA',
        fallbackGradient: 'linear-gradient(135deg, #EFE6DA 0%, #DFCEB9 100%)',
        seamBlend:
          'linear-gradient(90deg, #E5D9CA 0%, rgba(229,217,202,0.82) 8%, rgba(229,217,202,0) 24%)',
        mobileTextGlaze:
          'linear-gradient(90deg, rgba(233,222,208,0.88) 0%, rgba(233,222,208,0.62) 48%, rgba(233,222,208,0) 74%)',
        kickerClass: 'text-amber-900',
        headlineClass: 'text-stone-900',
        descriptionClass: 'text-stone-700',
        primaryCtaClass:
          'bg-stone-900 hover:bg-stone-800 text-white focus-visible:outline-stone-900',
        secondaryCtaClass:
          'bg-white/80 hover:bg-white border border-stone-900/15 text-stone-900 focus-visible:outline-stone-900',
        featuredLabelClass: 'text-stone-600',
        featuredTextClass: 'text-stone-900 hover:text-black decoration-stone-500',
        featuredPriceClass: 'text-amber-900',
      },
      {
        id: 'proguard',
        kicker: isKo
          ? 'DAILY IMMUNE CARE · 프로알지-9 플러스 프로가드'
          : 'DAILY IMMUNE CARE · PROGUARD',
        headline: isKo
          ? '1포로 챙기는 4중 기능성 & 아연 면역 루틴'
          : 'Daily Zinc Immunity & 4-in-1 Functional Nutrition',
        description: isKo
          ? '정상적인 면역기능과 세포분열에 필요한 아연 100%를 상큼한 혼합베리향으로 간편하게 섭취하세요.'
          : '100% daily zinc for normal immune function in a crisp mixed-berry stick.',
        primaryCta: isKo ? '프로가드 자세히 보기' : 'View ProGuard',
        secondaryCta: isKo ? '코어 뉴트리션 전체보기' : 'Explore Core Nutrition',
        category: 'Core Nutrition',
        targetProductId: '12',
        targetNameHints: ['프로가드', '시너뮨'],
        heroImage: unifiedProguardImg,
        surfaceHex: '#DAF1F5',
        fallbackGradient: 'linear-gradient(135deg, #E6F7FA 0%, #C3E8EF 100%)',
        seamBlend:
          'linear-gradient(90deg, #DAF1F5 0%, rgba(218,241,245,0.82) 8%, rgba(218,241,245,0) 24%)',
        mobileTextGlaze:
          'linear-gradient(90deg, rgba(222,243,247,0.88) 0%, rgba(222,243,247,0.62) 48%, rgba(222,243,247,0) 74%)',
        kickerClass: 'text-cyan-900',
        headlineClass: 'text-slate-900',
        descriptionClass: 'text-slate-700',
        primaryCtaClass:
          'bg-cyan-800 hover:bg-cyan-900 text-white focus-visible:outline-cyan-800',
        secondaryCtaClass:
          'bg-white/80 hover:bg-white border border-cyan-900/15 text-slate-900 focus-visible:outline-cyan-800',
        featuredLabelClass: 'text-slate-600',
        featuredTextClass: 'text-slate-900 hover:text-slate-950 decoration-cyan-800/45',
        featuredPriceClass: 'text-cyan-900',
      },
      {
        id: 'synerbeet',
        kicker: isKo
          ? 'RED BEET BOTANICAL · 시너비트'
          : 'RED BEET BOTANICAL · SYNERBEET',
        headline: isKo
          ? '물에 타서 맛있게 즐기는 간편 레드비트 데일리 음료'
          : 'Crisp Daily Red Beet Botanical Drink',
        description: isKo
          ? '번거로운 손질이나 녹즙 없이 하루 한 포로 산뜻하게 즐기는 시너지 원팩 핵심 레드비트 음료.'
          : 'Enjoy red beet botanical refreshment in seconds with one easy-to-mix daily packet.',
        primaryCta: isKo ? '시너비트 자세히 보기' : 'View SynerBeet',
        secondaryCta: isKo ? '전체 제품 둘러보기' : 'Browse All Products',
        category: 'Core Nutrition',
        targetProductId: '16',
        targetNameHints: ['시너비트'],
        heroImage: unifiedSynerbeetImg,
        surfaceHex: '#EADBD8',
        fallbackGradient: 'linear-gradient(135deg, #F4E8E6 0%, #E2CCC8 100%)',
        seamBlend:
          'linear-gradient(90deg, #EADBD8 0%, rgba(234,219,216,0.82) 8%, rgba(234,219,216,0) 24%)',
        mobileTextGlaze:
          'linear-gradient(90deg, rgba(238,224,221,0.88) 0%, rgba(238,224,221,0.62) 48%, rgba(238,224,221,0) 74%)',
        kickerClass: 'text-rose-900',
        headlineClass: 'text-rose-950',
        descriptionClass: 'text-rose-950/80',
        primaryCtaClass:
          'bg-rose-800 hover:bg-rose-900 text-white focus-visible:outline-rose-800',
        secondaryCtaClass:
          'bg-white/80 hover:bg-white border border-rose-900/15 text-rose-950 focus-visible:outline-rose-800',
        featuredLabelClass: 'text-rose-950/65',
        featuredTextClass: 'text-rose-950 hover:text-black decoration-rose-900/45',
        featuredPriceClass: 'text-rose-900',
      },
      {
        id: 'mega-onepack',
        kicker: isKo
          ? 'MEGA ONE-PACK PROGRAM · 메가 원팩 다이어트'
          : 'MEGA ONE-PACK PROGRAM · COMPLETE SET',
        headline: isKo
          ? '원팩 핵심과 프로틴을 하나로 담은 집중 식단 프로그램'
          : 'Complete One-Pack & Protein Diet Program',
        description: isKo
          ? '프로알지-9 플러스·프로가드·시너비트에 맥시멈 프로틴과 컨트롤 FOS까지 통합한 체계적인 패키지 세트.'
          : 'All-in-one bundle combining ProArgi-9+, ProGuard, SynerBeet, Maximum Protein, and Control FOS.',
        primaryCta: isKo ? '메가 원팩 구성 보기' : 'View Mega One-Pack',
        secondaryCta: isKo ? '제품 패키지 전체보기' : 'Explore Packages',
        category: 'Package',
        targetProductId: 'pk3',
        targetNameHints: ['메가 원팩', '메가원팩'],
        heroImage: unifiedMegaOnepackImg,
        surfaceHex: '#CEE0D6',
        fallbackGradient: 'linear-gradient(135deg, #DFECE4 0%, #BCD4C6 100%)',
        seamBlend:
          'linear-gradient(90deg, #CEE0D6 0%, rgba(206,224,214,0.82) 8%, rgba(206,224,214,0) 24%)',
        mobileTextGlaze:
          'linear-gradient(90deg, rgba(212,229,220,0.88) 0%, rgba(212,229,220,0.62) 48%, rgba(212,229,220,0) 74%)',
        kickerClass: 'text-emerald-900',
        headlineClass: 'text-emerald-950',
        descriptionClass: 'text-emerald-950/80',
        primaryCtaClass:
          'bg-emerald-800 hover:bg-emerald-900 text-white focus-visible:outline-emerald-800',
        secondaryCtaClass:
          'bg-white/80 hover:bg-white border border-emerald-900/15 text-emerald-950 focus-visible:outline-emerald-800',
        featuredLabelClass: 'text-emerald-900/70',
        featuredTextClass: 'text-emerald-950 hover:text-black decoration-emerald-800/45',
        featuredPriceClass: 'text-emerald-900',
      },
    ],
    [isKo],
  );

  const [activeIndex, setActiveIndex] = useState(0);
  const [timerReset, setTimerReset] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    deltaX: number;
    isHorizontal: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    deltaX: 0,
    isHorizontal: false,
  });
  const suppressClickRef = useRef(false);

  // Warm browser image cache for slides 2-4 right after initial slide renders
  useEffect(() => {
    const others = [unifiedProguardImg, unifiedSynerbeetImg, unifiedMegaOnepackImg];
    const id = window.setTimeout(() => {
      others.forEach(src => {
        const img = new Image();
        img.src = src;
      });
    }, 150);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (paused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      setActiveIndex(prev => (prev + 1) % slides.length);
    }, 5800);
    return () => window.clearInterval(timer);
  }, [paused, slides.length, timerReset]);

  const targetBySlideId = useMemo(() => {
    const map: Record<string, Product | null> = {};
    for (const slide of slides) {
      map[slide.id] =
        products.find(p => p.id === slide.targetProductId) ||
        products.find(p => slide.targetNameHints.some(h => p.name.includes(h))) ||
        products.find(p => p.category === slide.category) ||
        null;
    }
    return map;
  }, [products, slides]);

  const currentSlide = slides[activeIndex] ?? slides[0];
  const currentTarget = targetBySlideId[currentSlide.id] ?? null;
  const targetPriceInfo = currentTarget
    ? getVisiblePrices(currentTarget, memberTier, config.pricingDisplay, Boolean(user))
    : null;

  const goPrev = () => {
    setActiveIndex(prev => (prev - 1 + slides.length) % slides.length);
    setTimerReset(t => t + 1);
  };

  const goNext = () => {
    setActiveIndex(prev => (prev + 1) % slides.length);
    setTimerReset(t => t + 1);
  };

  const beginSwipe = (clientX: number, clientY: number) => {
    dragRef.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      deltaX: 0,
      isHorizontal: false,
    };
    setPaused(true);
  };

  const moveSwipe = (clientX: number, clientY: number) => {
    const d = dragRef.current;
    if (!d.active) return;
    const dx = clientX - d.startX;
    const dy = clientY - d.startY;
    if (!d.isHorizontal) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        d.isHorizontal = true;
      } else {
        d.active = false;
        setDragOffsetX(0);
        setPaused(false);
        return;
      }
    }
    d.deltaX = dx;
    const clamped = Math.max(-72, Math.min(72, dx * 0.45));
    setDragOffsetX(clamped);
  };

  const endSwipe = () => {
    const d = dragRef.current;
    if (!d.active) {
      setDragOffsetX(0);
      return;
    }
    const { deltaX, isHorizontal } = d;
    d.active = false;
    d.isHorizontal = false;
    d.deltaX = 0;
    setDragOffsetX(0);
    setPaused(false);

    if (isHorizontal && Math.abs(deltaX) >= SWIPE_THRESHOLD_PX) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 250);
      if (deltaX < 0) {
        goNext();
      } else {
        goPrev();
      }
    }
  };

  const handlePrimaryAction = () => {
    if (suppressClickRef.current) return;
    if (currentTarget) {
      onOpenProduct(currentTarget);
      return;
    }
    onSelectCategory(currentSlide.category);
  };

  const handleSecondaryAction = () => {
    if (suppressClickRef.current) return;
    if (currentSlide.id === 'synerbeet') {
      onScrollToCatalog();
      return;
    }
    onSelectCategory(currentSlide.category);
  };

  const handleProductClick = (item: Product | null) => {
    if (suppressClickRef.current || !item) return;
    onOpenProduct(item);
  };

  return (
    <section
      aria-label={isKo ? '주요 프로모션 배너' : 'Featured Storefront Campaigns'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => {
        endSwipe();
        setPaused(false);
      }}
      onTouchStart={e => {
        const touch = e.touches[0];
        if (touch) beginSwipe(touch.clientX, touch.clientY);
      }}
      onTouchMove={e => {
        const touch = e.touches[0];
        if (touch) moveSwipe(touch.clientX, touch.clientY);
      }}
      onTouchEnd={endSwipe}
      onTouchCancel={endSwipe}
      onMouseDown={e => {
        if (e.button !== 0) return;
        if ((e.target as HTMLElement)?.closest('button, a')) return;
        beginSwipe(e.clientX, e.clientY);
      }}
      onMouseMove={e => {
        if (!dragRef.current.active) return;
        moveSwipe(e.clientX, e.clientY);
      }}
      onMouseUp={endSwipe}
      className="relative w-full overflow-hidden border-b border-gray-200 select-none touch-pan-y cursor-grab active:cursor-grabbing transition-colors duration-500"
      style={{ backgroundColor: currentSlide.surfaceHex }}
    >
      <div
        className="relative min-h-[245px] sm:min-h-[390px] lg:h-[440px] flex items-center"
        style={{
          transform: dragOffsetX ? `translate3d(${dragOffsetX}px, 0, 0)` : undefined,
          transition: dragOffsetX ? 'none' : 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {slides.map((slide, idx) => {
          const isActive = idx === activeIndex;
          const imgFailed = failedImages[slide.id];
          const slideTarget = targetBySlideId[slide.id] ?? null;

          return (
            <div
              key={slide.id}
              aria-hidden={!isActive}
              className={`absolute inset-0 transition-opacity duration-500 ease-out ${
                isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
              }`}
              style={{
                background: imgFailed ? slide.fallbackGradient : slide.surfaceHex,
              }}
            >
              {/* Single Unified 16:9 Studio Photograph (Background + Grounded Real Product Together) */}
              <div className="absolute right-0 inset-y-0 h-full aspect-[16/9] max-w-none">
                {!imgFailed && (
                  <img
                    src={slide.heroImage}
                    alt={slide.headline}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    fetchPriority={idx === 0 ? 'high' : 'auto'}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onError={() => setFailedImages(prev => ({ ...prev, [slide.id]: true }))}
                    className="w-full h-full object-cover object-right select-none pointer-events-none"
                  />
                )}

                {/* Seamless left-edge wall feather for wide viewports */}
                <div
                  className="hidden sm:block absolute inset-0 pointer-events-none"
                  style={{ background: slide.seamBlend }}
                />

                {/* Clickable hotspot over the integrated product area on the right */}
                {slideTarget && (
                  <button
                    type="button"
                    onClick={() => handleProductClick(slideTarget)}
                    aria-label={`${displayName(slideTarget, lang)} ${isKo ? '상세보기' : 'Details'}`}
                    title={`${displayName(slideTarget, lang)} ${isKo ? '상세보기' : 'Details'}`}
                    className="absolute right-[3%] top-[10%] bottom-[14%] w-[44%] z-20 cursor-pointer focus:outline-none"
                  />
                )}
              </div>

              {/* Mobile-only soft matching left glaze so headline stays crisp while right product stays vibrant */}
              <div
                className="sm:hidden absolute inset-0 pointer-events-none"
                style={{ background: slide.mobileTextGlaze }}
              />
            </div>
          );
        })}

        {/* Left Editorial Copy & Actions */}
        <div className="relative z-20 w-full max-w-[64%] sm:max-w-[56%] md:max-w-[52%] px-4 sm:px-8 lg:px-12 py-5 sm:py-10 lg:py-12 pointer-events-none">
          <div className="max-w-xl space-y-2 sm:space-y-4 pointer-events-auto">
            <div
              className={`flex items-center gap-2 text-[10px] sm:text-xs font-semibold tracking-[0.14em] transition-colors duration-300 ${currentSlide.kickerClass}`}
            >
              <span>{currentSlide.kicker}</span>
            </div>

            <h2
              className={`text-[18px] sm:text-3xl lg:text-[2.3rem] font-bold leading-[1.26] sm:leading-[1.24] tracking-tight [text-wrap:balance] transition-colors duration-300 ${currentSlide.headlineClass}`}
            >
              {currentSlide.headline}
            </h2>

            <p
              className={`text-xs sm:text-[15px] leading-snug sm:leading-relaxed max-w-md lg:max-w-lg line-clamp-2 sm:line-clamp-none [text-wrap:pretty] transition-colors duration-300 ${currentSlide.descriptionClass}`}
            >
              {currentSlide.description}
            </p>

            <div className="pt-1 sm:pt-2 flex flex-wrap items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className={`h-9 sm:h-11 px-3.5 sm:px-5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 ${currentSlide.primaryCtaClass}`}
              >
                <span>{currentSlide.primaryCta}</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleSecondaryAction}
                className={`hidden sm:inline-flex h-11 px-5 rounded-lg text-sm font-medium items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-xs focus-visible:outline-2 focus-visible:outline-offset-2 ${currentSlide.secondaryCtaClass}`}
              >
                <span>{currentSlide.secondaryCta}</span>
              </button>
            </div>

            {currentTarget && (
              <div className="pt-0.5 sm:pt-2">
                <button
                  type="button"
                  onClick={() => handleProductClick(currentTarget)}
                  className={`group inline-flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs transition-colors cursor-pointer max-w-full ${currentSlide.featuredTextClass}`}
                >
                  <span className={`shrink-0 ${currentSlide.featuredLabelClass}`}>
                    {isKo ? '대표 상품' : 'Featured'}
                  </span>
                  <span aria-hidden="true" className="opacity-40">
                    ·
                  </span>
                  <span className="font-semibold underline underline-offset-4 truncate max-w-[140px] sm:max-w-xs">
                    {displayName(currentTarget, lang)}
                  </span>
                  {currentTarget.price > 0 && targetPriceInfo && (
                    <>
                      <span aria-hidden="true" className="hidden sm:inline opacity-40">
                        ·
                      </span>
                      <span
                        className={`hidden sm:inline tabular-nums font-bold shrink-0 ${currentSlide.featuredPriceClass}`}
                      >
                        {targetPriceInfo.showMember && isMember
                          ? `${targetPriceInfo.priceLabel} ${targetPriceInfo.memberPrice.toLocaleString()}원`
                          : targetPriceInfo.showMember && targetPriceInfo.showRetail
                          ? `${targetPriceInfo.retailPrice.toLocaleString()}원 · ${targetPriceInfo.priceLabel} ${targetPriceInfo.memberPrice.toLocaleString()}원`
                          : `${targetPriceInfo.activePrice.toLocaleString()}원`}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom-Right Frosted Light Arrow Controls */}
      <div className="flex items-center gap-1.5 absolute bottom-3 right-3.5 sm:bottom-5 sm:right-6 lg:right-8 z-30">
        <button
          type="button"
          onClick={goPrev}
          aria-label={isKo ? '이전 배너' : 'Previous slide'}
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/80 hover:bg-white border border-black/10 text-gray-800 shadow-xs flex items-center justify-center transition-colors backdrop-blur-xs cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="px-1.5 text-[11px] sm:text-xs font-semibold tabular-nums text-gray-800 bg-white/70 rounded-full py-0.5 backdrop-blur-xs">
          {activeIndex + 1} / {slides.length}
        </span>
        <button
          type="button"
          onClick={goNext}
          aria-label={isKo ? '다음 배너' : 'Next slide'}
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/80 hover:bg-white border border-black/10 text-gray-800 shadow-xs flex items-center justify-center transition-colors backdrop-blur-xs cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
