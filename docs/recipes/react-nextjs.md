# React & Next.js (App Router) + Tailwind Recipe

This is the primary integration pattern for building high-craft SaaS landing pages, hero sections, pricing spotlights, and editorial feature cards with **React 18/19**, **Next.js App Router**, and **Tailwind CSS**.

## 1. Copy the Minimal Engine Footprint

Install `three` in your Next.js / React project:

```bash
npm install three
# or: bun add three
```

Copy these 5 files from this repository into `src/lib/fluted-glass/` in your target project:

- `src/flutedShader.js`
- `src/themes.js`
- `src/bannerMath.ts`
- `src/glassTestBackdrop.js` *(optional, only needed for `renderMode="glass_only"`)*
- `src/embed.js` (+ `src/index.js` and `src/index.d.ts`)

---

## 2. Production `<FlutedGlassSurface />` Client Component

Features:
- **Zero SSR flash**: Renders the preset's matching CSS linear gradient immediately on the server while WebGL mounts on the client.
- **React StrictMode safe**: Disposes cleanly on double-mount/unmount without leaking WebGL contexts.
- **Zero-jank performance**: Auto-pauses when scrolled out of view (`IntersectionObserver`), respects `prefers-reduced-motion`, and caps DPR cleanly at `2×`.
- **Accepts presets, custom brand hex arrays, or Studio `Copy JSON` recipes**.

```tsx
'use client';

import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import {
  THEME_BY_ID,
  createFlutedSurface,
  type FlutedSurfaceHandle,
  type FlutedSurfaceOptions,
} from '@/lib/fluted-glass';

export interface FlutedGlassSurfaceProps extends FlutedSurfaceOptions {
  className?: string;
  style?: CSSProperties;
  /** Optional dark or light readability scrim overlaid above the glass, below children */
  scrim?: 'none' | 'dark' | 'light' | string;
  children?: ReactNode;
}

const SCRIM_MAP: Record<string, string> = {
  dark: 'linear-gradient(180deg, rgba(12, 16, 40, 0.34) 0%, rgba(12, 16, 40, 0.54) 100%)',
  light: 'linear-gradient(180deg, rgba(255, 255, 255, 0.24) 0%, rgba(255, 255, 255, 0.56) 100%)',
};

export function FlutedGlassSurface({
  className = '',
  style,
  scrim = 'none',
  children,
  preset = 'cyber_violet',
  recipe,
  colors,
  highlight,
  pattern,
  patternParams,
  glassSettings,
  glassPattern,
  glassType,
  patternShape,
  refraction,
  ribCurve,
  divisionStrength,
  fluteCount,
  angleDeg,
  curvature,
  highlightStrength,
  waveWhite,
  frost,
  glassEnabled,
  speed = 0.45,
  phaseOffset,
  seamlessLoop,
  loopDuration,
  renderMode = 'combined',
  aspectAwareFlutes = true,
  cornerRadiusPx = 0,
  maxDpr = 2,
  pauseWhenOffscreen = true,
  respectReducedMotion = true,
  autoPlay = true,
  mediaUrl,
  mediaType,
  mediaFitMode,
  mediaNeutralGlass,
}: FlutedGlassSurfaceProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<FlutedSurfaceHandle | null>(null);

  // Instant-paint SSR gradient fallback before WebGL hydrates
  const fallbackGradient = useMemo(() => {
    const activeColors =
      colors && colors.length >= 2
        ? colors
        : recipe?.colorWave?.colors && recipe.colorWave.colors.length >= 2
          ? recipe.colorWave.colors
          : (() => {
              const t = THEME_BY_ID[String(preset)] || THEME_BY_ID.cyber_violet;
              return [t.colorLeft, t.colorMid, t.colorAccent];
            })();
    const last = activeColors[activeColors.length - 1];
    const mid = activeColors[Math.floor(activeColors.length / 2)];
    return `linear-gradient(125deg, ${activeColors[0]} 0%, ${mid} 52%, ${last} 100%)`;
  }, [preset, colors, recipe]);

  const options = useMemo<FlutedSurfaceOptions>(
    () => ({
      preset,
      recipe,
      colors,
      highlight,
      pattern,
      patternParams,
      glassSettings,
      glassPattern,
      glassType,
      patternShape,
      refraction,
      ribCurve,
      divisionStrength,
      fluteCount,
      angleDeg,
      curvature,
      highlightStrength,
      waveWhite,
      frost,
      glassEnabled,
      speed,
      phaseOffset,
      seamlessLoop,
      loopDuration,
      renderMode,
      aspectAwareFlutes,
      cornerRadiusPx,
      maxDpr,
      pauseWhenOffscreen,
      respectReducedMotion,
      autoPlay,
      mediaUrl,
      mediaType,
      mediaFitMode,
      mediaNeutralGlass,
    }),
    [
      preset,
      recipe,
      colors,
      highlight,
      pattern,
      patternParams,
      glassSettings,
      glassPattern,
      glassType,
      patternShape,
      refraction,
      ribCurve,
      divisionStrength,
      fluteCount,
      angleDeg,
      curvature,
      highlightStrength,
      waveWhite,
      frost,
      glassEnabled,
      speed,
      phaseOffset,
      seamlessLoop,
      loopDuration,
      renderMode,
      aspectAwareFlutes,
      cornerRadiusPx,
      maxDpr,
      pauseWhenOffscreen,
      respectReducedMotion,
      autoPlay,
      mediaUrl,
      mediaType,
      mediaFitMode,
      mediaNeutralGlass,
    ],
  );

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const handle = createFlutedSurface(el, options);
    surfaceRef.current = handle;
    return () => {
      handle.dispose();
      surfaceRef.current = null;
    };
    // Mount once; subsequent prop updates flow through handle.update() below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    surfaceRef.current?.update(options);
  }, [options]);

  const scrimBg = scrim === 'none' ? undefined : SCRIM_MAP[scrim] || scrim;

  return (
    <div
      ref={hostRef}
      className={`relative overflow-hidden ${className}`}
      style={{ background: fallbackGradient, ...style }}
    >
      {scrimBg && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1]"
          style={{ background: scrimBg }}
        />
      )}
      <div className="relative z-[2] h-full w-full">{children}</div>
    </div>
  );
}
```

---

## 3. High-Craft Landing Page Hero Pattern

```tsx
import { FlutedGlassSurface } from '@/components/FlutedGlassSurface';

export function HeroSection() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <FlutedGlassSurface
        preset="cyber_violet"
        speed={0.42}
        scrim="dark"
        className="rounded-[28px] shadow-[0_24px_80px_rgba(32,26,90,0.22)]"
      >
        <div className="mx-auto flex min-h-[540px] max-w-3xl flex-col items-center justify-center px-6 py-24 text-center text-white">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/12 px-3.5 py-1 text-xs font-medium tracking-wide uppercase">
            Optical Design System · v2.0
          </span>

          <h1 className="mt-6 text-4xl font-semibold tracking-tight sm:text-6xl">
            Architectural glass, rendered in real time.
          </h1>

          <p className="mt-5 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
            Refract live color fields or brand video through physically-inspired reeded,
            concave, and prismatic glass without sacrificing 60fps scroll performance.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#get-started"
              className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-slate-950 shadow-sm transition hover:bg-white/90"
            >
              Start building
            </a>
            <a
              href="#showcase"
              className="rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              Explore presets
            </a>
          </div>
        </div>
      </FlutedGlassSurface>
    </section>
  );
}
```

---

## 4. Using a Custom Studio `Copy JSON` Recipe or Brand Video

```tsx
// Option A: Paste JSON directly from the Studio Workbench "Copy JSON" button
import heroRecipe from '@/styles/hero-recipe.json';

<FlutedGlassSurface recipe={heroRecipe} speed={0.4} className="h-[460px] rounded-3xl" />

// Option B: Refract your own product showcase video behind neutral fluted glass
<FlutedGlassSurface
  mediaUrl="/videos/product-reel.mp4"
  mediaFitMode="cover"
  mediaNeutralGlass={true}
  glassPattern="straight"
  glassType="reeded_convex"
  fluteCount={14}
  refraction={1.9}
  frost={0.7}
  className="h-[480px] rounded-3xl"
/>
```

## 5. Multi-Card Page Performance Rule

Browsers cap simultaneous WebGL contexts (typically 8–16). On a full landing page:
- Use **1–3 live `<FlutedGlassSurface />` components** for the hero and key spotlight CTA cards.
- For secondary bento cards, avatars, or testimonial thumbnails, pre-render static PNGs or lightweight looping MP4s via `bun run render-asset` so GPU memory stays low on mobile Safari and Chrome.
