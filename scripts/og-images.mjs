// the opening scene at link-preview size, with the guest-facing words set in
import puppeteer from 'puppeteer-core';
const [path, out, W, H, lead, when] = process.argv.slice(2);
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1 });
await page.goto(`http://localhost:5179${path}?open&debug`, { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 2500));
if (lead) await page.evaluate((lead, when) => {
  const w = document.querySelector('.when'), where = document.querySelector('.where');
  const p = document.createElement('p'); p.className = 'og-lead'; p.textContent = lead;
  w.parentNode.insertBefore(p, w);
  w.textContent = when;
  const st = document.createElement('style');
  st.textContent = `.hero{padding-top:7svh!important}
  .shubh{font-size:26px!important}
  .names{display:flex;align-items:baseline;justify-content:center;gap:.22em;margin-top:2px!important}
  .names .name{font-size:134px!important;transform:none!important}
  .names .and{font-size:70px!important;transform:none!important}
  .og-lead{font-weight:600;font-size:19px;text-transform:uppercase;letter-spacing:.2em;padding-left:.2em;color:var(--maroon);margin-top:16px;opacity:0;transition:opacity 1s}
  .when{font-size:20px!important;margin-top:12px!important}
  .where{font-size:24px!important}
  body.og .og-lead{opacity:1} #tap-hint,#back-btn,#music-btn{display:none!important}`;
  document.head.appendChild(st);
  setTimeout(() => document.body.classList.add('og'), 3500);
}, lead, when);
await new Promise((r) => setTimeout(r, 9000));
await page.evaluate(() => window.dispatchEvent(new Event('resize')));
await new Promise((r) => setTimeout(r, 2500));
// no falling petals in the still: one always seems to land on the words
await page.evaluate(() => window.__hero?.petals?.forEach((set) => { if (set.im) set.im.visible = false; }));
await new Promise((r) => setTimeout(r, 300));
await page.screenshot({ path: out, type: out.endsWith('.jpg') ? 'jpeg' : 'png', quality: out.endsWith('.jpg') ? 82 : undefined });
browser.close(); setTimeout(() => process.exit(0), 800);
