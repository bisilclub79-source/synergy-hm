import puppeteer from 'puppeteer';

(async () => {
    try {
        const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
        const page = await browser.newPage();
        await page.goto('https://www.synergyworldwide.com/KR/ko-KR/Shop/all-products', { waitUntil: 'networkidle0' });
        
        const products = await page.evaluate(() => {
            const items = [];
            document.querySelectorAll('div.product-card, div.productItem, div[class*="product"]').forEach(el => {
                const img = el.querySelector('img');
                const title = el.querySelector('a.title, a.product-title, h3, h2, h4, span.title, div.title, .product-name');
                if (img && title) {
                    items.push({
                        name: title.innerText.trim(),
                        rawHTML: el.innerHTML
                    });
                }
            });
            return items;
        });
        
        if (products.length > 0) {
            console.log(products[0].rawHTML);
        } else {
            console.log("No products found.");
        }
        await browser.close();
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
})();
