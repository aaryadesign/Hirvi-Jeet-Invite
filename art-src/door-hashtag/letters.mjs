// render the two halves of the hashtag as white-on-clear masks, 4x, in the invitation's Cormorant
import puppeteer from 'puppeteer-core';
import fs from 'fs';
const out = process.argv[2];
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await browser.newPage();
await page.setContent(`<!doctype html><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&display=block"><body></body>`, { waitUntil: 'networkidle0' });
const res = await page.evaluate(async () => {
  await document.fonts.load('600 100px "Cormorant Garamond"');
  const S = 4, results = {};
  for (const [key, word, fw] of [['l', '#Hirvi', 256], ['r', 'JeetGayi', 260]]) {
    const W = fw * S, H = 74 * S;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    let size = 54 * S;
    const fit = () => { g.font = `600 ${size}px "Cormorant Garamond"`; g.letterSpacing = `${size * 0.06}px`; return g.measureText(word).width; };
    while (fit() > W * 0.84) size -= 2;
    const m = g.measureText(word);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    // centre the ink (caps and x-height) vertically in the panel
    const ink = m.actualBoundingBoxAscent - m.actualBoundingBoxDescent;
    g.fillText(word, W / 2 + size * 0.03, H / 2 + ink / 2);
    results[key] = { url: c.toDataURL('image/png'), size: size / S, font: document.fonts.check('600 20px "Cormorant Garamond"') };
  }
  return results;
});
for (const k of ['l', 'r']) { fs.writeFileSync(`${out}/mask_${k}.png`, Buffer.from(res[k].url.split(',')[1], 'base64')); console.log(k, res[k].size, res[k].font); }
browser.close(); setTimeout(() => process.exit(0), 1000);
