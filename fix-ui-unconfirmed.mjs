import fs from 'fs';

let card = fs.readFileSync('src/components/ProductCard.tsx', 'utf8');
card = card.replace(
    /₩ \{product\.price\.toLocaleString\(\)\}/g, 
    "{product.price > 0 ? `₩ ${product.price.toLocaleString()}` : '가격 미확인'}"
);
fs.writeFileSync('src/components/ProductCard.tsx', card);

let detail = fs.readFileSync('src/components/ProductDetail.tsx', 'utf8');
detail = detail.replace(
    /₩\{product\.price\.toLocaleString\(\)\}/g, 
    "{product.price > 0 ? `₩${product.price.toLocaleString()}` : '가격 미확인'}"
);
fs.writeFileSync('src/components/ProductDetail.tsx', detail);

console.log("UI updated for unconfirmed prices.");
