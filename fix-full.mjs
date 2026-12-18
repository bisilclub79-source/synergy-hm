import fs from 'fs';

let dataTs = fs.readFileSync('src/data.ts', 'utf8');

// I will hardcode a new getProducts function that replaces the old one.
const newGetProducts = `export const getProducts = (lang: Lang): Product[] => [
  createProduct('1', '트루 글로', 50.40, 'Core Nutrition', "/truglo-thumbnail-removebg-preview.png.png", lang),
  createProduct('2', '프로알지-9 플러스 멀티비타민', 90.00, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-c3d603a8a5494e189e4fa35619310dc3.webp?v=120325054041", lang),
  createProduct('3', '시너비트', 72.00, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-7995ea4f03284a548d1f94874769c874.webp?v=030725064759", lang),
  createProduct('4', '비타리프트', 50.40, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-30d62d7327484c12b4e488441fc1ba48.webp?v=190824011148", lang),
  createProduct('5', '프로알지-9 플러스 프로가드', 60.00, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-3ed69ded2a304ae4b0067e00711353e7.png?v=160824054947", lang),
  createProduct('6', '트루그린 플러스 라임향', 33.60, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-bad40831e057471ca65a5519633a3ab9.webp?v=110325041928", lang),
  createProduct('9', '트루그린 (액상형)', 32.40, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-d6853bf65f7e4f309f24941213b92d28.webp?v=100225060123", lang),
  createProduct('10', '미스티카', 50.40, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-47438d31c48c4f16915990b3ad123a0f.webp?v=201124004811", lang),
  createProduct('11', '멜라토닌 플러스', 33.60, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-5cee7fe4cad6b80c9a940be21f0517.png?v=300724213317", lang),
  createProduct('13', '이지-오', 34.80, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-06287eb23d614806a95c915630e33c05.png?v=190824041347", lang),
  createProduct('14', '바이타팩 멀티비타민', 90.00, 'Core Nutrition', "/us-05aeb184fe224e019ed1c81e6242955a-removebg-preview.png", lang),
  createProduct('15', '에센셜 그린', 48.00, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-644124192cd14e8eb847fcaad4235aeb.png?v=170124035119", lang),
  createProduct('20', '비타민 D3', 24.00, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-f9a90150b6f44bb5aa95ebbac69a82f9.png?v=190824013335", lang),
  createProduct('21', '시너지 아쿠아셀 알티지 오메가-3', 31.20, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-b2448a65c3424c10aca0204114b2440d.webp?v=050924064018", lang),
  createProduct('22', '코큐텐', 30.00, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-4740a9c436b948708be66660ae137ed9.webp?v=110325020257", lang),
  createProduct('23', '메타볼릭 LDL', 46.80, 'Core Nutrition', "https://usprod.synergyworldwide.com/siteassets/product-images/metabolic-ldl.png?v=180724214449", lang),
  createProduct('27', '페퍼민트 오일', 18.00, 'Core Nutrition', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-927986b47d4e41cda8f8ab27dea48091.webp?v=260924010203", lang),
  createProduct('7', 'E9', 54.00, 'Fitness', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-070d2654bd59484b90df44c8ca9480b4.png?v=070825211839", lang),
  createProduct('8', '프로알지-9 플러스 액티브 혼합비타민', 90.00, 'Fitness', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-0b898c183d994096bb02f853e132f6c4.png?v=160824085115", lang),
  createProduct('12', '뷰티 에센셜', 32.40, 'Skincare & Beauty', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-de004e93690e4f7581d9081924e92061.png?v=190824010036", lang),
  createProduct('16', '밸런스 쉐이크', 57.60, 'Microbiome', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-aad5a0e064094184854eee43fea386da.webp?v=190824005611", lang),
  createProduct('17', '바이옴디티엑스', 72.00, 'Microbiome', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-fe966230609e4e86922e220ddbf2cdc0.png?v=190824003129", lang),
  createProduct('18', '바디 프라임', 46.80, 'Microbiome', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-4e9f034409bcf3e80c07f7bbb96cb7.png?v=300724215818", lang),
  createProduct('19', '바이옴 액티브', 46.80, 'Microbiome', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-e6d0560dfefa4bf2822a3fb583e89bd6.png?v=030424230533", lang),
  createProduct('24', '디톡스 플러스', 36.00, 'Microbiome', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-cd8637a7bef9ef9c37676e9ae3dda6.png?v=140824190144", lang),
  createProduct('25', '바디 클렌즈', 45.60, 'Weight Management', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-394b2005b056e273d0d6cdc53893a8.png?v=140824190843", lang),
  createProduct('26', '크레이브 컨트롤', 57.60, 'Weight Management', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-7864aae0944bf913177e04914b14ad.png?v=140824191212", lang),
  createProduct('28', '라마라 딥코어 피디알엔 앰플', 48.00, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-672633715e57475ebfcc1ad91ba118c5.png?v=021025053807", lang),
  createProduct('29', '라마라 스킨 액티베이팅 토너', 48.00, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/us-4932103205c64d55b0009d65900f33c5.png?v=210126182853", lang),
  createProduct('30', '라마라 래디언스 오일', 48.00, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-262438865cbb40eb820a2e5a7b69cdfc.webp?v=110325010643", lang),
  createProduct('31', '라마라 모이스처 부스트 에멀전', 48.00, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-14736f11df244dcdbe657bb926f295b3.png?v=190824003507", lang),
  createProduct('32', '라마라 리빌링 아이 크림', 48.00, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-f6f7ab2b246a47a0af0f196ebba210c4.webp?v=110325012547", lang),
  createProduct('33', '라마라 안티폴루션 리바이탈라이징 컨센트레이트', 48.00, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-f033100236a241baafaf095edbce7f38.webp?v=210225011718", lang),
  createProduct('34', '라마라 안티폴루션 엑스폴리에이팅 클렌저', 48.00, 'L\'amara', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-c903932822a945d8b2d715967b5e4314.png?v=220824050608", lang),
  createProduct('35', '프로스택 블렌더 바틀', 20.00, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-1207409466e441fcb99f55ca4b84f967.webp?v=030425052624", lang),
  createProduct('36', '원팩 파우치', 20.00, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-e7cd4f7021fb421a9a5a18690c829f02.png?v=260226014332", lang),
  createProduct('37', '허브 쉐이커', 25.00, 'Accessories', "https://usprod.synergyworldwide.com/globalassets/synergy-products-catalog/products/kr-922c8dbd3f779418a4af1066c52f78.webp?v=110325015119", lang),
];`

const getProductsRegex = /export const getProducts = \(lang: Lang\): Product\[\] => \[\s*(?:.*\n)*?\];/g;
dataTs = dataTs.replace(getProductsRegex, newGetProducts);

fs.writeFileSync('src/data.ts', dataTs);
