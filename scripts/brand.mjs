#!/usr/bin/env node
/**
 * Redraws the icons and the share picture from the logo and the front page. Run it after changing either.
 *   node scripts/brand.mjs [--url http://localhost:5199]      needs a running dev server and Playwright (ffmpeg is not needed)
 * Writes public/favicon.svg, icon-192.png, icon-512.png, icon-maskable.png, apple-touch-icon.png and share.jpg.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2), i = args.indexOf('--url'), url = i < 0 ? 'http://localhost:5199' : args[i + 1];
mkdirSync('public', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(url);
await page.waitForSelector('.hz-mark');
await page.evaluate(() => document.fonts.ready);

// Share picture: the television with the cast, without its control panel. Must read at 300 px wide.
await page.addStyleTag({ content: '.hs{min-height:630px!important;height:630px;padding:16px 22px!important}.hs-panel{display:none!important}' });
await page.waitForTimeout(2600);
await page.screenshot({ path: 'public/share.jpg', type: 'jpeg', quality: 84, clip: { x: 0, y: 0, width: 1200, height: 630 } });

const mark = await page.evaluate(() => document.querySelector('.hz-mark').innerHTML);
// Preact leaves no namespace on inner markup, but a file of its own needs one.
const svg = (box, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${extra}${mark}</svg>`;
writeFileSync('public/favicon.svg', svg('4 0 92 92') + '\n');

const icon = async (file, size, pad, radius) => {
  await page.setViewportSize({ width: size, height: size });
  // Two rings of the lobby's test card behind the set; the platform cuts the corners of the maskable one itself.
  const back = `<svg viewBox="0 0 100 100" style="position:absolute;inset:0;width:100%;height:100%"><rect width="100" height="100" rx="${radius}" fill="#12d6df"/><clipPath id="c"><rect width="100" height="100" rx="${radius}"/></clipPath><g clip-path="url(#c)" fill="none" stroke="#1fc4cd" stroke-width="11"><circle cx="50" cy="60" r="58"/><circle cx="50" cy="60" r="36"/></g></svg>`;
  await page.setContent(`<body style="margin:0;background:transparent">${back}<div style="position:absolute;inset:${pad}%">${svg('4 0 92 92').replace('<svg', '<svg style="width:100%;height:100%;display:block"')}</div>`);
  await page.screenshot({ path: `public/${file}`, omitBackground: true });
};
await icon('icon-512.png', 512, 9, 22);
await icon('icon-192.png', 192, 9, 22);
await icon('icon-maskable.png', 512, 19, 0);
await icon('apple-touch-icon.png', 180, 10, 0);
await browser.close();
console.log('public/: favicon.svg, icon-192.png, icon-512.png, icon-maskable.png, apple-touch-icon.png, share.jpg');
