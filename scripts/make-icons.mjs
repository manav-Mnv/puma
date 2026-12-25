// Draws every app icon from the "E" badge in src/lib/design/badge.ts, so the icon,
// the loading screen and the website can never drift apart. No image editor needed.
//   node scripts/make-icons.mjs      (E2E_CHANNEL=msedge to use the installed Edge)
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';

import { badgeSvg, WORDMARK } from '../src/lib/design/badge.ts';

const YELLOW = '#FFD60A';
const mark = WORDMARK[1];
const font = readFileSync('node_modules/@expo-google-fonts/rubik/900Black/Rubik_900Black.ttf').toString('base64');

const browser = await chromium.launch({ channel: process.env.E2E_CHANNEL });
const page = await browser.newPage();

async function png(path, size, scale, { back = 'transparent', badge = mark } = {}) {
  const width = Math.round(size * scale);
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>@font-face{font-family:Rubik;font-weight:900;src:url(data:font/ttf;base64,${font})}
     body{margin:0;height:100vh;display:grid;place-items:center;background:${back}}svg{display:block}</style>
     ${scale ? badgeSvg(badge, `width="${width}" height="${width}"`) : ''}`
  );
  await page.evaluate(() => document.fonts.load('900 20px Rubik', 'E'));
  await page.screenshot({ path, omitBackground: true });
}

await png('assets/images/icon.png', 1024, 0.8, { back: YELLOW });
await png('assets/images/splash-icon.png', 576, 1);
await png('assets/images/favicon.png', 72, 1);
await png('public/icon-512.png', 512, 0.72, { back: YELLOW });
// Android crops adaptive icons to the middle 66%.
await png('assets/images/android-icon-foreground.png', 432, 0.58);
await png('assets/images/android-icon-background.png', 432, 0, { back: YELLOW });
// Android tints this one itself, so the letter has to be a hole: white badge only.
await png('assets/images/android-icon-monochrome.png', 432, 0.58, { badge: { shape: 'burst', fill: '#FFFFFE', ink: '#FFFFFE' } });
await browser.close();
console.log('Icons written.');
