import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_GLASS_PATTERN_ID,
  DEFAULT_GLASS_SETTINGS,
  DEFAULT_GLASS_TYPE_ID,
  DEFAULT_PATTERN_ID,
  DEFAULT_REFRACTION,
  EXPORT_RESOLUTION_PRESETS,
  MAX_PALETTE_COLORS,
  MIN_PALETTE_COLORS,
  PATTERN_CONTROL_SPECS,
  PATTERN_IDS,
  SHOWCASE_DRIFT_RATE,
  clampExportDimensions,
  clampExportDuration,
  clampGlassSettings,
  clampPatternParams,
  clampRefraction,
  clampSpeed,
  computeEffectiveAspect,
  createInitialPatternParamsMap,
  createPresetOverride,
  createSavedDesign,
  degreesToRadians,
  deriveCustomPalette,
  deriveMultiColorPalette,
  estimateFluteCount,
  fluteCountToFreq,
  formatAngleLabel,
  formatAspectRatioLabel,
  formatFluteCountLabel,
  formatPatternParamValue,
  formatRefractionLabel,
  formatSpeedLabel,
  generateHarmoniousPalette,
  interpolateColorStops,
  interpolatePalettes,
  interpolatePatternParams,
  lerpHexColor,
  normalizeGlassPatternId,
  normalizeGlassTypeId,
  normalizePatternId,
  parseHexColorInput,
  parseRouteHash,
  parseShowcaseQuery,
  radiansToDegrees,
  reorderPaletteColors,
  resolvePresetConfig,
  sanitizePresetOverride,
  sanitizePresetOverridesMap,
  sanitizeSavedDesign,
  serializePatternParams,
  suggestNextPaletteColor,
} from './bannerMath';
import {
  GLASS_PATTERNS,
  GLASS_PATTERN_BY_ID,
  GLASS_TYPES,
  GLASS_TYPE_BY_ID,
  PATTERNS,
  PATTERN_BY_ID,
  SHARED_GEOMETRY,
  SHOWCASE_PRESET_IDS,
  SHOWCASE_THEMES,
  THEMES,
  THEME_BY_ID,
  hexToSrgbTuple,
} from './themes.js';
import {
  BACKDROP_FRAGMENT_SHADER,
  FLUTED_GLASS_FRAGMENT_SHADER,
  MEDIA_BACKDROP_FRAGMENT_SHADER,
} from './flutedShader.js';

test('theme registry defines all 12 curated presets covering all wave patterns, glass patterns, and glass types', () => {
  const expectedIds = [
    'cyber_violet',
    'rose_pearl',
    'solar_peach',
    'mint_sky',
    'sunset_orchid',
    'cobalt_glacier',
    'matcha_lime',
    'lagoon_iris',
    'amber_velvet',
    'arctic_prism',
    'nocturne_lilac',
    'coral_mirage',
  ];
  assert.deepEqual(
    THEMES.map((t) => t.id),
    expectedIds,
  );

  const usedPatterns = new Set<string>();
  const usedGlassPatterns = new Set<string>();
  const usedGlassTypes = new Set<string>();
  const validLayouts = new Set(['wide', 'tall', 'square', 'half']);

  for (const id of expectedIds) {
    const theme = THEME_BY_ID[id];
    assert.ok(theme, `Missing theme ${id}`);
    assert.ok(validLayouts.has(theme.layout), `${id}.layout invalid: ${theme.layout}`);
    for (const key of [
      'colorLeft',
      'colorMid',
      'colorAccent',
      'colorHighlight',
      'rightReturnColor',
      'creviceTint',
    ] as const) {
      const tuple = hexToSrgbTuple(theme[key]);
      assert.equal(tuple.length, 3);
      for (const ch of tuple) {
        assert.ok(ch >= 0 && ch <= 1, `${id}.${key} channel out of [0,1]`);
      }
    }
    assert.ok(theme.washWidth >= 0.08 && theme.washWidth <= 0.16, `${id}.washWidth out of compact range`);
    assert.ok(theme.washStrength > 0.5 && theme.washStrength <= 0.8, `${id}.washStrength out of balanced range`);
    assert.ok(PATTERN_BY_ID[theme.defaultPattern], `${id}.defaultPattern invalid`);
    assert.ok(GLASS_PATTERN_BY_ID[theme.defaultGlassSettings.glassPattern], `${id}.glassPattern invalid`);
    assert.ok(GLASS_TYPE_BY_ID[theme.defaultGlassSettings.glassType], `${id}.glassType invalid`);
    usedPatterns.add(theme.defaultPattern);
    usedGlassPatterns.add(theme.defaultGlassSettings.glassPattern);
    usedGlassTypes.add(theme.defaultGlassSettings.glassType);
  }

  // Ensure the 8-item Main Showcase subset alone covers 100% of all wave patterns, glass patterns, and glass types
  assert.equal(SHOWCASE_PRESET_IDS.length, 8);
  assert.equal(SHOWCASE_THEMES.length, 8);
  const showcasePatterns = new Set(SHOWCASE_THEMES.map((t) => t.defaultPattern));
  const showcaseGlassPatterns = new Set(SHOWCASE_THEMES.map((t) => t.defaultGlassSettings.glassPattern));
  const showcaseGlassTypes = new Set(SHOWCASE_THEMES.map((t) => t.defaultGlassSettings.glassType));
  assert.equal(showcasePatterns.size, PATTERNS.length);
  assert.equal(showcaseGlassPatterns.size, GLASS_PATTERNS.length);
  assert.equal(showcaseGlassTypes.size, GLASS_TYPES.length);

  // And full registry retains all 12 palettes
  assert.equal(usedPatterns.size, PATTERNS.length);
  assert.equal(usedGlassPatterns.size, GLASS_PATTERNS.length);
  assert.equal(usedGlassTypes.size, GLASS_TYPES.length);
});

test('hexToSrgbTuple converts sRGB hex strings accurately and rejects invalid input', () => {
  assert.deepEqual(hexToSrgbTuple('#FFFFFF'), [1, 1, 1]);
  assert.deepEqual(hexToSrgbTuple('#000000'), [0, 0, 0]);
  const [r, g, b] = hexToSrgbTuple('#7654F5');
  assert.ok(Math.abs(r - 0x76 / 255) < 1e-6);
  assert.ok(Math.abs(g - 0x54 / 255) < 1e-6);
  assert.ok(Math.abs(b - 0xf5 / 255) < 1e-6);
  assert.throws(() => hexToSrgbTuple('not-a-color'));
});

test('shared fluted geometry targets ~27° slant and 11–13 flutes at 3.55:1 aspect', () => {
  const deg = radiansToDegrees(SHARED_GEOMETRY.angle);
  assert.ok(deg >= 25 && deg <= 30, `Expected slant near 27°, got ${deg.toFixed(2)}°`);

  const count = estimateFluteCount(
    SHARED_GEOMETRY.aspectRatio,
    SHARED_GEOMETRY.angle,
    SHARED_GEOMETRY.fluteFreq,
  );
  assert.ok(count >= 11 && count <= 13, `Expected 11–13 flutes, got ${count.toFixed(2)}`);

  const roundTripFreq = fluteCountToFreq(12, SHARED_GEOMETRY.aspectRatio, degreesToRadians(26.5));
  const roundTripCount = estimateFluteCount(
    SHARED_GEOMETRY.aspectRatio,
    degreesToRadians(26.5),
    roundTripFreq,
  );
  assert.ok(Math.abs(roundTripCount - 12) < 1e-6);
});

test('clampSpeed, SHOWCASE_DRIFT_RATE, and formatSpeedLabel enforce safe motion bounds', () => {
  assert.ok(
    SHOWCASE_DRIFT_RATE >= 0.3 && SHOWCASE_DRIFT_RATE <= 0.55,
    `Expected calm visible showcase drift rate in [0.3, 0.55], got ${SHOWCASE_DRIFT_RATE}`,
  );
  assert.equal(clampSpeed(0.05), 0.25);
  assert.equal(clampSpeed(1.5), 1.5);
  assert.equal(clampSpeed(4.5), 2.0);
  assert.equal(clampSpeed(Number.NaN), 1.0);
  assert.equal(formatSpeedLabel(1), '1.00×');
  assert.equal(formatSpeedLabel(0.25), '0.25×');
  assert.equal(formatSpeedLabel(2), '2.00×');
});

test('clampRefraction and formatRefractionLabel enforce [0.00, 4.00] bounds', () => {
  assert.equal(clampRefraction(-0.5), 0);
  assert.equal(clampRefraction(1.6), 1.6);
  assert.equal(clampRefraction(3.5), 3.5);
  assert.equal(clampRefraction(6.5), 4.0);
  assert.equal(clampRefraction(Number.NaN), DEFAULT_REFRACTION);
  assert.equal(formatRefractionLabel(0), '0.00×');
  assert.equal(formatRefractionLabel(1.6), '1.60×');
  assert.equal(formatRefractionLabel(4), '4.00×');
});

test('clampGlassSettings enforces safe optical bounds and formatting helpers', () => {
  assert.deepEqual(clampGlassSettings(), DEFAULT_GLASS_SETTINGS);
  assert.deepEqual(
    clampGlassSettings({
      glassPattern: 's_curve',
      glassType: 'faceted_prism',
      patternShape: 9,
      refraction: 9,
      ribCurve: 0.1,
      divisionStrength: 5,
      fluteCount: 50,
      angleDeg: -90,
      curvature: 2,
      highlightStrength: -1,
      waveWhite: 3,
      frost: -0.5,
    }),
    {
      glassPattern: 's_curve',
      glassType: 'faceted_prism',
      patternShape: 2.5,
      refraction: 4,
      ribCurve: 0.5,
      divisionStrength: 2,
      fluteCount: 22,
      angleDeg: -45,
      curvature: 0.45,
      highlightStrength: 0,
      waveWhite: 1.5,
      frost: 0,
    },
  );
  assert.equal(formatAngleLabel(26.5), '26.5°');
  assert.equal(formatFluteCountLabel(12), '12 ribs');
});

test('parseShowcaseQuery parses deterministic time, speed, glass overrides, cards, and clean flags', () => {
  assert.deepEqual(parseShowcaseQuery(''), {
    pinnedTime: null,
    speed: null,
    refraction: null,
    glassEnabled: true,
    previewCards: false,
    clean: false,
    pattern: null,
    preset: null,
    glassOverrides: {},
  });

  assert.deepEqual(
    parseShowcaseQuery(
      '?t=4.0&speed=1.5&refraction=2.75&ribCurve=1.9&divisions=1.5&flutes=16&angle=15&curvature=0.3&highlights=1.4&waveWhite=0.5&frost=0.4&pattern=liquid_marble&preset=sunset_orchid&glass=0&cards=1&clean=1',
    ),
    {
      pinnedTime: 4,
      speed: 1.5,
      refraction: 2.75,
      glassEnabled: false,
      previewCards: true,
      clean: true,
      pattern: 'liquid_marble',
      preset: 'sunset_orchid',
      glassOverrides: {
        refraction: 2.75,
        ribCurve: 1.9,
        divisionStrength: 1.5,
        fluteCount: 16,
        angleDeg: 15,
        curvature: 0.3,
        highlightStrength: 1.4,
        waveWhite: 0.5,
        frost: 0.4,
      },
    },
  );

  assert.deepEqual(parseShowcaseQuery('?t=0'), {
    pinnedTime: 0,
    speed: null,
    refraction: null,
    glassEnabled: true,
    previewCards: false,
    clean: false,
    pattern: null,
    preset: null,
    glassOverrides: {},
  });

  assert.equal(parseShowcaseQuery('?t=invalid').pinnedTime, null);
});

test('pattern registry defines 8 unique ordered patterns and glass pattern/type registries are valid', () => {
  assert.deepEqual(
    PATTERNS.map((p) => [p.id, p.index]),
    [
      ['silk_waves', 0],
      ['aurora_mesh', 1],
      ['liquid_marble', 2],
      ['prismatic_stripes', 3],
      ['radial_bloom', 4],
      ['solar_caustics', 5],
      ['spiral_vortex', 6],
      ['chromatic_dunes', 7],
    ],
  );
  for (const p of PATTERNS) {
    assert.equal(PATTERN_BY_ID[p.id], p);
  }
  assert.equal(GLASS_PATTERNS.length, 6);
  for (const gp of GLASS_PATTERNS) {
    assert.equal(GLASS_PATTERN_BY_ID[gp.id], gp);
  }
  assert.equal(GLASS_TYPES.length, 4);
  for (const gt of GLASS_TYPES) {
    assert.equal(GLASS_TYPE_BY_ID[gt.id], gt);
  }
  assert.equal(normalizePatternId('AURORA_MESH'), 'aurora_mesh');
  assert.equal(normalizePatternId('spiral_vortex'), 'spiral_vortex');
  assert.equal(normalizePatternId('unknown_pattern'), DEFAULT_PATTERN_ID);
  assert.equal(normalizePatternId('unknown_pattern', null), null);
  assert.equal(normalizeGlassPatternId('S_CURVE'), 's_curve');
  assert.equal(normalizeGlassPatternId('bad'), DEFAULT_GLASS_PATTERN_ID);
  assert.equal(normalizeGlassTypeId('FACETED_PRISM'), 'faceted_prism');
  assert.equal(normalizeGlassTypeId('bad'), DEFAULT_GLASS_TYPE_ID);
});

test('deriveCustomPalette and generateHarmoniousPalette output valid 6-stop studio hex palettes', () => {
  const custom = deriveCustomPalette('#ff66aa', '#5588ff', '#cceeff', '#fffaff');
  assert.equal(custom.colorLeft, '#FF66AA');
  assert.equal(custom.colorMid, '#5588FF');
  assert.equal(custom.colorAccent, '#CCEEFF');
  assert.equal(custom.colorHighlight, '#FFFAFF');
  assert.equal(hexToSrgbTuple(custom.rightReturnColor).length, 3);
  assert.equal(hexToSrgbTuple(custom.creviceTint).length, 3);

  const generated = generateHarmoniousPalette(42);
  for (const key of [
    'colorLeft',
    'colorMid',
    'colorAccent',
    'colorHighlight',
    'rightReturnColor',
    'creviceTint',
  ] as const) {
    const tuple = hexToSrgbTuple(generated[key]);
    assert.equal(tuple.length, 3);
  }
});

test('PATTERN_CONTROL_SPECS and pattern param helpers enforce per-pattern bounds and formatting', () => {
  for (const id of PATTERN_IDS) {
    const specs = PATTERN_CONTROL_SPECS[id];
    assert.equal(specs.length, 4);
    for (const spec of specs) {
      assert.ok(spec.min <= spec.defaultValue && spec.defaultValue <= spec.max, `${id}.${spec.key} default out of bounds`);
    }
  }

  const map = createInitialPatternParamsMap();
  map.liquid_marble[0] = 0.55;
  assert.equal(map.silk_waves[0], 1.0);
  assert.equal(map.liquid_marble[0], 0.55);

  assert.deepEqual(clampPatternParams('prismatic_stripes', [9, -2, -120, 5]), [2.5, 0, -90, 2]);
  assert.equal(formatPatternParamValue(PATTERN_CONTROL_SPECS.prismatic_stripes[2], -32), '-32.0°');
  assert.equal(formatPatternParamValue(PATTERN_CONTROL_SPECS.liquid_marble[0], 0.55), '0.55×');

  assert.deepEqual(serializePatternParams('liquid_marble', [0.55, 1.4, 0.8, 1.2]), {
    marbleScale: 0.55,
    swirlWarp: 1.4,
    foldDensity: 0.8,
    veinGlow: 1.2,
  });
});

test('parseHexColorInput, deriveMultiColorPalette, suggestNextPaletteColor, and variable-count randomizer', () => {
  assert.equal(parseHexColorInput('#ff5c8a'), '#FF5C8A');
  assert.equal(parseHexColorInput('38bdf8'), '#38BDF8');
  assert.equal(parseHexColorInput('#f6a'), '#FF66AA');
  assert.equal(parseHexColorInput('f6a', false), null);
  assert.equal(parseHexColorInput('#zzzzzz'), null);

  const fiveStop = deriveMultiColorPalette(
    ['#ff5c8a', '38bdf8', '#facc15', '34d399', '#a855f7'],
    '#fff',
  );
  assert.equal(fiveStop.colors.length, 5);
  assert.equal(fiveStop.colorHighlight, '#FFFFFF');
  assert.equal(hexToSrgbTuple(fiveStop.creviceTint).length, 3);
  assert.equal(hexToSrgbTuple(fiveStop.rightReturnColor).length, 3);

  const clampedMin = deriveMultiColorPalette(['#ff0000'], '#ffffff');
  assert.equal(clampedMin.colors.length, MIN_PALETTE_COLORS);

  const clampedMax = deriveMultiColorPalette(
    ['#111111', '#222222', '#333333', '#444444', '#555555', '#666666', '#777777', '#888888', '#999999'],
    '#ffffff',
  );
  assert.equal(clampedMax.colors.length, MAX_PALETTE_COLORS);

  const nextStop = suggestNextPaletteColor(['#7B64FA', '#7D74FF', '#A6EEFF']);
  assert.ok(parseHexColorInput(nextStop) !== null);

  const randomSix = generateHarmoniousPalette(99, 6);
  assert.equal(randomSix.colors.length, 6);
  for (const hex of randomSix.colors) {
    assert.equal(hexToSrgbTuple(hex).length, 3);
  }
});

test('reorderPaletteColors and SavedDesign helpers maintain clean immutable state', () => {
  const base = ['#AA0000', '#00AA00', '#0000AA', '#AAAA00'];
  assert.deepEqual(reorderPaletteColors(base, 0, 2), ['#00AA00', '#0000AA', '#AA0000', '#AAAA00']);
  assert.deepEqual(reorderPaletteColors(base, 3, 1), ['#AA0000', '#AAAA00', '#00AA00', '#0000AA']);
  assert.deepEqual(reorderPaletteColors(base, -1, 2), base);
  assert.deepEqual(reorderPaletteColors(base, 1, 99), base);
  assert.deepEqual(base, ['#AA0000', '#00AA00', '#0000AA', '#AAAA00']);

  const saved = createSavedDesign({
    name: '  S-Curve Neon  ',
    colors: ['#ff5c8a', '38bdf8', '#facc15'],
    highlight: '#fff',
    pattern: 'spiral_vortex',
    patternParams: [4, 1.4, 0.9, 1.2],
    glassSettings: { glassPattern: 's_curve', glassType: 'faceted_prism', refraction: 2.4 },
    thumbnailDataUrl: 'data:image/jpeg;base64,AAAA',
  });
  assert.equal(saved.name, 'S-Curve Neon');
  assert.deepEqual(saved.colors, ['#FF5C8A', '#38BDF8', '#FACC15']);
  assert.equal(saved.highlight, '#FFFFFF');
  assert.equal(saved.glassSettings.glassPattern, 's_curve');
  assert.equal(saved.glassSettings.glassType, 'faceted_prism');
  assert.equal(saved.glassSettings.refraction, 2.4);

  const restored = sanitizeSavedDesign(JSON.parse(JSON.stringify(saved)));
  assert.ok(restored);
  assert.equal(restored.name, 'S-Curve Neon');
  assert.equal(restored.pattern, 'spiral_vortex');
  assert.equal(restored.speed, 1.0);
  assert.equal(sanitizeSavedDesign(null), null);
  assert.equal(sanitizeSavedDesign({ colors: ['#fff'] }), null);
});

test('preset overrides, hash routing, and effective aspect ratio helpers work deterministically', () => {
  const base = THEME_BY_ID.cyber_violet;
  const resolvedDefault = resolvePresetConfig(base, null);
  assert.equal(resolvedDefault.isModified, false);
  assert.equal(resolvedDefault.pattern, 'silk_waves');
  assert.equal(resolvedDefault.glassSettings.glassType, 'reeded_convex');

  const override = createPresetOverride({
    presetId: 'cyber_violet',
    name: 'Violet Prism',
    colors: ['#5533FF', '#33DDFF'],
    highlight: '#FFFFFF',
    pattern: 'liquid_marble',
    patternParams: [1.2, 1.3, 1.1, 0.9],
    glassSettings: { glassPattern: 'chevron', glassType: 'faceted_prism', refraction: 2.3 },
    speed: 1.4,
  });

  const map = sanitizePresetOverridesMap({ cyber_violet: override, invalid: { foo: 1 } });
  assert.ok(map.cyber_violet);
  assert.equal(map.invalid, undefined);
  assert.equal(sanitizePresetOverride(null), null);

  const resolvedMod = resolvePresetConfig(base, map.cyber_violet);
  assert.equal(resolvedMod.isModified, true);
  assert.equal(resolvedMod.name, 'Violet Prism');
  assert.equal(resolvedMod.pattern, 'liquid_marble');
  assert.equal(resolvedMod.glassSettings.glassPattern, 'chevron');
  assert.equal(resolvedMod.glassSettings.glassType, 'faceted_prism');
  assert.equal(resolvedMod.speed, 1.4);

  assert.deepEqual(parseRouteHash(''), { view: 'showcase', editPresetId: null, editDesignId: null });
  assert.deepEqual(parseRouteHash('#/'), { view: 'showcase', editPresetId: null, editDesignId: null });
  assert.deepEqual(parseRouteHash('#/studio'), { view: 'studio', editPresetId: null, editDesignId: null });
  assert.deepEqual(parseRouteHash('#/studio?editPreset=solar_peach'), {
    view: 'studio',
    editPresetId: 'solar_peach',
    editDesignId: null,
  });
  assert.deepEqual(parseRouteHash('#/studio?editDesign=design_123'), {
    view: 'studio',
    editPresetId: null,
    editDesignId: 'design_123',
  });

  assert.equal(computeEffectiveAspect(300, 500), 1.25);
  assert.equal(computeEffectiveAspect(1000, 500), 2);
  assert.equal(computeEffectiveAspect(2000, 200), 4.2);
});

test('export presets, dimension clamping, duration clamping, and aspect labels are valid', () => {
  assert.ok(EXPORT_RESOLUTION_PRESETS.length >= 16);
  const categories = new Set(EXPORT_RESOLUTION_PRESETS.map((p) => p.category));
  assert.deepEqual(
    [...categories].sort(),
    ['landscape', 'social', 'ultrawide', 'vertical'],
  );

  for (const preset of EXPORT_RESOLUTION_PRESETS) {
    assert.equal(preset.width % 2, 0, `${preset.id}.width must be even`);
    assert.equal(preset.height % 2, 0, `${preset.id}.height must be even`);
    assert.ok(preset.width >= 256 && preset.width <= 3840);
    assert.ok(preset.height >= 256 && preset.height <= 3840);
  }

  assert.deepEqual(clampExportDimensions(1921, 1081, true), { width: 1920, height: 1080 });
  assert.deepEqual(clampExportDimensions(1921, 1081, false), { width: 1921, height: 1081 });
  assert.deepEqual(clampExportDimensions(50, 9999, true), { width: 256, height: 3840 });
  assert.equal(clampExportDuration(0.2), 1);
  assert.equal(clampExportDuration(120), 60);
  assert.equal(clampExportDuration(8.5), 8.5);

  assert.equal(formatAspectRatioLabel(1920, 1080), '16:9');
  assert.equal(formatAspectRatioLabel(1080, 1920), '9:16');
  assert.equal(formatAspectRatioLabel(1080, 1080), '1:1');
  assert.equal(formatAspectRatioLabel(1080, 1350), '4:5');
  assert.equal(formatAspectRatioLabel(1920, 540), '3.56:1');
});

test('machine-readable catalog/presets.json exists and matches authoritative registries', () => {
  const testDir = path.dirname(fileURLToPath(import.meta.url));
  const catalogPath = path.resolve(testDir, '..', 'catalog', 'presets.json');
  assert.ok(existsSync(catalogPath), 'catalog/presets.json must exist (run "bun run catalog")');

  const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
  assert.equal(catalog.summary.presetCount, THEMES.length);
  assert.equal(catalog.summary.mainShowcaseCount, SHOWCASE_PRESET_IDS.length);
  assert.equal(catalog.summary.wavePatternCount, PATTERNS.length);
  assert.equal(catalog.summary.glassPatternCount, GLASS_PATTERNS.length);
  assert.equal(catalog.summary.glassTypeCount, GLASS_TYPES.length);
  assert.equal(catalog.summary.exportResolutionPresetCount, EXPORT_RESOLUTION_PRESETS.length);

  assert.deepEqual(
    catalog.presets.map((p: { id: string }) => p.id),
    THEMES.map((t) => t.id),
  );
  assert.deepEqual(
    catalog.wavePatterns.map((p: { id: string }) => p.id),
    PATTERNS.map((p) => p.id),
  );
  assert.deepEqual(
    catalog.glassPatterns.map((p: { id: string }) => p.id),
    GLASS_PATTERNS.map((p) => p.id),
  );
  assert.deepEqual(
    catalog.glassTypes.map((p: { id: string }) => p.id),
    GLASS_TYPES.map((p) => p.id),
  );
  assert.deepEqual(
    catalog.exportResolutionPresets.map((p: { id: string }) => p.id),
    EXPORT_RESOLUTION_PRESETS.map((p) => p.id),
  );

  for (const entry of catalog.presets) {
    assert.ok(Array.isArray(entry.moods) && entry.moods.length > 0, `${entry.id}.moods missing`);
    assert.ok(Array.isArray(entry.recommendedFor) && entry.recommendedFor.length > 0, `${entry.id}.recommendedFor missing`);
    assert.ok(typeof entry.fallbackCssGradient === 'string' && entry.fallbackCssGradient.startsWith('linear-gradient('));
    assert.ok(entry.recipe?.colorWave && entry.recipe?.glassOptics, `${entry.id}.recipe invalid`);
    assert.equal(entry.recipe.colorWave.preset, entry.id);
    assert.equal(entry.recipe.colorWave.pattern, THEME_BY_ID[entry.id].defaultPattern);
    assert.equal(entry.recipe.glassOptics.glassPattern, THEME_BY_ID[entry.id].defaultGlassSettings.glassPattern);
    assert.equal(entry.recipe.glassOptics.glassType, THEME_BY_ID[entry.id].defaultGlassSettings.glassType);
  }
});

test('lerpHexColor preserves exact endpoints, stays radiant in linear-light at midpoint, and handles invalid fallbacks', () => {
  // Exact endpoints and clamping
  assert.equal(lerpHexColor('#4c74f8', '#f46fa4', 0), '#4C74F8');
  assert.equal(lerpHexColor('#4c74f8', '#f46fa4', 1), '#F46FA4');
  assert.equal(lerpHexColor('#4C74F8', '#F46FA4', -0.5), '#4C74F8');
  assert.equal(lerpHexColor('#4C74F8', '#F46FA4', 2.5), '#F46FA4');
  assert.equal(lerpHexColor('#4C74F8', '#F46FA4', Number.NaN), '#4C74F8');
  assert.equal(lerpHexColor('#f0a', '#0af', 0), '#FF00AA');

  // Linear-light sRGB midpoint radiance vs naive sRGB muddy gray
  const blueToRoseMid = lerpHexColor('#4C74F8', '#F46FA4', 0.5);
  const [rMid, gMid, bMid] = hexToSrgbTuple(blueToRoseMid);
  // Naive sRGB midpoint would be R≈0.627, B≈0.808; linear-light lifts radiant channels significantly
  assert.ok(rMid > 0.7, `Expected linear-light R > 0.70, got ${rMid.toFixed(3)} (${blueToRoseMid})`);
  assert.ok(bMid > 0.82, `Expected linear-light B > 0.82, got ${bMid.toFixed(3)} (${blueToRoseMid})`);
  assert.ok(gMid > 0.42 && gMid < 0.47, `Expected linear-light G near 0.445, got ${gMid.toFixed(3)}`);

  // Pure red -> pure green midpoint stays luminous (~#BCBC00), not muddy #808000
  const redToGreenMid = lerpHexColor('#FF0000', '#00FF00', 0.5);
  const [rgR, rgG, rgB] = hexToSrgbTuple(redToGreenMid);
  assert.ok(rgR > 0.7 && rgG > 0.7 && rgB === 0, `Expected luminous yellow midpoint, got ${redToGreenMid}`);

  // Invalid input fallbacks never throw and always return valid #RRGGBB
  assert.equal(lerpHexColor('not-hex', '#F46FA4', 0.5), '#F46FA4');
  assert.equal(lerpHexColor('#4C74F8', 'bad-hex', 0.5), '#4C74F8');
  assert.equal(lerpHexColor('bad-a', 'bad-b', 0.5), '#7B64FA');
});

test('interpolateColorStops handles identical lengths, differing lengths, and stop-count clamping', () => {
  const stops3A = ['#4C74F8', '#7FA8FF', '#D2F2FF'];
  const stops3B = ['#9A88FA', '#F46FA4', '#F6D2EC'];

  // Identical lengths preserve exact endpoints
  assert.deepEqual(interpolateColorStops(stops3A, stops3B, 0), stops3A);
  assert.deepEqual(interpolateColorStops(stops3A, stops3B, 1), stops3B);
  assert.deepEqual(interpolateColorStops(stops3A, stops3B, -1), stops3A);
  assert.deepEqual(interpolateColorStops(stops3A, stops3B, 5), stops3B);

  const midSame = interpolateColorStops(stops3A, stops3B, 0.5);
  assert.equal(midSame.length, 3);
  assert.equal(midSame[0], lerpHexColor(stops3A[0], stops3B[0], 0.5));
  assert.equal(midSame[1], lerpHexColor(stops3A[1], stops3B[1], 0.5));
  assert.equal(midSame[2], lerpHexColor(stops3A[2], stops3B[2], 0.5));

  // Differing lengths (2 stops -> 5 stops) sample cleanly along [0, 1] at max(lenA, lenB)
  const stops2 = ['#0000FF', '#FF0000'];
  const stops5 = ['#112233', '#334455', '#556677', '#778899', '#99AABB'];
  const diffAt0 = interpolateColorStops(stops2, stops5, 0);
  const diffAt1 = interpolateColorStops(stops2, stops5, 1);
  const diffAtHalf = interpolateColorStops(stops2, stops5, 0.5);
  assert.equal(diffAt0.length, 5);
  assert.equal(diffAt0[0], '#0000FF');
  assert.equal(diffAt0[2], lerpHexColor('#0000FF', '#FF0000', 0.5));
  assert.equal(diffAt0[4], '#FF0000');
  assert.deepEqual(diffAt1, stops5);
  assert.equal(diffAtHalf.length, 5);
  for (const hex of diffAtHalf) {
    assert.equal(hexToSrgbTuple(hex).length, 3);
  }

  // Clamping at MAX_PALETTE_COLORS (8) and fallback for empty inputs
  const stops10 = [
    '#111111', '#222222', '#333333', '#444444', '#555555',
    '#666666', '#777777', '#888888', '#999999', '#AAAAAA',
  ];
  assert.equal(interpolateColorStops(stops2, stops10, 0.5).length, MAX_PALETTE_COLORS);
  assert.equal(interpolateColorStops([], [], 0.5).length, MIN_PALETTE_COLORS);
});

test('interpolatePalettes smoothly blends full presets and partial palette objects', () => {
  const cobalt = resolvePresetConfig(THEME_BY_ID.cobalt_glacier, null);
  const rose = resolvePresetConfig(THEME_BY_ID.rose_pearl, null);

  const at0 = interpolatePalettes(cobalt, rose, 0);
  assert.deepEqual(at0.colors, cobalt.colors);
  assert.equal(at0.colorHighlight, cobalt.colorHighlight);
  assert.equal(at0.highlight, cobalt.colorHighlight);
  assert.equal(at0.rightReturnColor, cobalt.rightReturnColor);
  assert.equal(at0.creviceTint, cobalt.creviceTint);
  assert.equal(at0.topAccentStrength, cobalt.topAccentStrength);
  assert.equal(at0.washStrength, cobalt.washStrength);

  const at1 = interpolatePalettes(cobalt, rose, 1);
  assert.deepEqual(at1.colors, rose.colors);
  assert.equal(at1.colorHighlight, rose.colorHighlight);
  assert.equal(at1.highlight, rose.colorHighlight);
  assert.equal(at1.rightReturnColor, rose.rightReturnColor);
  assert.equal(at1.creviceTint, rose.creviceTint);
  assert.equal(at1.topAccentStrength, rose.topAccentStrength);
  assert.equal(at1.washStrength, rose.washStrength);

  const mid = interpolatePalettes(cobalt, rose, 0.5);
  assert.equal(mid.colors.length, 3);
  assert.equal(mid.colorHighlight, lerpHexColor(cobalt.colorHighlight, rose.colorHighlight, 0.5));
  assert.equal(mid.rightReturnColor, lerpHexColor(cobalt.rightReturnColor, rose.rightReturnColor, 0.5));
  assert.equal(mid.creviceTint, lerpHexColor(cobalt.creviceTint, rose.creviceTint, 0.5));
  assert.ok(
    Math.abs(mid.topAccentStrength - (cobalt.topAccentStrength + rose.topAccentStrength) / 2) < 1e-6,
  );
  assert.ok(Math.abs(mid.washStrength - (cobalt.washStrength + rose.washStrength) / 2) < 1e-6);

  // Partial palette objects without explicit rightReturnColor/creviceTint derive cleanly
  const partialMid = interpolatePalettes(
    { colors: ['#4C74F8', '#A6EEFF'], highlight: '#FFFFFF', topAccentStrength: 0.2, washStrength: 0.4 },
    { colors: ['#9A88FA', '#F46FA4', '#F6D2EC'], highlight: '#FFF9FC', topAccentStrength: 0.8, washStrength: 0.8 },
    0.5,
  );
  assert.equal(partialMid.colors.length, 3);
  assert.equal(hexToSrgbTuple(partialMid.rightReturnColor).length, 3);
  assert.equal(hexToSrgbTuple(partialMid.creviceTint).length, 3);
  assert.ok(Math.abs(partialMid.topAccentStrength - 0.5) < 1e-6);
  assert.ok(Math.abs(partialMid.washStrength - 0.6) < 1e-6);
});

test('interpolatePatternParams linearly interpolates 4-tuples with clamping and safe fallbacks', () => {
  assert.deepEqual(interpolatePatternParams([0.5, 1.0, 1.5, 2.0], [1.5, 2.0, 0.5, 0.0], 0), [0.5, 1.0, 1.5, 2.0]);
  assert.deepEqual(interpolatePatternParams([0.5, 1.0, 1.5, 2.0], [1.5, 2.0, 0.5, 0.0], 1), [1.5, 2.0, 0.5, 0.0]);
  assert.deepEqual(interpolatePatternParams([0.5, 1.0, 1.5, 2.0], [1.5, 2.0, 0.5, 0.0], 0.5), [1.0, 1.5, 1.0, 1.0]);
  assert.deepEqual(interpolatePatternParams([0.5, 1.0, 1.5, 2.0], [1.5, 2.0, 0.5, 0.0], -2), [0.5, 1.0, 1.5, 2.0]);
  assert.deepEqual(interpolatePatternParams([0.5, 1.0, 1.5, 2.0], [1.5, 2.0, 0.5, 0.0], 9), [1.5, 2.0, 0.5, 0.0]);
  assert.deepEqual(interpolatePatternParams([2.0], [4.0, 2.0], 0.5), [3.0, 2.0, 1.0, 1.0]);
});

test('GLSL shaders expose smooth pattern crossfade and live media-to-procedural blend contract', () => {
  for (const token of [
    'uniform float u_patternNext;',
    'uniform vec4 u_patternParamsNext;',
    'uniform float u_patternBlend;',
    'uniform sampler2D u_mediaTex;',
    'uniform float u_mediaBlend;',
    'uniform float u_mediaReady;',
    'uniform float u_mediaAspect;',
    'uniform float u_mediaFitMode;',
    'vec3 evaluateWavePattern(',
  ]) {
    assert.ok(BACKDROP_FRAGMENT_SHADER.includes(token), `BACKDROP_FRAGMENT_SHADER missing: ${token}`);
  }
  assert.ok(MEDIA_BACKDROP_FRAGMENT_SHADER.includes('uniform sampler2D u_mediaTex;'));
  assert.ok(FLUTED_GLASS_FRAGMENT_SHADER.includes('uniform float u_neutralGlass;'));
});
