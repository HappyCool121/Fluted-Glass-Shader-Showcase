/**
 * Public library barrel for Fluted Glass Shader Showcase.
 * Import `createFlutedSurface` for drop-in landing page / React / Next.js integration,
 * or import raw GLSL shaders, curated presets, and pure math helpers directly.
 */

export { createFlutedSurface } from './embed.js';

export {
  FLUTED_VERTEX_SHADER,
  BACKDROP_FRAGMENT_SHADER,
  MEDIA_BACKDROP_FRAGMENT_SHADER,
  FLUTED_GLASS_FRAGMENT_SHADER,
} from './flutedShader.js';

export {
  SHARED_GEOMETRY,
  THEMES,
  THEME_BY_ID,
  SHOWCASE_PRESET_IDS,
  SHOWCASE_THEMES,
  PATTERNS,
  PATTERN_BY_ID,
  GLASS_PATTERNS,
  GLASS_PATTERN_BY_ID,
  GLASS_TYPES,
  GLASS_TYPE_BY_ID,
  hexToSrgbTuple,
} from './themes.js';

export {
  PATTERN_IDS,
  DEFAULT_PATTERN_ID,
  GLASS_PATTERN_IDS,
  DEFAULT_GLASS_PATTERN_ID,
  GLASS_TYPE_IDS,
  DEFAULT_GLASS_TYPE_ID,
  GLASS_PATTERN_UI_META,
  PATTERN_CONTROL_SPECS,
  MIN_PALETTE_COLORS,
  MAX_PALETTE_COLORS,
  MIN_SPEED,
  MAX_SPEED,
  SHOWCASE_DRIFT_RATE,
  MIN_REFRACTION,
  MAX_REFRACTION,
  DEFAULT_REFRACTION,
  DEFAULT_GLASS_SETTINGS,
  EXPORT_RESOLUTION_PRESETS,
  EXPORT_QUALITY_PRESETS,
  clampSpeed,
  clampRefraction,
  clampGlassSettings,
  clampPatternParams,
  clampExportDimensions,
  clampExportDuration,
  normalizePatternId,
  normalizeGlassPatternId,
  normalizeGlassTypeId,
  getDefaultPatternParams,
  serializePatternParams,
  parseHexColorInput,
  deriveMultiColorPalette,
  deriveCustomPalette,
  lerpHexColor,
  interpolateColorStops,
  interpolatePalettes,
  interpolatePatternParams,
  generateHarmoniousPalette,
  resolvePresetConfig,
  computeEffectiveAspect,
  estimateFluteCount,
  fluteCountToFreq,
  radiansToDegrees,
  degreesToRadians,
  formatAspectRatioLabel,
} from './bannerMath.ts';
