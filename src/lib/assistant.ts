import type { CatalogItem, ConcernTag, ShopConfig, StoreFaq } from '../types';
import type { Lang } from '../i18n';
import { getDefaultCautions } from '../catalog';
import { getVisiblePrices } from './pricing';

/**
 * AI 모델 없이 동작하는 규칙 기반 "제품 검색" 응답 엔진
 *  - 관리자에서 입력한 제품 정보(이름·키워드·고민 태그·기능성·섭취법·성분·FAQ 등)를 색인해 질문에 답합니다.
 *  - 쇼핑몰 FAQ(배송·교환·결제 등)는 관리자 > 설정 > 제품 검색 FAQ 에서 관리합니다.
 *  - 답변 품질을 높이려면 제품별 "검색 키워드"와 "FAQ"를 충분히 입력하세요.
 */

export interface AssistantReply {
  text: string;
  productIds: string[];
  disclaimer?: boolean;
}

const CONCERN_SYNONYMS: Record<ConcernTag, string[]> = {
  fatigue: ['피로', '피곤', '지침', '지쳐', '스트레스', '야근', '기운없', '무기력', '워킹맘', '육아', 'fatigue', 'tired', 'stress', '疲劳', '疲劳感', '疲れ', 'ストレス', 'cansancio', 'fatiga', 'estrés'],
  men: ['전립선', '남성', '남자', '잔뇨', '소변', '중년남성', 'prostate', 'men', 'male', '男性', '前列腺', '前立腺', 'próstata', 'hombre'],
  eye: ['눈', '시력', '침침', '황반', '루테인', '눈피로', 'eye', 'eyes', 'vision', 'lutein', '眼', '眼睛', '目', 'ojos', 'visión'],
  diet: ['다이어트', '체지방', '살빼', '살찌', '체중', '뱃살', '식단', '식사대용', '단백질', 'diet', 'weight', 'protein', '减肥', '体重', 'ダイエット', 'dieta', 'peso'],
  skin: ['피부', '보습', '탄력', '주름', '미백', '건조', '앰플', '스킨케어', '화장품', 'skin', 'skincare', '皮肤', '肌', 'piel'],
  gut: ['장', '변비', '배변', '유산균', '쾌변', '소화', '장건강', 'gut', 'probiotic', 'probiotics', '肠', '肠道', '腸', '乳酸菌', 'intestino', 'intestinal'],
  bone: ['뼈', '칼슘', '골다공', '치아', '골격', 'bone', 'bones', 'calcium', '骨', '骨骼', 'huesos', 'calcio'],
  antioxidant: ['면역', '항산화', '감기', '활성산소', 'immune', 'immunity', 'antioxidant', '免疫', '抗氧化', '抗酸化', 'inmunidad', 'antioxidante'],
  energy: ['활력', '에너지', '기운', '체력', '지구력', '컨디션', '피로', '피곤', '지침', '지쳐', '스트레스', '야근', '기운없', '무기력', '워킹맘', '육아', 'energy', 'vitality', 'stamina', 'fatigue', 'tired', 'stress', '活力', '疲劳', 'エネルギー', '疲れ', 'ストレス', 'energía', 'vitalidad', 'fatiga', 'estrés'],
  body: ['샴푸', '두피', '머리', '모발', '바디', '핸드', '린스', 'hair', 'shampoo', 'body', '头发', '髪', 'cabello'],
};

const INTENTS = {
  price: ['가격', '얼마', '비용', '가격대', 'price', 'cost', 'howmuch', '价格', '多少钱', '値段', '価格', 'いくら', 'precio', 'cuánto', 'cuesta'],
  usage: ['먹는', '먹어', '먹으', '섭취', '복용', '사용법', '사용방법', '바르', '어떻게', '하루', '몇번', '몇포', '언제', 'howto', 'take', 'use', 'dosage', 'usage', '食用', '怎么吃', '怎么用', '飲み方', '使い方', 'cómo', 'tomar', 'usar'],
  ingredient: ['성분', '원료', '함량', '들어가', '함유', '뭐가들', 'ingredient', 'ingredients', 'contain', '成分', '原料', 'ingredientes'],
  caution: ['주의', '부작용', '임산부', '수유', '어린이', '알레르기', '같이먹', '함께먹', 'caution', 'sideeffect', 'pregnant', 'allergy', '注意', '副作用', 'precaución', 'embarazada'],
  target: ['누구', '누가', '대상', '어떤사람', 'who', '适合', '誰', 'quién'],
  components: ['구성', '들어있', '포함', '구성품', 'components', 'include', '包含', '構成', 'contenido'],
  claims: ['효능', '효과', '기능성', '좋아', '좋은', '도움', 'benefit', 'benefits', 'effect', '功效', '効果', 'beneficio'],
};

const DISEASE = ['암', '당뇨', '고혈압', '치료', '완치', '질병', '질환', '처방', 'cancer', 'diabetes', 'cure', 'treat', 'disease', '治疗', '治療', '病気', 'cura', 'tratamiento', 'enfermedad'];

const NAME_STOP = new Set(['시너지', 'synergy', '플러스', 'plus', '멀티비타민', '혼합비타민', '복합비타민', '비타민', '라마라', 'lamara', '오일', '패키지', '프로그램', '세트', '무기질', '아연', '단백질', '맛', '기본', '포함']);

const JOSA = ['으로는', '에서는', '에게는', '이랑은', '인가요', '이에요', '예요', '에서', '으로', '에게', '한테', '까지', '부터', '처럼', '보다', '하고', '이나', '나요', '는데', '은', '는', '이', '가', '을', '를', '에', '의', '도', '로', '와', '과', '랑', '만', '요'];

const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const compact = (s: string) => normalize(s).replace(/\s/g, '');
const isHangul = (s: string) => /[\uac00-\ud7a3]/.test(s);
const stripJosa = (t: string) => {
  if (!isHangul(t)) return t;
  for (const j of JOSA) if (t.length > j.length && t.endsWith(j)) return t.slice(0, -j.length);
  return t;
};
const tokenize = (s: string) => normalize(s).split(' ').filter(Boolean).map(stripJosa);

/** 짧은(1글자) 키워드는 토큰 일치, 그 외는 부분 문자열 일치 */
const hits = (qCompact: string, qTokens: string[], word: string) => {
  const w = compact(word);
  if (!w) return false;
  if (w.length === 1) return qTokens.includes(w);
  return qCompact.includes(w);
};

const T: Record<Lang, {
  price: (n: string, p: string, spec?: string) => string; priceUnknown: (n: string) => string; soldOut: (n: string) => string;
  usage: (n: string) => string; ingredient: (n: string) => string; caution: (n: string) => string; target: (n: string) => string;
  components: (n: string) => string; claims: (n: string) => string; found: (q: string) => string; concern: (c: string) => string;
  many: string; none: string; disclaimer: string; legalFood: string;
}> = {
  ko: {
    price: (n, p, spec) => `${n}의 소비자가는 ${p}입니다.${spec ? ` (규격: ${spec})` : ''}`,
    priceUnknown: n => `${n}의 가격은 현재 확인 중입니다. 가격이 확정되면 판매가 시작됩니다.`,
    soldOut: n => `${n}은(는) 현재 품절입니다.`,
    usage: n => `${n} 섭취·사용 방법`, ingredient: n => `${n} 주요 원료·성분`, caution: n => `${n} 주의사항`,
    target: n => `${n}은(는) 이런 분께 추천해요`, components: n => `${n} 구성품`, claims: n => `${n} 제품 안내`,
    found: q => `‘${q}’ 관련 제품을 찾았어요.`, concern: c => `‘${c}’ 고민과 관련된 제품을 찾았어요.`,
    many: '여러 제품이 검색되었어요. 원하시는 제품을 선택해 주세요.',
    none: '죄송해요, 질문에 맞는 정보를 찾지 못했어요. 제품명이나 고민(예: 피로, 눈 건강, 장 건강)을 넣어 다시 물어봐 주세요.',
    disclaimer: '※ 건강기능식품은 질병의 예방·치료를 위한 의약품이 아닙니다. 질환이 있거나 약을 복용 중이라면 전문가와 상담하세요.',
    legalFood: '(일반식품 — 건강기능식품이 아닙니다)',
  },
  en: {
    price: (n, p, spec) => `${n} retails for ${p}.${spec ? ` (Size: ${spec})` : ''}`,
    priceUnknown: n => `The price of ${n} is being confirmed. It will go on sale once confirmed.`,
    soldOut: n => `${n} is currently sold out.`,
    usage: n => `How to take/use ${n}`, ingredient: n => `Key ingredients of ${n}`, caution: n => `Precautions for ${n}`,
    target: n => `${n} is recommended for`, components: n => `What's in ${n}`, claims: n => `About ${n}`,
    found: q => `Here are products related to “${q}”.`, concern: c => `Products related to “${c}”.`,
    many: 'Several products matched. Please choose one.',
    none: "Sorry, I couldn't find a match. Try a product name or a concern (e.g. fatigue, eye health, gut health).",
    disclaimer: '※ Health functional foods are not medicines for preventing or treating disease. Consult a professional if you have a condition or take medication.',
    legalFood: '(General food — not a health functional food)',
  },
  zh: {
    price: (n, p, spec) => `${n} 的零售价为 ${p}。${spec ? `（规格：${spec}）` : ''}`,
    priceUnknown: n => `${n} 的价格正在确认中，确认后即开始销售。`, soldOut: n => `${n} 目前已售罄。`,
    usage: n => `${n} 食用/使用方法`, ingredient: n => `${n} 主要成分`, caution: n => `${n} 注意事项`,
    target: n => `${n} 推荐人群`, components: n => `${n} 套装内容`, claims: n => `${n} 产品介绍`,
    found: q => `为您找到与“${q}”相关的产品。`, concern: c => `与“${c}”相关的产品。`,
    many: '找到多个产品，请选择。', none: '抱歉，没有找到匹配的信息。请输入产品名称或需求（如：疲劳、眼部健康、肠道健康）。',
    disclaimer: '※ 保健功能食品不是用于预防或治疗疾病的药品。如有疾病或正在服药，请咨询专业人士。', legalFood: '（普通食品 — 非保健功能食品）',
  },
  ja: {
    price: (n, p, spec) => `${n} の希望小売価格は ${p} です。${spec ? `（規格：${spec}）` : ''}`,
    priceUnknown: n => `${n} の価格は確認中です。確定後に販売を開始します。`, soldOut: n => `${n} は現在売り切れです。`,
    usage: n => `${n} の召し上がり方・使い方`, ingredient: n => `${n} の主要成分`, caution: n => `${n} の注意事項`,
    target: n => `${n} はこんな方におすすめ`, components: n => `${n} の構成品`, claims: n => `${n} の製品案内`,
    found: q => `「${q}」に関連する製品が見つかりました。`, concern: c => `「${c}」に関連する製品です。`,
    many: '複数の製品が見つかりました。ご希望の製品を選んでください。', none: '申し訳ありません。該当する情報が見つかりませんでした。製品名やお悩み（例：疲れ、目の健康、腸の健康）で再度お試しください。',
    disclaimer: '※ 健康機能食品は疾病の予防・治療のための医薬品ではありません。持病がある方や服薬中の方は専門家にご相談ください。', legalFood: '（一般食品 — 健康機能食品ではありません）',
  },
  es: {
    price: (n, p, spec) => `${n} tiene un precio de ${p}.${spec ? ` (Formato: ${spec})` : ''}`,
    priceUnknown: n => `El precio de ${n} está por confirmar. Se pondrá a la venta cuando se confirme.`, soldOut: n => `${n} está agotado.`,
    usage: n => `Cómo tomar/usar ${n}`, ingredient: n => `Ingredientes clave de ${n}`, caution: n => `Precauciones de ${n}`,
    target: n => `${n} se recomienda para`, components: n => `Contenido de ${n}`, claims: n => `Acerca de ${n}`,
    found: q => `Productos relacionados con “${q}”.`, concern: c => `Productos relacionados con “${c}”.`,
    many: 'Se encontraron varios productos. Elige uno.', none: 'Lo siento, no encontré coincidencias. Prueba con el nombre de un producto o una necesidad (p. ej. fatiga, salud ocular, salud intestinal).',
    disclaimer: '※ Los alimentos funcionales no son medicamentos para prevenir ni tratar enfermedades. Consulta a un profesional si tienes una afección o tomas medicación.', legalFood: '(Alimento general — no es alimento funcional)',
  },
};

const won = (n: number) => `₩${n.toLocaleString('ko-KR')}`;
const bullet = (arr: (string | undefined)[]) => arr.filter(Boolean).map(s => `• ${s}`).join('\n');

export function fillFaq(a: string, cfg: ShopConfig) {
  return a
    .replace(/\{fee\}/g, won(cfg.shipping.fee))
    .replace(/\{threshold\}/g, won(cfg.shipping.freeThreshold))
    .replace(/\{jeju\}/g, won(cfg.shipping.jejuExtraFee))
    .replace(/\{returnFee\}/g, won(cfg.shipping.returnFee))
    .replace(/\{csPhone\}/g, cfg.shop.csPhone || '-')
    .replace(/\{csHours\}/g, cfg.shop.csHours || '-')
    .replace(/\{csEmail\}/g, cfg.shop.csEmail || '-');
}

interface Indexed { item: CatalogItem; nameFull: string[]; nameTokens: string[]; keywords: string[]; text: string }

function buildIndex(items: CatalogItem[]): Indexed[] {
  return items.map(item => {
    const names = [item.name, item.englishName ?? ''].filter(Boolean);
    const nameTokens = Array.from(new Set(names.flatMap(n => normalize(n).split(' '))))
      .map(t => t.replace(/\d+$/, '') || t)
      .filter(t => t.length >= 2 && !NAME_STOP.has(t));
    const text = normalize([
      item.headline, item.spec, ...(item.targets ?? []), ...(item.claims ?? []), ...(item.features ?? []),
      ...(item.ingredients ?? []).map(i => `${i.name} ${i.note ?? ''}`), ...(item.faq ?? []).map(f => f.q),
      ...(item.components ?? []).map(c => c.name), item.usage,
    ].filter(Boolean).join(' '));
    return { item, nameFull: names.map(compact), nameTokens, keywords: (item.keywords ?? []).map(compact).filter(Boolean), text };
  });
}

export function answerQuestion(question: string, ctx: {
  items: CatalogItem[];
  config: ShopConfig;
  lang: Lang;
  concernLabels: Record<ConcernTag, string>;
  isMember?: boolean;
  memberTier?: import('../types').ActiveMembershipTier;
  isLoggedIn?: boolean;
}): AssistantReply {
  const L = T[ctx.lang];
  const q = question.trim();
  const qCompact = compact(q);
  const qTokens = tokenize(q);
  if (!qCompact) return { text: L.none, productIds: [] };

  const items = ctx.items.filter(i => i.status !== 'hidden');
  const index = buildIndex(items);
  const intents = (Object.keys(INTENTS) as (keyof typeof INTENTS)[]).filter(k => INTENTS[k].some(w => hits(qCompact, qTokens, w)));
  const concerns = (Object.keys(CONCERN_SYNONYMS) as ConcernTag[]).filter(c => CONCERN_SYNONYMS[c].some(w => hits(qCompact, qTokens, w)));
  const disease = DISEASE.some(w => hits(qCompact, qTokens, w));

  // 1) 제품명/키워드 직접 언급
  const mentioned = index
    .map(ix => {
      let score = 0;
      if (ix.nameFull.some(n => n.length >= 2 && qCompact.includes(n))) score += 12;
      ix.nameTokens.forEach(nt => {
        if (qTokens.some(t => t.length >= 2 && (t.startsWith(nt) || nt.startsWith(t)))) score += 4;
      });
      ix.keywords.forEach(k => { if (k.length >= 2 ? qCompact.includes(k) : qTokens.includes(k)) score += 3; });
      return { ix, score };
    })
    .filter(m => m.score >= 4)
    .sort((a, b) => b.score - a.score || (a.ix.item.sortOrder ?? 0) - (b.ix.item.sortOrder ?? 0));

  // 2) 쇼핑몰 FAQ (배송·교환·결제 등)
  const faqScore = (f: StoreFaq) =>
    f.keywords.filter(k => hits(qCompact, qTokens, k)).length * 3 +
    tokenize(f.q).filter(t => t.length >= 2 && qTokens.includes(t)).length;
  const bestFaq = (ctx.config.assistant.faqs ?? []).map(f => ({ f, s: faqScore(f) })).sort((a, b) => b.s - a.s)[0];
  const strongMention = mentioned.length > 0 && mentioned[0].score >= 8;
  if (bestFaq && bestFaq.s >= 3 && !strongMention) {
    return { text: fillFaq(bestFaq.f.a, ctx.config), productIds: [] };
  }

  const withDisclaimer = (r: AssistantReply): AssistantReply => (disease ? { ...r, text: `${r.text}\n\n${L.disclaimer}`, disclaimer: true } : r);

  if (mentioned.length) {
    const top = mentioned[0].score;
    const picks = mentioned.filter(m => m.score >= top * 0.75).slice(0, 4);
    const specific = intents.filter(i => i !== 'claims');

    // 여러 제품이 비슷하게 매칭되고 구체 질문이 없으면 목록 제시
    if (picks.length > 1 && specific.length === 0 && concerns.length === 0) {
      return withDisclaimer({ text: L.many, productIds: picks.map(m => m.ix.item.id) });
    }

    const p = picks[0].ix.item;
    // 제품별 FAQ 우선
    const pf = (p.faq ?? [])
      .map(f => ({ f, s: tokenize(f.q).filter(t => t.length >= 2 && qTokens.some(qt => qt.startsWith(t) || t.startsWith(qt))).length }))
      .sort((a, b) => b.s - a.s)[0];
    if (pf && pf.s >= 2) return withDisclaimer({ text: `Q. ${pf.f.q}\nA. ${pf.f.a}`, productIds: [p.id] });

    const sections: string[] = [];
    const want = (k: Exclude<keyof typeof INTENTS, 'claims'>) => specific.includes(k);
    if (want('price')) {
      if (p.status === 'soldout') {
        sections.push(L.soldOut(p.name));
      } else if (p.price > 0) {
        const pi = getVisiblePrices(
          p,
          ctx.memberTier ?? Boolean(ctx.isMember),
          ctx.config.pricingDisplay,
          Boolean(ctx.isLoggedIn),
        );
        if (ctx.lang === 'ko' && pi.showRetail && pi.showMember) {
          sections.push(
            `${p.name}의 가격은 ${won(pi.retailPrice)}, ${pi.priceLabel}는 ${won(pi.memberPrice)}입니다.${p.spec ? ` (규격: ${p.spec})` : ''}`,
          );
        } else if (ctx.lang === 'ko' && pi.showMember) {
          sections.push(
            `${p.name}의 ${pi.priceLabel}는 ${won(pi.memberPrice)}입니다.${p.spec ? ` (규격: ${p.spec})` : ''}`,
          );
        } else {
          sections.push(L.price(p.name, won(pi.activePrice), p.spec));
        }
      } else {
        sections.push(L.priceUnknown(p.name));
      }
    }
    if (want('usage')) sections.push(`${L.usage(p.name)}\n${p.usage || '-'}`);
    if (want('ingredient')) {
      sections.push(`${L.ingredient(p.name)}\n${bullet((p.ingredients ?? []).map(i => [i.name, i.amount].filter(Boolean).join(' ')))}`);
    }
    if (want('caution')) sections.push(`${L.caution(p.name)}\n${bullet([...(p.cautions ?? []), ...getDefaultCautions(p.legalType)])}`);
    if (want('target')) sections.push(`${L.target(p.name)}\n${bullet(p.targets ?? [])}`);
    if (want('components') && p.components?.length) {
      sections.push(`${L.components(p.name)}\n${bullet(p.components.map(c => `${c.name} × ${c.qty}`))}`);
    }
    if (!sections.length) {
      const legal = p.legalType === 'food' ? ` ${L.legalFood}` : '';
      sections.push(`${L.claims(p.name)}${legal}\n${p.headline}\n${bullet((p.claims ?? []).slice(0, 4))}`);
    }
    return withDisclaimer({ text: sections.join('\n\n'), productIds: picks.map(m => m.ix.item.id).slice(0, 3) });
  }

  // 3) 고민(concern) 기반 추천
  if (concerns.length) {
    const ranked = items
      .filter(i => i.concerns?.some(c => concerns.includes(c)))
      .map(i => ({
        i,
        s: (i.concerns ?? []).filter(c => concerns.includes(c)).length * 10
          + (i.legalType === 'health' ? 3 : 0) + (i.price > 0 && i.status === 'active' ? 2 : 0) + (i.badge ? 1 : 0)
          - (i.legalType === 'package' ? 1 : 0),
      }))
      .sort((a, b) => b.s - a.s)
      .slice(0, 4)
      .map(x => x.i);
    if (ranked.length) {
      const label = concerns.map(c => ctx.concernLabels[c]).join(', ');
      const lines = ranked.slice(0, 3).map(i => `${i.name} — ${(i.claims ?? [])[0] ?? i.headline}`);
      return withDisclaimer({ text: `${L.concern(label)}\n${bullet(lines)}`, productIds: ranked.map(i => i.id) });
    }
  }

  // 4) 본문 전체 텍스트 검색
  const words = qTokens.filter(t => t.length >= 2 && !Object.values(INTENTS).flat().includes(t));
  if (words.length) {
    const scored = index
      .map(ix => ({ ix, s: words.filter(w => ix.text.includes(w)).length }))
      .filter(x => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 4);
    if (scored.length) {
      return withDisclaimer({ text: L.found(q), productIds: scored.map(x => x.ix.item.id) });
    }
  }

  if (bestFaq && bestFaq.s >= 2) return { text: fillFaq(bestFaq.f.a, ctx.config), productIds: [] };
  return withDisclaimer({ text: L.none, productIds: [] });
}
