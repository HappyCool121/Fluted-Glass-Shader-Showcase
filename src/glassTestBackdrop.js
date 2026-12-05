import * as THREE from 'three';

/**
 * Generates a high-contrast neutral architectural typography & calibration grid
 * texture (`THREE.CanvasTexture`) used as the Pass 1 backdrop for the Studio's
 * middle "Glass Optics" banner.
 *
 * Because the real Pass 2 GLSL glass shader refracts this texture directly,
 * users can unmistakably read rib curvature, convex vs. concave inversion,
 * faceted prism cuts, chromatic RGB edge dispersion, and directional frost blur.
 */
export class GlassTestBackdrop {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 360;
    this.ctx = this.canvas.getContext('2d');

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.MirroredRepeatWrapping;
    this.texture.wrapT = THREE.MirroredRepeatWrapping;
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.lastKey = '';
  }

  /**
   * Redraw the optical test card only when dimensions or labels change.
   *
   * @param {object} opts
   * @param {number} opts.width
   * @param {number} opts.height
   * @param {string} opts.glassTypeName
   * @param {string} opts.glassPatternName
   * @param {number} opts.fluteCount
   * @param {number} opts.angleDeg
   * @param {number} opts.refraction
   */
  update({
    width,
    height,
    glassTypeName = 'Reeded Convex',
    glassPatternName = 'C-Curve',
    fluteCount = 12,
    angleDeg = 26.5,
    refraction = 1.6,
  }) {
    const w = Math.max(320, Math.min(1600, Math.round(width || 1024)));
    const h = Math.max(120, Math.min(800, Math.round(height || 360)));
    const key = `${w}x${h}|${glassTypeName}|${glassPatternName}|${Math.round(fluteCount)}|${angleDeg.toFixed(1)}|${refraction.toFixed(2)}`;
    if (key === this.lastKey) {
      return this.texture;
    }
    this.lastKey = key;

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const ctx = this.ctx;
    if (!ctx) return this.texture;

    // 1. Clean architectural alabaster paper ground with gentle tonal depth
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#EEF1F6');
    bgGrad.addColorStop(0.5, '#F8F9FC');
    bgGrad.addColorStop(1, '#E7ECF4');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Precision optical calibration grid (reveals rib bending & magnification immediately)
    const step = Math.max(20, Math.round(h / 7));
    ctx.strokeStyle = 'rgba(20, 24, 36, 0.10)';
    ctx.lineWidth = Math.max(1, h / 260);
    ctx.beginPath();
    for (let x = step * 0.5; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = step * 0.5; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Bold horizontal optical baseline & upper/lower reference rules
    ctx.strokeStyle = 'rgba(20, 24, 36, 0.24)';
    ctx.lineWidth = Math.max(1.5, h / 160);
    ctx.beginPath();
    ctx.moveTo(w * 0.05, h * 0.18);
    ctx.lineTo(w * 0.95, h * 0.18);
    ctx.moveTo(w * 0.05, h * 0.82);
    ctx.lineTo(w * 0.95, h * 0.82);
    ctx.stroke();

    // 3. Flanking high-contrast optical targets (circles + crisp stripe bars)
    const targetR = Math.min(h * 0.22, w * 0.065);
    const leftX = w * 0.115;
    const rightX = w * 0.885;
    const midY = h * 0.5;

    // Left concentric calibration ring
    ctx.strokeStyle = '#151924';
    ctx.lineWidth = Math.max(2, h / 88);
    ctx.beginPath();
    ctx.arc(leftX, midY, targetR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(leftX, midY, targetR * 0.52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#151924';
    ctx.beginPath();
    ctx.arc(leftX, midY, targetR * 0.18, 0, Math.PI * 2);
    ctx.fill();

    // Right high-contrast vertical & horizontal optical resolution bars
    const barW = Math.max(4, targetR * 0.22);
    const barH = targetR * 1.85;
    ctx.fillStyle = '#151924';
    for (let i = -2; i <= 2; i += 1) {
      const bx = rightX + i * barW * 1.9 - barW * 0.5;
      ctx.fillRect(bx, midY - barH * 0.5, barW, barH);
    }

    // 4. Center high-contrast editorial typography (glass type + pattern readout)
    const titleSize = Math.round(Math.min(h * 0.30, w * 0.072));
    const subSize = Math.round(Math.max(12, Math.min(h * 0.095, w * 0.022)));
    const kickerSize = Math.round(Math.max(10, Math.min(h * 0.075, w * 0.017)));

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Top kicker
    ctx.fillStyle = '#475063';
    ctx.font = `600 ${kickerSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText('OPTICAL GLASS PROFILE · IOR 1.52', w * 0.5, h * 0.27);

    // Bold primary Glass Type display wordmark
    ctx.fillStyle = '#0F131C';
    ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.fillText(glassTypeName.toUpperCase(), w * 0.5, h * 0.51);

    // Bottom spec readout
    const specLine = `${glassPatternName.toUpperCase()}  ·  ${Math.round(fluteCount)} RIBS  ·  ${angleDeg.toFixed(1)}°  ·  REFR ${refraction.toFixed(2)}×`;
    ctx.fillStyle = '#2B3242';
    ctx.font = `600 ${subSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillText(specLine, w * 0.5, h * 0.74);

    this.texture.needsUpdate = true;
    return this.texture;
  }

  dispose() {
    this.texture.dispose();
  }
}
