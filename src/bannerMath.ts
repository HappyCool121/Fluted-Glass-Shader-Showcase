/**
 * Pure showcase state helpers and fluted geometry math utilities.
 * Decoupled from DOM/WebGL for fast deterministic unit testing.
 */

export type PatternId =
  | 'silk_waves'
  | 'aurora_mesh'
  | 'liquid_marble'
  | 'prismatic_stripes'
  | 'radial_bloom';

export const PATTERN_IDS: readonly PatternId[] = [
  'silk_waves',
  'aurora_mesh',
  'liquid_marble',
  'prismatic_stripes',
  'radial_bloom',
];

export const DEFAULT_PATTERN_ID: PatternId = 'silk_waves';

export type PatternParamUnit = 'multiplier' | 'degrees';

export interface PatternControlDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit: PatternParamUnit;
}

export type PatternParamTuple = [number, number, number, number];

export const PATTERN_CONTROL_SPECS: Record<
  PatternId,
  readonly [PatternControlDef, PatternControlDef, PatternControlDef, PatternControlDef]
> = {
  silk_waves: [
    { key: 'waveScale', label: 'Wave Scale', min: 0.35, max: 2.2, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'flowWarp', label: 'Flow Warp', min: 0.0, max: 2.2, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'waveContrast', label: 'Wave Contrast', min: 0.2, max: 2.0, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'ribbonSweep', label: 'Ribbon Sweep', min: 0.0, max: 2.2, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
  ],
  aurora_mesh: [
    { key: 'blobSpread', label: 'Blob Spread', min: 0.4, max: 2.2, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'meshWarp', label: 'Mesh Warp', min: 0.0, max: 2.5, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'orbitReach', label: 'Orbit Reach', min: 0.2, max: 2.0, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'auroraMist', label: 'Aurora Mist', min: 0.0, max: 2.0, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
  ],
  liquid_marble: [
    { key: 'marbleScale', label: 'Marble Scale', min: 0.35, max: 2.5, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'swirlWarp', label: 'Swirl Warp', min: 0.0, max: 2.2, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'foldDensity', label: 'Fold Density', min: 0.3, max: 2.2, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'veinGlow', label: 'Vein Glow', min: 0.0, max: 2.0, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
  ],
  prismatic_stripes: [
    { key: 'stripeScale', label: 'Stripe Scale', min: 0.35, max: 2.5, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'waveWiggle', label: 'Wave Wiggle', min: 0.0, max: 2.5, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'stripeAngle', label: 'Stripe Angle', min: -90, max: 90, step: 1, defaultValue: -32, unit: 'degrees' },
    { key: 'bandContrast', label: 'Band Contrast', min: 0.2, max: 2.0, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
  ],
  radial_bloom: [
    { key: 'ringScale', label: 'Ring Scale', min: 0.3, max: 2.2, step: 0.05, defaultValue: 0.85, unit: 'multiplier' },
    { key: 'bloomWarp', label: 'Bloom Warp', min: 0.0, max: 2.5, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'haloSpread', label: 'Halo Spread', min: 0.0, max: 1.8, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'coreGlow', label: 'Core Glow', min: 0.0, max: 2.0, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
  ],
};

export interface CustomPalette {
  colorLeft: string;
  colorMid: string;
  colorAccent: string;
  colorHighlight: string;
  rightReturnColor: string;
  creviceTint: string;
}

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
  pattern: PatternId | null;
  preset: string | null;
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

  const rawPattern = params.get('pattern');
  const pattern = rawPattern ? normalizePatternId(rawPattern, null) : null;
  const rawPreset = params.get('preset')?.trim() || null;

  return {
    pinnedTime,
    speed,
    refraction,
    glassEnabled,
    previewCards,
    clean,
    pattern,
    preset: rawPreset,
    glassOverrides,
  };
}

export function normalizePatternId(
  value: string | null | undefined,
  fallback: PatternId | null = DEFAULT_PATTERN_ID,
): PatternId | null {
  const clean = String(value || '')
    .trim()
    .toLowerCase() as PatternId;
  return (PATTERN_IDS as readonly string[]).includes(clean) ? clean : fallback;
}

export function getDefaultPatternParams(patternId: PatternId): PatternParamTuple {
  const specs = PATTERN_CONTROL_SPECS[patternId] || PATTERN_CONTROL_SPECS[DEFAULT_PATTERN_ID];
  return [
    specs[0].defaultValue,
    specs[1].defaultValue,
    specs[2].defaultValue,
    specs[3].defaultValue,
  ];
}

export function createInitialPatternParamsMap(): Record<PatternId, PatternParamTuple> {
  return {
    silk_waves: getDefaultPatternParams('silk_waves'),
    aurora_mesh: getDefaultPatternParams('aurora_mesh'),
    liquid_marble: getDefaultPatternParams('liquid_marble'),
    prismatic_stripes: getDefaultPatternParams('prismatic_stripes'),
    radial_bloom: getDefaultPatternParams('radial_bloom'),
  };
}

export function clampPatternParams(
  patternId: PatternId,
  values: Partial<readonly number[]> | PatternParamTuple = [],
): PatternParamTuple {
  const specs = PATTERN_CONTROL_SPECS[patternId] || PATTERN_CONTROL_SPECS[DEFAULT_PATTERN_ID];
  return [0, 1, 2, 3].map((i) => {
    const spec = specs[i];
    const decimals = spec.unit === 'degrees' ? 1 : 2;
    const raw = values[i] ?? spec.defaultValue;
    return clampRange(Number(raw), spec.min, spec.max, spec.defaultValue, decimals);
  }) as PatternParamTuple;
}

export function formatPatternParamValue(spec: PatternControlDef, value: number): string {
  const decimals = spec.unit === 'degrees' ? 1 : 2;
  const clamped = clampRange(value, spec.min, spec.max, spec.defaultValue, decimals);
  return spec.unit === 'degrees' ? `${clamped.toFixed(1)}°` : `${clamped.toFixed(2)}×`;
}

export function serializePatternParams(
  patternId: PatternId,
  values: PatternParamTuple,
): Record<string, number> {
  const specs = PATTERN_CONTROL_SPECS[patternId] || PATTERN_CONTROL_SPECS[DEFAULT_PATTERN_ID];
  const clamped = clampPatternParams(patternId, values);
  return {
    [specs[0].key]: clamped[0],
    [specs[1].key]: clamped[1],
    [specs[2].key]: clamped[2],
    [specs[3].key]: clamped[3],
  };
}

function normalizeHex(hex: string, fallback = '#7B64FA'): string {
  const clean = String(hex || '')
    .trim()
    .replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  return fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const norm = normalizeHex(hex).slice(1);
  const intVal = parseInt(norm, 16);
  return [(intVal >> 16) & 255, (intVal >> 8) & 255, intVal & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${[toByte(r), toByte(g), toByte(b)]
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [(h / 6) * 360, s, l];
}

function hslToHex(hDeg: number, s: number, l: number): string {
  const h = (((hDeg % 360) + 360) % 360) / 360;
  const sc = Math.max(0, Math.min(1, s));
  const lc = Math.max(0, Math.min(1, l));
  if (sc === 0) {
    const v = lc * 255;
    return rgbToHex(v, v, v);
  }
  const q = lc < 0.5 ? lc * (1 + sc) : lc + sc - lc * sc;
  const p = 2 * lc - q;
  const hue2rgb = (t: number) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  return rgbToHex(hue2rgb(h + 1 / 3) * 255, hue2rgb(h) * 255, hue2rgb(h - 1 / 3) * 255);
}

/**
 * Derive balanced supporting shader colors (rightReturnColor and creviceTint)
 * from 4 user-chosen palette colors so glass seams stay vibrantly tinted in any hue.
 */
export function deriveCustomPalette(
  primary: string,
  secondary: string,
  accent: string,
  highlight: string,
): CustomPalette {
  const colorLeft = normalizeHex(primary, '#7B64FA');
  const colorMid = normalizeHex(secondary, '#7D74FF');
  const colorAccent = normalizeHex(accent, '#A6EEFF');
  const colorHighlight = normalizeHex(highlight, '#FAFEFF');

  const [r1, g1, b1] = hexToRgb(colorLeft);
  const [r2, g2, b2] = hexToRgb(colorMid);

  const rightReturnColor = rgbToHex(r2 * 0.78 + r1 * 0.22, g2 * 0.78 + g1 * 0.22, b2 * 0.78 + b1 * 0.22);

  const [mh, ms, ml] = rgbToHsl((r1 + r2) * 0.5, (g1 + g2) * 0.5, (b1 + b2) * 0.5);
  const creviceTint = hslToHex(mh, Math.min(0.88, Math.max(0.32, ms * 1.06)), Math.max(0.36, Math.min(0.68, ml * 0.84)));

  return {
    colorLeft,
    colorMid,
    colorAccent,
    colorHighlight,
    rightReturnColor,
    creviceTint,
  };
}

/**
 * Generate a fresh harmonious 4-color studio pastel palette matching the showcase aesthetic.
 */
export function generateHarmoniousPalette(seed?: number): CustomPalette {
  const unit = seed !== undefined && Number.isFinite(seed)
    ? Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1
    : Math.random();
  const unit2 = seed !== undefined && Number.isFinite(seed)
    ? Math.abs(Math.sin((seed + 1.37) * 78.233) * 19341.123) % 1
    : Math.random();

  const baseHue = unit * 360;
  const spread = 42 + unit2 * 56;
  const accentOffset = spread * 1.35 + 24;

  const primary = hslToHex(baseHue, 0.84, 0.67);
  const secondary = hslToHex(baseHue + spread, 0.86, 0.68);
  const accent = hslToHex(baseHue + accentOffset, 0.82, 0.86);
  const highlight = hslToHex(baseHue + spread * 0.5, 0.65, 0.985);

  return deriveCustomPalette(primary, secondary, accent, highlight);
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
