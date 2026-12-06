#!/usr/bin/env node
/**
 * Headless CLI Asset Renderer for Fluted Glass Shader Showcase.
 * Renders exact-resolution PNG/JPEG stills and True Mathematical Seamless Loop
 * MP4 (H.264) / WebM (VP9) videos straight from the terminal using playwright-core + ffmpeg.
 *
 * Examples:
 *   bun run render-asset -- --list-presets
 *   bun run render-asset -- --preset rose_pearl --size vert_1080p --format png --out ./mobile-bg.png
 *   bun run render-asset -- --preset cyber_violet --size fhd_1080p --format mp4 --duration 6 --fps 30 --loop --out ./hero.mp4
 *   bun run render-asset -- --recipe ./my-studio-recipe.json --width 1200 --height 630 --out ./og.png
 */

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const CATALOG_PATH = path.join(ROOT_DIR, 'catalog', 'presets.json');

function loadCatalog() {
  if (!existsSync(CATALOG_PATH)) {
    throw new Error(`Missing ${CATALOG_PATH}. Run "bun run catalog" first.`);
  }
  return JSON.parse(readFileSync(CATALOG_PATH, 'utf8'));
}

function printHelp() {
  console.log(`
Fluted Glass Headless CLI Asset Renderer

Usage:
  bun run render-asset -- [options]

Discovery:
  --list-presets              List all 12 curated presets & 16 resolution shortcuts
  --json                      Output --list-presets as machine-readable JSON

Design Selection:
  --preset <id>               Curated preset ID (default: cyber_violet)
  --recipe <path>             Path to a Studio "Copy JSON" recipe file
  --pattern <id>              Override color wave pattern (e.g. aurora_mesh, liquid_marble)
  --glass-pattern <id>        Override glass geometry (c_curve, s_curve, straight, chevron, waffle_grid, concentric_ripples)
  --glass-type <id>           Override glass optics (reeded_convex, concave_fluted, faceted_prism, soft_pillow)
  --colors <hex1,hex2,...>    Override 2-8 comma-separated hex color stops
  --highlight <hex>           Override specular highlight hex
  --refraction <0..4>         Override refraction strength
  --frost <0..2.5>            Override frost blur amount
  --flute-count <6..22>       Override visible rib count
  --angle <-45..45>           Override flute slant angle in degrees
  --curvature <0..0.45>       Override sweep bend / wave amplitude
  --speed <0.25..2.0>         Override wave speed multiplier
  --layer <mode>              combined (default) | wave_only | glass_only

Output Format & Sizing:
  --size <preset-id>          Resolution shortcut (e.g. fhd_1080p, vert_1080p, hero_banner, uhd_4k)
  --width <px>                Custom output width (256..3840)
  --height <px>               Custom output height (256..3840)
  --format <fmt>              png | jpeg | mp4 | webm (auto-inferred from --out extension)
  --out <path>                Output file path (required unless --list-presets)
  --time <sec>                Capture timestamp in seconds for PNG/JPEG stills (default: 1.5)
  --quality <1..100>          JPEG quality (default: 92)
  --duration <sec>            Video duration in seconds (default: 6)
  --fps <num>                 Video frame rate (default: 30)
  --loop / --no-loop          True mathematical seamless loop for video (default: --loop)
  --crf <num>                 ffmpeg CRF quality (default: 18 for mp4, 24 for webm)

Runtime:
  --chrome <path>             Explicit path to Chrome/Chromium executable
  --quiet                     Suppress progress logs
  -h, --help                  Show this help message
`.trim());
}

function parseArgs(argv) {
  const args = {
    help: false,
    listPresets: false,
    json: false,
    preset: null,
    recipe: null,
    pattern: null,
    glassPattern: null,
    glassType: null,
    colors: null,
    highlight: null,
    refraction: null,
    frost: null,
    fluteCount: null,
    angle: null,
    curvature: null,
    speed: null,
    layer: 'combined',
    size: null,
    width: null,
    height: null,
    format: null,
    out: null,
    time: 1.5,
    quality: 92,
    duration: 6,
    fps: 30,
    loop: true,
    crf: null,
    chrome: null,
    quiet: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${token}`);
      i += 1;
      return argv[i];
    };

    switch (token) {
      case '-h':
      case '--help':
        args.help = true;
        break;
      case '--list-presets':
        args.listPresets = true;
        break;
      case '--json':
        args.json = true;
        break;
      case '--preset':
        args.preset = next();
        break;
      case '--recipe':
        args.recipe = next();
        break;
      case '--pattern':
        args.pattern = next();
        break;
      case '--glass-pattern':
        args.glassPattern = next();
        break;
      case '--glass-type':
        args.glassType = next();
        break;
      case '--colors':
        args.colors = next()
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        break;
      case '--highlight':
        args.highlight = next();
        break;
      case '--refraction':
        args.refraction = Number(next());
        break;
      case '--frost':
        args.frost = Number(next());
        break;
      case '--flute-count':
        args.fluteCount = Number(next());
        break;
      case '--angle':
        args.angle = Number(next());
        break;
      case '--curvature':
        args.curvature = Number(next());
        break;
      case '--speed':
        args.speed = Number(next());
        break;
      case '--layer':
        args.layer = next();
        break;
      case '--size':
        args.size = next();
        break;
      case '--width':
        args.width = Number(next());
        break;
      case '--height':
        args.height = Number(next());
        break;
      case '--format':
        args.format = next().toLowerCase();
        break;
      case '--out':
        args.out = next();
        break;
      case '--time':
        args.time = Number(next());
        break;
      case '--quality':
        args.quality = Number(next());
        break;
      case '--duration':
        args.duration = Number(next());
        break;
      case '--fps':
        args.fps = Number(next());
        break;
      case '--loop':
        args.loop = true;
        break;
      case '--no-loop':
        args.loop = false;
        break;
      case '--crf':
        args.crf = Number(next());
        break;
      case '--chrome':
        args.chrome = next();
        break;
      case '--quiet':
        args.quiet = true;
        break;
      default:
        throw new Error(`Unknown option: ${token}. Run with --help for usage.`);
    }
  }

  return args;
}

function findPlaywrightCachedChrome() {
  const roots = [
    path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright'),
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright'),
  ];

  for (const cacheRoot of roots) {
    if (!existsSync(cacheRoot)) continue;
    let entries;
    try {
      entries = readdirSync(cacheRoot).filter((d) => d.startsWith('chromium-')).sort().reverse();
    } catch {
      continue;
    }
    for (const dir of entries) {
      const base = path.join(cacheRoot, dir);
      const candidates = [
        path.join(base, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
        path.join(base, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
        path.join(base, 'chrome-linux', 'chrome'),
        path.join(base, 'chrome-win', 'chrome.exe'),
      ];
      for (const candidate of candidates) {
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

function resolveChromeExecutable(explicitPath) {
  const candidates = [
    explicitPath,
    process.env.CHROME_PATH,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    // macOS
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    // Linux
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    // Windows
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    findPlaywrightCachedChrome(),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }

  try {
    const pwDefault = chromium.executablePath();
    if (pwDefault && existsSync(pwDefault)) return pwDefault;
  } catch {
    // Ignore
  }

  throw new Error(
    'Could not find a local Chrome or Chromium binary. Install Chrome, pass --chrome <path>, or set CHROME_PATH.',
  );
}

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4173;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHttpReady(url, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Server not listening yet
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Timed out waiting for local Vite render server at ${url}`);
}

function startEphemeralViteServer(port) {
  const viteBin = path.join(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!existsSync(viteBin)) {
    throw new Error(`Vite binary not found at ${viteBin}. Run "bun install" first.`);
  }
  const child = spawn(
    process.execPath,
    [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: ROOT_DIR,
      env: { ...process.env, DISABLE_HMR: 'true' },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  return child;
}

function inferFormat(explicitFormat, outPath) {
  if (explicitFormat) {
    const norm = explicitFormat === 'jpg' ? 'jpeg' : explicitFormat;
    if (!['png', 'jpeg', 'mp4', 'webm'].includes(norm)) {
      throw new Error(`Unsupported --format "${explicitFormat}". Use png, jpeg, mp4, or webm.`);
    }
    return norm;
  }
  const ext = path.extname(outPath || '').toLowerCase().replace(/^\./, '');
  if (ext === 'jpg' || ext === 'jpeg') return 'jpeg';
  if (ext === 'mp4' || ext === 'm4v') return 'mp4';
  if (ext === 'webm') return 'webm';
  return 'png';
}

function resolveDimensions(args, catalog, isVideo) {
  let width = 1920;
  let height = 1080;

  if (args.size) {
    const match = catalog.exportResolutionPresets.find((p) => p.id === args.size);
    if (!match) {
      const available = catalog.exportResolutionPresets.map((p) => p.id).join(', ');
      throw new Error(`Unknown --size "${args.size}". Available: ${available}`);
    }
    width = match.width;
    height = match.height;
  }

  if (Number.isFinite(args.width) && args.width > 0) width = Math.round(args.width);
  if (Number.isFinite(args.height) && args.height > 0) height = Math.round(args.height);

  width = Math.max(256, Math.min(3840, width));
  height = Math.max(256, Math.min(3840, height));

  if (isVideo) {
    width = Math.max(256, width - (width % 2));
    height = Math.max(256, height - (height % 2));
  }

  return { width, height };
}

function buildSurfaceOptions(args, catalog) {
  const opts = {
    renderMode: ['combined', 'wave_only', 'glass_only'].includes(args.layer) ? args.layer : 'combined',
  };

  if (args.recipe) {
    const recipePath = path.resolve(process.cwd(), args.recipe);
    if (!existsSync(recipePath)) {
      throw new Error(`Recipe file not found: ${recipePath}`);
    }
    opts.recipe = JSON.parse(readFileSync(recipePath, 'utf8'));
  }

  if (args.preset) {
    const exists = catalog.presets.some((p) => p.id === args.preset);
    if (!exists) {
      const available = catalog.presets.map((p) => p.id).join(', ');
      throw new Error(`Unknown --preset "${args.preset}". Available: ${available}`);
    }
    opts.preset = args.preset;
  } else if (!opts.recipe) {
    opts.preset = 'cyber_violet';
  }

  if (args.pattern) opts.pattern = args.pattern;
  if (args.glassPattern) opts.glassPattern = args.glassPattern;
  if (args.glassType) opts.glassType = args.glassType;
  if (args.colors && args.colors.length >= 2) opts.colors = args.colors;
  if (args.highlight) opts.highlight = args.highlight;
  if (Number.isFinite(args.refraction)) opts.refraction = args.refraction;
  if (Number.isFinite(args.frost)) opts.frost = args.frost;
  if (Number.isFinite(args.fluteCount)) opts.fluteCount = args.fluteCount;
  if (Number.isFinite(args.angle)) opts.angleDeg = args.angle;
  if (Number.isFinite(args.curvature)) opts.curvature = args.curvature;
  if (Number.isFinite(args.speed)) opts.speed = args.speed;

  return opts;
}

function printPresetsList(catalog, asJson) {
  if (asJson) {
    console.log(
      JSON.stringify(
        {
          presets: catalog.presets.map((p) => ({
            id: p.id,
            name: p.name,
            subtitle: p.subtitle,
            pattern: p.pattern,
            glassPattern: p.glassPattern,
            glassType: p.glassType,
            moods: p.moods,
            recommendedFor: p.recommendedFor,
          })),
          sizes: catalog.exportResolutionPresets,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log('Curated Presets (12):');
  for (const p of catalog.presets) {
    console.log(
      `  ${p.id.padEnd(16)} ${p.name.padEnd(16)} [${p.pattern} · ${p.glassPattern} / ${p.glassType}]`,
    );
  }
  console.log('\nResolution Presets (16):');
  for (const s of catalog.exportResolutionPresets) {
    console.log(`  ${s.id.padEnd(16)} ${String(s.width).padStart(4)}×${String(s.height).padEnd(4)}  ${s.label} (${s.category})`);
  }
}

async function run() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const catalog = loadCatalog();
  if (args.listPresets) {
    printPresetsList(catalog, args.json);
    return;
  }

  if (!args.out) {
    throw new Error('Missing required --out <path> argument. Run with --help for usage.');
  }

  const outPath = path.resolve(process.cwd(), args.out);
  mkdirSync(path.dirname(outPath), { recursive: true });

  const format = inferFormat(args.format, outPath);
  const isVideo = format === 'mp4' || format === 'webm';
  const { width, height } = resolveDimensions(args, catalog, isVideo);
  const surfaceOptions = buildSurfaceOptions(args, catalog);

  const durationSec = Math.max(0.5, Math.min(60, Number(args.duration) || 6));
  const fps = Math.max(12, Math.min(60, Math.round(Number(args.fps) || 30)));
  const crf = Number.isFinite(args.crf) ? args.crf : format === 'mp4' ? 18 : 24;

  if (isVideo) {
    surfaceOptions.seamlessLoop = Boolean(args.loop);
    surfaceOptions.loopDuration = durationSec;
    surfaceOptions.initialTime = 0;
  } else {
    surfaceOptions.seamlessLoop = false;
    surfaceOptions.initialTime = Number.isFinite(args.time) ? args.time : 1.5;
  }

  const chromePath = resolveChromeExecutable(args.chrome);
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const log = (...msg) => {
    if (!args.quiet) console.error(...msg);
  };

  log(`Starting render server on ${baseUrl}…`);
  const viteProc = startEphemeralViteServer(port);
  let browser = null;

  const cleanup = async () => {
    if (browser) {
      try {
        await browser.close();
      } catch {
        // Ignore
      }
      browser = null;
    }
    if (viteProc && !viteProc.killed) {
      viteProc.kill('SIGTERM');
    }
  };

  process.once('SIGINT', async () => {
    await cleanup();
    process.exit(130);
  });
  process.once('SIGTERM', async () => {
    await cleanup();
    process.exit(143);
  });

  try {
    await waitForHttpReady(`${baseUrl}/render.html`);

    browser = await chromium.launch({
      executablePath: chromePath,
      headless: true,
      args: [
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--enable-unsafe-swiftshader',
        '--hide-scrollbars',
        '--mute-audio',
      ],
    });

    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(`${baseUrl}/render.html`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__flutedRenderReady), null, { timeout: 15000 });

    await page.evaluate((opts) => window.__flutedRender.configure(opts), surfaceOptions);

    if (!isVideo) {
      await page.evaluate((t) => window.__flutedRender.setTime(t), surfaceOptions.initialTime);
      await page.screenshot({
        path: outPath,
        type: format,
        ...(format === 'jpeg' ? { quality: Math.max(1, Math.min(100, Math.round(args.quality))) } : {}),
        animations: 'disabled',
      });

      if (pageErrors.length) {
        throw new Error(`Page error during render: ${pageErrors.join('; ')}`);
      }
      log(`Rendered ${format.toUpperCase()} (${width}×${height}) → ${outPath}`);
      return;
    }

    // Video mode: pipe PNG frames directly into ffmpeg stdin (zero temp files)
    const totalFrames = Math.max(1, Math.round(durationSec * fps));
    log(
      `Rendering ${totalFrames} frames (${width}×${height} @ ${fps}fps, ${durationSec}s, ${args.loop ? 'seamless loop' : 'linear'}) → ${outPath}`,
    );

    const ffmpegArgs =
      format === 'mp4'
        ? [
            '-y',
            '-loglevel',
            'error',
            '-f',
            'image2pipe',
            '-vcodec',
            'png',
            '-framerate',
            String(fps),
            '-i',
            'pipe:0',
            '-c:v',
            'libx264',
            '-preset',
            'medium',
            '-crf',
            String(crf),
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart',
            '-an',
            outPath,
          ]
        : [
            '-y',
            '-loglevel',
            'error',
            '-f',
            'image2pipe',
            '-vcodec',
            'png',
            '-framerate',
            String(fps),
            '-i',
            'pipe:0',
            '-c:v',
            'libvpx-vp9',
            '-b:v',
            '0',
            '-crf',
            String(crf),
            '-pix_fmt',
            'yuv420p',
            '-an',
            outPath,
          ];

    const ffmpeg = spawn('ffmpeg', ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
    let ffmpegErr = '';
    ffmpeg.stderr.on('data', (chunk) => {
      ffmpegErr += chunk.toString();
    });

    const ffmpegExitPromise = new Promise((resolve, reject) => {
      ffmpeg.on('error', (err) => {
        reject(new Error(`Failed to launch ffmpeg (${err.message}). Ensure ffmpeg is installed and on PATH.`));
      });
      ffmpeg.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with code ${code}: ${ffmpegErr.trim()}`));
      });
    });

    for (let frame = 0; frame < totalFrames; frame += 1) {
      const sec = frame / fps;
      await page.evaluate((t) => window.__flutedRender.setTime(t), sec);
      const pngBuffer = await page.screenshot({ type: 'png', animations: 'disabled' });

      if (!ffmpeg.stdin.write(pngBuffer)) {
        await once(ffmpeg.stdin, 'drain');
      }

      if (!args.quiet && ((frame + 1) % Math.max(1, Math.floor(totalFrames / 5)) === 0 || frame + 1 === totalFrames)) {
        const pct = Math.round(((frame + 1) / totalFrames) * 100);
        log(`  [${pct}%] frame ${frame + 1}/${totalFrames}`);
      }
    }

    ffmpeg.stdin.end();
    await ffmpegExitPromise;

    if (pageErrors.length) {
      throw new Error(`Page error during render: ${pageErrors.join('; ')}`);
    }
    log(`Encoded ${format.toUpperCase()} (${width}×${height}, ${durationSec}s @ ${fps}fps) → ${outPath}`);
  } finally {
    await cleanup();
  }
}

run().catch((err) => {
  console.error(`render-asset error: ${err.message}`);
  process.exit(1);
});
