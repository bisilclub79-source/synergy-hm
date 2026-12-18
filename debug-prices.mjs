import puppeteer from 'puppeteer';

(async () => {
    try {
        const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
        const page = await browser.newPage();
        await page.goto('https://www.synergyworldwide.com/KR/ko-KR/Shop/all-products', { waitUntil: 'networkidle0' });
        
        const text = await page.evaluate(() => {
            const el = document.querySelector('div.product-card, div.productItem, div[class*="product"]');
            if (el) {
                return el.innerText;
            }
            return "No product found";
        });
        
        console.log("FIRST PRODUCT TEXT:", text);
        await browser.close();
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
})();
