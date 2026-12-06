# Vanilla HTML / Astro / Static Landing Page Recipe

Use this pattern when building lightweight marketing sites, Astro pages, Framer/Webflow custom code embeds, or Vite vanilla JS landing pages.

## 1. Hero Section with Live `createFlutedSurface()`

```html
<section class="hero-card" id="hero-fluted">
  <div class="hero-scrim" aria-hidden="true"></div>
  <div class="hero-content">
    <p class="hero-eyebrow">New Release</p>
    <h1>Luminous fluted glass for modern web surfaces.</h1>
    <p class="hero-sub">
      Zero layout shift, instant CSS gradient paint, and crisp 60fps GPU refraction.
    </p>
    <div class="hero-actions">
      <a class="btn-primary" href="#start">Get Started</a>
      <a class="btn-ghost" href="#demo">View Demo</a>
    </div>
  </div>
</section>

<style>
  .hero-card {
    position: relative;
    overflow: hidden;
    border-radius: 28px;
    min-height: 520px;
    /* Instant-paint fallback from catalog/presets.json (cobalt_glacier) */
    background: linear-gradient(125deg, #4C74F8 0%, #38B2F6 52%, #B8ECFF 100%);
    display: grid;
    place-items: center;
    color: #ffffff;
  }

  .hero-scrim {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    background: linear-gradient(180deg, rgba(10, 22, 54, 0.34) 0%, rgba(10, 22, 54, 0.56) 100%);
  }

  .hero-content {
    position: relative;
    z-index: 2;
    max-width: 680px;
    padding: 56px 28px;
    text-align: center;
  }
</style>

<script type="module">
  import { createFlutedSurface } from './src/index.js';

  const heroEl = document.getElementById('hero-fluted');
  const surface = createFlutedSurface(heroEl, {
    preset: 'cobalt_glacier',
    speed: 0.42,
    pauseWhenOffscreen: true,
    respectReducedMotion: true,
  });

  // Clean up on SPA navigation or HMR
  window.addEventListener('pagehide', () => surface.dispose());
</script>
```

---

## 2. Zero-JS Static / Pre-Rendered Seamless Video Loop Pattern

If your landing page must ship **zero WebGL / zero Three.js bytes** (e.g. maximum Lighthouse score or strict CSP), pre-render a seamless loop + frame-0 poster directly from this repo:

```bash
# Generate 1920x1080 seamless 6s H.264 MP4 + matching frame-0 PNG poster
bun run render-asset -- --preset cyber_violet --size fhd_1080p --format mp4 --duration 6 --fps 30 --loop --crf 20 --out ./public/hero-fluted.mp4
bun run render-asset -- --preset cyber_violet --size fhd_1080p --format png --time 0 --out ./public/hero-fluted-poster.png
```

Then embed with standard `<video>`:

```html
<section class="hero-card">
  <video
    class="hero-video"
    src="/hero-fluted.mp4"
    poster="/hero-fluted-poster.png"
    autoplay
    muted
    loop
    playsinline
    preload="auto"
    aria-hidden="true"
  ></video>
  <div class="hero-scrim" aria-hidden="true"></div>
  <div class="hero-content">
    <h1>Zero-JS fluted glass background.</h1>
  </div>
</section>

<style>
  .hero-video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    pointer-events: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .hero-video {
      display: none;
    }
    .hero-card {
      background: url('/hero-fluted-poster.png') center / cover no-repeat;
    }
  }
</style>
```

---

## 3. Astro Integration Tip

In Astro, wrap the `createFlutedSurface()` mount inside a standard `<script>` module tag or a hydrated React island (`client:visible`) so below-the-fold fluted sections never block above-the-fold hydration.
