/**
 * Two-Pass Optical Fluted Glass GLSL Shaders.
 *
 * PASS 1 (`BACKDROP_FRAGMENT_SHADER`):
 *   Renders a completely continuous, unbroken animated canvas of flowing high-contrast
 *   pastel color waves into an offscreen WebGLRenderTarget. Zero seams, zero flute cuts.
 *
 * PASS 2 (`FLUTED_GLASS_FRAGMENT_SHADER`):
 *   Overlays a stationary architectural pane of curved diagonal fluted glass splines
 *   (~27° slant, 12 flutes, concave left curvature) directly over Pass 1's texture.
 *   Visual separation into distinct layered ribbons comes authentically from optical
 *   Snell's-law RGB refraction, bevel distortion, chromatic dispersion, internal caustics,
 *   and Schlick Fresnel reflections.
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
  uniform vec3 u_palette[8];
  uniform float u_paletteCount;

  ${SIMPLEX_NOISE_GLSL}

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
    vec2 flowA = vec2(p.x * 0.58 * waveScale - t * 0.16, p.y * 0.92 * waveScale + t * 0.07);
    float n1 = snoise(flowA + vec2(u_phaseOffset * 6.0, 0.0));
    float n2 = snoise(flowA * 1.65 + vec2(n1 * 0.72 * flowWarp + 3.4, -n1 * 0.58 * flowWarp - t * 0.11));

    // Gently warped spatial coordinate preserving each theme's signature hue geography
    float xn = uv.x;
    float yn = uv.y;
    float xDiag = xn - (yn - 0.5) * 0.24 + n1 * 0.085 * flowWarp + 0.03 * sin(t * 0.28 + yn * 2.5);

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

    float w1Phase = (p.x * 2.85 + p.y * 1.95) * waveScale + n1 * 1.55 * flowWarp - t * 0.68;
    float w1Crest = smoothstep(w1Start, 0.96, sin(w1Phase));
    float w1Trough = smoothstep(-0.05, 0.92, -sin(w1Phase));

    // Secondary cross-flowing wave for lush organic interference & bending cues
    float w2Phase = (p.x * 1.75 - p.y * 3.45) * waveScale + n2 * 1.35 * flowWarp - t * 0.46;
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
    float ribbonY = p.y * 2.25 + (0.42 * sin(p.x * 1.55 * waveScale - t * 0.52) + n1 * 0.48 * flowWarp) * min(ribbonSweep, 1.8);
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
      snoise(p * 0.68 + vec2(t * 0.13 + ph, 1.7)),
      snoise(p * 0.68 + vec2(-t * 0.11 + 4.3, ph - 2.1))
    ) * (0.24 * meshWarp);
    vec2 q = p + warp;

    float n = clamp(floor(u_paletteCount + 0.5), 2.0, 8.0);
    float invSpread2 = 1.0 / (blobSpread * blobSpread);
    float densityScale = mix(1.0, 1.55, clamp((n - 2.0) / 6.0, 0.0, 1.0));

    vec3 colSum = vec3(0.0);
    float wSum = 0.0;

    // One Lissajous-orbiting Gaussian color lobe per active color stop (2..8)
    for (int i = 0; i < 8; i++) {
      float fi = float(i);
      if (fi >= n) continue;
      float frac = fi / max(1.0, n - 1.0);
      float baseX = mix(-1.26, 1.26, frac);
      float baseY = (mod(fi, 2.0) < 0.5 ? 0.16 : -0.16);
      float fx = 0.27 + 0.035 * fi;
      float fy = 0.33 + 0.042 * fi;
      vec2 center = vec2(
        baseX + 0.36 * orbitReach * sin(t * fx + ph + fi * 1.45),
        baseY + 0.20 * orbitReach * cos(t * fy + ph * 0.8 + fi * 1.15)
      );
      float w = exp(-dot(q - center, q - center) * (1.18 * densityScale) * invSpread2);
      colSum += getPaletteColor(i) * w;
      wSum += w;
    }

    // Subtle grounding lobe so transitions stay deep and velvety
    vec2 cGround = vec2(-0.35 + 0.52 * orbitReach * sin(t * 0.23 + 3.1), -0.28 + 0.16 * orbitReach * cos(t * 0.31));
    float wGround = exp(-dot(q - cGround, q - cGround) * 1.75 * invSpread2) * 0.42;
    colSum += mix(deepLeft, deepMid, 0.55) * wGround;
    wSum += wGround;

    vec3 col = colSum / max(0.001, wSum);

    // Drifting luminous aurora curtain scaled by Wave White and Aurora Mist
    vec2 cGlow = vec2(0.18 + 0.72 * orbitReach * sin(t * 0.26 + 0.6), 0.12 + 0.22 * orbitReach * cos(t * 0.35));
    vec2 dGlow = (q - cGlow) * vec2(0.85, 1.35);
    float mist = exp(-dot(dGlow, dGlow) * 1.85 * invSpread2);
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.24), clamp(mist * min(0.75, 0.52 * whiteAmt) * auroraMist, 0.0, 0.85));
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
      snoise(vec2(pm.x - t * 0.10 + ph, pm.y * 1.15 + t * 0.06)),
      snoise(vec2(pm.x + 5.2 + t * 0.08, pm.y * 1.15 - 1.3 - t * 0.09))
    );
    vec2 r = vec2(
      snoise(pm * 1.22 + q * (0.90 * swirlWarp) + vec2(1.7 - t * 0.11, 9.2 + t * 0.07)),
      snoise(pm * 1.22 + q * (0.90 * swirlWarp) + vec2(8.3 + t * 0.08, 2.8 - t * 0.10))
    );
    float f = snoise(pm * 0.95 + r * (0.98 * swirlWarp) + vec2(-t * 0.07, t * 0.05));

    float fold = 0.5 + 0.5 * sin((pm.x * 1.45 + pm.y * 0.95) + f * (2.15 * foldDensity) + r.y * (0.95 * swirlWarp) - t * 0.36);
    float eddy = clamp(0.5 + 0.5 * r.x, 0.0, 1.0);

    // Map warped marble field seamlessly across all 2..8 active color stops
    float marblePhase = uv.x * 0.52 + fold * 0.58 + eddy * 0.32 + f * 0.18 - t * 0.03;
    vec3 col = samplePaletteCyclic(marblePhase, u_paletteCount, 0.04);
    col = mix(col, mix(col * 0.78 + u_creviceTint * 0.22, mix(deepLeft, deepMid, eddy), 0.45), smoothstep(0.28, 0.02, fold) * 0.42);

    // Sweeping marbled highlight veins scaled by Wave White and Vein Glow
    float veinField = abs(sin(f * (2.55 * foldDensity) + r.x * (1.15 * swirlWarp) + pm.x * 0.85 - t * 0.30));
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

    float undulate = (0.22 * sin(vS * 2.4 - t * 0.48 + ph)
      + 0.11 * snoise(vec2(uS * 0.95, vS * 1.15 - t * 0.20))) * waveWiggle;
    float bandCoord = (uS + undulate) * (1.48 * stripeScale) - t * 0.28 + ph * 0.35;

    // Seamless cyclic band interpolation across all 2..8 active colors
    float edgePad = mix(0.0, 0.32, clamp((bandContrast - 0.2) / 1.8, 0.0, 1.0));
    vec3 col = samplePaletteCyclic(bandCoord, u_paletteCount, edgePad);

    // Subtle rich trough shading + sleek luminous stripe highlights
    float ridge = sin(bandCoord * 6.2831 * max(2.0, u_paletteCount * 0.5));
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

    vec2 centerA = vec2((-0.68 + 0.28 * sin(t * 0.32 + ph)) * haloSpread, (0.08 + 0.16 * cos(t * 0.41 + ph)) * (0.35 + 0.65 * haloSpread));
    vec2 centerB = vec2((0.72 + 0.26 * cos(t * 0.28 + ph * 1.4)) * haloSpread, (-0.06 + 0.18 * sin(t * 0.37 + 1.6)) * (0.35 + 0.65 * haloSpread));

    float nWarp = snoise(p * 1.15 + vec2(t * 0.12, -t * 0.09)) * (0.10 * bloomWarp);
    float dA = length((p - centerA) * vec2(0.86, 1.18)) + nWarp;
    float dB = length((p - centerB) * vec2(0.86, 1.18)) - nWarp * 0.8;

    float ringA = 0.5 + 0.5 * sin(dA * (7.2 * ringScale) - t * 1.05);
    float ringB = 0.5 + 0.5 * sin(dB * (6.4 * ringScale) - t * 0.88 + 1.5);
    float haloA = exp(-dA * dA * 2.1);
    float haloB = exp(-dB * dB * 1.9);

    vec3 bloomA = samplePaletteCyclic(dA * (0.64 * ringScale) - t * 0.11, u_paletteCount, 0.04);
    vec3 bloomB = samplePaletteCyclic(dB * (0.58 * ringScale) - t * 0.09 + 0.38, u_paletteCount, 0.04);
    float mixWeight = clamp(haloB / max(0.001, haloA + haloB), 0.18, 0.82);
    vec3 col = mix(bloomA, bloomB, mixWeight);
    col = mix(col, mix(col * 0.78 + u_creviceTint * 0.22, mix(deepLeft, deepMid, 0.5), 0.4), smoothstep(0.45, 0.05, ringA * 0.6 + ringB * 0.4) * 0.30);

    // Radiant concentric ring peaks & core glow scaled by Wave White and Core Glow
    float peak = max(
      smoothstep(mix(0.84, 0.42, whiteNorm), 0.99, ringA) * (0.45 + 0.55 * haloA),
      smoothstep(mix(0.84, 0.42, whiteNorm), 0.99, ringB) * (0.45 + 0.55 * haloB)
    );
    float coreBloom = exp(-dA * dA * 5.2) * 0.65 + exp(-dB * dB * 4.8) * 0.75;
    col = mix(col, mix(u_colorHighlight, u_colorAccent, 0.22), clamp((peak * 0.7 + coreBloom * 0.55) * min(1.2, whiteAmt) * coreGlow, 0.0, 0.85));
    return col;
  }

  void main() {
    vec2 p = (vUv - 0.5) * vec2(u_aspect, 1.0);
    float t = u_time;
    float whiteAmt = clamp(u_waveWhite, 0.0, 1.5);

    // Rich saturated anchors derived purely from the theme's own palette (never gray/black)
    vec3 deepLeft = mix(u_colorLeft, u_creviceTint, 0.42);
    vec3 deepMid = mix(u_colorMid, u_creviceTint, 0.48);

    vec3 col;
    if (u_pattern < 0.5) {
      col = patternSilkWaves(p, vUv, t, whiteAmt, deepLeft, deepMid, u_patternParams);
    } else if (u_pattern < 1.5) {
      col = patternAuroraMesh(p, vUv, t, whiteAmt, deepLeft, deepMid, u_patternParams);
    } else if (u_pattern < 2.5) {
      col = patternLiquidMarble(p, vUv, t, whiteAmt, deepLeft, deepMid, u_patternParams);
    } else if (u_pattern < 3.5) {
      col = patternPrismaticStripes(p, vUv, t, whiteAmt, deepLeft, deepMid, u_patternParams);
    } else {
      col = patternRadialBloom(p, vUv, t, whiteAmt, deepLeft, deepMid, u_patternParams);
    }

    // Anti-banding dither on raw backdrop pass
    float dither = (interleavedGradientNoise(gl_FragCoord.xy) - 0.5) * (1.2 / 255.0);
    gl_FragColor = vec4(clamp(col + dither, 0.0, 1.0), 1.0);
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
  uniform float u_refraction;
  uniform float u_ribCurve;
  uniform float u_divisionStrength;
  uniform float u_highlightStrength;
  uniform float u_frost;
  uniform float u_glassEnabled;
  uniform float u_cardLens;

  uniform vec3 u_colorAccent;
  uniform vec3 u_colorHighlight;
  uniform vec3 u_creviceTint;

  uniform float u_washCenter;
  uniform float u_washWidth;
  uniform float u_washStrength;

  ${SIMPLEX_NOISE_GLSL}

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  // Mirror-folded UV helper to guarantee clean bright sampling at outer borders under heavy refraction
  vec2 mirrorUv(vec2 uv) {
    vec2 m = mod(abs(uv), 2.0);
    return vec2(
      m.x > 1.0 ? 2.0 - m.x : m.x,
      m.y > 1.0 ? 2.0 - m.y : m.y
    );
  }

  // Sample Pass 1 continuous color canvas with subtle frosted-glass transmission along the flute axis
  vec3 sampleRefractedChannel(vec2 uvR, vec2 uvG, vec2 uvB, vec2 tangentStep) {
    vec3 c0 = vec3(
      texture2D(u_backdropTex, mirrorUv(uvR)).r,
      texture2D(u_backdropTex, mirrorUv(uvG)).g,
      texture2D(u_backdropTex, mirrorUv(uvB)).b
    );

    vec3 c1 = vec3(
      texture2D(u_backdropTex, mirrorUv(uvR + tangentStep)).r,
      texture2D(u_backdropTex, mirrorUv(uvG + tangentStep)).g,
      texture2D(u_backdropTex, mirrorUv(uvB + tangentStep)).b
    );

    vec3 c2 = vec3(
      texture2D(u_backdropTex, mirrorUv(uvR - tangentStep)).r,
      texture2D(u_backdropTex, mirrorUv(uvG - tangentStep)).g,
      texture2D(u_backdropTex, mirrorUv(uvB - tangentStep)).b
    );

    vec3 c3 = vec3(
      texture2D(u_backdropTex, mirrorUv(uvR + tangentStep * 2.0)).r,
      texture2D(u_backdropTex, mirrorUv(uvG + tangentStep * 2.0)).g,
      texture2D(u_backdropTex, mirrorUv(uvB + tangentStep * 2.0)).b
    );

    vec3 c4 = vec3(
      texture2D(u_backdropTex, mirrorUv(uvR - tangentStep * 2.0)).r,
      texture2D(u_backdropTex, mirrorUv(uvG - tangentStep * 2.0)).g,
      texture2D(u_backdropTex, mirrorUv(uvB - tangentStep * 2.0)).b
    );

    return c0 * 0.36 + (c1 + c2) * 0.22 + (c3 + c4) * 0.10;
  }

  void main() {
    // Bypass directly to raw Pass 1 continuous animated canvas when Glass Overlay is toggled OFF
    if (u_glassEnabled < 0.5) {
      gl_FragColor = texture2D(u_backdropTex, vUv);
      return;
    }

    float refractAmt = clamp(u_refraction, 0.0, 4.0);
    float ribCurve = clamp(u_ribCurve, 0.5, 2.5);
    float divAmt = clamp(u_divisionStrength, 0.0, 2.0);
    float hlAmt = clamp(u_highlightStrength, 0.0, 2.0);
    float frostAmt = clamp(u_frost, 0.0, 2.5);
    vec2 p = (vUv - 0.5) * vec2(u_aspect, 1.0);

    // ------------------------------------------------------------------
    // Stage 1: Stationary Curved Glass Splines
    // ------------------------------------------------------------------
    // Optional Preview UI Card perimeter Liquid Glass bezel lens
    float cardBox = sdRoundedBox(p - vec2(0.0, -0.09), vec2(0.56, 0.38), 0.075);
    float cardBezel = exp(-pow(cardBox / 0.045, 2.0)) * u_cardLens * clamp(refractAmt, 0.3, 1.5);
    vec2 cardGrad = normalize(p - vec2(0.0, -0.09) + vec2(0.0001));
    vec2 cardWarpP = cardGrad * cardBezel * 0.045;

    vec2 pGlass = p - cardWarpP;

    float ct = cos(u_angle);
    float st = sin(u_angle);

    // Stationary rotated flute coordinates (NO time drift — architectural fixed glass pane!)
    float u = pGlass.x * ct + pGlass.y * st;
    float v = -pGlass.x * st + pGlass.y * ct;

    // Concave macro-curvature toward bottom-left (~27° average slant, ~12 visible ribs)
    float leftWeight = smoothstep(1.30, -1.65, pGlass.x);
    float pyCentered = pGlass.y + 0.16;
    float bow = (u_curvature * pyCentered * pyCentered + 0.026 * sin(v * 2.1 + 0.25)) * (0.34 + 0.66 * leftWeight);
    float uWarped = u + bow;

    // Stationary spline phase (purely geometric, decoupled from background motion)
    float phase = uWarped * u_freq + u_phaseOffset;
    float fluteId = floor(phase);
    float t = fract(phase); // 0 = left glass overlap edge, 1 = right glass overlap edge

    // ------------------------------------------------------------------
    // Stage 2: Thick Curved Cylindrical Glass Spline Optical Normals
    // ------------------------------------------------------------------
    float fw = max(fwidth(phase), 0.0018);

    // Asymmetric shingled convex glass cross-section shaped by u_ribCurve:
    // Higher ribCurve deepens the cylindrical cross-section & bevel wrap-around so
    // each glass division reads as a thicker, rounder sculpted lens rod.
    float curveT = clamp((ribCurve - 0.5) / 2.0, 0.0, 1.0);
    float s = pow(clamp(t, 0.0001, 1.0), mix(0.84, 0.56, curveT));
    float nxFlute = mix(-0.88, 0.96, s);

    float bevelSpanL = mix(0.11, 0.24, curveT);
    float bevelSpanR = mix(0.86, 0.72, curveT);
    float leftBevelCurve = 1.0 - smoothstep(0.0, bevelSpanL, t);
    float rightBevelCurve = smoothstep(bevelSpanR, 1.0, t);
    nxFlute = mix(nxFlute, -0.992, leftBevelCurve * clamp(0.48 * ribCurve, 0.25, 0.90));
    nxFlute = mix(nxFlute, 0.994, rightBevelCurve * clamp(0.40 * ribCurve, 0.20, 0.85));

    float curveScale = clamp(0.68 + 0.30 * ribCurve, 0.75, 1.35);
    nxFlute = clamp(nxFlute * curveScale, -0.994, 0.995);

    // Subtle static cast-glass surface variation along each spline
    float glassUndulation = 0.065 * sin(v * 2.2 + fluteId * 0.95);
    float nyFlute = glassUndulation;
    float zTighten = mix(0.76, 0.94, curveT);
    float nzFlute = sqrt(max(0.035, 1.0 - min(0.965, nxFlute * nxFlute * zTighten + nyFlute * nyFlute)));

    // Transform spline normal into screen space for true 2D Snell ray refraction
    vec2 nScreenXY = vec2(
      nxFlute * ct - nyFlute * st,
      nxFlute * st + nyFlute * ct
    );
    nScreenXY += cardGrad * cardBezel * 0.40;

    vec3 N = normalize(vec3(nxFlute, nyFlute, nzFlute));
    vec3 Nscreen = normalize(vec3(nScreenXY, nzFlute));

    // Anti-aliased physical glass rib join
    float leftSeam = smoothstep(0.0, max(0.036, fw * 2.0), t);
    float rightEdge = smoothstep(1.0, 1.0 - max(0.020, fw * 1.6), t);
    float seam = leftSeam * rightEdge;
    float edgeShadow = smoothstep(0.0, 0.10, t) * smoothstep(1.0, 0.93, t);

    // ------------------------------------------------------------------
    // Stage 3: Physical Snell's Law Refraction & Chromatic Dispersion on Pass 1
    // ------------------------------------------------------------------
    vec3 incident = vec3(0.0, 0.0, -1.0);

    // Dispersive crown/flint glass refractive indices (safe R, G, B split up to 4x refraction)
    float dispSpread = 0.068 * min(refractAmt, 3.2);
    float iorR = max(1.14, 1.47 - dispSpread);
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

    // Directional frosted-glass transmission (5-tap blur along the flute tangent, bypassable at 0)
    vec2 tangentStep = vec2(-st, ct) * (0.0085 * clamp(refractAmt, 0.25, 2.2) * frostAmt) * aspectScale;
    vec3 refractedCol = frostAmt <= 0.01
      ? vec3(
          texture2D(u_backdropTex, mirrorUv(uvR)).r,
          texture2D(u_backdropTex, mirrorUv(uvG)).g,
          texture2D(u_backdropTex, mirrorUv(uvB)).b
        )
      : sampleRefractedChannel(uvR, uvG, uvB, tangentStep);

    // Subtle internal glass magnification clarity at the rib center vs slight optical richness at edges
    float edgeDispMask = clamp(leftBevelCurve * 0.95 + rightBevelCurve * 0.85 + cardBezel * 0.85, 0.0, 1.0);

    // Luminous pastel prismatic dispersion shimmer along steep refractive bevels
    vec3 prismTint = vec3(
      0.5 + 0.5 * sin(t * 6.2831 + 0.3 + fluteId * 0.7),
      0.5 + 0.5 * sin(t * 6.2831 + 2.4 + fluteId * 0.7),
      0.5 + 0.5 * sin(t * 6.2831 + 4.5 + fluteId * 0.7)
    );
    refractedCol = mix(refractedCol, mix(u_colorHighlight, prismTint, 0.38), edgeDispMask * 0.16 * min(refractAmt, 2.0) * min(hlAmt, 1.4));

    // Optical lens caustics: curved cylindrical glass concentrates transmitted light internally
    float causticPrimary = exp(-pow((t - 0.24) / 0.10, 2.0));
    float causticSecondary = exp(-pow((t - 0.78) / 0.06, 2.0));
    float causticEnergy = clamp((causticPrimary * 0.16 + causticSecondary * 0.10) * clamp(refractAmt, 0.0, 2.2) * hlAmt * seam, 0.0, 0.75);
    refractedCol = mix(refractedCol, u_colorHighlight, causticEnergy);

    // ------------------------------------------------------------------
    // Stage 4: Glass Surface Reflections, Schlick Fresnel & Right-Center Softbox Wash
    // ------------------------------------------------------------------
    vec3 V = vec3(0.0, 0.0, 1.0);
    vec3 L = normalize(vec3(-0.48, 0.36, 0.80));
    vec3 H = normalize(L + V);

    vec3 L2 = normalize(vec3(0.62, -0.28, 0.73));
    vec3 H2 = normalize(L2 + V);

    float NdotL = clamp(dot(N, L), 0.0, 1.0);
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
    litCol = mix(litCol, u_colorHighlight, reflectionAmt * 0.76);

    // Optional Preview UI Card perimeter bezel rim highlight
    litCol = mix(litCol, u_colorHighlight, clamp(cardBezel * 0.34, 0.0, 0.85));

    // Controllable right-center overhead studio glass reflection wash
    float xDiagWash = vUv.x - (vUv.y - 0.5) * 0.22;
    float washDist = (xDiagWash - u_washCenter) / u_washWidth;
    float wash = exp(-washDist * washDist);
    vec3 washReflect = mix(u_colorHighlight, u_colorAccent, 0.26);
    litCol = mix(litCol, washReflect, wash * u_washStrength * clamp(0.32 * hlAmt, 0.0, 0.72));

    // Controllable pastel-tinted glass edge thickness at the physical spline join
    vec3 glassEdgeTint = mix(refractedCol * 0.70 + u_creviceTint * 0.30, u_creviceTint, 0.42);
    vec3 washAwareEdge = mix(glassEdgeTint, mix(u_creviceTint, u_colorHighlight, 0.60), wash * 0.58 * min(hlAmt, 1.2));
    float seamFloor = clamp(1.0 - 0.54 * divAmt, 0.12, 1.0);
    float aoFloor = clamp(1.0 - 0.18 * divAmt, 0.62, 1.0);
    float seamMix = mix(seamFloor, 1.0, seam);
    float aoMix = mix(aoFloor, 1.0, edgeShadow);
    litCol = mix(washAwareEdge, litCol, seamMix * aoMix);

    // Crisp hairline specular glass catch right along the inner overlap edge
    float glassEdgeCatch = exp(-pow((t - 0.062) / 0.017, 2.0)) * clamp(refractAmt, 0.25, 2.0) * min(divAmt, 1.8);
    litCol = mix(litCol, u_colorHighlight, clamp(glassEdgeCatch * 0.54 * max(0.45, hlAmt), 0.0, 0.92));

    // ------------------------------------------------------------------
    // Stage 5: Anti-Banding Interleaved Gradient Noise Dithering
    // ------------------------------------------------------------------
    float dither = (interleavedGradientNoise(gl_FragCoord.xy) - 0.5) * (1.5 / 255.0);
    gl_FragColor = vec4(clamp(litCol + dither, 0.0, 1.0), 1.0);
  }
`;
