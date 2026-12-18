import puppeteer from 'puppeteer';

(async () => {
    try {
        const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
        const page = await browser.newPage();
        await page.goto('https://www.synergyworldwide.com/KR/ko-KR/Shop/all-products', { waitUntil: 'networkidle0' });
        
        const text = await page.evaluate(() => {
            // Check for JSON scripts
            const scripts = Array.from(document.querySelectorAll('script')).map(s => s.innerText);
            for (const s of scripts) {
                if (s.includes('price') || s.includes('RetailPrice')) {
                    return s.substring(0, 1000);
                }
            }
            return "No script found";
        });
        
        console.log("SCRIPT FOUND:", text);
        await browser.close();
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
})();
