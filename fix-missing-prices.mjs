import fs from 'fs';

const updates = {
    '시너지 엠 픽': 111000,
    '트루 글로': 105700,
    '라마라 선 쉴드': 54000,
    '라마라 리빌링 아이 크림': 52500,
    '시톡 에코백': 15000,
    '시톡에코백': 15000
};

let dataTs = fs.readFileSync('src/data.ts', 'utf8');

let newLines = dataTs.split('\n').map(line => {
    let match = line.match(/createProduct\('(\d+)',\s*'((?:[^'\\]|\\.)*)',\s*([\d.]+),\s*'((?:[^'\\]|\\.)*)',\s*("[^"]+"),\s*lang\)/);
    if (match) {
        let [full, id, name, oldPrice, cat, img] = match;
        
        for (const [key, newPrice] of Object.entries(updates)) {
            if (name.includes(key)) {
                return `  createProduct('${id}', '${name}', ${newPrice}, '${cat}', ${img}, lang),`;
            }
        }
    }
    return line;
});

fs.writeFileSync('src/data.ts', newLines.join('\n'));
console.log("Prices updated for missing items.");
