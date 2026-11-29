// Renders every mobile screen to PNG: docs/design/mobile/png/<screen>--<theme>-<lang>.png (390x844 @2x).
// Usage (from docs/design/mobile): npm install && node render.mjs [screen-id ...]
// Needs Google Chrome (Windows default path) and an internet connection (Google Fonts + OpenStreetMap tiles).
import puppeteer from 'puppeteer-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { texts } from './texts.mjs';
import { screens } from './screens.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..', '..');
const web = join(repo, 'Frontend', 'eva-fleet-navigator-main');
const out = join(here, 'png'); const build = join(here, '.build');
mkdirSync(out, { recursive: true }); mkdirSync(build, { recursive: true });

const icons = JSON.parse(readFileSync(join(here, 'kit', 'icons.json'), 'utf8'));
const logo = pathToFileURL(join(web, 'src', 'assets', 'eva-logo.png')).href;
const leaflet = pathToFileURL(join(web, 'node_modules', 'leaflet', 'dist')).href;
const kitCss = pathToFileURL(join(here, 'kit', 'kit.css')).href;

// Which variants to render. Every screen: dark-en. Key screens also: light-en and dark-ar.
const KEY = new Set(['shared-signin', 'shared-notifications', 'shared-chat', 'employee-home', 'employee-map', 'busdriver-home',
  'busdriver-workers', 'truckdriver-home', 'truckdriver-delivery-detail', 'admin-dashboard', 'admin-users', 'admin-report-detail']);
const variantsFor = (id) => KEY.has(id) ? [['dark', 'en'], ['light', 'en'], ['dark', 'ar']] : [['dark', 'en']];

function page(id, theme, lang) {
  const t = (key, vars = {}) => {
    const e = texts[key]; if (!e) throw new Error(`Missing text "${key}"`);
    return Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, v), e[lang]);
  };
  const ctx = {
    t, L: (en, ar) => (lang === 'ar' ? ar : en), d: (o) => o[lang],
    icon: (n) => { if (!icons[n]) throw new Error(`Missing icon "${n}"`); return icons[n]; },
    lang, theme, fwd: lang === 'ar' ? 'chevron-left' : 'chevron-right', back: lang === 'ar' ? 'arrow-right' : 'arrow-left',
  };
  const { html, maps = [] } = screens[id](ctx);
  return `<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" class="${theme}"><head><meta charset="utf-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;700&family=Noto+Sans+Arabic:wght@400;500;600;700&display=block" rel="stylesheet">
<link rel="stylesheet" href="${leaflet}/leaflet.css"><script src="${leaflet}/leaflet.js"></script>
<link rel="stylesheet" href="${kitCss}"></head><body>
${html.replaceAll('LOGO', logo)}
<script>
const MAPS = ${JSON.stringify(maps)};
const ICON_BUS = ${JSON.stringify(icons.bus)};
const ICON_TRUCK = ${JSON.stringify(icons.truck)};
window.mapsReady = Promise.all(MAPS.map(m => new Promise(res => {
  const map = L.map(m.id, { zoomControl: false, attributionControl: true, zoomSnap: 0.1 });
  if (m.route) {
    const [t, r, b, l] = m.pad || [40, 40, 48, 40];
    map.fitBounds(L.latLngBounds(m.route), { paddingTopLeft: [l, t], paddingBottomRight: [r, b] });
    L.polyline(m.route, { color: '#ffc528', weight: 4, dashArray: '8 8' }).addTo(map);
  } else map.setView(m.center, m.zoom);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map);
  tiles.on('load', () => setTimeout(res, 300));
  for (const mk of m.markers || []) {
    const html = mk.kind === 'bus' ? '<div class="marker bus">' + ICON_BUS + '</div>'
      : mk.kind === 'truck' ? '<div class="marker truck">' + ICON_TRUCK + '</div>' : '<div class="marker ' + mk.kind + '"></div>';
    const size = mk.kind === 'bus' || mk.kind === 'truck' ? 34 : mk.kind === 'me' ? 22 : 18;
    L.marker(mk.at, { icon: L.divIcon({ html, className: '', iconSize: [size, size], iconAnchor: [size / 2, size / 2] }) }).addTo(map);
  }
})));
</script></body></html>`;
}

const only = process.argv.slice(2);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--allow-file-access-from-files'] });
const pageObj = await browser.newPage();
await pageObj.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
let count = 0;
for (const id of Object.keys(screens)) {
  if (only.length && !only.includes(id)) continue;
  for (const [theme, lang] of variantsFor(id)) {
    const file = join(build, `${id}--${theme}-${lang}.html`);
    writeFileSync(file, page(id, theme, lang));
    await pageObj.goto(pathToFileURL(file).href, { waitUntil: 'networkidle0', timeout: 60000 });
    await pageObj.evaluate(() => document.fonts.ready);
    await pageObj.evaluate(() => window.mapsReady);
    await pageObj.screenshot({ path: join(out, `${id}--${theme}-${lang}.png`) });
    count++; console.log('rendered', `${id}--${theme}-${lang}`);
  }
}
await browser.close();
console.log(`done: ${count} PNGs in ${out}`);
