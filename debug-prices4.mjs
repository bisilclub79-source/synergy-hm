import puppeteer from 'puppeteer';

(async () => {
    try {
        const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
        const page = await browser.newPage();
        
        // Let's intercept requests and see if there's a JSON response with prices
        page.on('response', async (response) => {
            const url = response.url();
            if (url.includes('api/') || url.includes('products') || url.includes('search')) {
                try {
                    const text = await response.text();
                    if (text.includes('Price') || text.includes('price')) {
                        console.log("URL:", url);
                        console.log("DATA_SNIPPET:", text.substring(0, 300));
                    }
                } catch (e) {}
            }
        });
        
        await page.goto('https://www.synergyworldwide.com/KR/ko-KR/Shop/all-products', { waitUntil: 'networkidle0' });
        await browser.close();
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
})();
