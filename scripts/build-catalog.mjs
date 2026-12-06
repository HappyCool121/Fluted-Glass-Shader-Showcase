#!/usr/bin/env bun
/**
 * Generates `catalog/presets.json` directly from the authoritative source registries
 * (`src/themes.js` and `src/bannerMath.ts`), enriched with art-direction metadata,
 * SSR fallback CSS gradients, and copy-ready Studio recipes for AI coding agents.
 *
 * Usage: bun run catalog
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GLASS_PATTERNS,
  GLASS_TYPES,
  PATTERNS,
  SHARED_GEOMETRY,
  SHOWCASE_PRESET_IDS,
  THEMES,
} from '../src/themes.js';
import {
  DEFAULT_GLASS_SETTINGS,
  EXPORT_QUALITY_PRESETS,
  EXPORT_RESOLUTION_PRESETS,
  GLASS_PATTERN_UI_META,
  PATTERN_CONTROL_SPECS,
  SHOWCASE_DRIFT_RATE,
  resolvePresetConfig,
  serializePatternParams,
} from '../src/bannerMath.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_PATH = path.join(ROOT_DIR, 'catalog', 'presets.json');

/**
 * Curated art-direction metadata keyed by preset ID so agents can select
 * visually appropriate palettes and glass optics for landing pages & mobile apps.
 */
const ART_DIRECTION_BY_ID = {
  cyber_violet: {
    moods: ['futuristic', 'electric', 'luminous', 'cool'],
    recommendedFor: [
      'AI / Developer tool landing page hero',
      'SaaS product announcement banner',
      'Tech keynote or pricing highlight card',
    ],
    recommendedTextTone: 'white-with-scrim',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(16, 14, 38, 0.34) 0%, rgba(16, 14, 38, 0.52) 100%)',
  },
  rose_pearl: {
    moods: ['soft', 'editorial', 'beauty', 'warm-pastel'],
    recommendedFor: [
      'Mobile app onboarding & welcome screen (9:16)',
      'Consumer wellness, lifestyle, or beauty landing hero',
      'Subscription paywall header background',
    ],
    recommendedTextTone: 'dark-ink',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(255, 250, 253, 0.24) 0%, rgba(255, 245, 251, 0.56) 100%)',
  },
  solar_peach: {
    moods: ['energetic', 'sunlit', 'warm', 'radiant'],
    recommendedFor: [
      'Creator / consumer app splash screen',
      'High-conversion CTA banner or promo card',
      'Summer / lifestyle campaign hero',
    ],
    recommendedTextTone: 'dark-ink',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(255, 251, 244, 0.22) 0%, rgba(255, 244, 232, 0.52) 100%)',
  },
  mint_sky: {
    moods: ['fresh', 'clean', 'calm', 'clinical-modern'],
    recommendedFor: [
      'Health, climate, or fintech landing page hero',
      'Mobile meditation / habit tracker screen',
      'Light-mode bento feature card backdrop',
    ],
    recommendedTextTone: 'dark-ink',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(246, 255, 253, 0.24) 0%, rgba(236, 250, 255, 0.52) 100%)',
  },
  sunset_orchid: {
    moods: ['bold', 'prismatic', 'editorial', 'vibrant'],
    recommendedFor: [
      'Creative studio or portfolio hero',
      'Music / social mobile app profile & splash screen',
      'High-impact event or launch poster',
    ],
    recommendedTextTone: 'white-with-scrim',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(36, 12, 42, 0.28) 0%, rgba(36, 12, 42, 0.50) 100%)',
  },
  cobalt_glacier: {
    moods: ['architectural', 'enterprise', 'crisp', 'trustworthy'],
    recommendedFor: [
      'B2B SaaS / cloud infrastructure landing hero',
      'Fintech card showcase or security banner',
      'Clean horizontal header strip (3:1 / 16:9)',
    ],
    recommendedTextTone: 'white-with-scrim',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(10, 22, 54, 0.34) 0%, rgba(10, 22, 54, 0.56) 100%)',
  },
  matcha_lime: {
    moods: ['organic', 'playful', 'botanical', 'fresh'],
    recommendedFor: [
      'Food, sustainability, or wellness mobile onboarding',
      'Modern consumer brand bento grid accent',
      'Gen-Z social / fintech playful card background',
    ],
    recommendedTextTone: 'dark-ink',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(248, 255, 240, 0.25) 0%, rgba(240, 252, 232, 0.55) 100%)',
  },
  lagoon_iris: {
    moods: ['crystalline', 'modern', 'iridescent', 'sharp'],
    recommendedFor: [
      'Design tool or spatial UI landing page',
      'Fintech / crypto virtual card shimmer backdrop',
      'Interactive pricing tier spotlight card',
    ],
    recommendedTextTone: 'white-with-scrim',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(12, 24, 48, 0.30) 0%, rgba(12, 24, 48, 0.50) 100%)',
  },
  amber_velvet: {
    moods: ['luxurious', 'warm', 'editorial', 'crafted'],
    recommendedFor: [
      'Hospitality, audio, or luxury e-commerce hero',
      'Warm mobile membership / VIP pass card',
      'Editorial newsletter or magazine header',
    ],
    recommendedTextTone: 'white-with-scrim',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(44, 18, 12, 0.28) 0%, rgba(44, 18, 12, 0.48) 100%)',
  },
  arctic_prism: {
    moods: ['minimal', 'icy', 'crystalline', 'air'],
    recommendedFor: [
      'Ultra-clean light-mode SaaS hero section',
      'Hardware / spatial computing showcase backdrop',
      'Minimalist iOS-style onboarding screen',
    ],
    recommendedTextTone: 'dark-ink',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(245, 250, 255, 0.26) 0%, rgba(235, 244, 255, 0.54) 100%)',
  },
  nocturne_lilac: {
    moods: ['dreamy', 'atmospheric', 'calm', 'premium'],
    recommendedFor: [
      'Sleep, focus, or AI companion mobile app screen',
      'Dark-accented hero section with frosted cards',
      'Ambient paywall or modal backdrop',
    ],
    recommendedTextTone: 'white-with-scrim',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(18, 14, 44, 0.34) 0%, rgba(18, 14, 44, 0.54) 100%)',
  },
  coral_mirage: {
    moods: ['expressive', 'sunset', 'friendly', 'kinetic'],
    recommendedFor: [
      'Consumer social or travel app hero banner',
      'Feature launch card or mobile story background',
      'Warm upbeat onboarding carousel',
    ],
    recommendedTextTone: 'dark-ink',
    recommendedScrimCss:
      'linear-gradient(180deg, rgba(255, 248, 248, 0.22) 0%, rgba(255, 240, 244, 0.50) 100%)',
  },
};

const showcaseSet = new Set(SHOWCASE_PRESET_IDS);

const presets = THEMES.map((theme) => {
  const resolved = resolvePresetConfig(theme, null);
  const { waveWhite, ...glassOptics } = resolved.glassSettings;
  const art = ART_DIRECTION_BY_ID[theme.id] || {
    moods: ['studio', 'luminous'],
    recommendedFor: ['Landing page hero', 'Mobile screen backdrop'],
    recommendedTextTone: 'dark-ink',
    recommendedScrimCss: 'linear-gradient(180deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0.45) 100%)',
  };

  const fallbackCssGradient = `linear-gradient(125deg, ${resolved.colorLeft} 0%, ${resolved.colorMid} 52%, ${resolved.colorAccent} 100%)`;

  return {
    id: resolved.id,
    name: resolved.name,
    subtitle: resolved.subtitle,
    inMainShowcase: showcaseSet.has(resolved.id),
    layout: resolved.layout,
    moods: art.moods,
    recommendedFor: art.recommendedFor,
    recommendedTextTone: art.recommendedTextTone,
    recommendedScrimCss: art.recommendedScrimCss,
    fallbackCssGradient,
    palette: {
      colors: resolved.colors,
      highlight: resolved.colorHighlight,
      rightReturnColor: resolved.rightReturnColor,
      creviceTint: resolved.creviceTint,
    },
    pattern: resolved.pattern,
    glassPattern: resolved.glassSettings.glassPattern,
    glassType: resolved.glassSettings.glassType,
    recipe: {
      colorWave: {
        preset: resolved.id,
        pattern: resolved.pattern,
        patternParams: serializePatternParams(resolved.pattern, resolved.patternParams),
        waveWhite,
        speed: resolved.speed,
        colors: resolved.colors,
        highlight: resolved.colorHighlight,
      },
      glassOptics,
    },
  };
});

const wavePatterns = PATTERNS.map((p) => ({
  id: p.id,
  index: p.index,
  name: p.name,
  description: p.description,
  params: PATTERN_CONTROL_SPECS[p.id],
}));

const glassPatterns = GLASS_PATTERNS.map((gp) => ({
  id: gp.id,
  index: gp.index,
  name: gp.name,
  description: gp.description,
  uiMeta: GLASS_PATTERN_UI_META[gp.id],
}));

const glassTypes = GLASS_TYPES.map((gt) => ({
  id: gt.id,
  index: gt.index,
  name: gt.name,
  description: gt.description,
}));

const catalog = {
  schemaVersion: '1.0.0',
  generatedBy: 'scripts/build-catalog.mjs',
  summary: {
    presetCount: presets.length,
    mainShowcaseCount: SHOWCASE_PRESET_IDS.length,
    wavePatternCount: wavePatterns.length,
    glassPatternCount: glassPatterns.length,
    glassTypeCount: glassTypes.length,
    exportResolutionPresetCount: EXPORT_RESOLUTION_PRESETS.length,
  },
  defaults: {
    sharedGeometry: SHARED_GEOMETRY,
    showcaseDriftRate: SHOWCASE_DRIFT_RATE,
    glassSettings: DEFAULT_GLASS_SETTINGS,
  },
  presets,
  wavePatterns,
  glassPatterns,
  glassTypes,
  exportResolutionPresets: EXPORT_RESOLUTION_PRESETS,
  exportQualityPresets: EXPORT_QUALITY_PRESETS,
};

mkdirSync(path.dirname(OUT_PATH), { recursive: true });
writeFileSync(OUT_PATH, `${JSON.stringify(catalog, null, 2)}\n`, 'utf8');
console.log(
  `Wrote ${path.relative(ROOT_DIR, OUT_PATH)} (${presets.length} presets, ${wavePatterns.length} wave patterns, ${glassPatterns.length} glass patterns, ${glassTypes.length} glass types, ${EXPORT_RESOLUTION_PRESETS.length} export sizes)`,
);
