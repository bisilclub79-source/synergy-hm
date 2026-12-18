import fs from 'fs';

const products = JSON.parse(fs.readFileSync('products.json', 'utf8'));

// We want to create the `getProducts` function and the categories list.
let id = 1;
const productLines = products.map(p => {
    // Escape quotes in name
    const safeName = p.name.replace(/'/g, "\\'");
    let category = "Core Nutrition";
    
    if (safeName.includes("스킨") || safeName.includes("에멀전") || safeName.includes("크림") || safeName.includes("앰플") || safeName.includes("오일") || safeName.includes("젤") || safeName.includes("클렌저")) {
        category = "L\\'amara";
    } else if (safeName.includes("쉐이크") || safeName.includes("다이어트") || safeName.includes("클렌즈") || safeName.includes("컨트롤")) {
        category = "Weight Management";
    } else if (safeName.includes("디티엑스") || safeName.includes("바이옴") || safeName.includes("프라임") || safeName.includes("유산균")) {
        category = "Microbiome";
    } else if (safeName.includes("바틀") || safeName.includes("텀블러") || safeName.includes("쇼핑백") || safeName.includes("에코백") || safeName.includes("칫솔") || safeName.includes("치약") || safeName.includes("파우치") || safeName.includes("스마트 그립") || safeName.includes("플래너")) {
        category = "Accessories";
    }

    // Assign arbitrary price for now, e.g., 50.00
    return `  createProduct('${id++}', '${safeName}', 50.00, '${category}', "${p.img}", lang),`;
});

const newGetProducts = `export const getProducts = (lang: Lang): Product[] => [
${productLines.join('\n')}
];`;

let dataTs = fs.readFileSync('src/data.ts', 'utf8');

// Replace the getProducts function block
const getProductsRegex = /export const getProducts = \(lang: Lang\): Product\[\] => \[\s*(?:.*\n)*?\];/g;
dataTs = dataTs.replace(getProductsRegex, newGetProducts);

// Write back
fs.writeFileSync('src/data.ts', dataTs);
console.log('Updated src/data.ts with all Korean products');
