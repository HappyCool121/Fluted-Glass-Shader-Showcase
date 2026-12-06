---
name: fluted-glass-ui
description: Design and build high-craft landing pages (React, Next.js, Tailwind, HTML) and mobile app screens (React Native / Expo, SwiftUI, Flutter, Mobile Web) using the Fluted Glass Shader Showcase toolkit, live WebGL embed API, presets catalog, and headless CLI video/image renderer.
---

# Fluted Glass UI Skill

Use this skill whenever the user wants to generate or upgrade a **landing page**, **hero banner**, **bento feature section**, **pricing spotlight card**, **OG/social image**, or **mobile app screen** (onboarding, splash, paywall, profile header, membership pass) with tactile architectural fluted glass visuals.

## Step 1 — Inspect the Machine-Readable Catalog

Read `catalog/presets.json` first. It gives you:
- All **12 curated presets** with `id`, `moods`, `recommendedFor`, `recommendedTextTone`, `recommendedScrimCss`, `fallbackCssGradient`, hex palette, and full copy-ready `recipe`.
- All **8 color wave patterns** (`silk_waves`, `aurora_mesh`, `liquid_marble`, `prismatic_stripes`, `radial_bloom`, `solar_caustics`, `spiral_vortex`, `chromatic_dunes`) with their 4 parameter specs.
- All **6 glass geometries** (`c_curve`, `s_curve`, `straight`, `chevron`, `waffle_grid`, `concentric_ripples`) and **4 glass optical types** (`reeded_convex`, `concave_fluted`, `faceted_prism`, `soft_pillow`).
- All **16 export resolution presets** (from `og_card` `1200×630` and `hero_banner` `1920×540` to `vert_1080p` `1080×1920` and `uhd_4k` `3840×2160`).

## Step 2 — Choose the Optimal Delivery Strategy

| Target Platform | Recommended Strategy | Why |
|---|---|---|
| **React / Next.js Landing Page** | Live WebGL via `createFlutedSurface()` (`src/embed.js`) + `fallbackCssGradient` SSR paint | Crisp native Retina glass optics, interactive palette/speed tuning, auto-pauses offscreen. See `docs/recipes/react-nextjs.md`. |
| **Static HTML / Astro / Marketing Site** | Live WebGL for Hero (`createFlutedSurface`) + pre-rendered PNG/MP4 for below-the-fold cards | Keeps active WebGL contexts ≤ 3 per page for smooth 60fps scrolling. See `docs/recipes/landing-page-html.md`. |
| **React Native / Expo, SwiftUI, Flutter** | Pre-render a **6s seamless looping 9:16 H.264 MP4** + **frame-0 PNG poster** via `bun run render-asset` | Hardware-accelerated playback, ~1% battery/CPU, zero WebView flash or jank. See `docs/recipes/mobile-screens.md`. |
| **Custom Brand Imagery / Video Backdrop** | Pass `mediaUrl` to `createFlutedSurface()` with `mediaNeutralGlass: true` | Preserves true photography/video colors while refracting them through neutral architectural fluted glass. |

## Step 3 — Art-Direction & Typography Craft Checklist

Fluted glass is **luminous and high-energy**. To achieve agency-grade visual craft:

1. **Match palette & glass to brand tone**:
   - *AI / DevTools / Cloud*: `cyber_violet` or `cobalt_glacier` (`c_curve` / `straight`, `speed: 0.38–0.48`).
   - *Wellness / Beauty / Consumer Mobile*: `rose_pearl` or `mint_sky` (`s_curve` + `soft_pillow`, `frost: 1.0–1.25`).
   - *Fintech / Hardware / Minimal Light*: `arctic_prism` or `lagoon_iris` (`waffle_grid` / `chevron` + `faceted_prism`).
   - *Luxury / Editorial / Creative*: `amber_velvet`, `sunset_orchid`, or `nocturne_lilac`.
2. **Customize to the user's brand colors cleanly**:
   - Pass `colors: ['#BRAND_1', '#BRAND_2', '#BRAND_3']` (2–8 hex stops) and a bright tinted `highlight` (e.g. `#FAFDFE`). `deriveMultiColorPalette()` automatically synthesizes harmonious crevice tints and edge return colors.
3. **Guarantee readable typography (Non-Negotiable)**:
   - Never place raw unbacked text directly over bright specular highlights.
   - Use either:
     - The preset's `recommendedScrimCss` overlay (`pointer-events-none`) with matching `recommendedTextTone` (`white` vs `#0F172A`), **or**
     - An editorial floating foreground card / bottom sheet (`bg-white/88` or `bg-slate-950/75` with crisp 1px hairline border) that lets the fluted glass frame the composition.
4. **Tune motion for calmness**:
   - Landing page heroes feel most expensive at `speed: 0.35–0.50` (not frantic `1.5–2.0`).
   - Always keep `pauseWhenOffscreen: true` and `respectReducedMotion: true`.
5. **Respect aspect ratio**:
   - Keep `aspectAwareFlutes: true` (default) so vertical mobile screens (`9:16`) and square cards (`1:1`) keep sculptural architectural rib thickness instead of squashing into thin stripes.

## Step 4 — Generate Assets (When Needed for Mobile or Static Media)

Run from the repository root:

```bash
# 9:16 mobile screen seamless loop + frame-0 instant poster
bun run render-asset -- --preset rose_pearl --size vert_1080p --format mp4 --duration 6 --fps 30 --loop --out ./out/mobile-bg.mp4
bun run render-asset -- --preset rose_pearl --size vert_1080p --format png --time 0 --out ./out/mobile-bg-poster.png

# 16:9 landing hero loop + OG social share card
bun run render-asset -- --preset cyber_violet --size fhd_1080p --format mp4 --duration 8 --fps 30 --loop --out ./out/hero-bg.mp4
bun run render-asset -- --preset cyber_violet --size og_card --format png --time 1.6 --out ./out/og-image.png
```

## Step 5 — Verify Visual Craft

- For web pages: check desktop (`1440×900`) and mobile (`390×844`) viewports; confirm crisp text contrast, zero horizontal overflow, clean rounded-corner clipping, and smooth motion.
- For rendered video/PNG assets: verify exact pixel dimensions, seamless loop continuity (`t=0` matches `t=duration`), and H.264 `yuv420p` + `faststart` compatibility (`ffprobe`).
