// Renders public/icon.svg to the PNG sizes phones need. Run: node scripts/icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const svg = readFileSync('public/icon.svg', 'utf8');
const square = svg.replace('rx="112"', 'rx="0"');
const browser = await chromium.launch({ channel: 'chrome' });
for (const [file, size, source] of [
  ['icon-192', 192, svg],
  ['icon-512', 512, svg],
  ['icon-maskable', 512, square],
  ['apple-touch-icon', 180, square],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px}</style>${source}`);
  await page.screenshot({ path: `public/${file}.png`, omitBackground: true });
}
await browser.close();
