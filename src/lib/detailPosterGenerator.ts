import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { CONCERN_LABEL, LEGAL_LABEL, mergeWithMasterInfo, requiresV8DetailPosters } from '../catalog';
import type { CatalogItem, Category } from '../types';
import {
  getDetailTheme,
  hasSevenDetailPosters,
  isAutoDetailPosterUrl,
  loadCutoutProductCanvas,
} from './detailBanners';
import { db, handleFirestoreError, OperationType } from './firebase';
import { deleteStorageImage, isFirebaseStorageUrl, uploadProductImage } from './firebaseStorage';
import { buildEnrichedMetadataPatch } from './firestoreStore';

const LOGICAL_W = 860;
const SCALE = 1.8; // 1548px wide high-DPI output (crisp on retina, compact WebP per slice)
const FONT_SANS =
  '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

const bgImageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = bgImageCache.get(src);
  if (cached) return cached;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => {
      bgImageCache.delete(src);
      reject(new Error('배경 이미지를 불러오지 못했습니다.'));
    };
    img.src = src;
  });
  bgImageCache.set(src, p);
  return p;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = (text || '').split('\n');
  const out: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${cur} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        cur = candidate;
      } else if (ctx.measureText(cur).width > maxWidth) {
        let chunk = '';
        for (const ch of cur) {
          if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
            out.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        cur = chunk ? `${chunk} ${words[i]}` : words[i];
      } else {
        out.push(cur);
        cur = words[i];
      }
    }
    if (cur) out.push(cur);
  }
  return out;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const iw = img.naturalWidth || 1600;
  const ih = img.naturalHeight || 900;
  const ir = iw / ih;
  const dr = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (ir > dr) {
    sw = ih * dr;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / dr;
    sy = (ih - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function canvasToBlob(canvas: HTMLCanvasElement, mime = 'image/webp', quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else
          canvas.toBlob(
            (png) => (png ? resolve(png) : reject(new Error('이미지 변환 실패'))),
            'image/png',
          );
      },
      mime,
      quality,
    );
  });
}

function createHiDpiCanvas(logicalHeight: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(LOGICAL_W * SCALE);
  canvas.height = Math.round(logicalHeight * SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(SCALE, SCALE);
  ctx.textBaseline = 'top';
  return { canvas, ctx };
}

const CATEGORY_LABEL_KO: Record<Category, string> = {
  'Core Nutrition': '코어 뉴트리션',
  Fitness: '피트니스 · 퍼포먼스',
  'Skincare & Beauty': '스킨케어 & 뷰티',
  'Weight Management': '대사 · 바디 밸런스',
  Microbiome: '마이크로바이옴',
  "L'amara": '라마라 보태니컬 스킨케어',
  Package: '시너지 큐레이션 패키지',
  Accessories: '데일리 라이프 에센셜',
};

function buildFallbackTargets(item: CatalogItem): string[] {
  const existing = (item.targets ?? []).map((t) => t.trim()).filter(Boolean);
  if (existing.length >= 3) return existing.slice(0, 4);

  const defaultsByCategory: Record<Category, string[]> = {
    'Core Nutrition': [
      '바쁜 일상 속 부족해지기 쉬운 기초 영양 밸런스를 체계적으로 채우고 싶은 분',
      '하루 컨디션과 활력을 꾸준히 관리할 데일리 뉴트리션 루틴을 찾는 분',
      '원료부터 제조까지 검증된 글로벌 품질 기준의 영양 설계를 선호하는 분',
    ],
    Fitness: [
      '운동 전·후 에너지와 퍼포먼스 루틴을 깔끔하게 챙기고 싶은 분',
      '활동량이 많은 날에도 흔들림 없는 활력 관리가 필요한 분',
      '간편한 섭취 방식으로 언제 어디서나 피트니스 영양을 보충하고 싶은 분',
    ],
    'Skincare & Beauty': [
      '매일 자극 없이 편안하게 피부 유수분 밸런스를 케어하고 싶은 분',
      '식물 유래 보태니컬 성분 기반의 깔끔한 데일리 뷰티 루틴을 원하는 분',
      '피부 본연의 맑고 건강한 컨디션을 꾸준히 가꾸고 싶은 분',
    ],
    "L'amara": [
      '발효 보태니컬과 해양 에너지의 깊은 보습·생기 케어를 경험하고 싶은 분',
      '건조하거나 푸석해진 피부 결을 촉촉하고 매끄럽게 정돈하고 싶은 분',
      '아침·저녁 스킨케어 단계에서 프리미엄 홈 에스테틱 루틴을 원하는 분',
    ],
    'Weight Management': [
      '균형 잡힌 식단 관리와 함께 건강한 바디 밸런스 루틴을 실천하고 싶은 분',
      '불규칙한 식습관 속에서도 가볍고 규칙적인 대사 영양 관리가 필요한 분',
      '무리하지 않고 지속 가능한 웰니스 라이프스타일을 설계하고 싶은 분',
    ],
    Microbiome: [
      '장내 환경의 기초부터 정교하게 설계된 마이크로바이옴 케어를 원하는 분',
      '불규칙한 생활 습관으로 편안한 이너 밸런스 루틴이 필요한 분',
      '매일 규칙적으로 실천할 수 있는 클린 장 건강 루틴을 찾는 분',
    ],
    Package: [
      '단품 선택의 고민 없이 시너지 핵심 구성을 한 번에 시작하고 싶은 분',
      '상호 보완적인 제품 조합으로 체계적인 집중 프로그램 루틴을 원하는 분',
      '가족 또는 본인을 위한 완성도 높은 공식 큐레이션 구성을 찾는 분',
    ],
    Accessories: [
      '외출·운동·출근 시에도 시너지 제품을 위생적이고 간편하게 휴대하고 싶은 분',
      '정확한 계량과 편리한 혼합·보관으로 매일의 루틴 실천율을 높이고 싶은 분',
      '실용적인 규격과 내구성을 갖춘 시너지 공식 보틀·기어를 찾는 분',
    ],
  };

  const merged = [...existing];
  for (const fallback of defaultsByCategory[item.category] ?? defaultsByCategory['Core Nutrition']) {
    if (!merged.includes(fallback)) merged.push(fallback);
    if (merged.length >= 3) break;
  }
  return merged.slice(0, 4);
}

function buildEffectivePoints(item: CatalogItem, subCopy: string): string[] {
  const raw = [...(item.claims ?? []), ...(item.features ?? [])]
    .map((s) => s.trim())
    .filter(Boolean);
  const dedup: string[] = [];
  for (const r of raw) {
    if (!dedup.includes(r)) dedup.push(r);
  }
  const fillers = [
    item.headline || subCopy,
    `${CATEGORY_LABEL_KO[item.category]} 라인업 기준에 맞춘 체계적 포뮬러 및 규격 설계`,
    '원료 입고부터 완제품 출하까지 600여 가지 정밀 품질 관리 기준 적용',
  ];
  for (const f of fillers) {
    if (dedup.length >= 3) break;
    if (f && !dedup.includes(f)) dedup.push(f);
  }
  return dedup.slice(0, 4);
}

function buildFormulaCards(
  item: CatalogItem,
  legalText: string,
): { badge: string; title: string; value: string; desc: string }[] {
  const ings = (item.ingredients ?? []).filter((r) => r.name?.trim());
  if (ings.length > 0) {
    return ings.slice(0, 6).map((ing, idx) => ({
      badge: `INGREDIENT 0${idx + 1}`,
      title: ing.name.trim(),
      value: ing.amount?.trim() || '핵심 배합 원료',
      desc: ing.note?.trim() || `${item.name} 포뮬러를 구성하는 엄선된 원료입니다.`,
    }));
  }

  const comps = (item.components ?? []).filter((c) => c.name?.trim());
  if (comps.length > 0) {
    return comps.slice(0, 6).map((c, idx) => ({
      badge: `PROGRAM ITEM 0${idx + 1}`,
      title: c.name.trim(),
      value: `${c.qty}개 구성`,
      desc: '시너지 공식 프로그램 큐레이션에 포함된 핵심 구성 품목입니다.',
    }));
  }

  return [
    {
      badge: 'FORMULA PILLAR 01',
      title: '품목 기준 및 분류',
      value: legalText,
      desc: '국내 유통 및 표시 기준을 준수하여 투명하게 설계된 공식 품목입니다.',
    },
    {
      badge: 'FORMULA PILLAR 02',
      title: '규격 및 패키지 설계',
      value: item.spec || '공식 표준 규격',
      desc: '일상에서 위생적이고 일정하게 사용할 수 있도록 설계된 표준 규격입니다.',
    },
    {
      badge: 'FORMULA PILLAR 03',
      title: '카테고리 전문성',
      value: CATEGORY_LABEL_KO[item.category],
      desc: `${item.name}의 목적에 맞춘 시너지 월드와이드의 핵심 라인업입니다.`,
    },
    {
      badge: 'FORMULA PILLAR 04',
      title: '글로벌 품질 검증',
      value: '600+ Quality Tests',
      desc: '순도·안전성·일관성을 검증하는 자체 품질 테스트 프로세스를 거칩니다.',
    },
  ];
}

function buildRoutineSteps(item: CatalogItem): { step: string; title: string; desc: string }[] {
  const isCosmetic = item.legalType === 'cosmetic' || item.legalType === 'functionalCosmetic';
  const isAccessory = item.legalType === 'accessory';
  const isPackage = item.legalType === 'package';

  if (isCosmetic) {
    return [
      {
        step: 'STEP 01 · 피부 결 정돈',
        title: '세안 후 깨끗한 피부 상태에서 시작',
        desc: '피부 표면의 수분감을 가볍게 정돈한 뒤 적당량을 덜어 사용할 준비를 합니다.',
      },
      {
        step: 'STEP 02 · 부드러운 흡수',
        title: '피부 결을 따라 고르게 도포',
        desc:
          item.usage ||
          '얼굴 안쪽에서 바깥쪽으로 부드럽게 펴 바른 뒤 손바닥 온기로 가볍게 감싸 흡수시킵니다.',
      },
      {
        step: 'STEP 03 · 보관 및 유지',
        title: '직사광선을 피한 실온 보관',
        desc: '사용 후에는 반드시 캡을 닫아 직사광선과 고온다습한 곳을 피해 서늘한 곳에 보관하세요.',
      },
    ];
  }

  if (isAccessory) {
    return [
      {
        step: 'STEP 01 · 사용 전 세척',
        title: '첫 사용 전 가벼운 세척 및 점검',
        desc: '위생적인 사용을 위해 첫 사용 전 미온수와 중성세제로 가볍게 세척하거나 상태를 확인하세요.',
      },
      {
        step: 'STEP 02 · 일상 휴대 활용',
        title: '언제 어디서나 편리한 데일리 루틴',
        desc:
          item.usage ||
          '분말·캡슐 뉴트리션 혼합 또는 일상 외출·운동 시 간편하게 휴대하여 활용하세요.',
      },
      {
        step: 'STEP 03 · 건조 및 보관',
        title: '완전 건조 후 청결하게 보관',
        desc: '사용 후에는 물기를 완전히 건조하여 통풍이 잘되는 서늘한 곳에 보관하면 오래 유지됩니다.',
      },
    ];
  }

  if (isPackage) {
    return [
      {
        step: 'STEP 01 · 구성품 확인',
        title: '프로그램 구성 품목 및 라벨 확인',
        desc: '패키지에 포함된 각 구성 제품의 일일 권장 섭취량과 섭취 시간대를 먼저 확인합니다.',
      },
      {
        step: 'STEP 02 · 시간대별 루틴',
        title: '충분한 물과 함께 규칙적으로 섭취',
        desc:
          item.usage ||
          '아침·식전·운동 전후 등 각 구성품의 권장 가이드에 맞춰 충분한 물과 함께 섭취하세요.',
      },
      {
        step: 'STEP 03 · 직사광선 차단 보관',
        title: '서늘하고 건조한 실온 보관',
        desc: '개봉 후에는 습기와 직사광선을 피해 서늘한 곳에 보관하고 권장 기간 내 꾸준히 섭취하세요.',
      },
    ];
  }

  return [
    {
      step: 'STEP 01 · 섭취 전 확인',
      title: '1일 권장 섭취량 및 원료 확인',
      desc: '섭취 전 제품 패키지에 표기된 1회 분량과 원료명을 확인하고 충분한 물(200~250ml)을 준비합니다.',
    },
    {
      step: 'STEP 02 · 데일리 섭취 루틴',
      title: '매일 일정한 시간대에 꾸준히 섭취',
      desc:
        item.usage ||
        '제품 라벨에 표기된 권장 섭취 방법에 따라 충분한 물 또는 음료와 함께 규칙적으로 섭취하세요.',
    },
    {
      step: 'STEP 03 · 안심 보관 가이드',
      title: '직사광선 및 고온다습한 환경 회피',
      desc: '어린이의 손이 닿지 않는 서늘하고 건조한 곳에 보관하며, 개봉 후에는 가급적 빨리 섭취하세요.',
    },
  ];
}

export interface GeneratedPosterSlice {
  filename: string;
  label: string;
  blob: Blob;
}

/**
 * Always generates 7 Naver Brand Store style 860px vertical editorial poster images (.webp):
 * 01) Hero Studio Podium Poster
 * 02) Morning Lifestyle Empathy & Recommended Target Audience Poster
 * 03) Key Check Points & Functional Design Poster
 * 04) Botanical Extraction Science & Core Ingredients Poster
 * 05) Daily Nutrition Reference Infographic & Formula Spec Sheet Poster
 * 06) 3-Step Daily Intake/Application Routine & Storage Guide Poster
 * 07) 50-Year Manufacturing Quality Assurance Lab & Official Legal Notice Poster
 */
export async function generateDetailPosterBlobs(
  item: CatalogItem,
): Promise<GeneratedPosterSlice[]> {
  const theme = getDetailTheme(item.category);
  const [heroBg, lifestyleBg, scienceBg, trustBg, cutout] = await Promise.all([
    loadImage(theme.heroBackdrop),
    loadImage(theme.lifestyleBackdrop),
    loadImage(theme.scienceBackdrop),
    loadImage(theme.trustBackdrop),
    item.imageUrl ? loadCutoutProductCanvas(item.imageUrl).catch(() => null) : Promise.resolve(null),
  ]);

  const slices: GeneratedPosterSlice[] = [];
  const legalText = LEGAL_LABEL[item.legalType] || '공식 제품';
  const isCosmetic = item.legalType === 'cosmetic' || item.legalType === 'functionalCosmetic';

  // ─────────────────────────────────────────────────────────────────────────────
  // SLICE 01: HERO STUDIO PODIUM POSTER
  // ─────────────────────────────────────────────────────────────────────────────
  {
    const H = 1080;
    const { canvas, ctx } = createHiDpiCanvas(H);

    ctx.fillStyle = theme.darkSurfaceHex;
    ctx.fillRect(0, 0, LOGICAL_W, H);

    const photoY = 300;
    const photoH = 650;
    drawCoverImage(ctx, heroBg, 0, photoY, LOGICAL_W, photoH);

    const topFade = ctx.createLinearGradient(0, photoY, 0, photoY + 170);
    topFade.addColorStop(0, theme.darkSurfaceHex);
    topFade.addColorStop(0.6, 'rgba(15,23,42,0.42)');
    topFade.addColorStop(1, 'rgba(15,23,42,0)');
    ctx.fillStyle = topFade;
    ctx.fillRect(0, photoY, LOGICAL_W, 175);

    const botFade = ctx.createLinearGradient(0, photoY + photoH - 130, 0, photoY + photoH);
    botFade.addColorStop(0, 'rgba(15,23,42,0)');
    botFade.addColorStop(1, theme.darkSurfaceHex);
    ctx.fillStyle = botFade;
    ctx.fillRect(0, photoY + photoH - 130, LOGICAL_W, 135);

    ctx.fillStyle = '#7DD3FC';
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${theme.seriesLabel}  ·  ${legalText}`, LOGICAL_W / 2, 54);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 42px ${FONT_SANS}`;
    const titleLines = wrapLines(ctx, item.name, 720).slice(0, 2);
    let ty = 92;
    for (const line of titleLines) {
      ctx.fillText(line, LOGICAL_W / 2, ty);
      ty += 52;
    }

    if (item.englishName) {
      ctx.fillStyle = 'rgba(255,255,255,0.58)';
      ctx.font = `600 15px ${FONT_SANS}`;
      ctx.fillText(item.englishName, LOGICAL_W / 2, ty + 2);
      ty += 28;
    }

    const headline = item.headline || theme.subCopy;
    ctx.fillStyle = 'rgba(241,245,249,0.92)';
    ctx.font = `500 18px ${FONT_SANS}`;
    const headLines = wrapLines(ctx, headline, 660).slice(0, 2);
    let hy = Math.max(ty + 14, 212);
    for (const line of headLines) {
      ctx.fillText(line, LOGICAL_W / 2, hy);
      hy += 27;
    }

    if (cutout?.canvas) {
      const maxProdW = 390;
      const maxProdH = 420;
      const cw = cutout.canvas.width;
      const ch = cutout.canvas.height;
      const ratio = Math.min(maxProdW / cw, maxProdH / ch);
      const pw = cw * ratio;
      const ph = ch * ratio;
      const px = (LOGICAL_W - pw) / 2;
      const podiumBaseY = photoY + photoH * theme.podiumYRatio + 38;
      const py = podiumBaseY - ph;

      ctx.save();
      const shadowGrad = ctx.createRadialGradient(
        LOGICAL_W / 2,
        podiumBaseY - 8,
        12,
        LOGICAL_W / 2,
        podiumBaseY - 8,
        pw * 0.48,
      );
      shadowGrad.addColorStop(0, 'rgba(15,23,42,0.44)');
      shadowGrad.addColorStop(0.6, 'rgba(15,23,42,0.16)');
      shadowGrad.addColorStop(1, 'rgba(15,23,42,0)');
      ctx.fillStyle = shadowGrad;
      ctx.setTransform(SCALE, 0, 0, SCALE * 0.22, 0, (podiumBaseY - 8) * SCALE * 0.78);
      ctx.beginPath();
      ctx.arc(LOGICAL_W / 2, podiumBaseY - 8, pw * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.shadowColor = 'rgba(15,23,42,0.34)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 14;
      ctx.drawImage(cutout.canvas, px, py, pw, ph);
      ctx.restore();
    }

    const barY = 962;
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(56, barY);
    ctx.lineTo(LOGICAL_W - 56, barY);
    ctx.stroke();

    const cols = [
      ['분류', legalText],
      ['규격 · 용량', item.spec || '상세 표기 참조'],
      ['품질 기준', '600+ Quality Tests'],
    ];
    cols.forEach(([k, v], idx) => {
      const cx = 56 + ((LOGICAL_W - 112) / 3) * (idx + 0.5);
      ctx.fillStyle = 'rgba(148,163,184,0.85)';
      ctx.font = `600 12px ${FONT_SANS}`;
      ctx.fillText(k, cx, barY + 24);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 16px ${FONT_SANS}`;
      const shortV = v.length > 20 ? `${v.slice(0, 19)}…` : v;
      ctx.fillText(shortV, cx, barY + 48);
    });

    slices.push({
      filename: 'detail-v8-01-hero.webp',
      label: '01 · 브랜드 인트로 · 대표 히어로',
      blob: await canvasToBlob(canvas),
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SLICE 02: LIFESTYLE EMPATHY & RECOMMENDED TARGET AUDIENCE
  // ─────────────────────────────────────────────────────────────────────────────
  {
    const targets = buildFallbackTargets(item);
    const concerns = (item.concerns ?? [])
      .map((c) => CONCERN_LABEL[c])
      .filter(Boolean)
      .slice(0, 5);
    const bannerH = 420;
    const H = bannerH + 170 + targets.length * 98 + (concerns.length > 0 ? 78 : 24);
    const { canvas, ctx } = createHiDpiCanvas(H);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LOGICAL_W, H);

    // Sunlit lifestyle editorial photo top banner
    drawCoverImage(ctx, lifestyleBg, 0, 0, LOGICAL_W, bannerH);
    const scrim = ctx.createLinearGradient(0, 0, 0, bannerH);
    scrim.addColorStop(0, 'rgba(15,23,42,0.52)');
    scrim.addColorStop(0.5, 'rgba(15,23,42,0.42)');
    scrim.addColorStop(1, 'rgba(15,23,42,0.86)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, 0, LOGICAL_W, bannerH);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7DD3FC';
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillText('DAILY WELLNESS CURATION', LOGICAL_W / 2, 118);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 36px ${FONT_SANS}`;
    ctx.fillText('매일의 컨디션을 바꾸는 작은 습관', LOGICAL_W / 2, 154);

    ctx.fillStyle = 'rgba(241,245,249,0.9)';
    ctx.font = `500 17px ${FONT_SANS}`;
    const subLines = wrapLines(
      ctx,
      `${item.name}과(와) 함께 일상 속 균형 잡힌 웰니스 루틴을 시작해 보세요.`,
      640,
    ).slice(0, 2);
    subLines.forEach((ln, idx) => {
      ctx.fillText(ln, LOGICAL_W / 2, 214 + idx * 26);
    });

    // Target cards section
    let y = bannerH + 54;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.accentHex;
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillText('RECOMMENDED FOR YOU', 56, y);

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 30px ${FONT_SANS}`;
    ctx.fillText('이런 분께 특히 추천합니다', 56, y + 26);

    y += 88;
    targets.forEach((tg, i) => {
      roundRectPath(ctx, 56, y, LOGICAL_W - 112, 82, 18);
      ctx.fillStyle = '#0F172A';
      ctx.fill();

      ctx.fillStyle = '#7DD3FC';
      ctx.font = `800 16px ${FONT_SANS}`;
      ctx.fillText(`CHECK 0${i + 1}`, 84, y + 31);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = `600 17px ${FONT_SANS}`;
      const tgLines = wrapLines(ctx, tg, LOGICAL_W - 290).slice(0, 2);
      if (tgLines.length === 1) {
        ctx.fillText(tgLines[0], 190, y + 30);
      } else {
        tgLines.forEach((ln, li) => ctx.fillText(ln, 190, y + 18 + li * 24));
      }
      y += 96;
    });

    if (concerns.length > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748B';
      ctx.font = `600 14px ${FONT_SANS}`;
      ctx.fillText(
        `관련 케어 키워드  ·  ${concerns.map((c) => `#${c}`).join('   ')}`,
        LOGICAL_W / 2,
        y + 18,
      );
    }

    slices.push({
      filename: 'detail-v8-02-target.webp',
      label: '02 · 라이프스타일 공감 · 추천 대상',
      blob: await canvasToBlob(canvas),
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SLICE 03: KEY CHECK POINTS & CORE DESIGN FEATURES
  // ─────────────────────────────────────────────────────────────────────────────
  {
    const effectivePoints = buildEffectivePoints(item, theme.subCopy);
    const H = 290 + effectivePoints.length * 148 + 44;
    const { canvas, ctx } = createHiDpiCanvas(H);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LOGICAL_W, H);

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, LOGICAL_W, 224);

    ctx.textAlign = 'center';
    ctx.fillStyle = theme.accentHex;
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillText('KEY CHECK POINTS', LOGICAL_W / 2, 56);

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 34px ${FONT_SANS}`;
    ctx.fillText('핵심 설계 포인트 한눈에 보기', LOGICAL_W / 2, 90);

    ctx.fillStyle = '#64748B';
    ctx.font = `500 16px ${FONT_SANS}`;
    ctx.fillText(
      `${item.name}만의 차별화된 기능성·설계 기준을 확인하세요`,
      LOGICAL_W / 2,
      144,
    );

    let y = 264;
    ctx.textAlign = 'left';
    effectivePoints.forEach((pt, idx) => {
      const cardH = 128;
      roundRectPath(ctx, 56, y, LOGICAL_W - 112, cardH, 20);
      ctx.fillStyle = idx % 2 === 0 ? '#F8FAFC' : theme.accentSoftHex;
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = theme.accentHex;
      ctx.font = `800 13px ${FONT_SANS}`;
      ctx.fillText(`POINT 0${idx + 1}`, 88, y + 26);

      ctx.fillStyle = 'rgba(15,23,42,0.12)';
      ctx.font = `900 36px ${FONT_SANS}`;
      ctx.fillText(`0${idx + 1}`, 88, y + 54);

      ctx.fillStyle = '#0F172A';
      ctx.font = `700 20px ${FONT_SANS}`;
      const lines = wrapLines(ctx, pt, LOGICAL_W - 260).slice(0, 2);
      if (lines.length === 1) {
        ctx.fillText(lines[0], 172, y + 52);
      } else {
        lines.forEach((ln, li) => {
          ctx.fillText(ln, 172, y + 38 + li * 29);
        });
      }

      y += cardH + 20;
    });

    slices.push({
      filename: 'detail-v8-03-points.webp',
      label: '03 · 핵심 체크 포인트 설계',
      blob: await canvasToBlob(canvas),
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SLICE 04: BOTANICAL EXTRACTION SCIENCE & CORE INGREDIENTS / COMPOSITION
  // ─────────────────────────────────────────────────────────────────────────────
  {
    const cards = buildFormulaCards(item, legalText);
    const rows = Math.ceil(cards.length / 2);
    const bannerH = 360;
    const H = bannerH + 110 + rows * 168 + 46;
    const { canvas, ctx } = createHiDpiCanvas(H);

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, LOGICAL_W, H);

    drawCoverImage(ctx, scienceBg, 0, 0, LOGICAL_W, bannerH);
    const sciOverlay = ctx.createLinearGradient(0, 0, 0, bannerH);
    sciOverlay.addColorStop(0, 'rgba(15,23,42,0.58)');
    sciOverlay.addColorStop(0.55, 'rgba(15,23,42,0.52)');
    sciOverlay.addColorStop(1, 'rgba(15,23,42,0.88)');
    ctx.fillStyle = sciOverlay;
    ctx.fillRect(0, 0, LOGICAL_W, bannerH);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7DD3FC';
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillText('FORMULA & RAW MATERIAL SCIENCE', LOGICAL_W / 2, 102);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 34px ${FONT_SANS}`;
    const heading04 =
      (item.ingredients ?? []).length > 0
        ? '엄선된 핵심 원료와 정교한 배합 설계'
        : item.legalType === 'package'
        ? '시너지를 완성하는 공식 프로그램 구성'
        : '원칙을 지키는 정교한 제품 설계 기준';
    ctx.fillText(heading04, LOGICAL_W / 2, 138);

    ctx.fillStyle = 'rgba(226,232,240,0.9)';
    ctx.font = `500 16px ${FONT_SANS}`;
    ctx.fillText(
      '까다로운 산지·원료 검수와 과학적 배합 비율로 완성도를 높였습니다',
      LOGICAL_W / 2,
      194,
    );

    let y = bannerH + 54;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `800 22px ${FONT_SANS}`;
    ctx.fillText(
      (item.ingredients ?? []).length > 0
        ? '핵심 원료 · 성분 상세 구성'
        : item.legalType === 'package'
        ? '패키지 포함 구성 품목'
        : '제품 핵심 설계 요소',
      56,
      y,
    );
    y += 46;

    const cardW = (LOGICAL_W - 112 - 20) / 2;
    cards.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = 56 + col * (cardW + 20);
      const cy = y + row * 164;

      roundRectPath(ctx, cx, cy, cardW, 146, 18);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = `700 11px ${FONT_SANS}`;
      ctx.fillText(c.badge, cx + 24, cy + 20);

      ctx.fillStyle = '#0F172A';
      ctx.font = `800 18px ${FONT_SANS}`;
      const tLine = wrapLines(ctx, c.title, cardW - 48)[0] || c.title;
      ctx.fillText(tLine, cx + 24, cy + 42);

      ctx.fillStyle = theme.accentHex;
      ctx.font = `800 19px ${FONT_SANS}`;
      const vLine = wrapLines(ctx, c.value, cardW - 48)[0] || c.value;
      ctx.fillText(vLine, cx + 24, cy + 72);

      ctx.fillStyle = '#64748B';
      ctx.font = `500 13px ${FONT_SANS}`;
      const dLine = wrapLines(ctx, c.desc, cardW - 48)[0] || c.desc;
      ctx.fillText(dLine, cx + 24, cy + 106);
    });

    slices.push({
      filename: 'detail-v8-04-ingredients.webp',
      label: '04 · 보태니컬 원료 과학 · 핵심 배합',
      blob: await canvasToBlob(canvas),
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SLICE 05: NUTRITION FACTS INFOGRAPHIC OR FORMULA SPECIFICATION SHEET
  // ─────────────────────────────────────────────────────────────────────────────
  {
    const nutrition = (item.nutrition ?? []).filter((r) => r.name?.trim()).slice(0, 8);
    const hasNutrition = nutrition.length > 0;
    const H = hasNutrition ? 320 + nutrition.length * 66 + 90 : 760;
    const { canvas, ctx } = createHiDpiCanvas(H);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LOGICAL_W, H);

    ctx.fillStyle = theme.darkSurfaceHex;
    ctx.fillRect(0, 0, LOGICAL_W, 210);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7DD3FC';
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillText(
      hasNutrition ? 'DAILY NUTRITION FACTS' : 'PRODUCT SPECIFICATION MATRIX',
      LOGICAL_W / 2,
      54,
    );

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 34px ${FONT_SANS}`;
    ctx.fillText(
      hasNutrition ? '1일 영양성분 기준치 인포그래픽' : '상세 규격 및 포뮬러 밸런스 시트',
      LOGICAL_W / 2,
      88,
    );

    ctx.fillStyle = 'rgba(203,213,225,0.88)';
    ctx.font = `500 15px ${FONT_SANS}`;
    ctx.fillText(
      hasNutrition
        ? '일일 섭취량 기준 영양소 함량과 기준치 대비 비율을 투명하게 안내합니다'
        : '제품 선택 전 반드시 확인해야 할 공식 분류·규격·품질 설계 기준입니다',
      LOGICAL_W / 2,
      140,
    );

    if (hasNutrition) {
      const boxY = 256;
      const boxH = nutrition.length * 64 + 54;
      roundRectPath(ctx, 56, boxY, LOGICAL_W - 112, boxH, 22);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.stroke();

      let ny = boxY + 30;
      nutrition.forEach((n) => {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 16px ${FONT_SANS}`;
        ctx.fillText(`${n.name}   ${n.amount || ''}`, 86, ny);

        if (n.pct !== undefined) {
          ctx.textAlign = 'right';
          ctx.fillStyle = n.pct >= 100 ? theme.accentHex : '#475569';
          ctx.font = `800 16px ${FONT_SANS}`;
          ctx.fillText(`${n.pct}%`, LOGICAL_W - 86, ny);
        }

        roundRectPath(ctx, 86, ny + 28, LOGICAL_W - 172, 11, 6);
        ctx.fillStyle = '#E2E8F0';
        ctx.fill();

        const pctVal = n.pct !== undefined ? Math.max(8, Math.min(100, n.pct)) : 65;
        const fillW = ((LOGICAL_W - 172) * pctVal) / 100;
        roundRectPath(ctx, 86, ny + 28, fillW, 11, 6);
        ctx.fillStyle = n.pct !== undefined && n.pct >= 100 ? theme.accentHex : '#64748B';
        ctx.fill();

        ny += 62;
      });

      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.font = `500 12px ${FONT_SANS}`;
      ctx.fillText(
        '※ 1일 영양성분 기준치에 대한 비율(%)은 2,000kcal 기준이므로 개인의 필요 열량에 따라 다를 수 있습니다.',
        LOGICAL_W / 2,
        boxY + boxH + 26,
      );
    } else {
      const specs: [string, string][] = [
        ['공식 제품명', item.englishName ? `${item.name} (${item.englishName})` : item.name],
        ['제품 라인업 · 분류', `${CATEGORY_LABEL_KO[item.category]}  ·  ${legalText}`],
        ['내용량 · 포장 규격', item.spec || '제품 본품 패키지 상세 표기 참조'],
        ['핵심 설계 방향', item.headline || theme.subCopy],
      ];

      let sy = 258;
      ctx.textAlign = 'left';
      specs.forEach(([label, val], idx) => {
        roundRectPath(ctx, 56, sy, LOGICAL_W - 112, 74, 16);
        ctx.fillStyle = idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#64748B';
        ctx.font = `700 14px ${FONT_SANS}`;
        ctx.fillText(label, 84, sy + 27);

        ctx.fillStyle = '#0F172A';
        ctx.font = `700 16px ${FONT_SANS}`;
        const vLine = wrapLines(ctx, val, LOGICAL_W - 330)[0] || val;
        ctx.fillText(vLine, 250, sy + 26);

        sy += 88;
      });

      // 3-pillar quality & balance highlight cards
      const pillars = [
        ['CLEAN STANDARD', '엄격한 원료·소재 선별'],
        ['DAILY BALANCE', '일상에 맞춘 실용적 설계'],
        ['GLOBAL TRUST', '시너지 공식 품질 검증'],
      ];
      const pw = (LOGICAL_W - 112 - 28) / 3;
      ctx.textAlign = 'center';
      pillars.forEach(([k, v], i) => {
        const px = 56 + i * (pw + 14);
        roundRectPath(ctx, px, sy + 10, pw, 88, 16);
        ctx.fillStyle = theme.accentSoftHex;
        ctx.fill();

        ctx.fillStyle = theme.accentHex;
        ctx.font = `800 12px ${FONT_SANS}`;
        ctx.fillText(k, px + pw / 2, sy + 30);

        ctx.fillStyle = '#0F172A';
        ctx.font = `700 15px ${FONT_SANS}`;
        ctx.fillText(v, px + pw / 2, sy + 54);
      });
    }

    slices.push({
      filename: 'detail-v8-05-nutrition.webp',
      label: '05 · 영양성분 · 상세 스펙 시트',
      blob: await canvasToBlob(canvas),
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SLICE 06: 3-STEP DAILY ROUTINE & STORAGE GUIDE
  // ─────────────────────────────────────────────────────────────────────────────
  {
    const steps = buildRoutineSteps(item);
    const H = 820;
    const { canvas, ctx } = createHiDpiCanvas(H);

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, LOGICAL_W, H);

    ctx.textAlign = 'center';
    ctx.fillStyle = theme.accentHex;
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillText('HOW TO USE · DAILY ROUTINE', LOGICAL_W / 2, 54);

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 34px ${FONT_SANS}`;
    ctx.fillText(
      isCosmetic ? '권장 사용 방법 및 보관 가이드' : '권장 섭취 루틴 및 보관 가이드',
      LOGICAL_W / 2,
      88,
    );

    ctx.fillStyle = '#64748B';
    ctx.font = `500 15px ${FONT_SANS}`;
    ctx.fillText(
      '올바른 방법과 보관 수칙을 지키면 제품의 가치를 더욱 온전히 경험할 수 있습니다',
      LOGICAL_W / 2,
      138,
    );

    // Primary usage highlight card
    roundRectPath(ctx, 56, 194, LOGICAL_W - 112, 132, 20);
    ctx.fillStyle = '#0F172A';
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#7DD3FC';
    ctx.font = `700 12px ${FONT_SANS}`;
    ctx.fillText('OFFICIAL USAGE GUIDE', 86, 220);

    const usageText =
      item.usage ||
      '제품 패키지 라벨에 표기된 공식 권장 섭취·사용 방법 및 일일 권장량을 확인한 후 이용하십시오.';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `600 18px ${FONT_SANS}`;
    const usageLines = wrapLines(ctx, usageText, LOGICAL_W - 172).slice(0, 2);
    usageLines.forEach((ln, li) => {
      ctx.fillText(ln, 86, 250 + li * 28);
    });

    // 3 step cards
    let sy = 354;
    steps.forEach((st) => {
      roundRectPath(ctx, 56, sy, LOGICAL_W - 112, 130, 18);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = theme.accentHex;
      ctx.font = `800 12px ${FONT_SANS}`;
      ctx.fillText(st.step, 86, sy + 22);

      ctx.fillStyle = '#0F172A';
      ctx.font = `800 19px ${FONT_SANS}`;
      ctx.fillText(st.title, 86, sy + 46);

      ctx.fillStyle = '#475569';
      ctx.font = `500 14px ${FONT_SANS}`;
      const dLines = wrapLines(ctx, st.desc, LOGICAL_W - 172).slice(0, 2);
      dLines.forEach((dl, di) => {
        ctx.fillText(dl, 86, sy + 80 + di * 20);
      });

      sy += 146;
    });

    slices.push({
      filename: 'detail-v8-06-routine.webp',
      label: '06 · 데일리 루틴 · 보관 가이드',
      blob: await canvasToBlob(canvas),
    });
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // SLICE 07: 50-YEAR MANUFACTURING QUALITY LAB & OFFICIAL CAUTIONS / LEGAL NOTICE
  // ─────────────────────────────────────────────────────────────────────────────
  {
    const rawCautions = (item.cautions ?? []).map((c) => c.trim()).filter(Boolean);
    const defaultCautions = isCosmetic
      ? [
          '화장품 사용 시 또는 사용 후 직사광선에 의하여 사용부위가 붉은 반점, 부어오름 또는 가려움증 등의 이상 증상이 있는 경우 전문의 등과 상담하십시오.',
          '상처가 있는 부위 등에는 사용을 자제하고, 어린이의 손이 닿지 않는 곳 및 직사광선을 피해서 보관하십시오.',
        ]
      : [
          '특이체질 및 알레르기 체질이신 경우 원료 성분을 확인하신 후 섭취하시기 바랍니다.',
          '임산부, 수유부, 질환 치료 중이거나 의약품을 복용 중이신 분은 섭취 전 전문가와 상담하십시오.',
        ];
    const cautions = (rawCautions.length > 0 ? rawCautions : defaultCautions).slice(0, 3);

    const labH = 490;
    const H = labH + 220 + cautions.length * 42;
    const { canvas, ctx } = createHiDpiCanvas(H);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, LOGICAL_W, H);

    // Top Full-Bleed Quality Assurance Lab Banner
    drawCoverImage(ctx, trustBg, 0, 0, LOGICAL_W, labH);
    const labOverlay = ctx.createLinearGradient(0, 0, 0, labH);
    labOverlay.addColorStop(0, 'rgba(15,23,42,0.86)');
    labOverlay.addColorStop(0.55, 'rgba(15,23,42,0.74)');
    labOverlay.addColorStop(1, 'rgba(15,23,42,0.94)');
    ctx.fillStyle = labOverlay;
    ctx.fillRect(0, 0, LOGICAL_W, labH);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7DD3FC';
    ctx.font = `700 13px ${FONT_SANS}`;
    ctx.fillText(
      'QUALITY ASSURANCE · POWERED BY NATURE’S SUNSHINE',
      LOGICAL_W / 2,
      58,
    );

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 32px ${FONT_SANS}`;
    ctx.fillText('원료부터 완제품까지 600여 가지 품질 테스트', LOGICAL_W / 2, 94);

    ctx.fillStyle = 'rgba(226,232,240,0.88)';
    ctx.font = `500 16px ${FONT_SANS}`;
    ctx.fillText(
      '미국 자체 제조 시설에서 엄격한 글로벌 품질 관리 기준 아래 생산됩니다',
      LOGICAL_W / 2,
      144,
    );

    const metrics = [
      ['1972~', '50년 이상의 허브·영양 과학 헤리티지'],
      ['600+', '원료 순도·미생물·중금속 정밀 검사'],
      ['GMP · NSF', '미국 자체 제조 설비 국제 품질 인증'],
    ];
    const mCardW = (LOGICAL_W - 112 - 32) / 3;
    metrics.forEach(([stat, desc], idx) => {
      const mx = 56 + idx * (mCardW + 16);
      const my = 218;
      roundRectPath(ctx, mx, my, mCardW, 186, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.stroke();

      ctx.fillStyle = '#7DD3FC';
      ctx.font = `800 30px ${FONT_SANS}`;
      ctx.fillText(stat, mx + mCardW / 2, my + 40);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = `600 14px ${FONT_SANS}`;
      const dLines = wrapLines(ctx, desc, mCardW - 32).slice(0, 2);
      dLines.forEach((dl, di) => {
        ctx.fillText(dl, mx + mCardW / 2, my + 98 + di * 22);
      });
    });

    // Bottom Official Cautions & Legal Classification Notice
    let cy = labH + 46;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `800 20px ${FONT_SANS}`;
    ctx.fillText(
      isCosmetic ? '사용 시 주의사항 및 필수 안내' : '섭취 시 주의사항 및 필수 안내',
      56,
      cy,
    );
    cy += 42;

    ctx.fillStyle = '#475569';
    ctx.font = `500 14px ${FONT_SANS}`;
    cautions.forEach((c) => {
      const line = wrapLines(ctx, `• ${c}`, LOGICAL_W - 112)[0] || `• ${c}`;
      ctx.fillText(line, 56, cy);
      cy += 34;
    });

    cy += 14;
    roundRectPath(ctx, 56, cy, LOGICAL_W - 112, 56, 12);
    ctx.fillStyle = '#F1F5F9';
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#334155';
    ctx.font = `700 13px ${FONT_SANS}`;
    const legalNotice =
      item.legalType === 'health'
        ? '본 제품은 질병의 예방 및 치료를 위한 의약품이 아닌 건강기능식품입니다.'
        : `본 상품 상세페이지는 [${legalText}] 표시·광고 기준을 준수하여 제작된 공식 안내 이미지입니다.`;
    ctx.fillText(legalNotice, LOGICAL_W / 2, cy + 20);

    slices.push({
      filename: 'detail-v8-07-quality.webp',
      label: '07 · 50년 품질 보증 · 주의사항',
      blob: await canvasToBlob(canvas),
    });
  }

  return slices;
}

/**
 * Uploads 7 freshly generated `.webp` poster slices for `item` to Firebase Storage
 * and returns the merged `nextGallery` array (preserving any non-auto custom gallery URLs)
 * plus `oldAutoUrls` for cleanup.
 */
export async function renderAndUploadSevenPostersToStorage(
  item: CatalogItem,
  onStep?: (message: string) => void,
): Promise<{ uploadedUrls: string[]; nextGallery: string[]; oldAutoUrls: string[] }> {
  onStep?.(`"${item.name}" 상세페이지 7장 이미지 렌더링 중…`);
  const slices = await generateDetailPosterBlobs(item);

  const existingGallery = item.gallery ?? [];
  const oldAutoUrls = existingGallery.filter((u) => isAutoDetailPosterUrl(u));
  const customUrls = existingGallery.filter((u) => !isAutoDetailPosterUrl(u));

  const uploadedUrls: string[] = [];
  for (let i = 0; i < slices.length; i++) {
    const s = slices[i];
    onStep?.(`Firebase Storage에 상세 이미지 업로드 중 (${i + 1}/${slices.length})…`);
    const res = await uploadProductImage(item.id || 'product', s.blob, s.filename);
    uploadedUrls.push(res.url);
  }

  const nextGallery = [...uploadedUrls, ...customUrls].slice(0, 20);
  return { uploadedUrls, nextGallery, oldAutoUrls };
}

/**
 * Generates 7 Naver Brand Store vertical detail page image files (.webp), uploads them to Firebase Storage,
 * saves the 7 URLs into `products/{id}.gallery` in Firestore, and cleans up any old 4-slice/auto files.
 */
export async function generateAndUploadDetailPosters(
  item: CatalogItem,
  onStep?: (message: string) => void,
): Promise<string[]> {
  const enrichedItem = mergeWithMasterInfo(item);
  const { nextGallery, oldAutoUrls } = await renderAndUploadSevenPostersToStorage(
    enrichedItem,
    onStep,
  );

  try {
    await updateDoc(doc(db, 'products', enrichedItem.id), {
      ...buildEnrichedMetadataPatch(enrichedItem),
      gallery: nextGallery,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${enrichedItem.id}`);
  }

  if (oldAutoUrls.length > 0) {
    await Promise.all(
      oldAutoUrls
        .filter((u) => isFirebaseStorageUrl(u) && !nextGallery.includes(u))
        .map((u) => deleteStorageImage(u)),
    );
  }

  onStep?.('웹 조사 상세 정보 반영 및 상세페이지 이미지 7장 Firebase 저장 완료!');
  return nextGallery;
}

export interface DetailBatchProgress {
  done: number;
  total: number;
  migrated: number;
  skipped: number;
  failed: number;
  currentName: string;
}

/**
 * Batch-generates and uploads 7 detail page images (.webp) per product into Firebase Storage
 * and updates Firestore `products/{id}.gallery` across the catalog.
 * Products that previously had 0 or 4 images are automatically upgraded to 7 images.
 */
export async function batchGenerateSevenDetailPosters(
  items: CatalogItem[],
  onProgress?: (p: DetailBatchProgress) => void,
  options?: { forceRegenerateAll?: boolean },
): Promise<{ migrated: number; skipped: number; failed: number }> {
  let migrated = 0;
  let skipped = 0;
  let failed = 0;
  const force = Boolean(options?.forceRegenerateAll);

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    onProgress?.({
      done: i,
      total: items.length,
      migrated,
      skipped,
      failed,
      currentName: `${it.name} (7장 제작 · Storage 저장 중)`,
    });

    if (!force && hasSevenDetailPosters(it.gallery, requiresV8DetailPosters(it.id))) {
      skipped++;
      continue;
    }

    try {
      await generateAndUploadDetailPosters(it);
      migrated++;
    } catch (e: any) {
      failed++;
      const msg = e?.message || String(e);
      if (
        msg.includes('Storage') ||
        msg.includes('권한') ||
        msg.includes('버킷') ||
        msg.includes('storage/unauthorized')
      ) {
        throw new Error(msg);
      }
    }
  }

  onProgress?.({
    done: items.length,
    total: items.length,
    migrated,
    skipped,
    failed,
    currentName: '완료',
  });

  return { migrated, skipped, failed };
}
