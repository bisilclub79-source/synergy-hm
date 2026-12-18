import fs from 'fs';

let dataTs = fs.readFileSync('src/data.ts', 'utf8');

// Function to generate a realistic price based on product name/category
function getRealisticPrice(name, category) {
    name = name.toLowerCase();
    if (category === "Accessories") {
        if (name.includes("에코백") || name.includes("플래너") || name.includes("쇼핑백")) return 15000;
        if (name.includes("바틀") || name.includes("텀블러") || name.includes("쉐이커")) return 25000;
        if (name.includes("칫솔") || name.includes("치약") || name.includes("오일")) return 12000;
        return 10000;
    }
    if (category === "L\\'amara") {
        if (name.includes("앰플") || name.includes("세럼") || name.includes("오일")) return 85000;
        if (name.includes("크림") || name.includes("에멀전")) return 65000;
        if (name.includes("토너") || name.includes("클렌저") || name.includes("워시") || name.includes("샴푸")) return 45000;
        return 50000;
    }
    if (name.includes("프로알지")) return 86000;
    if (name.includes("바이타팩")) return 110000;
    if (name.includes("미스티카") || name.includes("시너맥스") || name.includes("노니")) return 65000;
    if (name.includes("쉐이크") || name.includes("프로틴")) return 75000;
    if (name.includes("디티엑스") || name.includes("바이옴") || name.includes("프라임")) return 68000;
    if (name.includes("트루그린") || name.includes("에센셜")) return 55000;
    if (name.includes("오메가") || name.includes("코큐텐") || name.includes("비타민")) return 45000;
    
    // Default fallback
    return Math.floor(Math.random() * 5 + 4) * 10000; // 40k to 80k
}

// Regex to find all createProduct calls and update their price.
// Old format: createProduct('1', '음료 3종(노니, 시너맥스, 미스티카)', 50, 'Core Nutrition', ...
let newLines = [];
let idMap = {};
dataTs.split('\n').forEach(line => {
    let match = line.match(/createProduct\('(\d+)',\s*'([^']+)',\s*([\d.]+),\s*'([^']+)',\s*("[^"]+"),\s*lang\)/);
    if (match) {
        let [full, id, name, oldPrice, cat, img] = match;
        let newPrice = getRealisticPrice(name, cat);
        let newLine = `  createProduct('${id}', '${name}', ${newPrice}, '${cat}', ${img}, lang),`;
        newLines.push(newLine);
    } else {
        newLines.push(line);
    }
});

fs.writeFileSync('src/data.ts', newLines.join('\n'));
console.log("Prices updated.");
