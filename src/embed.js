import * as THREE from 'three';
import {
  BACKDROP_FRAGMENT_SHADER,
  FLUTED_GLASS_FRAGMENT_SHADER,
  FLUTED_VERTEX_SHADER,
  MEDIA_BACKDROP_FRAGMENT_SHADER,
} from './flutedShader.js';
import {
  GLASS_PATTERN_BY_ID,
  GLASS_TYPE_BY_ID,
  PATTERN_BY_ID,
  SHARED_GEOMETRY,
  THEMES,
  THEME_BY_ID,
  hexToSrgbTuple,
} from './themes.js';
import {
  DEFAULT_GLASS_SETTINGS,
  DEFAULT_PATTERN_ID,
  PATTERN_CONTROL_SPECS,
  clampGlassSettings,
  clampPatternParams,
  clampSpeed,
  computeEffectiveAspect,
  degreesToRadians,
  deriveMultiColorPalette,
  fluteCountToFreq,
  getDefaultPatternParams,
  interpolatePalettes,
  interpolatePatternParams,
  normalizePatternId,
  resolvePresetConfig,
} from './bannerMath.ts';
import { GlassTestBackdrop } from './glassTestBackdrop.js';

function clamp01(value) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

function defaultEaseInOutCubic(t) {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - ((-2 * u + 2) ** 3) / 2;
}

function isVideoElement(el) {
  if (!el || typeof el !== 'object') return false;
  if (typeof HTMLVideoElement !== 'undefined' && el instanceof HTMLVideoElement) return true;
  return String(el.tagName || '').toUpperCase() === 'VIDEO';
}

function isImageElement(el) {
  if (!el || typeof el !== 'object') return false;
  if (typeof HTMLImageElement !== 'undefined' && el instanceof HTMLImageElement) return true;
  return String(el.tagName || '').toUpperCase() === 'IMG';
}

const PRESET_CONFIG_CACHE = new Map();

function getCachedPresetConfig(presetId) {
  if (typeof presetId !== 'string' || !presetId) return null;
  if (PRESET_CONFIG_CACHE.has(presetId)) return PRESET_CONFIG_CACHE.get(presetId);
  const theme = THEME_BY_ID[presetId];
  if (!theme) return null;
  const resolved = resolvePresetConfig(theme, null);
  PRESET_CONFIG_CACHE.set(presetId, resolved);
  return resolved;
}

function resolvePaletteRef(ref, fallbackPalette) {
  if (typeof ref === 'string') {
    const presetCfg = getCachedPresetConfig(ref.trim());
    if (presetCfg) return presetCfg;
    return fallbackPalette;
  }
  if (ref && typeof ref === 'object') {
    return ref;
  }
  return fallbackPalette;
}

function safeRgbTuple(hex, fallback = [0.5, 0.5, 1.0]) {
  try {
    return hexToSrgbTuple(hex);
  } catch {
    return fallback;
  }
}

function normalizePatternParamsInput(patternId, rawParams, fallbackTuple) {
  const specs = PATTERN_CONTROL_SPECS[patternId] || PATTERN_CONTROL_SPECS[DEFAULT_PATTERN_ID];
  if (Array.isArray(rawParams) && rawParams.length >= 4) {
    return clampPatternParams(patternId, rawParams);
  }
  if (rawParams && typeof rawParams === 'object') {
    const tuple = specs.map((spec, idx) => {
      const val = rawParams[spec.key];
      return Number.isFinite(Number(val)) ? Number(val) : (fallbackTuple?.[idx] ?? spec.defaultValue);
    });
    return clampPatternParams(patternId, tuple);
  }
  return clampPatternParams(patternId, fallbackTuple || getDefaultPatternParams(patternId));
}

function detectMediaKindFromUrl(url, explicitType) {
  if (explicitType === 'video' || explicitType === 'image') return explicitType;
  const clean = String(url || '').split(/[?#]/)[0].toLowerCase();
  if (/\.(mp4|webm|mov|m4v|ogv)$/.test(clean) || /^data:video\//i.test(String(url || ''))) {
    return 'video';
  }
  return 'image';
}

function resolveSurfaceConfig(options = {}, prev = null) {
  const recipe = options.recipe && typeof options.recipe === 'object' ? options.recipe : null;
  const recipeWave = recipe?.colorWave && typeof recipe.colorWave === 'object' ? recipe.colorWave : null;
  const recipeGlass = recipe?.glassOptics && typeof recipe.glassOptics === 'object' ? recipe.glassOptics : null;

  const requestedPresetId =
    options.preset !== undefined
      ? options.preset
      : recipeWave?.preset !== undefined
        ? recipeWave.preset
        : prev?.presetId ?? 'cyber_violet';

  const baseTheme =
    (requestedPresetId && THEME_BY_ID[requestedPresetId]) ||
    (prev?.presetId && THEME_BY_ID[prev.presetId]) ||
    THEMES[0];
  const resolvedBase = resolvePresetConfig(baseTheme, null);

  const switchedPreset = Boolean(prev && options.preset && options.preset !== prev.presetId);
  const resetFromBase = !prev || switchedPreset || Boolean(recipe);

  // Palette resolution
  const basePalette = resetFromBase
    ? {
        colors: [...resolvedBase.colors],
        colorLeft: resolvedBase.colorLeft,
        colorMid: resolvedBase.colorMid,
        colorAccent: resolvedBase.colorAccent,
        colorHighlight: resolvedBase.colorHighlight,
        rightReturnColor: resolvedBase.rightReturnColor,
        creviceTint: resolvedBase.creviceTint,
        washCenter: resolvedBase.washCenter,
        washWidth: resolvedBase.washWidth,
        washStrength: resolvedBase.washStrength,
        topAccentStrength: resolvedBase.topAccentStrength,
        phaseOffset: resolvedBase.phaseOffset,
      }
    : { ...prev.palette, colors: [...prev.palette.colors] };

  const nextColors = Array.isArray(options.colors)
    ? options.colors
    : Array.isArray(recipeWave?.colors)
      ? recipeWave.colors
      : null;
  const nextHighlight =
    typeof options.highlight === 'string'
      ? options.highlight
      : typeof recipeWave?.highlight === 'string'
        ? recipeWave.highlight
        : null;

  let palette = basePalette;
  if (nextColors || nextHighlight) {
    const derived = deriveMultiColorPalette(
      nextColors || basePalette.colors,
      nextHighlight || basePalette.colorHighlight,
    );
    palette = {
      ...basePalette,
      ...derived,
    };
  }

  if (Number.isFinite(options.phaseOffset)) {
    palette.phaseOffset = Number(options.phaseOffset);
  }

  // Pattern & pattern params
  const rawPattern =
    options.pattern !== undefined
      ? options.pattern
      : recipeWave?.pattern !== undefined
        ? recipeWave.pattern
        : resetFromBase
          ? resolvedBase.pattern
          : prev.pattern;
  const pattern = normalizePatternId(rawPattern, resolvedBase.pattern) || DEFAULT_PATTERN_ID;

  const fallbackParams =
    !resetFromBase && prev && prev.pattern === pattern
      ? prev.patternParams
      : pattern === resolvedBase.pattern
        ? resolvedBase.patternParams
        : getDefaultPatternParams(pattern);

  const rawPatternParams =
    options.patternParams !== undefined
      ? options.patternParams
      : recipeWave?.patternParams !== undefined
        ? recipeWave.patternParams
        : undefined;
  const patternParams = normalizePatternParamsInput(pattern, rawPatternParams, fallbackParams);

  // Glass settings
  const baseGlass = resetFromBase ? resolvedBase.glassSettings : prev.glassSettings;
  const glassPatch = {
    ...baseGlass,
    ...(recipeGlass || {}),
    ...(recipeWave?.waveWhite !== undefined ? { waveWhite: recipeWave.waveWhite } : {}),
    ...(options.glassSettings && typeof options.glassSettings === 'object' ? options.glassSettings : {}),
  };

  const directGlassKeys = [
    'glassPattern',
    'glassType',
    'patternShape',
    'refraction',
    'ribCurve',
    'divisionStrength',
    'fluteCount',
    'angleDeg',
    'curvature',
    'highlightStrength',
    'waveWhite',
    'frost',
  ];
  for (const key of directGlassKeys) {
    if (options[key] !== undefined) {
      glassPatch[key] = options[key];
    }
  }
  const glassSettings = clampGlassSettings(glassPatch);

  // Speed & loop
  const rawSpeed =
    options.speed !== undefined
      ? options.speed
      : recipeWave?.speed !== undefined
        ? recipeWave.speed
        : resetFromBase
          ? resolvedBase.speed
          : prev.speed;
  const speed = clampSpeed(Number(rawSpeed));

  const renderMode =
    options.renderMode === 'wave_only' || options.renderMode === 'glass_only' || options.renderMode === 'combined'
      ? options.renderMode
      : prev?.renderMode ?? 'combined';

  const glassEnabled =
    options.glassEnabled !== undefined ? Boolean(options.glassEnabled) : prev?.glassEnabled ?? true;
  const seamlessLoop =
    options.seamlessLoop !== undefined ? Boolean(options.seamlessLoop) : prev?.seamlessLoop ?? false;
  const loopDuration =
    Number.isFinite(Number(options.loopDuration)) && Number(options.loopDuration) > 0
      ? Math.max(0.5, Math.min(60, Number(options.loopDuration)))
      : prev?.loopDuration ?? 8;
  const maxDpr =
    Number.isFinite(Number(options.maxDpr)) && Number(options.maxDpr) > 0
      ? Math.max(1, Math.min(3, Number(options.maxDpr)))
      : prev?.maxDpr ?? 2;
  const aspectAwareFlutes =
    options.aspectAwareFlutes !== undefined ? Boolean(options.aspectAwareFlutes) : prev?.aspectAwareFlutes ?? true;
  const cornerRadiusPx =
    Number.isFinite(Number(options.cornerRadiusPx))
      ? Math.max(0, Number(options.cornerRadiusPx))
      : prev?.cornerRadiusPx ?? 0;
  const pauseWhenOffscreen =
    options.pauseWhenOffscreen !== undefined ? Boolean(options.pauseWhenOffscreen) : prev?.pauseWhenOffscreen ?? true;
  const respectReducedMotion =
    options.respectReducedMotion !== undefined
      ? Boolean(options.respectReducedMotion)
      : prev?.respectReducedMotion ?? true;
  const mediaFitMode =
    options.mediaFitMode === 'contain' || options.mediaFitMode === 'cover'
      ? options.mediaFitMode
      : prev?.mediaFitMode ?? 'cover';
  const mediaNeutralGlass =
    options.mediaNeutralGlass !== undefined ? Boolean(options.mediaNeutralGlass) : prev?.mediaNeutralGlass ?? true;
  const mediaUrl = options.mediaUrl !== undefined ? options.mediaUrl : prev?.mediaUrl ?? null;
  const mediaType = options.mediaType !== undefined ? options.mediaType : prev?.mediaType ?? null;

  return {
    presetId: baseTheme.id,
    palette,
    pattern,
    patternParams,
    glassSettings,
    speed,
    renderMode,
    glassEnabled,
    seamlessLoop,
    loopDuration,
    maxDpr,
    aspectAwareFlutes,
    cornerRadiusPx,
    pauseWhenOffscreen,
    respectReducedMotion,
    mediaFitMode,
    mediaNeutralGlass,
    mediaUrl,
    mediaType,
  };
}

/**
 * Create a self-contained, drop-in Two-Pass Fluted Glass WebGL surface mounted inside `containerEl`.
 * Safe for React / Next.js StrictMode, landing page hero containers, bento cards, and headless rendering.
 * Never mutates `document.body` or collides with other canvases on the page.
 *
 * @param {HTMLElement} containerEl
 * @param {object} [options]
 */
export function createFlutedSurface(containerEl, options = {}) {
  if (!containerEl || !(containerEl instanceof HTMLElement)) {
    throw new Error('createFlutedSurface(containerEl, options) requires a valid HTMLElement.');
  }

  let state = resolveSurfaceConfig(options, null);
  let isDisposed = false;
  let isPlaying = options.autoPlay !== false;
  let isVisible = true;
  let isTabVisible = typeof document === 'undefined' ? true : !document.hidden;
  let contextLost = false;
  let rafId = 0;
  let lastFrameMs = 0;
  let elapsedSec = Number.isFinite(Number(options.initialTime)) ? Number(options.initialTime) : 0;

  const reducedMotionQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;
  let prefersReducedMotion = Boolean(reducedMotionQuery?.matches);

  // Ensure container establishes positioning context for absolute-filled canvas
  const prevInlinePosition = containerEl.style.position;
  let modifiedContainerPosition = false;
  if (typeof window !== 'undefined') {
    const computedPos = window.getComputedStyle(containerEl).position;
    if (computedPos === 'static') {
      containerEl.style.position = 'relative';
      modifiedContainerPosition = true;
    }
  }

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    alpha: true,
    premultipliedAlpha: true,
    preserveDrawingBuffer: Boolean(options.preserveDrawingBuffer),
    powerPreference: 'high-performance',
    depth: false,
    stencil: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setClearColor(0x000000, 0);

  const canvas = renderer.domElement;
  canvas.className = 'fluted-surface-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.position = 'absolute';
  canvas.style.inset = '0';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.pointerEvents = 'none';
  containerEl.prepend(canvas);

  const backdropTarget = new THREE.WebGLRenderTarget(2, 2, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
    type: THREE.UnsignedByteType,
  });

  const geometry = new THREE.PlaneGeometry(2, 2);

  const initialPaletteVecs = Array.from({ length: 8 }, () => new THREE.Vector3(0.5, 0.5, 1.0));
  const backdropUniforms = {
    u_time: { value: 0 },
    u_aspect: { value: SHARED_GEOMETRY.aspectRatio },
    u_phaseOffset: { value: 0 },
    u_colorLeft: { value: new THREE.Vector3() },
    u_colorMid: { value: new THREE.Vector3() },
    u_colorAccent: { value: new THREE.Vector3() },
    u_colorHighlight: { value: new THREE.Vector3(1, 1, 1) },
    u_rightReturnColor: { value: new THREE.Vector3() },
    u_creviceTint: { value: new THREE.Vector3() },
    u_washCenter: { value: 0.6 },
    u_washWidth: { value: 0.12 },
    u_washStrength: { value: 0.64 },
    u_topAccentStrength: { value: 0.34 },
    u_waveWhite: { value: DEFAULT_GLASS_SETTINGS.waveWhite },
    u_pattern: { value: 0 },
    u_patternParams: { value: new THREE.Vector4(1, 1, 1, 1) },
    u_patternNext: { value: -1.0 },
    u_patternParamsNext: { value: new THREE.Vector4(1, 1, 1, 1) },
    u_patternBlend: { value: 0.0 },
    u_mediaTex: { value: null },
    u_mediaBlend: { value: 0.0 },
    u_mediaReady: { value: 0.0 },
    u_mediaAspect: { value: 16 / 9 },
    u_mediaFitMode: { value: 0.0 },
    u_palette: { value: initialPaletteVecs },
    u_paletteCount: { value: 3 },
    u_sizePx: { value: new THREE.Vector2(800, 450) },
    u_cornerRadiusPx: { value: 0.0 },
    u_loopMode: { value: 0.0 },
    u_loopDuration: { value: 8.0 },
  };

  const backdropScene = new THREE.Scene();
  const backdropMaterial = new THREE.ShaderMaterial({
    uniforms: backdropUniforms,
    vertexShader: FLUTED_VERTEX_SHADER,
    fragmentShader: BACKDROP_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
  });
  backdropScene.add(new THREE.Mesh(geometry, backdropMaterial));

  const mediaUniforms = {
    u_mediaTex: { value: null },
    u_aspect: { value: SHARED_GEOMETRY.aspectRatio },
    u_mediaAspect: { value: 16 / 9 },
    u_fitMode: { value: 0.0 },
    u_sizePx: { value: new THREE.Vector2(800, 450) },
    u_cornerRadiusPx: { value: 0.0 },
  };
  const mediaScene = new THREE.Scene();
  const mediaMaterial = new THREE.ShaderMaterial({
    uniforms: mediaUniforms,
    vertexShader: FLUTED_VERTEX_SHADER,
    fragmentShader: MEDIA_BACKDROP_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
  });
  mediaScene.add(new THREE.Mesh(geometry, mediaMaterial));

  const glassUniforms = {
    u_backdropTex: { value: backdropTarget.texture },
    u_aspect: { value: SHARED_GEOMETRY.aspectRatio },
    u_angle: { value: SHARED_GEOMETRY.angle },
    u_freq: { value: SHARED_GEOMETRY.fluteFreq },
    u_curvature: { value: SHARED_GEOMETRY.curvature },
    u_phaseOffset: { value: 0 },
    u_glassPattern: { value: 0 },
    u_glassType: { value: 0 },
    u_patternShape: { value: DEFAULT_GLASS_SETTINGS.patternShape },
    u_refraction: { value: DEFAULT_GLASS_SETTINGS.refraction },
    u_ribCurve: { value: DEFAULT_GLASS_SETTINGS.ribCurve },
    u_divisionStrength: { value: DEFAULT_GLASS_SETTINGS.divisionStrength },
    u_highlightStrength: { value: DEFAULT_GLASS_SETTINGS.highlightStrength },
    u_frost: { value: DEFAULT_GLASS_SETTINGS.frost },
    u_glassEnabled: { value: 1.0 },
    u_cardLens: { value: 0.0 },
    u_cardRect: { value: new THREE.Vector4(0, -0.2, 0.5, 0.35) },
    u_cardRadius: { value: 0.072 },
    u_neutralGlass: { value: 0.0 },
    u_backdropUvScale: { value: new THREE.Vector2(1, 1) },
    u_backdropUvHalfTexel: { value: new THREE.Vector2(0, 0) },
    u_sizePx: { value: new THREE.Vector2(800, 450) },
    u_cornerRadiusPx: { value: 0.0 },
    u_colorAccent: { value: new THREE.Vector3() },
    u_colorHighlight: { value: new THREE.Vector3(1, 1, 1) },
    u_creviceTint: { value: new THREE.Vector3() },
    u_washCenter: { value: 0.6 },
    u_washWidth: { value: 0.12 },
    u_washStrength: { value: 0.64 },
  };
  const glassScene = new THREE.Scene();
  const glassMaterial = new THREE.ShaderMaterial({
    uniforms: glassUniforms,
    vertexShader: FLUTED_VERTEX_SHADER,
    fragmentShader: FLUTED_GLASS_FRAGMENT_SHADER,
    depthTest: false,
    depthWrite: false,
  });
  glassScene.add(new THREE.Mesh(geometry, glassMaterial));

  let testBackdrop = null;

  // Optional custom media state (internal mediaUrl or caller-owned element)
  let loadedMediaUrl = null;
  let mediaTexture = null;
  let mediaVideoEl = null;
  let externalMediaEl = null;
  let externalMediaCleanup = null;
  let mediaReady = false;
  let mediaAspect = 16 / 9;
  let mediaLoadSeq = 0;

  // Live morph & transition state
  let morphPatternNext = null;
  let morphPatternParamsNext = [1, 1, 1, 1];
  let morphPatternBlend = 0;
  let morphMediaBlend = 0;
  let hasExplicitMediaBlend = false;
  let neutralGlassOverride = null;
  let activeTransition = null;

  let cssWidth = 0;
  let cssHeight = 0;
  let currentDpr = 1;

  function cancelTransition() {
    if (!activeTransition) return;
    activeTransition = null;
    if (morphPatternNext && morphPatternBlend > 0.5) {
      state.pattern = morphPatternNext;
      state.patternParams = [...morphPatternParamsNext];
    }
    morphPatternNext = null;
    morphPatternBlend = 0;
    applyPatternUniforms();
  }

  function clearMedia() {
    mediaLoadSeq += 1;
    loadedMediaUrl = null;
    if (externalMediaCleanup) {
      externalMediaCleanup();
      externalMediaCleanup = null;
    }
    // Caller owns externalMediaEl — never pause, mutate, or destroy it.
    externalMediaEl = null;
    if (mediaVideoEl) {
      try {
        mediaVideoEl.pause();
        mediaVideoEl.removeAttribute('src');
        mediaVideoEl.load();
      } catch {
        // Ignore cleanup errors
      }
      mediaVideoEl = null;
    }
    if (mediaTexture) {
      mediaTexture.dispose();
      mediaTexture = null;
    }
    mediaReady = false;
    mediaUniforms.u_mediaTex.value = null;
    backdropUniforms.u_mediaTex.value = null;
    backdropUniforms.u_mediaReady.value = 0.0;
  }

  function loadMediaIfNeeded() {
    const nextUrl = state.mediaUrl;
    if (!nextUrl) {
      if (loadedMediaUrl) clearMedia();
      return;
    }
    if (nextUrl === loadedMediaUrl) return;

    clearMedia();
    loadedMediaUrl = nextUrl;
    const seq = mediaLoadSeq;
    const kind = detectMediaKindFromUrl(nextUrl, state.mediaType);

    if (kind === 'video') {
      const video = document.createElement('video');
      video.src = nextUrl;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';
      video.preload = 'auto';

      const onLoaded = () => {
        if (isDisposed || seq !== mediaLoadSeq) return;
        const tex = new THREE.VideoTexture(video);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.generateMipmaps = false;

        mediaVideoEl = video;
        mediaTexture = tex;
        mediaReady = true;
        mediaAspect =
          video.videoWidth > 0 && video.videoHeight > 0
            ? video.videoWidth / video.videoHeight
            : 16 / 9;
        if (!hasExplicitMediaBlend) {
          morphMediaBlend = 1.0;
        }
        mediaUniforms.u_mediaTex.value = tex;
        mediaUniforms.u_mediaAspect.value = mediaAspect;
        backdropUniforms.u_mediaAspect.value = mediaAspect;
        backdropUniforms.u_mediaReady.value = 1.0;
        backdropUniforms.u_mediaBlend.value = morphMediaBlend;
        backdropUniforms.u_mediaTex.value = morphMediaBlend > 0.001 ? tex : null;
        if (isPlaying && !shouldFreezeMotion()) {
          const p = video.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
        renderNow();
      };
      video.addEventListener('loadeddata', onLoaded, { once: true });
      video.load();
    } else {
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (isDisposed || seq !== mediaLoadSeq) return;
        const tex = new THREE.Texture(img);
        tex.colorSpace = THREE.NoColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;

        mediaTexture = tex;
        mediaReady = true;
        mediaAspect =
          img.naturalWidth > 0 && img.naturalHeight > 0
            ? img.naturalWidth / img.naturalHeight
            : 16 / 9;
        if (!hasExplicitMediaBlend) {
          morphMediaBlend = 1.0;
        }
        mediaUniforms.u_mediaTex.value = tex;
        mediaUniforms.u_mediaAspect.value = mediaAspect;
        backdropUniforms.u_mediaAspect.value = mediaAspect;
        backdropUniforms.u_mediaReady.value = 1.0;
        backdropUniforms.u_mediaBlend.value = morphMediaBlend;
        backdropUniforms.u_mediaTex.value = morphMediaBlend > 0.001 ? tex : null;
        renderNow();
      };
      img.src = nextUrl;
    }
  }

  function applyPaletteUniforms(includePhaseOffset = false) {
    const pal = state.palette;
    const leftRgb = safeRgbTuple(pal.colorLeft);
    const midRgb = safeRgbTuple(pal.colorMid);
    const accentRgb = safeRgbTuple(pal.colorAccent);
    const hlRgb = safeRgbTuple(pal.colorHighlight, [1, 1, 1]);
    const rightRgb = safeRgbTuple(pal.rightReturnColor || pal.colorMid);
    const crevRgb = safeRgbTuple(pal.creviceTint);

    if (includePhaseOffset) {
      backdropUniforms.u_phaseOffset.value = pal.phaseOffset ?? 0;
      glassUniforms.u_phaseOffset.value = pal.phaseOffset ?? 0;
    }
    backdropUniforms.u_colorLeft.value.set(leftRgb[0], leftRgb[1], leftRgb[2]);
    backdropUniforms.u_colorMid.value.set(midRgb[0], midRgb[1], midRgb[2]);
    backdropUniforms.u_colorAccent.value.set(accentRgb[0], accentRgb[1], accentRgb[2]);
    backdropUniforms.u_colorHighlight.value.set(hlRgb[0], hlRgb[1], hlRgb[2]);
    backdropUniforms.u_rightReturnColor.value.set(rightRgb[0], rightRgb[1], rightRgb[2]);
    backdropUniforms.u_creviceTint.value.set(crevRgb[0], crevRgb[1], crevRgb[2]);

    const stopList =
      Array.isArray(pal.colors) && pal.colors.length >= 2
        ? pal.colors.slice(0, 8)
        : [pal.colorLeft, pal.colorMid, pal.colorAccent];
    for (let i = 0; i < 8; i += 1) {
      const tuple = safeRgbTuple(stopList[Math.min(i, stopList.length - 1)]);
      backdropUniforms.u_palette.value[i].set(tuple[0], tuple[1], tuple[2]);
    }
    backdropUniforms.u_paletteCount.value = Math.max(2, stopList.length);
    backdropUniforms.u_washCenter.value = pal.washCenter ?? 0.6;
    backdropUniforms.u_washWidth.value = pal.washWidth ?? 0.12;
    backdropUniforms.u_washStrength.value = pal.washStrength ?? 0.64;
    backdropUniforms.u_topAccentStrength.value = pal.topAccentStrength ?? 0.34;

    glassUniforms.u_colorAccent.value.set(accentRgb[0], accentRgb[1], accentRgb[2]);
    glassUniforms.u_colorHighlight.value.set(hlRgb[0], hlRgb[1], hlRgb[2]);
    glassUniforms.u_creviceTint.value.set(crevRgb[0], crevRgb[1], crevRgb[2]);
    glassUniforms.u_washCenter.value = pal.washCenter ?? 0.6;
    glassUniforms.u_washWidth.value = pal.washWidth ?? 0.12;
    glassUniforms.u_washStrength.value = pal.washStrength ?? 0.64;
  }

  function applyPatternUniforms() {
    const patInfo = PATTERN_BY_ID[state.pattern] || { index: 0 };
    backdropUniforms.u_pattern.value = patInfo.index;
    backdropUniforms.u_patternParams.value.set(
      state.patternParams[0],
      state.patternParams[1],
      state.patternParams[2],
      state.patternParams[3],
    );

    if (morphPatternNext && PATTERN_BY_ID[morphPatternNext] && morphPatternBlend > 0.001) {
      backdropUniforms.u_patternNext.value = PATTERN_BY_ID[morphPatternNext].index;
      backdropUniforms.u_patternParamsNext.value.set(
        morphPatternParamsNext[0],
        morphPatternParamsNext[1],
        morphPatternParamsNext[2],
        morphPatternParamsNext[3],
      );
      backdropUniforms.u_patternBlend.value = clamp01(morphPatternBlend);
    } else {
      backdropUniforms.u_patternNext.value = -1.0;
      backdropUniforms.u_patternBlend.value = 0.0;
    }
  }

  function applyGlassUniforms() {
    const gs = state.glassSettings;
    const glassPat = GLASS_PATTERN_BY_ID[gs.glassPattern] || { index: 0, name: 'C-Curve' };
    const glassTyp = GLASS_TYPE_BY_ID[gs.glassType] || { index: 0, name: 'Reeded Convex' };

    backdropUniforms.u_waveWhite.value = gs.waveWhite;

    const angleRad = degreesToRadians(gs.angleDeg);
    const effectiveAspect = state.aspectAwareFlutes
      ? computeEffectiveAspect(cssWidth || 800, cssHeight || 450)
      : SHARED_GEOMETRY.aspectRatio;
    const freq = fluteCountToFreq(gs.fluteCount, effectiveAspect, angleRad);

    glassUniforms.u_angle.value = angleRad;
    glassUniforms.u_freq.value = freq;
    glassUniforms.u_curvature.value = gs.curvature;
    glassUniforms.u_glassPattern.value = glassPat.index;
    glassUniforms.u_glassType.value = glassTyp.index;
    glassUniforms.u_patternShape.value = gs.patternShape;
    glassUniforms.u_refraction.value = gs.refraction;
    glassUniforms.u_ribCurve.value = gs.ribCurve;
    glassUniforms.u_divisionStrength.value = gs.divisionStrength;
    glassUniforms.u_highlightStrength.value = gs.highlightStrength;
    glassUniforms.u_frost.value = gs.frost;
    glassUniforms.u_glassEnabled.value = state.glassEnabled ? 1.0 : 0.0;
  }

  function applyUniforms() {
    applyPaletteUniforms(true);
    applyPatternUniforms();
    applyGlassUniforms();

    const effectiveLoopDur = Math.max(0.5, state.loopDuration * Math.max(0.25, state.speed));
    backdropUniforms.u_loopMode.value = state.seamlessLoop ? 1.0 : 0.0;
    backdropUniforms.u_loopDuration.value = effectiveLoopDur;

    const fitVal = state.mediaFitMode === 'contain' ? 1.0 : 0.0;
    mediaUniforms.u_fitMode.value = fitVal;
    backdropUniforms.u_mediaFitMode.value = fitVal;
  }

  function applyMorphStateInternal(morphOpts = {}) {
    if (!morphOpts || typeof morphOpts !== 'object') return;

    if (
      morphOpts.paletteA !== undefined ||
      morphOpts.paletteB !== undefined ||
      morphOpts.paletteMix !== undefined
    ) {
      const palA = resolvePaletteRef(morphOpts.paletteA, state.palette);
      let nextPal;
      if (morphOpts.paletteB !== undefined && morphOpts.paletteB !== null) {
        const palB = resolvePaletteRef(morphOpts.paletteB, palA);
        const mixT = clamp01(Number(morphOpts.paletteMix ?? 0));
        nextPal = interpolatePalettes(palA, palB, mixT);
      } else {
        nextPal = interpolatePalettes(palA, palA, 0);
      }
      // Preserve stationary glass & wave phaseOffset to guarantee zero rib seam during morphs
      state.palette = {
        ...nextPal,
        phaseOffset: state.palette.phaseOffset,
      };
      if (
        typeof morphOpts.paletteA === 'string' &&
        THEME_BY_ID[morphOpts.paletteA.trim()] &&
        (morphOpts.paletteB === undefined || morphOpts.paletteB === null)
      ) {
        state.presetId = morphOpts.paletteA.trim();
      }
      applyPaletteUniforms(false);
    }

    let patternDirty = false;
    if (morphOpts.pattern !== undefined) {
      const nextPat = normalizePatternId(morphOpts.pattern, state.pattern) || DEFAULT_PATTERN_ID;
      const changed = nextPat !== state.pattern;
      state.pattern = nextPat;
      if (morphOpts.patternParams !== undefined) {
        state.patternParams = normalizePatternParamsInput(
          nextPat,
          morphOpts.patternParams,
          getDefaultPatternParams(nextPat),
        );
      } else if (changed) {
        state.patternParams = getDefaultPatternParams(nextPat);
      }
      patternDirty = true;
    } else if (morphOpts.patternParams !== undefined) {
      state.patternParams = normalizePatternParamsInput(
        state.pattern,
        morphOpts.patternParams,
        state.patternParams,
      );
      patternDirty = true;
    }

    if (morphOpts.patternNext !== undefined) {
      if (morphOpts.patternNext === null || morphOpts.patternNext === '') {
        morphPatternNext = null;
        morphPatternBlend = 0;
      } else {
        const nextPat2 = normalizePatternId(morphOpts.patternNext, null);
        const changed2 = nextPat2 !== morphPatternNext;
        morphPatternNext = nextPat2;
        if (nextPat2) {
          if (morphOpts.patternParamsNext !== undefined) {
            morphPatternParamsNext = normalizePatternParamsInput(
              nextPat2,
              morphOpts.patternParamsNext,
              getDefaultPatternParams(nextPat2),
            );
          } else if (changed2) {
            morphPatternParamsNext = getDefaultPatternParams(nextPat2);
          }
        }
      }
      patternDirty = true;
    } else if (morphOpts.patternParamsNext !== undefined && morphPatternNext) {
      morphPatternParamsNext = normalizePatternParamsInput(
        morphPatternNext,
        morphOpts.patternParamsNext,
        morphPatternParamsNext,
      );
      patternDirty = true;
    }

    if (morphOpts.patternBlend !== undefined) {
      morphPatternBlend = morphPatternNext ? clamp01(Number(morphOpts.patternBlend)) : 0;
      patternDirty = true;
    }

    if (patternDirty) {
      applyPatternUniforms();
    }

    if (morphOpts.mediaBlend !== undefined) {
      morphMediaBlend = clamp01(Number(morphOpts.mediaBlend));
      hasExplicitMediaBlend = true;
      backdropUniforms.u_mediaBlend.value = morphMediaBlend;
      if (morphOpts.neutralGlass === undefined) {
        neutralGlassOverride = null;
      }
    }

    if (morphOpts.neutralGlass !== undefined) {
      if (morphOpts.neutralGlass === null) {
        neutralGlassOverride = null;
      } else if (Number.isFinite(Number(morphOpts.neutralGlass))) {
        neutralGlassOverride = clamp01(Number(morphOpts.neutralGlass));
      }
    }

    if (morphOpts.glassSettings && typeof morphOpts.glassSettings === 'object') {
      state.glassSettings = clampGlassSettings({
        ...state.glassSettings,
        ...morphOpts.glassSettings,
      });
      applyGlassUniforms();
    }
  }

  function resize(explicitWidth, explicitHeight) {
    if (isDisposed || contextLost) return;
    const rect = containerEl.getBoundingClientRect();
    const nextW = Math.max(
      2,
      Math.round(Number.isFinite(explicitWidth) ? explicitWidth : rect.width || containerEl.clientWidth || 800),
    );
    const nextH = Math.max(
      2,
      Math.round(Number.isFinite(explicitHeight) ? explicitHeight : rect.height || containerEl.clientHeight || 450),
    );
    const nextDpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, state.maxDpr);

    if (nextW === cssWidth && nextH === cssHeight && nextDpr === currentDpr) {
      return;
    }

    cssWidth = nextW;
    cssHeight = nextH;
    currentDpr = nextDpr;

    renderer.setPixelRatio(nextDpr);
    renderer.setSize(nextW, nextH, false);

    const texW = Math.max(2, Math.round(nextW * nextDpr));
    const texH = Math.max(2, Math.round(nextH * nextDpr));
    backdropTarget.setSize(texW, texH);

    const aspect = nextW / nextH;
    backdropUniforms.u_aspect.value = aspect;
    mediaUniforms.u_aspect.value = aspect;
    glassUniforms.u_aspect.value = aspect;
    glassUniforms.u_backdropUvScale.value.set(1, 1);
    glassUniforms.u_backdropUvHalfTexel.value.set(0.5 / texW, 0.5 / texH);

    applyUniforms();
    renderNow();
  }

  function renderNow() {
    if (isDisposed || contextLost || cssWidth < 2 || cssHeight < 2) return;

    const scaledTime = elapsedSec * state.speed;
    backdropUniforms.u_time.value = scaledTime;

    const mediaActive = Boolean(mediaReady && mediaTexture && morphMediaBlend > 0.001);
    if (mediaActive) {
      backdropUniforms.u_mediaTex.value = mediaTexture;
      backdropUniforms.u_mediaReady.value = 1.0;
      backdropUniforms.u_mediaBlend.value = morphMediaBlend;
      backdropUniforms.u_mediaAspect.value = mediaAspect;
      backdropUniforms.u_mediaFitMode.value = state.mediaFitMode === 'contain' ? 1.0 : 0.0;
      if (mediaTexture.isVideoTexture) {
        const activeVideo = externalMediaEl || mediaVideoEl;
        if (!activeVideo || activeVideo.readyState >= 2) {
          mediaTexture.needsUpdate = true;
        }
      }
    } else {
      // Unbind VideoTexture while faded out so Three.js performs zero texImage2D uploads
      backdropUniforms.u_mediaTex.value = null;
      backdropUniforms.u_mediaReady.value = 0.0;
      backdropUniforms.u_mediaBlend.value = 0.0;
    }

    const mode = state.renderMode;
    const cornerRadius = state.cornerRadiusPx;

    if (mode === 'glass_only') {
      if (!testBackdrop) testBackdrop = new GlassTestBackdrop();
      const gs = state.glassSettings;
      const glassPat = GLASS_PATTERN_BY_ID[gs.glassPattern] || { name: 'C-Curve' };
      const glassTyp = GLASS_TYPE_BY_ID[gs.glassType] || { name: 'Reeded Convex' };
      const testTex = testBackdrop.update({
        width: Math.max(2, Math.round(cssWidth * currentDpr)),
        height: Math.max(2, Math.round(cssHeight * currentDpr)),
        glassTypeName: glassTyp.name,
        glassPatternName: glassPat.name,
        fluteCount: gs.fluteCount,
        angleDeg: gs.angleDeg,
        refraction: gs.refraction,
      });
      glassUniforms.u_backdropTex.value = testTex;
      glassUniforms.u_backdropUvScale.value.set(1, 1);
      glassUniforms.u_backdropUvHalfTexel.value.set(0, 0);
      glassUniforms.u_neutralGlass.value = 1.0;
      glassUniforms.u_sizePx.value.set(cssWidth, cssHeight);
      glassUniforms.u_cornerRadiusPx.value = cornerRadius;

      renderer.setRenderTarget(null);
      renderer.render(glassScene, camera);
      return;
    }

    if (mode === 'wave_only' || !state.glassEnabled) {
      backdropUniforms.u_sizePx.value.set(cssWidth, cssHeight);
      backdropUniforms.u_cornerRadiusPx.value = cornerRadius;
      renderer.setRenderTarget(null);
      renderer.render(backdropScene, camera);
      return;
    }

    // Combined Two-Pass: Pass 1 (unified procedural + live media crossfade) -> backdropTarget, Pass 2 -> canvas
    const texW = Math.max(2, Math.round(cssWidth * currentDpr));
    const texH = Math.max(2, Math.round(cssHeight * currentDpr));

    backdropUniforms.u_sizePx.value.set(texW, texH);
    backdropUniforms.u_cornerRadiusPx.value = 0.0;
    renderer.setRenderTarget(backdropTarget);
    renderer.render(backdropScene, camera);

    glassUniforms.u_backdropTex.value = backdropTarget.texture;
    glassUniforms.u_backdropUvScale.value.set(1, 1);
    glassUniforms.u_backdropUvHalfTexel.value.set(0.5 / texW, 0.5 / texH);

    let neutralGlassVal = 0.0;
    if (neutralGlassOverride !== null) {
      neutralGlassVal = neutralGlassOverride;
    } else if (mediaActive) {
      const legacyUrlOnly = Boolean(loadedMediaUrl && !externalMediaEl && !hasExplicitMediaBlend);
      neutralGlassVal = legacyUrlOnly
        ? state.mediaNeutralGlass
          ? 0.85
          : 0.0
        : morphMediaBlend * (state.mediaNeutralGlass ? 0.88 : 0.0);
    }
    glassUniforms.u_neutralGlass.value = neutralGlassVal;
    glassUniforms.u_sizePx.value.set(cssWidth, cssHeight);
    glassUniforms.u_cornerRadiusPx.value = cornerRadius;

    renderer.setRenderTarget(null);
    renderer.render(glassScene, camera);
  }

  function stepTransition(nowMs) {
    const tr = activeTransition;
    if (!tr) return;
    const rawT = tr.durationMs > 0 ? clamp01((nowMs - tr.startMs) / tr.durationMs) : 1;
    const easedT = clamp01(tr.easing(rawT));
    const finished = rawT >= 1;

    const morphPatch = {
      paletteA: tr.fromPalette,
      paletteB: tr.toPalette,
      paletteMix: finished ? 1 : easedT,
    };

    if (tr.fromPattern !== tr.toPattern) {
      if (finished) {
        morphPatch.pattern = tr.toPattern;
        morphPatch.patternParams = tr.toPatternParams;
        morphPatch.patternNext = null;
        morphPatch.patternBlend = 0;
      } else {
        morphPatch.pattern = tr.fromPattern;
        morphPatch.patternParams = tr.fromPatternParams;
        morphPatch.patternNext = tr.toPattern;
        morphPatch.patternParamsNext = tr.toPatternParams;
        morphPatch.patternBlend = easedT;
      }
    } else if (tr.interpolateParams) {
      morphPatch.pattern = tr.toPattern;
      morphPatch.patternParams = finished
        ? tr.toPatternParams
        : interpolatePatternParams(tr.fromPatternParams, tr.toPatternParams, easedT);
      morphPatch.patternNext = null;
      morphPatch.patternBlend = 0;
    } else {
      morphPatch.patternNext = null;
      morphPatch.patternBlend = 0;
    }

    if (tr.hasMediaBlend) {
      morphPatch.mediaBlend = finished
        ? tr.toMediaBlend
        : tr.fromMediaBlend + (tr.toMediaBlend - tr.fromMediaBlend) * easedT;
    }

    if (tr.toGlass) {
      if (finished) {
        morphPatch.glassSettings = tr.toGlass;
      } else {
        const fg = tr.fromGlass;
        const tg = tr.toGlass;
        const lerpN = (a, b) => a + (b - a) * easedT;
        morphPatch.glassSettings = {
          glassPattern: easedT >= 0.5 ? tg.glassPattern : fg.glassPattern,
          glassType: easedT >= 0.5 ? tg.glassType : fg.glassType,
          patternShape: lerpN(fg.patternShape, tg.patternShape),
          refraction: lerpN(fg.refraction, tg.refraction),
          ribCurve: lerpN(fg.ribCurve, tg.ribCurve),
          divisionStrength: lerpN(fg.divisionStrength, tg.divisionStrength),
          fluteCount: lerpN(fg.fluteCount, tg.fluteCount),
          angleDeg: lerpN(fg.angleDeg, tg.angleDeg),
          curvature: lerpN(fg.curvature, tg.curvature),
          highlightStrength: lerpN(fg.highlightStrength, tg.highlightStrength),
          waveWhite: lerpN(fg.waveWhite, tg.waveWhite),
          frost: lerpN(fg.frost, tg.frost),
        };
      }
    }

    applyMorphStateInternal(morphPatch);

    if (finished) {
      if (tr.targetPresetId) {
        state.presetId = tr.targetPresetId;
      }
      activeTransition = null;
    }
  }

  function shouldFreezeMotion() {
    return state.respectReducedMotion && prefersReducedMotion;
  }

  function shouldAnimate() {
    if (isDisposed || contextLost || !isPlaying || shouldFreezeMotion()) return false;
    if (!isTabVisible) return false;
    if (state.pauseWhenOffscreen && !isVisible) return false;
    return true;
  }

  function shouldRunTransition() {
    if (isDisposed || contextLost || !activeTransition || shouldFreezeMotion()) return false;
    if (!isTabVisible) return false;
    if (state.pauseWhenOffscreen && !isVisible) return false;
    return true;
  }

  function shouldTick() {
    return shouldAnimate() || shouldRunTransition();
  }

  function scheduleTick() {
    if (!shouldTick()) {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      return;
    }
    if (!rafId) {
      lastFrameMs = performance.now();
      rafId = requestAnimationFrame(onFrame);
    }
  }

  function onFrame(nowMs) {
    rafId = 0;
    if (!shouldTick()) return;
    const dt = Math.min(0.1, Math.max(0, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;
    if (shouldAnimate()) {
      elapsedSec += dt;
      if (state.seamlessLoop && state.loopDuration > 0) {
        elapsedSec %= state.loopDuration;
      }
    }
    if (activeTransition) {
      stepTransition(nowMs);
    }
    renderNow();
    scheduleTick();
  }

  // Observers & browser events
  const resizeObserver =
    typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => resize())
      : null;
  resizeObserver?.observe(containerEl);

  const intersectionObserver =
    typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            const entry = entries[entries.length - 1];
            isVisible = entry ? entry.isIntersecting : true;
            if (isVisible) renderNow();
            scheduleTick();
          },
          { threshold: 0.01 },
        )
      : null;
  intersectionObserver?.observe(containerEl);

  const onVisibilityChange = () => {
    isTabVisible = !document.hidden;
    if (isTabVisible && (!state.pauseWhenOffscreen || isVisible)) {
      renderNow();
    }
    scheduleTick();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const onReducedMotionChange = (event) => {
    prefersReducedMotion = Boolean(event.matches);
    scheduleTick();
  };
  reducedMotionQuery?.addEventListener?.('change', onReducedMotionChange);

  const onContextLost = (event) => {
    event.preventDefault();
    contextLost = true;
    scheduleTick();
  };
  const onContextRestored = () => {
    contextLost = false;
    applyUniforms();
    renderNow();
    scheduleTick();
  };
  canvas.addEventListener('webglcontextlost', onContextLost, false);
  canvas.addEventListener('webglcontextrestored', onContextRestored, false);

  // Initial setup
  loadMediaIfNeeded();
  applyUniforms();
  resize();
  renderNow();
  scheduleTick();

  return {
    canvas,

    update(nextOptions = {}) {
      if (isDisposed) return;
      cancelTransition();
      if (
        nextOptions.preset !== undefined ||
        nextOptions.recipe !== undefined ||
        nextOptions.pattern !== undefined
      ) {
        morphPatternNext = null;
        morphPatternBlend = 0;
      }
      if (
        nextOptions.mediaNeutralGlass !== undefined ||
        nextOptions.preset !== undefined ||
        nextOptions.recipe !== undefined
      ) {
        neutralGlassOverride = null;
      }
      state = resolveSurfaceConfig(nextOptions, state);
      if (nextOptions.autoPlay === true) isPlaying = true;
      if (nextOptions.autoPlay === false) isPlaying = false;
      if (nextOptions.mediaUrl === null) {
        clearMedia();
        morphMediaBlend = 0;
        hasExplicitMediaBlend = false;
      }
      loadMediaIfNeeded();
      applyUniforms();
      resize();
      renderNow();
      scheduleTick();
    },

    setMorphState(morphOpts = {}) {
      if (isDisposed) return;
      cancelTransition();
      applyMorphStateInternal(morphOpts);
      const canPresentNow = isTabVisible && (!state.pauseWhenOffscreen || isVisible);
      if (canPresentNow && (!shouldTick() || !rafId)) {
        renderNow();
      }
    },

    setMediaElement(element, opts = {}) {
      if (isDisposed) return;
      const safeOpts = opts && typeof opts === 'object' ? opts : {};

      if (safeOpts.fitMode === 'cover' || safeOpts.fitMode === 'contain') {
        state.mediaFitMode = safeOpts.fitMode;
        const fitVal = safeOpts.fitMode === 'contain' ? 1.0 : 0.0;
        backdropUniforms.u_mediaFitMode.value = fitVal;
        mediaUniforms.u_fitMode.value = fitVal;
      }
      if (safeOpts.neutralGlass !== undefined) {
        state.mediaNeutralGlass = Boolean(safeOpts.neutralGlass);
      }

      if (!element) {
        clearMedia();
        state.mediaUrl = null;
        if (safeOpts.blend !== undefined && Number.isFinite(Number(safeOpts.blend))) {
          morphMediaBlend = clamp01(Number(safeOpts.blend));
          hasExplicitMediaBlend = true;
        } else {
          morphMediaBlend = 0;
          hasExplicitMediaBlend = false;
        }
        backdropUniforms.u_mediaBlend.value = morphMediaBlend;
        const canPresentNow = isTabVisible && (!state.pauseWhenOffscreen || isVisible);
        if (canPresentNow && (!shouldTick() || !rafId)) {
          renderNow();
        }
        return;
      }

      const isVideo = isVideoElement(element);
      const isImage = isImageElement(element);
      if (!isVideo && !isImage) {
        throw new Error(
          'setMediaElement(element, opts) requires an HTMLVideoElement, HTMLImageElement, or null.',
        );
      }

      if (safeOpts.blend !== undefined && Number.isFinite(Number(safeOpts.blend))) {
        morphMediaBlend = clamp01(Number(safeOpts.blend));
        hasExplicitMediaBlend = true;
      } else if (!hasExplicitMediaBlend) {
        morphMediaBlend = 1.0;
        hasExplicitMediaBlend = true;
      }
      backdropUniforms.u_mediaBlend.value = morphMediaBlend;

      if (element === externalMediaEl) {
        const canPresentNow = isTabVisible && (!state.pauseWhenOffscreen || isVisible);
        if (canPresentNow && (!shouldTick() || !rafId)) {
          renderNow();
        }
        return;
      }

      clearMedia();
      state.mediaUrl = null;
      externalMediaEl = element;
      const seq = mediaLoadSeq;

      if (isVideo) {
        const bindVideoIfReady = () => {
          if (isDisposed || seq !== mediaLoadSeq) return false;
          const w = element.videoWidth;
          const h = element.videoHeight;
          if (!(w > 0 && h > 0 && element.readyState >= 2)) return false;

          const tex = new THREE.VideoTexture(element);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.generateMipmaps = false;

          mediaTexture = tex;
          mediaAspect = w / h;
          mediaReady = true;
          backdropUniforms.u_mediaAspect.value = mediaAspect;
          backdropUniforms.u_mediaReady.value = 1.0;
          backdropUniforms.u_mediaBlend.value = morphMediaBlend;
          backdropUniforms.u_mediaTex.value = morphMediaBlend > 0.001 ? tex : null;
          mediaUniforms.u_mediaTex.value = tex;
          mediaUniforms.u_mediaAspect.value = mediaAspect;

          if (externalMediaCleanup) {
            externalMediaCleanup();
            externalMediaCleanup = null;
          }
          const canPresentNow = isTabVisible && (!state.pauseWhenOffscreen || isVisible);
          if (canPresentNow) {
            renderNow();
          }
          return true;
        };

        if (!bindVideoIfReady()) {
          const events = ['loadedmetadata', 'loadeddata', 'canplay', 'playing'];
          for (const ev of events) {
            element.addEventListener(ev, bindVideoIfReady);
          }
          externalMediaCleanup = () => {
            for (const ev of events) {
              element.removeEventListener(ev, bindVideoIfReady);
            }
          };
        }
      } else {
        const bindImageIfReady = () => {
          if (isDisposed || seq !== mediaLoadSeq) return false;
          const w = element.naturalWidth;
          const h = element.naturalHeight;
          if (!(element.complete && w > 0 && h > 0)) return false;

          const tex = new THREE.Texture(element);
          tex.colorSpace = THREE.NoColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.wrapS = THREE.ClampToEdgeWrapping;
          tex.wrapT = THREE.ClampToEdgeWrapping;
          tex.generateMipmaps = false;
          tex.needsUpdate = true;

          mediaTexture = tex;
          mediaAspect = w / h;
          mediaReady = true;
          backdropUniforms.u_mediaAspect.value = mediaAspect;
          backdropUniforms.u_mediaReady.value = 1.0;
          backdropUniforms.u_mediaBlend.value = morphMediaBlend;
          backdropUniforms.u_mediaTex.value = morphMediaBlend > 0.001 ? tex : null;
          mediaUniforms.u_mediaTex.value = tex;
          mediaUniforms.u_mediaAspect.value = mediaAspect;

          if (externalMediaCleanup) {
            externalMediaCleanup();
            externalMediaCleanup = null;
          }
          const canPresentNow = isTabVisible && (!state.pauseWhenOffscreen || isVisible);
          if (canPresentNow) {
            renderNow();
          }
          return true;
        };

        if (!bindImageIfReady()) {
          element.addEventListener('load', bindImageIfReady);
          externalMediaCleanup = () => {
            element.removeEventListener('load', bindImageIfReady);
          };
        }
      }
    },

    transitionTo(target, opts = {}) {
      if (isDisposed) return;
      cancelTransition();

      const targetObj =
        typeof target === 'string'
          ? { preset: target }
          : target && typeof target === 'object'
            ? target
            : {};
      const safeOpts = opts && typeof opts === 'object' ? opts : {};

      const durationMs = Number.isFinite(Number(safeOpts.durationMs))
        ? Math.max(0, Number(safeOpts.durationMs))
        : 650;
      const easing = typeof safeOpts.easing === 'function' ? safeOpts.easing : defaultEaseInOutCubic;

      const presetCfg =
        typeof targetObj.preset === 'string' ? getCachedPresetConfig(targetObj.preset.trim()) : null;

      // Snapshot current rendered state (even if cancelling a previous mid-flight transition)
      const fromPalette = { ...state.palette, colors: [...state.palette.colors] };
      const dominantPattern =
        morphPatternNext && morphPatternBlend > 0.5 ? morphPatternNext : state.pattern;
      const dominantParams =
        morphPatternNext && morphPatternBlend > 0.5
          ? [...morphPatternParamsNext]
          : [...state.patternParams];
      const fromMediaBlend = morphMediaBlend;
      const fromGlass = { ...state.glassSettings };

      const toPalette =
        targetObj.palette !== undefined
          ? resolvePaletteRef(targetObj.palette, presetCfg || fromPalette)
          : presetCfg
            ? presetCfg
            : fromPalette;

      const toPattern =
        targetObj.pattern !== undefined
          ? normalizePatternId(targetObj.pattern, presetCfg?.pattern || dominantPattern) ||
            DEFAULT_PATTERN_ID
          : presetCfg
            ? presetCfg.pattern
            : dominantPattern;

      let toPatternParams;
      if (targetObj.patternParams !== undefined) {
        toPatternParams = normalizePatternParamsInput(
          toPattern,
          targetObj.patternParams,
          getDefaultPatternParams(toPattern),
        );
      } else if (presetCfg && toPattern === presetCfg.pattern) {
        toPatternParams = [...presetCfg.patternParams];
      } else if (toPattern !== dominantPattern) {
        toPatternParams = getDefaultPatternParams(toPattern);
      } else {
        toPatternParams = [...dominantParams];
      }

      const hasMediaBlend =
        targetObj.mediaBlend !== undefined && Number.isFinite(Number(targetObj.mediaBlend));
      const toMediaBlend = hasMediaBlend ? clamp01(Number(targetObj.mediaBlend)) : fromMediaBlend;

      const toGlass =
        targetObj.glassSettings && typeof targetObj.glassSettings === 'object'
          ? clampGlassSettings({ ...fromGlass, ...targetObj.glassSettings })
          : null;

      const interpolateParams =
        dominantPattern === toPattern &&
        (targetObj.patternParams !== undefined || Boolean(presetCfg));

      activeTransition = {
        startMs: performance.now(),
        durationMs,
        easing,
        fromPalette,
        toPalette,
        fromPattern: dominantPattern,
        toPattern,
        fromPatternParams: dominantParams,
        toPatternParams,
        interpolateParams,
        hasMediaBlend,
        fromMediaBlend,
        toMediaBlend,
        fromGlass,
        toGlass,
        targetPresetId: presetCfg ? presetCfg.id : null,
      };

      if (durationMs <= 0 || shouldFreezeMotion()) {
        stepTransition(activeTransition.startMs + durationMs + 1);
        renderNow();
        return;
      }

      scheduleTick();
    },

    play() {
      if (isDisposed) return;
      isPlaying = true;
      if (mediaVideoEl && !shouldFreezeMotion()) {
        const p = mediaVideoEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      scheduleTick();
    },

    pause() {
      if (isDisposed) return;
      isPlaying = false;
      if (mediaVideoEl) {
        try {
          mediaVideoEl.pause();
        } catch {
          // Ignore pause error
        }
      }
      scheduleTick();
    },

    setTime(seconds) {
      if (isDisposed) return;
      elapsedSec = Number.isFinite(Number(seconds)) ? Number(seconds) : 0;
      renderNow();
    },

    resize,

    captureDataUrl(mimeType = 'image/png', quality = 0.92) {
      if (isDisposed || contextLost) return '';
      renderNow();
      return canvas.toDataURL(mimeType, quality);
    },

    getState() {
      return {
        presetId: state.presetId,
        palette: { ...state.palette, colors: [...state.palette.colors] },
        pattern: state.pattern,
        patternParams: [...state.patternParams],
        patternNext: morphPatternNext,
        patternBlend: morphPatternBlend,
        mediaBlend: morphMediaBlend,
        mediaReady,
        glassSettings: { ...state.glassSettings },
        speed: state.speed,
        renderMode: state.renderMode,
        glassEnabled: state.glassEnabled,
        seamlessLoop: state.seamlessLoop,
        loopDuration: state.loopDuration,
        time: elapsedSec,
        playing: isPlaying,
        width: cssWidth,
        height: cssHeight,
      };
    },

    dispose() {
      if (isDisposed) return;
      isDisposed = true;
      cancelTransition();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      reducedMotionQuery?.removeEventListener?.('change', onReducedMotionChange);
      canvas.removeEventListener('webglcontextlost', onContextLost, false);
      canvas.removeEventListener('webglcontextrestored', onContextRestored, false);

      clearMedia();
      testBackdrop?.dispose();
      testBackdrop = null;
      backdropTarget.dispose();
      geometry.dispose();
      backdropMaterial.dispose();
      mediaMaterial.dispose();
      glassMaterial.dispose();
      renderer.dispose();
      canvas.remove();
      if (modifiedContainerPosition) {
        containerEl.style.position = prevInlinePosition;
      }
    },
  };
}
