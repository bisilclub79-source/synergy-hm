import puppeteer from 'puppeteer';

(async () => {
    try {
        const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
        const page = await browser.newPage();
        await page.goto('https://www.synergyworldwide.com/US/en-US/Shop/all-products', { waitUntil: 'networkidle2' });
        
        await page.waitForSelector('img');
        const items = await page.evaluate(() => {
            return Array.from(document.querySelectorAll('img')).map(img => img.src).filter(src => src.includes('product') || src.includes('medias'));
        });
        
        console.log(JSON.stringify(items, null, 2));
        await browser.close();
    } catch (e) {
        console.error(e);
    }
})();
