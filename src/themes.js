/**
 * Shared fluted geometry constants and per-theme studio palette registry.
 * All banners share identical diagonal curvature, flute count, and lighting
 * direction, differing only in their spatial pastel palettes and highlight washes.
 */

export const SHARED_GEOMETRY = {
  /** Diagonal slant from vertical in radians (~26.5°, top-left to bottom-right) */
  angle: 0.462,
  /** Flute frequency across rotated perpendicular space (~12 visible ridges at 3.55:1) */
  fluteFreq: 3.92,
  /** Macro concave curvature strength toward bottom-left */
  curvature: 0.21,
  /** Along-flute wave frequency */
  waveFreq: 2.1,
  /** Baseline continuous drift speed */
  driftSpeed: 0.14,
  /** Target container aspect ratio */
  aspectRatio: 3.55,
};

/**
 * Convert a #RRGGBB hex color string into normalized sRGB [0..1] components.
 * Using explicit sRGB triplets avoids accidental double gamma/linear shifts
 * inside custom ShaderMaterial pipelines with NoToneMapping.
 *
 * @param {string} hex
 * @returns {[number, number, number]}
 */
export function hexToSrgbTuple(hex) {
  const clean = String(hex).trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  const intVal = parseInt(clean, 16);
  return [
    ((intVal >> 16) & 255) / 255,
    ((intVal >> 8) & 255) / 255,
    (intVal & 255) / 255,
  ];
}

export const THEMES = [
  {
    id: 'cyber_violet',
    name: 'Cyber Violet',
    colorLeft: '#7B64FA',
    colorMid: '#7D74FF',
    colorAccent: '#A6EEFF',
    colorHighlight: '#FAFEFF',
    rightReturnColor: '#7664FA',
    creviceTint: '#6B60DF',
    washCenter: 0.56,
    washWidth: 0.13,
    washStrength: 0.62,
    topAccentStrength: 0.72,
    phaseOffset: 0.24,
  },
  {
    id: 'rose_pearl',
    name: 'Rose Pearl',
    colorLeft: '#9A88FA',
    colorMid: '#F46FA4',
    colorAccent: '#F6D2EC',
    colorHighlight: '#FFF9FC',
    rightReturnColor: '#F374A8',
    creviceTint: '#C872AC',
    washCenter: 0.62,
    washWidth: 0.11,
    washStrength: 0.63,
    topAccentStrength: 0.28,
    phaseOffset: 0.14,
  },
  {
    id: 'solar_peach',
    name: 'Solar Peach',
    colorLeft: '#FAD04E',
    colorMid: '#F0776A',
    colorAccent: '#FCB474',
    colorHighlight: '#FFFDF8',
    rightReturnColor: '#F27F6C',
    creviceTint: '#E6915E',
    washCenter: 0.61,
    washWidth: 0.12,
    washStrength: 0.65,
    topAccentStrength: 0.24,
    phaseOffset: 0.30,
  },
  {
    id: 'mint_sky',
    name: 'Mint Sky',
    colorLeft: '#76E0B2',
    colorMid: '#5A95F6',
    colorAccent: '#C4F7EA',
    colorHighlight: '#F7FFFD',
    rightReturnColor: '#5D97F6',
    creviceTint: '#62A0DC',
    washCenter: 0.63,
    washWidth: 0.12,
    washStrength: 0.64,
    topAccentStrength: 0.34,
    phaseOffset: 0.08,
  },
  {
    id: 'sunset_orchid',
    name: 'Sunset Orchid',
    colorLeft: '#D664F0',
    colorMid: '#FF856E',
    colorAccent: '#FCD0E8',
    colorHighlight: '#FFF9FB',
    rightReturnColor: '#F476A0',
    creviceTint: '#C86BA6',
    washCenter: 0.60,
    washWidth: 0.12,
    washStrength: 0.64,
    topAccentStrength: 0.30,
    phaseOffset: 0.42,
  },
  {
    id: 'cobalt_glacier',
    name: 'Cobalt Glacier',
    colorLeft: '#4C74F8',
    colorMid: '#38B2F6',
    colorAccent: '#B8ECFF',
    colorHighlight: '#F7FCFF',
    rightReturnColor: '#5684FA',
    creviceTint: '#4B6CD4',
    washCenter: 0.58,
    washWidth: 0.12,
    washStrength: 0.63,
    topAccentStrength: 0.42,
    phaseOffset: 0.19,
  },
  {
    id: 'matcha_lime',
    name: 'Matcha Lime',
    colorLeft: '#AEE65E',
    colorMid: '#5CD69C',
    colorAccent: '#EBF8B8',
    colorHighlight: '#FCFFF5',
    rightReturnColor: '#76DF8A',
    creviceTint: '#68B87C',
    washCenter: 0.62,
    washWidth: 0.12,
    washStrength: 0.65,
    topAccentStrength: 0.28,
    phaseOffset: 0.35,
  },
  {
    id: 'lagoon_iris',
    name: 'Lagoon Iris',
    colorLeft: '#42D4DA',
    colorMid: '#7B7EF8',
    colorAccent: '#BEF6F8',
    colorHighlight: '#F7FEFF',
    rightReturnColor: '#6694FA',
    creviceTint: '#558AC8',
    washCenter: 0.59,
    washWidth: 0.12,
    washStrength: 0.64,
    topAccentStrength: 0.38,
    phaseOffset: 0.51,
  },
];

export const THEME_BY_ID = Object.fromEntries(THEMES.map((theme) => [theme.id, theme]));

export const PATTERNS = [
  {
    id: 'silk_waves',
    index: 0,
    name: 'Silk Waves',
    description: 'Domain-warped diagonal pastel silk waves and flowing studio ribbons',
  },
  {
    id: 'aurora_mesh',
    index: 1,
    name: 'Aurora Mesh',
    description: 'Drifting multi-node organic radial mesh lobes',
  },
  {
    id: 'liquid_marble',
    index: 2,
    name: 'Liquid Marble',
    description: 'Swirling multi-octave marbled fluid color folds and veins',
  },
  {
    id: 'prismatic_stripes',
    index: 3,
    name: 'Prismatic Stripes',
    description: 'Counter-angled undulating chromatic gradient bands',
  },
  {
    id: 'radial_bloom',
    index: 4,
    name: 'Radial Bloom',
    description: 'Dual orbiting sunlit halos and expanding concentric rings',
  },
  {
    id: 'solar_caustics',
    index: 5,
    name: 'Solar Caustics',
    description: 'Shimmering sunlit water-caustic light webs over pastel tides',
  },
  {
    id: 'spiral_vortex',
    index: 6,
    name: 'Spiral Vortex',
    description: 'Hypnotic drifting logarithmic pastel ribbon pinwheel',
  },
  {
    id: 'chromatic_dunes',
    index: 7,
    name: 'Chromatic Dunes',
    description: 'Parallax-layered translucent silk horizon strata',
  },
];

export const PATTERN_BY_ID = Object.fromEntries(PATTERNS.map((pattern) => [pattern.id, pattern]));

export const GLASS_PATTERNS = [
  {
    id: 'c_curve',
    index: 0,
    name: 'C-Curve',
    description: 'Concave arched architectural splines',
  },
  {
    id: 's_curve',
    index: 1,
    name: 'S-Curve',
    description: 'Sinuous serpentine S-wave flutes',
  },
  {
    id: 'straight',
    index: 2,
    name: 'Straight',
    description: 'Crisp geometric parallel flutes',
  },
  {
    id: 'chevron',
    index: 3,
    name: 'Chevron',
    description: 'Bold herringbone V-angled flutes',
  },
  {
    id: 'waffle_grid',
    index: 4,
    name: 'Waffle Grid',
    description: 'Intersecting orthogonal cross-ribbed glass blocks',
  },
  {
    id: 'concentric_ripples',
    index: 5,
    name: 'Concentric',
    description: 'Architectural bullseye Fresnel glass rings',
  },
];

export const GLASS_PATTERN_BY_ID = Object.fromEntries(GLASS_PATTERNS.map((p) => [p.id, p]));

export const GLASS_TYPES = [
  {
    id: 'reeded_convex',
    index: 0,
    name: 'Reeded Convex',
    description: 'Rounded cylindrical shingled glass rods',
  },
  {
    id: 'concave_fluted',
    index: 1,
    name: 'Concave Fluted',
    description: 'Inverted carved hollow channels with crisp outer ridges',
  },
  {
    id: 'faceted_prism',
    index: 2,
    name: 'Faceted Prism',
    description: 'Sharp geometric triangular crystal planes',
  },
  {
    id: 'soft_pillow',
    index: 3,
    name: 'Soft Pillow',
    description: 'Continuous sinusoidal wave-glass ripples',
  },
];

export const GLASS_TYPE_BY_ID = Object.fromEntries(GLASS_TYPES.map((t) => [t.id, t]));
