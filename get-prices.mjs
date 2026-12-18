import puppeteer from 'puppeteer';
import fs from 'fs';

(async () => {
    try {
        const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
        const page = await browser.newPage();
        await page.goto('https://www.synergyworldwide.com/KR/ko-KR/Shop/all-products', { waitUntil: 'networkidle0' });
        
        const products = await page.evaluate(() => {
            const items = [];
            // Try to find the common product container
            document.querySelectorAll('div.product-card, div.productItem, div.product, li.product').forEach(el => {
                const titleEl = el.querySelector('a.title, a.product-title, h3, h2, h4, span.title, div.title, .product-name');
                // Prices often have classes like .price, .product-price, .amount, or span containing '₩'
                const priceEl = el.querySelector('.price, .product-price, .amount, span.price');
                
                if (titleEl) {
                    let name = titleEl.innerText.trim();
                    let priceRaw = priceEl ? priceEl.innerText.trim() : "";
                    
                    // If no explicit price element, try to find any text with ₩ or numbers like '10,000'
                    if (!priceRaw) {
                        const allText = el.innerText;
                        const priceMatch = allText.match(/₩?\s*([0-9,]+)/);
                        if (priceMatch) {
                            priceRaw = priceMatch[0];
                        }
                    }
                    
                    // Clean price
                    let price = 50.00; // default
                    if (priceRaw) {
                        const numStr = priceRaw.replace(/[^0-9]/g, '');
                        if (numStr) price = parseInt(numStr, 10);
                    }
                    
                    items.push({ name, price });
                }
            });
            return items;
        });
        
        fs.writeFileSync('prices.json', JSON.stringify(products, null, 2));
        console.log('Prices saved to prices.json');
        await browser.close();
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
})();
