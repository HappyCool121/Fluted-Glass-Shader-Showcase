import './styles.css';
import { FlutedBanner, detectSoftwareWebGL } from './FlutedBanner.js';
import { PATTERNS, PATTERN_BY_ID, THEMES, THEME_BY_ID } from './themes.js';
import {
  DEFAULT_GLASS_SETTINGS,
  DEFAULT_PATTERN_ID,
  MAX_PALETTE_COLORS,
  MIN_PALETTE_COLORS,
  PATTERN_CONTROL_SPECS,
  clampGlassSettings,
  clampPatternParams,
  clampRefraction,
  clampSpeed,
  createInitialPatternParamsMap,
  deriveMultiColorPalette,
  formatAngleLabel,
  formatFluteCountLabel,
  formatMultiplierLabel,
  formatPatternParamValue,
  formatRefractionLabel,
  formatSpeedLabel,
  generateHarmoniousPalette,
  getDefaultPatternParams,
  normalizePatternId,
  parseHexColorInput,
  parseShowcaseQuery,
  serializePatternParams,
  suggestNextPaletteColor,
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

  // Studio UI refs
  const studioSectionEl = document.getElementById('studio-section');
  const studioBannerFrame = document.getElementById('studio-banner-frame');
  const studioStatusBadge = document.getElementById('studio-status-badge');
  const studioCardPattern = document.getElementById('studio-card-pattern');
  const studioCardPreset = document.getElementById('studio-card-preset');
  const studioRandomizeBtn = document.getElementById('studio-randomize');
  const studioResetPatternBtn = document.getElementById('studio-reset-pattern');
  const studioResetPresetBtn = document.getElementById('studio-reset-preset');
  const studioCopyPaletteBtn = document.getElementById('studio-copy-palette');
  const studioApplyAllInput = document.getElementById('studio-apply-all');
  const studioColorsListEl = document.getElementById('studio-colors-list');
  const presetPillBtns = Array.from(document.querySelectorAll('[data-studio-preset]'));
  const patternPillBtns = Array.from(document.querySelectorAll('[data-studio-pattern]'));
  const loadPresetBtns = Array.from(document.querySelectorAll('[data-load-preset]'));

  const patternParamControls = [0, 1, 2, 3].map((idx) => ({
    label: document.getElementById(`pattern-param-${idx}-label`),
    output: document.getElementById(`pattern-param-${idx}-value`),
    input: document.getElementById(`pattern-param-${idx}`),
  }));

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

  function presetToStudioPalette(theme) {
    return {
      ...theme,
      colors: [theme.colorLeft, theme.colorMid, theme.colorAccent],
    };
  }

  let studioPresetId = query.preset && THEME_BY_ID[query.preset] ? query.preset : THEMES[0].id;
  let studioPalette = presetToStudioPalette(THEME_BY_ID[studioPresetId]);
  let isCustomPalette = false;
  let studioPatternId = normalizePatternId(query.pattern, DEFAULT_PATTERN_ID) || DEFAULT_PATTERN_ID;
  let patternParamsByPattern = createInitialPatternParamsMap();
  let applyPatternToAll = false;
  let renderedColorCount = -1;

  // Instantiate Studio + 8 Preset WebGL two-pass fluted glass banners
  const banners = [];
  const galleryBanners = [];
  let studioBanner = null;
  const hosts = document.querySelectorAll('[data-canvas-host]');

  for (const host of hosts) {
    const hostId = host.getAttribute('data-canvas-host');
    if (hostId === 'studio') {
      try {
        studioBanner = new FlutedBanner(host, { ...studioPalette, id: 'studio', name: 'Studio' });
        banners.push(studioBanner);
      } catch (err) {
        console.warn('WebGL init failed for studio:', err);
      }
      continue;
    }

    const theme = THEME_BY_ID[hostId];
    if (!theme) continue;
    try {
      const banner = new FlutedBanner(host, theme);
      banners.push(banner);
      galleryBanners.push(banner);
    } catch (err) {
      // Static CSS gradient fallback remains visible behind the host if WebGL fails
      console.warn(`WebGL init failed for ${hostId}:`, err);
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
  let copyPaletteTimer = 0;
  let lastTimestamp = performance.now();

  function buildColorChip({ label, hex, idPrefix, canRemove, removeIndex, isHighlight, onLiveColor }) {
    const chip = document.createElement('div');
    chip.className = isHighlight ? 'color-picker-chip color-picker-chip--highlight' : 'color-picker-chip';
    if (typeof removeIndex === 'number') {
      chip.dataset.colorIndex = String(removeIndex);
    }

    const picker = document.createElement('input');
    picker.type = 'color';
    picker.id = `${idPrefix}-picker`;
    picker.className = 'color-input';
    picker.value = hex.toLowerCase();
    picker.setAttribute('aria-label', `${label} color picker`);

    const meta = document.createElement('div');
    meta.className = 'color-chip-meta';

    const nameEl = document.createElement('span');
    nameEl.className = 'color-chip-name';
    nameEl.textContent = label;

    const hexInput = document.createElement('input');
    hexInput.type = 'text';
    hexInput.id = `${idPrefix}-hex`;
    hexInput.className = 'color-hex-input';
    hexInput.value = hex.toUpperCase();
    hexInput.maxLength = 7;
    hexInput.spellcheck = false;
    hexInput.autocomplete = 'off';
    hexInput.setAttribute('aria-label', `${label} hex code`);

    picker.addEventListener('input', (event) => {
      const normalized = parseHexColorInput(event.target.value, true);
      if (!normalized) return;
      hexInput.classList.remove('is-invalid');
      hexInput.value = normalized;
      onLiveColor(normalized);
    });

    hexInput.addEventListener('input', (event) => {
      const raw = event.target.value;
      const parsed6 = parseHexColorInput(raw, false);
      if (parsed6) {
        hexInput.classList.remove('is-invalid');
        picker.value = parsed6.toLowerCase();
        onLiveColor(parsed6);
      } else {
        const cleaned = raw.trim().replace(/^#/, '');
        const partialOk = cleaned.length <= 6 && /^[0-9a-fA-F]*$/.test(cleaned);
        hexInput.classList.toggle('is-invalid', !partialOk);
      }
    });

    const commitHex = () => {
      const parsed = parseHexColorInput(hexInput.value, true);
      hexInput.classList.remove('is-invalid');
      if (parsed) {
        hexInput.value = parsed;
        picker.value = parsed.toLowerCase();
        onLiveColor(parsed);
      } else {
        const currentHex = isHighlight
          ? studioPalette.colorHighlight
          : studioPalette.colors[removeIndex] || '#7B64FA';
        hexInput.value = String(currentHex).toUpperCase();
      }
    };

    hexInput.addEventListener('blur', commitHex);
    hexInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commitHex();
        hexInput.blur();
      }
    });

    meta.appendChild(nameEl);
    meta.appendChild(hexInput);
    chip.appendChild(picker);
    chip.appendChild(meta);

    if (canRemove && typeof removeIndex === 'number') {
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'color-remove-btn';
      removeBtn.dataset.removeColor = String(removeIndex);
      removeBtn.setAttribute('aria-label', `Remove ${label}`);
      removeBtn.title = `Remove ${label}`;
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        if (studioPalette.colors.length <= MIN_PALETTE_COLORS) return;
        const nextColors = studioPalette.colors.filter((_, idx) => idx !== removeIndex);
        updateStudioMultiColors(nextColors, studioPalette.colorHighlight);
      });
      chip.appendChild(removeBtn);
    }

    return chip;
  }

  function syncStudioColorChips() {
    if (!studioColorsListEl) return;
    const colors = studioPalette.colors;
    const highlight = String(studioPalette.colorHighlight || '#FAFEFF').toUpperCase();

    if (renderedColorCount !== colors.length) {
      studioColorsListEl.innerHTML = '';
      const canRemove = colors.length > MIN_PALETTE_COLORS;

      colors.forEach((hex, idx) => {
        const chip = buildColorChip({
          label: `Color ${idx + 1}`,
          hex,
          idPrefix: `studio-color-${idx}`,
          canRemove,
          removeIndex: idx,
          isHighlight: false,
          onLiveColor: (nextHex) => {
            const nextColors = [...studioPalette.colors];
            nextColors[idx] = nextHex;
            updateStudioMultiColors(nextColors, studioPalette.colorHighlight);
          },
        });
        studioColorsListEl.appendChild(chip);
      });

      const highlightChip = buildColorChip({
        label: 'Highlight',
        hex: highlight,
        idPrefix: 'studio-color-highlight',
        canRemove: false,
        removeIndex: null,
        isHighlight: true,
        onLiveColor: (nextHex) => {
          updateStudioMultiColors(studioPalette.colors, nextHex);
        },
      });
      studioColorsListEl.appendChild(highlightChip);

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.id = 'studio-add-color';
      addBtn.className = 'add-color-btn';
      addBtn.disabled = colors.length >= MAX_PALETTE_COLORS;
      addBtn.textContent = colors.length >= MAX_PALETTE_COLORS
        ? `Max Colors (${MAX_PALETTE_COLORS}/${MAX_PALETTE_COLORS})`
        : `+ Add Color (${colors.length}/${MAX_PALETTE_COLORS})`;
      addBtn.addEventListener('click', () => {
        if (studioPalette.colors.length >= MAX_PALETTE_COLORS) return;
        const nextStop = suggestNextPaletteColor(studioPalette.colors);
        updateStudioMultiColors([...studioPalette.colors, nextStop], studioPalette.colorHighlight);
      });
      studioColorsListEl.appendChild(addBtn);

      renderedColorCount = colors.length;
      return;
    }

    // In-place sync preserves active text-input cursor/focus while dragging or typing
    colors.forEach((hex, idx) => {
      const upper = String(hex).toUpperCase();
      const picker = document.getElementById(`studio-color-${idx}-picker`);
      const hexInput = document.getElementById(`studio-color-${idx}-hex`);
      if (picker && document.activeElement !== picker) {
        picker.value = upper.toLowerCase();
      }
      if (hexInput && document.activeElement !== hexInput) {
        hexInput.value = upper;
        hexInput.classList.remove('is-invalid');
      }
    });

    const hlPicker = document.getElementById('studio-color-highlight-picker');
    const hlHex = document.getElementById('studio-color-highlight-hex');
    if (hlPicker && document.activeElement !== hlPicker) {
      hlPicker.value = highlight.toLowerCase();
    }
    if (hlHex && document.activeElement !== hlHex) {
      hlHex.value = highlight;
      hlHex.classList.remove('is-invalid');
    }
  }

  function syncStudioUI() {
    const presetTheme = THEME_BY_ID[studioPresetId] || THEMES[0];
    const patternInfo = PATTERN_BY_ID[studioPatternId] || PATTERNS[0];

    if (studioStatusBadge) {
      studioStatusBadge.textContent = isCustomPalette
        ? `Custom (${studioPalette.colors.length} colors)`
        : `Preset: ${presetTheme.name}`;
    }

    if (studioCardPattern) {
      studioCardPattern.textContent = patternInfo.name;
    }
    if (studioCardPreset) {
      studioCardPreset.textContent = isCustomPalette
        ? `Custom · ${studioPalette.colors.length} stops`
        : presetTheme.name;
    }

    for (const btn of presetPillBtns) {
      const id = btn.getAttribute('data-studio-preset');
      btn.setAttribute('aria-pressed', String(!isCustomPalette && id === studioPresetId));
    }

    for (const btn of patternPillBtns) {
      const id = btn.getAttribute('data-studio-pattern');
      btn.setAttribute('aria-pressed', String(id === studioPatternId));
    }

    if (studioApplyAllInput) {
      studioApplyAllInput.checked = applyPatternToAll;
    }

    const activeSpecs = PATTERN_CONTROL_SPECS[studioPatternId] || PATTERN_CONTROL_SPECS[DEFAULT_PATTERN_ID];
    const activeParams = patternParamsByPattern[studioPatternId];
    for (let i = 0; i < 4; i += 1) {
      const ctrl = patternParamControls[i];
      const spec = activeSpecs[i];
      const val = activeParams[i];
      if (ctrl.label) {
        ctrl.label.textContent = spec.label;
      }
      if (ctrl.input) {
        ctrl.input.min = String(spec.min);
        ctrl.input.max = String(spec.max);
        ctrl.input.step = String(spec.step);
        ctrl.input.value = String(val);
        ctrl.input.setAttribute('aria-label', `${patternInfo.name} ${spec.label}`);
      }
      if (ctrl.output) {
        ctrl.output.textContent = formatPatternParamValue(spec, val);
      }
    }

    syncStudioColorChips();

    if (studioBannerFrame) {
      const stops = studioPalette.colors
        .map((c, idx) => {
          const pct = studioPalette.colors.length <= 1
            ? 0
            : Math.round((idx / (studioPalette.colors.length - 1)) * 100);
          return `${c} ${pct}%`;
        })
        .join(', ');
      studioBannerFrame.style.background = `linear-gradient(117deg, ${stops})`;
    }
  }

  function applyStudioState(force = true) {
    const patternInfo = PATTERN_BY_ID[studioPatternId] || PATTERNS[0];
    const activeParams = patternParamsByPattern[studioPatternId];
    if (studioBanner) {
      studioBanner.setPalette(studioPalette, false);
      studioBanner.setPattern(patternInfo.index, false);
      studioBanner.setPatternParams(activeParams, false);
      if (force) {
        studioBanner.render(true);
      }
    }

    const galleryPatternIdx = applyPatternToAll ? patternInfo.index : 0;
    const galleryParams = applyPatternToAll
      ? activeParams
      : getDefaultPatternParams(DEFAULT_PATTERN_ID);
    for (const banner of galleryBanners) {
      banner.setPattern(galleryPatternIdx, false);
      banner.setPatternParams(galleryParams, false);
      if (force) {
        banner.render(true);
      }
    }
  }

  function selectStudioPreset(presetId, scrollToStudio = false) {
    const theme = THEME_BY_ID[presetId];
    if (!theme) return;
    studioPresetId = theme.id;
    studioPalette = presetToStudioPalette(theme);
    isCustomPalette = false;
    syncStudioUI();
    applyStudioState(true);
    if (scrollToStudio) {
      studioSectionEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function selectStudioPattern(patternId) {
    const normalized = normalizePatternId(patternId, DEFAULT_PATTERN_ID) || DEFAULT_PATTERN_ID;
    studioPatternId = normalized;
    syncStudioUI();
    applyStudioState(true);
  }

  function updateStudioMultiColors(nextColors, nextHighlight = studioPalette.colorHighlight) {
    const derived = deriveMultiColorPalette(nextColors, nextHighlight);
    studioPalette = {
      ...studioPalette,
      ...derived,
    };
    isCustomPalette = true;
    syncStudioUI();
    applyStudioState(true);
  }

  function syncToolbarUI() {
    if (showcaseEl) {
      showcaseEl.dataset.playing = String(isPlaying);
      showcaseEl.dataset.speed = speed.toFixed(2);
      showcaseEl.dataset.refraction = glassSettings.refraction.toFixed(2);
      showcaseEl.dataset.glassOverlay = String(glassEnabled);
      showcaseEl.dataset.previewCards = String(showPreviewCards);
      showcaseEl.dataset.shaderTime = simTime.toFixed(3);
      showcaseEl.dataset.pattern = studioPatternId;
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

  // Global controls wiring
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
    const payload = JSON.stringify(
      {
        glass: glassSettings,
        studio: {
          preset: isCustomPalette ? null : studioPresetId,
          pattern: studioPatternId,
          patternParams: serializePatternParams(
            studioPatternId,
            patternParamsByPattern[studioPatternId],
          ),
          colors: studioPalette.colors,
          highlight: studioPalette.colorHighlight,
        },
      },
      null,
      2,
    );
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
      console.info('Showcase settings:', payload);
    }
  });

  // Studio controls wiring
  for (const btn of presetPillBtns) {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-studio-preset');
      if (id) selectStudioPreset(id, false);
    });
  }

  for (const btn of loadPresetBtns) {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-load-preset');
      if (id) selectStudioPreset(id, true);
    });
  }

  for (const btn of patternPillBtns) {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-studio-pattern');
      if (id) selectStudioPattern(id);
    });
  }

  studioApplyAllInput?.addEventListener('change', (event) => {
    applyPatternToAll = Boolean(event.target.checked);
    syncStudioUI();
    applyStudioState(true);
  });

  for (let i = 0; i < patternParamControls.length; i += 1) {
    patternParamControls[i].input?.addEventListener('input', (event) => {
      const next = [...patternParamsByPattern[studioPatternId]];
      next[i] = parseFloat(event.target.value);
      patternParamsByPattern[studioPatternId] = clampPatternParams(studioPatternId, next);
      syncStudioUI();
      applyStudioState(true);
    });
  }

  studioResetPatternBtn?.addEventListener('click', () => {
    patternParamsByPattern[studioPatternId] = getDefaultPatternParams(studioPatternId);
    syncStudioUI();
    applyStudioState(true);
  });

  studioRandomizeBtn?.addEventListener('click', () => {
    const generated = generateHarmoniousPalette(undefined, studioPalette.colors.length);
    studioPalette = {
      ...studioPalette,
      ...generated,
    };
    isCustomPalette = true;
    syncStudioUI();
    applyStudioState(true);
  });

  studioResetPresetBtn?.addEventListener('click', () => {
    selectStudioPreset(studioPresetId, false);
  });

  studioCopyPaletteBtn?.addEventListener('click', async () => {
    const payload = JSON.stringify(
      {
        preset: isCustomPalette ? 'custom' : studioPresetId,
        pattern: studioPatternId,
        patternParams: serializePatternParams(
          studioPatternId,
          patternParamsByPattern[studioPatternId],
        ),
        colors: studioPalette.colors,
        highlight: studioPalette.colorHighlight,
      },
      null,
      2,
    );
    try {
      await navigator.clipboard?.writeText(payload);
      if (studioCopyPaletteBtn) {
        studioCopyPaletteBtn.textContent = 'Copied!';
        window.clearTimeout(copyPaletteTimer);
        copyPaletteTimer = window.setTimeout(() => {
          studioCopyPaletteBtn.textContent = 'Copy Palette';
        }, 1600);
      }
    } catch {
      console.info('Studio palette:', payload);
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
    patterns: PATTERNS.map((p) => p.id),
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
    setStudioPreset(presetId) {
      selectStudioPreset(presetId, false);
    },
    setStudioPattern(patternId, applyAll = applyPatternToAll) {
      applyPatternToAll = Boolean(applyAll);
      selectStudioPattern(patternId);
    },
    setStudioColors(colors, highlight) {
      if (Array.isArray(colors)) {
        updateStudioMultiColors(colors, highlight ?? studioPalette.colorHighlight);
      } else if (colors && typeof colors === 'object') {
        updateStudioMultiColors(
          [
            colors.colorLeft ?? studioPalette.colors[0],
            colors.colorMid ?? studioPalette.colors[1],
            colors.colorAccent ?? studioPalette.colors[2] ?? studioPalette.colorAccent,
          ],
          colors.colorHighlight ?? studioPalette.colorHighlight,
        );
      }
    },
    setStudioPatternParams(params) {
      patternParamsByPattern[studioPatternId] = clampPatternParams(studioPatternId, params);
      syncStudioUI();
      applyStudioState(true);
    },
    getPatternParams() {
      return serializePatternParams(studioPatternId, patternParamsByPattern[studioPatternId]);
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
        studioPresetId,
        studioPatternId,
        patternParams: serializePatternParams(
          studioPatternId,
          patternParamsByPattern[studioPatternId],
        ),
        isCustomPalette,
        applyPatternToAll,
        bannerCount: banners.length,
        isSoftwareGl,
      };
    },
  };

  // Initial synchronous render & optional continuous loop
  syncToolbarUI();
  syncStudioUI();
  applyOptics(false);
  applyStudioState(false);
  renderAll(simTime, true);
  if (isPlaying) {
    startLoop();
  }

  window.addEventListener('beforeunload', () => {
    cancelScheduledLoop();
    window.clearTimeout(copyResetTimer);
    window.clearTimeout(copyPaletteTimer);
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
