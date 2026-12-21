import { Product, Category } from './types';
import { Lang } from './i18n';
import { productInfo } from './catalog';

const generateMarketResearch = (name: string, category: Category, lang: Lang) => {
  if (lang === 'ko') {
    switch (category as string) {
      case 'Microbiome': return {
        targetAudience: "30-55세의 소화 건강, 면역 지원 및 정신적 맑음을 추구하는 건강에 관심이 많은 성인. 만성 피로 또는 불규칙한 배변 습관을 겪는 현대인.",
        marketTrends: "글로벌 장내 마이크로바이옴 시장은 폭발적인 성장(연평균 21.6% 예상)을 기록 중이며, 이는 장 건강이 면역력, 뇌신경계(장-뇌 축), 전신 건강과 직결된다는 신흥 과학 연구 결과에 기인함.",
        competitiveAdvantage: `${name}은(는) 위산을 통과하여 장내에 정착하도록 설계된 독점적인 특허 프로바이오틱스 및 맞춤형 프리바이오틱스를 결합하여 시너지 효과를 창출합니다.`
      };
      case 'Fitness': return {
        targetAudience: "깨끗하고 부작용 없는 에너지, 향상된 지구력, 최적화된 회복을 원하는 20-45세의 활동적인 성인 및 피트니스 마니아.",
        marketTrends: "설탕과 인공 첨가물이 가득한 음료에서 '클린 라벨' 스포츠 뉴트리션으로 트렌드 변화. 혈류 개선 및 부작용 없는 지속적인 에너지 공급을 요구.",
        competitiveAdvantage: `${name}은(는) 고용량 카페인에 의존하지 않고 세포 단위 에너지 활성화와 근육 조직으로의 빠른 영양 공급에 초점을 맞춘 천연 부스트 블렌드를 제공합니다.`
      };
      case "L'amara":
      case 'Skincare & Beauty': return {
        targetAudience: "안티에이징, 환경적 스트레스 방어, 깨끗한 뷰티에 관심이 많은 25-60세. 특히 도심 미세먼지와 블루라이트의 영향을 우려하는 현대인.",
        marketTrends: "식물 유래 성분, 효모 발효 추출물 및 입증된 피부 장벽 복구 기능을 갖춘 '클린 뷰티' 및 '안티 폴루션' 스킨케어에 대한 강력한 수요.",
        competitiveAdvantage: `${name}은(는) 식물성 발효 과학과 첨단 기술을 융합하여 외부 스트레스로부터 피부 마이크로바이옴을 방어하고 깊은 영양을 공급합니다.`
      };
      case 'Weight Management': return {
        targetAudience: "무리한 자극 요법 없이 건강하고 지속가능한 체중 감량, 혈당 관리 및 식욕 조절을 원하는 분.",
        marketTrends: "극단적인 체중 감량에서 홀리스틱 신진대사 건강으로의 변화. 포만감을 유지하며 자연스럽게 칼로리 섭취를 조절하는 제품의 인기.",
        competitiveAdvantage: `${name}은(는) 건강한 장내 마이크로바이옴을 지원하여 체중 증가의 근본적 원인을 관리하며 주요 대사 경로를 최적화합니다.`
      };
      case 'VitaPak Multivitamin': return {
        targetAudience: "바쁜 일상 속에서 불규칙한 식습관으로 영양 불균형을 겪고 있으며, 간편하게 기초 건강을 챙기고 싶은 현대인.",
        marketTrends: "개인 맞춤형 영양 및 휴대와 섭취가 간편한 '멀티팩' 형태의 건강기능식품 선호도 급증.",
        competitiveAdvantage: "하루 한 포로 20여 가지 필수 비타민, 미네랄, 파이토케미컬을 완벽한 배율로 공급하는 독보적인 편의성과 흡수율."
      };
      default: return {
        targetAudience: "극심한 스트레스와 영양 불균형에 노출되어 심혈관 건강과 활력 증진을 도모하고자 하는 35-65세의 모든 성인.",
        marketTrends: "사후 치료보다 '사전 예방적 웰니스'로 의료 트렌드 급변. 흡수율이 높은 생체 친화적 기초 영양소와 표적형 순환 지원 제품에 대한 높은 수요.",
        competitiveAdvantage: `${name}은(는) 네이처스 선샤인의 50년 노하우가 담긴 고역가 식물 성분으로 신체 흡수율과 임상적 효능을 극대화합니다.`
      };
    }
  }

  // default English
  switch (category as string) {
    case 'Microbiome':
      return {
        targetAudience: "Health-conscious adults ages 30-55 seeking digestive health, immune support, and mental clarity. Individuals experiencing fatigue or digestive inconsistency.",
        marketTrends: "The global gut microbiome market is experiencing explosive growth (projected CAGR of 21.6%), driven by emerging science linking gut health to immunity, mental health (gut-brain axis), and overall systemic wellness.",
        competitiveAdvantage: `${name} leverages proprietary, clinically-studied probiotic strains combined with specific prebiotics designed to survive stomach acid and colonize effectively, formulated under the 'Powered by Nature's Sunshine' quality guarantees.`
      };
    case 'Fitness':
      return {
        targetAudience: "Active adults, amateur athletes, and fitness enthusiasts ages 20-45 looking for clean, jitter-free energy, enhanced endurance, and optimized recovery solutions.",
        marketTrends: "A massive shift away from high-sugar, artificial energy drinks towards 'clean label' sports nutrition. Consumers demand functional benefits like vasodilation (nitric oxide support) and sustained ATP production without crashes.",
        competitiveAdvantage: `${name} utilizes a synergistic blend of natural performance enhancers rather than relying solely on high-dose caffeine, focusing on cellular energy and rapid nutrient delivery to muscle tissues.`
      };
    case "L'amara":
    case 'Skincare & Beauty':
      return {
        targetAudience: "Men and women ages 25-60 focused on anti-aging, environmental protection, and clean beauty. Specifically targeting those concerned with urban pollution and screen-time (blue light) effects on the skin.",
        marketTrends: "The 'Clean Beauty' and 'Anti-Pollution' skincare segments are rapidly expanding. Consumers are actively seeking products with botanical ingredients, fermented extracts, and proven barrier-repair capabilities.",
        competitiveAdvantage: `${name} offers a unique fusion of fermented botanicals and advanced dermatological science, providing a natural defense shield against environmental stressors while deeply nourishing the skin microbiome.`
      };
    case 'Weight Management':
      return {
        targetAudience: "Adults seeking sustainable weight loss, blood sugar management, and craving reduction without relying on harsh stimulants.",
        marketTrends: "Moving away from 'fad diets' towards holistic metabolic health. Rising demand for products that support metabolic flexibility, steady blood glucose levels, and satiety to manage caloric intake naturally.",
        competitiveAdvantage: `${name} addresses the root causes of weight gain by optimizing metabolic pathways and supporting a healthy gut microbiome, which is increasingly proven to regulate weight and appetite.`
      };
    case 'VitaPak Multivitamin':
      return {
        targetAudience: "Modern adults experiencing nutritional gaps due to busy lifestyles and irregular diets, seeking a convenient daily supplement.",
        marketTrends: "Increasing preference for convenient 'multi-pack' supplements that offer comprehensive nutrition on-the-go.",
        competitiveAdvantage: "Unmatched convenience and synergistic efficacy, delivering essential vitamins, minerals, and phytochemicals in one simple daily packet."
      };
    default: // Core Nutrition or fallback
      return {
        targetAudience: "Health-proactive individuals ages 35-65 dealing with modern lifestyle stressors, seeking to fill dietary gaps, improve cardiovascular health, and enhance daily vitality.",
        marketTrends: "Preventative health maintenance is replacing reactive healthcare. High demand for bioavailable foundational nutrients (vitamins, minerals, greens) and targeted cardiovascular support.",
        competitiveAdvantage: `${name} is formulated with high-potency, bioavailable ingredients backed by decades of Nature's Sunshine's botanical expertise, ensuring maximum absorption and clinical efficacy.`
      };
  }
};

const generateDetails = (name: string, category: Category, lang: Lang) => {
  if (lang === 'ko') {
    switch (category as string) {
      case 'Microbiome': return {
        shortDescription: `체내 마이크로바이옴 환경을 정화, 균형 회복 및 최적화하도록 설계된 강력한 데일리 포뮬러입니다.`,
        keyBenefits: ["식이섬유·식물성 원료 중심의 데일리 루틴", "물에 타서 간편하게 섭취"],
        ingredients: "독점 바이옴 블렌드 (클로로필린 복합체, 브로콜리 성분, 이눌린, L-글루타민, 아연), 천연 향료, 스테비아 추출물.",
        usage: "물 240-300ml에 1포를 섞어 가급적 식간에 하루 1-2회 드십시오."
      };
      case 'Fitness': return {
        shortDescription: `신체 퍼포먼스를 극대화하기 위한 ${name}은(는) 빠르고 지속적인 에너지와 지치지 않는 활력을 공급합니다.`,
        keyBenefits: ["운동 전후 간편한 영양 보충 루틴", "휴대가 간편한 개별 포장"],
        ingredients: "L-아르기닌, L-시트룰린, 비타민 C, 비타민 D3, B-컴플렉스, 천연 시트러스 블렌드, 스테비아.",
        usage: "물 350-470ml에 1서빙을 섞어 운동 30분 전 또는 일상 에너지 보충용으로 드십시오."
      };
      case "L'amara":
      case 'Skincare & Beauty': return {
        shortDescription: `피부 본연의 광채를 일깨우는 ${name}, 외부 자극으로부터 피부를 보호하는 프리미엄 보태니컬 포뮬러입니다.`,
        keyBenefits: ["촉촉한 보습감", "데일리 스킨케어 루틴"],
        ingredients: "발효 녹차 추출물, 갈락토미세스 여과물, 나이아신아마이드, 히알루론산, 펩타이드 복합물, 천연 보태니컬 에센스.",
        usage: "세안 후 아침 저녁으로 얼굴과 목에 골고루 펴 바릅니다. 완전히 흡수될 때까지 두드려 줍니다."
      };
      case 'VitaPak Multivitamin': return {
        shortDescription: `현대인의 균형 잡힌 영양을 위한 완벽한 솔루션, 필수 비타민과 미네랄을 한 포에 담은 프리미엄 종합 비타민입니다.`,
        keyBenefits: [
          "필수 비타민과 미네랄로 균형 잡힌 영양 공급",
          "에너지 대사 및 활력 증진 지원",
          "항산화 시너지로 세포 보호 및 면역력 강화",
          "휴대와 섭취가 간편한 멀티팩 패키지"
        ],
        ingredients: "비타민 A, C, D, E, K, B군, 칼슘, 마그네슘, 아연, 엽산, 독점 식물 추출물 혼합물 (녹차, 사과, 포도씨 등).",
        usage: "1일 1회 1포를 식사와 함께 충분한 물로 섭취하십시오."
      };
      default: return {
        shortDescription: `매일의 활력을 책임지는 ${name}, 신체 핵심 기관을 든든하게 지원하기 위해 숙련된 식물 과학으로 완성되었습니다.`,
        keyBenefits: ["공식 라벨 확인 후 허용 표현 등록 예정"],
        ingredients: "독점 슈퍼푸드 블렌드 (스피루리나, 클로렐라, 밀싹), 항산화 비타민 (A, C, D, E), 필수 미량 미네랄 및 엽산.",
        usage: "매일 물이나 즐겨 마시는 음료와 함께 섭취하십시오. 가급적 식사와 함께 드시면 더욱 좋습니다."
      };
    }
  }

  // default English
  switch (category as string) {
    case 'Microbiome':
      return {
        shortDescription: `A powerful daily formula designed to purify, balance, and optimize your internal microbiome environment.`,
        keyBenefits: ["Supports healthy digestion and regularity", "Promotes a balanced gut microbiome", "Helps clear heavy metals and toxins", "Supports immune system function"],
        ingredients: "Proprietary Biome Blend (Sodium Copper Chlorophyllin, Broccoli, Inulin, L-Glutamine, Zinc), Natural Flavors, Stevia Leaf Extract.",
        usage: "Mix 1 packet with 8-10 oz of water. Drink 1-2 times daily, ideally between meals."
      };
    case 'Fitness':
      return {
        shortDescription: `Formulated to elevate your physical performance, ${name} provides the fuel your body needs for sustained energy and rapid recovery.`,
        keyBenefits: ["Enhances nitric oxide production for better blood flow", "Supports cardiovascular health during exertion", "Reduces fatigue and muscle soreness", "Provides clean, sustained energy"],
        ingredients: "L-Arginine, L-Citrulline, Vitamin C, Vitamin D3, Vitamin K2, B-Vitamins, Natural Citrus Blend, Stevia.",
        usage: "Mix 1 serving with 12-16 oz of water. Consume 30 minutes before exercise or as a daily energy boost."
      };
    case "L'amara":
    case 'Skincare & Beauty':
      return {
        shortDescription: `Reveal your skin's natural luminance with ${name}, a premium botanical formulation that protects and restores.`,
        keyBenefits: ["Defends against environmental pollutants and blue light", "Deeply hydrates and locks in moisture", "Promotes an even, radiant skin tone", "Supports the skin's natural barrier"],
        ingredients: "Fermented Green Tea Extract, Galactomyces Ferment Filtrate, Niacinamide, Hyaluronic Acid, Marine Collagen Peptides, Natural Botanical Extracts.",
        usage: "Apply evenly to clean face and neck, morning and night. Massage gently until fully absorbed."
      };
    case 'VitaPak Multivitamin':
      return {
        shortDescription: `A complete nutritional solution featuring essential vitamins and minerals in convenient daily packets for optimal health.`,
        keyBenefits: [
          "Provides balanced nutrition with essential vitamins and minerals",
          "Supports energy metabolism and vitality",
          "Enhances immune function and antioxidant protection",
          "Convenient daily multi-pack for on-the-go nutrition"
        ],
        ingredients: "Vitamins A, C, D, E, K, B-complex, Calcium, Magnesium, Zinc, Proprietary Botanical Blend (Green Tea, Apple, Grape Seed, Olive Leaf).",
        usage: "Take one packet daily with a meal and plenty of water."
      };
    default:
      return {
        shortDescription: `Experience foundational wellness with ${name}, expertly crafted to support your body's core systems and daily vitality.`,
        keyBenefits: ["Supports overall cellular health and function", "Provides powerful antioxidant protection", "Fills critical nutritional gaps in modern diets", "Promotes healthy, sustained energy levels"],
        ingredients: "Proprietary Superfood Blend (Spirulina, Chlorella, Wheat Grass), Essential Vitamins & Minerals (A, C, D, E, B-Complex), Trace Minerals.",
        usage: "Take recommended dosage daily with water or your favorite beverage, preferably with a meal."
      };
  }
};

const buildKoDetails = (id: string) => {
  const info = productInfo[id];
  if (!info) return null;
  const ingredients = info.components?.length
    ? info.components.map(c => `${c.name} ×${c.qty}`).join(', ')
    : info.ingredients.map(i => i.amount ? `${i.name} ${i.amount}` : i.name).join(', ');
  return {
    shortDescription: info.headline,
    keyBenefits: info.claims,
    ingredients,
    usage: info.usage || '실물 제품의 섭취·사용 방법을 확인하십시오.',
  };
};

/** 공식 앱 스크린샷 기준 확인된 64개 제품 회원가 (원) */
export const OFFICIAL_MEMBER_PRICES: Record<string, number> = {
  '1': 158900,  // 음료 3종(노니, 시너맥스, 미스티카)
  '2': 104000,  // 프로알지-9 플러스 멀티비타민
  '3': 104000,  // 프로알지-9 플러스 액티브 혼합비타민
  '4': 104000,  // 프로알지-9 플러스 퍼플웨이브
  '5': 90300,   // 바이옴디티엑스
  '6': 80800,   // 바이타팩 멀티비타민 무기질
  '7': 78000,   // 라마라 딥코어 피디알엔 앰플
  '8': 77700,   // 시너지 엠 픽
  '9': 77700,   // 파워메토 플러스
  '10': 75600,  // 컨트롤 FOS
  '11': 74000,  // 트루 글로
  '12': 73800,  // 프로알지-9 플러스 프로가드
  '13': 72500,  // 밸런스 쉐이크 크런치 곡물맛
  '14': 72500,  // 밸런스 쉐이크 크런치 초콜릿맛
  '15': 72500,  // 밸런스 쉐이크 플레인
  '16': 71900,  // 시너비트
  '17': 69900,  // 리브-케어 복합비타민
  '19': 63000,  // 데이캄 멀티비타민
  '20': 60900,  // 라마라 인텐스 하이드레이션 크림
  '21': 57300,  // 시너맥스
  '22': 57000,  // 시너지 맥시멈 프로틴 단백질
  '23': 56700,  // 비타리프트
  '24': 56700,  // 트루그린 플러스 라임향
  '25': 56700,  // 트루그린(액상형)
  '26': 52400,  // 시너지 아쿠아셀 알티지 오메가-3
  '27': 51700,  // 미스티카
  '30': 49900,  // 노니플러스
  '32': 44100,  // 시너뷰 콜라겐
  '33': 41500,  // 유알아이-헬스 혼합비타민
  '34': 40700,  // 브래니악스 종합비타민&멀티무기질
  '35': 39900,  // 라마라 래디언스 오일
  '36': 39900,  // 라마라 모이스처 부스트 에멀전
  '37': 38900,  // 시너핏 다이어트 젤리
  '38': 38400,  // 시너지 멀티엔자임
  '39': 37800,  // 라마라 안티폴루션 리바이탈라이징 컨센트레이트
  '40': 37800,  // 라마라 선 쉴드
  '41': 36800,  // 라마라 리빌링 아이 크림
  '42': 34700,  // 이지-오 혼합비타민&아연
  '43': 34100,  // 비-프라임 마그네슘
  '44': 33600,  // 라마라 스킨 액티베이팅 토너
  '45': 33600,  // 시너지 코큐텐
  '46': 32800,  // 오스테오부스트
  '47': 31500,  // 라마라 데일리 너리싱 클렌저
  '48': 31200,  // 뷰티 에센셜 멀티비타민&아연
  '49': 26900,  // 마사지 오일
  '50': 24700,  // 라마라 안티폴루션 엑스폴리에이팅 클렌저
  '52': 23100,  // 라마라 리플레니싱 바디 로션
  '53': 23100,  // 라마라 수딩 베라 젤
  '54': 22100,  // 라마라 너리싱 바디 워시
  '55': 20000,  // 라마라 하이드레이팅 샴푸
  '56': 20000,  // 라마라 하이드레이팅 컨디셔너
  '57': 13500,  // 레몬 오일
  '58': 13500,  // 티트리 오일
  '59': 13500,  // 페퍼민트 오일
  '60': 13500,  // 후라보-씨 멀티비타민&아연
  '61': 13100,  // 맨솔 오일
  '62': 12600,  // 시너후레쉬 퓨어 여행용 세트(3+1)
  '63': 12600,  // 시너후레쉬 퓨어 칫솔
  '64': 11800,  // 라벤더 오일
  '66': 10500,  // 라마라 리뉴잉 핸드 크림
  '71': 8400,   // 로즈메리 오일
  '76': 6000,   // 시너후레쉬 퓨어 치약
  '94': 61600,  // 루네아
  '97': 52500,  // 라마라 오메가 알지-9 세럼
};

const createProduct = (id: string, name: string, price: number, category: Category, imageUrl: string, lang: Lang): Product => ({
  id,
  name,
  price,
  memberPrice: OFFICIAL_MEMBER_PRICES[id] ?? 0,
  retailPrice: price,
  category,
  imageUrl,
  marketResearch: generateMarketResearch(name, category, 'ko'),
  // 모든 언어에서 한국어 마스터 데이터를 원문으로 사용 (화면 번역은 /api/translate)
  details: buildKoDetails(id) || generateDetails(name, category, 'ko')
});

const imgUrls = [
  "/truglo-thumbnail-removebg-preview.png.png",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-fe1a46e26ce1dc5c33b265b2485c6e.png?v=300724204316",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-d8910f1dbe284016b56af99542ad5059.png?v=151123231841",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-c753bc8215ff49e09b727cee71d64aeb.png?v=230524165237",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-63aeabb99033a4c8698cbcf21c5026.png?v=300724212450",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-7c7fcd3d80304d48a232d434e55d1a86.png?v=161024183024",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-eb454adab0e7220fd175eeeb5b6942.png?v=010224144351",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-685ef06fb8be1f88ed437527f83475.png?v=140824184501",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-01793d1e99e78e63fc2175fe9aac0e.png?v=300724213120",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-5cee7fe4cad6b80c9a940be21f0517.png?v=300724213317",
  "/us-05aeb184fe224e019ed1c81e6242955a-removebg-preview.png",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-644124192cd14e8eb847fcaad4235aeb.png?v=170124035119",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-ac4e094667654f1a82cc70746ace7d64.png?v=170124035123",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-f0733e19b6c647cdb5d58fcb86fa1ef0.png?v=170124035121",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-7724dd6c83a578fde52cdc7c09c581.png?v=260724164434",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-070d2654bd59484b90df44c8ca9480b4.png?v=070825211839",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-ea5725496f20d130772eb84524b9e0.png?v=300724214918",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-246e900de51329032304532cb4fdce.png?v=300724215338",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-02160f26ec4843bfb740577ef645ad.png?v=300724215608",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-4e9f034409bcf3e80c07f7bbb96cb7.png?v=300724215818",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-e6d0560dfefa4bf2822a3fb583e89bd6.png?v=030424230533",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-b7845696af33f00ad936c7334e0d7c.png?v=140824183847",
  "https://usprod.synergyworldwide.com/siteassets/product-images/metabolic-ldl.png?v=180724214449",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-cd8637a7bef9ef9c37676e9ae3dda6.png?v=140824190144",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-394b2005b056e273d0d6cdc53893a8.png?v=140824190843",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-7864aae0944bf913177e04914b14ad.png?v=140824191212",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-d720ccdb04e64627b69fe59a1705792f.png?v=061223173429",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-4932103205c64d55b0009d65900f33c5.png?v=210126182853",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-4932103205c64d55b0009d65900f33c5.png?v=210126182853",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-860c7c317d1944efb57a8b9e34aabadd.png?v=270126211853",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-140ba5383c69412497d497fe864f42a1.png?v=280126163847",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-fa3708788645483f9b02d55df68133e2.png?v=280126171408",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-img-2338.png?v=301021173342",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-3fed5ce7102b4163a74e0231d89d1822.png?v=280126174901",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-1e4ef7ebb7784fff9189392a0833d546.png?v=180326180800",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/variants/su24210-img-100002904.png?v=040326174320",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-3d13e8ff95344fc98332b34f70d2de88.png?v=180425211950",
  "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-3d13e8ff95344fc98332b34f70d2de88.png?v=180425211950" 
];

export const getProducts = (lang: Lang): Product[] => [
  createProduct('1', '음료 3종(노니, 시너맥스, 미스티카)', 81860, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-9ac080034b18440aa4f7fd57f839342c.png?v=190824044314", lang),
  createProduct('2', '프로알지-9 플러스 멀티비타민', 148570, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-c3d603a8a5494e189e4fa35619310dc3.webp?v=120325054041", lang),
  createProduct('3', '프로알지-9 플러스 액티브 혼합비타민', 148570, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-0b898c183d994096bb02f853e132f6c4.png?v=160824085115", lang),
  createProduct('4', '프로알지-9 플러스 퍼플웨이브', 148570, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-8a2b1a06d1b8485e83bda27d433fe44a.webp?v=011124010921", lang),
  createProduct('5', '바이옴디티엑스', 129000, 'Microbiome', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-fe966230609e4e86922e220ddbf2cdc0.png?v=190824003129", lang),
  createProduct('6', '바이타팩 멀티비타민 무기질', 227010, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-d0ae34f71c154c1b89119cd8e69aca78.webp?v=190824003613", lang),
  createProduct('7', '라마라 딥코어 피디알엔 앰플', 111400, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-672633715e57475ebfcc1ad91ba118c5.png?v=021025053807", lang),
  createProduct('8', '시너지 엠 픽', 111000, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-9c2632f2370846a9a48b06df6589ee9d.png?v=290526052448", lang),
  createProduct('9', '파워메토 플러스', 111000, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-c233e444a62c4ea6b2184ee016d15fcf.webp?v=290525013722", lang),
  createProduct('10', '컨트롤 FOS', 108000, 'Weight Management', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-c37fddbf01f34a8aa3071de2f678a20c.png?v=160824035904", lang),
  createProduct('11', '트루 글로', 105700, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-8e35161c686a4790aa1082baf08d3a0a.png?v=241225020223", lang),
  createProduct('12', '프로알지-9 플러스 프로가드', 105430, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-3ed69ded2a304ae4b0067e00711353e7.png?v=160824054947", lang),
  createProduct('13', '밸런스 쉐이크 크런치 곡물맛', 103570, 'Weight Management', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-8a1df7973cdd430494dbc1b2e34c5318.webp?v=190824005006", lang),
  createProduct('14', '밸런스 쉐이크 크런치 초콜릿맛', 103570, 'Weight Management', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-56103d122f724f17a4e09f0fe052d07a.webp?v=190824004529", lang),
  createProduct('15', '밸런스 쉐이크 플레인', 103570, 'Weight Management', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-aad5a0e064094184854eee43fea386da.webp?v=190824005611", lang),
  createProduct('16', '시너비트', 102710, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-7995ea4f03284a548d1f94874769c874.webp?v=030725064759", lang),
  createProduct('17', '리브-케어 복합비타민', 99860, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-8537e1ec5c1c466f9ff698e6143e3004.webp?v=110325010026", lang),
  createProduct('18', '더블번', 90000, 'Weight Management', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-b0b3a51b827545ecad86d1b03f53e915.png?v=160824013308", lang),
  createProduct('19', '데이캄 멀티비타민', 90000, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-76c8045e2e1e442f98f0d9f79b3fabad.png?v=180824233308", lang),
  createProduct('20', '라마라 인텐스 하이드레이션 크림', 87000, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-7ccc78e34cb74ad0b3751b3263efcf94.webp?v=110325011627", lang),
  createProduct('21', '시너맥스', 81860, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-640e0386037343af91458c3a2b537fe2.webp?v=241024012520", lang),
  createProduct('22', '시너지 맥시멈 프로틴 단백질', 81430, 'Fitness', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-56a7109c91b54558a025e4977f2d6e33.webp?v=141025062622", lang),
  createProduct('23', '비타리프트', 81000, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-30d62d7327484c12b4e488441fc1ba48.webp?v=190824011148", lang),
  createProduct('24', '트루그린 플러스 라임향', 81000, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-bad40831e057471ca65a5519633a3ab9.webp?v=110325041928", lang),
  createProduct('25', '트루그린(액상형)', 81000, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-d6853bf65f7e4f309f24941213b92d28.webp?v=100225060123", lang),
  createProduct('26', '시너지 아쿠아셀 알티지 오메가-3', 74860, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-b2448a65c3424c10aca0204114b2440d.webp?v=050924064018", lang),
  createProduct('27', '미스티카', 73860, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-47438d31c48c4f16915990b3ad123a0f.webp?v=201124004811", lang),
  createProduct('28', '아이플러스', 73570, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-917340388d294dec844451ac57f70839.png?v=190824022607", lang),
  createProduct('29', '프로바이오틱스 플러스', 72000, 'Microbiome', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-a09df56507d94b719c334cee45f5d834.webp?v=260924010038", lang),
  createProduct('30', '노니플러스', 71290, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-9c8b04dc095b4d4ba25a422a68da8884.png?v=160824011648", lang),
  createProduct('31', '카페 인디마 디팻', 67570, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-d65e681fd3784dd29c4a895550bbf6b4.webp?v=160824034557", lang),
  createProduct('32', '시너뷰 콜라겐', 63000, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-b64381d5937643f0afb17a9f4a76d67e.webp?v=020924063221", lang),
  createProduct('33', '유알아이-헬스 혼합비타민', 59290, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-c6d5f9de719743d18434c39b85d629db.png?v=190824040931", lang),
  createProduct('34', '브래니악스 종합비타민&멀티무기질', 58140, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-5c1b8df33b064f5aa82f88f09c242887.png?v=190824010525", lang),
  createProduct('35', '라마라 래디언스 오일', 57000, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-373e8e454f6a4e74acb2a30b11a7b94e.webp?v=040425040949", lang),
  createProduct('36', '라마라 모이스처 부스트 에멀전', 57000, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-9cba0087f0be46c681b642c1400214e6.webp?v=110325010847", lang),
  createProduct('37', '시너핏 다이어트 젤리', 55570, 'Weight Management', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-19ed389680fe4be5b0745acef516af32.webp?v=071124011859", lang),
  createProduct('38', '시너지 멀티엔자임', 54860, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-ccdd7e69bae34cb6a48eb2e0d3a9e373.png?v=190824015658", lang),
  createProduct('39', '라마라 안티폴루션 리바이탈라이징 컨센트레이트', 54000, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-cf3eed4c99b143d193e7f2bb5f218e26.webp?v=110325011530", lang),
  createProduct('40', '라마라 선 쉴드', 54000, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-a57010d09fad4cc48a888cb7ba0726bd.png?v=190825042630", lang),
  createProduct('41', '라마라 리빌링 아이 크림', 52500, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-2c111f395d4a433dba2ec2ae3c89debb.webp?v=130125053508", lang),
  createProduct('42', '이지-오 혼합비타민&아연', 49570, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-06287eb23d614806a95c915630e33c05.png?v=190824041347", lang),
  createProduct('43', '비-프라임 마그네슘', 48710, 'Microbiome', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-3045e43a2467491a891d43293a5b9b02.png?v=170625054213", lang),
  createProduct('44', '라마라 스킨 액티베이팅 토너', 48000, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-26f3d48449ca42379b07f3b9801885b7.png?v=161024020844", lang),
  createProduct('45', '시너지 코큐텐', 48000, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-4740a9c436b948708be66660ae137ed9.webp?v=110325020257", lang),
  createProduct('46', '오스테오부스트', 46860, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-8da022f04e974f07b8561df075d7eb81.webp?v=200125012600", lang),
  createProduct('47', '라마라 데일리 너리싱 클렌저', 45000, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-30acf31ebdd54b9f896b62a35aa689e1.webp?v=110325011357", lang),
  createProduct('48', '뷰티 에센셜 멀티비타민&아연', 44570, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-de004e93690e4f7581d9081924e92061.png?v=190824010036", lang),
  createProduct('49', '마사지 오일', 38430, 'Skincare & Beauty', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-f32f68c0bd1d415ab74509f4c1f2e1cf.webp?v=060325062328", lang),
  createProduct('50', '라마라 안티폴루션 엑스폴리에이팅 클렌저', 35200, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-6eea8f44e4c74b1da87efa5c0d9d102a.webp?v=110325010750", lang),
  createProduct('51', '비타민 D3', 33710, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-f9a90150b6f44bb5aa95ebbac69a82f9.png?v=190824013335", lang),
  createProduct('52', '라마라 리플레니싱 바디 로션', 33000, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-6d31b32cdcbf47ae8bd71985e68fa501.webp?v=110325041955", lang),
  createProduct('53', '라마라 수딩 베라 젤', 33000, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-ce77b13896e94501a03bfbf8049ee470.webp?v=110325042420", lang),
  createProduct('54', '라마라 너리싱 바디 워시', 31500, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-24e3723ca5304b9c8ab9fabe704836b3.webp?v=130125054145", lang),
  createProduct('55', '라마라 하이드레이팅 샴푸', 28500, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-3c4e5a63f1a84c70976f0741bc6451dd.webp?v=110325042117", lang),
  createProduct('56', '라마라 하이드레이팅 컨디셔너', 28500, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-1cff7ccf6cf94a958db19de87099fe76.webp?v=130125053854", lang),
  createProduct('57', '레몬 오일', 19290, 'Skincare & Beauty', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-788bb183cb3c406aab836acf36396a86.webp?v=070325001908", lang),
  createProduct('58', '티트리 오일', 19290, 'Skincare & Beauty', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-4f9bd7118a4e4de8b9c4db041214d544.png?v=190824023338", lang),
  createProduct('59', '페퍼민트 오일', 19290, 'Skincare & Beauty', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-927986b47d4e41cda8f8ab27dea48091.webp?v=260924010203", lang),
  createProduct('60', '후라보-씨 멀티비타민&아연', 19290, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-d0e15622915540c893b16b29ddc7ed4e.png?v=190824014345", lang),
  createProduct('61', '맨솔 오일', 18710, 'Skincare & Beauty', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-d1907e68ad144df1b3dba008f5e7d6f3.png?v=190824022806", lang),
  createProduct('62', '시너후레쉬 퓨어 여행용 세트(3+1)', 18000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-f54573f59922474e86cfc996c068e985.webp?v=231125235439", lang),
  createProduct('63', '시너후레쉬 퓨어 칫솔', 18000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-6b9bc347b26542b3afeb9ae41878d6af.png?v=190824034441", lang),
  createProduct('64', '라벤더 오일', 16860, 'Skincare & Beauty', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-ad8ed578a89c4529a333ef331d9e5167.webp?v=070325000527", lang),
  createProduct('65', '프로스택 블렌더 바틀', 16500, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-1207409466e441fcb99f55ca4b84f967.webp?v=030425052624", lang),
  createProduct('66', '라마라 리뉴잉 핸드 크림', 15000, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-a7b4eaee59634c0696cd547d28c22cb3.webp?v=110325042502", lang),
  createProduct('67', '시너지 크리스탈 스마트 그립', 30000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-f8481156282c4bdf8d5b3e0e92cd6a30.png?v=090926232614", lang),
  createProduct('68', '시톡 에코백', 15000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-783c64c3e5a04b2585a4fef2c9b364ff.png?v=100926012827", lang),
  createProduct('69', '시톡에코백', 15000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-30b9d41fc036f460689a83100d2b8d.webp?v=110325013317", lang),
  createProduct('70', '시너지 크리스탈 스마트 그립', 30000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-64109b4e7016acb6db21eaf0008eb3.png?v=050722230614", lang),
  createProduct('71', '로즈메리 오일', 12000, 'Skincare & Beauty', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-8f275a4f8e974eeabd0b19a01953f768.webp?v=060325061558", lang),
  createProduct('72', '프로알지-9 usb', 12000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-ad9da126ec0f9d57cb7f681befe51c.webp?v=110325015248", lang),
  createProduct('73', '허브 쉐이커(1,000ml)', 500, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-922c8dbd3f779418a4af1066c52f78.webp?v=110325015119", lang),
  createProduct('74', '시너지 진공 텀블러', 0, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-80f55b7de7f9c32dc62eef4a93e005.webp?v=110325013536", lang),
  createProduct('75', '원팩 파우치', 9000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-e7cd4f7021fb421a9a5a18690c829f02.png?v=260226014332", lang),
  createProduct('76', '시너후레쉬 퓨어 치약', 8570, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-312cc6f8c83a41b3b3978a4554ea6bfb.png?v=190824034833", lang),
  createProduct('77', '시너지 스트로우 쉐이커', 8000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-a9f07f4bb50f4da09004077a23565b1c.webp?v=110325013853", lang),
  createProduct('78', '시너후레쉬 퓨어 여행용 세트', 6000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-a472a23024d945da880a95bd231b639e.png?v=190824042353", lang),
  createProduct('79', '에스엘엠 파우더 컨테이너', 5000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-08920a4a921d4a56ba2e5871c5e18b00.png?v=090926064844", lang),
  createProduct('80', '클리어 롤 온 바틀', 3500, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-9ea1924501e64dd9be2e7c0b3fc83dcf.webp?v=110325015425", lang),
  createProduct('81', '시너지 에코백', 0, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-0cc04355ec9b4439bf62bd96ec141823.png?v=100926021631", lang),
  createProduct('82', '시너지 클립 볼펜 세트', 0, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-445fafba56497786e8e452bfc0cce8.webp?v=110325013407", lang),
  createProduct('83', '트루리엄 멀티타입 순면 화장솜', 2300, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-69f4f95259669780632d2f096d4e5f.webp?v=110325015333", lang),
  createProduct('84', '시너지 팝콘 거치대', 0, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-d0a3367469af978d0e36ed54105cad.webp?v=110325013453", lang),
  createProduct('85', '시너지 플래너 리필지', 2000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-faa834edbf7c47bc86966915e387893b.png?v=090926062927", lang),
  createProduct('86', '드롭퍼 바틀 2 oz', 1500, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-03c39da0fad4359f92fb0f8c21c139.webp?v=110325013617", lang),
  createProduct('87', '뉴 허브 컨테이너', 0, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-ff29443393294e14b3cf9cf908b325dc.png?v=090926065406", lang),
  createProduct('88', '뉴 허브 컨테이너', 0, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-a935ce1265d4a1408c990c4fea4b51.webp?v=110325015200", lang),
  createProduct('89', '시너지 지퍼백', 1100, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-42dacfb295146589202fde47d401d2.png?v=050722230553", lang),
  createProduct('90', '엘리트헬스 지퍼백', 1000, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-9a7ee6399ab76a52a45e6c2fdf13df.webp?v=110325014255", lang),
  createProduct('91', '음료 선물 쇼핑백', 600, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-90b0a06972de98503de774c4b6eb68.webp?v=110325015027", lang),
  createProduct('92', '펌프 디스펜서', 0, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-e679063b1c9548b49ce08a65a0818580.png?v=100926023910", lang),
  createProduct('93', '스프레이 바틀', 0, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-c329dfb57e8343a8be0d5d1c874cd082.webp?v=110325013941", lang),
  // ── 마스터 가이드 기준 신규 추가 품목 (공식 이미지·가격 확인 필요) ──
  createProduct('94', '루네아', 0, 'Core Nutrition', '', lang),
  createProduct('95', '에너-지 혼합비타민', 0, 'Core Nutrition', '', lang),
  createProduct('96', '시너지 에센셜 그린', 0, 'Core Nutrition', '', lang),
  createProduct('97', '라마라 오메가 알지-9 세럼', 0, 'L\'amara', '', lang),
  createProduct('98', '라마라 안티폴루션 하이드로겔 마스크', 0, 'L\'amara', '', lang),
  // ── 대표 세트·패키지 ──
  createProduct('pk1', '시너지 원팩 기본 프로그램', 0, 'Package', '', lang),
  createProduct('pk2', '뉴 헬스챌린지 패키지', 0, 'Package', '', lang),
  createProduct('pk3', '메가 원팩 다이어트 프로그램', 0, 'Package', '', lang),
  createProduct('pk4', '뉴트리션 패키지 (3개월 이상)', 0, 'Package', '', lang),
  createProduct('pk5', '엘리트헬스 F&P 영양보충 킷', 0, 'Package', '', lang),
];

export const categories: {name: string, type: 'category' | 'pack'}[] = [
  { name: 'Core Nutrition', type: 'category' },
  { name: 'Fitness', type: 'category' },
  { name: 'Skincare & Beauty', type: 'category' },
  { name: 'Weight Management', type: 'category' },
  { name: 'Microbiome', type: 'category' },
  { name: 'L\'amara', type: 'category' },
  { name: 'Accessories', type: 'category' },
  { name: 'Package', type: 'pack' },
];
