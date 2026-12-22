import { CatalogItem, ProductInfo, LegalType, ConcernTag, Category } from './types';
import { enrichedProductInfo } from './catalogEnriched';

/**
 * 시너지월드와이드 전제품 마스터 데이터 (상세페이지용)
 * 출처: 「시너지월드와이드 전제품 마스터 데이터베이스 및 쇼핑몰·상세페이지 구축 가이드」 (2026.12)
 * ※ verify 항목은 오픈 전 실물 한글표시사항 및 본사 최신 공식 제품 가이드북과 1:1 대조 필수
 */

export const LEGAL_LABEL: Record<LegalType, string> = {
  health: '건강기능식품',
  food: '일반식품',
  functionalCosmetic: '기능성화장품',
  cosmetic: '화장품',
  package: '혼합 패키지',
  accessory: '판매보조용품',
  unverified: '라벨 확인 필요',
};

export const LEGAL_COLOR: Record<LegalType, string> = {
  health: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  food: 'bg-amber-50 text-amber-700 border-amber-200',
  functionalCosmetic: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
  cosmetic: 'bg-pink-50 text-pink-700 border-pink-200',
  package: 'bg-sky-50 text-sky-700 border-sky-200',
  accessory: 'bg-gray-100 text-gray-600 border-gray-200',
  unverified: 'bg-red-50 text-red-600 border-red-200',
};

export const CONCERN_LABEL: Record<ConcernTag, string> = {
  fatigue: '일상 활력·에너지',
  men: '남성 전립선·활력',
  eye: '눈 건강',
  diet: '체중·식단 관리',
  skin: '탄력·보습 홈케어',
  gut: '장 건강',
  bone: '뼈 건강',
  antioxidant: '항산화·면역',
  energy: '일상 활력·에너지',
  body: '헤어·바디케어',
};

const HEALTH_CAUTIONS = [
  '본 제품은 질병의 예방 및 치료를 위한 의약품이 아닙니다.',
  '특정 질환이 있거나 의약품 복용 중인 경우, 임산부·수유부는 섭취 전 전문가와 상담하십시오.',
  '알레르기 체질 등은 개인에 따라 과민반응을 나타낼 수 있으므로 원료를 확인 후 섭취하십시오.',
  '1일 섭취량을 초과하지 마십시오.',
];

const FOOD_CAUTIONS = [
  '본 제품은 건강기능식품이 아닌 일반식품입니다.',
  '알레르기 유발 성분은 실물 제품의 한글표시사항을 확인하십시오.',
];

const COSMETIC_CAUTIONS = [
  '화장품 사용 시 또는 사용 후 직사광선에 의하여 사용부위가 붉은 반점, 부어오름 또는 가려움증 등의 이상 증상이나 부작용이 있는 경우 전문의 등과 상담할 것',
  '상처가 있는 부위 등에는 사용을 자제할 것',
  '어린이의 손이 닿지 않는 곳에 보관하고, 직사광선을 피해서 보관할 것',
];

export const getDefaultCautions = (legalType: LegalType): string[] => {
  switch (legalType) {
    case 'health': return HEALTH_CAUTIONS;
    case 'food': return FOOD_CAUTIONS;
    case 'functionalCosmetic':
    case 'cosmetic': return COSMETIC_CAUTIONS;
    case 'package': return [
      '본 패키지는 건강기능식품과 일반식품이 함께 구성된 세트입니다. 구성품별 법적 유형을 확인하십시오.',
      '패키지 구성품 및 증정품은 본사 프로모션 시즌에 따라 변동될 수 있습니다.',
      ...HEALTH_CAUTIONS.slice(0, 2),
    ];
    default: return [];
  }
};

const baseProductInfo: Record<string, ProductInfo> = {
  // ─────────────────────────────────────────────
  // 3-1. 건강기능식품 및 기능성 영양제 (23종)
  // ─────────────────────────────────────────────
  '2': {
    legalType: 'health',
    englishName: 'ProArgi-9+',
    badge: 'BEST SELLER',
    spec: '총 360g (12g × 30포) / 1포당 25kcal, 탄수화물 6g',
    headline: '시너지를 대표하는 베스트셀러. 하루 한 포로 비타민C·B6·엽산·B12의 4가지 기능성을 한 번에 챙기는 데일리 멀티비타민.',
    targets: [
      '불규칙한 식습관·스트레스로 영양 균형이 깨진 현대인',
      '항산화 및 일상 활력 관리를 원하는 분',
      '간편한 스틱형으로 매일 꾸준히 섭취하고 싶은 분',
    ],
    ingredients: [
      { name: '비타민C', amount: '60mg (1일 영양성분 기준치의 60%)' },
      { name: '비타민B6', amount: '2mg (133%)' },
      { name: '엽산', amount: '300μg (75%)' },
      { name: '비타민B12', amount: '6μg (250%)' },
      { name: 'L-아르지닌', note: '부원료 (EU판 5,000mg 기준, 국내 함량 라벨 확인)' },
      { name: '석류농축액 · 수박·포도껍질·적포도주추출물', note: '부원료' },
      { name: 'D-리보오스 · 비타민D3', note: '부원료' },
    ],
    nutrition: [
      { name: '비타민C', amount: '60mg', pct: 60 },
      { name: '비타민B6', amount: '2mg', pct: 133 },
      { name: '엽산', amount: '300μg', pct: 75 },
      { name: '비타민B12', amount: '6μg', pct: 250 },
    ],
    claims: [
      '비타민C: 유해산소로부터 세포를 보호하는데 필요',
      '비타민B6: 혈액의 호모시스테인 수준을 정상으로 유지하는데 필요',
      '엽산: 세포와 혈액생성에 필요',
      '비타민B12: 정상적인 엽산 대사에 필요',
    ],
    usage: '1일 1회, 1회 1포(12g)를 물 120~240ml에 타서 드십시오.',
    faq: [
      { q: '비타민C가 60%인데 추가로 챙겨야 하나요?', a: '비타민C와 아연까지 1일 기준치 100%를 채우고 싶다면 프로가드(시너뮨) 또는 바이타팩을 함께 구성하는 것을 권장합니다.' },
      { q: 'L-아르지닌 함량은 얼마인가요?', a: '국내판은 L-아르지닌이 부원료로 표기됩니다. 정확한 함량은 실물 제품의 한글표시사항을 확인해 주세요.' },
      { q: '언제 마시는 것이 좋나요?', a: '특정 시간 제한은 없으며, 매일 같은 시간대에 꾸준히 섭취하는 루틴을 권장합니다.' },
    ],
    verify: ['국내판 L-아르지닌 부원료 함량', '2026년 공식 소비자가·회원가'],
    globalMap: { name: 'ProArgi-9+', note: 'EU판의 산화질소·혈류 서포트 설명은 국내 광고에 사용할 수 없습니다. 국내는 비타민C·B6·엽산·B12 고시 기능성 범위 내에서만 광고 가능합니다.' },
    crossSell: ['12', '16', '6', 'pk1'],
    concerns: ['antioxidant', 'energy'],
  },
  '12': {
    legalType: 'health',
    englishName: 'ProGuard / SynerMune',
    spec: '총 150g (5g × 30포)',
    headline: '1포로 4중 기능성 영양소 100%. 바쁜 일상 속 정상적인 면역기능과 항산화를 간편하게 챙기는 원팩 핵심 구성품.',
    targets: [
      '운동으로 항산화 관리가 필요한 분',
      '바쁜 일상 속 간편하게 정상적인 면역기능을 챙기려는 분',
      '프로알지-9 플러스와 함께 원팩 루틴을 시작하는 분',
    ],
    ingredients: [
      { name: '4중 기능성 멀티비타민', note: '세부 함량 라벨 확인' },
      { name: '아연', amount: '1일 영양성분 기준치 100%' },
      { name: '혼합베리향', note: '라즈베리·딸기·블루베리' },
    ],
    claims: [
      '아연: 정상적인 면역기능에 필요',
      '아연: 정상적인 세포분열에 필요',
      '4중 기능성 영양소를 1포로 100% 간편 섭취',
    ],
    usage: '1일 1회, 1포를 물 180ml에 용해하여 드십시오.',
    faq: [
      { q: '프로가드와 시너뮨은 다른 제품인가요?', a: '유통 채널상 원팩 구성품으로 프로가드·시너뮨이 병기 또는 대체 안내되고 있습니다. 주문 시점의 본사 공식 구성을 확인해 주세요.' },
    ],
    verify: ['4중 기능성 영양소 각각의 명칭 및 함량', '프로가드/시너뮨 국내 공식 명칭 확정'],
    crossSell: ['2', '16', 'pk1'],
    concerns: ['antioxidant'],
  },
  '94': {
    legalType: 'health',
    englishName: 'LUNÉA',
    badge: '2026.11 NEW',
    spec: '개별 스틱형',
    headline: '아시아 여성의 일상 피로 고민을 담아 휴즈 연구혁신센터 바르가비(Bhargavi) 박사가 개발에 참여한 여성 특화 데일리 스틱.',
    targets: [
      '육아·가사·업무를 병행하는 워킹맘',
      '잦은 야근과 스트레스로 피로가 누적된 현대 여성',
      '맛있고 간편한 데일리 루틴을 찾는 여성',
    ],
    ingredients: [
      { name: '홍경천 추출물', note: '주원료 (기능성 원료)' },
      { name: '6종 베리류', note: '부원료' },
      { name: '석류과즙농축물 · 녹차잎추출물 · 포도씨추출물', note: '부원료' },
      { name: '천연 유자향 · 베리 블렌드', note: '향미' },
    ],
    claims: ['홍경천 추출물: 스트레스로 인한 피로 개선에 도움을 줄 수 있음'],
    features: ['본사 휴즈 연구혁신센터 여성 연구원 개발 참여', '상큼한 유자·베리 풍미의 스틱형'],
    usage: '1일 1회, 1포를 물 180ml에 용해하여 드십시오.',
    faq: [
      { q: '남성도 섭취할 수 있나요?', a: '여성의 피로 고민에 맞춰 설계되었지만 성별 섭취 제한은 없습니다. 실물 표시사항의 섭취 시 주의사항을 확인해 주세요.' },
    ],
    verify: ['홍경천 추출물 1일 섭취량 함량', '규격(총 중량·포 수)', '공식 소비자가'],
    crossSell: ['2', '48', '11'],
    concerns: ['energy'],
  },
  '11': {
    legalType: 'health',
    englishName: 'TRU GLO',
    badge: '2026.01 NEW',
    spec: '2026년 1월 5일 출시 (규격 라벨 확인 필요)',
    headline: '프리미엄 FloraGLO® 루테인에 일상 활력 영양소를 더해 눈 건강과 데일리 에너지를 동시에 케어하도록 설계했습니다.',
    targets: [
      '디지털 기기 사용이 잦은 직장인·학생',
      '눈 건강과 일상 활력을 함께 관리하고자 하는 분',
    ],
    ingredients: [
      { name: 'FloraGLO® 루테인', note: '프리미엄 루테인 원료' },
      { name: '일상 활력 영양소', note: '세부 배합 라벨 확인' },
    ],
    claims: ['눈 건강과 일상 활력 에너지를 함께 케어하도록 설계', '섭취 편의성 강화 포뮬러'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['국내 최종 품목유형(건강기능식품 여부)', '루테인 함량 및 식약처 인정 기능성 문구', '규격·섭취법'],
    crossSell: ['28', '94'],
    concerns: ['eye', 'energy'],
  },
  '8': {
    legalType: 'health',
    englishName: 'Synergy M Pick',
    badge: '2026 NEW',
    spec: '국내 제조 ((주)서흥, 2026.01.20 신고)',
    headline: '전립선 건강 기능성 원료 SHPro®(참당귀·황기 추출 복합물)를 담은 2026년 남성 특화 건강기능식품.',
    targets: ['전립선 건강 관리가 필요한 중장년층 남성'],
    ingredients: [{ name: 'SHPro® (참당귀·황기 추출 복합물)', note: '전립선 건강 기능성 원료' }],
    claims: ['전립선 건강 유지에 도움을 줄 수 있음'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['SHPro® 1일 섭취량 함량', '규격·섭취법', '식약처 인정 기능성 문구 원문'],
    crossSell: ['9', '2'],
    concerns: ['men'],
  },
  '9': {
    legalType: 'health',
    englishName: 'PowerMato Plus',
    spec: '(550mg × 4캅셀) × 30포 (총 66g)',
    headline: '쏘팔메토·옥타코사놀·아연·비타민E를 1포에 담은 4중 복합 기능성 남성 케어.',
    targets: [
      '잔뇨감이 있거나 전립선 건강 유지를 원하는 40대 이상 남성',
      '지구력 증진을 원하는 분',
    ],
    ingredients: [
      { name: '쏘팔메토 열매 추출물 (로르산)', amount: '115mg' },
      { name: '옥타코사놀', amount: '10mg' },
      { name: '아연', amount: '8.5mg (100%)' },
      { name: '비타민E', amount: '11mg α-TE (100%)' },
    ],
    nutrition: [
      { name: '아연', amount: '8.5mg', pct: 100 },
      { name: '비타민E', amount: '11mg α-TE', pct: 100 },
    ],
    claims: [
      '쏘팔메토 열매 추출물: 전립선 건강의 유지에 도움을 줄 수 있음',
      '옥타코사놀: 지구력 증진에 도움을 줄 수 있음',
      '아연: 정상적인 면역기능 및 세포분열에 필요',
      '비타민E: 유해산소로부터 세포를 보호하는데 필요',
    ],
    usage: '1일 1회, 1포(4캅셀)를 물과 함께 섭취하십시오.',
    cautions: ['대두, 돼지고기(돈피 젤라틴)를 함유하고 있습니다.'],
    crossSell: ['8', '26'],
    concerns: ['men', 'energy'],
  },
  '29': {
    legalType: 'health',
    englishName: 'Probiotics Plus',
    spec: '총 90g (3g × 30포) / 1포당 10kcal',
    headline: '영·유아 장과 김치 등 발효식품 유래 10종 혼합 유산균 100억 CFU. 포도맛 분말로 남녀노소 간편하게.',
    targets: [
      '배변활동이 원활하지 않은 분',
      '잔변감이 있는 남녀노소',
      '물 없이 간편한 유산균을 찾는 분',
    ],
    ingredients: [
      { name: '10종 혼합 유산균', amount: '100억 CFU' },
      { name: '포도과즙분말', note: '부원료' },
    ],
    claims: [
      '유산균 증식 및 유해균 억제에 도움을 줄 수 있음',
      '배변활동 원활에 도움을 줄 수 있음',
    ],
    usage: '1일 1회, 1포를 직접 섭취하십시오.',
    cautions: ['우유, 대두를 함유하고 있습니다.'],
    crossSell: ['10', '5'],
    concerns: ['gut'],
  },
  '10': {
    legalType: 'health',
    englishName: 'Control FOS',
    spec: '미국 제조 수입 (2026.07.03 신고)',
    headline: '장내 유익균의 먹이가 되는 프락토올리고당(FOS) 프리바이오틱스. 메가 원팩 패키지 핵심 구성품.',
    targets: [
      '장내 유익균 증식과 원활한 배변활동을 원하는 분',
      '식단 관리 중 장 환경을 함께 챙기려는 분',
    ],
    ingredients: [{ name: '프락토올리고당(FOS)', note: '주원료 (세부 g 함량 라벨 확인)' }],
    claims: [
      '프락토올리고당: 장내 유익균 증식 및 배변활동 원활에 도움을 줄 수 있음',
    ],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['프락토올리고당 1일 섭취량 g 함량', '열량(45kcal) 기준 단위'],
    crossSell: ['29', '22', 'pk3'],
    concerns: ['gut', 'diet'],
  },
  '18': {
    legalType: 'health',
    englishName: 'Double Burn',
    headline: '밥·빵·면 위주의 식단이라면. 가르시니아캄보지아 추출물(HCA)로 탄수화물이 지방으로 합성되는 것을 억제합니다.',
    targets: ['탄수화물 섭취 비중이 높고 체지방 감소를 목표로 하는 분'],
    ingredients: [{ name: '가르시니아캄보지아 추출물 (HCA)', note: '주원료' }],
    claims: ['가르시니아캄보지아 추출물: 탄수화물이 지방으로 합성되는 것을 억제하여 체지방 감소에 도움을 줄 수 있음'],
    features: ['무미·무취에 가까운 정제/캡슐형'],
    usage: '실물 제품의 섭취 방법을 확인하십시오. 식후 충분한 물과 함께 섭취를 권장합니다.',
    faq: [
      { q: '섭취 후 속이 더부룩할 수 있나요?', a: '개인에 따라 가스 참 등 불편감을 느낄 수 있습니다. 식후 충분한 수분과 함께 섭취하고, 불편감이 지속되면 섭취를 중단하고 전문가와 상담하세요.' },
    ],
    verify: ['HCA 1일 섭취량 함량', '제형·규격·섭취법'],
    crossSell: ['13', '10', 'pk3'],
    concerns: ['diet'],
  },
  '6': {
    legalType: 'health',
    englishName: 'VitaPack',
    spec: '60포 구성 (상세 함량 라벨 확인)',
    headline: '필수 멀티비타민과 무기질을 한 포에. 뉴트리션·메가원팩·엘리트헬스 패키지의 기본 베이스.',
    targets: [
      '불규칙한 식사로 종합 비타민·무기질 보충이 필요한 현대인',
      '청소년·노년층의 기초 영양 관리',
    ],
    ingredients: [{ name: '멀티비타민 및 무기질 종합 배합', note: '세부 함량 라벨 확인' }],
    claims: ['종합 비타민·무기질 보충'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['비타민·무기질 개별 함량 및 고시 기능성 문구', '1일 섭취량(포 수)'],
    crossSell: ['2', '26', 'pk5'],
    concerns: ['antioxidant', 'energy'],
  },
  '26': {
    legalType: 'health',
    englishName: 'AquaCell rTG Omega-3',
    spec: '연질캡슐형',
    headline: 'rTG 형태의 EPA·DHA에 체내 흡수율을 높이는 아쿠아셀(AquaCell) 공법을 적용한 프리미엄 오메가-3.',
    targets: [
      '기름진 식습관으로 혈중 중성지질 관리가 필요한 분',
      '체내 흡수율을 중시하는 분',
    ],
    ingredients: [
      { name: 'EPA 및 DHA 함유 유지 (rTG)', note: 'EPA+DHA 합계 함량 라벨 확인' },
      { name: '아쿠아셀(AquaCell) 공법', note: '흡수율 향상 기술' },
    ],
    claims: ['EPA 및 DHA 함유 유지: 혈중 중성지질 개선·혈행 개선에 도움을 줄 수 있음 (EPA+DHA 합계 함량에 따른 인정 범위 확인 필수)'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['EPA+DHA 합계 함량 및 그에 따른 식약처 인정 기능성 범위', '아쿠아셀 공법 표기 가능 여부(자율심의)'],
    globalMap: { name: 'Omega-3', note: 'EU판은 냉수어유 1,000mg 캡슐. 국내판은 아쿠아셀 rTG 공법 적용판으로 차별화됩니다.' },
    crossSell: ['2', '6', 'pk5'],
    concerns: ['antioxidant'],
  },
  '22': {
    legalType: 'health',
    englishName: 'Maximum Protein',
    spec: '분말형 / 미국 제조 수입 (2026.07 신고)',
    headline: '유청단백질농축물(WPC) 기반 건강기능식품 단백질 보충제. 메가원팩·뉴트리션 패키지의 핵심 단백질원.',
    targets: ['식단 관리 중인 분', '운동 전후 양질의 유청단백질 보충이 필요한 분'],
    ingredients: [
      { name: '유청단백질농축물 (WPC)', note: '주원료' },
      { name: '기타 9개 원료', note: '라벨 확인' },
    ],
    claims: ['단백질: 근육, 결합조직 등 신체조직의 구성성분'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    cautions: ['우유를 함유하고 있습니다.'],
    verify: ['1회 단백질 함량', '고시 기능성 문구 원문'],
    crossSell: ['13', '10', 'pk3'],
    concerns: ['diet', 'energy'],
  },
  '46': {
    legalType: 'health',
    englishName: 'OsteoBoost',
    spec: '532mg × 180캡슐 (총 95.8g)',
    headline: '칼슘과 비타민D를 함께 담아 뼈와 치아 형성, 골격 건강 유지를 위한 복합 보충.',
    targets: [
      '뼈 건강 관리가 필요한 중장년·노년층',
      '골격 형성이 활발한 청소년',
    ],
    ingredients: [
      { name: '칼슘' },
      { name: '비타민D' },
      { name: '마그네슘', note: '일부 유통처 표기 — 라벨 확인' },
    ],
    claims: [
      '칼슘: 뼈와 치아 형성에 필요, 골다공증발생 위험 감소에 도움을 줌',
      '비타민D: 칼슘과 인이 흡수되고 이용되는데 필요, 뼈의 형성과 유지에 필요',
    ],
    usage: '1일 2회 섭취 (1회 섭취량 라벨 확인)',
    verify: ['칼슘·비타민D 함량', '마그네슘 포함 여부'],
    crossSell: ['51', '6'],
    concerns: ['bone'],
  },
  '51': {
    legalType: 'health',
    englishName: 'Vitamin D3',
    spec: '미국 제조 수입 (2026.05.27 신고)',
    headline: '실내 생활이 길어 햇빛이 부족한 분을 위한 비타민D3.',
    targets: ['실내 근무·학습으로 햇빛 노출이 부족한 직장인·학생'],
    ingredients: [{ name: '비타민D3', note: '주원료 (함량 라벨 확인)' }],
    claims: [
      '칼슘과 인이 흡수되고 이용되는데 필요',
      '뼈의 형성과 유지에 필요',
      '골다공증발생 위험 감소에 도움을 줌',
    ],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['비타민D 함량(μg) 및 기준치 %'],
    globalMap: { name: 'Vitamin D3', note: '국내 라벨 기준 식약처 고시 비타민D 기능성만 사용 가능합니다.' },
    crossSell: ['46'],
    concerns: ['bone'],
  },
  '95': {
    legalType: 'health',
    englishName: 'Ener-G',
    spec: '캡슐형 / 미국 수입 (2025.10.17 신고)',
    headline: '체내 에너지 생성에 필수적인 비타민B1·B2·B6를 담은 B군 특화 복합영양소.',
    targets: ['일상 에너지 대사와 활력 보충이 필요한 직장인·수험생'],
    ingredients: [
      { name: '비타민B1' },
      { name: '비타민B2' },
      { name: '비타민B6' },
    ],
    claims: [
      '비타민B1: 탄수화물과 에너지 대사에 필요',
      '비타민B2: 체내 에너지 생성에 필요',
      '비타민B6: 단백질 및 아미노산 이용에 필요',
    ],
    usage: '1일 2회, 1회 2캡슐을 물과 함께 섭취하십시오.',
    verify: ['B1·B2·B6 개별 함량', '공식 소비자가'],
    crossSell: ['2', '17', 'pk4'],
    concerns: ['energy'],
  },
  '42': {
    legalType: 'health',
    englishName: 'Easy-O',
    spec: '캡슐형 / 미국 수입 (2026.10.07 수정신고)',
    headline: '베타카로틴·비타민C·아연에 식물성 부원료를 더한 기초 항산화·면역 영양.',
    targets: ['피부·점막 건강 및 기초 항산화·아연 영양을 챙기려는 분'],
    ingredients: [
      { name: '베타카로틴 (비타민A)' },
      { name: '비타민C' },
      { name: '아연' },
      { name: '식물성 부원료', note: '특유의 허브향' },
    ],
    claims: [
      '비타민A: 어두운 곳에서 시각 적응을 위해 필요, 피부와 점막을 형성하고 기능을 유지하는데 필요',
      '비타민C: 유해산소로부터 세포를 보호하는데 필요',
      '아연: 정상적인 면역기능에 필요',
    ],
    usage: '1일 2회, 1회 2캡슐을 물과 함께 섭취하십시오.',
    faq: [
      { q: '냄새가 나나요?', a: '식물성 부원료 특유의 허브향이 있어 향에 민감한 분은 불편감을 느낄 수 있습니다. 충분한 물과 함께 빠르게 삼키는 것을 권장합니다.' },
    ],
    verify: ['개별 영양소 함량'],
    crossSell: ['12', '6'],
    concerns: ['antioxidant'],
  },
  '19': {
    legalType: 'health',
    englishName: 'DayCalm',
    spec: '캡슐/정제형',
    headline: '비타민A와 B군의 기초 균형을 챙기는 데일리 멀티비타민.',
    targets: ['바쁜 일상 속 기초 비타민A·B군 균형을 챙기려는 현대인'],
    ingredients: [
      { name: '베타카로틴 (비타민A)' },
      { name: '비타민B1' },
      { name: '비타민B6' },
      { name: '나이아신 (비타민B3)' },
    ],
    claims: [
      '비타민A: 피부와 점막을 형성하고 기능을 유지하는데 필요',
      '비타민B1: 탄수화물과 에너지 대사에 필요',
      '나이아신: 체내 에너지 생성에 필요',
    ],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['개별 영양소 함량', '섭취법'],
    crossSell: ['95', 'pk4'],
    concerns: ['energy'],
  },
  '17': {
    legalType: 'health',
    englishName: 'Liv-Care',
    spec: '캡슐형',
    headline: '복합비타민에 밀크씨슬추출물분말·L-아르지닌·타우린을 더한 지친 현대인을 위한 포뮬러.',
    targets: ['잦은 야근·회식·스트레스로 피로가 누적된 직장인'],
    ingredients: [
      { name: '복합비타민' },
      { name: '밀크씨슬추출물분말', note: '주원료 여부 라벨 확인 필수' },
      { name: 'L-아르지닌 · 타우린 · 비타민C', note: '부원료' },
    ],
    claims: ['복합비타민 기능성 (세부 문구 라벨 확인)'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    cautions: ['대두, 돼지고기(캅셀)를 함유하고 있습니다.'],
    verify: ['밀크씨슬(실리마린) 주원료 여부 — 주원료가 아닐 경우 "간 건강" 표현 사용 불가', '개별 영양소 함량'],
    crossSell: ['95', '2'],
    concerns: ['energy'],
  },
  '28': {
    legalType: 'health',
    englishName: 'Eye Plus',
    spec: '캡슐형',
    headline: '루테인에 비타민C·E, 아연, 구리를 더한 눈 건강 복합 케어.',
    targets: ['노화로 인한 황반색소 감소가 염려되는 분', '눈 항산화 영양을 찾는 분'],
    ingredients: [
      { name: '루테인' },
      { name: '비타민C · 비타민E' },
      { name: '아연 · 구리' },
    ],
    claims: [
      '루테인: 노화로 인해 감소될 수 있는 황반색소밀도를 유지하여 눈 건강에 도움을 줄 수 있음',
      '비타민E: 유해산소로부터 세포를 보호하는데 필요',
      '아연: 정상적인 면역기능에 필요',
    ],
    usage: '1일 1~2회, 1회 3캡슐을 물과 함께 섭취하십시오.',
    verify: ['루테인 1일 섭취량 함량'],
    crossSell: ['11', '26'],
    concerns: ['eye', 'antioxidant'],
  },
  '48': {
    legalType: 'health',
    englishName: 'Daily Beauty Essential',
    headline: '비타민C·B6·판토텐산·아연으로 데일리 영양 기초를 관리하는 포뮬러.',
    targets: ['간편한 데일리 멀티비타민·아연 보충을 원하는 여성 및 일반 소비자'],
    ingredients: [
      { name: '비타민C' },
      { name: '비타민B6' },
      { name: '판토텐산' },
      { name: '아연' },
    ],
    claims: [
      '비타민C: 유해산소로부터 세포를 보호하는데 필요',
      '판토텐산: 지방, 탄수화물, 단백질 대사와 에너지 생성에 필요',
      '아연: 정상적인 면역기능에 필요',
    ],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['개별 영양소 함량 및 기준치 %', '제형·섭취법'],
    crossSell: ['94', '12'],
    concerns: ['antioxidant'],
  },
  '43': {
    legalType: 'health',
    englishName: 'B-Prime (Global: Body Prime)',
    spec: '원팩·뉴 헬스챌린지 구성품',
    headline: '건강 관리 프로그램 시작 전, 기초 밸런스를 준비(Prime)하는 부드러운 포뮬러.',
    targets: [
      '다이어트·건강 챌린지 프로그램을 시작하는 분',
      '마그네슘·식이섬유 밸런스가 필요한 분',
    ],
    ingredients: [
      { name: '마그네슘', note: '글로벌 Body Prime 기준' },
      { name: 'Non-GMO 사과 펙틴', note: '글로벌 기준' },
      { name: '프룬 파우더', note: '글로벌 기준' },
    ],
    claims: ['마그네슘: 에너지 이용에 필요, 신경과 근육 기능 유지에 필요 (국내 기능성 인정 여부 확인 후 적용)'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['국내 품목유형 및 기능성 인정 여부', '국내판 원료 구성 (글로벌판과 상이 가능)'],
    globalMap: { name: 'Body Prime', note: '국내 정식 라벨의 품목유형 및 기능성 인정 여부 확인 후 문구 적용' },
    crossSell: ['pk1', 'pk2'],
    concerns: ['diet'],
  },
  '60': {
    legalType: 'health',
    englishName: 'Flavo-C',
    spec: '건강기능식품 > 복합영양소제품 / 미국 수입 (2026.05.19 신고)',
    headline: '복합영양소 보충용 건강기능식품.',
    targets: ['공식 팩트시트 확인 후 타깃 확정 필요'],
    ingredients: [{ name: '세부 성분·함량', note: '공개 자료 미비 — 본사 공식 라벨·팩트시트 확인 필수' }],
    claims: ['복합영양소 보충 (세부 기능성 문구 라벨 확인)'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['전성분 및 개별 함량', '식약처 인정 기능성 문구', '타깃 페르소나'],
    concerns: ['antioxidant'],
  },
  '33': {
    legalType: 'health',
    englishName: 'URI Health',
    spec: '뉴트리션 패키지 구성품',
    headline: '장기 영양 관리 패키지(뉴트리션 패키지)에 포함된 보충제.',
    targets: ['공식 팩트시트 확인 후 타깃 확정 필요'],
    ingredients: [{ name: '세부 성분·함량', note: '공개 자료 미비 — 본사 공식 라벨·팩트시트 확인 필수' }],
    claims: ['혼합비타민 보충 (세부 기능성 문구 라벨 확인)'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['국내 품목유형·규격', '전성분 및 개별 함량', '타깃 페르소나'],
    crossSell: ['pk4'],
  },

  // ─────────────────────────────────────────────
  // 3-2. 일반식품·음료베이스·식사대용 쉐이크
  // ─────────────────────────────────────────────
  '16': {
    legalType: 'food',
    englishName: 'SynerBeet',
    headline: '채소를 손질하거나 녹즙을 내기 어려운 분을 위한 간편 레드비트 음료. 맛있게 즐기는 원팩 핵심 구성품.',
    targets: ['채소 섭취가 부족한 직장인', '맛있고 간편한 원팩 데일리 루틴을 원하는 분'],
    ingredients: [{ name: '레드비트 기반 식물성 원료', note: '상세 영양성분 라벨 확인' }],
    claims: ['물에 타서 마시는 간편 레드비트 음료', '원팩 구성품 중 높은 기호성'],
    usage: '1일 1회, 1포를 물에 용해하여 드십시오.',
    faq: [
      { q: '비트 특유의 맛이 강한가요?', a: '대체로 맛·향 만족도가 높은 편이지만, 처음에는 비트 특유의 흙맛을 느낄 수 있습니다. 차갑게 마시면 더 깔끔하게 즐길 수 있습니다.' },
    ],
    verify: ['국내 최종 식품유형 (일반식품/음료 분말)', '영양성분'],
    crossSell: ['2', '12', 'pk1'],
    concerns: ['energy'],
  },
  '24': {
    legalType: 'food',
    englishName: 'TruGreen+ Lime',
    spec: '음료베이스 / 파우치형 라임맛 67.5g (2026.06.26 신고)',
    headline: '물에 희석해 수시로 마시는 상쾌한 라임맛 그린 음료.',
    targets: ['평소 맹물 마시기 어려운 분', '녹색 식물 기반 수분 보충을 일상화하려는 분'],
    ingredients: [
      { name: '알팔파잎' },
      { name: '보리순추출물' },
      { name: '라임향' },
    ],
    claims: ['물에 희석해 마시는 상쾌한 라임맛 그린 음료', '휴대가 간편한 파우치형'],
    usage: '적당량을 물에 희석하여 수시로 드십시오.',
    globalMap: { name: 'PhytoLife', note: '해외 설명의 "혈액 정화·LDL 산화 억제" 표현은 국내 사용 금지 (음료베이스=일반식품)' },
    crossSell: ['25', 'pk2'],
    concerns: ['energy'],
  },
  '25': {
    legalType: 'food',
    englishName: 'TruGreen',
    spec: '음료베이스 / 730ml 대용량 (2025.02 리뉴얼)',
    headline: '2025년 730ml 대용량으로 리뉴얼된, 가족이 함께 마시는 그린 음료베이스.',
    targets: ['평소 맹물 마시기 어려운 분', '가족 단위로 녹색 식물 기반 음료를 즐기려는 분'],
    ingredients: [
      { name: '알팔파잎' },
      { name: '보리순추출물' },
    ],
    claims: ['물에 희석해 수시로 마시는 그린 음료', '730ml 대용량으로 가족 단위 음용성 강화'],
    usage: '적당량을 물에 희석하여 수시로 드십시오.',
    globalMap: { name: 'PhytoLife', note: '해외 설명의 "혈액 정화·면역" 효능 표현은 국내 사용 금지' },
    crossSell: ['24', 'pk4'],
    concerns: ['energy'],
  },
  '96': {
    legalType: 'food',
    englishName: 'Essential Greens',
    headline: '번거로운 녹색 채소 섭취를 한 포로 간편하게 보완하는 그린 블렌드.',
    targets: ['육류·가공식품 위주 식습관으로 녹색 채소가 부족한 현대인'],
    ingredients: [{ name: '녹색 식물 유래 원료 블렌드', note: '세부 원재료 라벨 확인' }],
    claims: ['한 포로 간편하게 즐기는 식물성 그린 블렌드'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    verify: ['식품유형', '원재료 및 영양성분', '공식 소비자가', '공식 제품 이미지'],
    crossSell: ['24', '16'],
    concerns: ['energy'],
  },
  '5': {
    legalType: 'food',
    englishName: 'Biome DTX',
    spec: '과·채가공품 / 미국 수입 (2025.09.22 신고, 2026.08.21 수정)',
    headline: '식이섬유와 식물성 원료 중심의 가벼운 클린 식단을 위한 글루텐프리 드링크 믹스.',
    targets: ['식이섬유와 식물성 원료 중심의 가벼운 클린 식단을 병행하려는 분'],
    ingredients: [
      { name: '차전자피', note: '글로벌 Biome DT 기준' },
      { name: '브로콜리 · 이눌린', note: '글로벌 기준' },
      { name: '글루타민 · 아연', note: '글로벌 기준' },
    ],
    claims: ['물에 타서 마시는 식물성 드링크 믹스', '글루텐프리'],
    usage: '실물 제품의 섭취 방법을 확인하십시오.',
    cautions: ['일반식품이므로 "디톡스·독소 배출·면역" 표현을 사용할 수 없습니다.'],
    verify: ['국내판 원재료 구성'],
    globalMap: { name: 'Biome DT', note: '해외의 정화·면역 서포트 문구 직역 금지 (국내 과·채가공품)' },
    crossSell: ['29', '10', 'pk4'],
    concerns: ['gut'],
  },
  '13': {
    legalType: 'food',
    englishName: 'Balance Shake Crunch (Grain)',
    spec: '1포당 210~220kcal, 단백질 24g',
    headline: '바삭한 크런치 식감의 곡물맛 고단백 쉐이크. 바쁜 아침 든든한 한 끼.',
    targets: ['간편하고 든든한 고단백 한 끼를 찾는 직장인', '식감 있는 쉐이크 선호자', '운동인'],
    ingredients: [
      { name: '단백질', amount: '24g / 1포' },
      { name: '8종 비타민' },
      { name: '크런치 토핑 (곡물맛)' },
    ],
    nutrition: [
      { name: '열량', amount: '210~220kcal' },
      { name: '단백질', amount: '24g' },
    ],
    claims: ['1포 단백질 24g', '바삭한 크런치 식감의 곡물맛', '운동 직후나 바쁜 아침 한 끼로 간편하게'],
    usage: '1포를 물 또는 우유에 섞어 드십시오.',
    verify: ['체중조절용 조제식품 해당 여부'],
    globalMap: { name: 'SmartMeal', note: 'EU판은 비건 단백질 바닐라맛. 국내판은 3가지 맛 구성' },
    crossSell: ['14', '15', '22', 'pk2'],
    concerns: ['diet'],
  },
  '14': {
    legalType: 'food',
    englishName: 'Balance Shake Crunch (Chocolate)',
    spec: '1포당 210~220kcal, 단백질 24g',
    headline: '달콤한 초콜릿맛과 바삭한 크런치. 맛있게 채우는 고단백 한 끼.',
    targets: ['간편하고 든든한 고단백 한 끼를 찾는 직장인', '달콤한 맛을 선호하는 분', '운동인'],
    ingredients: [
      { name: '단백질', amount: '24g / 1포' },
      { name: '8종 비타민' },
      { name: '크런치 토핑 (초콜릿맛)' },
    ],
    nutrition: [
      { name: '열량', amount: '210~220kcal' },
      { name: '단백질', amount: '24g' },
    ],
    claims: ['1포 단백질 24g', '바삭한 크런치 식감의 초콜릿맛', '운동 직후나 바쁜 아침 한 끼로 간편하게'],
    usage: '1포를 물 또는 우유에 섞어 드십시오.',
    verify: ['체중조절용 조제식품 해당 여부'],
    crossSell: ['13', '15', '22'],
    concerns: ['diet'],
  },
  '15': {
    legalType: 'food',
    englishName: 'Balance Shake (Plain)',
    spec: '1포당 210~220kcal, 단백질 24g',
    headline: '깔끔한 플레인 고단백 쉐이크. 매일 질리지 않는 한 끼.',
    targets: ['깔끔한 맛의 고단백 한 끼를 찾는 분', '운동인'],
    ingredients: [
      { name: '단백질', amount: '24g / 1포' },
      { name: '8종 비타민' },
    ],
    nutrition: [
      { name: '열량', amount: '210~220kcal' },
      { name: '단백질', amount: '24g' },
    ],
    claims: ['1포 단백질 24g', '깔끔한 플레인맛', '운동 직후나 바쁜 아침 한 끼로 간편하게'],
    usage: '1포를 물 또는 우유에 섞어 드십시오.',
    verify: ['체중조절용 조제식품 해당 여부'],
    crossSell: ['13', '14', '22'],
    concerns: ['diet'],
  },

  // ─────────────────────────────────────────────
  // 3-3. 라마라(l'amara) 스킨·퍼스널케어
  // ─────────────────────────────────────────────
  '7': {
    legalType: 'cosmetic',
    englishName: "l'amara Deep Core PDRN Ampoule",
    badge: '2025.10 · 1분 완판',
    headline: '스피큘(Spicule)과 PDRN을 배합한 0단계 앰플. 저녁 세안 후 기초 전 단계에서 피부결을 정돈합니다.',
    targets: ['거친 피부결이 고민인 분', '흡수감 좋은 홈케어 루틴을 원하는 분'],
    ingredients: [
      { name: '스피큘 (Spicule)', note: '함량 완제품 기준 단위 병기 필요' },
      { name: 'PDRN', note: '원료 유래·함량 완제품 기준 단위 병기 필요' },
    ],
    claims: ['저녁 세안 후 기초 전 "0단계 앰플"', '피부결 정돈', '다음 단계 스킨케어의 흡수감을 높이는 루틴'],
    features: ['2025년 10월 출시 1분 만에 완판된 히트작'],
    usage: '저녁 세안 후 토너 전 단계에서 적당량을 얼굴 전체에 펴 바른 뒤 가볍게 두드려 흡수시킵니다. 스피큘 특유의 따끔거림이 있을 수 있습니다.',
    cautions: ['스피큘 성분으로 사용 시 일시적인 따끔거림이 느껴질 수 있습니다. 민감 피부는 패치 테스트 후 사용하십시오.'],
    verify: [
      '2026 식약처 PDRN 온라인 광고 집중점검 대상 — 함량은 `1,000ppm(0.1%)`처럼 완제품 기준 단위·백분율 병기',
      '"탄력" 등 효능 표현 시 실증자료 구비',
      '인체 유래 성분 오인(엑소좀·ECM), 의료기기·병원용 연상 표현 금지',
      '"1분 완판" 근거 자료 보관',
    ],
    crossSell: ['20', '44', '97'],
    concerns: ['skin'],
  },
  '97': {
    legalType: 'cosmetic',
    englishName: "l'amara Omega Argi-9 Serum",
    badge: '2026 NEW',
    headline: '2026년 라마라 스킨헬스 라인업을 확장하는 신규 세럼.',
    targets: ['라마라 스킨케어 루틴 사용자', '세부 타깃은 공식 자료 확인 후 확정'],
    ingredients: [{ name: '세부 전성분', note: '공개 자료 미비 — 공식 라벨 확인 필수' }],
    claims: ['라마라 2026년 신규 세럼'],
    usage: '세안 후 토너 다음 단계에서 적당량을 펴 바릅니다. (공식 사용법 확인)',
    verify: ['전성분', '용량·공식가', '효능 표현 및 실증자료', '공식 제품 이미지'],
    crossSell: ['7', '20'],
    concerns: ['skin'],
  },
  '47': {
    legalType: 'cosmetic',
    englishName: "l'amara Daily Nourishing Cleanser",
    spec: '120ml / 정가 45,000원',
    headline: '순한 젤리형 포뮬러로 노폐물과 묵은 각질을 부드럽게 씻어내고 세안 후에도 촉촉하게.',
    targets: ['민감·건성 피부', '데일리 순한 세안을 원하는 분'],
    ingredients: [
      { name: '효모/녹차발효여과물', note: '프로바이오틱스' },
      { name: '락토바실러스발효물', note: '프로바이오틱스' },
      { name: '조류추출물', note: '프리바이오틱스' },
      { name: '시트릭애씨드 (AHA)' },
    ],
    claims: ['노폐물과 묵은 각질을 부드럽게 세정', '세안 후 촉촉함 유지', '순한 젤리형 제형'],
    usage: '적당량을 손에 덜어 물과 함께 거품을 내어 마사지하듯 세안한 후 미온수로 헹굽니다.',
    crossSell: ['44', '36', '66'],
    concerns: ['skin'],
  },
  '44': {
    legalType: 'cosmetic',
    englishName: "l'amara Skin Activating Toner",
    spec: '120ml',
    headline: '세안 직후 피부 밸런스를 정돈하고 다음 단계 흡수를 돕는 프로바이오틱 데일리 토너.',
    targets: ['세안 후 당김이 느껴지는 분', '기초 루틴의 첫 단계를 정돈하고 싶은 분'],
    ingredients: [
      { name: '프로바이오틱스 (발효녹차)' },
      { name: '프리바이오틱스 (해조류)' },
    ],
    claims: ['세안 직후 피부 결·밸런스 정돈', '다음 단계 스킨케어의 흡수감 향상'],
    usage: '세안 후 화장솜 또는 손에 적당량을 덜어 피부결을 따라 정돈합니다.',
    crossSell: ['47', '36'],
    concerns: ['skin'],
  },
  '41': {
    legalType: 'cosmetic',
    englishName: "l'amara Revealing Eye Cream",
    headline: '지친 눈가에 생기를 더하는 은은한 라벤더 향의 프로바이오틱 아이크림.',
    targets: ['눈가 건조·칙칙함이 고민인 분'],
    ingredients: [
      { name: '카페인' },
      { name: '효모/녹차발효여과물 · 락토바실러스발효물' },
      { name: '비피다발효용해물' },
      { name: '슈가켈프추출물' },
      { name: '천연 라벤더 오일' },
    ],
    claims: ['지친 눈가에 생기와 촉촉함 부여', '은은한 라벤더 향'],
    usage: '기초 단계 마지막에 소량을 눈가에 가볍게 두드려 흡수시킵니다.',
    crossSell: ['20', '36'],
    concerns: ['skin'],
  },
  '36': {
    legalType: 'cosmetic',
    englishName: "l'amara Moisture Boost Emulsion",
    spec: '50ml / 정가 54,200원',
    headline: '프로바이오틱스와 해조 보습 성분으로 피부 유수분 밸런스를 맞추는 에멀전.',
    targets: ['속건조가 있는 분', '유수분 불균형 피부'],
    ingredients: [
      { name: '프로바이오틱스' },
      { name: '해조 보습·영양 성분' },
    ],
    claims: ['피부 유수분 밸런스 케어', '산뜻한 보습감', '브랜드 자체 피부 만족도 설문 17개 항목 평균 98%*'],
    usage: '토너 다음 단계에서 적당량을 얼굴 전체에 펴 바릅니다.',
    verify: ['*"만족도 98%" 표기 시 시험기관·대상·기간 등 실증자료 명시'],
    crossSell: ['44', '20'],
    concerns: ['skin'],
  },
  '20': {
    legalType: 'functionalCosmetic',
    englishName: "l'amara Intense Hydration Cream",
    spec: '50ml',
    headline: '프로바이오틱 아쿠아락 기술을 적용한 미백·주름개선 2중 기능성 고보습 크림.',
    targets: ['악건성 피부', '톤·주름 고민이 있는 분'],
    ingredients: [{ name: '프로바이오틱 아쿠아락 기술' }, { name: '미백·주름개선 기능성 고시 성분', note: '성분명·함량 라벨 확인' }],
    claims: [
      '피부의 미백에 도움을 줌 (기능성화장품)',
      '피부의 주름 개선에 도움을 줌 (기능성화장품)',
      '72시간 수분 유지*',
    ],
    usage: '기초 마지막 단계에서 적당량을 얼굴 전체에 펴 바르고 가볍게 두드려 흡수시킵니다.',
    verify: ['*"72시간 수분 유지" 시험기관·대상·기간 실증자료 명시', '기능성 고시 성분명 및 심사·보고 번호'],
    crossSell: ['7', '36', '41'],
    concerns: ['skin'],
  },
  '35': {
    legalType: 'cosmetic',
    englishName: "l'amara Radiance Oil",
    spec: '30ml',
    headline: '해조류 보습 성분과 식물성 오일 블렌드로 촉촉한 보습막과 윤광을 더하는 페이스 오일.',
    targets: ['모든 피부 타입', '건조한 환절기·겨울철 레이어링이 필요한 분'],
    ingredients: [{ name: '해조류 보습 성분' }, { name: '식물성 오일 블렌드' }],
    claims: ['촉촉한 보습막 형성', '자연스러운 윤광 케어', '크림에 섞어 레이어링 가능'],
    usage: '기초 마지막 단계에 1~2방울을 손바닥에 펴 얼굴을 감싸듯 흡수시키거나, 크림에 섞어 사용합니다.',
    crossSell: ['20', '36'],
    concerns: ['skin'],
  },
  '39': {
    legalType: 'cosmetic',
    englishName: "l'amara Anti-Pollution Revitalizing Concentrate",
    spec: '안티폴루션 라인',
    headline: '외부 유해환경에 지친 피부에 비타민C·E와 노니추출물로 집중 영양을 공급하는 안티폴루션 컨센트레이트.',
    targets: ['야외활동이 잦은 분', '외부 환경으로 예민해진 피부'],
    ingredients: [
      { name: '비타민C · 비타민E' },
      { name: '노니추출물' },
      { name: '피부 지질 성분 (콜레스테롤 등)' },
    ],
    claims: ['외부 환경에 지친 피부 진정·보호', '집중 영양 공급'],
    usage: '토너 후 적당량을 얼굴 전체에 펴 바릅니다.',
    verify: ['"안티폴루션" 효능 실증자료'],
    crossSell: ['50', '98'],
    concerns: ['skin'],
  },
  '50': {
    legalType: 'cosmetic',
    englishName: "l'amara Anti-Pollution Exfoliating Cleanser",
    spec: '안티폴루션 라인',
    headline: '외부 환경에 노출된 피부의 노폐물과 각질을 부드럽게 정리하는 안티폴루션 클렌저.',
    targets: ['야외활동이 잦은 분', '각질 정리가 필요한 피부'],
    ingredients: [{ name: '안티폴루션 라인 공통 성분', note: '세부 전성분 라벨 확인' }],
    claims: ['노폐물·각질 세정', '외부 환경에 지친 피부 정돈'],
    usage: '적당량을 덜어 물과 함께 부드럽게 마사지한 후 미온수로 헹굽니다.',
    verify: ['전성분'],
    crossSell: ['39', '98'],
    concerns: ['skin'],
  },
  '98': {
    legalType: 'cosmetic',
    englishName: "l'amara Anti-Pollution Hydrogel Mask",
    spec: '안티폴루션 라인 (용량 확인 필요)',
    headline: '하이드로겔 시트에 비타민C·E, 노니추출물을 담아 지친 피부를 진정시키는 집중 케어 마스크.',
    targets: ['야외활동 후 피부 진정이 필요한 분', '특별한 날 집중 케어를 원하는 분'],
    ingredients: [
      { name: '하이드로겔 시트' },
      { name: '비타민C · 비타민E' },
      { name: '노니추출물' },
      { name: '피부 지질 성분 (콜레스테롤 등)' },
    ],
    claims: ['피부 진정·보호', '집중 영양 공급', '밀착력 높은 하이드로겔'],
    usage: '세안 후 토너로 정돈한 뒤 마스크를 얼굴에 밀착시켜 15~20분 후 제거하고 남은 에센스를 두드려 흡수시킵니다.',
    verify: ['용량·매수', '공식가', '공식 제품 이미지'],
    crossSell: ['39', '50'],
    concerns: ['skin'],
  },
  '55': {
    legalType: 'cosmetic',
    englishName: "l'amara Hydrating Shampoo",
    spec: '300ml',
    headline: '스피룰리나·베타인·후추 추출물로 두피와 모발을 촉촉하고 산뜻하게 세정하는 샴푸.',
    targets: ['건조한 두피', '부스스한 모발'],
    ingredients: [
      { name: '스피룰리나' },
      { name: '베타인' },
      { name: '후추 추출물' },
      { name: '글리세린 · 코코베타인' },
    ],
    claims: ['두피와 모발을 촉촉하고 산뜻하게 세정'],
    usage: '모발을 적신 후 적당량을 덜어 거품을 내 두피를 마사지하듯 세정하고 헹굽니다.',
    crossSell: ['56', '54'],
    concerns: ['body'],
  },
  '56': {
    legalType: 'cosmetic',
    englishName: "l'amara Hydrating Conditioner",
    spec: '300ml',
    headline: '샴푸 후 모발에 촉촉한 수분감과 볼륨감을 더하는 데일리 컨디셔너.',
    targets: ['힘없고 건조한 모발'],
    ingredients: [{ name: '자연 유래 수분·모발 케어 성분', note: '세부 전성분 라벨 확인' }],
    claims: ['모발에 촉촉한 수분감 부여', '가볍고 풍성한 볼륨감'],
    usage: '샴푸 후 적당량을 모발 끝 위주로 바르고 1~2분 후 헹굽니다.',
    verify: ['전성분'],
    crossSell: ['55'],
    concerns: ['body'],
  },
  '54': {
    legalType: 'cosmetic',
    englishName: "l'amara Nourishing Body Wash",
    headline: '조밀한 거품으로 순하게 세정하고 당김 없이 촉촉하게 마무리하는 온 가족 바디 워시.',
    targets: ['샤워 후 건조함을 느끼는 분', '온 가족 데일리 바디 세정'],
    ingredients: [
      { name: '톳' },
      { name: '베타인' },
      { name: '코코넛' },
      { name: '블랙커민' },
    ],
    claims: ['조밀한 거품의 순한 세정', '샤워 후 당김 없는 촉촉한 마무리'],
    usage: '적당량을 덜어 거품을 낸 뒤 몸 전체를 부드럽게 세정하고 헹굽니다.',
    crossSell: ['52', '55'],
    concerns: ['body'],
  },
  '52': {
    legalType: 'cosmetic',
    englishName: "l'amara Replenishing Body Lotion",
    spec: '200ml',
    headline: '레몬·자몽 아로마로 지친 바디 피부에 산뜻하게 수분을 더하는 보습 로션.',
    targets: ['끈적임 없는 시트러스 바디케어 선호자'],
    ingredients: [{ name: '자연 유래 보습 원료' }, { name: '레몬·자몽 아로마' }],
    claims: ['산뜻한 수분 보습', '끈적임 없는 마무리', '상큼한 시트러스 향'],
    usage: '샤워 후 물기가 남아 있을 때 몸 전체에 펴 바릅니다.',
    crossSell: ['54', '66'],
    concerns: ['body'],
  },
  '66': {
    legalType: 'cosmetic',
    englishName: "l'amara Renewing Hand Cream",
    spec: '50ml / 정가 15,000원',
    headline: '톳(Hizikia) 함유, 거칠어진 손에 부드럽게 흡수되는 데일리 보습 핸드케어.',
    targets: ['손 건조가 잦은 분', '라마라 입문용·선물용'],
    ingredients: [{ name: '톳 (Hizikia)' }],
    claims: ['부드럽게 흡수되는 데일리 손 보습', '입문용·사은품으로 적합한 부담 없는 가격'],
    usage: '수시로 적당량을 손에 펴 바릅니다.',
    crossSell: ['47', '52'],
    concerns: ['body'],
  },

  // ─────────────────────────────────────────────
  // 3-4. 대표 세트·패키지 (5종)
  // ─────────────────────────────────────────────
  pk1: {
    legalType: 'package',
    englishName: 'One-Pack Program',
    badge: 'BEST',
    headline: '프로알지-9 플러스 · 시너비트 · 시너뮨(프로가드). SNS에서 사랑받는 시너지의 상징적 입문 패키지.',
    targets: ['일상 활력·항산화·면역·채소 영양을 한 번에 챙기려는 입문자', '바쁜 직장인'],
    components: [
      { id: '2', name: '프로알지-9 플러스 멀티비타민', qty: 2 },
      { id: '16', name: '시너비트', qty: 1 },
      { id: '12', name: '시너뮨 (프로가드)', qty: 2 },
    ],
    ingredients: [],
    claims: ['3종 베스트셀러를 한 잔에 섞어 마시는 원팩 루틴', '4종 확장 시 비프라임 추가 구성'],
    usage: '프로알지-9 플러스 1포 + 시너비트 1포 + 시너뮨 1포를 물에 함께 타서 하루 1회 드십시오.',
    verify: ['본사 공식 패키지 구성·증정품', '패키지 공식가'],
    crossSell: ['43', 'pk3'],
    concerns: ['antioxidant', 'energy'],
  },
  pk2: {
    legalType: 'package',
    englishName: 'New Health Challenge',
    headline: '식사 대용 쉐이크와 데일리 루틴을 결합한 단기 식단 관리·챌린지 패키지.',
    targets: ['단기 식단 관리·챌린지 참여자'],
    components: [
      { id: '2', name: '프로알지-9 플러스 멀티비타민', qty: 2 },
      { id: '24', name: '트루그린 파우치', qty: 1 },
      { id: '43', name: '비프라임', qty: 1 },
      { id: '13', name: '밸런스 쉐이크 크런치 단백질', qty: 1 },
      { name: '프로알지-9 플러스 5스틱', qty: 1 },
    ],
    ingredients: [],
    claims: ['쉐이크 한 끼 + 데일리 영양 루틴', '챌린지 시작을 위한 올인원 구성'],
    usage: '각 구성품의 섭취 방법에 따라 드십시오.',
    verify: ['본사 공식 패키지 구성·증정품', '쉐이크 맛 선택 옵션', '패키지 공식가'],
    crossSell: ['pk3', '18'],
    concerns: ['diet'],
  },
  pk3: {
    legalType: 'package',
    englishName: 'Mega One-Pack Diet Program',
    headline: '원팩 기본 구성에 유청단백질·프리바이오틱스·멀티비타민을 통합한 집중 식단 관리 세트.',
    targets: ['체계적인 집중 식단 관리를 원하는 분'],
    components: [
      { id: '2', name: '프로알지-9 플러스 멀티비타민', qty: 1 },
      { id: '16', name: '시너비트', qty: 1 },
      { id: '12', name: '시너뮨 (프로가드)', qty: 1 },
      { id: '22', name: '맥시멈 프로틴', qty: 2 },
      { id: '10', name: '컨트롤 FOS', qty: 1 },
      { id: '24', name: '트루그린 파우치', qty: 2 },
      { id: '6', name: '바이타팩', qty: 1 },
      { id: '43', name: '비프라임', qty: 1 },
    ],
    ingredients: [],
    claims: ['원팩 + 단백질 + 프리바이오틱스 + 멀티비타민 통합 구성'],
    usage: '각 구성품의 섭취 방법에 따라 드십시오.',
    verify: ['본사 공식 패키지 구성·증정품', '패키지 공식가'],
    crossSell: ['pk1', 'pk2'],
    concerns: ['diet', 'gut'],
  },
  pk4: {
    legalType: 'package',
    englishName: 'Nutrition Package (3+ months)',
    headline: '3개월 이상 분량. 전신 종합 영양 관리를 위한 가족 단위 프리미엄 번들.',
    targets: ['전신 종합 영양 관리를 원하는 고관여 장기 고객', '가족 단위 구매 고객'],
    components: [
      { id: '29', name: '프로바이오틱스 플러스', qty: 3 },
      { id: '26', name: '아쿠아셀 알티지 오메가-3', qty: 3 },
      { id: '24', name: '트루그린 파우치', qty: 5 },
      { id: '19', name: '데이캄', qty: 1 },
      { id: '22', name: '맥시멈 프로틴', qty: 9 },
      { id: '6', name: '바이타팩', qty: 2 },
      { id: '95', name: '에너-지', qty: 5 },
      { id: '33', name: '유알아이헬스', qty: 3 },
      { id: '17', name: '리브케어', qty: 3 },
      { id: '42', name: '이지오', qty: 2 },
      { id: '2', name: '프로알지-9 플러스', qty: 5 },
      { id: '5', name: '바이옴디티엑스', qty: 3 },
    ],
    ingredients: [],
    claims: ['12종 구성의 장기 종합 영양 번들', '3개월 이상 분량'],
    usage: '각 구성품의 섭취 방법에 따라 드십시오.',
    verify: ['본사 공식 패키지 구성·증정품', '패키지 공식가'],
    crossSell: ['pk5'],
    concerns: ['antioxidant', 'gut', 'energy'],
  },
  pk5: {
    legalType: 'package',
    englishName: 'Elite Health F&P Kit',
    headline: '프로알지-9 플러스 · 바이타팩 · 아쿠아셀 오메가-3. 필수 영양 3종 스타터 킷.',
    targets: ['기초 멀티비타민·오메가-3 중심의 필수 영양을 시작하는 분'],
    components: [
      { id: '2', name: '프로알지-9 플러스 오리지널+', qty: 1 },
      { id: '6', name: '바이타팩', qty: 1 },
      { id: '26', name: '시너지 아쿠아셀 알티지 오메가-3', qty: 1 },
    ],
    ingredients: [],
    claims: ['필수 영양 3종 스타터 구성'],
    usage: '각 구성품의 섭취 방법에 따라 드십시오.',
    verify: ['"등" 으로 표기된 추가 구성품 확정', '패키지 공식가'],
    crossSell: ['pk1', 'pk4'],
    concerns: ['antioxidant'],
  },
};

export const productInfo: Record<string, ProductInfo> = {
  ...baseProductInfo,
  ...enrichedProductInfo,
};

/** 웹 리서치로 상세 정보가 보강된 품목 여부 (기존 구버전 v7 포스터 재제작 판별용) */
export const requiresV8DetailPosters = (id?: string): boolean =>
  Boolean(id && id in enrichedProductInfo);

/**
 * Firestore에서 불러온 제품 문서 중 미검증(unverified) 또는 미기입/임시 문구만
 * 웹 리서치 기반 마스터 정보로 비파괴 보강합니다.
 * 가격(일반가·이글스·노출회원가), 이미지, 갤러리, 상태, 정렬순서는 절대 덮어쓰지 않습니다.
 */
export function mergeWithMasterInfo(item: CatalogItem): CatalogItem {
  const master = productInfo[item.id];
  if (!master) return item;

  const isUnverified = item.legalType === 'unverified';
  const hasPlaceholderHeadline =
    !item.headline ||
    item.headline.includes('마스터 가이드 미수록') ||
    item.headline.includes('라벨 확인 후') ||
    item.headline.includes('판매보조용품입니다') ||
    item.headline === '복합영양소 보충용 건강기능식품.' ||
    item.headline.includes('장기 영양 관리 패키지(뉴트리션 패키지)에 포함된 보충제') ||
    item.headline.includes('라인업을 확장하는 신규 세럼');

  const hasPlaceholderTargets =
    !item.targets?.length ||
    item.targets.some(
      (t) =>
        t.includes('공식 팩트시트 확인') ||
        t.includes('공식 자료 확인') ||
        t === '시너지 제품을 이용 중인 고객',
    );

  const hasPlaceholderIngredients =
    ((!item.ingredients || item.ingredients.length === 0) && (master.ingredients?.length ?? 0) > 0) ||
    (item.ingredients ?? []).some(
      (i) =>
        i.name.includes('전성분·함량') ||
        i.name.includes('세부 성분') ||
        i.name.includes('세부 전성분') ||
        (i.note ?? '').includes('공개 자료 미비') ||
        (i.note ?? '').includes('본사 공식 라벨·제품 가이드북 확인 필요'),
    );

  const hasPlaceholderClaims =
    !item.claims?.length ||
    item.claims.some(
      (c) =>
        c.includes('기능성 문구 미노출') ||
        c === '시너지 제품 이용 편의를 위한 보조용품' ||
        c.includes('세부 기능성 문구 라벨 확인') ||
        c.includes('세부 문구 라벨 확인') ||
        c === '라마라 2026년 신규 세럼',
    );

  const hasPlaceholderUsage =
    !item.usage ||
    item.usage.includes('실물 제품의 섭취 방법을 확인하십시오') ||
    item.usage.includes('공식 사용법 확인');

  const hasPlaceholderSpec =
    !item.spec ||
    item.spec.includes('규격 라벨 확인') ||
    item.spec.includes('상세 함량 라벨 확인') ||
    item.spec.includes('용량 확인 필요');

  const nextLegalType =
    isUnverified && master.legalType !== 'unverified' ? master.legalType : item.legalType;

  return {
    ...item,
    legalType: nextLegalType,
    englishName: item.englishName || master.englishName,
    badge: item.badge || master.badge,
    spec: hasPlaceholderSpec && master.spec ? master.spec : item.spec,
    headline: hasPlaceholderHeadline && master.headline ? master.headline : item.headline,
    targets: hasPlaceholderTargets && master.targets?.length ? master.targets : item.targets,
    ingredients:
      hasPlaceholderIngredients && master.ingredients?.length
        ? master.ingredients
        : item.ingredients,
    claims: hasPlaceholderClaims && master.claims?.length ? master.claims : item.claims,
    features:
      (!item.features || item.features.length === 0) && master.features?.length
        ? master.features
        : item.features,
    usage: hasPlaceholderUsage && master.usage ? master.usage : item.usage,
    nutrition:
      (!item.nutrition || item.nutrition.length === 0) && master.nutrition?.length
        ? master.nutrition
        : item.nutrition,
    faq:
      (!item.faq || item.faq.length === 0) && master.faq?.length ? master.faq : item.faq,
    cautions:
      (!item.cautions || item.cautions.length === 0) && master.cautions?.length
        ? master.cautions
        : item.cautions,
    components:
      (!item.components || item.components.length === 0) && master.components?.length
        ? master.components
        : item.components,
    crossSell:
      (!item.crossSell || item.crossSell.length === 0) && master.crossSell?.length
        ? master.crossSell
        : item.crossSell,
    concerns:
      (!item.concerns || item.concerns.length === 0) && master.concerns?.length
        ? master.concerns
        : item.concerns,
    keywords:
      (!item.keywords || item.keywords.length === 0) && master.keywords?.length
        ? master.keywords
        : item.keywords,
  };
}

/** 가이드 미수록 품목 기본 정보 */
export const getProductInfo = (id: string, name: string, category: Category): ProductInfo => {
  const info = productInfo[id];
  if (info) return info;
  if (category === 'Accessories') {
    return {
      legalType: 'accessory',
      headline: `${name} — 시너지 제품과 함께 사용하는 판매보조용품입니다.`,
      targets: ['시너지 제품을 이용 중인 고객'],
      ingredients: [],
      claims: ['시너지 제품 이용 편의를 위한 보조용품'],
    };
  }
  return {
    legalType: 'unverified',
    headline: `${name} — 마스터 가이드 미수록 품목으로, 본사 공식 라벨 확인 후 상세 정보가 등록될 예정입니다.`,
    targets: ['공식 팩트시트 확인 후 타깃 확정 필요'],
    ingredients: [{ name: '전성분·함량', note: '본사 공식 라벨·제품 가이드북 확인 필요' }],
    claims: ['법적 유형 및 허용 표현 확인 전까지 기능성 문구 미노출'],
    verify: ['법적 유형(건강기능식품/일반식품/화장품)', '전성분·함량', '허용 표현', '공식 소비자가'],
  };
};

/** 브랜드 신뢰 자산 (상세페이지 공통 섹션) */
export const BRAND_TRUST = [
  { stat: '50년+', title: '네이처스선샤인 업력', desc: '1972년 설립된 세계 최초 허브 캡슐화 기업과 2000년 결합한 허브·영양 과학 기반' },
  { stat: 'R&D', title: '휴즈 연구혁신센터', desc: '과학자·연구원·의료 전문가가 원료의 정체성·순도를 검증하고 독자 포뮬러를 개발' },
  { stat: '600+', title: '품질관리 테스트', desc: '원료 산지 실사부터 완제품 출하까지 600여 가지 이상 품질관리 테스트 (본사 공식 설명)' },
  { stat: 'NSF · GMP', title: '첨단 제조시설', desc: '2002년 개소, NSF 인증 보유 및 우수제조관리기준(GMP) 준수' },
  { stat: '2024', title: '식약처장 표창', desc: '제23회 식품안전의 날 식품의약품안전처장 표창 수상 (시너지월드와이드코리아)' },
  { stat: 'ISMS', title: '국내 법인 공신력', desc: 'ISMS 인증 · KDSA 회원사 · 직접판매공제조합(MACCO) 가입 · 초록우산 19년 후원' },
];

export const CONCERN_ORDER: ConcernTag[] = ['energy', 'men', 'eye', 'diet', 'skin', 'gut', 'bone', 'antioxidant', 'body'];
