import './styles.css';
import { FlutedBanner, detectSoftwareWebGL } from './FlutedBanner.js';
import { THEMES, THEME_BY_ID } from './themes.js';
import {
  DEFAULT_GLASS_SETTINGS,
  clampGlassSettings,
  clampRefraction,
  clampSpeed,
  formatAngleLabel,
  formatFluteCountLabel,
  formatMultiplierLabel,
  formatRefractionLabel,
  formatSpeedLabel,
  parseShowcaseQuery,
} from './bannerMath.ts';

function initShowcase() {
  const showcaseEl = document.getElementById('showcase');
  const togglePlayBtn = document.getElementById('toggle-play');
  const togglePlayLabel = document.getElementById('toggle-play-label');
  const iconPause = document.getElementById('icon-pause');
  const iconPlay = document.getElementById('icon-play');
  const speedSlider = document.getElementById('speed-slider');
  const speedValue = document.getElementById('speed-value');
  const refractionControl = document.getElementById('refraction-control');
  const refractionSlider = document.getElementById('refraction-slider');
  const refractionValue = document.getElementById('refraction-value');
  const toggleGlassBtn = document.getElementById('toggle-glass');
  const toggleControlsBtn = document.getElementById('toggle-controls');
  const glassDrawer = document.getElementById('glass-drawer');
  const toggleCardBtn = document.getElementById('toggle-card');
  const resetGlassBtn = document.getElementById('reset-glass');
  const copyGlassBtn = document.getElementById('copy-glass');

  const drawerSliders = {
    ribCurve: {
      input: document.getElementById('rib-curve-slider'),
      output: document.getElementById('rib-curve-value'),
      format: formatMultiplierLabel,
      glassOnly: true,
    },
    divisionStrength: {
      input: document.getElementById('divisions-slider'),
      output: document.getElementById('divisions-value'),
      format: formatMultiplierLabel,
      glassOnly: true,
    },
    fluteCount: {
      input: document.getElementById('flutes-slider'),
      output: document.getElementById('flutes-value'),
      format: formatFluteCountLabel,
      glassOnly: true,
    },
    angleDeg: {
      input: document.getElementById('angle-slider'),
      output: document.getElementById('angle-value'),
      format: formatAngleLabel,
      glassOnly: true,
    },
    curvature: {
      input: document.getElementById('curvature-slider'),
      output: document.getElementById('curvature-value'),
      format: (v) => v.toFixed(2),
      glassOnly: true,
    },
    highlightStrength: {
      input: document.getElementById('highlights-slider'),
      output: document.getElementById('highlights-value'),
      format: formatMultiplierLabel,
      glassOnly: true,
    },
    waveWhite: {
      input: document.getElementById('wave-white-slider'),
      output: document.getElementById('wave-white-value'),
      format: formatMultiplierLabel,
      glassOnly: false,
    },
    frost: {
      input: document.getElementById('frost-slider'),
      output: document.getElementById('frost-value'),
      format: formatMultiplierLabel,
      glassOnly: true,
    },
  };

  const query = parseShowcaseQuery(window.location.search);
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isSoftwareGl = detectSoftwareWebGL();

  if (query.clean) {
    document.body.classList.add('is-clean-capture');
  }

  // Instantiate all WebGL two-pass fluted glass banners
  const banners = [];
  const hosts = document.querySelectorAll('[data-canvas-host]');

  for (const host of hosts) {
    const themeId = host.getAttribute('data-canvas-host');
    const theme = THEME_BY_ID[themeId];
    if (!theme) continue;
    try {
      const banner = new FlutedBanner(host, theme);
      banners.push(banner);
    } catch (err) {
      // Static CSS gradient fallback remains visible behind the host if WebGL fails
      console.warn(`WebGL init failed for ${themeId}:`, err);
    }
  }

  let isPinned = query.pinnedTime !== null;
  let simTime = isPinned ? query.pinnedTime : 0;
  let speed = clampSpeed(query.speed ?? 1);
  let glassSettings = clampGlassSettings(query.glassOverrides);
  let glassEnabled = Boolean(query.glassEnabled);
  let controlsOpen = !query.clean;
  let isPlaying = !isPinned && !reducedMotionQuery.matches;
  let showPreviewCards = Boolean(query.previewCards);

  let rafId = 0;
  let timerId = 0;
  let copyResetTimer = 0;
  let lastTimestamp = performance.now();

  function syncToolbarUI() {
    if (showcaseEl) {
      showcaseEl.dataset.playing = String(isPlaying);
      showcaseEl.dataset.speed = speed.toFixed(2);
      showcaseEl.dataset.refraction = glassSettings.refraction.toFixed(2);
      showcaseEl.dataset.glassOverlay = String(glassEnabled);
      showcaseEl.dataset.previewCards = String(showPreviewCards);
      showcaseEl.dataset.shaderTime = simTime.toFixed(3);
    }

    if (togglePlayBtn && togglePlayLabel && iconPause && iconPlay) {
      togglePlayBtn.setAttribute('aria-pressed', String(!isPlaying));
      togglePlayBtn.setAttribute(
        'aria-label',
        isPlaying ? 'Pause banner animation' : 'Play banner animation',
      );
      togglePlayLabel.textContent = isPlaying ? 'Pause' : 'Play';
      iconPause.classList.toggle('is-hidden', !isPlaying);
      iconPlay.classList.toggle('is-hidden', isPlaying);
    }

    if (speedSlider && speedValue) {
      speedSlider.value = String(speed);
      speedValue.textContent = formatSpeedLabel(speed);
    }

    if (refractionSlider && refractionValue) {
      refractionSlider.value = String(glassSettings.refraction);
      refractionSlider.disabled = !glassEnabled;
      refractionValue.textContent = formatRefractionLabel(glassSettings.refraction);
      refractionControl?.classList.toggle('is-muted', !glassEnabled);
    }

    for (const [key, control] of Object.entries(drawerSliders)) {
      const val = glassSettings[key];
      if (control.input) {
        control.input.value = String(val);
        control.input.disabled = control.glassOnly && !glassEnabled;
        control.input.closest('.drawer-control')?.classList.toggle(
          'is-muted',
          control.glassOnly && !glassEnabled,
        );
      }
      if (control.output) {
        control.output.textContent = control.format(val);
      }
    }

    if (toggleGlassBtn) {
      toggleGlassBtn.setAttribute('aria-pressed', String(glassEnabled));
      toggleGlassBtn.setAttribute(
        'aria-label',
        glassEnabled ? 'Hide fluted glass spline overlay' : 'Show fluted glass spline overlay',
      );
    }

    if (toggleControlsBtn && glassDrawer) {
      toggleControlsBtn.setAttribute('aria-expanded', String(controlsOpen));
      toggleControlsBtn.setAttribute('aria-pressed', String(controlsOpen));
      glassDrawer.hidden = !controlsOpen;
    }

    if (toggleCardBtn) {
      toggleCardBtn.setAttribute('aria-pressed', String(showPreviewCards));
    }
  }

  function applyOptics(force = true) {
    for (const banner of banners) {
      banner.setGlassEnabled(glassEnabled, false);
      banner.setGlassSettings(glassSettings, false);
      banner.setCardLens(showPreviewCards, false);
      if (force) {
        banner.render(true);
      }
    }
  }

  function renderAll(timeSec, force = false) {
    for (const banner of banners) {
      banner.setTime(timeSec, force);
    }
    if (showcaseEl) {
      showcaseEl.dataset.shaderTime = timeSec.toFixed(3);
    }
  }

  function cancelScheduledLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (timerId) {
      window.clearTimeout(timerId);
      timerId = 0;
    }
  }

  /**
   * Software-WebGL-safe frame pacing using WebGL2 fenceSync + 80ms breathing room
   * so headless Chromium / CPU rasterizers stay responsive to clicks and screenshots.
   */
  function scheduleAfterDraw(callback) {
    const activeBanner = banners.find((b) => b.isVisible && !b.isDisposed && !b.contextLost);
    const gl = activeBanner?.getGLContext();

    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!isPlaying) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          timerId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          timerId = window.setTimeout(callback, 80);
        }
      };
      timerId = window.setTimeout(poll, 5);
    } else {
      timerId = window.setTimeout(callback, 80);
    }
  }

  function tick() {
    if (!isPlaying) return;
    const now = performance.now();
    const dt = Math.min((now - lastTimestamp) / 1000, 0.1);
    lastTimestamp = now;

    simTime += dt * speed;
    renderAll(simTime, false);

    if (isSoftwareGl) {
      scheduleAfterDraw(tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  function startLoop() {
    cancelScheduledLoop();
    if (!isPlaying) return;
    lastTimestamp = performance.now();
    if (isSoftwareGl) {
      scheduleAfterDraw(tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  function updateGlassSetting(key, nextValue) {
    glassSettings = clampGlassSettings({
      ...glassSettings,
      [key]: nextValue,
    });
    syncToolbarUI();
    applyOptics(true);
  }

  // Controls wiring
  togglePlayBtn?.addEventListener('click', () => {
    isPinned = false;
    isPlaying = !isPlaying;
    syncToolbarUI();
    if (isPlaying) {
      startLoop();
    } else {
      cancelScheduledLoop();
      renderAll(simTime, true);
    }
  });

  speedSlider?.addEventListener('input', (event) => {
    const nextVal = parseFloat(event.target.value);
    speed = clampSpeed(nextVal);
    syncToolbarUI();
  });

  refractionSlider?.addEventListener('input', (event) => {
    updateGlassSetting('refraction', parseFloat(event.target.value));
  });

  for (const [key, control] of Object.entries(drawerSliders)) {
    control.input?.addEventListener('input', (event) => {
      updateGlassSetting(key, parseFloat(event.target.value));
    });
  }

  toggleGlassBtn?.addEventListener('click', () => {
    glassEnabled = !glassEnabled;
    syncToolbarUI();
    applyOptics(true);
  });

  toggleControlsBtn?.addEventListener('click', () => {
    controlsOpen = !controlsOpen;
    syncToolbarUI();
  });

  toggleCardBtn?.addEventListener('click', () => {
    showPreviewCards = !showPreviewCards;
    syncToolbarUI();
    applyOptics(true);
  });

  resetGlassBtn?.addEventListener('click', () => {
    glassSettings = clampGlassSettings(DEFAULT_GLASS_SETTINGS);
    syncToolbarUI();
    applyOptics(true);
  });

  copyGlassBtn?.addEventListener('click', async () => {
    const payload = JSON.stringify(glassSettings, null, 2);
    try {
      await navigator.clipboard?.writeText(payload);
      if (copyGlassBtn) {
        copyGlassBtn.textContent = 'Copied!';
        window.clearTimeout(copyResetTimer);
        copyResetTimer = window.setTimeout(() => {
          copyGlassBtn.textContent = 'Copy Settings';
        }, 1600);
      }
    } catch {
      console.info('Glass settings:', payload);
    }
  });

  // Pause automatically if user toggles OS reduced-motion preference
  const handleReducedMotion = (event) => {
    if (event.matches && isPlaying) {
      isPlaying = false;
      cancelScheduledLoop();
      syncToolbarUI();
      renderAll(simTime, true);
    }
  };
  reducedMotionQuery.addEventListener?.('change', handleReducedMotion);

  // Expose deterministic test/inspection controller on window for scripts
  window.__flutedShowcase = {
    themes: THEMES.map((t) => t.id),
    setTime(seconds) {
      isPinned = true;
      isPlaying = false;
      cancelScheduledLoop();
      simTime = Number(seconds) || 0;
      syncToolbarUI();
      renderAll(simTime, true);
    },
    setRefraction(strength) {
      glassSettings = clampGlassSettings({
        ...glassSettings,
        refraction: clampRefraction(Number(strength)),
      });
      syncToolbarUI();
      applyOptics(true);
    },
    setGlassSettings(partial) {
      glassSettings = clampGlassSettings({ ...glassSettings, ...(partial || {}) });
      syncToolbarUI();
      applyOptics(true);
    },
    getGlassSettings() {
      return { ...glassSettings };
    },
    setGlassEnabled(enabled) {
      glassEnabled = Boolean(enabled);
      syncToolbarUI();
      applyOptics(true);
    },
    setPreviewCards(enabled) {
      showPreviewCards = Boolean(enabled);
      syncToolbarUI();
      applyOptics(true);
    },
    getState() {
      return {
        isPlaying,
        speed,
        refraction: glassSettings.refraction,
        glassSettings: { ...glassSettings },
        glassEnabled,
        controlsOpen,
        simTime,
        showPreviewCards,
        bannerCount: banners.length,
        isSoftwareGl,
      };
    },
  };

  // Initial synchronous render & optional continuous loop
  syncToolbarUI();
  applyOptics(false);
  renderAll(simTime, true);
  if (isPlaying) {
    startLoop();
  }

  window.addEventListener('beforeunload', () => {
    cancelScheduledLoop();
    window.clearTimeout(copyResetTimer);
    for (const banner of banners) {
      banner.dispose();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initShowcase, { once: true });
} else {
  initShowcase();
}
