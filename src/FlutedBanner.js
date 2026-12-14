import * as THREE from 'three';
import {
  BACKDROP_FRAGMENT_SHADER,
  FLUTED_GLASS_FRAGMENT_SHADER,
  FLUTED_VERTEX_SHADER,
  MEDIA_BACKDROP_FRAGMENT_SHADER,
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
 * Singleton GPU-Direct WebGL rendering engine owning strictly ONE full-viewport
 * `<canvas id="fluted-gl-canvas">` rendered straight to the hardware swapchain
 * using Three.js `setViewport` + `setScissor` and antialiased rounded-corner masks.
 *
 * Eliminates all per-card 2D canvases and WebGL->2D `drawImage()` sync stalls,
 * delivering crisp native Retina (up to 2x DPR) resolution at smooth 60fps.
 */
class SharedFlutedEngine {
  constructor() {
    this.isSoftwareGl = detectSoftwareWebGL();
    this.contextLost = false;
    this.viewW = 0;
    this.viewH = 0;
    this.dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    this.backdropMaxW = 2;
    this.backdropMaxH = 2;
    this.bufferAllocCount = 0;
    this.renderedLastFrame = 0;

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      alpha: true,
      premultipliedAlpha: true,
      powerPreference: 'high-performance',
      depth: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = false;
    this.renderer.setClearColor(0x000000, 0);

    const canvas = this.renderer.domElement;
    canvas.id = 'fluted-gl-canvas';
    canvas.className = 'fluted-gl-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    if (document.body) {
      document.body.prepend(canvas);
    }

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
      u_patternNext: { value: -1.0 },
      u_patternParamsNext: { value: new THREE.Vector4(1, 1, 1, 1) },
      u_patternBlend: { value: 0.0 },
      u_mediaTex: { value: null },
      u_mediaBlend: { value: 0.0 },
      u_mediaReady: { value: 0.0 },
      u_mediaAspect: { value: 16 / 9 },
      u_mediaFitMode: { value: 0.0 },
      u_palette: { value: initialPalette },
      u_paletteCount: { value: 3 },
      u_sizePx: { value: new THREE.Vector2(800, 260) },
      u_cornerRadiusPx: { value: 0.0 },
      u_loopMode: { value: 0.0 },
      u_loopDuration: { value: 10.0 },
    };

    this.backdropScene = new THREE.Scene();
    this.backdropMaterial = new THREE.ShaderMaterial({
      uniforms: this.backdropUniforms,
      vertexShader: FLUTED_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      transparent: false,
    });
    this.backdropScene.add(new THREE.Mesh(this.geometry, this.backdropMaterial));

    this.mediaUniforms = {
      u_mediaTex: { value: null },
      u_aspect: { value: SHARED_GEOMETRY.aspectRatio },
      u_mediaAspect: { value: 16 / 9 },
      u_fitMode: { value: 0.0 },
      u_sizePx: { value: new THREE.Vector2(800, 260) },
      u_cornerRadiusPx: { value: 0.0 },
    };

    this.mediaScene = new THREE.Scene();
    this.mediaMaterial = new THREE.ShaderMaterial({
      uniforms: this.mediaUniforms,
      vertexShader: FLUTED_VERTEX_SHADER,
      fragmentShader: MEDIA_BACKDROP_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
      transparent: false,
    });
    this.mediaScene.add(new THREE.Mesh(this.geometry, this.mediaMaterial));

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
      u_sizePx: { value: new THREE.Vector2(800, 260) },
      u_cornerRadiusPx: { value: 22.0 },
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
      transparent: false,
    });
    this.glassScene.add(new THREE.Mesh(this.geometry, this.glassMaterial));

    this.testBackdrop = new GlassTestBackdrop();

    canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        this.contextLost = true;
      },
      false,
    );
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        this.contextLost = false;
        this.syncViewportSize();
      },
      false,
    );

    this.syncViewportSize();
  }

  syncViewportSize() {
    if (this.contextLost) return;
    const nextW = Math.max(1, Math.round(window.innerWidth));
    const nextH = Math.max(1, Math.round(window.innerHeight));
    const nextDpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    if (nextW !== this.viewW || nextH !== this.viewH || nextDpr !== this.dpr) {
      this.viewW = nextW;
      this.viewH = nextH;
      this.dpr = nextDpr;
      this.renderer.setPixelRatio(nextDpr);
      this.renderer.setSize(nextW, nextH, false);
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

  /**
   * Render all visible active banners in ONE single GPU swapchain submission.
   * Zero 2D canvases, zero `ctx2d.drawImage` flushes, full native Retina sharpness.
   *
   * @param {FlutedBanner[]} banners
   */
  renderFrame(banners) {
    if (this.contextLost) return;
    this.syncViewportSize();

    const viewW = this.viewW;
    const viewH = this.viewH;
    const dpr = this.dpr;

    // Clear full-viewport canvas once to transparent
    this.renderer.setRenderTarget(null);
    this.renderer.setScissorTest(false);
    this.renderer.setViewport(0, 0, viewW, viewH);
    this.renderer.clear(true, false, false);
    this.renderer.setScissorTest(true);

    let drawn = 0;

    for (const banner of banners) {
      if (!banner || banner.isDisposed) continue;
      const el = banner.containerEl;
      if (!el || el.offsetWidth < 2 || el.offsetHeight < 2) continue;

      const rect = el.getBoundingClientRect();
      if (
        rect.width < 2 ||
        rect.height < 2 ||
        rect.bottom <= 0 ||
        rect.top >= viewH ||
        rect.right <= 0 ||
        rect.left >= viewW
      ) {
        continue;
      }

      const vpX = rect.left;
      const vpY = viewH - rect.bottom;
      const vpW = rect.width;
      const vpH = rect.height;

      const scLeft = Math.max(0, Math.floor(vpX));
      const scBottom = Math.max(0, Math.floor(vpY));
      const scRight = Math.min(viewW, Math.ceil(vpX + vpW));
      const scTop = Math.min(viewH, Math.ceil(vpY + vpH));
      const scW = scRight - scLeft;
      const scH = scTop - scBottom;
      if (scW <= 0 || scH <= 0) continue;

      banner.cssWidth = vpW;
      banner.cssHeight = vpH;
      const aspect = vpW / vpH;
      const mode = banner.renderMode;
      const gs = banner.glassSettings;
      const cornerRadius = banner.cornerRadiusPx;

      const useMedia = banner.backdropSource === 'media' && Boolean(banner.mediaTexture);
      if (useMedia && banner.mediaTexture.isVideoTexture) {
        banner.mediaTexture.needsUpdate = true;
      }

      if (mode === 'glass_only') {
        const glassPat = GLASS_PATTERN_BY_ID[gs.glassPattern];
        const glassTyp = GLASS_TYPE_BY_ID[gs.glassType];
        const testTex = this.testBackdrop.update({
          width: Math.round(vpW * dpr),
          height: Math.round(vpH * dpr),
          glassTypeName: glassTyp ? glassTyp.name : 'Reeded Convex',
          glassPatternName: glassPat ? glassPat.name : 'C-Curve',
          fluteCount: gs.fluteCount,
          angleDeg: gs.angleDeg,
          refraction: gs.refraction,
        });

        this.glassUniforms.u_backdropUvScale.value.set(1, 1);
        this.glassUniforms.u_backdropUvHalfTexel.value.set(0, 0);
        this.glassUniforms.u_sizePx.value.set(vpW, vpH);
        this.glassUniforms.u_cornerRadiusPx.value = cornerRadius;
        this.uploadGlassUniforms(banner, aspect, testTex, 1.0, 1.0);

        this.renderer.setRenderTarget(null);
        this.renderer.setScissorTest(true);
        this.renderer.setViewport(vpX, vpY, vpW, vpH);
        this.renderer.setScissor(scLeft, scBottom, scW, scH);
        this.renderer.render(this.glassScene, this.camera);
      } else if (mode === 'wave_only' || !banner.glassEnabled) {
        if (useMedia) {
          this.uploadMediaUniforms(banner, aspect, vpW, vpH, cornerRadius);
        } else {
          this.uploadBackdropUniforms(banner, aspect, vpW, vpH, cornerRadius);
        }

        this.renderer.setRenderTarget(null);
        this.renderer.setScissorTest(true);
        this.renderer.setViewport(vpX, vpY, vpW, vpH);
        this.renderer.setScissor(scLeft, scBottom, scW, scH);
        this.renderer.render(useMedia ? this.mediaScene : this.backdropScene, this.camera);
      } else {
        // Full-res Pass 1 into grow-only offscreen WebGLRenderTarget (raw texel viewport)
        const scale = banner.backdropScale ?? 1.0;
        const bw = Math.max(2, Math.round(vpW * dpr * scale));
        const bh = Math.max(2, Math.round(vpH * dpr * scale));
        this.ensureBackdropMinSize(bw, bh);

        if (useMedia) {
          this.uploadMediaUniforms(banner, aspect, bw, bh, 0.0);
        } else {
          this.uploadBackdropUniforms(banner, aspect, bw, bh, 0.0);
        }
        this.backdropTarget.viewport.set(0, 0, bw, bh);
        this.backdropTarget.scissor.set(0, 0, bw, bh);
        this.backdropTarget.scissorTest = true;
        this.renderer.setRenderTarget(this.backdropTarget);
        this.renderer.render(useMedia ? this.mediaScene : this.backdropScene, this.camera);

        // Pass 2 directly into screen swapchain with antialiased rounded corners
        this.glassUniforms.u_backdropUvScale.value.set(
          bw / this.backdropMaxW,
          bh / this.backdropMaxH,
        );
        this.glassUniforms.u_backdropUvHalfTexel.value.set(
          0.5 / this.backdropMaxW,
          0.5 / this.backdropMaxH,
        );
        this.glassUniforms.u_sizePx.value.set(vpW, vpH);
        this.glassUniforms.u_cornerRadiusPx.value = cornerRadius;
        const neutralVal = useMedia && banner.mediaNeutralGlass ? 0.85 : 0.0;
        this.uploadGlassUniforms(banner, aspect, this.backdropTarget.texture, 1.0, neutralVal);

        this.renderer.setRenderTarget(null);
        this.renderer.setScissorTest(true);
        this.renderer.setViewport(vpX, vpY, vpW, vpH);
        this.renderer.setScissor(scLeft, scBottom, scW, scH);
        this.renderer.render(this.glassScene, this.camera);
      }

      drawn += 1;
    }

    this.renderedLastFrame = drawn;
  }

  uploadBackdropUniforms(banner, aspect, sizeW, sizeH, cornerRadiusPx) {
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
    u.u_patternNext.value =
      Number.isFinite(banner.patternNextIndex) && banner.patternNextIndex >= 0
        ? banner.patternNextIndex
        : -1.0;
    u.u_patternParamsNext.value.set(
      banner.patternParamsNext[0],
      banner.patternParamsNext[1],
      banner.patternParamsNext[2],
      banner.patternParamsNext[3],
    );
    u.u_patternBlend.value =
      u.u_patternNext.value >= 0 ? Math.max(0, Math.min(1, banner.patternBlend || 0)) : 0.0;
    const blendMedia = Boolean(banner.mediaTexture && banner.mediaBlend > 0.001);
    u.u_mediaTex.value = blendMedia ? banner.mediaTexture : null;
    u.u_mediaReady.value = blendMedia ? 1.0 : 0.0;
    u.u_mediaBlend.value = blendMedia ? Math.max(0, Math.min(1, banner.mediaBlend)) : 0.0;
    u.u_mediaAspect.value = banner.mediaAspect || 16 / 9;
    u.u_mediaFitMode.value = banner.mediaFitMode === 'contain' ? 1.0 : 0.0;
    u.u_sizePx.value.set(sizeW, sizeH);
    u.u_cornerRadiusPx.value = cornerRadiusPx;
    u.u_loopMode.value = 0.0;
    u.u_loopDuration.value = 10.0;
  }

  uploadMediaUniforms(banner, aspect, sizeW, sizeH, cornerRadiusPx) {
    const u = this.mediaUniforms;
    u.u_mediaTex.value = banner.mediaTexture;
    u.u_aspect.value = aspect;
    u.u_mediaAspect.value = banner.mediaAspect || 16 / 9;
    u.u_fitMode.value = banner.mediaFitMode === 'contain' ? 1.0 : 0.0;
    u.u_sizePx.value.set(sizeW, sizeH);
    u.u_cornerRadiusPx.value = cornerRadiusPx;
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
      viewW: this.viewW,
      viewH: this.viewH,
      dpr: this.dpr,
      backdropMaxW: this.backdropMaxW,
      backdropMaxH: this.backdropMaxH,
      bufferAllocCount: this.bufferAllocCount,
      renderedLastFrame: this.renderedLastFrame,
    };
  }

  dispose() {
    this.testBackdrop.dispose();
    this.backdropTarget.dispose();
    this.geometry.dispose();
    this.backdropMaterial.dispose();
    this.mediaMaterial.dispose();
    this.glassMaterial.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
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
 * Lightweight logical banner surface rendered directly onto the shared
 * GPU-direct full-viewport WebGL canvas (zero 2D canvas overhead).
 */
export class FlutedBanner {
  /**
   * @param {HTMLElement} containerEl
   * @param {object} themeConfig
   * @param {object} [options]
   * @param {'combined' | 'wave_only' | 'glass_only'} [options.renderMode='combined']
   * @param {boolean} [options.aspectAwareFlutes=true]
   * @param {number} [options.speedMultiplier=1.0]
   * @param {number} [options.cornerRadiusPx=22]
   * @param {number} [options.backdropScale=1.0]
   */
  constructor(containerEl, themeConfig, options = {}) {
    this.containerEl = containerEl;
    this.engine = getSharedFlutedEngine();
    this.isSoftwareGl = this.engine.isSoftwareGl;
    this.isDisposed = false;
    this.time = 0;

    this.renderMode = options.renderMode || 'combined';
    this.aspectAwareFlutes = options.aspectAwareFlutes !== false;
    this.speedMultiplier = Number.isFinite(options.speedMultiplier) ? options.speedMultiplier : 1.0;
    this.cornerRadiusPx = Number.isFinite(options.cornerRadiusPx) ? options.cornerRadiusPx : 22;
    this.backdropScale = Number.isFinite(options.backdropScale) ? options.backdropScale : 1.0;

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
    this.patternNextIndex = -1;
    this.patternParamsNext = [1, 1, 1, 1];
    this.patternBlend = 0;
    this.glassSettings = clampGlassSettings(themeConfig.glassSettings || DEFAULT_GLASS_SETTINGS);
    this.glassEnabled = true;
    this.cardLens = false;
    this.cardRect = [0, -0.2, 0.5, 0.35];
    this.cardRadius = 0.072;

    this.backdropSource = 'procedural'; // 'procedural' | 'media'
    this.mediaTexture = null;
    this.mediaBlend = 0;
    this.mediaAspect = 16 / 9;
    this.mediaFitMode = 'cover'; // 'cover' | 'contain'
    this.mediaNeutralGlass = true;

    this.cssWidth = 0;
    this.cssHeight = 0;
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

  setRenderMode(mode) {
    this.renderMode = mode;
  }

  setGlassEnabled(enabled) {
    this.glassEnabled = Boolean(enabled);
  }

  setRefraction(strength) {
    this.glassSettings = clampGlassSettings({ ...this.glassSettings, refraction: strength });
  }

  setPattern(patternIndex) {
    this.patternIndex = Number(patternIndex) || 0;
  }

  setPatternParams(paramsTuple) {
    if (!Array.isArray(paramsTuple) || paramsTuple.length < 4) return;
    this.patternParams = [
      Number(paramsTuple[0]),
      Number(paramsTuple[1]),
      Number(paramsTuple[2]),
      Number(paramsTuple[3]),
    ];
  }

  setPalette(palette) {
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
  }

  setGlassSettings(settings) {
    this.glassSettings = clampGlassSettings(settings);
  }

  setCardLens(enabled) {
    this.cardLens = Boolean(enabled);
  }

  setCardLensRect(cx, cy, halfW, halfH, radius) {
    this.cardRect = [cx, cy, halfW, halfH];
    this.cardRadius = radius;
  }

  setSpeedMultiplier(mult) {
    this.speedMultiplier = Number.isFinite(mult) ? mult : 1.0;
  }

  setTime(seconds) {
    this.time = seconds * this.speedMultiplier;
  }

  setBackdropSource(source) {
    this.backdropSource = source === 'media' ? 'media' : 'procedural';
  }

  setMediaBackdrop(texture, mediaAspect = 16 / 9) {
    this.mediaTexture = texture || null;
    this.mediaAspect = Number.isFinite(mediaAspect) && mediaAspect > 0 ? mediaAspect : 16 / 9;
  }

  setMediaFitMode(mode) {
    this.mediaFitMode = mode === 'contain' ? 'contain' : 'cover';
  }

  setMediaNeutralGlass(enabled) {
    this.mediaNeutralGlass = Boolean(enabled);
  }

  getGLContext() {
    return this.engine.getGLContext();
  }

  dispose() {
    this.isDisposed = true;
  }
}
