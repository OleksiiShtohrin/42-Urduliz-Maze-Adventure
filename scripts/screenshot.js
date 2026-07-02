const puppeteer = require('puppeteer');
const fs = require('fs');

(async () => {
  const url = process.argv[2] || 'http://localhost:8080/';
  const out = process.argv[3] || 'screenshot.png';

  const browser = await puppeteer.launch({ args: ['--no-sandbox','--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  page.setViewport({ width: 1200, height: 800 });
  await page.goto(url, { waitUntil: 'networkidle2' });

  // Wait for canvas to appear
  await page.waitForSelector('#gameCanvas', { timeout: 5000 });

  const canvas = await page.$('#gameCanvas');
  if (!canvas) {
    // fallback: full page screenshot
    await page.screenshot({ path: out, fullPage: true });
    console.log('Saved full page to', out);
    await browser.close();
    return;
  }

  const rect = await page.evaluate(el => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, canvas);

  await page.screenshot({ path: out, clip: { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) } });
  console.log('Saved canvas screenshot to', out);
  await browser.close();
})();
