/**
 * Renders the app icons (public/icons/*.png and public/favicon.svg) from the SVG below.
 * The generated files are committed, so you only need this if you change the design.
 *
 * Needs Playwright with Chromium:  npm i -D playwright && npx playwright install chromium
 * Run:                             npm run icons
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

/** @param {{ scale?: number, rounded?: boolean }} options */
function iconSvg({ scale = 1, rounded = false } = {}) {
  const t = `translate(256 256) scale(${scale}) translate(-256 -256)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1b1433"/>
      <stop offset="1" stop-color="#0a0a0f"/>
    </linearGradient>
    <linearGradient id="fg" x1="0.15" y1="0" x2="0.85" y2="1">
      <stop offset="0" stop-color="#a98bff"/>
      <stop offset="0.55" stop-color="#5b8cff"/>
      <stop offset="1" stop-color="#34d3e8"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.45" r="0.5">
      <stop offset="0" stop-color="#6d5cff" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#6d5cff" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#bg)"/>
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#glow)"/>
  <g transform="${t}" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <ellipse cx="256" cy="268" rx="118" ry="152" stroke="url(#fg)" stroke-width="26"/>
    <path d="M196 246 Q214 232 232 246 M280 246 Q298 232 316 246" stroke="#ffffff" stroke-opacity="0.92" stroke-width="15"/>
    <path d="M214 322 Q256 352 298 322" stroke="#ffffff" stroke-opacity="0.92" stroke-width="15"/>
    <path d="M372 92 l10 26 26 10 -26 10 -10 26 -10 -26 -26 -10 26 -10 z" fill="#e9e3ff" stroke="none"/>
  </g>
</svg>`;
}

const outputs = [
  { file: 'public/icons/icon-192.png', size: 192, svg: iconSvg() },
  { file: 'public/icons/icon-512.png', size: 512, svg: iconSvg() },
  // Maskable: launchers crop to a circle/squircle, so keep the artwork inside the central 80%.
  { file: 'public/icons/icon-maskable-512.png', size: 512, svg: iconSvg({ scale: 0.78 }) },
  // iOS rounds the corners itself and needs an opaque, full-bleed image.
  { file: 'public/icons/apple-touch-icon.png', size: 180, svg: iconSvg() },
  { file: 'public/icons/favicon-32.png', size: 32, svg: iconSvg({ rounded: true }) },
];

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const { file, size, svg } of outputs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`,
  );
  const out = join(root, file);
  mkdirSync(dirname(out), { recursive: true });
  await page.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  console.log(`✓ ${file}`);
}
await browser.close();

writeFileSync(join(root, 'public/favicon.svg'), iconSvg({ rounded: true }));
writeFileSync(join(root, 'scripts/icon-source.svg'), iconSvg());
console.log('✓ public/favicon.svg');
