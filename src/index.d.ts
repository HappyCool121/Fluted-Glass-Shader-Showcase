import type {
  CustomPalette,
  ExportCategory,
  ExportFormat,
  ExportLayer,
  ExportQuality,
  ExportResolutionPreset,
  GlassPatternId,
  GlassPatternUiMeta,
  GlassSettings,
  GlassTypeId,
  InterpolatedPalette,
  PaletteInput,
  PatternControlDef,
  PatternId,
  PatternParamTuple,
  ResolvedPresetConfig,
} from './bannerMath.ts';

export type {
  CustomPalette,
  ExportCategory,
  ExportFormat,
  ExportLayer,
  ExportQuality,
  ExportResolutionPreset,
  GlassPatternId,
  GlassPatternUiMeta,
  GlassSettings,
  GlassTypeId,
  InterpolatedPalette,
  PaletteInput,
  PatternControlDef,
  PatternId,
  PatternParamTuple,
  ResolvedPresetConfig,
};

export type PresetId =
  | 'cyber_violet'
  | 'rose_pearl'
  | 'solar_peach'
  | 'mint_sky'
  | 'sunset_orchid'
  | 'cobalt_glacier'
  | 'matcha_lime'
  | 'lagoon_iris'
  | 'amber_velvet'
  | 'arctic_prism'
  | 'nocturne_lilac'
  | 'coral_mirage';

export type FlutedRenderMode = 'combined' | 'wave_only' | 'glass_only';

export interface StudioRecipeJson {
  colorWave?: {
    preset?: PresetId | string | null;
    pattern?: PatternId | string;
    patternParams?: PatternParamTuple | Record<string, number>;
    waveWhite?: number;
    speed?: number;
    colors?: readonly string[];
    highlight?: string;
  };
  glassOptics?: Partial<Omit<GlassSettings, 'waveWhite'>>;
}

export interface FlutedSurfaceOptions {
  /** Built-in curated preset ID (defaults to 'cyber_violet'). */
  preset?: PresetId | string;
  /** Exact JSON payload copied from Studio's "Copy JSON" button. */
  recipe?: StudioRecipeJson;

  /** 2–8 hex color stops (e.g. ['#7B64FA', '#7D74FF', '#A6EEFF']). */
  colors?: readonly string[];
  /** Specular highlight tint hex (e.g. '#FAFEFF'). */
  highlight?: string;
  /** Procedural animated wave pattern ID. */
  pattern?: PatternId | string;
  /** 4-number tuple or named parameter object for the active wave pattern. */
  patternParams?: PatternParamTuple | Record<string, number>;
  /** Full or partial glass optical settings object. */
  glassSettings?: Partial<GlassSettings>;

  // Flat glass optical overrides (convenience shorthands)
  glassPattern?: GlassPatternId | string;
  glassType?: GlassTypeId | string;
  patternShape?: number;
  refraction?: number;
  ribCurve?: number;
  divisionStrength?: number;
  fluteCount?: number;
  angleDeg?: number;
  curvature?: number;
  highlightStrength?: number;
  waveWhite?: number;
  frost?: number;
  glassEnabled?: boolean;

  /** Motion speed multiplier in [0.25, 2.0]. */
  speed?: number;
  /** Phase offset in radians/units for staggering multiple cards on one page. */
  phaseOffset?: number;
  /** Enable mathematically seamless looping over `loopDuration` seconds. */
  seamlessLoop?: boolean;
  /** Exact loop period in seconds when `seamlessLoop` is true (default 8). */
  loopDuration?: number;

  /** Layer to render: full two-pass combined, Pass 1 wave only, or Pass 2 neutral glass optics. */
  renderMode?: FlutedRenderMode;
  /** Keep rib proportions architectural on portrait/square cards (default true). */
  aspectAwareFlutes?: boolean;
  /** Shader antialiased rounded corner radius in CSS px (default 0; use CSS overflow:hidden or match border-radius). */
  cornerRadiusPx?: number;
  /** Cap devicePixelRatio for performance (default 2). */
  maxDpr?: number;
  /** Automatically pause rAF when scrolled out of viewport via IntersectionObserver (default true). */
  pauseWhenOffscreen?: boolean;
  /** Respect OS `prefers-reduced-motion: reduce` by pausing motion (default true). */
  respectReducedMotion?: boolean;
  /** Start animating immediately on mount (default true). */
  autoPlay?: boolean;
  /** Initial shader time in seconds (default 0). */
  initialTime?: number;
  /** Keep WebGL drawing buffer intact between frames for external screenshot capture (default false). */
  preserveDrawingBuffer?: boolean;

  /** Optional custom video or image URL to refract behind the fluted glass pane. */
  mediaUrl?: string | null;
  /** Explicit media type hint if `mediaUrl` has no file extension. */
  mediaType?: 'video' | 'image' | null;
  /** Custom media framing mode (default 'cover'). */
  mediaFitMode?: 'cover' | 'contain';
  /** Use neutral studio glass lighting over custom media instead of palette tinting (default true). */
  mediaNeutralGlass?: boolean;
}

export type PaletteRef = PresetId | string | PaletteInput;

export interface FlutedMorphStateOptions {
  /** Primary palette: preset ID string or full/partial palette object. */
  paletteA?: PaletteRef;
  /** Optional secondary palette to blend toward using `paletteMix`. */
  paletteB?: PaletteRef | null;
  /** Blend factor in [0, 1] from `paletteA` to `paletteB`. */
  paletteMix?: number;
  /** Primary procedural wave pattern ID. */
  pattern?: PatternId | string;
  /** Optional 4-number tuple or named parameter object for `pattern`. */
  patternParams?: PatternParamTuple | Record<string, number>;
  /** Optional secondary procedural wave pattern ID (or `null` to disable crossfade). */
  patternNext?: PatternId | string | null;
  /** Optional 4-number tuple or named parameter object for `patternNext`. */
  patternParamsNext?: PatternParamTuple | Record<string, number>;
  /** Crossfade factor in [0, 1] from `pattern` to `patternNext`. */
  patternBlend?: number;
  /** Live media-to-procedural crossfade weight in [0, 1] (0 = pure procedural, 1 = pure media). */
  mediaBlend?: number;
  /**
   * Optional neutral studio glass weight in [0, 1].
   * When omitted (or `null`) and media is active, auto-scales with `mediaBlend * (mediaNeutralGlass ? 0.88 : 0.0)`.
   */
  neutralGlass?: number | null;
  /** Optional partial glass optical overrides applied in place. */
  glassSettings?: Partial<GlassSettings>;
}

export interface FlutedMediaElementOptions {
  /** Initial media blend factor in [0, 1]. */
  blend?: number;
  /** Media framing mode ('cover' or 'contain'). */
  fitMode?: 'cover' | 'contain';
  /** Whether to auto-scale neutral studio glass reflections with `mediaBlend` (default true). */
  neutralGlass?: boolean;
}

export type FlutedTransitionTarget =
  | PresetId
  | string
  | {
      preset?: PresetId | string;
      palette?: PaletteRef;
      pattern?: PatternId | string;
      patternParams?: PatternParamTuple | Record<string, number>;
      mediaBlend?: number;
      glassSettings?: Partial<GlassSettings>;
    };

export interface FlutedTransitionOptions {
  /** Transition duration in milliseconds (default 650). */
  durationMs?: number;
  /** Optional easing function mapping linear t in [0, 1] to eased progress. */
  easing?: (t: number) => number;
}

export interface FlutedSurfaceState {
  presetId: string;
  palette: CustomPalette & {
    washCenter: number;
    washWidth: number;
    washStrength: number;
    topAccentStrength: number;
    phaseOffset: number;
  };
  pattern: PatternId;
  patternParams: PatternParamTuple;
  patternNext: PatternId | null;
  patternBlend: number;
  mediaBlend: number;
  mediaReady: boolean;
  glassSettings: GlassSettings;
  speed: number;
  renderMode: FlutedRenderMode;
  glassEnabled: boolean;
  seamlessLoop: boolean;
  loopDuration: number;
  time: number;
  playing: boolean;
  width: number;
  height: number;
}

export interface FlutedSurfaceHandle {
  readonly canvas: HTMLCanvasElement;
  update(nextOptions: FlutedSurfaceOptions): void;
  setMorphState(morphOpts: FlutedMorphStateOptions): void;
  setMediaElement(
    element: HTMLVideoElement | HTMLImageElement | null,
    opts?: FlutedMediaElementOptions,
  ): void;
  transitionTo(target: FlutedTransitionTarget, opts?: FlutedTransitionOptions): void;
  play(): void;
  pause(): void;
  setTime(seconds: number): void;
  resize(explicitWidth?: number, explicitHeight?: number): void;
  captureDataUrl(mimeType?: 'image/png' | 'image/jpeg' | 'image/webp', quality?: number): string;
  getState(): FlutedSurfaceState;
  dispose(): void;
}

export interface ThemePreset {
  id: PresetId;
  name: string;
  subtitle: string;
  layout: 'wide' | 'tall' | 'square' | 'half';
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
  defaultPattern: PatternId;
  defaultPatternParams: PatternParamTuple;
  defaultGlassSettings: GlassSettings;
}

export interface PatternRegistryItem {
  id: PatternId;
  index: number;
  name: string;
  description: string;
}

export interface GlassPatternRegistryItem {
  id: GlassPatternId;
  index: number;
  name: string;
  description: string;
}

export interface GlassTypeRegistryItem {
  id: GlassTypeId;
  index: number;
  name: string;
  description: string;
}

export function createFlutedSurface(
  containerEl: HTMLElement,
  options?: FlutedSurfaceOptions,
): FlutedSurfaceHandle;

export const FLUTED_VERTEX_SHADER: string;
export const BACKDROP_FRAGMENT_SHADER: string;
export const MEDIA_BACKDROP_FRAGMENT_SHADER: string;
export const FLUTED_GLASS_FRAGMENT_SHADER: string;

export const SHARED_GEOMETRY: {
  angle: number;
  fluteFreq: number;
  curvature: number;
  waveFreq: number;
  driftSpeed: number;
  aspectRatio: number;
};

export const THEMES: readonly ThemePreset[];
export const THEME_BY_ID: Record<string, ThemePreset>;
export const SHOWCASE_PRESET_IDS: readonly PresetId[];
export const SHOWCASE_THEMES: readonly ThemePreset[];

export const PATTERNS: readonly PatternRegistryItem[];
export const PATTERN_BY_ID: Record<string, PatternRegistryItem>;
export const GLASS_PATTERNS: readonly GlassPatternRegistryItem[];
export const GLASS_PATTERN_BY_ID: Record<string, GlassPatternRegistryItem>;
export const GLASS_TYPES: readonly GlassTypeRegistryItem[];
export const GLASS_TYPE_BY_ID: Record<string, GlassTypeRegistryItem>;

export function hexToSrgbTuple(hex: string): [number, number, number];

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
