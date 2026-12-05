import * as THREE from 'three';
import {
  BACKDROP_FRAGMENT_SHADER,
  FLUTED_GLASS_FRAGMENT_SHADER,
  FLUTED_VERTEX_SHADER,
} from './flutedShader.js';
import { GLASS_PATTERN_BY_ID, GLASS_TYPE_BY_ID, SHARED_GEOMETRY, hexToSrgbTuple } from './themes.js';
import {
  DEFAULT_GLASS_SETTINGS,
  clampGlassSettings,
  computeEffectiveAspect,
  degreesToRadians,
  fluteCountToFreq,
} from './bannerMath.ts';
import { GlassTestBackdrop } from './glassTestBackdrop.js';

/**
 * Probe once whether WebGL2 is running on a software rasterizer (SwiftShader, llvmpipe, WARP).
 * Used strictly for rendering cost (pixel ratio and frame pacing), never for changing visual output.
 */
let cachedSoftwareGl = null;

export function detectSoftwareWebGL() {
  if (cachedSoftwareGl !== null) {
    return cachedSoftwareGl;
  }
  if (typeof document === 'undefined') {
    cachedSoftwareGl = false;
    return false;
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) {
      cachedSoftwareGl = true;
      return true;
    }
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererParam = debugExt ? debugExt.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(rendererParam) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    cachedSoftwareGl = false;
  }
  return cachedSoftwareGl;
}

function safeHexToTuple(hex, fallback = [0.5, 0.5, 1.0]) {
  try {
    return hexToSrgbTuple(hex);
  } catch {
    return fallback;
  }
}

/**
 * Singleton WebGL rendering engine owning strictly ONE WebGLRenderer context.
 * Uses grow-only GPU buffers + setViewport/setScissor sub-rect rendering so
 * differently-sized bento cards NEVER trigger per-frame framebuffer reallocations,
 * achieving smooth 60fps across all Showcase cards and Studio stages.
 */
class SharedFlutedEngine {
  constructor() {
    this.isSoftwareGl = detectSoftwareWebGL();
    this.contextLost = false;
    this.maxW = 2;
    this.maxH = 2;
    this.backdropMaxW = 2;
    this.backdropMaxH = 2;
    this.bufferAllocCount = 0;

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      depth: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(1);
    this.renderer.setScissorTest(true);

    this.backdropTarget = new THREE.WebGLRenderTarget(2, 2, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.ClampToEdgeWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      depthBuffer: false,
      stencilBuffer: false,
      type: THREE.UnsignedByteType,
    });

    this.geometry = new THREE.PlaneGeometry(2, 2);

    const initialPalette = Array.from({ length: 8 }, () => new THREE.Vector3(0.5, 0.5, 1));
    this.backdropUniforms = {
      u_time: { value: 0 },
      u_aspect: { value: SHARED_GEOMETRY.aspectRatio },
      u_phaseOffset: { value: 0 },
      u_colorLeft: { value: new THREE.Vector3(0.48, 0.39, 0.98) },
      u_colorMid: { value: new THREE.Vector3(0.49, 0.45, 1.0) },
      u_colorAccent: { value: new THREE.Vector3(0.65, 0.93, 1.0) },
      u_colorHighlight: { value: new THREE.Vector3(0.98, 1.0, 1.0) },
      u_rightReturnColor: { value: new THREE.Vector3(0.46, 0.39, 0.98) },
      u_creviceTint: { value: new THREE.Vector3(0.42, 0.38, 0.87) },
      u_washCenter: { value: 0.6 },
      u_washWidth: { value: 0.12 },
      u_washStrength: { value: 0.64 },
      u_topAccentStrength: { value: 0.34 },
      u_waveWhite: { value: DEFAULT_GLASS_SETTINGS.waveWhite },
      u_pattern: { value: 0 },
      u_patternParams: { value: new THREE.Vector4(1, 1, 1, 1) },
      u_palette: { value: initialPalette },
      u_paletteCount: { value: 3 },
    };

    this.backdropScene = new THREE.Scene();
    this.backdropMaterial = new THREE.ShaderMaterial({
      uniforms: this.backdropUniforms,
      vertexShader: FLUTED_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    this.backdropScene.add(new THREE.Mesh(this.geometry, this.backdropMaterial));

    this.glassUniforms = {
      u_backdropTex: { value: this.backdropTarget.texture },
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
      u_colorAccent: { value: new THREE.Vector3(0.65, 0.93, 1.0) },
      u_colorHighlight: { value: new THREE.Vector3(0.98, 1.0, 1.0) },
      u_creviceTint: { value: new THREE.Vector3(0.42, 0.38, 0.87) },
      u_washCenter: { value: 0.6 },
      u_washWidth: { value: 0.12 },
      u_washStrength: { value: 0.64 },
    };

    this.glassScene = new THREE.Scene();
    this.glassMaterial = new THREE.ShaderMaterial({
      uniforms: this.glassUniforms,
      vertexShader: FLUTED_VERTEX_SHADER,
      fragmentShader: FLUTED_GLASS_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    this.glassScene.add(new THREE.Mesh(this.geometry, this.glassMaterial));

    this.testBackdrop = new GlassTestBackdrop();

    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        this.contextLost = true;
      },
      false,
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      () => {
        this.contextLost = false;
      },
      false,
    );
  }

  ensureRendererMinSize(pixelW, pixelH) {
    const reqW = Math.max(2, Math.round(pixelW));
    const reqH = Math.max(2, Math.round(pixelH));
    if (reqW > this.maxW || reqH > this.maxH) {
      this.maxW = Math.max(this.maxW, reqW);
      this.maxH = Math.max(this.maxH, reqH);
      this.renderer.setSize(this.maxW, this.maxH, false);
      this.bufferAllocCount += 1;
    }
  }

  ensureBackdropMinSize(bw, bh) {
    const reqW = Math.max(2, Math.round(bw));
    const reqH = Math.max(2, Math.round(bh));
    if (reqW > this.backdropMaxW || reqH > this.backdropMaxH) {
      this.backdropMaxW = Math.max(this.backdropMaxW, reqW);
      this.backdropMaxH = Math.max(this.backdropMaxH, reqH);
      this.backdropTarget.setSize(this.backdropMaxW, this.backdropMaxH);
      this.bufferAllocCount += 1;
    }
  }

  renderBanner(banner) {
    if (this.contextLost || banner.isDisposed) return;
    const { pixelWidth, pixelHeight, ctx2d } = banner;
    if (!ctx2d || pixelWidth < 2 || pixelHeight < 2) return;

    this.ensureRendererMinSize(pixelWidth, pixelHeight);

    const aspect = pixelWidth / pixelHeight;
    const mode = banner.renderMode;
    const gs = banner.glassSettings;

    if (mode === 'glass_only') {
      const glassPat = GLASS_PATTERN_BY_ID[gs.glassPattern];
      const glassTyp = GLASS_TYPE_BY_ID[gs.glassType];
      const testTex = this.testBackdrop.update({
        width: pixelWidth,
        height: pixelHeight,
        glassTypeName: glassTyp ? glassTyp.name : 'Reeded Convex',
        glassPatternName: glassPat ? glassPat.name : 'C-Curve',
        fluteCount: gs.fluteCount,
        angleDeg: gs.angleDeg,
        refraction: gs.refraction,
      });

      this.glassUniforms.u_backdropUvScale.value.set(1, 1);
      this.glassUniforms.u_backdropUvHalfTexel.value.set(0, 0);
      this.uploadGlassUniforms(banner, aspect, testTex, 1.0, 1.0);
      this.renderer.setRenderTarget(null);
      this.renderer.setViewport(0, 0, pixelWidth, pixelHeight);
      this.renderer.setScissor(0, 0, pixelWidth, pixelHeight);
      this.renderer.render(this.glassScene, this.camera);
    } else {
      this.uploadBackdropUniforms(banner, aspect);
      if (mode === 'wave_only' || !banner.glassEnabled) {
        this.renderer.setRenderTarget(null);
        this.renderer.setViewport(0, 0, pixelWidth, pixelHeight);
        this.renderer.setScissor(0, 0, pixelWidth, pixelHeight);
        this.renderer.render(this.backdropScene, this.camera);
      } else {
        // Pass 1 into grow-only offscreen RenderTarget (half-res on Showcase for 4x fragment speedup)
        const scale = banner.halfResBackdrop ? 0.5 : 1.0;
        const bw = Math.max(2, Math.round(pixelWidth * scale));
        const bh = Math.max(2, Math.round(pixelHeight * scale));
        this.ensureBackdropMinSize(bw, bh);

        this.renderer.setRenderTarget(this.backdropTarget);
        this.renderer.setViewport(0, 0, bw, bh);
        this.renderer.setScissor(0, 0, bw, bh);
        this.renderer.render(this.backdropScene, this.camera);

        // Pass 2 samples strictly inside [0..bw/maxW, 0..bh/maxH] with half-texel guard
        this.glassUniforms.u_backdropUvScale.value.set(
          bw / this.backdropMaxW,
          bh / this.backdropMaxH,
        );
        this.glassUniforms.u_backdropUvHalfTexel.value.set(
          0.5 / this.backdropMaxW,
          0.5 / this.backdropMaxH,
        );
        this.uploadGlassUniforms(banner, aspect, this.backdropTarget.texture, 1.0, 0.0);

        this.renderer.setRenderTarget(null);
        this.renderer.setViewport(0, 0, pixelWidth, pixelHeight);
        this.renderer.setScissor(0, 0, pixelWidth, pixelHeight);
        this.renderer.render(this.glassScene, this.camera);
      }
    }

    // WebGL viewport (0, 0, w, h) sits at bottom-left; top-down Canvas 2D source Y is maxH - h
    ctx2d.drawImage(
      this.renderer.domElement,
      0,
      this.maxH - pixelHeight,
      pixelWidth,
      pixelHeight,
      0,
      0,
      pixelWidth,
      pixelHeight,
    );
  }

  uploadBackdropUniforms(banner, aspect) {
    const u = this.backdropUniforms;
    const pal = banner.palette;
    const rgb = banner.cachedRgb;

    u.u_time.value = banner.time;
    u.u_aspect.value = aspect;
    u.u_phaseOffset.value = pal.phaseOffset ?? 0;

    u.u_colorLeft.value.set(rgb.colorLeft[0], rgb.colorLeft[1], rgb.colorLeft[2]);
    u.u_colorMid.value.set(rgb.colorMid[0], rgb.colorMid[1], rgb.colorMid[2]);
    u.u_colorAccent.value.set(rgb.colorAccent[0], rgb.colorAccent[1], rgb.colorAccent[2]);
    u.u_colorHighlight.value.set(rgb.colorHighlight[0], rgb.colorHighlight[1], rgb.colorHighlight[2]);
    u.u_rightReturnColor.value.set(rgb.rightReturnColor[0], rgb.rightReturnColor[1], rgb.rightReturnColor[2]);
    u.u_creviceTint.value.set(rgb.creviceTint[0], rgb.creviceTint[1], rgb.creviceTint[2]);

    const vecArr = u.u_palette.value;
    const stopTuples = rgb.stops;
    for (let i = 0; i < 8; i += 1) {
      const tuple = stopTuples[i];
      vecArr[i].set(tuple[0], tuple[1], tuple[2]);
    }
    u.u_paletteCount.value = rgb.stopCount;

    u.u_washCenter.value = pal.washCenter ?? 0.6;
    u.u_washWidth.value = pal.washWidth ?? 0.12;
    u.u_washStrength.value = pal.washStrength ?? 0.64;
    u.u_topAccentStrength.value = pal.topAccentStrength ?? 0.34;
    u.u_waveWhite.value = banner.glassSettings.waveWhite;
    u.u_pattern.value = banner.patternIndex;
    u.u_patternParams.value.set(
      banner.patternParams[0],
      banner.patternParams[1],
      banner.patternParams[2],
      banner.patternParams[3],
    );
  }

  uploadGlassUniforms(banner, aspect, backdropTexture, glassEnabledVal, neutralGlassVal) {
    const u = this.glassUniforms;
    const pal = banner.palette;
    const rgb = banner.cachedRgb;
    const gs = banner.glassSettings;

    const angleRad = degreesToRadians(gs.angleDeg);
    const effectiveAspect = banner.aspectAwareFlutes
      ? computeEffectiveAspect(banner.cssWidth, banner.cssHeight)
      : SHARED_GEOMETRY.aspectRatio;
    const freq = fluteCountToFreq(gs.fluteCount, effectiveAspect, angleRad);

    const glassPat = GLASS_PATTERN_BY_ID[gs.glassPattern];
    const glassTyp = GLASS_TYPE_BY_ID[gs.glassType];

    u.u_backdropTex.value = backdropTexture;
    u.u_aspect.value = aspect;
    u.u_angle.value = angleRad;
    u.u_freq.value = freq;
    u.u_curvature.value = gs.curvature;
    u.u_phaseOffset.value = pal.phaseOffset ?? 0;
    u.u_glassPattern.value = glassPat ? glassPat.index : 0;
    u.u_glassType.value = glassTyp ? glassTyp.index : 0;
    u.u_patternShape.value = gs.patternShape ?? 1.0;
    u.u_refraction.value = gs.refraction;
    u.u_ribCurve.value = gs.ribCurve;
    u.u_divisionStrength.value = gs.divisionStrength;
    u.u_highlightStrength.value = gs.highlightStrength;
    u.u_frost.value = gs.frost;
    u.u_glassEnabled.value = glassEnabledVal;
    u.u_cardLens.value = banner.cardLens ? 1.0 : 0.0;
    u.u_cardRect.value.set(
      banner.cardRect[0],
      banner.cardRect[1],
      banner.cardRect[2],
      banner.cardRect[3],
    );
    u.u_cardRadius.value = banner.cardRadius;
    u.u_neutralGlass.value = neutralGlassVal;

    u.u_colorAccent.value.set(rgb.colorAccent[0], rgb.colorAccent[1], rgb.colorAccent[2]);
    u.u_colorHighlight.value.set(rgb.colorHighlight[0], rgb.colorHighlight[1], rgb.colorHighlight[2]);
    u.u_creviceTint.value.set(rgb.creviceTint[0], rgb.creviceTint[1], rgb.creviceTint[2]);

    u.u_washCenter.value = pal.washCenter ?? 0.6;
    u.u_washWidth.value = pal.washWidth ?? 0.12;
    u.u_washStrength.value = pal.washStrength ?? 0.64;
  }

  getGLContext() {
    return this.renderer.getContext();
  }

  getStats() {
    return {
      maxW: this.maxW,
      maxH: this.maxH,
      backdropMaxW: this.backdropMaxW,
      backdropMaxH: this.backdropMaxH,
      bufferAllocCount: this.bufferAllocCount,
    };
  }

  dispose() {
    this.testBackdrop.dispose();
    this.backdropTarget.dispose();
    this.geometry.dispose();
    this.backdropMaterial.dispose();
    this.glassMaterial.dispose();
    this.renderer.dispose();
  }
}

let sharedEngine = null;

export function getSharedFlutedEngine() {
  if (!sharedEngine) {
    sharedEngine = new SharedFlutedEngine();
  }
  return sharedEngine;
}

export function disposeSharedFlutedEngine() {
  if (sharedEngine) {
    sharedEngine.dispose();
    sharedEngine = null;
  }
}

/**
 * Lightweight banner surface backed by the singleton SharedFlutedEngine.
 * Supports three render modes: 'combined' (default), 'wave_only', and 'glass_only'.
 */
export class FlutedBanner {
  /**
   * @param {HTMLElement} containerEl
   * @param {object} themeConfig
   * @param {object} [options]
   * @param {'combined' | 'wave_only' | 'glass_only'} [options.renderMode='combined']
   * @param {boolean} [options.aspectAwareFlutes=true]
   * @param {number} [options.speedMultiplier=1.0]
   * @param {number} [options.maxDpr=1.5]
   * @param {boolean} [options.halfResBackdrop=false]
   * @param {string} [options.rootMargin='40px 0px']
   */
  constructor(containerEl, themeConfig, options = {}) {
    this.containerEl = containerEl;
    this.engine = getSharedFlutedEngine();
    this.isSoftwareGl = this.engine.isSoftwareGl;
    this.isVisible = true;
    this.isDisposed = false;
    this.time = 0;

    this.renderMode = options.renderMode || 'combined';
    this.aspectAwareFlutes = options.aspectAwareFlutes !== false;
    this.speedMultiplier = Number.isFinite(options.speedMultiplier) ? options.speedMultiplier : 1.0;
    this.maxDpr = Number.isFinite(options.maxDpr) ? Math.max(0.5, options.maxDpr) : 1.5;
    this.halfResBackdrop = Boolean(options.halfResBackdrop);

    this.palette = {
      colorLeft: themeConfig.colorLeft || '#7B64FA',
      colorMid: themeConfig.colorMid || '#7D74FF',
      colorAccent: themeConfig.colorAccent || '#A6EEFF',
      colorHighlight: themeConfig.colorHighlight || '#FAFEFF',
      rightReturnColor: themeConfig.rightReturnColor || themeConfig.colorMid || '#7D74FF',
      creviceTint: themeConfig.creviceTint || '#6B60DF',
      colors:
        Array.isArray(themeConfig.colors) && themeConfig.colors.length >= 2
          ? [...themeConfig.colors]
          : [
              themeConfig.colorLeft || '#7B64FA',
              themeConfig.colorMid || '#7D74FF',
              themeConfig.colorAccent || '#A6EEFF',
            ],
      washCenter: themeConfig.washCenter ?? 0.6,
      washWidth: themeConfig.washWidth ?? 0.12,
      washStrength: themeConfig.washStrength ?? 0.64,
      topAccentStrength: themeConfig.topAccentStrength ?? 0.34,
      phaseOffset: themeConfig.phaseOffset ?? 0,
    };
    this.cachedRgb = this._buildCachedRgb();

    this.patternIndex = 0;
    this.patternParams = [1, 1, 1, 1];
    this.glassSettings = clampGlassSettings(themeConfig.glassSettings || DEFAULT_GLASS_SETTINGS);
    this.glassEnabled = true;
    this.cardLens = false;
    this.cardRect = [0, -0.2, 0.5, 0.35];
    this.cardRadius = 0.072;

    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.ctx2d = this.canvas.getContext('2d', { alpha: false });
    this.containerEl.appendChild(this.canvas);

    this.cssWidth = 0;
    this.cssHeight = 0;
    this.pixelWidth = 0;
    this.pixelHeight = 0;

    this.resize();

    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
      this.render(true);
    });
    this.resizeObserver.observe(this.containerEl);

    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          this.isVisible = entry.isIntersecting;
          if (this.isVisible) {
            this.render(true);
          }
        }
      },
      { rootMargin: options.rootMargin || '40px 0px' },
    );
    this.intersectionObserver.observe(this.containerEl);
  }

  _buildCachedRgb() {
    const pal = this.palette;
    const stopList =
      Array.isArray(pal.colors) && pal.colors.length >= 2
        ? pal.colors.slice(0, 8)
        : [pal.colorLeft, pal.colorMid, pal.colorAccent].filter(Boolean);
    const stops = Array.from({ length: 8 }, (_, idx) =>
      safeHexToTuple(stopList[Math.min(idx, stopList.length - 1)]),
    );
    return {
      colorLeft: safeHexToTuple(pal.colorLeft),
      colorMid: safeHexToTuple(pal.colorMid),
      colorAccent: safeHexToTuple(pal.colorAccent),
      colorHighlight: safeHexToTuple(pal.colorHighlight, [1, 1, 1]),
      rightReturnColor: safeHexToTuple(pal.rightReturnColor || pal.colorMid),
      creviceTint: safeHexToTuple(pal.creviceTint),
      stops,
      stopCount: Math.max(2, stopList.length),
    };
  }

  resize() {
    if (this.isDisposed) return;
    const rect = this.containerEl.getBoundingClientRect();
    const width = Math.max(2, Math.round(rect.width));
    const height = Math.max(2, Math.round(rect.height));
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.maxDpr);

    this.cssWidth = width;
    this.cssHeight = height;
    const pw = Math.max(2, Math.round(width * dpr));
    const ph = Math.max(2, Math.round(height * dpr));

    if (this.pixelWidth !== pw || this.pixelHeight !== ph) {
      this.pixelWidth = pw;
      this.pixelHeight = ph;
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  setRenderMode(mode, forceRender = true) {
    this.renderMode = mode;
    if (forceRender) this.render(true);
  }

  setGlassEnabled(enabled, forceRender = true) {
    this.glassEnabled = Boolean(enabled);
    if (forceRender) this.render(true);
  }

  setRefraction(strength, forceRender = true) {
    this.glassSettings = clampGlassSettings({ ...this.glassSettings, refraction: strength });
    if (forceRender) this.render(true);
  }

  setPattern(patternIndex, forceRender = true) {
    this.patternIndex = Number(patternIndex) || 0;
    if (forceRender) this.render(true);
  }

  setPatternParams(paramsTuple, forceRender = true) {
    if (!Array.isArray(paramsTuple) || paramsTuple.length < 4) return;
    this.patternParams = [
      Number(paramsTuple[0]),
      Number(paramsTuple[1]),
      Number(paramsTuple[2]),
      Number(paramsTuple[3]),
    ];
    if (forceRender) this.render(true);
  }

  setPalette(palette, forceRender = true) {
    if (!palette) return;
    this.palette = {
      ...this.palette,
      ...palette,
      colors:
        Array.isArray(palette.colors) && palette.colors.length >= 2
          ? [...palette.colors]
          : this.palette.colors,
    };
    this.cachedRgb = this._buildCachedRgb();
    if (forceRender) this.render(true);
  }

  setGlassSettings(settings, forceRender = true) {
    this.glassSettings = clampGlassSettings(settings);
    if (forceRender) this.render(true);
  }

  setCardLens(enabled, forceRender = true) {
    this.cardLens = Boolean(enabled);
    if (forceRender) this.render(true);
  }

  setCardLensRect(cx, cy, halfW, halfH, radius, forceRender = true) {
    this.cardRect = [cx, cy, halfW, halfH];
    this.cardRadius = radius;
    if (forceRender && this.cardLens) this.render(true);
  }

  setSpeedMultiplier(mult) {
    this.speedMultiplier = Number.isFinite(mult) ? mult : 1.0;
  }

  setTime(seconds, forceRender = false) {
    // Glass Optics diagnostic mode is stationary (independent of u_time)
    if (this.renderMode === 'glass_only' && !forceRender) return;
    this.time = seconds * this.speedMultiplier;
    this.render(forceRender);
  }

  render(force = false) {
    if (this.isDisposed) return;
    if (!force && !this.isVisible) return;
    if (this.pixelWidth < 2 || this.pixelHeight < 2) {
      this.resize();
    }
    this.engine.renderBanner(this);
  }

  getGLContext() {
    return this.engine.getGLContext();
  }

  captureSnapshot(maxWidth = 720) {
    if (this.isDisposed) return null;
    try {
      this.render(true);
      const srcW = this.canvas.width;
      const srcH = this.canvas.height;
      if (!srcW || !srcH) return null;
      const scale = Math.min(1, maxWidth / srcW);
      const outW = Math.max(1, Math.round(srcW * scale));
      const outH = Math.max(1, Math.round(srcH * scale));
      const offscreen = document.createElement('canvas');
      offscreen.width = outW;
      offscreen.height = outH;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return null;
      ctx.drawImage(this.canvas, 0, 0, outW, outH);
      return offscreen.toDataURL('image/jpeg', 0.84);
    } catch {
      return null;
    }
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    if (this.canvas.parentNode === this.containerEl) {
      this.containerEl.removeChild(this.canvas);
    }
  }
}
