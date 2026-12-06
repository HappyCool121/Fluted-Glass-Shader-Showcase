# Fluted Glass Shader Showcase — Agent Guide (`AGENTS.md`)

This repository is an **agent-ready visual toolkit** for building high-craft **landing pages** (React / Next.js, Tailwind, Vanilla HTML) and **mobile app screens** (React Native / Expo, SwiftUI, Flutter, Mobile Web) featuring real-time Two-Pass Optical Fluted Glass shaders, curated studio palettes, and pre-rendered seamless looping video/image assets.

## Quick Start for Agents

| What you need | Where to look / what to run |
|---|---|
| Machine-readable index of all 12 presets, 8 wave patterns, 6 glass geometries, 4 glass types, 16 export sizes, mood tags, and SSR CSS fallbacks | [`catalog/presets.json`](./catalog/presets.json) |
| Step-by-step design & build workflow for landing pages & mobile screens | [`.agents/skills/fluted-glass-ui/SKILL.md`](./.agents/skills/fluted-glass-ui/SKILL.md) |
| Drop-in standalone WebGL embed API (React/Next.js/HTML safe) | [`src/embed.js`](./src/embed.js) / [`src/index.js`](./src/index.js) / [`src/index.d.ts`](./src/index.d.ts) |
| Production React / Next.js App Router + Tailwind recipe | [`docs/recipes/react-nextjs.md`](./docs/recipes/react-nextjs.md) |
| Zero-framework HTML / Astro / static landing page recipe | [`docs/recipes/landing-page-html.md`](./docs/recipes/landing-page-html.md) |
| Mobile app screens (React Native / Expo, SwiftUI, Flutter, Mobile Web) | [`docs/recipes/mobile-screens.md`](./docs/recipes/mobile-screens.md) |
| Render PNG / JPEG / Seamless Looping MP4 / WebM from CLI | `bun run render-asset -- --help` |

---

## Repository Map & Minimal Extraction Footprint

### Core Library Files (Extract these into another web repo)

To reuse the live WebGL fluted glass surface in another project (only external dependency: `three`), copy these **5 files**:

1. `src/flutedShader.js` — Vertex shader + Pass 1 procedural wave shader + Pass 1 custom media shader + Pass 2 optical fluted glass shader.
2. `src/themes.js` — Shared geometry constants, 12 curated presets (`THEMES`), 8 wave patterns (`PATTERNS`), 6 glass patterns (`GLASS_PATTERNS`), 4 glass types (`GLASS_TYPES`), `hexToSrgbTuple`.
3. `src/bannerMath.ts` — Pure math & clamping helpers (`clampGlassSettings`, `deriveMultiColorPalette`, `resolvePresetConfig`, `fluteCountToFreq`, `computeEffectiveAspect`, `EXPORT_RESOLUTION_PRESETS`).
4. `src/glassTestBackdrop.js` — Optional (only needed if you use `renderMode: 'glass_only'`).
5. `src/embed.js` (+ `src/index.js` and `src/index.d.ts`) — Self-contained `createFlutedSurface(containerEl, options)` wrapper.

> **Do NOT copy `src/FlutedBanner.js` into external landing pages.** `FlutedBanner.js` is the Showcase/Studio app's global `position: fixed` full-viewport scissor canvas. Always use `createFlutedSurface()` from `src/embed.js` (or `src/index.js`) for external apps—it mounts strictly inside `containerEl`, supports React StrictMode, and cleans up completely on `.dispose()`.

### App, Catalog & Tooling Files

- `index.html`, `src/main.js`, `src/styles.css` — Interactive two-page Showcase (`#/`) & Studio Workbench (`#/studio`) app.
- `src/mediaBackdrop.js` — Custom video/image upload manager for Studio.
- `src/videoExporter.js` — Browser WebCodecs offline MP4/WebM/PNG/JPEG exporter.
- `catalog/presets.json` — Generated machine-readable catalog (rebuild with `bun run catalog`).
- `scripts/build-catalog.mjs` — Synchronizes `catalog/presets.json` from `src/themes.js` and `src/bannerMath.ts`.
- `render.html` + `scripts/render-asset.mjs` — Headless CLI PNG/JPEG/MP4/WebM renderer (`playwright-core` + `ffmpeg`).

---

## Drop-In Embed API (`createFlutedSurface`)

```ts
import { createFlutedSurface } from './src/index.js';

const surface = createFlutedSurface(containerElement, {
  preset: 'cyber_violet',        // Any of the 12 IDs in catalog/presets.json
  speed: 0.45,                   // Calm editorial drift for landing heroes (0.25..2.0)
  maxDpr: 2,                     // Native Retina sharpness, capped at 2x
  pauseWhenOffscreen: true,      // Auto-pauses rAF via IntersectionObserver
  respectReducedMotion: true,    // Respects OS prefers-reduced-motion
});

// Live updates (partial overrides, preset switch, or Studio "Copy JSON" recipe)
surface.update({ glassType: 'faceted_prism', refraction: 2.1 });
surface.update({ recipe: studioCopiedJson });

// Deterministic frame control & snapshots
surface.pause();
surface.setTime(2.5);
const pngDataUrl = surface.captureDataUrl('image/png');

// Clean React StrictMode unmount
surface.dispose();
```

### Studio `Copy JSON` Recipe Schema

Any JSON exported by the Studio Workbench's **Copy JSON** button (or `presets[i].recipe` in `catalog/presets.json`) can be passed directly to `createFlutedSurface(el, { recipe })` or `bun run render-asset -- --recipe ./recipe.json`:

```json
{
  "colorWave": {
    "preset": "rose_pearl",
    "pattern": "aurora_mesh",
    "patternParams": {
      "blobSpread": 0.92,
      "meshWarp": 1.3,
      "orbitReach": 1.25,
      "auroraMist": 1.25
    },
    "waveWhite": 0.8,
    "speed": 1.0,
    "colors": ["#9A88FA", "#F46FA4", "#F6D2EC"],
    "highlight": "#FFF9FC"
  },
  "glassOptics": {
    "glassPattern": "s_curve",
    "glassType": "soft_pillow",
    "patternShape": 1.15,
    "refraction": 1.75,
    "ribCurve": 1.25,
    "divisionStrength": 0.95,
    "fluteCount": 10,
    "angleDeg": 14.0,
    "curvature": 0.24,
    "highlightStrength": 1.1,
    "frost": 1.0
  }
}
```

---

## Headless CLI Asset Renderer (`bun run render-asset`)

Generate exact-resolution stills and **bit-for-bit seamless looping** H.264 MP4 / VP9 WebM videos straight from the terminal (zero temp files, pipes PNG frames directly into `ffmpeg`):

```bash
# List all 12 curated presets and 16 export resolution shortcuts (add --json for JSON output)
bun run render-asset -- --list-presets --json

# Mobile app onboarding / splash screen background (9:16 1080x1920 seamless 6s loop)
bun run render-asset -- --preset rose_pearl --size vert_1080p --format mp4 --duration 6 --fps 30 --loop --out ./assets/onboarding-bg.mp4

# High-resolution static poster / OG card / fallback image
bun run render-asset -- --preset cyber_violet --size og_card --format png --time 1.8 --out ./public/og-hero.png

# Custom brand colors + custom glass optics on a 1920x1080 hero loop
bun run render-asset -- --preset cobalt_glacier --colors "#1E3A8A,#3B82F6,#93C5FD" --glass-pattern straight --glass-type faceted_prism --size fhd_1080p --duration 8 --fps 30 --loop --out ./public/hero-loop.mp4

# Render from a Studio "Copy JSON" recipe file
bun run render-asset -- --recipe ./design-recipe.json --width 1170 --height 2532 --format png --out ./ios-splash.png
```

---

## Visual Art-Direction Pairing Guide

Choose presets by product mood and surface role (full metadata in [`catalog/presets.json`](./catalog/presets.json)):

| Use Case | Recommended Preset(s) | Glass Profile | Suggested Speed | Text Treatment |
|---|---|---|---|---|
| **AI / DevTool / SaaS Hero** | `cyber_violet`, `cobalt_glacier` | `c_curve` + `reeded_convex` or `straight` + `concave_fluted` | `0.35–0.50` | Crisp white ink over dark top/bottom scrim (`rgba(12,16,42,0.35–0.55)`) |
| **Editorial / Luxury / Creative Hero** | `amber_velvet`, `sunset_orchid`, `nocturne_lilac` | `s_curve` or `chevron` + `faceted_prism` | `0.30–0.45` | High-contrast white headline + subtle frosted pill badges |
| **Light-Mode Clean SaaS / Fintech** | `arctic_prism`, `mint_sky`, `lagoon_iris` | `waffle_grid` or `chevron` + `faceted_prism` | `0.35–0.50` | Deep slate ink (`#0F172A`) over soft translucent white veil (`rgba(255,255,255,0.28–0.54)`) |
| **Mobile Onboarding / Paywall (9:16)** | `rose_pearl`, `coral_mirage`, `solar_peach`, `matcha_lime` | `s_curve` + `soft_pillow` or `concentric_ripples` | `0.40–0.60` (or 6s MP4 loop) | Dark ink or bottom sheet card (`rounded-t-3xl bg-white/85 backdrop-blur-xl`) |

---

## Complete GLSL Uniform Reference (`src/flutedShader.js`)

### Pass 1A — Procedural Color Wave (`BACKDROP_FRAGMENT_SHADER`)

| Uniform | Type | Range / Meaning |
|---|---|---|
| `u_time` | `float` | Scaled shader time (`elapsedSec * speed`). |
| `u_aspect` | `float` | Surface width / height. |
| `u_phaseOffset` | `float` | Initial pattern phase offset to differentiate cards. |
| `u_colorLeft`, `u_colorMid`, `u_colorAccent`, `u_colorHighlight`, `u_rightReturnColor`, `u_creviceTint` | `vec3` | Normalized sRGB `[0..1]` palette anchors. |
| `u_palette[8]` / `u_paletteCount` | `vec3[8]` / `float` | Dynamic 2–8 multi-stop palette array and active stop count. |
| `u_washCenter`, `u_washWidth`, `u_washStrength`, `u_topAccentStrength` | `float` | Luminous pastel wash band geometry and accent weight. |
| `u_waveWhite` | `float` | `[0.0..1.5]` Luminous white wave highlight intensity. |
| `u_pattern` | `float` | `0`=`silk_waves`, `1`=`aurora_mesh`, `2`=`liquid_marble`, `3`=`prismatic_stripes`, `4`=`radial_bloom`, `5`=`solar_caustics`, `6`=`spiral_vortex`, `7`=`chromatic_dunes`. |
| `u_patternParams` | `vec4` | Pattern-specific 4 tune controls (see `PATTERN_CONTROL_SPECS` in `catalog/presets.json`). |
| `u_sizePx` / `u_cornerRadiusPx` | `vec2` / `float` | CSS dimensions and antialiased SDF rounded corner radius (`0` for offscreen FBO). |
| `u_loopMode` / `u_loopDuration` | `float` | `1.0` enables exact periodic seamless looping over `[0, u_loopDuration]`. |

### Pass 1B — Custom Video / Image Backdrop (`MEDIA_BACKDROP_FRAGMENT_SHADER`)

| Uniform | Type | Meaning |
|---|---|---|
| `u_mediaTex` | `sampler2D` | Uploaded `THREE.VideoTexture` or `THREE.Texture` (`SRGBColorSpace`). |
| `u_aspect` / `u_mediaAspect` | `float` | Output aspect ratio and source media aspect ratio. |
| `u_fitMode` | `float` | `0.0` = `cover`, `1.0` = `contain`. |
| `u_sizePx` / `u_cornerRadiusPx` | `vec2` / `float` | Output size and SDF corner radius. |

### Pass 2 — Architectural Fluted Glass (`FLUTED_GLASS_FRAGMENT_SHADER`)

| Uniform | Type | Range / Meaning |
|---|---|---|
| `u_backdropTex` | `sampler2D` | Pass 1 `WebGLRenderTarget.texture` (or optical test backdrop). |
| `u_aspect` | `float` | Output width / height. |
| `u_angle` | `float` | Flute slant angle in radians (`degreesToRadians(angleDeg)`). |
| `u_freq` | `float` | Flute frequency (`fluteCountToFreq(fluteCount, effectiveAspect, angleRad)`). |
| `u_curvature` | `float` | `[0.0..0.45]` Macro spline bend / wave amplitude. |
| `u_phaseOffset` | `float` | Glass phase offset. |
| `u_glassPattern` | `float` | `0`=`c_curve`, `1`=`s_curve`, `2`=`straight`, `3`=`chevron`, `4`=`waffle_grid`, `5`=`concentric_ripples`. |
| `u_glassType` | `float` | `0`=`reeded_convex`, `1`=`concave_fluted`, `2`=`faceted_prism`, `3`=`soft_pillow`. |
| `u_patternShape` | `float` | `[0.2..2.5]` Secondary spline parameter (bow balance, S-cycles, apex shift, cross ratio, center shift). |
| `u_refraction` | `float` | `[0.0..4.0]` Snell's-law refraction & RGB chromatic dispersion strength. |
| `u_ribCurve` | `float` | `[0.5..2.5]` Cross-sectional lens curvature sharpness. |
| `u_divisionStrength` | `float` | `[0.0..2.0]` Inter-rib optical seam / crevice definition. |
| `u_highlightStrength` | `float` | `[0.0..2.0]` Schlick Fresnel & specular edge reflection intensity. |
| `u_frost` | `float` | `[0.0..2.5]` Directional frosted transmission scatter blur. |
| `u_glassEnabled` | `float` | `1.0` = fluted glass active, `0.0` = passthrough. |
| `u_cardLens`, `u_cardRect`, `u_cardRadius` | `float`, `vec4`, `float` | Optional bezel refraction lens around a floating DOM card (`u_cardLens = 0.0` skips branch). |
| `u_neutralGlass` | `float` | `[0.0..1.0]` Blends from palette-tinted reflections (`0.0`) to neutral white/silver studio glass (`0.85–1.0`, ideal over custom photos/videos). |
| `u_backdropUvScale` / `u_backdropUvHalfTexel` | `vec2` | Sub-rect UV mapping & half-texel clamp for offscreen FBO. |
| `u_sizePx` / `u_cornerRadiusPx` | `vec2` / `float` | Output size and premultiplied antialiased rounded corner mask. |
| `u_colorAccent`, `u_colorHighlight`, `u_creviceTint`, `u_washCenter`, `u_washWidth`, `u_washStrength` | `vec3` / `float` | Palette reflection tints when `u_neutralGlass < 1.0`. |

---

## Performance & Quality Rules

1. **Always pair live WebGL with an instant-paint CSS gradient fallback** (`presets[i].fallbackCssGradient` in `catalog/presets.json`) so SSR / mobile first-paint has zero flash of unstyled white/black before WebGL initializes.
2. **Limit live WebGL contexts per page**: Browsers typically cap active WebGL contexts at `8–16`. On a landing page, use `1–3` live `createFlutedSurface()` canvases (hero + 1–2 spotlight cards) and use pre-rendered PNGs or seamless MP4s (via `bun run render-asset`) for secondary cards/thumbnails.
3. **Never stack CSS `backdrop-filter: blur()` on many elements directly over a live full-bleed WebGL canvas** if scroll smoothness matters—prefer translucent tinted scrims or keep glassmorphism overlays to 1–2 compact cards.
4. **Mobile native apps (iOS / Android)**: Pre-render a 6-second 9:16 seamless looping H.264 MP4 (`--size vert_1080p --fps 30 --loop`) + a matching first-frame PNG poster (`--time 0`). Native hardware video decoders (`AVPlayer`, `ExoPlayer`, `expo-video`) play 60fps at ~1% CPU/battery with zero WebGL WebView overhead.
5. **Respect accessibility**: Keep `respectReducedMotion: true` and `pauseWhenOffscreen: true`, and ALWAYS verify WCAG AA contrast (≥ 4.5:1 body, ≥ 3:1 display) using the preset's `recommendedScrimCss` or a floating opaque/translucent content surface.

## Verification Commands

```bash
bun run catalog   # Regenerate catalog/presets.json from src/themes.js + src/bannerMath.ts
bun run test      # Unit tests (including catalog schema/sync checks)
bun run lint      # TypeScript typecheck (tsc --noEmit)
bun run build     # Production Vite bundle check
```
