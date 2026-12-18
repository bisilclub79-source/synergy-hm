import fs from 'fs';

let card = fs.readFileSync('src/components/ProductCard.tsx', 'utf8');
card = card.replace(/\$ \{product\.price\.toFixed\(2\)\}/g, "₩ {product.price.toLocaleString()}");
fs.writeFileSync('src/components/ProductCard.tsx', card);

let detail = fs.readFileSync('src/components/ProductDetail.tsx', 'utf8');
detail = detail.replace(/\$\{product\.price\.toFixed\(2\)\}/g, "₩{product.price.toLocaleString()}");
fs.writeFileSync('src/components/ProductDetail.tsx', detail);

console.log("UI updated.");
