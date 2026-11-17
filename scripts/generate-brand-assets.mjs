/**
 * Generates app icon + splash PNGs (Trade Nexus evergreen theme).
 * Run: npm run brand:assets
 */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, 'assets', 'images');

const BG = '#101413';
const PANEL = '#1a2821';
const LINE = '#3b5648';
const MINT = '#78d7ae';
const MINT_MID = '#6a8f7a';
const MUTED = '#526b59';

function logoMarkSvg(size, { monochrome = false, pad = 0 } = {}) {
  const fg = monochrome ? '#ffffff' : MINT;
  const fg2 = monochrome ? '#cccccc' : MINT_MID;
  const fg3 = monochrome ? '#999999' : MUTED;
  const panel = monochrome ? '#000000' : PANEL;
  const line = monochrome ? '#ffffff' : LINE;
  const s = size - pad * 2;
  const x = pad;
  const y = pad;
  const r = s * 0.22;
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}" fill="${panel}" stroke="${line}" stroke-width="${Math.max(2, s * 0.012)}"/>
  <circle cx="${size * 0.5}" cy="${size * 0.36}" r="${s * 0.28}" fill="none" stroke="${monochrome ? '#666' : fg + '55'}" stroke-width="${s * 0.008}" stroke-dasharray="${s * 0.04} ${s * 0.03}"/>
  <rect x="${size * 0.28}" y="${size * 0.52}" width="${s * 0.07}" height="${s * 0.18}" rx="${s * 0.015}" fill="${fg}"/>
  <rect x="${size * 0.38}" y="${size * 0.46}" width="${s * 0.07}" height="${s * 0.24}" rx="${s * 0.015}" fill="${fg2}"/>
  <rect x="${size * 0.48}" y="${size * 0.5}" width="${s * 0.07}" height="${s * 0.2}" rx="${s * 0.015}" fill="${fg}"/>
  <rect x="${size * 0.66}" y="${size * 0.58}" width="${s * 0.04}" height="${s * 0.06}" rx="${s * 0.01}" fill="${fg3}"/>
  <rect x="${size * 0.71}" y="${size * 0.54}" width="${s * 0.04}" height="${s * 0.1}" rx="${s * 0.01}" fill="${fg2}"/>
  <rect x="${size * 0.76}" y="${size * 0.48}" width="${s * 0.04}" height="${s * 0.14}" rx="${s * 0.01}" fill="${fg}"/>
  <circle cx="${size * 0.72}" cy="${size * 0.42}" r="${s * 0.045}" fill="${fg}"/>
</svg>`;
}

function splashTextSvg() {
  return `
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="400" viewBox="0 0 1024 400">
  <text x="512" y="80" text-anchor="middle" fill="${MINT}" font-family="system-ui, Segoe UI, sans-serif" font-size="52" font-weight="800" letter-spacing="3">TRADE NEXUS AI</text>
  <text x="512" y="128" text-anchor="middle" fill="#8a968f" font-family="system-ui, Segoe UI, sans-serif" font-size="30" font-weight="600">TradeAI Pro</text>
</svg>`;
}

async function main() {
  const sharp = (await import('sharp')).default;
  mkdirSync(outDir, { recursive: true });

  const iconSvg = logoMarkSvg(1024);
  await sharp(Buffer.from(iconSvg)).png().toFile(path.join(outDir, 'icon.png'));
  await sharp(Buffer.from(iconSvg)).png().toFile(path.join(outDir, 'android-icon-foreground.png'));

  const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${BG}"/></svg>`;
  await sharp(Buffer.from(bgSvg)).png().toFile(path.join(outDir, 'android-icon-background.png'));

  const monoSvg = logoMarkSvg(1024, { monochrome: true });
  await sharp(Buffer.from(monoSvg)).png().toFile(path.join(outDir, 'android-icon-monochrome.png'));

  const logo280 = await sharp(Buffer.from(iconSvg)).resize(280, 280).png().toBuffer();
  const textLayer = await sharp(Buffer.from(splashTextSvg())).png().toBuffer();
  await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: { r: 16, g: 20, b: 19, alpha: 1 } },
  })
    .composite([
      { input: logo280, top: 200, left: 372 },
      { input: textLayer, top: 500, left: 0 },
    ])
    .png()
    .toFile(path.join(outDir, 'splash-icon.png'));
  await sharp(Buffer.from(iconSvg)).resize(48, 48).png().toFile(path.join(outDir, 'favicon.png'));

  console.log('Brand assets written to assets/images/');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});