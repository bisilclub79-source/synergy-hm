const fs = require('fs');
let code = fs.readFileSync('src/data.ts', 'utf8');

const koTarget = `      default: return {
        targetAudience: "극심한 스트레스와 영양 불균형에 노출되어 심혈관 건강과 활력 증진을 도모하고자 하는 35-65세의 모든 성인.",
        marketTrends: "사후 치료보다 '사전 예방적 웰니스'로 의료 트렌드 급변. 흡수율이 높은 생체 친화적 기초 영양소와 표적형 순환 지원 제품에 대한 높은 수요.",
        competitiveAdvantage: \`\${name}은(는) 네이처스 선샤인의 50년 노하우가 담긴 고역가 식물 성분으로 신체 흡수율과 임상적 효능을 극대화합니다.\`
      };`;

const koReplace = `      case 'VitaPak Multivitamin': return {
        targetAudience: "바쁜 일상 속에서 불규칙한 식습관으로 영양 불균형을 겪고 있으며, 간편하게 기초 건강을 챙기고 싶은 현대인.",
        marketTrends: "개인 맞춤형 영양 및 휴대와 섭취가 간편한 '멀티팩' 형태의 건강기능식품 선호도 급증.",
        competitiveAdvantage: "하루 한 포로 20여 가지 필수 비타민, 미네랄, 파이토케미컬을 완벽한 배율로 공급하는 독보적인 편의성과 흡수율."
      };
` + koTarget;

code = code.replace(koTarget, koReplace);

const enTarget = `    default: // Core Nutrition or fallback
      return {
        targetAudience: "Health-proactive individuals ages 35-65 dealing with modern lifestyle stressors, seeking to fill dietary gaps, improve cardiovascular health, and enhance daily vitality.",
        marketTrends: "Preventative health maintenance is replacing reactive healthcare. High demand for bioavailable foundational nutrients (vitamins, minerals, greens) and targeted cardiovascular support.",
        competitiveAdvantage: \`\${name} is formulated with high-potency, bioavailable ingredients backed by decades of Nature's Sunshine's botanical expertise, ensuring maximum absorption and clinical efficacy.\`
      };`;

const enReplace = `    case 'VitaPak Multivitamin':
      return {
        targetAudience: "Modern adults experiencing nutritional gaps due to busy lifestyles and irregular diets, seeking a convenient daily supplement.",
        marketTrends: "Increasing preference for convenient 'multi-pack' supplements that offer comprehensive nutrition on-the-go.",
        competitiveAdvantage: "Unmatched convenience and synergistic efficacy, delivering essential vitamins, minerals, and phytochemicals in one simple daily packet."
      };
` + enTarget;

code = code.replace(enTarget, enReplace);

const koDescTarget = `      default: return {
        shortDescription: \`매일의 활력을 책임지는 \${name}, 신체 핵심 기관을 든든하게 지원하기 위해 숙련된 식물 과학으로 완성되었습니다.\`,
        keyBenefits: ["세포 수준에서의 전반적인 기능과 신체 밸런스 유지", "매일 식단에서 부족해지기 쉬운 핵심 영양소 채움", "유해산소로부터 몸을 보호하는 항산화 기능", "하루 종일 지속되는 건강한 활력 제공"],
        ingredients: "독점 슈퍼푸드 블렌드 (스피루리나, 클로렐라, 밀싹), 항산화 비타민 (A, C, D, E), 필수 미량 미네랄 및 엽산.",
        usage: "매일 물이나 즐겨 마시는 음료와 함께 섭취하십시오. 가급적 식사와 함께 드시면 더욱 좋습니다."
      };`;

const koDescReplace = `      case 'VitaPak Multivitamin': return {
        shortDescription: \`현대인의 균형 잡힌 영양을 위한 완벽한 솔루션, 필수 비타민과 미네랄을 한 포에 담은 프리미엄 종합 비타민입니다.\`,
        keyBenefits: [
          "필수 비타민과 미네랄로 균형 잡힌 영양 공급",
          "에너지 대사 및 활력 증진 지원",
          "항산화 시너지로 세포 보호 및 면역력 강화",
          "휴대와 섭취가 간편한 멀티팩 패키지"
        ],
        ingredients: "비타민 A, C, D, E, K, B군, 칼슘, 마그네슘, 아연, 엽산, 독점 식물 추출물 혼합물 (녹차, 사과, 포도씨 등).",
        usage: "1일 1회 1포를 식사와 함께 충분한 물로 섭취하십시오."
      };
` + koDescTarget;

code = code.replace(koDescTarget, koDescReplace);

const enDescTarget = `    default:
      return {
        shortDescription: \`Experience foundational wellness with \${name}, expertly crafted to support your body's core systems and daily vitality.\`,
        keyBenefits: ["Supports overall cellular health and function", "Provides powerful antioxidant protection", "Fills critical nutritional gaps in modern diets", "Promotes healthy, sustained energy levels"],
        ingredients: "Proprietary Superfood Blend (Spirulina, Chlorella, Wheat Grass), Essential Vitamins & Minerals (A, C, D, E, B-Complex), Trace Minerals.",
        usage: "Take recommended dosage daily with water or your favorite beverage, preferably with a meal."
      };`;

const enDescReplace = `    case 'VitaPak Multivitamin':
      return {
        shortDescription: \`A complete nutritional solution featuring essential vitamins and minerals in convenient daily packets for optimal health.\`,
        keyBenefits: [
          "Provides balanced nutrition with essential vitamins and minerals",
          "Supports energy metabolism and vitality",
          "Enhances immune function and antioxidant protection",
          "Convenient daily multi-pack for on-the-go nutrition"
        ],
        ingredients: "Vitamins A, C, D, E, K, B-complex, Calcium, Magnesium, Zinc, Proprietary Botanical Blend (Green Tea, Apple, Grape Seed, Olive Leaf).",
        usage: "Take one packet daily with a meal and plenty of water."
      };
` + enDescTarget;

code = code.replace(enDescTarget, enDescReplace);

code = code.replace("createProduct('14', 'Melatonin Plus', 33.60, 'Core Nutrition', imgUrls[10], lang)", "createProduct('14', 'VitaPak Multivitamin', 90.00, 'Core Nutrition', imgUrls[10], lang)");
code = code.replace("createProduct('11', 'VitaPak', 90.00, 'Core Nutrition', imgUrls[8], lang)", "createProduct('11', 'Melatonin Plus', 33.60, 'Core Nutrition', imgUrls[8], lang)");

fs.writeFileSync('src/data.ts', code);
