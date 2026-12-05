# Fluted Glass Shader Showcase

An interactive **Three.js + custom two-pass GLSL** fluted glass shader studio with 24 architectural glass combinations, 8 procedural animated color patterns, dynamic multi-color palettes, and local saved designs.

**Live Demo:** https://happycool121.github.io/Fluted-Glass-Shader-Showcase/

## Features

- **Two-Pass Optical GLSL Pipeline**
  - **Pass 1 (`BACKDROP_FRAGMENT_SHADER`)**: Continuous animated color patterns rendered into an offscreen `WebGLRenderTarget` with `2–8` customizable color stops.
  - **Pass 2 (`FLUTED_GLASS_FRAGMENT_SHADER`)**: Stationary architectural glass overlay using Snell's-law RGB refraction, chromatic dispersion, internal caustics, directional frosted transmission, Schlick Fresnel reflections, and anti-banding dithering.
- **24 Architectural Glass Combinations**
  - **6 Glass Patterns**: `C-Curve`, `S-Curve`, `Straight`, `Chevron`, `Waffle Grid`, `Concentric`
  - **4 Glass Types**: `Reeded Convex`, `Concave Fluted`, `Faceted Prism`, `Soft Pillow`
  - **Live Optical Controls**: `Refraction` (`0–4×`), `Rib Curve`, `Divisions`, `Flute Count`, `Angle`, `Sweep Bend`, `Pattern Shape`, `Highlights`, `Wave White`, `Frost Blur`, `Glass Overlay`, and `Preview UI Card`
- **8 Procedural Animated Color Patterns** (each with 4 independent `Tune` sliders)
  - `Silk Waves`, `Aurora Mesh`, `Liquid Marble`, `Prismatic Stripes`, `Radial Bloom`, `Solar Caustics`, `Spiral Vortex`, `Chromatic Dunes`
- **Color & Pattern Studio + Saved Designs**
  - 8 curated built-in studio presets (`Cyber Violet`, `Rose Pearl`, `Solar Peach`, `Mint Sky`, `Sunset Orchid`, `Cobalt Glacier`, `Matcha Lime`, `Lagoon Iris`)
  - Add/remove `2–8` color stops + dedicated `Highlight`, type manual hex codes (`#RRGGBB`, `RRGGBB`, `#RGB`), drag-and-drop (or `←`/`→` keyboard) to reorder stops, `Randomize`, and save custom designs to `localStorage` with snapshot previews.

## Local Development

```bash
bun install
bun run dev
```

Open http://localhost:3000/ in your browser.

## Scripts

```bash
bun run dev     # Start local Vite dev server on port 3000
bun run test    # Run unit tests (src/bannerMath.test.ts)
bun run lint    # Type-check with TypeScript (tsc --noEmit)
bun run build   # Build production bundle into dist/
```
