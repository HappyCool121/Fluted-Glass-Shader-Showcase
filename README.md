# Fluted Glass Shader Showcase — Agent-Ready Toolkit

An interactive **Three.js + custom two-pass GLSL** fluted glass showcase, studio workbench, drop-in web embed library, and headless CLI video/image renderer—built for both human designers and AI coding agents generating **landing pages** (React / Next.js, Tailwind, HTML, Astro) and **mobile app screens** (React Native / Expo, SwiftUI, Flutter).

**Live Demo:** https://happycool121.github.io/Fluted-Glass-Shader-Showcase/

### What's Included in This Edition
- **Agent-First Discovery & Reusable Skill**: Root [`AGENTS.md`](./AGENTS.md), [`CLAUDE.md`](./CLAUDE.md), and [`.agents/skills/fluted-glass-ui/SKILL.md`](./.agents/skills/fluted-glass-ui/SKILL.md) give coding agents instant access to the shader architecture, minimal 5-file extraction footprint, GLSL uniform specs, and art-direction/contrast guidelines.
- **Machine-Readable Catalog (`catalog/presets.json`)**: Structured JSON index of all 12 curated presets (with mood tags, landing/mobile pairings, WCAG-friendly scrims, SSR fallback gradients, and Studio recipes), 8 wave patterns, 6 glass geometries, 4 glass types, and 16 export resolutions.
- **Standalone Drop-In Embed API (`createFlutedSurface`)**: Self-contained WebGL surface wrapper (`src/embed.js`, `src/index.js`, `src/index.d.ts`) that mounts cleanly inside any container with React StrictMode safety, `IntersectionObserver` offscreen pause, `prefers-reduced-motion`, and direct Studio `Copy JSON` recipe support.
- **Headless CLI Asset Renderer (`bun run render-asset`)**: Generate exact-resolution PNG/JPEG stills and bit-for-bit seamless looping H.264 MP4 / VP9 WebM backgrounds (including 9:16 mobile onboarding loops and 4K heroes) straight from the terminal.
- **Stack Integration Recipes (`docs/recipes/`)**: Copy-ready production guides for **React / Next.js + Tailwind**, **Vanilla HTML / Astro**, and **Mobile App Screens (Expo, SwiftUI, Flutter)**.

---

## Highlights

- **Two-Page Showcase & Studio Architecture**
  - **Main Showcase (`#/`)**: Editorial bento gallery of 8 curated presets spanning 100% of all 8 color wave patterns, 6 glass geometries, and 4 glass optical cross-sections, rendered on a single GPU-direct native Retina (`2×` DPR) WebGL scissor canvas with hover captions and live Saved Creations.
  - **Studio Workbench (`#/studio`)**: Full real-time optical composer with 3-stage output (`Color Wave`, `Glass Optics`, `Combined Output` on desktop; viewport-locked single stage toggle + bottom controls on vertical/mobile screens), custom **Video & Image Backdrop uploads**, **2–8 dynamic color stops**, `Copy JSON` recipes, and an offline **Export Video / Image Modal** (WebCodecs H.264 MP4, VP9 WebM, PNG, JPEG across 16 resolution presets up to 4K UHD with True Mathematical Seamless Looping).
- **24 Architectural Glass Combinations**
  - **6 Glass Patterns**: `C-Curve`, `S-Curve`, `Straight`, `Chevron`, `Waffle Grid`, `Concentric`
  - **4 Glass Types**: `Reeded Convex`, `Concave Fluted`, `Faceted Prism`, `Soft Pillow`
- **8 Procedural Animated Color Patterns** (each with 4 independent `Tune` sliders + exact periodic seamless loop math)
  - `Silk Waves`, `Aurora Mesh`, `Liquid Marble`, `Prismatic Stripes`, `Radial Bloom`, `Solar Caustics`, `Spiral Vortex`, `Chromatic Dunes`
- **Agent-Ready Toolkit for Landing Pages & Mobile Screens**
  - **Drop-In Embed API**: `createFlutedSurface(containerEl, options)` (`src/embed.js` / `src/index.js` / `src/index.d.ts`) — React StrictMode safe, SSR fallback friendly, offscreen auto-pause, `prefers-reduced-motion` aware.
  - **Machine-Readable Catalog**: [`catalog/presets.json`](./catalog/presets.json) — all 12 presets (with mood tags, recommended landing/mobile use cases, scrim CSS, fallback gradients, and copy-ready recipes), 8 wave patterns, 6 glass geometries, 4 glass types, and 16 export sizes.
  - **Headless CLI Renderer**: `bun run render-asset` — generate PNG/JPEG stills and seamless looping H.264 MP4 / VP9 WebM videos straight from the terminal.

---

## Quick Start

```bash
bun install
bun run dev
```

Open http://localhost:3000/ in your browser.

---

## Drop-In Web Embed API

```ts
import { createFlutedSurface } from './src/index.js';

const surface = createFlutedSurface(document.getElementById('hero')!, {
  preset: 'cyber_violet', // or pass `recipe: studioCopiedJson` or custom `colors: [...]`
  speed: 0.42,
  pauseWhenOffscreen: true,
  respectReducedMotion: true,
});

// Later, on unmount:
surface.dispose();
```

---

## Headless CLI Asset Renderer

Requires a local Chrome/Chromium installation and `ffmpeg` on `PATH` (for MP4/WebM):

```bash
# Inspect all 12 curated presets and 16 resolution shortcuts
bun run render-asset -- --list-presets

# Render a 9:16 seamless looping MP4 for mobile app onboarding
bun run render-asset -- --preset rose_pearl --size vert_1080p --format mp4 --duration 6 --fps 30 --loop --out ./mobile-bg.mp4

# Render a crisp OG / hero poster still
bun run render-asset -- --preset cyber_violet --size og_card --format png --time 1.6 --out ./og-card.png
```

---

## Agent & Developer Documentation

- **[`AGENTS.md`](./AGENTS.md)** — Complete agent guide, minimal file extraction footprint, GLSL uniform reference, art-direction pairing matrix, and performance rules (with [`CLAUDE.md`](./CLAUDE.md) pointer).
- **[`.agents/skills/fluted-glass-ui/SKILL.md`](./.agents/skills/fluted-glass-ui/SKILL.md)** — Reusable agent skill for generating landing pages & mobile app screens.
- **[`catalog/presets.json`](./catalog/presets.json)** — Machine-readable catalog of all presets, patterns, glass profiles, and export sizes.
- **Integration Recipes**:
  - [React / Next.js + Tailwind (`docs/recipes/react-nextjs.md`)](./docs/recipes/react-nextjs.md)
  - [Vanilla HTML / Astro (`docs/recipes/landing-page-html.md`)](./docs/recipes/landing-page-html.md)
  - [Mobile App Screens — Expo, SwiftUI, Flutter (`docs/recipes/mobile-screens.md`)](./docs/recipes/mobile-screens.md)

---

## Scripts

```bash
bun run dev           # Start local Vite dev server on port 3000
bun run catalog       # Regenerate catalog/presets.json from source registries
bun run render-asset  # Render PNG/JPEG/MP4/WebM headlessly via Chrome + ffmpeg
bun run test          # Run unit tests (src/bannerMath.test.ts)
bun run lint          # Type-check with TypeScript (tsc --noEmit)
bun run build         # Build production bundle into dist/
```
