import fs from 'fs';

const productsJson = JSON.parse(fs.readFileSync('products.json', 'utf8'));

// Helper to find image by Korean name
const findImg = (koName) => {
    const item = productsJson.find(p => p.name.includes(koName));
    return item ? item.img : null;
}

// Map English names in data.ts to Korean keywords
const nameToKoMap = {
    'TruGlo': '트루 글로',
    'ProArgi-9+': '프로알지-9 플러스 멀티비타민',
    'ProArgi-9+ Active': '프로알지-9 플러스 액티브',
    'ProArgi-9+ ProGuard': '프로알지-9 플러스 프로가드',
    'SynerBeet': '시너비트',
    'VitaLift': '비타리프트',
    'TruGreen+': '트루그린 플러스',
    'Liquid Chlorophyll': '트루그린(액상형)',
    'Mistica': '미스티카',
    'VitaPak Multivitamin': '바이타팩 멀티비타민',
    'Easy-O': '이지-오', // if exists, else fallback
    'Melatonin Plus': '멜라토닌',
    'Essential Greens': '에센셜 그린',
    'Vitamin D3': '비타민 D3',
    'Omega-3': '오메가-3',
    'CoQ10': '코큐텐',
    'Metabolic LDL': '메타볼릭 LDL',
    'Peppermint Oil': '페퍼민트 오일',
    'E9': 'E9', // fallback
    'Beauty Essentials': '뷰티 에센셜',
    'Biome Shake': '밸런스 쉐이크 플레인',
    'Biome DTX': '바이옴디티엑스',
    'Body Prime': '바디 프라임',
    'Biome Actives': '바이옴 액티브',
    'Detox Plus': '디톡스 플러스',
    'Body Cleanse': '바디 클렌즈',
    'Crave Control': '크레이브 컨트롤',
    "L'amara Daily Nourishing Cleanser": '라마라 딥코어 피디알엔 앰플', // placeholder
    "L'amara Skin Activating Toner": '라마라 토너',
    "L'amara Radiance Oil": '라마라 래디언스 오일',
    "L'amara Moisture Boost Emulsion": '라마라 모이스처 부스트 에멀전',
    "L'amara Revealing Eye Cream": '라마라 아이 크림',
    "L'amara Anti-Pollution Revitalizing Concentrate": '라마라 안티폴루션 리바이탈라이징 컨센트레이트',
    "L'amara Anti-Pollution Exfoliating Cleanser": '라마라 안티폴루션 엑스폴리에이팅 클렌저',
    'Synergy Blender Bottle': '프로스택 블렌더 바틀',
    'OnePack Blender Bottle': '원팩 파우치',
    'Synergy Shaker Cup Pro': '허브 쉐이커'
};

let dataTs = fs.readFileSync('src/data.ts', 'utf8');

// The original products list has 37 createProduct calls.
// Let's regex them and replace the imgUrl argument with the correct URL.

const lines = dataTs.split('\n');
let replacedLines = lines.map(line => {
    if (line.includes('createProduct(')) {
        // extract English name
        const match = line.match(/createProduct\('[^']+',\s*'([^']+)'/);
        if (match && match[1]) {
            const enName = match[1];
            const koKeyword = nameToKoMap[enName];
            
            // For TruGlo, we use the local uploaded file per previous turns
            if (enName === 'TruGlo') {
                return line.replace(/imgUrls\[\d+\]/, '"/truglo-thumbnail-removebg-preview.png.png"');
            }
            if (enName === 'VitaPak Multivitamin') {
                return line.replace(/imgUrls\[\d+\]/, '"/us-05aeb184fe224e019ed1c81e6242955a-removebg-preview.png"');
            }

            let img = null;
            if (koKeyword) {
                img = findImg(koKeyword);
            }
            if (img) {
                // replace imgUrls[X] with the literal string of the image
                return line.replace(/imgUrls\[\d+\]/, `"${img}"`);
            }
        }
    }
    return line;
});

fs.writeFileSync('src/data.ts', replacedLines.join('\n'));
console.log('Updated src/data.ts successfully');
