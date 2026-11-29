// Exports the web app's UI texts (Frontend/eva-fleet-navigator-main/src/i18n/*.ts) to assets/i18n/{en,ar}.json,
// merged with the mobile-only texts in tool/mobile_texts.json. One source of truth for every text both apps share.
// Usage (from Mobile/eva_mobile):  node tool/export_i18n.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, '..');
const web = join(app, '..', '..', 'Frontend', 'eva-fleet-navigator-main');
const require = createRequire(join(web, 'package.json'));
const esbuild = require('esbuild');

const out = esbuild.buildSync({ entryPoints: [join(web, 'src', 'i18n', 'translations.ts')], bundle: true, format: 'esm', write: false, platform: 'neutral' });
const code = out.outputFiles[0].text;
const { translations } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));

const mobile = JSON.parse(readFileSync(join(here, 'mobile_texts.json'), 'utf8'));
const clash = Object.keys(mobile).filter((k) => k in translations);
if (clash.length) throw new Error(`mobile_texts.json redefines web keys (rename them): ${clash.join(', ')}`);

const all = { ...translations, ...mobile };
const en = {}, ar = {};
for (const [key, v] of Object.entries(all)) {
  if (typeof v?.en !== 'string' || typeof v?.ar !== 'string') throw new Error(`Text "${key}" needs both en and ar`);
  en[key] = v.en; ar[key] = v.ar;
}
mkdirSync(join(app, 'assets', 'i18n'), { recursive: true });
writeFileSync(join(app, 'assets', 'i18n', 'en.json'), JSON.stringify(en, null, 1) + '\n');
writeFileSync(join(app, 'assets', 'i18n', 'ar.json'), JSON.stringify(ar, null, 1) + '\n');
console.log(`exported ${Object.keys(translations).length} web texts + ${Object.keys(mobile).length} mobile texts`);
