/**
 * Pure showcase state helpers and fluted geometry math utilities.
 * Decoupled from DOM/WebGL for fast deterministic unit testing.
 */

export type PatternId =
  | 'silk_waves'
  | 'aurora_mesh'
  | 'liquid_marble'
  | 'prismatic_stripes'
  | 'radial_bloom'
  | 'solar_caustics'
  | 'spiral_vortex'
  | 'chromatic_dunes';

export const PATTERN_IDS: readonly PatternId[] = [
  'silk_waves',
  'aurora_mesh',
  'liquid_marble',
  'prismatic_stripes',
  'radial_bloom',
  'solar_caustics',
  'spiral_vortex',
  'chromatic_dunes',
];

export const DEFAULT_PATTERN_ID: PatternId = 'silk_waves';

export type GlassPatternId =
  | 'c_curve'
  | 's_curve'
  | 'straight'
  | 'chevron'
  | 'waffle_grid'
  | 'concentric_ripples';

export const GLASS_PATTERN_IDS: readonly GlassPatternId[] = [
  'c_curve',
  's_curve',
  'straight',
  'chevron',
  'waffle_grid',
  'concentric_ripples',
];

export const DEFAULT_GLASS_PATTERN_ID: GlassPatternId = 'c_curve';

export type GlassTypeId =
  | 'reeded_convex'
  | 'concave_fluted'
  | 'faceted_prism'
  | 'soft_pillow';

export const GLASS_TYPE_IDS: readonly GlassTypeId[] = [
  'reeded_convex',
  'concave_fluted',
  'faceted_prism',
  'soft_pillow',
];

export const DEFAULT_GLASS_TYPE_ID: GlassTypeId = 'reeded_convex';

export interface GlassPatternUiMeta {
  bendLabel: string;
  bendDisabled: boolean;
  shapeLabel: string;
  shapeDisabled: boolean;
}

export const GLASS_PATTERN_UI_META: Record<GlassPatternId, GlassPatternUiMeta> = {
  c_curve: { bendLabel: 'Sweep Bend', bendDisabled: false, shapeLabel: 'Bow Balance', shapeDisabled: false },
  s_curve: { bendLabel: 'S-Wave Amp', bendDisabled: false, shapeLabel: 'S-Cycles', shapeDisabled: false },
  straight: { bendLabel: 'Sweep Bend', bendDisabled: true, shapeLabel: 'Pattern Shape', shapeDisabled: true },
  chevron: { bendLabel: 'Chevron Fold', bendDisabled: false, shapeLabel: 'Apex Shift', shapeDisabled: false },
  waffle_grid: { bendLabel: 'Grid Bow', bendDisabled: false, shapeLabel: 'Cross Ratio', shapeDisabled: false },
  concentric_ripples: { bendLabel: 'Ring Oval', bendDisabled: false, shapeLabel: 'Center Shift', shapeDisabled: false },
};

export type PatternParamUnit = 'multiplier' | 'degrees' | 'count';

export interface PatternControlDef {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  unit: PatternParamUnit;
  countSuffix?: string;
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
  solar_caustics: [
    { key: 'causticScale', label: 'Caustic Scale', min: 0.4, max: 2.2, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'shimmerWarp', label: 'Shimmer Warp', min: 0.0, max: 2.2, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'webContrast', label: 'Web Contrast', min: 0.2, max: 2.0, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'filamentGlow', label: 'Filament Glow', min: 0.0, max: 2.0, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
  ],
  spiral_vortex: [
    { key: 'spiralArms', label: 'Spiral Arms', min: 1, max: 8, step: 1, defaultValue: 3, unit: 'count', countSuffix: 'arms' },
    { key: 'twistDepth', label: 'Twist Depth', min: 0.0, max: 2.5, step: 0.05, defaultValue: 1.1, unit: 'multiplier' },
    { key: 'vortexWarp', label: 'Vortex Warp', min: 0.0, max: 2.2, step: 0.05, defaultValue: 0.85, unit: 'multiplier' },
    { key: 'coreGlow', label: 'Core Glow', min: 0.0, max: 2.0, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
  ],
  chromatic_dunes: [
    { key: 'duneHeight', label: 'Dune Height', min: 0.2, max: 2.2, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'horizonCurve', label: 'Horizon Curve', min: 0.35, max: 2.2, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
    { key: 'layerSoftness', label: 'Layer Softness', min: 0.1, max: 2.0, step: 0.05, defaultValue: 0.75, unit: 'multiplier' },
    { key: 'ridgeGlow', label: 'Ridge Glow', min: 0.0, max: 2.0, step: 0.05, defaultValue: 1.0, unit: 'multiplier' },
  ],
};

export const MIN_PALETTE_COLORS = 2;
export const MAX_PALETTE_COLORS = 8;

export interface CustomPalette {
  colors: string[];
  colorLeft: string;
  colorMid: string;
  colorAccent: string;
  colorHighlight: string;
  rightReturnColor: string;
  creviceTint: string;
}

export interface PaletteInput {
  colors?: readonly string[];
  colorLeft?: string;
  colorMid?: string;
  colorAccent?: string;
  highlight?: string;
  colorHighlight?: string;
  rightReturnColor?: string;
  creviceTint?: string;
  washCenter?: number;
  washWidth?: number;
  washStrength?: number;
  topAccentStrength?: number;
  phaseOffset?: number;
}

export interface InterpolatedPalette extends CustomPalette {
  highlight: string;
  washCenter: number;
  washWidth: number;
  washStrength: number;
  topAccentStrength: number;
  phaseOffset: number;
}

export interface GlassSettings {
  glassPattern: GlassPatternId;
  glassType: GlassTypeId;
  patternShape: number;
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

export interface SavedDesign {
  id: string;
  name: string;
  createdAt: number;
  colors: string[];
  highlight: string;
  pattern: PatternId;
  patternParams: PatternParamTuple;
  glassSettings: GlassSettings;
  speed: number;
  thumbnailDataUrl: string | null;
}

export interface PresetOverride {
  presetId: string;
  name?: string;
  updatedAt: number;
  colors: string[];
  highlight: string;
  pattern: PatternId;
  patternParams: PatternParamTuple;
  glassSettings: GlassSettings;
  speed: number;
}

export interface ResolvedPresetConfig {
  id: string;
  name: string;
  subtitle: string;
  layout: string;
  colors: string[];
  colorLeft: string;
  colorMid: string;
  colorAccent: string;
  colorHighlight: string;
  rightReturnColor: string;
  creviceTint: string;
  washCenter: number;
  washWidth: number;
  washStrength: number;
  topAccentStrength: number;
  phaseOffset: number;
  pattern: PatternId;
  patternParams: PatternParamTuple;
  glassSettings: GlassSettings;
  speed: number;
  isModified: boolean;
}

export interface ParsedRoute {
  view: 'showcase' | 'studio';
  editPresetId: string | null;
  editDesignId: string | null;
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
/** Calm, clearly visible ambient motion rate used on the Main Showcase page */
export const SHOWCASE_DRIFT_RATE = 0.42;

export const MIN_REFRACTION = 0.0;
export const MAX_REFRACTION = 4.0;
export const DEFAULT_REFRACTION = 1.6;

export const DEFAULT_GLASS_SETTINGS: GlassSettings = {
  glassPattern: DEFAULT_GLASS_PATTERN_ID,
  glassType: DEFAULT_GLASS_TYPE_ID,
  patternShape: 1.0,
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

export function normalizeGlassPatternId(
  value: string | null | undefined,
  fallback: GlassPatternId = DEFAULT_GLASS_PATTERN_ID,
): GlassPatternId {
  const clean = String(value || '')
    .trim()
    .toLowerCase() as GlassPatternId;
  return (GLASS_PATTERN_IDS as readonly string[]).includes(clean) ? clean : fallback;
}

export function normalizeGlassTypeId(
  value: string | null | undefined,
  fallback: GlassTypeId = DEFAULT_GLASS_TYPE_ID,
): GlassTypeId {
  const clean = String(value || '')
    .trim()
    .toLowerCase() as GlassTypeId;
  return (GLASS_TYPE_IDS as readonly string[]).includes(clean) ? clean : fallback;
}

export function clampGlassSettings(partial: Partial<GlassSettings> = {}): GlassSettings {
  return {
    glassPattern: normalizeGlassPatternId(partial.glassPattern, DEFAULT_GLASS_SETTINGS.glassPattern),
    glassType: normalizeGlassTypeId(partial.glassType, DEFAULT_GLASS_SETTINGS.glassType),
    patternShape: clampRange(
      partial.patternShape ?? DEFAULT_GLASS_SETTINGS.patternShape,
      0.2,
      2.5,
      DEFAULT_GLASS_SETTINGS.patternShape,
    ),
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

  const rawGlassPattern = params.get('glassPattern');
  if (rawGlassPattern) glassOverrides.glassPattern = normalizeGlassPatternId(rawGlassPattern);

  const rawGlassType = params.get('glassType');
  if (rawGlassType) glassOverrides.glassType = normalizeGlassTypeId(rawGlassType);

  const rawPatternShape = parseFiniteParam(params, 'patternShape');
  if (rawPatternShape !== null) glassOverrides.patternShape = rawPatternShape;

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
    solar_caustics: getDefaultPatternParams('solar_caustics'),
    spiral_vortex: getDefaultPatternParams('spiral_vortex'),
    chromatic_dunes: getDefaultPatternParams('chromatic_dunes'),
  };
}

export function clampPatternParams(
  patternId: PatternId,
  values: Partial<readonly number[]> | PatternParamTuple = [],
): PatternParamTuple {
  const specs = PATTERN_CONTROL_SPECS[patternId] || PATTERN_CONTROL_SPECS[DEFAULT_PATTERN_ID];
  return [0, 1, 2, 3].map((i) => {
    const spec = specs[i];
    const decimals = spec.unit === 'count' ? 0 : spec.unit === 'degrees' ? 1 : 2;
    const raw = values[i] ?? spec.defaultValue;
    return clampRange(Number(raw), spec.min, spec.max, spec.defaultValue, decimals);
  }) as PatternParamTuple;
}

export function formatPatternParamValue(spec: PatternControlDef, value: number): string {
  const decimals = spec.unit === 'count' ? 0 : spec.unit === 'degrees' ? 1 : 2;
  const clamped = clampRange(value, spec.min, spec.max, spec.defaultValue, decimals);
  if (spec.unit === 'degrees') return `${clamped.toFixed(1)}°`;
  if (spec.unit === 'count') return `${Math.round(clamped)} ${spec.countSuffix || ''}`.trim();
  return `${clamped.toFixed(2)}×`;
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

/**
 * Parse a manually typed hex string (#RRGGBB, RRGGBB, or optionally #RGB / RGB shorthand).
 * Returns normalized uppercase #RRGGBB or null if invalid/incomplete.
 */
export function parseHexColorInput(raw: string, allowShorthand = true): string | null {
  const clean = String(raw || '')
    .trim()
    .replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`;
  }
  if (allowShorthand && /^[0-9a-fA-F]{3}$/.test(clean)) {
    const expanded = clean
      .split('')
      .map((ch) => ch + ch)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  return null;
}

function normalizeHex(hex: string, fallback = '#7B64FA'): string {
  return parseHexColorInput(hex, true) || fallback;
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
 * from 2 to 8 user-chosen wave colors plus a dedicated highlight stop.
 */
export function deriveMultiColorPalette(
  inputColors: readonly string[],
  highlight: string,
): CustomPalette {
  const cleaned = inputColors
    .map((c) => parseHexColorInput(c, true))
    .filter((c): c is string => c !== null)
    .slice(0, MAX_PALETTE_COLORS);

  while (cleaned.length < MIN_PALETTE_COLORS) {
    cleaned.push(cleaned.length === 0 ? '#7B64FA' : '#7D74FF');
  }

  const colorLeft = cleaned[0];
  const colorMid = cleaned[Math.min(1, cleaned.length - 1)];
  const colorAccent = cleaned[cleaned.length - 1];
  const colorHighlight = normalizeHex(highlight, '#FAFEFF');

  const last = hexToRgb(cleaned[cleaned.length - 1]);
  const prev = hexToRgb(cleaned[Math.max(0, cleaned.length - 2)]);
  const rightReturnColor = rgbToHex(
    last[0] * 0.72 + prev[0] * 0.28,
    last[1] * 0.72 + prev[1] * 0.28,
    last[2] * 0.72 + prev[2] * 0.28,
  );

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  for (const hex of cleaned) {
    const [r, g, b] = hexToRgb(hex);
    sumR += r;
    sumG += g;
    sumB += b;
  }
  const n = cleaned.length;
  const [mh, ms, ml] = rgbToHsl(sumR / n, sumG / n, sumB / n);
  const creviceTint = hslToHex(
    mh,
    Math.min(0.88, Math.max(0.36, ms * 1.12)),
    Math.max(0.36, Math.min(0.66, ml * 0.84)),
  );

  return {
    colors: cleaned,
    colorLeft,
    colorMid,
    colorAccent,
    colorHighlight,
    rightReturnColor,
    creviceTint,
  };
}

/**
 * Derive balanced supporting shader colors from 4 classic stops (Primary, Secondary, Accent, Highlight).
 */
export function deriveCustomPalette(
  primary: string,
  secondary: string,
  accent: string,
  highlight: string,
): CustomPalette {
  return deriveMultiColorPalette([primary, secondary, accent], highlight);
}

function srgbChannelToLinear(c: number): number {
  const clamped = Math.max(0, Math.min(1, c));
  return clamped <= 0.04045 ? clamped / 12.92 : ((clamped + 0.055) / 1.055) ** 2.4;
}

function linearChannelToSrgb(l: number): number {
  const clamped = Math.max(0, Math.min(1, l));
  return clamped <= 0.0031308
    ? clamped * 12.92
    : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

function clampUnit(t: number): number {
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.min(1, t));
}

/**
 * Gamma-aware (linear-light sRGB -> linear -> mix -> sRGB) hex color interpolation
 * so chromatic transitions stay radiant instead of dipping into muddy gray midpoints.
 */
export function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const parsedA = parseHexColorInput(hexA, true);
  const parsedB = parseHexColorInput(hexB, true);
  const normA = parsedA ?? parsedB ?? '#7B64FA';
  const normB = parsedB ?? normA;

  const u = clampUnit(t);
  if (u <= 0) return normA;
  if (u >= 1) return normB;
  if (normA === normB) return normA;

  const [rA, gA, bA] = hexToRgb(normA);
  const [rB, gB, bB] = hexToRgb(normB);

  const linR = srgbChannelToLinear(rA / 255) * (1 - u) + srgbChannelToLinear(rB / 255) * u;
  const linG = srgbChannelToLinear(gA / 255) * (1 - u) + srgbChannelToLinear(gB / 255) * u;
  const linB = srgbChannelToLinear(bA / 255) * (1 - u) + srgbChannelToLinear(bB / 255) * u;

  return rgbToHex(
    linearChannelToSrgb(linR) * 255,
    linearChannelToSrgb(linG) * 255,
    linearChannelToSrgb(linB) * 255,
  );
}

function sampleStopArray(stops: readonly string[], pos: number): string {
  if (stops.length <= 1) return stops[0] ?? '#7B64FA';
  const scaled = clampUnit(pos) * (stops.length - 1);
  const i0 = Math.floor(scaled);
  const i1 = Math.min(stops.length - 1, i0 + 1);
  const frac = scaled - i0;
  if (frac <= 0 || i0 === i1) return stops[i0];
  return lerpHexColor(stops[i0], stops[i1], frac);
}

/**
 * Smoothly interpolate two color stop arrays of identical or differing lengths
 * by sampling both along [0, 1] at max(lenA, lenB) positions (capped at 8 stops).
 */
export function interpolateColorStops(
  colorsA: readonly string[],
  colorsB: readonly string[],
  t: number,
): string[] {
  const cleanA = (Array.isArray(colorsA) ? colorsA : [])
    .map((c) => parseHexColorInput(c, true))
    .filter((c): c is string => c !== null)
    .slice(0, MAX_PALETTE_COLORS);
  const cleanB = (Array.isArray(colorsB) ? colorsB : [])
    .map((c) => parseHexColorInput(c, true))
    .filter((c): c is string => c !== null)
    .slice(0, MAX_PALETTE_COLORS);

  if (cleanA.length === 0 && cleanB.length === 0) {
    return ['#7B64FA', '#7D74FF'];
  }
  const stopsA = cleanA.length > 0 ? cleanA : cleanB;
  const stopsB = cleanB.length > 0 ? cleanB : cleanA;

  const count = Math.min(MAX_PALETTE_COLORS, Math.max(stopsA.length, stopsB.length));
  const u = clampUnit(t);
  const out: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const pos = count <= 1 ? 0 : i / (count - 1);
    const colA = sampleStopArray(stopsA, pos);
    const colB = sampleStopArray(stopsB, pos);
    out.push(lerpHexColor(colA, colB, u));
  }
  return out;
}

function normalizePaletteInput(input: PaletteInput | null | undefined): InterpolatedPalette {
  const p = input && typeof input === 'object' ? input : {};
  const rawColors =
    Array.isArray(p.colors) && p.colors.length > 0
      ? p.colors
      : [p.colorLeft, p.colorMid, p.colorAccent].filter(
          (c): c is string => typeof c === 'string' && c.length > 0,
        );
  const rawHighlight = p.colorHighlight ?? p.highlight ?? '#FAFEFF';
  const derived = deriveMultiColorPalette(rawColors, rawHighlight);

  const colorLeft = parseHexColorInput(p.colorLeft || '', true) ?? derived.colorLeft;
  const colorMid = parseHexColorInput(p.colorMid || '', true) ?? derived.colorMid;
  const colorAccent = parseHexColorInput(p.colorAccent || '', true) ?? derived.colorAccent;
  const colorHighlight = derived.colorHighlight;
  const rightReturnColor = parseHexColorInput(p.rightReturnColor || '', true) ?? derived.rightReturnColor;
  const creviceTint = parseHexColorInput(p.creviceTint || '', true) ?? derived.creviceTint;

  return {
    colors: derived.colors,
    colorLeft,
    colorMid,
    colorAccent,
    colorHighlight,
    highlight: colorHighlight,
    rightReturnColor,
    creviceTint,
    washCenter: Number.isFinite(p.washCenter) ? Number(p.washCenter) : 0.6,
    washWidth: Number.isFinite(p.washWidth) ? Number(p.washWidth) : 0.12,
    washStrength: Number.isFinite(p.washStrength) ? Number(p.washStrength) : 0.64,
    topAccentStrength: Number.isFinite(p.topAccentStrength) ? Number(p.topAccentStrength) : 0.34,
    phaseOffset: Number.isFinite(p.phaseOffset) ? Number(p.phaseOffset) : 0,
  };
}

/**
 * Smoothly interpolate two full or partial studio palettes into a shader-ready palette object.
 */
export function interpolatePalettes(
  paletteA: PaletteInput,
  paletteB: PaletteInput,
  t: number,
): InterpolatedPalette {
  const u = clampUnit(t);
  const a = normalizePaletteInput(paletteA);
  const b = normalizePaletteInput(paletteB);

  const colors = interpolateColorStops(a.colors, b.colors, u);
  const colorLeft = lerpHexColor(a.colorLeft, b.colorLeft, u);
  const colorMid = lerpHexColor(a.colorMid, b.colorMid, u);
  const colorAccent = lerpHexColor(a.colorAccent, b.colorAccent, u);
  const colorHighlight = lerpHexColor(a.colorHighlight, b.colorHighlight, u);
  const rightReturnColor = lerpHexColor(a.rightReturnColor, b.rightReturnColor, u);
  const creviceTint = lerpHexColor(a.creviceTint, b.creviceTint, u);

  return {
    colors,
    colorLeft,
    colorMid,
    colorAccent,
    colorHighlight,
    highlight: colorHighlight,
    rightReturnColor,
    creviceTint,
    washCenter: a.washCenter + (b.washCenter - a.washCenter) * u,
    washWidth: a.washWidth + (b.washWidth - a.washWidth) * u,
    washStrength: a.washStrength + (b.washStrength - a.washStrength) * u,
    topAccentStrength: a.topAccentStrength + (b.topAccentStrength - a.topAccentStrength) * u,
    phaseOffset: a.phaseOffset + (b.phaseOffset - a.phaseOffset) * u,
  };
}

/**
 * Linearly interpolate two 4-number pattern parameter tuples.
 */
export function interpolatePatternParams(
  paramsA: readonly number[],
  paramsB: readonly number[],
  t: number,
): PatternParamTuple {
  const u = clampUnit(t);
  const tuple: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const rawA = paramsA?.[i];
    const rawB = paramsB?.[i];
    const hasA = rawA !== undefined && rawA !== null && Number.isFinite(Number(rawA));
    const hasB = rawB !== undefined && rawB !== null && Number.isFinite(Number(rawB));
    const a = hasA ? Number(rawA) : hasB ? Number(rawB) : 1;
    const b = hasB ? Number(rawB) : a;
    tuple.push(a + (b - a) * u);
  }
  return tuple as PatternParamTuple;
}

/**
 * Suggest a fresh complementary studio pastel color based on the existing color stops.
 */
export function suggestNextPaletteColor(existingColors: readonly string[]): string {
  if (!existingColors.length) return '#7B64FA';
  const hues = existingColors
    .map((hex) => rgbToHsl(...hexToRgb(normalizeHex(hex)))[0])
    .sort((a, b) => a - b);

  // Pick midpoint of the largest hue gap on the 360° color wheel so the new stop stands out harmoniously
  let bestHue = (hues[hues.length - 1] + 137.5) % 360;
  if (hues.length >= 2) {
    let maxGap = -1;
    for (let i = 0; i < hues.length; i += 1) {
      const a = hues[i];
      const b = i === hues.length - 1 ? hues[0] + 360 : hues[i + 1];
      const gap = b - a;
      if (gap > maxGap) {
        maxGap = gap;
        bestHue = (a + gap * 0.5) % 360;
      }
    }
  } else {
    bestHue = (hues[0] + 68) % 360;
  }

  return hslToHex(bestHue, 0.84, 0.72);
}

/**
 * Generate a fresh harmonious studio pastel palette with N wave colors (2..8) plus a matching Highlight.
 */
export function generateHarmoniousPalette(seed?: number, colorCount = 3): CustomPalette {
  const count = Math.max(MIN_PALETTE_COLORS, Math.min(MAX_PALETTE_COLORS, Math.round(colorCount)));
  const unit = seed !== undefined && Number.isFinite(seed)
    ? Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1
    : Math.random();
  const unit2 = seed !== undefined && Number.isFinite(seed)
    ? Math.abs(Math.sin((seed + 1.37) * 78.233) * 19341.123) % 1
    : Math.random();

  const baseHue = unit * 360;
  const totalArc = count <= 3 ? 95 + unit2 * 70 : Math.min(315, 130 + count * 28 + unit2 * 40);
  const colors: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const frac = count === 1 ? 0 : i / (count - 1);
    const hue = baseHue + frac * totalArc;
    const isLightStop = i === count - 1 && count <= 4;
    const sat = isLightStop ? 0.82 : 0.84;
    const light = isLightStop ? 0.85 : 0.66 + (i % 2) * 0.06;
    colors.push(hslToHex(hue, sat, light));
  }

  const highlight = hslToHex(baseHue + totalArc * 0.45, 0.65, 0.985);
  return deriveMultiColorPalette(colors, highlight);
}

/**
 * Immutably reorder a color stop from fromIndex to toIndex.
 */
export function reorderPaletteColors(
  colors: readonly string[],
  fromIndex: number,
  toIndex: number,
): string[] {
  const list = [...colors];
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return list;
  }
  const [moved] = list.splice(fromIndex, 1);
  list.splice(toIndex, 0, moved);
  return list;
}

/**
 * Build a normalized SavedDesign entry ready for localStorage persistence.
 */
export function createSavedDesign(input: {
  id?: string;
  name?: string;
  createdAt?: number;
  colors: readonly string[];
  highlight: string;
  pattern: PatternId;
  patternParams: PatternParamTuple;
  glassSettings: Partial<GlassSettings>;
  speed?: number;
  thumbnailDataUrl?: string | null;
}): SavedDesign {
  const palette = deriveMultiColorPalette(input.colors, input.highlight);
  const pattern = normalizePatternId(input.pattern, DEFAULT_PATTERN_ID) || DEFAULT_PATTERN_ID;
  const cleanName = String(input.name || '').trim().slice(0, 48) || 'Saved Design';
  const id =
    String(input.id || '').trim() ||
    `design_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const thumb =
    typeof input.thumbnailDataUrl === 'string' && input.thumbnailDataUrl.startsWith('data:image/')
      ? input.thumbnailDataUrl
      : null;

  return {
    id,
    name: cleanName,
    createdAt: Number.isFinite(input.createdAt) ? Number(input.createdAt) : Date.now(),
    colors: palette.colors,
    highlight: palette.colorHighlight,
    pattern,
    patternParams: clampPatternParams(pattern, input.patternParams),
    glassSettings: clampGlassSettings(input.glassSettings),
    speed: clampSpeed(input.speed ?? 1.0),
    thumbnailDataUrl: thumb,
  };
}

/**
 * Safely parse and sanitize an unknown persisted object from localStorage into a SavedDesign.
 */
export function sanitizeSavedDesign(raw: unknown): SavedDesign | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.colors) || obj.colors.length < MIN_PALETTE_COLORS) return null;

  const pattern = normalizePatternId(String(obj.pattern || ''), DEFAULT_PATTERN_ID) || DEFAULT_PATTERN_ID;
  return createSavedDesign({
    id: typeof obj.id === 'string' ? obj.id : undefined,
    name: typeof obj.name === 'string' ? obj.name : 'Saved Design',
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
    colors: obj.colors.map((c) => String(c)),
    highlight: typeof obj.highlight === 'string' ? obj.highlight : '#FAFEFF',
    pattern,
    patternParams: Array.isArray(obj.patternParams)
      ? (obj.patternParams.map(Number) as PatternParamTuple)
      : getDefaultPatternParams(pattern),
    glassSettings:
      obj.glassSettings && typeof obj.glassSettings === 'object'
        ? (obj.glassSettings as Partial<GlassSettings>)
        : {},
    speed: typeof obj.speed === 'number' ? obj.speed : 1.0,
    thumbnailDataUrl: typeof obj.thumbnailDataUrl === 'string' ? obj.thumbnailDataUrl : null,
  });
}

/**
 * Create a sanitized PresetOverride for modifying a built-in showcase preset.
 */
export function createPresetOverride(input: {
  presetId: string;
  name?: string;
  updatedAt?: number;
  colors: readonly string[];
  highlight: string;
  pattern: PatternId;
  patternParams: PatternParamTuple;
  glassSettings: Partial<GlassSettings>;
  speed?: number;
}): PresetOverride {
  const palette = deriveMultiColorPalette(input.colors, input.highlight);
  const pattern = normalizePatternId(input.pattern, DEFAULT_PATTERN_ID) || DEFAULT_PATTERN_ID;
  const cleanName = typeof input.name === 'string' ? input.name.trim().slice(0, 48) : '';

  return {
    presetId: String(input.presetId || '').trim(),
    ...(cleanName ? { name: cleanName } : {}),
    updatedAt: Number.isFinite(input.updatedAt) ? Number(input.updatedAt) : Date.now(),
    colors: palette.colors,
    highlight: palette.colorHighlight,
    pattern,
    patternParams: clampPatternParams(pattern, input.patternParams),
    glassSettings: clampGlassSettings(input.glassSettings),
    speed: clampSpeed(input.speed ?? 1.0),
  };
}

/**
 * Safely parse and sanitize an unknown persisted PresetOverride object.
 */
export function sanitizePresetOverride(raw: unknown, fallbackPresetId = ''): PresetOverride | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const presetId = typeof obj.presetId === 'string' && obj.presetId.trim() ? obj.presetId.trim() : fallbackPresetId;
  if (!presetId) return null;
  if (!Array.isArray(obj.colors) || obj.colors.length < MIN_PALETTE_COLORS) return null;

  const pattern = normalizePatternId(String(obj.pattern || ''), DEFAULT_PATTERN_ID) || DEFAULT_PATTERN_ID;
  return createPresetOverride({
    presetId,
    name: typeof obj.name === 'string' ? obj.name : undefined,
    updatedAt: typeof obj.updatedAt === 'number' ? obj.updatedAt : Date.now(),
    colors: obj.colors.map((c) => String(c)),
    highlight: typeof obj.highlight === 'string' ? obj.highlight : '#FAFEFF',
    pattern,
    patternParams: Array.isArray(obj.patternParams)
      ? (obj.patternParams.map(Number) as PatternParamTuple)
      : getDefaultPatternParams(pattern),
    glassSettings:
      obj.glassSettings && typeof obj.glassSettings === 'object'
        ? (obj.glassSettings as Partial<GlassSettings>)
        : {},
    speed: typeof obj.speed === 'number' ? obj.speed : 1.0,
  });
}

/**
 * Sanitize a persisted Record<presetId, PresetOverride> map from localStorage.
 */
export function sanitizePresetOverridesMap(raw: unknown): Record<string, PresetOverride> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, PresetOverride> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const clean = sanitizePresetOverride(value, key);
    if (clean) {
      result[clean.presetId] = clean;
    }
  }
  return result;
}

/**
 * Merge a base theme definition with an optional user PresetOverride into a complete renderable config.
 */
export function resolvePresetConfig(
  baseTheme: {
    id: string;
    name: string;
    subtitle?: string;
    layout?: string;
    colorLeft: string;
    colorMid: string;
    colorAccent: string;
    colorHighlight: string;
    rightReturnColor: string;
    creviceTint: string;
    washCenter?: number;
    washWidth?: number;
    washStrength?: number;
    topAccentStrength?: number;
    phaseOffset?: number;
    defaultPattern?: string;
    defaultPatternParams?: readonly number[];
    defaultGlassSettings?: Partial<Record<keyof GlassSettings, unknown>>;
  },
  override?: PresetOverride | null,
): ResolvedPresetConfig {
  const defaultPattern = normalizePatternId(baseTheme.defaultPattern, DEFAULT_PATTERN_ID) || DEFAULT_PATTERN_ID;
  const defaultParams = clampPatternParams(
    defaultPattern,
    baseTheme.defaultPatternParams || getDefaultPatternParams(defaultPattern),
  );
  const defaultGlass = clampGlassSettings(
    (baseTheme.defaultGlassSettings as Partial<GlassSettings> | undefined) || DEFAULT_GLASS_SETTINGS,
  );

  if (!override) {
    return {
      id: baseTheme.id,
      name: baseTheme.name,
      subtitle: baseTheme.subtitle || '',
      layout: baseTheme.layout || 'wide',
      colors: [baseTheme.colorLeft, baseTheme.colorMid, baseTheme.colorAccent],
      colorLeft: baseTheme.colorLeft,
      colorMid: baseTheme.colorMid,
      colorAccent: baseTheme.colorAccent,
      colorHighlight: baseTheme.colorHighlight,
      rightReturnColor: baseTheme.rightReturnColor,
      creviceTint: baseTheme.creviceTint,
      washCenter: baseTheme.washCenter ?? 0.6,
      washWidth: baseTheme.washWidth ?? 0.12,
      washStrength: baseTheme.washStrength ?? 0.64,
      topAccentStrength: baseTheme.topAccentStrength ?? 0.34,
      phaseOffset: baseTheme.phaseOffset ?? 0,
      pattern: defaultPattern,
      patternParams: defaultParams,
      glassSettings: defaultGlass,
      speed: 1.0,
      isModified: false,
    };
  }

  const derived = deriveMultiColorPalette(override.colors, override.highlight);
  return {
    id: baseTheme.id,
    name: override.name || baseTheme.name,
    subtitle: baseTheme.subtitle || '',
    layout: baseTheme.layout || 'wide',
    colors: derived.colors,
    colorLeft: derived.colorLeft,
    colorMid: derived.colorMid,
    colorAccent: derived.colorAccent,
    colorHighlight: derived.colorHighlight,
    rightReturnColor: derived.rightReturnColor,
    creviceTint: derived.creviceTint,
    washCenter: baseTheme.washCenter ?? 0.6,
    washWidth: baseTheme.washWidth ?? 0.12,
    washStrength: baseTheme.washStrength ?? 0.64,
    topAccentStrength: baseTheme.topAccentStrength ?? 0.34,
    phaseOffset: baseTheme.phaseOffset ?? 0,
    pattern: override.pattern,
    patternParams: clampPatternParams(override.pattern, override.patternParams),
    glassSettings: clampGlassSettings(override.glassSettings),
    speed: clampSpeed(override.speed ?? 1.0),
    isModified: true,
  };
}

/**
 * Parse a URL hash route for the two-page Showcase / Studio navigation.
 * Supports `#/`, `#/studio`, `#/studio?editPreset=<id>`, `#/studio?editDesign=<id>`.
 */
export function parseRouteHash(hash: string): ParsedRoute {
  const clean = String(hash || '').replace(/^#/, '');
  const [rawPath, rawQuery = ''] = clean.split('?');
  const normalizedPath = rawPath.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (normalizedPath === 'studio') {
    const params = new URLSearchParams(rawQuery);
    const editPresetId = params.get('editPreset')?.trim() || null;
    const editDesignId = params.get('editDesign')?.trim() || null;
    return {
      view: 'studio',
      editPresetId,
      editDesignId,
    };
  }
  return {
    view: 'showcase',
    editPresetId: null,
    editDesignId: null,
  };
}

/**
 * Compute a gently bounded effective aspect ratio for flute density calculations
 * so tall portrait and square cards retain crisp architectural rib proportions.
 */
export function computeEffectiveAspect(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return 3.55;
  }
  return Math.max(1.25, Math.min(4.2, width / height));
}

export type ExportCategory = 'landscape' | 'vertical' | 'social' | 'ultrawide';
export type ExportFormat = 'mp4' | 'webm' | 'png' | 'jpeg';
export type ExportLayer = 'combined' | 'wave_only' | 'glass_only';
export type ExportQuality = 'standard' | 'high' | 'master';

export interface ExportResolutionPreset {
  id: string;
  label: string;
  sublabel: string;
  category: ExportCategory;
  width: number;
  height: number;
}

export const EXPORT_RESOLUTION_PRESETS: readonly ExportResolutionPreset[] = [
  // Landscape (16:9)
  { id: 'hd_720p', label: '720p HD', sublabel: '1280×720 · 16:9', category: 'landscape', width: 1280, height: 720 },
  { id: 'fhd_1080p', label: '1080p Full HD', sublabel: '1920×1080 · 16:9', category: 'landscape', width: 1920, height: 1080 },
  { id: 'qhd_1440p', label: '1440p QHD', sublabel: '2560×1440 · 16:9', category: 'landscape', width: 2560, height: 1440 },
  { id: 'uhd_4k', label: '4K UHD', sublabel: '3840×2160 · 16:9', category: 'landscape', width: 3840, height: 2160 },

  // Vertical / Mobile (9:16)
  { id: 'vert_720p', label: 'Vertical HD', sublabel: '720×1280 · 9:16', category: 'vertical', width: 720, height: 1280 },
  { id: 'vert_1080p', label: 'Reels / TikTok', sublabel: '1080×1920 · 9:16', category: 'vertical', width: 1080, height: 1920 },
  { id: 'vert_1440p', label: 'Mobile QHD', sublabel: '1440×2560 · 9:16', category: 'vertical', width: 1440, height: 2560 },
  { id: 'vert_4k', label: '4K Vertical', sublabel: '2160×3840 · 9:16', category: 'vertical', width: 2160, height: 3840 },

  // Social & Portrait
  { id: 'square_1080', label: 'Square 1:1', sublabel: '1080×1080 · 1:1', category: 'social', width: 1080, height: 1080 },
  { id: 'ig_portrait', label: 'Portrait 4:5', sublabel: '1080×1350 · 4:5', category: 'social', width: 1080, height: 1350 },
  { id: 'classic_4_3', label: 'Classic 4:3', sublabel: '1440×1080 · 4:3', category: 'social', width: 1440, height: 1080 },
  { id: 'og_card', label: 'Social / OG Card', sublabel: '1200×630 · 1.9:1', category: 'social', width: 1200, height: 630 },

  // Web Banners & Ultrawide
  { id: 'hero_banner', label: 'Hero Banner', sublabel: '1920×540 · 3.55:1', category: 'ultrawide', width: 1920, height: 540 },
  { id: 'x_header', label: 'Header 3:1', sublabel: '1500×500 · 3:1', category: 'ultrawide', width: 1500, height: 500 },
  { id: 'ultrawide_21_9', label: 'Ultrawide 21:9', sublabel: '2560×1080 · 21:9', category: 'ultrawide', width: 2560, height: 1080 },
  { id: 'uwqhd', label: 'UWQHD', sublabel: '3440×1440 · 21:9', category: 'ultrawide', width: 3440, height: 1440 },
];

export const EXPORT_QUALITY_PRESETS: Record<ExportQuality, { label: string; bitrate: number; hint: string }> = {
  standard: { label: 'Standard', bitrate: 8_000_000, hint: '8 Mbps' },
  high: { label: 'High', bitrate: 18_000_000, hint: '18 Mbps' },
  master: { label: 'Master', bitrate: 35_000_000, hint: '35 Mbps' },
};

export const MIN_EXPORT_DIM = 256;
export const MAX_EXPORT_DIM = 3840;
export const MIN_EXPORT_DURATION = 1;
export const MAX_EXPORT_DURATION = 60;

/**
 * Clamp export pixel dimensions into safe [256, 3840] bounds.
 * When `forceEven` is true (required for H.264/VP9 YUV420 encoders), rounds to nearest even integer.
 */
export function clampExportDimensions(
  width: number,
  height: number,
  forceEven = true,
): { width: number; height: number } {
  const clampOne = (val: number, fallback: number) => {
    const safe = Number.isFinite(val) ? Math.round(val) : fallback;
    const bounded = Math.min(MAX_EXPORT_DIM, Math.max(MIN_EXPORT_DIM, safe));
    return forceEven ? Math.max(MIN_EXPORT_DIM, bounded - (bounded % 2)) : bounded;
  };
  return {
    width: clampOne(width, 1920),
    height: clampOne(height, 1080),
  };
}

export function clampExportDuration(seconds: number): number {
  return clampRange(seconds, MIN_EXPORT_DURATION, MAX_EXPORT_DURATION, 8, 1);
}

/**
 * Format a concise human-readable aspect ratio string (e.g. "16:9", "9:16", "1:1", "3.55:1").
 */
export function formatAspectRatioLabel(width: number, height: number): string {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return '16:9';
  }
  const w = Math.round(width);
  const h = Math.round(height);
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(w, h);
  const rw = w / d;
  const rh = h / d;
  if (rw <= 25 && rh <= 25) {
    return `${rw}:${rh}`;
  }
  const ratio = w / h;
  if (ratio >= 1) {
    return `${ratio.toFixed(2).replace(/\.00$/, '')}:1`;
  }
  return `1:${(h / w).toFixed(2).replace(/\.00$/, '')}`;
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
