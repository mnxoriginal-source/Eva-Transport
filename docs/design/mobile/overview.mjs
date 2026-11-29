// Builds overview sheets from the rendered PNGs: docs/design/mobile/overview/<group>.png
// Usage (after render.mjs): node overview.mjs
import puppeteer from 'puppeteer-core';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const png = join(here, 'png'); const out = join(here, 'overview'); const build = join(here, '.build');
mkdirSync(out, { recursive: true }); mkdirSync(build, { recursive: true });
const files = readdirSync(png).filter(f => f.endsWith('.png')).sort();

const groups = [
  ['1-shared', 'Shared screens (all roles)', f => f.startsWith('shared-') && f.endsWith('--dark-en.png')],
  ['2-employee', 'Employee', f => f.startsWith('employee-') && f.endsWith('--dark-en.png')],
  ['3-bus-driver', 'Bus driver', f => f.startsWith('busdriver-') && f.endsWith('--dark-en.png')],
  ['4-truck-driver', 'Truck driver', f => f.startsWith('truckdriver-') && f.endsWith('--dark-en.png')],
  ['5-admin', 'Administrator', f => f.startsWith('admin-') && f.endsWith('--dark-en.png')],
  ['6-light-and-arabic', 'Key screens – Light (EN) and Dark (Arabic, RTL)', f => f.includes('--light-en') || f.includes('--dark-ar')],
];

const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
const page = await browser.newPage();
for (const [id, title, filter] of groups) {
  const list = files.filter(filter);
  const cols = Math.min(6, list.length);
  const html = `<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Space+Grotesk:wght@700&display=block" rel="stylesheet">
<style>body{margin:0;background:#0b0d10;color:#fff8e5;font-family:Inter,sans-serif;padding:48px;width:${cols * 390 + (cols - 1) * 32}px}
h1{font-family:'Space Grotesk';font-size:40px;margin:0 0 6px}p{color:#8a909a;margin:0 0 36px;font-size:16px}
.g{display:grid;grid-template-columns:repeat(${cols},390px);gap:40px 32px}.c{display:flex;flex-direction:column;gap:10px}
.c img{width:390px;height:844px;border-radius:28px;border:1px solid #262b31;display:block}.c span{font-size:15px;font-weight:600}</style></head>
<body><h1>EVA Transport – Mobile · ${title}</h1><p>390×844 · tokens, fonts and icons from the web app · ${list.length} screens</p>
<div class="g">${list.map(f => `<div class="c"><span>${f.replace('.png', '').replace('--', ' · ')}</span><img src="${pathToFileURL(join(png, f)).href}"></div>`).join('')}</div></body></html>`;
  const file = join(build, `overview-${id}.html`); writeFileSync(file, html);
  await page.setViewport({ width: 800, height: 600, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(file).href, { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(out, `${id}.png`), fullPage: true });
  console.log('overview', id, list.length);
}
await browser.close();
