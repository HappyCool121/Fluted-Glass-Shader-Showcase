#!/usr/bin/env node
/**
 * Deterministic visual verification script for all 8 fluted shader banners.
 * Uses the pre-installed `playwright-cli` headless Chromium binary to capture
 * 1920x540 per-banner screenshots at t=0 and t=4.0 into `.playwright-cli/`.
 *
 * Usage:
 *   node scripts/verify.mjs [baseUrl] [roundTag]
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const BASE_URL = process.argv[2] || 'http://localhost:3000';
const ROUND_TAG = process.argv[3] || 'verify';
const OUT_DIR = '.playwright-cli';
const THEMES = [
  'cyber_violet',
  'rose_pearl',
  'solar_peach',
  'mint_sky',
  'sunset_orchid',
  'cobalt_glacier',
  'matcha_lime',
  'lagoon_iris',
];

function runCli(args) {
  return execFileSync('playwright-cli', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

fs.mkdirSync(OUT_DIR, { recursive: true });

try {
  // Open deterministic t=0 frame in clean full-width layout
  runCli(['open', '--browser=chromium', `${BASE_URL}/?t=0&clean=1`]);
  runCli(['resize', '1960', '1100']);

  // Capture each banner container at 1920x540 at t=0 and t=4.0
  const captureCode = `async (page) => {
    await page.setViewportSize({ width: 1960, height: 1100 });
    await page.addStyleTag({
      content: '.showcase { max-width: 1920px !important; padding: 0 !important; gap: 20px !important; } .banner-frame { width: 1920px !important; height: 540px !important; aspect-ratio: auto !important; border-radius: 0 !important; }'
    });
    await page.waitForTimeout(250);
    const themes = ${JSON.stringify(THEMES)};
    const outDir = ${JSON.stringify(OUT_DIR)};
    const tag = ${JSON.stringify(ROUND_TAG)};

    for (const t of [0, 4.0]) {
      await page.evaluate((timeVal) => window.__flutedShowcase?.setTime(timeVal), t);
      await page.waitForTimeout(200);
      const suffix = t === 0 ? '' : '_t4';
      for (const id of themes) {
        const el = page.getByTestId('banner-' + id);
        await el.scrollIntoViewIfNeeded();
        await page.waitForTimeout(120);
        await el.screenshot({ path: outDir + '/' + tag + '_' + id + suffix + '.png' });
      }
    }
  }`;

  runCli(['run-code', captureCode]);
  console.log(`Captured verification screenshots in ${path.resolve(OUT_DIR)} with prefix "${ROUND_TAG}_".`);
} finally {
  try {
    runCli(['close']);
  } catch {
    // Session already closed
  }
}
