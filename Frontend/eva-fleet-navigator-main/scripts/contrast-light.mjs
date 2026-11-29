#!/usr/bin/env node
/**
 * WCAG contrast check for the LIGHT theme tokens (the `.light { … }` block of src/index.css).
 *
 *   node scripts/contrast-light.mjs                 # checks src/index.css
 *   node scripts/contrast-light.mjs other.css       # checks another file that has a `.light { … }` block
 *
 * Prints a Markdown table: pair, ratio, the WCAG target (4.5 normal text, 3 large text / icons / input borders)
 * and PASS/FAIL. Exits 1 when a pair fails, so it can run in CI.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv[2] ?? path.join(here, "..", "src", "index.css");
const css = readFileSync(file, "utf8");
const block = css.match(/\.light\s*\{([^}]*)\}/);
if (!block) { console.error(`No .light { … } block in ${file}`); process.exit(2); }

const vars = {};
for (const m of block[1].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) vars[m[1]] = m[2].trim();

function parse(v) {
  const m = v.match(/^(-?[\d.]+)\s+([\d.]+)%\s+([\d.]+)%(?:\s*\/\s*([\d.]+))?$/);
  if (!m) throw new Error(`Not an "h s% l%" value: ${v}`);
  return { h: +m[1], s: +m[2] / 100, l: +m[3] / 100, a: m[4] === undefined ? 1 : +m[4] };
}
function rgb({ h, s, l }) {
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}
const over = (top, alpha, base) => top.map((c, i) => c * alpha + base[i] * (1 - alpha));
const lum = (c) => { const [r, g, b] = c.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** colour of a token, optionally as a tint `token/alpha` painted over `on` */
function color(spec, on) {
  const [name, alpha] = spec.split("/");
  if (!(name in vars)) throw new Error(`--${name} is not in the .light block`);
  const c = rgb(parse(vars[name]));
  return alpha ? over(c, +alpha, color(on)) : c;
}

const N = 4.5, L = 3; // WCAG AA: normal text, large text / UI components
const pairs = [
  ["foreground", "background", N, "body text on the page"],
  ["foreground", "card", N, "text on cards"],
  ["card-foreground", "card", N, "card text"],
  ["popover-foreground", "popover", N, "menus, dialogs"],
  ["muted-foreground", "background", N, "secondary text on the page"],
  ["muted-foreground", "card", N, "secondary text on cards"],
  ["muted-foreground", "muted", N, "secondary text on muted fills"],
  ["muted-foreground", "secondary", N, "secondary text on secondary fills"],
  ["secondary-foreground", "secondary", N, "secondary buttons"],
  ["foreground", "muted", N, "text on muted fills (tabs, skeleton)"],
  ["primary-foreground", "primary", N, "primary buttons"],
  ["accent-foreground", "accent", N, "accent"],
  ["destructive-foreground", "destructive", N, "destructive buttons"],
  ["success-foreground", "success", N, "success badges"],
  ["warning-foreground", "warning", N, "warning badges"],
  ["primary-text", "background", N, "yellow-brand text on the page"],
  ["primary-text", "card", N, "yellow-brand text on cards"],
  ["primary-text", "primary/0.1@card", N, "text on bg-primary/10 (active nav, badges)"],
  ["primary-text", "primary/0.2@card", N, "text on bg-primary/20"],
  ["warning-text", "card", N, "warning text on cards"],
  ["warning-text", "warning/0.1@card", N, "warning badge (bg-warning/10)"],
  ["warning-text", "warning/0.2@card", N, "warning badge (bg-warning/20)"],
  ["success-text", "card", N, "success text on cards"],
  ["success-text", "success/0.1@card", N, "success badge (bg-success/10)"],
  ["success-text", "success/0.2@card", N, "success badge (bg-success/20)"],
  ["destructive-text", "card", N, "error text on cards"],
  ["destructive-text", "destructive/0.1@card", N, "error badge (bg-destructive/10)"],
  ["sidebar-foreground", "sidebar-background", N, "sidebar text"],
  ["muted-foreground", "sidebar-background", N, "sidebar secondary text"],
  ["sidebar-accent-foreground", "sidebar-accent", N, "sidebar hover item"],
  ["sidebar-primary-foreground", "sidebar-primary", N, "sidebar primary"],
  ["input", "background", L, "input border on the page"],
  ["input", "card", L, "input border on cards"],
  ["ring", "background", L, "focus ring on the page"],
  ["ring", "card", L, "focus ring on cards"],
  ["primary-text", "card", L, "icons in the brand colour (text-primary)"],
];

const fmt = (r) => r.toFixed(2).padStart(5);
const rows = [];
let failed = 0;
for (const [fg, bgSpec, target, use] of pairs) {
  const [bg, on] = bgSpec.split("@");
  const r = ratio(color(fg), color(bg, on));
  const ok = r >= target;
  if (!ok) failed++;
  rows.push(`| ${fg} | ${bgSpec.replace("@", " over ")} | ${fmt(r)} | ${target} | ${ok ? "PASS" : "**FAIL**"} | ${use} |`);
}
// not a WCAG requirement, just to see the layering: is the card lighter than the page?
const lb = lum(color("background")), lc = lum(color("card"));
console.log(`Light theme contrast – ${path.relative(process.cwd(), file)}\n`);
console.log("| Foreground | Background | Ratio | Target | Result | Used for |\n|---|---|---:|---:|---|---|");
console.log(rows.join("\n"));
console.log(`\n${pairs.length - failed}/${pairs.length} pass. Card is ${lc > lb ? "LIGHTER" : "DARKER"} than the page (card/page ${fmt(ratio(color("card"), color("background")))}:1).`);
process.exit(failed ? 1 : 0);
