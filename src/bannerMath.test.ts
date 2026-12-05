import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_GLASS_SETTINGS,
  DEFAULT_PATTERN_ID,
  DEFAULT_REFRACTION,
  MAX_PALETTE_COLORS,
  MIN_PALETTE_COLORS,
  PATTERN_CONTROL_SPECS,
  PATTERN_IDS,
  clampGlassSettings,
  clampPatternParams,
  clampRefraction,
  clampSpeed,
  createInitialPatternParamsMap,
  degreesToRadians,
  deriveCustomPalette,
  deriveMultiColorPalette,
  estimateFluteCount,
  fluteCountToFreq,
  formatAngleLabel,
  formatFluteCountLabel,
  formatPatternParamValue,
  formatRefractionLabel,
  formatSpeedLabel,
  generateHarmoniousPalette,
  normalizePatternId,
  parseHexColorInput,
  parseShowcaseQuery,
  radiansToDegrees,
  serializePatternParams,
  suggestNextPaletteColor,
} from './bannerMath';
import { PATTERNS, PATTERN_BY_ID, SHARED_GEOMETRY, THEMES, THEME_BY_ID, hexToSrgbTuple } from './themes.js';

test('theme registry defines all 8 required themes with valid hex stops and compact wash bounds', () => {
  const expectedIds = [
    'cyber_violet',
    'rose_pearl',
    'solar_peach',
    'mint_sky',
    'sunset_orchid',
    'cobalt_glacier',
    'matcha_lime',
    'lagoon_iris',
  ];
  assert.deepEqual(
    THEMES.map((t) => t.id),
    expectedIds,
  );

  for (const id of expectedIds) {
    const theme = THEME_BY_ID[id];
    assert.ok(theme, `Missing theme ${id}`);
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
  }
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

test('clampSpeed and formatSpeedLabel enforce [0.25, 2.00] bounds', () => {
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

test('pattern registry defines 5 unique ordered patterns and normalizePatternId validates input', () => {
  assert.deepEqual(
    PATTERNS.map((p) => [p.id, p.index]),
    [
      ['silk_waves', 0],
      ['aurora_mesh', 1],
      ['liquid_marble', 2],
      ['prismatic_stripes', 3],
      ['radial_bloom', 4],
    ],
  );
  for (const p of PATTERNS) {
    assert.equal(PATTERN_BY_ID[p.id], p);
  }
  assert.equal(normalizePatternId('AURORA_MESH'), 'aurora_mesh');
  assert.equal(normalizePatternId('unknown_pattern'), DEFAULT_PATTERN_ID);
  assert.equal(normalizePatternId('unknown_pattern', null), null);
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
