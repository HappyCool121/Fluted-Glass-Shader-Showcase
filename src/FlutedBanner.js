import * as THREE from 'three';
import {
  BACKDROP_FRAGMENT_SHADER,
  FLUTED_GLASS_FRAGMENT_SHADER,
  FLUTED_VERTEX_SHADER,
} from './flutedShader.js';
import { GLASS_PATTERN_BY_ID, GLASS_TYPE_BY_ID, SHARED_GEOMETRY, hexToSrgbTuple } from './themes.js';
import {
  DEFAULT_GLASS_SETTINGS,
  degreesToRadians,
  fluteCountToFreq,
} from './bannerMath.ts';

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

/**
 * Reusable Two-Pass Three.js controller for a single fluted glass banner.
 *
 * Pass 1 renders a continuous, unbroken animated pastel color-wave canvas into
 * an offscreen WebGLRenderTarget. Pass 2 overlays a fixed curved fluted glass pane
 * that samples Pass 1's texture with Snell's-law RGB refraction & chromatic dispersion.
 */
export class FlutedBanner {
  /**
   * @param {HTMLElement} containerEl
   * @param {object} themeConfig
   */
  constructor(containerEl, themeConfig) {
    this.containerEl = containerEl;
    this.theme = themeConfig;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isVisible = true;
    this.isDisposed = false;
    this.contextLost = false;
    this.time = 0;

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
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    this.canvas = this.renderer.domElement;
    this.canvas.setAttribute('aria-hidden', 'true');
    this.containerEl.appendChild(this.canvas);

    const toVec3 = (hex) => {
      const [r, g, b] = hexToSrgbTuple(hex);
      return new THREE.Vector3(r, g, b);
    };

    const rect = this.containerEl.getBoundingClientRect();
    const initialAspect = rect.height > 0 ? rect.width / rect.height : SHARED_GEOMETRY.aspectRatio;

    // Offscreen RenderTarget for Pass 1 (continuous animated color canvas)
    this.backdropTarget = new THREE.WebGLRenderTarget(2, 2, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.MirroredRepeatWrapping,
      wrapT: THREE.MirroredRepeatWrapping,
      depthBuffer: false,
      stencilBuffer: false,
      type: THREE.UnsignedByteType,
    });

    // Shared fullscreen quad geometry
    this.geometry = new THREE.PlaneGeometry(2, 2);

    const initialColors = Array.isArray(themeConfig.colors) && themeConfig.colors.length >= 2
      ? themeConfig.colors.slice(0, 8)
      : [themeConfig.colorLeft, themeConfig.colorMid, themeConfig.colorAccent];
    const paletteVecs = Array.from({ length: 8 }, (_, idx) => {
      const hex = initialColors[Math.min(idx, initialColors.length - 1)];
      return toVec3(hex);
    });

    // PASS 1 Scene: Continuous unbroken animated color waves
    this.backdropScene = new THREE.Scene();
    this.backdropUniforms = {
      u_time: { value: 0 },
      u_aspect: { value: initialAspect },
      u_phaseOffset: { value: themeConfig.phaseOffset ?? 0 },

      u_colorLeft: { value: toVec3(themeConfig.colorLeft) },
      u_colorMid: { value: toVec3(themeConfig.colorMid) },
      u_colorAccent: { value: toVec3(themeConfig.colorAccent) },
      u_colorHighlight: { value: toVec3(themeConfig.colorHighlight) },
      u_rightReturnColor: { value: toVec3(themeConfig.rightReturnColor || themeConfig.colorMid) },
      u_creviceTint: { value: toVec3(themeConfig.creviceTint) },

      u_washCenter: { value: themeConfig.washCenter ?? 0.61 },
      u_washWidth: { value: themeConfig.washWidth ?? 0.24 },
      u_washStrength: { value: themeConfig.washStrength ?? 0.88 },
      u_topAccentStrength: { value: themeConfig.topAccentStrength ?? 0.24 },
      u_waveWhite: { value: DEFAULT_GLASS_SETTINGS.waveWhite },
      u_pattern: { value: 0 },
      u_patternParams: { value: new THREE.Vector4(1, 1, 1, 1) },
      u_palette: { value: paletteVecs },
      u_paletteCount: { value: initialColors.length },
    };

    this.backdropMaterial = new THREE.ShaderMaterial({
      uniforms: this.backdropUniforms,
      vertexShader: FLUTED_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    this.backdropMesh = new THREE.Mesh(this.geometry, this.backdropMaterial);
    this.backdropScene.add(this.backdropMesh);

    // PASS 2 Scene: Stationary curved fluted glass spline overlay refracting Pass 1
    this.glassScene = new THREE.Scene();
    this.glassUniforms = {
      u_backdropTex: { value: this.backdropTarget.texture },
      u_aspect: { value: initialAspect },
      u_angle: { value: SHARED_GEOMETRY.angle },
      u_freq: { value: SHARED_GEOMETRY.fluteFreq },
      u_curvature: { value: SHARED_GEOMETRY.curvature },
      u_phaseOffset: { value: themeConfig.phaseOffset ?? 0 },
      u_glassPattern: { value: 0 },
      u_glassType: { value: 0 },
      u_patternShape: { value: DEFAULT_GLASS_SETTINGS.patternShape },
      u_refraction: { value: DEFAULT_GLASS_SETTINGS.refraction },
      u_ribCurve: { value: DEFAULT_GLASS_SETTINGS.ribCurve },
      u_divisionStrength: { value: DEFAULT_GLASS_SETTINGS.divisionStrength },
      u_highlightStrength: { value: DEFAULT_GLASS_SETTINGS.highlightStrength },
      u_frost: { value: DEFAULT_GLASS_SETTINGS.frost },
      u_glassEnabled: { value: 1.0 },
      u_cardLens: { value: 0 },

      u_colorAccent: { value: toVec3(themeConfig.colorAccent) },
      u_colorHighlight: { value: toVec3(themeConfig.colorHighlight) },
      u_creviceTint: { value: toVec3(themeConfig.creviceTint) },

      u_washCenter: { value: themeConfig.washCenter ?? 0.61 },
      u_washWidth: { value: themeConfig.washWidth ?? 0.24 },
      u_washStrength: { value: themeConfig.washStrength ?? 0.88 },
    };

    this.glassMaterial = new THREE.ShaderMaterial({
      uniforms: this.glassUniforms,
      vertexShader: FLUTED_VERTEX_SHADER,
      fragmentShader: FLUTED_GLASS_FRAGMENT_SHADER,
      depthTest: false,
      depthWrite: false,
    });
    this.glassMesh = new THREE.Mesh(this.geometry, this.glassMaterial);
    this.glassScene.add(this.glassMesh);

    this.handleContextLost = this.handleContextLost.bind(this);
    this.handleContextRestored = this.handleContextRestored.bind(this);

    this.canvas.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.canvas.addEventListener('webglcontextrestored', this.handleContextRestored, false);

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
      { rootMargin: '80px 0px' },
    );
    this.intersectionObserver.observe(this.containerEl);
  }

  handleContextLost(event) {
    event.preventDefault();
    this.contextLost = true;
  }

  handleContextRestored() {
    this.contextLost = false;
    this.resize();
    this.render(true);
  }

  resize() {
    if (this.isDisposed) return;
    const rect = this.containerEl.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.backdropTarget.setSize(Math.max(1, Math.round(width * dpr)), Math.max(1, Math.round(height * dpr)));

    const aspect = width / height;
    this.backdropUniforms.u_aspect.value = aspect;
    this.glassUniforms.u_aspect.value = aspect;
  }

  /**
   * Toggle the stationary refractive fluted glass spline overlay on or off.
   * When disabled, Pass 1's raw continuous animated color canvas renders directly.
   * @param {boolean} enabled
   * @param {boolean} [forceRender=true]
   */
  setGlassEnabled(enabled, forceRender = true) {
    this.glassUniforms.u_glassEnabled.value = enabled ? 1.0 : 0.0;
    if (forceRender) {
      this.render(true);
    }
  }

  /**
   * Adjust optical glass refraction / chromatic dispersion strength (0..4).
   * @param {number} strength
   * @param {boolean} [forceRender=true]
   */
  setRefraction(strength, forceRender = true) {
    this.glassUniforms.u_refraction.value = strength;
    if (forceRender) {
      this.render(true);
    }
  }

  /**
   * Switch the animated Pass 1 color pattern index (0..4).
   * @param {number} patternIndex
   * @param {boolean} [forceRender=true]
   */
  setPattern(patternIndex, forceRender = true) {
    this.backdropUniforms.u_pattern.value = Number(patternIndex) || 0;
    if (forceRender) {
      this.render(true);
    }
  }

  /**
   * Update the 4 pattern-specific procedural parameters (x, y, z, w).
   * @param {[number, number, number, number]} paramsTuple
   * @param {boolean} [forceRender=true]
   */
  setPatternParams(paramsTuple, forceRender = true) {
    if (!Array.isArray(paramsTuple) || paramsTuple.length < 4) return;
    this.backdropUniforms.u_patternParams.value.set(
      Number(paramsTuple[0]),
      Number(paramsTuple[1]),
      Number(paramsTuple[2]),
      Number(paramsTuple[3]),
    );
    if (forceRender) {
      this.render(true);
    }
  }

  /**
   * Live-update all Pass 1 & Pass 2 color and wash uniforms without recreating WebGL state.
   * @param {object} palette
   * @param {boolean} [forceRender=true]
   */
  setPalette(palette, forceRender = true) {
    if (!palette) return;
    const setVec3 = (uniform, hex) => {
      if (!hex || !uniform) return;
      const [r, g, b] = hexToSrgbTuple(hex);
      uniform.value.set(r, g, b);
    };

    setVec3(this.backdropUniforms.u_colorLeft, palette.colorLeft);
    setVec3(this.backdropUniforms.u_colorMid, palette.colorMid);
    setVec3(this.backdropUniforms.u_colorAccent, palette.colorAccent);
    setVec3(this.backdropUniforms.u_colorHighlight, palette.colorHighlight);
    setVec3(this.backdropUniforms.u_rightReturnColor, palette.rightReturnColor || palette.colorMid);
    setVec3(this.backdropUniforms.u_creviceTint, palette.creviceTint);

    setVec3(this.glassUniforms.u_colorAccent, palette.colorAccent);
    setVec3(this.glassUniforms.u_colorHighlight, palette.colorHighlight);
    setVec3(this.glassUniforms.u_creviceTint, palette.creviceTint);

    const stopList = Array.isArray(palette.colors) && palette.colors.length >= 2
      ? palette.colors.slice(0, 8)
      : [palette.colorLeft, palette.colorMid, palette.colorAccent].filter(Boolean);
    if (stopList.length >= 2) {
      const vecArr = this.backdropUniforms.u_palette.value;
      for (let i = 0; i < 8; i += 1) {
        const hex = stopList[Math.min(i, stopList.length - 1)];
        const [r, g, b] = hexToSrgbTuple(hex);
        vecArr[i].set(r, g, b);
      }
      this.backdropUniforms.u_paletteCount.value = stopList.length;
    }

    if (typeof palette.washCenter === 'number') {
      this.backdropUniforms.u_washCenter.value = palette.washCenter;
      this.glassUniforms.u_washCenter.value = palette.washCenter;
    }
    if (typeof palette.washWidth === 'number') {
      this.backdropUniforms.u_washWidth.value = palette.washWidth;
      this.glassUniforms.u_washWidth.value = palette.washWidth;
    }
    if (typeof palette.washStrength === 'number') {
      this.backdropUniforms.u_washStrength.value = palette.washStrength;
      this.glassUniforms.u_washStrength.value = palette.washStrength;
    }
    if (typeof palette.topAccentStrength === 'number') {
      this.backdropUniforms.u_topAccentStrength.value = palette.topAccentStrength;
    }
    if (typeof palette.phaseOffset === 'number') {
      this.backdropUniforms.u_phaseOffset.value = palette.phaseOffset;
      this.glassUniforms.u_phaseOffset.value = palette.phaseOffset;
    }

    if (forceRender) {
      this.render(true);
    }
  }

  /**
   * Apply a full set of live optical glass and wave-highlight controls.
   * @param {import('./bannerMath.ts').GlassSettings} settings
   * @param {boolean} [forceRender=true]
   */
  setGlassSettings(settings, forceRender = true) {
    const angleRad = degreesToRadians(settings.angleDeg);
    const freq = fluteCountToFreq(settings.fluteCount, SHARED_GEOMETRY.aspectRatio, angleRad);

    this.backdropUniforms.u_waveWhite.value = settings.waveWhite;

    const glassPat = GLASS_PATTERN_BY_ID[settings.glassPattern];
    const glassTyp = GLASS_TYPE_BY_ID[settings.glassType];
    this.glassUniforms.u_glassPattern.value = glassPat ? glassPat.index : 0;
    this.glassUniforms.u_glassType.value = glassTyp ? glassTyp.index : 0;
    this.glassUniforms.u_patternShape.value = settings.patternShape ?? 1.0;

    this.glassUniforms.u_refraction.value = settings.refraction;
    this.glassUniforms.u_ribCurve.value = settings.ribCurve;
    this.glassUniforms.u_divisionStrength.value = settings.divisionStrength;
    this.glassUniforms.u_freq.value = freq;
    this.glassUniforms.u_angle.value = angleRad;
    this.glassUniforms.u_curvature.value = settings.curvature;
    this.glassUniforms.u_highlightStrength.value = settings.highlightStrength;
    this.glassUniforms.u_frost.value = settings.frost;

    if (forceRender) {
      this.render(true);
    }
  }

  /**
   * Enable or disable the liquid-glass perimeter bezel lens around the Preview UI Card.
   * @param {boolean} enabled
   * @param {boolean} [forceRender=true]
   */
  setCardLens(enabled, forceRender = true) {
    this.glassUniforms.u_cardLens.value = enabled ? 1.0 : 0.0;
    if (forceRender) {
      this.render(true);
    }
  }

  /**
   * Set exact backdrop animation time in seconds and execute the two-pass render if visible.
   * Note: Pass 2 glass splines remain stationary while Pass 1 color waves flow underneath.
   * @param {number} seconds
   * @param {boolean} [forceRender=false]
   */
  setTime(seconds, forceRender = false) {
    this.time = seconds;
    this.backdropUniforms.u_time.value = seconds;
    this.render(forceRender);
  }

  render(force = false) {
    if (this.isDisposed || this.contextLost) return;
    if (!force && !this.isVisible) return;

    // Pass 1: Render unbroken continuous animated color waves into offscreen texture
    this.renderer.setRenderTarget(this.backdropTarget);
    this.renderer.render(this.backdropScene, this.camera);

    // Pass 2: Overlay fixed curved glass splines (or pass-through when Glass Overlay is OFF)
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.glassScene, this.camera);
  }

  getGLContext() {
    return this.renderer.getContext();
  }

  /**
   * Capture a compact JPEG preview thumbnail of the current two-pass WebGL render.
   * Allows displaying unlimited Saved Designs without allocating extra WebGL contexts.
   * @param {number} [maxWidth=720]
   * @returns {string | null}
   */
  captureSnapshot(maxWidth = 720) {
    if (this.isDisposed || this.contextLost) return null;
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
      return offscreen.toDataURL('image/jpeg', 0.86);
    } catch {
      return null;
    }
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    this.canvas?.removeEventListener('webglcontextlost', this.handleContextLost);
    this.canvas?.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.backdropTarget.dispose();
    this.geometry.dispose();
    this.backdropMaterial.dispose();
    this.glassMaterial.dispose();
    this.renderer.dispose();
    if (this.canvas.parentNode === this.containerEl) {
      this.containerEl.removeChild(this.canvas);
    }
  }
}
