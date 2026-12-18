import { getProducts } from '../src/data';
import { getProductInfo } from '../src/catalog';
import { EN_NAMES } from '../src/productNames';
import type { CatalogItem } from '../src/types';
import { getRepo, localRepo, storageMode } from './storage';

/**
 * 제품 마스터 저장소
 * - 최초 실행 시 코드에 내장된 마스터 가이드 데이터(src/data.ts + src/catalog.ts)로 data/products.json 생성
 * - 이후 모든 수정은 관리자 > 제품관리에서 수행
 */

const COLLECTION = 'products';
let cache: { mode: string; items: CatalogItem[] } | null = null;

const SEED_KEYWORDS: Record<string, string[]> = {
  '2': ['프로알지', '아르지닌', 'proargi', '비타민c', '엽산', '원팩', '베스트'],
  '12': ['프로가드', '시너뮤', '아연', '면역', '원팩'],
  '94': ['루네아', '홍경천', '여성', '워킹맘', '피로', '스트레스', '야근'],
  '11': ['트루글로', '루테인', '눈', '활력'],
  '8': ['엠픽', '전립선', '남성', '참당귀', '황기'],
  '9': ['파워메토', '쏘팔메토', '전립선', '남성', '잔뇨감', '지구력', '옥타코사놀'],
  '29': ['유산균', '프로바이오틱스', '배변', '변비', '장'],
  '10': ['프락토올리고당', 'fos', '프리바이오틱스', '장', '배변'],
  '18': ['더블번', '가르시니아', '체지방', '다이어트', '탄수화물'],
  '26': ['오메가3', '오메가', 'epa', 'dha', '혈행', '중성지질'],
  '28': ['아이플러스', '루테인', '눈', '황반'],
  '46': ['칼슘', '비타민d', '뼈', '골다공증'],
  '51': ['비타민d', '햇빛', '뼈'],
  '13': ['쉐이크', '단백질', '식사대용', '다이어트'],
  '14': ['쉐이크', '단백질', '식사대용', '초코'],
  '15': ['쉐이크', '단백질', '식사대용'],
  '7': ['pdrn', '앤플', '피부결', '스피큘'],
  '20': ['크림', '보습', '미백', '주름'],
  'pk1': ['원팩', 'one-pack', '입문', '세트'],
};

function buildSeed(): CatalogItem[] {
  return getProducts('ko').map((p, i) => {
    const info = getProductInfo(p.id, p.name, p.category);
    return {
      ...info,
      englishName: info.englishName || EN_NAMES[p.id],
      id: p.id,
      name: p.name,
      price: p.price,
      category: p.category,
      imageUrl: p.imageUrl || '',
      gallery: [],
      status: 'active',
      sortOrder: i + 1,
      keywords: info.keywords ?? SEED_KEYWORDS[p.id] ?? [],
      updatedAt: new Date().toISOString(),
    } as CatalogItem;
  });
}

async function ensureLocalSeed() {
  const repo = localRepo<CatalogItem>(COLLECTION);
  if (repo.exists()) return;
  const seed = buildSeed();
  await repo.putMany(seed.map(item => ({ id: item.id, item })));
  console.log(`[catalog] seeded ${seed.length} products → data/products.json`);
}

async function ensureSeeded() {
  if (storageMode() !== 'local') return;
  await ensureLocalSeed();
}

export const catalogStore = {
  async listAll(): Promise<CatalogItem[]> {
    const mode = storageMode();
    if (cache?.mode === mode) return cache.items;
    await ensureSeeded();
    const items = (await getRepo<CatalogItem>(COLLECTION).list()).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    cache = { mode, items };
    return items;
  },
  async listPublic(): Promise<CatalogItem[]> {
    const all = await this.listAll();
    return all
      .filter(i => i.status !== 'hidden')
      .map(({ verify, globalMap, ...rest }) => rest as CatalogItem);
  },
  async get(id: string) {
    return (await this.listAll()).find(i => i.id === id);
  },
  async save(item: CatalogItem) {
    const next = { ...item, updatedAt: new Date().toISOString() };
    await getRepo<CatalogItem>(COLLECTION).put(item.id, next);
    cache = null;
    return next;
  },
  async remove(id: string) {
    await getRepo<CatalogItem>(COLLECTION).remove(id);
    cache = null;
  },
  async resetToSeed() {
    const seed = buildSeed();
    await getRepo<CatalogItem>(COLLECTION).putMany(seed.map(item => ({ id: item.id, item })));
    cache = null;
    return seed.length;
  },
  ensureLocalSeed,
  invalidate() { cache = null; },
};
