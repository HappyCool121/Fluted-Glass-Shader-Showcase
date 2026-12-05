/**
 * Pure showcase state helpers and fluted geometry math utilities.
 * Decoupled from DOM/WebGL for fast deterministic unit testing.
 */

export interface GlassSettings {
  refraction: number;
  ribCurve: number;
  divisionStrength: number;
  fluteCount: number;
  angleDeg: number;
  curvature: number;
  highlightStrength: number;
  waveWhite: number;
  frost: number;
}

export interface ShowcaseQuery {
  pinnedTime: number | null;
  speed: number | null;
  refraction: number | null;
  glassEnabled: boolean;
  previewCards: boolean;
  clean: boolean;
  glassOverrides: Partial<GlassSettings>;
}

export const MIN_SPEED = 0.25;
export const MAX_SPEED = 2.0;

export const MIN_REFRACTION = 0.0;
export const MAX_REFRACTION = 4.0;
export const DEFAULT_REFRACTION = 1.6;

export const DEFAULT_GLASS_SETTINGS: GlassSettings = {
  refraction: DEFAULT_REFRACTION,
  ribCurve: 1.3,
  divisionStrength: 1.2,
  fluteCount: 12,
  angleDeg: 26.5,
  curvature: 0.21,
  highlightStrength: 1.15,
  waveWhite: 0.7,
  frost: 1.0,
};

function clampRange(value: number, min: number, max: number, fallback: number, decimals = 2): number {
  if (!Number.isFinite(value)) return fallback;
  const factor = 10 ** decimals;
  return Math.min(max, Math.max(min, Math.round(value * factor) / factor));
}

export function clampSpeed(value: number): number {
  return clampRange(value, MIN_SPEED, MAX_SPEED, 1.0);
}

export function formatSpeedLabel(speed: number): string {
  return `${clampSpeed(speed).toFixed(2)}×`;
}

export function clampRefraction(value: number): number {
  return clampRange(value, MIN_REFRACTION, MAX_REFRACTION, DEFAULT_REFRACTION);
}

export function formatRefractionLabel(refraction: number): string {
  return `${clampRefraction(refraction).toFixed(2)}×`;
}

export function clampGlassSettings(partial: Partial<GlassSettings> = {}): GlassSettings {
  return {
    refraction: clampRefraction(partial.refraction ?? DEFAULT_GLASS_SETTINGS.refraction),
    ribCurve: clampRange(partial.ribCurve ?? DEFAULT_GLASS_SETTINGS.ribCurve, 0.5, 2.5, DEFAULT_GLASS_SETTINGS.ribCurve),
    divisionStrength: clampRange(
      partial.divisionStrength ?? DEFAULT_GLASS_SETTINGS.divisionStrength,
      0.0,
      2.0,
      DEFAULT_GLASS_SETTINGS.divisionStrength,
    ),
    fluteCount: clampRange(
      partial.fluteCount ?? DEFAULT_GLASS_SETTINGS.fluteCount,
      6,
      22,
      DEFAULT_GLASS_SETTINGS.fluteCount,
      0,
    ),
    angleDeg: clampRange(
      partial.angleDeg ?? DEFAULT_GLASS_SETTINGS.angleDeg,
      -45,
      45,
      DEFAULT_GLASS_SETTINGS.angleDeg,
      1,
    ),
    curvature: clampRange(
      partial.curvature ?? DEFAULT_GLASS_SETTINGS.curvature,
      0.0,
      0.45,
      DEFAULT_GLASS_SETTINGS.curvature,
    ),
    highlightStrength: clampRange(
      partial.highlightStrength ?? DEFAULT_GLASS_SETTINGS.highlightStrength,
      0.0,
      2.0,
      DEFAULT_GLASS_SETTINGS.highlightStrength,
    ),
    waveWhite: clampRange(
      partial.waveWhite ?? DEFAULT_GLASS_SETTINGS.waveWhite,
      0.0,
      1.5,
      DEFAULT_GLASS_SETTINGS.waveWhite,
    ),
    frost: clampRange(partial.frost ?? DEFAULT_GLASS_SETTINGS.frost, 0.0, 2.5, DEFAULT_GLASS_SETTINGS.frost),
  };
}

export function formatMultiplierLabel(value: number): string {
  return `${value.toFixed(2)}×`;
}

export function formatAngleLabel(deg: number): string {
  return `${deg.toFixed(1)}°`;
}

export function formatFluteCountLabel(count: number): string {
  return `${Math.round(count)} ribs`;
}

function parseFiniteParam(params: URLSearchParams, key: string): number | null {
  const raw = params.get(key);
  if (raw === null || raw.trim() === '') return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseShowcaseQuery(search: string): ShowcaseQuery {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  const pinnedTime = parseFiniteParam(params, 't');
  const rawSpeed = parseFiniteParam(params, 'speed');
  const speed = rawSpeed !== null ? clampSpeed(rawSpeed) : null;

  const rawRefraction = parseFiniteParam(params, 'refraction');
  const refraction = rawRefraction !== null ? clampRefraction(rawRefraction) : null;

  const rawGlass = params.get('glass');
  const glassEnabled = rawGlass !== '0' && rawGlass !== 'false';

  const previewCards = params.get('cards') === '1' || params.get('cards') === 'true';
  const clean = params.get('clean') === '1' || params.get('clean') === 'true';

  const glassOverrides: Partial<GlassSettings> = {};
  if (refraction !== null) glassOverrides.refraction = refraction;

  const rawRibCurve = parseFiniteParam(params, 'ribCurve');
  if (rawRibCurve !== null) glassOverrides.ribCurve = rawRibCurve;

  const rawDivisions = parseFiniteParam(params, 'divisions');
  if (rawDivisions !== null) glassOverrides.divisionStrength = rawDivisions;

  const rawFlutes = parseFiniteParam(params, 'flutes');
  if (rawFlutes !== null) glassOverrides.fluteCount = rawFlutes;

  const rawAngle = parseFiniteParam(params, 'angle');
  if (rawAngle !== null) glassOverrides.angleDeg = rawAngle;

  const rawCurve = parseFiniteParam(params, 'curvature');
  if (rawCurve !== null) glassOverrides.curvature = rawCurve;

  const rawHighlights = parseFiniteParam(params, 'highlights');
  if (rawHighlights !== null) glassOverrides.highlightStrength = rawHighlights;

  const rawWaveWhite = parseFiniteParam(params, 'waveWhite');
  if (rawWaveWhite !== null) glassOverrides.waveWhite = rawWaveWhite;

  const rawFrost = parseFiniteParam(params, 'frost');
  if (rawFrost !== null) glassOverrides.frost = rawFrost;

  return { pinnedTime, speed, refraction, glassEnabled, previewCards, clean, glassOverrides };
}

/**
 * Estimate visible flute count across the horizontal midline (p.y = 0)
 * given container aspect ratio, slant angle (rad), and flute frequency.
 */
export function estimateFluteCount(aspect: number, angleRad: number, freq: number): number {
  const spanU = aspect * Math.cos(angleRad);
  return spanU * freq;
}

/**
 * Convert a desired visible rib count into the shader's u_freq constant
 * for a given aspect ratio and slant angle (rad).
 */
export function fluteCountToFreq(fluteCount: number, aspect: number, angleRad: number): number {
  const spanU = Math.max(0.5, aspect * Math.cos(angleRad));
  return fluteCount / spanU;
}

/**
 * Convert slant angle in radians to degrees from vertical.
 */
export function radiansToDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Convert slant angle in degrees to radians.
 */
export function degreesToRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}
