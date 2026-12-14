/**
 * Two-Pass Optical Fluted Glass GLSL Shaders.
 *
 * PASS 1 (`BACKDROP_FRAGMENT_SHADER`):
 *   Renders 8 continuous, unbroken animated color patterns (Silk Waves, Aurora Mesh,
 *   Liquid Marble, Prismatic Stripes, Radial Bloom, Solar Caustics, Spiral Vortex,
 *   Chromatic Dunes) supporting 2–8 dynamic palette stops into an offscreen render target.
 *
 * PASS 2 (`FLUTED_GLASS_FRAGMENT_SHADER`):
 *   Overlays a stationary architectural glass pane combining 6 Glass Patterns (C-Curve,
 *   S-Curve, Straight, Chevron, Waffle Grid, Concentric) with 4 Glass Types (Reeded Convex,
 *   Concave Fluted, Faceted Prism, Soft Pillow) using Snell's-law RGB refraction, chromatic
 *   dispersion, frosted transmission, internal caustics, and Schlick Fresnel reflections.
 */

export const FLUTED_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const SIMPLEX_NOISE_GLSL = /* glsl */ `
  vec3 mod289(vec3 x) {
    return x - floor(x * (1.0 / 289.0)) * 289.0;
  }

  vec2 mod289(vec2 x) {
    return x - floor(x * (1.0 / 289.0)) * 289.0;
  }

  vec3 permute(vec3 x) {
    return mod289(((x * 34.0) + 1.0) * x);
  }

  float snoise(vec2 v) {
    const vec4 C = vec4(
      0.211324865405187,
      0.366025403784439,
      -0.577350269189626,
      0.024390243902439
    );

    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);

    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;

    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));

    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;

    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;

    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);

    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float interleavedGradientNoise(vec2 fragCoord) {
    vec3 magic = vec3(0.06711056, 0.00583715, 52.9829189);
    return fract(magic.z * fract(dot(fragCoord, magic.xy)));
  }

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }
`;

/**
 * PASS 1: Continuous, Unbroken Animated Color-Wave Canvas
 * High-contrast luminous crests and deep saturated pastel troughs flowing smoothly
 * in each theme's exact palette so refraction through the fixed glass pane pops dramatically.
 */
export const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float u_time;
  uniform float u_aspect;
  uniform float u_phaseOffset;

  uniform vec3 u_colorLeft;
  uniform vec3 u_colorMid;
  uniform vec3 u_colorAccent;
  uniform vec3 u_colorHighlight;
  uniform vec3 u_rightReturnColor;
  uniform vec3 u_creviceTint;

  uniform float u_washCenter;
  uniform float u_washWidth;
  uniform float u_washStrength;
  uniform float u_topAccentStrength;
  uniform float u_waveWhite;
  uniform float u_pattern;
  uniform vec4 u_patternParams;
  uniform float u_patternNext;
  uniform vec4 u_patternParamsNext;
  uniform float u_patternBlend;
  uniform sampler2D u_mediaTex;
  uniform float u_mediaBlend;
  uniform float u_mediaReady;
  uniform float u_mediaAspect;
  uniform float u_mediaFitMode;
  uniform vec3 u_palette[8];
  uniform float u_paletteCount;
  uniform vec2 u_sizePx;
  uniform float u_cornerRadiusPx;
  uniform float u_loopMode;
  uniform float u_loopDuration;

  ${SIMPLEX_NOISE_GLSL}

  // Exact periodic motion helpers: identical to linear t when u_loopMode < 0.5,
  // and bit-for-bit seamless across [0, u_loopDuration] when u_loopMode >= 0.5.
  float loopPhase(float t, float radPerSec) {
    if (u_loopMode < 0.5) return t * radPerSec;
    float dur = max(0.001, u_loopDuration);
    float sgn = radPerSec < 0.0 ? -1.0 : 1.0;
    float cycles = max(1.0, floor(abs(radPerSec) * dur / 6.2831853 + 0.5)) * sgn;
    return (t / dur) * 6.2831853 * cycles;
  }

  float loopCyclic(float t, float cyclesPerSec) {
    if (u_loopMode < 0.5) return t * cyclesPerSec;
    float dur = max(0.001, u_loopDuration);
    float sgn = cyclesPerSec < 0.0 ? -1.0 : 1.0;
    float cycles = max(1.0, floor(abs(cyclesPerSec) * dur + 0.5)) * sgn;
    return (t / dur) * cycles;
  }

  vec2 loopNoiseOffset(float t, vec2 vel, float seedAngle) {
    if (u_loopMode < 0.5) return t * vel;
    float dur = max(0.001, u_loopDuration);
    float radius = max(0.18, length(vel) * dur / 6.2831853);
    float theta = (t / dur) * 6.2831853 + seedAngle;
    return vec2(cos(theta), sin(theta)) * radius;
  }

  vec3 getPaletteColor(int idx) {
    if (idx <= 0) return u_palette[0];
    if (idx == 1) return u_palette[1];
    if (idx == 2) return u_palette[2];
    if (idx == 3) return u_palette[3];
    if (idx == 4) return u_palette[4];
    if (idx == 5) return u_palette[5];
    if (idx == 6) return u_palette[6];
    return u_palette[7];
  }

  vec3 samplePaletteLinear(float t, float count) {
    float n = clamp(floor(count + 0.5), 2.0, 8.0);
    float scaled = clamp(t, 0.0, 1.0) * (n - 1.0);
    int i0 = int(floor(scaled));
    int i1 = int(min(n - 1.0, float(i0 + 1)));
    float f = smoothstep(0.0, 1.0, fract(scaled));
    return mix(getPaletteColor(i0), getPaletteColor(i1), f);
  }

  vec3 samplePaletteCyclic(float t, float count, float edgePad) {
    float n = clamp(floor(count + 0.5), 2.0, 8.0);
    float scaled = fract(t) * n;
    int i0 = int(floor(scaled));
    int i1 = (i0 + 1 >= int(n)) ? 0 : (i0 + 1);
    float pad = clamp(edgePad, 0.0, 0.42);
    float f = smoothstep(pad, 1.0 - pad, fract(scaled));
    return mix(getPaletteColor(i0), getPaletteColor(i1), f);
  }

  vec3 patternSilkWaves(vec2 p, vec2 uv, float t, float whiteAmt, vec3 deepLeft, vec3 deepMid, vec4 params) {
    float waveScale = max(0.25, params.x);
    float flowWarp = max(0.0, params.y);
    float waveContrast = max(0.1, params.z);
    float ribbonSweep = max(0.0, params.w);

    // Domain-warped organic fluid flow (100% continuous, zero breaks or seams)
    vec2 flowA = vec2(p.x * 0.58 * waveScale, p.y * 0.92 * waveScale) + loopNoiseOffset(t, vec2(-0.16, 0.07), 0.0);
    float n1 = snoise(flowA + vec2(u_phaseOffset * 6.0, 0.0));
    float n2 = snoise(flowA * 1.65 + vec2(n1 * 0.72 * flowWarp + 3.4, -n1 * 0.58 * flowWarp) + loopNoiseOffset(t, vec2(0.0, -0.11), 1.7));

    // Gently warped spatial coordinate preserving each theme's signature hue geography
    float xn = uv.x;
    float yn = uv.y;
    float xDiag = xn - (yn - 0.5) * 0.24 + n1 * 0.085 * flowWarp + 0.03 * sin(loopPhase(t, 0.28) + yn * 2.5);

    vec3 col;
    if (abs(u_paletteCount - 3.0) < 0.5) {
      // Exact classic 3-stop studio hue geography for built-in presets
      col = u_colorLeft;

      float bridgeMask = smoothstep(0.10, 0.46, xDiag + (yn - 0.35) * 0.20);
      col = mix(col, u_colorAccent, bridgeMask * 0.42);

      float midBandX = exp(-pow((xDiag - 0.30) / 0.24, 2.0));
      float midBandY = smoothstep(-0.15, 0.76, yn + n2 * 0.18 * flowWarp);
      float midBand = clamp(midBandX * (0.48 + 0.62 * midBandY), 0.0, 1.0);
      col = mix(col, u_colorMid, midBand * 0.92);

      float topGlow = smoothstep(0.30, 1.02, yn + n2 * 0.12 * flowWarp) * smoothstep(0.72, 0.0, abs(xn - 0.36));
      col = mix(col, u_colorAccent, topGlow * u_topAccentStrength);

      float rightBandX = exp(-pow((xDiag - 0.86) / 0.22, 2.0));
      float rightBandY = smoothstep(-0.12, 0.78, yn + n1 * 0.16 * flowWarp);
      float rightBand = clamp(rightBandX * (0.46 + 0.66 * rightBandY), 0.0, 1.0);
      col = mix(col, u_rightReturnColor, rightBand * 0.92);

      float bottomRightSoft = smoothstep(0.68, 1.02, xn) * smoothstep(0.55, 0.0, yn);
      col = mix(col, mix(u_colorLeft, u_colorAccent, 0.45), bottomRightSoft * 0.52);
    } else {
      // Seamless dynamic multi-stop silk sweep across 2 or 4..8 user colors
      float sweepT = clamp(xDiag * 0.96 + (yn - 0.5) * 0.14 + n2 * 0.07 * flowWarp, 0.0, 1.0);
      col = samplePaletteLinear(sweepT, u_paletteCount);
      vec3 crossFlow = samplePaletteCyclic(xDiag * 0.72 + yn * 0.28 + n1 * 0.14 * flowWarp, u_paletteCount, 0.06);
      col = mix(col, crossFlow, 0.24);
    }

    // Primary sweeping wave crest traveling steadily behind the fixed glass
    float whiteNorm = clamp(whiteAmt / 1.25, 0.0, 1.0);
    float w1Start = mix(0.68, 0.14, whiteNorm);
    float w2Start = mix(0.76, 0.24, whiteNorm);

    float w1Phase = (p.x * 2.85 + p.y * 1.95) * waveScale + n1 * 1.55 * flowWarp - loopPhase(t, 0.68);
    float w1Crest = smoothstep(w1Start, 0.96, sin(w1Phase));
    float w1Trough = smoothstep(-0.05, 0.92, -sin(w1Phase));

    // Secondary cross-flowing wave for lush organic interference & bending cues
    float w2Phase = (p.x * 1.75 - p.y * 3.45) * waveScale + n2 * 1.35 * flowWarp - loopPhase(t, 0.46);
    float w2Crest = smoothstep(w2Start, 0.98, sin(w2Phase));
    float w2Trough = smoothstep(0.10, 0.94, -sin(w2Phase));

    // Deepen troughs with saturated theme hues (high contrast without muddiness)
    vec3 troughHue = mix(col * 0.76 + u_creviceTint * 0.24, mix(deepLeft, deepMid, smoothstep(0.18, 0.68, xDiag)), 0.45);
    col = mix(col, troughHue, clamp(w1Trough * 0.46 * waveContrast, 0.0, 0.85));
    col = mix(col, mix(u_creviceTint, col * 0.78, 0.45), clamp(w2Trough * 0.30 * waveContrast, 0.0, 0.72));

    // Lift crests with controllable airy highlights while keeping rich pastel waves dominant
    vec3 crestHue = mix(u_colorHighlight, u_colorAccent, mix(0.56, 0.28, whiteNorm));
    col = mix(col, crestHue, w1Crest * min(0.68, 0.56 * whiteAmt));
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.26), w2Crest * min(0.46, 0.36 * whiteAmt));

    // Controllable luminous studio ribbon sweeping diagonally across the canvas
    float ribbonY = p.y * 2.25 + (0.42 * sin(p.x * 1.55 * waveScale - loopPhase(t, 0.52)) + n1 * 0.48 * flowWarp) * min(ribbonSweep, 1.8);
    float silkWidth = mix(0.08, 0.22, whiteNorm);
    float silkHighlight = exp(-pow((ribbonY - 0.15) / silkWidth, 2.0));
    float silkCounter = exp(-pow((ribbonY + 0.55) / 0.26, 2.0));
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.30), clamp(silkHighlight * min(0.48, 0.36 * whiteAmt) * ribbonSweep, 0.0, 0.75));
    col = mix(col, mix(deepMid, col * 0.80, 0.40), clamp(silkCounter * 0.32 * waveContrast * min(ribbonSweep, 1.5), 0.0, 0.70));

    // Controllable right-center airy lift built gently into the backdrop
    float washScale = mix(0.70, 1.15, whiteNorm);
    float washDist = (xDiag - u_washCenter) / (u_washWidth * washScale);
    float backdropLift = exp(-washDist * washDist);
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.28), backdropLift * u_washStrength * min(0.44, 0.32 * whiteAmt));
    return col;
  }

  vec3 patternAuroraMesh(vec2 p, vec2 uv, float t, float whiteAmt, vec3 deepLeft, vec3 deepMid, vec4 params) {
    float blobSpread = max(0.35, params.x);
    float meshWarp = max(0.0, params.y);
    float orbitReach = max(0.0, params.z);
    float auroraMist = max(0.0, params.w);

    float ph = u_phaseOffset * 6.2831;
    vec2 warp = vec2(
      snoise(p * 0.72 + vec2(ph, 1.7) + loopNoiseOffset(t, vec2(0.34, 0.0), 0.2)),
      snoise(p * 0.72 + vec2(4.3, ph - 2.1) + loopNoiseOffset(t, vec2(-0.28, 0.0), 2.1))
    ) * (0.30 * meshWarp);
    vec2 q = p + warp;

    float n = clamp(floor(u_paletteCount + 0.5), 2.0, 8.0);
    float invSpread2 = 1.0 / (blobSpread * blobSpread);
    float densityScale = mix(1.0, 1.55, clamp((n - 2.0) / 6.0, 0.0, 1.0));

    vec3 colSum = vec3(0.0);
    float wSum = 0.0;

    // Vivid Lissajous-orbiting Gaussian color lobes sweeping dynamically across the canvas
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      if (fi >= n) continue;
      float frac = fi / max(1.0, n - 1.0);
      float baseX = mix(-1.05, 1.05, frac);
      float baseY = (mod(fi, 2.0) < 0.5 ? 0.18 : -0.18);
      float fx = 0.62 + 0.09 * fi;
      float fy = 0.74 + 0.11 * fi;
      vec2 center = vec2(
        baseX + 0.62 * orbitReach * sin(loopPhase(t, fx) + ph + fi * 1.55),
        baseY + 0.34 * orbitReach * cos(loopPhase(t, fy) + ph * 0.8 + fi * 1.25)
      );
      float w = exp(-dot(q - center, q - center) * (2.15 * densityScale) * invSpread2);
      colSum += getPaletteColor(i) * w;
      wSum += w;
    }

    // Orbiting rich grounding lobe for sculptural depth and vivid hue contrast
    vec2 cGround = vec2(-0.22 + 0.72 * orbitReach * sin(loopPhase(t, 0.54) + 3.1), -0.18 + 0.28 * orbitReach * cos(loopPhase(t, 0.66)));
    float wGround = exp(-dot(q - cGround, q - cGround) * 2.1 * invSpread2) * 0.68;
    colSum += mix(deepLeft, deepMid, 0.55) * wGround;
    wSum += wGround;

    vec3 col = colSum / max(0.001, wSum);

    // Zero-cost sweeping aurora silk ribbon & trough contrast so motion glides visibly behind glass
    float curtainWave = 0.5 + 0.5 * sin(q.x * 2.3 + q.y * 1.4 - loopPhase(t, 1.15) + ph);
    col = mix(col, mix(deepLeft, deepMid, uv.x), smoothstep(0.42, 0.04, curtainWave) * 0.30);

    // Sweeping luminous aurora curtain scaled by Wave White and Aurora Mist
    vec2 cGlow = vec2(0.10 + 0.85 * orbitReach * sin(loopPhase(t, 0.58) + 0.6), 0.08 + 0.30 * orbitReach * cos(loopPhase(t, 0.72)));
    vec2 dGlow = (q - cGlow) * vec2(0.95, 1.45);
    float mist = exp(-dot(dGlow, dGlow) * 2.0 * invSpread2);
    float ribbonSheen = smoothstep(0.58, 0.98, curtainWave) * 0.55;
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.22), clamp((mist * 0.78 + ribbonSheen) * min(0.85, 0.58 * whiteAmt) * auroraMist, 0.0, 0.88));
    return col;
  }

  vec3 patternLiquidMarble(vec2 p, vec2 uv, float t, float whiteAmt, vec3 deepLeft, vec3 deepMid, vec4 params) {
    float marbleScale = max(0.25, params.x);
    float swirlWarp = max(0.0, params.y);
    float foldDensity = max(0.2, params.z);
    float veinGlow = max(0.0, params.w);

    float ph = u_phaseOffset * 5.0;
    float whiteNorm = clamp(whiteAmt / 1.25, 0.0, 1.0);

    // Spacious poured-marble coordinate (~2.5x broader than before at 1.00x)
    vec2 pm = p * (0.44 * marbleScale);

    // Two-stage domain-warped fluid marbling
    vec2 q = vec2(
      snoise(vec2(pm.x + ph, pm.y * 1.15) + loopNoiseOffset(t, vec2(-0.10, 0.06), 0.0)),
      snoise(vec2(pm.x + 5.2, pm.y * 1.15 - 1.3) + loopNoiseOffset(t, vec2(0.08, -0.09), 1.4))
    );
    vec2 r = vec2(
      snoise(pm * 1.22 + q * (0.90 * swirlWarp) + vec2(1.7, 9.2) + loopNoiseOffset(t, vec2(-0.11, 0.07), 2.8)),
      snoise(pm * 1.22 + q * (0.90 * swirlWarp) + vec2(8.3, 2.8) + loopNoiseOffset(t, vec2(0.08, -0.10), 4.1))
    );
    float f = snoise(pm * 0.95 + r * (0.98 * swirlWarp) + loopNoiseOffset(t, vec2(-0.07, 0.05), 5.3));

    float fold = 0.5 + 0.5 * sin((pm.x * 1.45 + pm.y * 0.95) + f * (2.15 * foldDensity) + r.y * (0.95 * swirlWarp) - loopPhase(t, 0.36));
    float eddy = clamp(0.5 + 0.5 * r.x, 0.0, 1.0);

    // Map warped marble field seamlessly across all 2..8 active color stops
    float marblePhase = uv.x * 0.52 + fold * 0.58 + eddy * 0.32 + f * 0.18 - loopCyclic(t, 0.03);
    vec3 col = samplePaletteCyclic(marblePhase, u_paletteCount, 0.04);
    col = mix(col, mix(col * 0.78 + u_creviceTint * 0.22, mix(deepLeft, deepMid, eddy), 0.45), smoothstep(0.28, 0.02, fold) * 0.42);

    // Sweeping marbled highlight veins scaled by Wave White and Vein Glow
    float veinField = abs(sin(f * (2.55 * foldDensity) + r.x * (1.15 * swirlWarp) + pm.x * 0.85 - loopPhase(t, 0.30)));
    float veinMask = smoothstep(mix(0.92, 0.52, whiteNorm), 0.995, veinField);
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.26), clamp(veinMask * min(0.74, 0.46 * whiteAmt) * veinGlow, 0.0, 0.85));
    return col;
  }

  vec3 patternPrismaticStripes(vec2 p, vec2 uv, float t, float whiteAmt, vec3 deepLeft, vec3 deepMid, vec4 params) {
    float stripeScale = max(0.25, params.x);
    float waveWiggle = max(0.0, params.y);
    float angleRad = params.z * 0.0174532925;
    float bandContrast = max(0.15, params.w);

    float ph = u_phaseOffset * 4.0;
    float whiteNorm = clamp(whiteAmt / 1.25, 0.0, 1.0);

    // Rotatable chromatic bands slicing across the flutes for bold lenticular refraction
    float cA = cos(angleRad);
    float sA = sin(angleRad);
    float uS = p.x * cA + p.y * sA;
    float vS = -p.x * sA + p.y * cA;

    float undulate = (0.22 * sin(vS * 2.4 - loopPhase(t, 0.48) + ph)
      + 0.11 * snoise(vec2(uS * 0.95, vS * 1.15) + loopNoiseOffset(t, vec2(0.0, -0.20), 0.7))) * waveWiggle;
    float bandCoord = (uS + undulate) * (1.48 * stripeScale) - loopCyclic(t, 0.28) + ph * 0.35;

    // Seamless cyclic band interpolation across all 2..8 active colors
    float edgePad = mix(0.0, 0.32, clamp((bandContrast - 0.2) / 1.8, 0.0, 1.0));
    vec3 col = samplePaletteCyclic(bandCoord, u_paletteCount, edgePad);

    // Subtle rich trough shading + sleek luminous stripe highlights
    float ridge = sin(bandCoord * 6.2831853 * max(2.0, floor(u_paletteCount * 0.5 + 0.5)));
    col = mix(col, mix(col * 0.78 + u_creviceTint * 0.22, mix(deepLeft, deepMid, uv.x), 0.38), clamp(smoothstep(0.15, 0.95, -ridge) * 0.28 * bandContrast, 0.0, 0.65));

    float stripeGlow = smoothstep(mix(0.78, 0.30, whiteNorm), 0.98, ridge);
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.30), clamp(stripeGlow * min(0.68, 0.50 * whiteAmt) * (0.55 + 0.45 * bandContrast), 0.0, 0.80));
    return col;
  }

  vec3 patternRadialBloom(vec2 p, vec2 uv, float t, float whiteAmt, vec3 deepLeft, vec3 deepMid, vec4 params) {
    float ringScale = max(0.2, params.x);
    float bloomWarp = max(0.0, params.y);
    float haloSpread = max(0.0, params.z);
    float coreGlow = max(0.0, params.w);

    float ph = u_phaseOffset * 6.2831;
    float whiteNorm = clamp(whiteAmt / 1.25, 0.0, 1.0);

    vec2 centerA = vec2((-0.46 + 0.38 * sin(loopPhase(t, 0.68) + ph)) * haloSpread, (0.08 + 0.22 * cos(loopPhase(t, 0.82) + ph)) * (0.35 + 0.65 * haloSpread));
    vec2 centerB = vec2((0.48 + 0.36 * cos(loopPhase(t, 0.60) + ph * 1.4)) * haloSpread, (-0.08 + 0.22 * sin(loopPhase(t, 0.76) + 1.6)) * (0.35 + 0.65 * haloSpread));

    float nWarp = snoise(p * 1.15 + loopNoiseOffset(t, vec2(0.26, -0.20), 0.9)) * (0.12 * bloomWarp);
    float dA = length((p - centerA) * vec2(0.86, 1.18)) + nWarp;
    float dB = length((p - centerB) * vec2(0.86, 1.18)) - nWarp * 0.8;

    float ringA = 0.5 + 0.5 * sin(dA * (8.2 * ringScale) - loopPhase(t, 1.65));
    float ringB = 0.5 + 0.5 * sin(dB * (7.2 * ringScale) - loopPhase(t, 1.42) + 1.5);
    float haloA = exp(-dA * dA * 1.85);
    float haloB = exp(-dB * dB * 1.75);

    vec3 bloomA = samplePaletteCyclic(dA * (0.72 * ringScale) - loopCyclic(t, 0.38), u_paletteCount, 0.06);
    vec3 bloomB = samplePaletteCyclic(dB * (0.66 * ringScale) - loopCyclic(t, 0.34) + 0.38, u_paletteCount, 0.06);
    float mixWeight = clamp(haloB / max(0.001, haloA + haloB), 0.15, 0.85);
    vec3 col = mix(bloomA, bloomB, mixWeight);
    col = mix(col, mix(col * 0.72 + u_creviceTint * 0.28, mix(deepLeft, deepMid, 0.55), 0.5), smoothstep(0.48, 0.05, ringA * 0.6 + ringB * 0.4) * 0.48);

    // Radiant concentric ring peaks & core glow scaled by Wave White and Core Glow
    float peak = max(
      smoothstep(mix(0.80, 0.38, whiteNorm), 0.98, ringA) * (0.55 + 0.45 * haloA),
      smoothstep(mix(0.80, 0.38, whiteNorm), 0.98, ringB) * (0.55 + 0.45 * haloB)
    );
    float coreBloom = exp(-dA * dA * 4.6) * 0.72 + exp(-dB * dB * 4.2) * 0.80;
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.20), clamp((peak * 0.82 + coreBloom * 0.58) * min(1.25, whiteAmt) * coreGlow, 0.0, 0.88));
    return col;
  }

  vec3 patternSolarCaustics(vec2 p, vec2 uv, float t, float whiteAmt, vec3 deepLeft, vec3 deepMid, vec4 params) {
    float cScale = max(0.3, params.x);
    float shimmer = max(0.0, params.y);
    float webContrast = max(0.15, params.z);
    float filGlow = max(0.0, params.w);

    float ph = u_phaseOffset * 6.2831;
    float whiteNorm = clamp(whiteAmt / 1.25, 0.0, 1.0);
    vec2 pc = p * (1.25 * cScale);

    vec2 w1 = vec2(
      snoise(pc * 0.85 + vec2(ph, 0.0) + loopNoiseOffset(t, vec2(0.16, -0.12), 0.3)),
      snoise(pc * 0.85 + vec2(3.7, ph) + loopNoiseOffset(t, vec2(-0.14, 0.15), 2.5))
    ) * (0.48 * shimmer);
    vec2 pcW = pc + w1;

    // Intersecting rotated wave lattices forming luminous water-caustic webs
    float latA = abs(sin(pcW.x * 2.3 + pcW.y * 1.7 - loopPhase(t, 0.52)) + cos(pcW.x * 1.4 - pcW.y * 2.5 + loopPhase(t, 0.44)));
    float latB = abs(sin(pcW.x * 1.9 - pcW.y * 2.1 + loopPhase(t, 0.48) + 1.4) + cos(pcW.x * 2.4 + pcW.y * 1.3 - loopPhase(t, 0.38)));
    float causticNet = 1.0 - clamp(min(latA, latB) * 0.72, 0.0, 1.0);
    float filament = pow(causticNet, mix(3.4, 1.6, clamp((webContrast - 0.2) / 1.8, 0.0, 1.0)));

    float tidePhase = uv.x * 0.72 + w1.x * 0.35 + causticNet * 0.28 - loopCyclic(t, 0.04);
    vec3 col = samplePaletteCyclic(tidePhase, u_paletteCount, 0.05);
    col = mix(col, mix(col * 0.75 + u_creviceTint * 0.25, mix(deepLeft, deepMid, uv.x), 0.42), clamp((1.0 - causticNet) * 0.38 * webContrast, 0.0, 0.72));

    float brightWeb = smoothstep(mix(0.46, 0.18, whiteNorm), 0.96, filament);
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.24), clamp(brightWeb * min(0.82, 0.56 * whiteAmt) * filGlow, 0.0, 0.88));
    return col;
  }

  vec3 patternSpiralVortex(vec2 p, vec2 uv, float t, float whiteAmt, vec3 deepLeft, vec3 deepMid, vec4 params) {
    float arms = max(1.0, floor(params.x + 0.5));
    float twist = max(0.0, params.y);
    float vWarp = max(0.0, params.z);
    float coreGlow = max(0.0, params.w);

    float ph = u_phaseOffset * 6.2831;
    float whiteNorm = clamp(whiteAmt / 1.25, 0.0, 1.0);

    vec2 center = vec2(0.28 * sin(loopPhase(t, 0.26) + ph), 0.12 * cos(loopPhase(t, 0.32) + ph));
    vec2 dp = (p - center) * vec2(0.82, 1.15);
    float nSwirl = snoise(dp * 1.25 + loopNoiseOffset(t, vec2(0.14, -0.11), 1.1)) * (0.35 * vWarp);
    float r = length(dp);
    float theta = atan(dp.y, dp.x);

    float spiralPhase = (theta / 6.2831853) * arms + r * (0.95 * twist) + nSwirl - loopCyclic(t, 0.14);
    vec3 col = samplePaletteCyclic(spiralPhase, u_paletteCount, 0.04);

    float armWave = 0.5 + 0.5 * sin(spiralPhase * 6.2831853);
    col = mix(col, mix(col * 0.76 + u_creviceTint * 0.24, mix(deepLeft, deepMid, 0.5), 0.4), smoothstep(0.45, 0.05, armWave) * 0.32);

    float armRidge = smoothstep(mix(0.82, 0.38, whiteNorm), 0.99, armWave);
    float coreHalo = exp(-r * r * 3.6);
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.24), clamp((armRidge * 0.48 + coreHalo * 0.65) * min(1.2, whiteAmt) * coreGlow, 0.0, 0.85));
    return col;
  }

  vec3 patternChromaticDunes(vec2 p, vec2 uv, float t, float whiteAmt, vec3 deepLeft, vec3 deepMid, vec4 params) {
    float duneHeight = max(0.15, params.x);
    float hCurve = max(0.25, params.y);
    float softness = max(0.08, params.z);
    float ridgeGlow = max(0.0, params.w);

    float ph = u_phaseOffset * 6.2831;
    float whiteNorm = clamp(whiteAmt / 1.25, 0.0, 1.0);
    float n = clamp(floor(u_paletteCount + 0.5), 2.0, 8.0);

    // Base sky tint from first stop with subtle moving upper tide
    vec3 col = mix(getPaletteColor(0), deepLeft, (0.5 + 0.5 * sin(p.x * 1.4 - loopPhase(t, 0.55) + ph)) * 0.22);
    float edgeBlur = mix(0.014, 0.13, clamp(softness / 2.0, 0.0, 1.0));

    // Parallax-layered undulating horizon strata rolling vividly across the glass
    for (int i = 1; i < 8; i++) {
      float fi = float(i);
      if (fi >= n) continue;
      float baseH = 1.0 - (fi / n);
      float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
      float driftRate = (0.58 + 0.18 * fi) * dir;
      float drift = loopPhase(t, driftRate);
      float swell = 0.045 * sin(loopPhase(t, 0.85) + fi * 1.9 + ph);
      vec2 duneNoisePos = vec2(p.x * (1.05 * hCurve), fi * 2.1) + loopNoiseOffset(t, vec2(driftRate * 0.45, 0.0), fi * 1.3);
      float wave = (0.155 * sin(p.x * (1.75 * hCurve) + drift + fi * 1.7 + ph)
        + 0.075 * snoise(duneNoisePos)
        + swell) * duneHeight;
      float horizonY = baseH + wave;

      float dist = horizonY - uv.y;
      float layerMask = smoothstep(-edgeBlur, edgeBlur, dist);
      vec3 layerCol = getPaletteColor(i);
      vec3 shadedLayer = mix(layerCol, mix(layerCol * 0.74 + u_creviceTint * 0.26, deepMid, 0.45), clamp(dist * 1.75, 0.0, 0.62));
      col = mix(col, shadedLayer, layerMask);

      // Crisp sunlit silk highlight crest rolling right along each dune ridge
      float ridge = exp(-pow(dist / max(0.018, edgeBlur * 0.78), 2.0));
      col = mix(col, mix(u_colorHighlight, layerCol, 0.18), clamp(ridge * min(0.85, 0.62 * whiteAmt) * ridgeGlow, 0.0, 0.84));
    }
    return col;
  }

  vec3 evaluateWavePattern(float patIdx, vec2 p, vec2 uv, float t, float whiteAmt, vec3 deepLeft, vec3 deepMid, vec4 params) {
    if (patIdx < 0.5) {
      return patternSilkWaves(p, uv, t, whiteAmt, deepLeft, deepMid, params);
    } else if (patIdx < 1.5) {
      return patternAuroraMesh(p, uv, t, whiteAmt, deepLeft, deepMid, params);
    } else if (patIdx < 2.5) {
      return patternLiquidMarble(p, uv, t, whiteAmt, deepLeft, deepMid, params);
    } else if (patIdx < 3.5) {
      return patternPrismaticStripes(p, uv, t, whiteAmt, deepLeft, deepMid, params);
    } else if (patIdx < 4.5) {
      return patternRadialBloom(p, uv, t, whiteAmt, deepLeft, deepMid, params);
    } else if (patIdx < 5.5) {
      return patternSolarCaustics(p, uv, t, whiteAmt, deepLeft, deepMid, params);
    } else if (patIdx < 6.5) {
      return patternSpiralVortex(p, uv, t, whiteAmt, deepLeft, deepMid, params);
    }
    return patternChromaticDunes(p, uv, t, whiteAmt, deepLeft, deepMid, params);
  }

  vec3 sampleMediaBackdrop(vec2 uv) {
    float cAspect = max(0.01, u_aspect);
    float mAspect = max(0.01, u_mediaAspect);
    vec2 centered = uv - 0.5;

    if (u_mediaFitMode < 0.5) {
      // Cover: fill frame edge-to-edge while preserving media aspect ratio
      if (cAspect > mAspect) {
        centered.y *= mAspect / cAspect;
      } else {
        centered.x *= cAspect / mAspect;
      }
      vec2 sampleUv = clamp(centered + 0.5, 0.0, 1.0);
      return texture2D(u_mediaTex, sampleUv).rgb;
    } else {
      // Contain: show entire media frame cleanly inside subtle architectural matte
      if (cAspect > mAspect) {
        centered.x *= cAspect / mAspect;
      } else {
        centered.y *= mAspect / cAspect;
      }
      vec2 sampleUv = centered + 0.5;
      vec3 matte = vec3(0.07, 0.08, 0.11);
      bool inside = sampleUv.x >= 0.0 && sampleUv.x <= 1.0 && sampleUv.y >= 0.0 && sampleUv.y <= 1.0;
      return inside ? texture2D(u_mediaTex, clamp(sampleUv, 0.0, 1.0)).rgb : matte;
    }
  }

  void main() {
    float mediaWeight = (u_mediaReady > 0.5) ? clamp(u_mediaBlend, 0.0, 1.0) : 0.0;
    vec3 col;

    if (mediaWeight >= 0.999) {
      col = sampleMediaBackdrop(vUv);
    } else {
      // Keep wide banners identical while preserving lush wave spread on square & portrait tiles
      float waveAspect = max(u_aspect, 1.35);
      vec2 p = (vUv - 0.5) * vec2(waveAspect, 1.0);
      float t = u_time;
      float whiteAmt = clamp(u_waveWhite, 0.0, 1.5);

      // Rich saturated anchors derived purely from the theme's own palette (never gray/black)
      vec3 deepLeft = mix(u_colorLeft, u_creviceTint, 0.42);
      vec3 deepMid = mix(u_colorMid, u_creviceTint, 0.48);

      vec3 colA = evaluateWavePattern(u_pattern, p, vUv, t, whiteAmt, deepLeft, deepMid, u_patternParams);
      if (u_patternNext >= 0.0 && u_patternBlend > 0.001) {
        vec3 colB = evaluateWavePattern(u_patternNext, p, vUv, t, whiteAmt, deepLeft, deepMid, u_patternParamsNext);
        col = mix(colA, colB, clamp(u_patternBlend, 0.0, 1.0));
      } else {
        col = colA;
      }

      if (mediaWeight > 0.001) {
        vec3 mediaCol = sampleMediaBackdrop(vUv);
        col = mix(col, mediaCol, mediaWeight);
      }
    }

    // Anti-banding dither on raw backdrop pass + optional antialiased rounded-corner mask
    float dither = (1.0 - mediaWeight) * (interleavedGradientNoise(gl_FragCoord.xy) - 0.5) * (1.2 / 255.0);
    float alpha = 1.0;
    if (u_cornerRadiusPx > 0.5) {
      vec2 qPx = (vUv - 0.5) * u_sizePx;
      float cornerDist = sdRoundedBox(qPx, u_sizePx * 0.5, u_cornerRadiusPx);
      alpha = 1.0 - smoothstep(-0.75, 0.75, cornerDist);
      if (alpha <= 0.001) discard;
    }
    vec3 finalCol = clamp(col + dither, 0.0, 1.0);
    gl_FragColor = vec4(finalCol * alpha, alpha);
  }
`;

/**
 * PASS 1 ALTERNATIVE: Custom Uploaded Video / Image Backdrop Shader
 * Renders a user-uploaded THREE.VideoTexture or THREE.Texture with aspect-preserving
 * Cover (0.0) or Contain (1.0) framing and optional antialiased rounded corners.
 */
export const MEDIA_BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D u_mediaTex;
  uniform float u_aspect;
  uniform float u_mediaAspect;
  uniform float u_fitMode;
  uniform vec2 u_sizePx;
  uniform float u_cornerRadiusPx;

  ${SIMPLEX_NOISE_GLSL}

  void main() {
    float alpha = 1.0;
    if (u_cornerRadiusPx > 0.5) {
      vec2 qPx = (vUv - 0.5) * u_sizePx;
      float cornerDist = sdRoundedBox(qPx, u_sizePx * 0.5, u_cornerRadiusPx);
      alpha = 1.0 - smoothstep(-0.75, 0.75, cornerDist);
      if (alpha <= 0.001) discard;
    }

    float cAspect = max(0.01, u_aspect);
    float mAspect = max(0.01, u_mediaAspect);
    vec2 uv = vUv - 0.5;

    if (u_fitMode < 0.5) {
      // Cover: fill frame edge-to-edge while preserving media aspect ratio
      if (cAspect > mAspect) {
        uv.y *= mAspect / cAspect;
      } else {
        uv.x *= cAspect / mAspect;
      }
      vec2 sampleUv = clamp(uv + 0.5, 0.0, 1.0);
      vec3 col = texture2D(u_mediaTex, sampleUv).rgb;
      gl_FragColor = vec4(col * alpha, alpha);
    } else {
      // Contain: show entire media frame cleanly inside subtle architectural matte
      if (cAspect > mAspect) {
        uv.x *= cAspect / mAspect;
      } else {
        uv.y *= mAspect / cAspect;
      }
      vec2 sampleUv = uv + 0.5;
      vec3 matte = vec3(0.07, 0.08, 0.11);
      bool inside = sampleUv.x >= 0.0 && sampleUv.x <= 1.0 && sampleUv.y >= 0.0 && sampleUv.y <= 1.0;
      vec3 col = inside ? texture2D(u_mediaTex, clamp(sampleUv, 0.0, 1.0)).rgb : matte;
      gl_FragColor = vec4(col * alpha, alpha);
    }
  }
`;

/**
 * PASS 2: Fixed Architectural Curved Fluted Glass Spline Overlay
 * Samples Pass 1 (`u_backdropTex`) through stationary curved diagonal glass ribs using
 * physical Snell's-law RGB refraction, steep cylindrical edge distortion, chromatic
 * dispersion, frosted 5-tap glass transmission, internal caustics, and Schlick Fresnel.
 */
export const FLUTED_GLASS_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform sampler2D u_backdropTex;
  uniform float u_aspect;
  uniform float u_angle;
  uniform float u_freq;
  uniform float u_curvature;
  uniform float u_phaseOffset;
  uniform float u_glassPattern;
  uniform float u_glassType;
  uniform float u_patternShape;
  uniform float u_refraction;
  uniform float u_ribCurve;
  uniform float u_divisionStrength;
  uniform float u_highlightStrength;
  uniform float u_frost;
  uniform float u_glassEnabled;
  uniform float u_cardLens;
  uniform vec4 u_cardRect;
  uniform float u_cardRadius;
  uniform float u_neutralGlass;
  uniform vec2 u_backdropUvScale;
  uniform vec2 u_backdropUvHalfTexel;
  uniform vec2 u_sizePx;
  uniform float u_cornerRadiusPx;

  uniform vec3 u_colorAccent;
  uniform vec3 u_colorHighlight;
  uniform vec3 u_creviceTint;

  uniform float u_washCenter;
  uniform float u_washWidth;
  uniform float u_washStrength;

  ${SIMPLEX_NOISE_GLSL}

  // Mirror-folded UV helper scaled cleanly into the active Pass 1 sub-rect with half-texel clamping
  vec2 mirrorUv(vec2 uv) {
    vec2 m = mod(abs(uv), 2.0);
    vec2 folded = vec2(
      m.x > 1.0 ? 2.0 - m.x : m.x,
      m.y > 1.0 ? 2.0 - m.y : m.y
    );
    vec2 scaled = folded * u_backdropUvScale;
    vec2 lo = u_backdropUvHalfTexel;
    vec2 hi = max(lo, u_backdropUvScale - u_backdropUvHalfTexel);
    return clamp(scaled, lo, hi);
  }

  // Sample Pass 1 continuous color canvas with crisp RGB chromatic split + 4-tap frosted transmission (7 lookups total)
  vec3 sampleRefractedChannel(vec2 uvR, vec2 uvG, vec2 uvB, vec2 tangentStep) {
    vec3 c0 = vec3(
      texture2D(u_backdropTex, mirrorUv(uvR)).r,
      texture2D(u_backdropTex, mirrorUv(uvG)).g,
      texture2D(u_backdropTex, mirrorUv(uvB)).b
    );

    vec3 c1 = texture2D(u_backdropTex, mirrorUv(uvG + tangentStep)).rgb;
    vec3 c2 = texture2D(u_backdropTex, mirrorUv(uvG - tangentStep)).rgb;
    vec3 c3 = texture2D(u_backdropTex, mirrorUv(uvG + tangentStep * 2.0)).rgb;
    vec3 c4 = texture2D(u_backdropTex, mirrorUv(uvG - tangentStep * 2.0)).rgb;

    vec3 blur = (c1 + c2) * 0.34 + (c3 + c4) * 0.16;
    return c0 * 0.48 + blur * 0.52;
  }

  // Evaluate 3D cross-sectional optical profile for a single rib axis given u_glassType (0..3)
  void evalGlassProfile(
    float t,
    float fw,
    float ribCurve,
    float glassType,
    out float nxOut,
    out float bevelL,
    out float bevelR,
    out float seamOut,
    out float edgeShadowOut
  ) {
    float curveT = clamp((ribCurve - 0.5) / 2.0, 0.0, 1.0);
    float curveScale = clamp(0.68 + 0.30 * ribCurve, 0.75, 1.35);

    float leftSeam = smoothstep(0.0, max(0.036, fw * 2.0), t);
    float rightEdge = smoothstep(1.0, 1.0 - max(0.020, fw * 1.6), t);
    seamOut = leftSeam * rightEdge;
    edgeShadowOut = smoothstep(0.0, 0.10, t) * smoothstep(1.0, 0.93, t);

    if (glassType < 0.5) {
      // 0: Reeded Convex — shingled cylindrical glass rod
      float s = pow(clamp(t, 0.0001, 1.0), mix(0.84, 0.56, curveT));
      float nx = mix(-0.88, 0.96, s);
      float spanL = mix(0.11, 0.24, curveT);
      float spanR = mix(0.86, 0.72, curveT);
      bevelL = 1.0 - smoothstep(0.0, spanL, t);
      bevelR = smoothstep(spanR, 1.0, t);
      nx = mix(nx, -0.992, bevelL * clamp(0.48 * ribCurve, 0.25, 0.90));
      nx = mix(nx, 0.994, bevelR * clamp(0.40 * ribCurve, 0.20, 0.85));
      nxOut = clamp(nx * curveScale, -0.994, 0.995);
    } else if (glassType < 1.5) {
      // 1: Concave Fluted — inverted carved channel with crisp outer ridges
      float centered = t * 2.0 - 1.0;
      float shaped = sign(centered) * pow(abs(centered), mix(1.18, 0.68, curveT));
      float nx = -shaped * 0.94;
      bevelL = 1.0 - smoothstep(0.0, 0.18, t);
      bevelR = smoothstep(0.82, 1.0, t);
      nx = mix(nx, 0.985, bevelL * clamp(0.42 * ribCurve, 0.20, 0.85));
      nx = mix(nx, -0.985, bevelR * clamp(0.42 * ribCurve, 0.20, 0.85));
      nxOut = clamp(nx * curveScale, -0.994, 0.994);
    } else if (glassType < 2.5) {
      // 2: Faceted Prism — crisp flat angled triangular crystal facets meeting at t = 0.5
      float side = t < 0.5 ? -1.0 : 1.0;
      float apexSoft = smoothstep(0.5 - max(0.025, fw * 1.8), 0.5 + max(0.025, fw * 1.8), t);
      float nx = mix(-0.84, 0.84, apexSoft);
      bevelL = exp(-pow((t - 0.5) / 0.045, 2.0));
      bevelR = (1.0 - smoothstep(0.0, 0.08, t)) + smoothstep(0.92, 1.0, t);
      nxOut = clamp(nx * curveScale + side * 0.06, -0.99, 0.99);
      float apexSeam = 1.0 - 0.35 * exp(-pow((t - 0.5) / max(0.018, fw * 1.6), 2.0));
      seamOut *= apexSeam;
    } else {
      // 3: Soft Pillow — smooth continuous sinusoidal wave glass with minimal seam cut
      float nx = -sin(t * 6.283185) * 0.86;
      bevelL = pow(max(0.0, -sin(t * 6.283185)), 2.0) * 0.65;
      bevelR = pow(max(0.0, sin(t * 6.283185)), 2.0) * 0.65;
      nxOut = clamp(nx * curveScale, -0.985, 0.985);
      seamOut = mix(0.76, 1.0, seamOut);
      edgeShadowOut = mix(0.86, 1.0, edgeShadowOut);
    }
  }

  void main() {
    // Subpixel antialiased rounded-corner clip when rendering directly to the shared screen canvas
    float alpha = 1.0;
    if (u_cornerRadiusPx > 0.5) {
      vec2 qPx = (vUv - 0.5) * u_sizePx;
      float cornerDist = sdRoundedBox(qPx, u_sizePx * 0.5, u_cornerRadiusPx);
      alpha = 1.0 - smoothstep(-0.75, 0.75, cornerDist);
      if (alpha <= 0.001) discard;
    }

    // Bypass directly to raw Pass 1 continuous animated canvas when Glass Overlay is toggled OFF
    if (u_glassEnabled < 0.5) {
      vec3 rawCol = texture2D(u_backdropTex, mirrorUv(vUv)).rgb;
      gl_FragColor = vec4(rawCol * alpha, alpha);
      return;
    }

    float refractAmt = clamp(u_refraction, 0.0, 4.0);
    float ribCurve = clamp(u_ribCurve, 0.5, 2.5);
    float divAmt = clamp(u_divisionStrength, 0.0, 2.0);
    float hlAmt = clamp(u_highlightStrength, 0.0, 2.0);
    float frostAmt = clamp(u_frost, 0.0, 2.5);
    float shapeParam = clamp(u_patternShape, 0.2, 2.5);
    vec2 p = (vUv - 0.5) * vec2(u_aspect, 1.0);

    // ------------------------------------------------------------------
    // Stage 1: Glass Pattern Layout (0:C-Curve, 1:S-Curve, 2:Straight, 3:Chevron, 4:Waffle, 5:Concentric)
    // ------------------------------------------------------------------
    float cardBezel = 0.0;
    vec2 cardGrad = vec2(0.0);
    vec2 cardWarpP = vec2(0.0);
    if (u_cardLens > 0.5) {
      vec2 qCard = p - u_cardRect.xy;
      float cardBox = sdRoundedBox(qCard, u_cardRect.zw, u_cardRadius);
      float eps = 0.004;
      vec2 gradRaw = vec2(
        sdRoundedBox(qCard + vec2(eps, 0.0), u_cardRect.zw, u_cardRadius) -
          sdRoundedBox(qCard - vec2(eps, 0.0), u_cardRect.zw, u_cardRadius),
        sdRoundedBox(qCard + vec2(0.0, eps), u_cardRect.zw, u_cardRadius) -
          sdRoundedBox(qCard - vec2(0.0, eps), u_cardRect.zw, u_cardRadius)
      );
      cardGrad = normalize(gradRaw + vec2(0.0001));
      cardBezel = exp(-pow(cardBox / 0.032, 2.0)) * clamp(refractAmt, 0.35, 1.5);
      cardWarpP = cardGrad * cardBezel * 0.036;
    }

    vec2 pGlass = p - cardWarpP;

    float ct = cos(u_angle);
    float st = sin(u_angle);
    vec2 baseU = vec2(ct, st);
    vec2 baseV = vec2(-st, ct);

    float u = dot(pGlass, baseU);
    float v = dot(pGlass, baseV);

    vec2 axisU = baseU;
    vec2 axisV = baseV;
    float phase = 0.0;
    float alongCoord = v;
    float fluteId = 0.0;
    float t = 0.0;

    float nxFlute = 0.0;
    float nyFlute = 0.0;
    float nzFlute = 1.0;
    float leftBevelCurve = 0.0;
    float rightBevelCurve = 0.0;
    float seam = 1.0;
    float edgeShadow = 1.0;
    vec2 nScreenXY = vec2(0.0);
    float curveT = clamp((ribCurve - 0.5) / 2.0, 0.0, 1.0);
    float zTighten = mix(0.76, 0.94, curveT);

    if (u_glassPattern < 0.5) {
      // 0: C-Curve — classic concave arched architectural flutes
      float leftWeight = smoothstep(1.30, -1.65, pGlass.x);
      float pyShift = mix(-0.12, 0.34, clamp((shapeParam - 0.2) / 2.3, 0.0, 1.0));
      float pyCentered = pGlass.y + pyShift;
      float bow = (u_curvature * pyCentered * pyCentered + 0.026 * sin(v * 2.1 + 0.25)) * (0.34 + 0.66 * leftWeight);
      phase = (u + bow) * u_freq + u_phaseOffset;
    } else if (u_glassPattern < 1.5) {
      // 1: S-Curve — flowing serpentine S-wave glass splines
      float sFreq = 2.6 * shapeParam;
      float sAmp = max(0.02, u_curvature * 1.35);
      float waveOffset = sAmp * sin(v * sFreq + 0.35);
      float slope = sAmp * sFreq * cos(v * sFreq + 0.35);
      phase = (u + waveOffset) * u_freq + u_phaseOffset;
      axisU = normalize(baseU + slope * baseV);
      axisV = vec2(-axisU.y, axisU.x);
    } else if (u_glassPattern < 2.5) {
      // 2: Straight — crisp geometric parallel architectural flutes
      phase = u * u_freq + u_phaseOffset;
    } else if (u_glassPattern < 3.5) {
      // 3: Chevron — bold geometric herringbone V-angled flutes
      float apex = (shapeParam - 1.0) * 0.45;
      float foldSlope = 0.35 + u_curvature * 2.15;
      float dv = v - apex;
      float smoothAbs = sqrt(dv * dv + 0.0018);
      float smoothSign = dv / smoothAbs;
      phase = (u + smoothAbs * foldSlope) * u_freq + u_phaseOffset;
      axisU = normalize(baseU + smoothSign * foldSlope * baseV);
      axisV = vec2(-axisU.y, axisU.x);
    } else if (u_glassPattern < 4.5) {
      // 4: Waffle Grid — orthogonal cross-ribbed glass block cells
      float phaseU = (u + u_curvature * 0.28 * v * v) * u_freq + u_phaseOffset;
      float phaseV = (v + u_curvature * 0.14 * u * u) * (u_freq * clamp(shapeParam, 0.35, 2.2)) + u_phaseOffset * 0.7;

      float tU = fract(phaseU);
      float tV = fract(phaseV);
      float fwU = max(fwidth(phaseU), 0.0018);
      float fwV = max(fwidth(phaseV), 0.0018);

      float nxU, bLU, bRU, sU, eU;
      float nxV, bLV, bRV, sV, eV;
      evalGlassProfile(tU, fwU, ribCurve, u_glassType, nxU, bLU, bRU, sU, eU);
      evalGlassProfile(tV, fwV, ribCurve, u_glassType, nxV, bLV, bRV, sV, eV);

      nxFlute = clamp((nxU + nxV) * 0.68, -0.992, 0.992);
      nyFlute = clamp((nxV - nxU) * 0.45, -0.85, 0.85);
      nzFlute = sqrt(max(0.04, 1.0 - min(0.96, nxFlute * nxFlute * zTighten + nyFlute * nyFlute * 0.7)));

      nScreenXY = (nxU * 0.78) * baseU + (nxV * 0.78) * baseV;
      leftBevelCurve = max(bLU, bLV);
      rightBevelCurve = max(bRU, bRV);
      seam = sU * sV;
      edgeShadow = eU * eV;
      t = min(tU, tV);
      fluteId = floor(phaseU) + floor(phaseV) * 1.7;
    } else {
      // 5: Concentric — architectural bullseye Fresnel circular glass rings
      vec2 cCenter = vec2((shapeParam - 1.0) * 0.90, 0.0);
      vec2 rel = (pGlass - cCenter) * vec2(1.0, 1.0 + u_curvature * 2.2);
      float rad = length(rel);
      phase = rad * u_freq * 1.12 + u_phaseOffset;
      axisU = normalize(rel + vec2(0.0001));
      axisV = vec2(-axisU.y, axisU.x);
      alongCoord = atan(rel.y, rel.x);
    }

    // ------------------------------------------------------------------
    // Stage 2: Glass Type Optical Cross-Section Normals (for single-axis patterns)
    // ------------------------------------------------------------------
    if (u_glassPattern < 3.5 || u_glassPattern >= 4.5) {
      fluteId = floor(phase);
      t = fract(phase);
      float fw = max(fwidth(phase), 0.0018);

      evalGlassProfile(t, fw, ribCurve, u_glassType, nxFlute, leftBevelCurve, rightBevelCurve, seam, edgeShadow);

      float glassUndulation = (u_glassPattern < 2.5 && u_glassPattern >= 1.5)
        ? 0.02 * sin(alongCoord * 2.0 + fluteId * 0.95)
        : 0.065 * sin(alongCoord * 2.2 + fluteId * 0.95);
      nyFlute = glassUndulation;
      nzFlute = sqrt(max(0.035, 1.0 - min(0.965, nxFlute * nxFlute * zTighten + nyFlute * nyFlute)));

      nScreenXY = nxFlute * axisU + nyFlute * axisV;
    }

    nScreenXY += cardGrad * cardBezel * 0.40;

    vec3 N = normalize(vec3(nxFlute, nyFlute, nzFlute));
    vec3 Nscreen = normalize(vec3(nScreenXY, nzFlute));

    // ------------------------------------------------------------------
    // Stage 3: Physical Snell's Law Refraction & Chromatic Dispersion on Pass 1
    // ------------------------------------------------------------------
    vec3 incident = vec3(0.0, 0.0, -1.0);

    // Extra chromatic prism dispersion for Faceted Prism glass type
    float prismBoost = (u_glassType > 1.5 && u_glassType < 2.5) ? 1.38 : 1.0;
    float dispSpread = 0.068 * min(refractAmt, 3.2) * prismBoost;
    float iorR = max(1.12, 1.47 - dispSpread);
    float iorG = 1.52;
    float iorB = 1.57 + dispSpread;

    vec3 refrR = refract(incident, Nscreen, 1.0 / iorR);
    vec3 refrG = refract(incident, Nscreen, 1.0 / iorG);
    vec3 refrB = refract(incident, Nscreen, 1.0 / iorB);

    // Strong cylindrical optical displacement amplified by both refraction & rib curvature
    float bevelLensAmp = 1.0 + (0.85 + 0.55 * ribCurve) * (leftBevelCurve + rightBevelCurve);
    float opticalThickness = 0.21 * refractAmt * (0.78 + 0.22 * ribCurve) * bevelLensAmp;
    vec2 aspectScale = vec2(1.0 / u_aspect, 1.0);

    vec2 uvR = vUv + refrR.xy * opticalThickness * aspectScale;
    vec2 uvG = vUv + refrG.xy * opticalThickness * aspectScale;
    vec2 uvB = vUv + refrB.xy * opticalThickness * aspectScale;

    // Directional frosted-glass transmission along the local flute tangent (bypassable at 0)
    vec2 tangentStep = axisV * (0.0085 * clamp(refractAmt, 0.25, 2.2) * frostAmt) * aspectScale;
    vec3 refractedCol = frostAmt <= 0.01
      ? vec3(
          texture2D(u_backdropTex, mirrorUv(uvR)).r,
          texture2D(u_backdropTex, mirrorUv(uvG)).g,
          texture2D(u_backdropTex, mirrorUv(uvB)).b
        )
      : sampleRefractedChannel(uvR, uvG, uvB, tangentStep);

    // Subtle internal glass magnification clarity at the rib center vs slight optical richness at edges
    float edgeDispMask = clamp(leftBevelCurve * 0.95 + rightBevelCurve * 0.85 + cardBezel * 0.85, 0.0, 1.0);

    // Neutral glass diagnostics & continuous media-to-procedural reflection blend
    float neutralGlass = clamp(u_neutralGlass, 0.0, 1.0);
    vec3 highlightCol = mix(u_colorHighlight, vec3(1.0), neutralGlass);
    vec3 accentCol = mix(u_colorAccent, vec3(0.88, 0.91, 0.96), neutralGlass);
    vec3 creviceCol = mix(u_creviceTint, vec3(0.46, 0.51, 0.60), neutralGlass);

    // Luminous pastel prismatic dispersion shimmer along steep refractive bevels
    vec3 prismTint = vec3(
      0.5 + 0.5 * sin(t * 6.2831 + 0.3 + fluteId * 0.7),
      0.5 + 0.5 * sin(t * 6.2831 + 2.4 + fluteId * 0.7),
      0.5 + 0.5 * sin(t * 6.2831 + 4.5 + fluteId * 0.7)
    );
    refractedCol = mix(refractedCol, mix(highlightCol, prismTint, mix(0.38, 0.52, neutralGlass)), edgeDispMask * 0.16 * min(refractAmt, 2.0) * min(hlAmt, 1.4));

    // Optical lens caustics: curved cylindrical glass concentrates transmitted light internally
    float causticPrimary = exp(-pow((t - 0.24) / 0.10, 2.0));
    float causticSecondary = exp(-pow((t - 0.78) / 0.06, 2.0));
    float causticEnergy = clamp((causticPrimary * 0.16 + causticSecondary * 0.10) * clamp(refractAmt, 0.0, 2.2) * hlAmt * seam, 0.0, 0.75);
    refractedCol = mix(refractedCol, highlightCol, causticEnergy * mix(1.0, 0.72, neutralGlass));

    // ------------------------------------------------------------------
    // Stage 4: Glass Surface Reflections, Schlick Fresnel & Right-Center Softbox Wash
    // ------------------------------------------------------------------
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 L = normalize(vec3(-0.48, 0.36, 0.80));
    vec3 H = normalize(L + V);

    vec3 L2 = normalize(vec3(0.62, -0.28, 0.73));
    vec3 H2 = normalize(L2 + V);

    float NdotH = clamp(dot(N, H), 0.0, 1.0);
    float NdotH2 = clamp(dot(N, H2), 0.0, 1.0);
    float NdotV = clamp(dot(N, V), 0.0, 1.0);

    // Glass Schlick Fresnel (F0 = 0.04)
    float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 3.2);

    // Glossy overhead studio softbox reflection + sharp clearcoat highlight + counter-rim glint
    float satinSpec = pow(NdotH, 9.5) * 0.28;
    float clearcoatSpec = pow(NdotH, 40.0) * 0.68;
    float counterGlint = pow(NdotH2, 30.0) * 0.30 * min(refractAmt, 1.8);
    float shoulderSheen = smoothstep(0.02, 0.10, t) * smoothstep(0.28, 0.09, t) * 0.26;

    vec3 litCol = refractedCol;

    // Apply crisp glassy studio reflection on top of refracted backdrop
    float reflectionAmt = clamp(
      ((satinSpec + clearcoatSpec + counterGlint + shoulderSheen) * (0.28 + 0.72 * seam) +
      fresnel * 0.32 * min(refractAmt, 1.8) * seam) * hlAmt,
      0.0,
      1.0
    );
    litCol = mix(litCol, highlightCol, reflectionAmt * mix(0.76, 0.68, neutralGlass));

    // Optional Preview UI Card perimeter bezel rim highlight
    litCol = mix(litCol, highlightCol, clamp(cardBezel * 0.34, 0.0, 0.85));

    // Controllable right-center overhead studio glass reflection wash (suppressed in neutral glass diagnostic mode)
    float xDiagWash = vUv.x - (vUv.y - 0.5) * 0.22;
    float washDist = (xDiagWash - u_washCenter) / u_washWidth;
    float wash = exp(-washDist * washDist) * (1.0 - neutralGlass);
    vec3 washReflect = mix(highlightCol, accentCol, 0.26);
    litCol = mix(litCol, washReflect, wash * u_washStrength * clamp(0.32 * hlAmt, 0.0, 0.72));

    // Controllable pastel-tinted glass edge thickness at the physical spline join
    vec3 glassEdgeTint = mix(refractedCol * 0.70 + creviceCol * 0.30, creviceCol, 0.42);
    vec3 washAwareEdge = mix(glassEdgeTint, mix(creviceCol, highlightCol, 0.60), wash * 0.58 * min(hlAmt, 1.2));
    float seamFloor = clamp(1.0 - 0.54 * divAmt, 0.12, 1.0);
    float aoFloor = clamp(1.0 - 0.18 * divAmt, 0.62, 1.0);
    float seamMix = mix(seamFloor, 1.0, seam);
    float aoMix = mix(aoFloor, 1.0, edgeShadow);
    litCol = mix(washAwareEdge, litCol, seamMix * aoMix);

    // Crisp hairline specular glass catch right along the inner overlap edge
    float glassEdgeCatch = exp(-pow((t - 0.062) / 0.017, 2.0)) * clamp(refractAmt, 0.25, 2.0) * min(divAmt, 1.8);
    litCol = mix(litCol, highlightCol, clamp(glassEdgeCatch * 0.54 * max(0.45, hlAmt), 0.0, 0.92));

    // ------------------------------------------------------------------
    // Stage 5: Anti-Banding Interleaved Gradient Noise Dithering
    // ------------------------------------------------------------------
    float dither = (interleavedGradientNoise(gl_FragCoord.xy) - 0.5) * (1.5 / 255.0);
    vec3 finalCol = clamp(litCol + dither, 0.0, 1.0);
    gl_FragColor = vec4(finalCol * alpha, alpha);
  }
`;
