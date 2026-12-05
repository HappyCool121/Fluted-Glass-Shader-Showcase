import './styles.css';
import {
  FlutedBanner,
  detectSoftwareWebGL,
  disposeSharedFlutedEngine,
  getSharedFlutedEngine,
} from './FlutedBanner.js';
import {
  GLASS_PATTERN_BY_ID,
  GLASS_TYPE_BY_ID,
  PATTERNS,
  PATTERN_BY_ID,
  SHOWCASE_THEMES,
  THEMES,
  THEME_BY_ID,
} from './themes.js';
import {
  DEFAULT_GLASS_SETTINGS,
  DEFAULT_PATTERN_ID,
  GLASS_PATTERN_UI_META,
  MAX_PALETTE_COLORS,
  MIN_PALETTE_COLORS,
  PATTERN_CONTROL_SPECS,
  SHOWCASE_DRIFT_RATE,
  clampGlassSettings,
  clampPatternParams,
  clampSpeed,
  createInitialPatternParamsMap,
  createPresetOverride,
  createSavedDesign,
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
  parseRouteHash,
  parseShowcaseQuery,
  reorderPaletteColors,
  resolvePresetConfig,
  sanitizePresetOverridesMap,
  sanitizeSavedDesign,
  serializePatternParams,
  suggestNextPaletteColor,
} from './bannerMath.ts';

const SAVED_DESIGNS_STORAGE_KEY = 'fluted_glass_saved_designs_v1';
const PRESET_OVERRIDES_STORAGE_KEY = 'fluted_glass_preset_overrides_v1';

function buildGradientCss(colors) {
  const stops = colors
    .map((c, idx) => {
      const pct = colors.length <= 1 ? 0 : Math.round((idx / (colors.length - 1)) * 100);
      return `${c} ${pct}%`;
    })
    .join(', ');
  return `linear-gradient(120deg, ${stops})`;
}

function loadSavedDesignsFromStorage() {
  try {
    const raw = window.localStorage?.getItem(SAVED_DESIGNS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map(sanitizeSavedDesign).filter(Boolean);
  } catch {
    return [];
  }
}

function persistSavedDesigns(list) {
  try {
    // Store lightweight live recipes (no heavy base64 JPEGs needed since Showcase renders live WebGL)
    const compact = list.map((item) => ({ ...item, thumbnailDataUrl: null }));
    window.localStorage?.setItem(SAVED_DESIGNS_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // Storage unavailable
  }
}

function loadPresetOverridesFromStorage() {
  try {
    const raw = window.localStorage?.getItem(PRESET_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    return sanitizePresetOverridesMap(JSON.parse(raw));
  } catch {
    return {};
  }
}

function persistPresetOverrides(overrides) {
  try {
    window.localStorage?.setItem(PRESET_OVERRIDES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // Storage unavailable
  }
}

function initApp() {
  // Topbar & view roots
  const brandMetaEl = document.getElementById('brand-meta');
  const studioContextSep = document.getElementById('studio-context-sep');
  const studioContextText = document.getElementById('studio-context-text');
  const topbarShowcaseActions = document.getElementById('topbar-showcase-actions');
  const topbarStudioActions = document.getElementById('topbar-studio-actions');
  const showcaseViewEl = document.getElementById('showcase-view');
  const studioViewEl = document.getElementById('studio-view');

  // Showcase DOM refs
  const savedShowcaseSectionEl = document.getElementById('saved-showcase-section');
  const savedShowcaseCountEl = document.getElementById('saved-showcase-count');
  const savedShowcaseGridEl = document.getElementById('saved-showcase-grid');
  const presetsBentoGridEl = document.getElementById('presets-bento-grid');
  const presetsShowcaseCountEl = document.getElementById('presets-showcase-count');

  // Studio header save/edit controls
  const studioSaveNameInput = document.getElementById('studio-save-name');
  const studioUpdateBtn = document.getElementById('studio-update-btn');
  const studioSaveNewBtn = document.getElementById('studio-save-new-btn');
  const studioRestorePresetBtn = document.getElementById('studio-restore-preset-btn');
  const studioDeleteDesignBtn = document.getElementById('studio-delete-design-btn');

  // Studio control tabs & cards
  const controlTabBtns = Array.from(document.querySelectorAll('[data-control-tab]'));
  const mobileStageBtns = Array.from(document.querySelectorAll('[data-mobile-stage-btn]'));
  const colorWaveCardEl = document.getElementById('controls-color-wave');
  const glassOpticsCardEl = document.getElementById('controls-glass-optics');

  // Color Wave controls
  const studioPresetPillsEl = document.getElementById('studio-preset-pills');
  const studioPaletteStatusEl = document.getElementById('studio-palette-status');
  const studioColorsListEl = document.getElementById('studio-colors-list');
  const studioRandomizeBtn = document.getElementById('studio-randomize');
  const studioCopyPaletteBtn = document.getElementById('studio-copy-palette');
  const studioResetWaveBtn = document.getElementById('studio-reset-wave');
  const studioResetPatternBtn = document.getElementById('studio-reset-pattern');
  const patternPillBtns = Array.from(document.querySelectorAll('[data-studio-pattern]'));
  const togglePlayBtn = document.getElementById('toggle-play');
  const togglePlayLabel = document.getElementById('toggle-play-label');
  const iconPause = document.getElementById('icon-pause');
  const iconPlay = document.getElementById('icon-play');
  const speedSlider = document.getElementById('speed-slider');
  const speedValue = document.getElementById('speed-value');

  // Glass Optics controls
  const glassPatternBtns = Array.from(document.querySelectorAll('[data-glass-pattern]'));
  const glassTypeBtns = Array.from(document.querySelectorAll('[data-glass-type]'));
  const patternShapeControl = document.getElementById('pattern-shape-control');
  const patternShapeLabel = document.getElementById('pattern-shape-label');
  const patternShapeSlider = document.getElementById('pattern-shape-slider');
  const patternShapeValue = document.getElementById('pattern-shape-value');
  const curvatureControl = document.getElementById('curvature-control');
  const curvatureLabel = document.getElementById('curvature-label');
  const refractionControl = document.getElementById('refraction-control');
  const refractionSlider = document.getElementById('refraction-slider');
  const refractionValue = document.getElementById('refraction-value');
  const toggleGlassBtn = document.getElementById('toggle-glass');
  const toggleCardBtn = document.getElementById('toggle-card');
  const resetGlassBtn = document.getElementById('reset-glass');
  const copyGlassBtn = document.getElementById('copy-glass');

  // Studio 3-stage output refs
  const waveHostEl = document.querySelector('[data-studio-host="wave"]');
  const glassHostEl = document.querySelector('[data-studio-host="glass"]');
  const combinedHostEl = document.querySelector('[data-studio-host="combined"]');
  const studioWaveFrame = document.getElementById('studio-wave-frame');
  const studioCombinedFrame = document.getElementById('studio-combined-frame');
  const studioPreviewCardEl = studioCombinedFrame?.querySelector('.ui-card') || null;
  const stageWaveBadge = document.getElementById('stage-wave-badge');
  const stageGlassBadge = document.getElementById('stage-glass-badge');
  const stageCombinedBadge = document.getElementById('stage-combined-badge');
  const studioCardPattern = document.getElementById('studio-card-pattern');
  const studioCardPreset = document.getElementById('studio-card-preset');
  const studioCardGlass = document.getElementById('studio-card-glass');

  // Toast refs
  const toastEl = document.getElementById('studio-toast');
  const toastMsgEl = document.getElementById('studio-toast-message');
  const toastLinkEl = document.getElementById('studio-toast-link');

  const patternParamControls = [0, 1, 2, 3].map((idx) => ({
    label: document.getElementById(`pattern-param-${idx}-label`),
    output: document.getElementById(`pattern-param-${idx}-value`),
    input: document.getElementById(`pattern-param-${idx}`),
  }));

  const slidersMap = {
    waveWhite: {
      input: document.getElementById('wave-white-slider'),
      output: document.getElementById('wave-white-value'),
      format: formatMultiplierLabel,
      glassOnly: false,
    },
    ribCurve: {
      input: document.getElementById('rib-curve-slider'),
      output: document.getElementById('rib-curve-value'),
      format: formatMultiplierLabel,
      glassOnly: false,
    },
    divisionStrength: {
      input: document.getElementById('divisions-slider'),
      output: document.getElementById('divisions-value'),
      format: formatMultiplierLabel,
      glassOnly: false,
    },
    fluteCount: {
      input: document.getElementById('flutes-slider'),
      output: document.getElementById('flutes-value'),
      format: formatFluteCountLabel,
      glassOnly: false,
    },
    angleDeg: {
      input: document.getElementById('angle-slider'),
      output: document.getElementById('angle-value'),
      format: formatAngleLabel,
      glassOnly: false,
    },
    curvature: {
      input: document.getElementById('curvature-slider'),
      output: document.getElementById('curvature-value'),
      format: (v) => v.toFixed(2),
      glassOnly: false,
    },
    highlightStrength: {
      input: document.getElementById('highlights-slider'),
      output: document.getElementById('highlights-value'),
      format: formatMultiplierLabel,
      glassOnly: false,
    },
    frost: {
      input: document.getElementById('frost-slider'),
      output: document.getElementById('frost-value'),
      format: formatMultiplierLabel,
      glassOnly: false,
    },
  };

  const query = parseShowcaseQuery(window.location.search);
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isSoftwareGl = detectSoftwareWebGL();

  // Persisted collections
  let savedDesigns = loadSavedDesignsFromStorage();
  let presetOverrides = loadPresetOverridesFromStorage();

  // Active view & banners
  let currentView = 'showcase';
  let showcaseBanners = [];
  let studioWaveBanner = null;
  let studioGlassBanner = null;
  let studioCombinedBanner = null;

  // Editing context inside Studio:
  // { mode: 'new' } | { mode: 'preset', id: string } | { mode: 'design', id: string }
  let editTarget = { mode: 'new', id: null };

  // Active Studio shader state
  const initialPreset = resolvePresetConfig(
    THEME_BY_ID[query.preset] || THEMES[0],
    presetOverrides[(THEME_BY_ID[query.preset] || THEMES[0]).id],
  );
  let studioPresetId = initialPreset.id;
  let studioPalette = {
    colorLeft: initialPreset.colorLeft,
    colorMid: initialPreset.colorMid,
    colorAccent: initialPreset.colorAccent,
    colorHighlight: initialPreset.colorHighlight,
    rightReturnColor: initialPreset.rightReturnColor,
    creviceTint: initialPreset.creviceTint,
    colors: [...initialPreset.colors],
    washCenter: initialPreset.washCenter,
    washWidth: initialPreset.washWidth,
    washStrength: initialPreset.washStrength,
    topAccentStrength: initialPreset.topAccentStrength,
    phaseOffset: initialPreset.phaseOffset,
  };
  let isCustomPalette = initialPreset.isModified;
  let studioPatternId = normalizePatternId(query.pattern, initialPreset.pattern) || DEFAULT_PATTERN_ID;
  let patternParamsByPattern = createInitialPatternParamsMap();
  patternParamsByPattern[studioPatternId] = clampPatternParams(studioPatternId, initialPreset.patternParams);
  let glassSettings = clampGlassSettings({
    ...initialPreset.glassSettings,
    ...query.glassOverrides,
  });
  let glassEnabled = Boolean(query.glassEnabled);
  let showPreviewCards = Boolean(query.previewCards);
  let studioSpeed = clampSpeed(query.speed ?? initialPreset.speed);
  let studioPlaying = query.pinnedTime === null && !reducedMotionQuery.matches;
  let activeControlTab = 'all';
  let mobileStudioStage = 'combined';

  let renderedColorCount = -1;
  let draggedColorIndex = -1;
  let isPinned = query.pinnedTime !== null;
  let simTime = isPinned ? query.pinnedTime : 0;

  let rafId = 0;
  let timerId = 0;
  let toastTimer = 0;
  let copyResetTimer = 0;
  let copyPaletteTimer = 0;
  let lastTimestamp = performance.now();

  // Populate 12 palette preset pills inside Studio's Color Wave card
  const presetPillBtns = [];
  if (studioPresetPillsEl) {
    studioPresetPillsEl.innerHTML = '';
    for (const theme of THEMES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn';
      btn.dataset.studioPreset = theme.id;
      btn.setAttribute('aria-pressed', String(theme.id === studioPresetId));

      const dots = document.createElement('span');
      dots.className = 'pill-dots';
      dots.setAttribute('aria-hidden', 'true');
      for (const hex of [theme.colorLeft, theme.colorMid, theme.colorAccent]) {
        const dot = document.createElement('span');
        dot.style.background = hex;
        dots.appendChild(dot);
      }

      btn.appendChild(dots);
      btn.appendChild(document.createTextNode(theme.name));
      btn.addEventListener('click', () => {
        applyPalettePresetInStudio(theme.id);
      });
      studioPresetPillsEl.appendChild(btn);
      presetPillBtns.push(btn);
    }
  }

  function showToast(message, showShowcaseLink = true) {
    if (!toastEl || !toastMsgEl) return;
    toastMsgEl.textContent = message;
    if (toastLinkEl) {
      toastLinkEl.hidden = !showShowcaseLink || currentView === 'showcase';
    }
    toastEl.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 3400);
  }

  // =========================================================================
  // ANIMATION LOOP (Single shared loop driving active view's visible banners)
  // =========================================================================

  function getActiveBanners() {
    if (currentView === 'showcase') {
      return showcaseBanners;
    }
    return [studioWaveBanner, studioGlassBanner, studioCombinedBanner].filter(Boolean);
  }

  function isLoopActive() {
    if (isPinned || reducedMotionQuery.matches) return false;
    if (currentView === 'showcase') return true;
    return studioPlaying;
  }

  function renderActiveView(timeSec) {
    const active = getActiveBanners();
    for (const banner of active) {
      banner.setTime(timeSec);
    }
    getSharedFlutedEngine().renderFrame(active);
    if (studioViewEl) {
      studioViewEl.dataset.shaderTime = timeSec.toFixed(3);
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

  function scheduleAfterDraw(callback) {
    const gl = getSharedFlutedEngine().getGLContext();
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (!isLoopActive()) {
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
    if (!isLoopActive()) return;
    const now = performance.now();
    const dt = Math.min((now - lastTimestamp) / 1000, 0.1);
    lastTimestamp = now;

    const rate = currentView === 'studio' ? studioSpeed : SHOWCASE_DRIFT_RATE;
    simTime += dt * rate;
    renderActiveView(simTime, false);

    if (isSoftwareGl) {
      scheduleAfterDraw(tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  function startLoop() {
    cancelScheduledLoop();
    if (!isLoopActive()) return;
    lastTimestamp = performance.now();
    if (isSoftwareGl) {
      scheduleAfterDraw(tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  }

  // =========================================================================
  // PAGE 1: MAIN SHOWCASE (Control-free Gallery + Saved Creations + Bento)
  // =========================================================================

  function disposeShowcaseBanners() {
    for (const banner of showcaseBanners) {
      banner.dispose();
    }
    showcaseBanners = [];
  }

  function createGalleryCard({
    cardClass,
    testId,
    title,
    colors,
    patternId,
    glassSettings: gs,
    isModified = false,
    onClick,
  }) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = cardClass;
    card.dataset.testid = testId;
    card.setAttribute('aria-label', `Open ${title} in Studio`);

    const host = document.createElement('div');
    host.className = 'banner-canvas-host';
    card.appendChild(host);

    const ring = document.createElement('div');
    ring.className = 'card-frame-ring';
    ring.setAttribute('aria-hidden', 'true');
    card.appendChild(ring);

    const caption = document.createElement('div');
    caption.className = 'card-caption';

    const mainInfo = document.createElement('div');
    mainInfo.className = 'card-caption-main';

    const titleRow = document.createElement('div');
    titleRow.className = 'card-caption-title-row';

    const titleEl = document.createElement('h3');
    titleEl.className = 'card-title';
    titleEl.textContent = title;
    titleRow.appendChild(titleEl);

    if (isModified) {
      const modPill = document.createElement('span');
      modPill.className = 'card-modified-dot';
      modPill.textContent = 'Edited';
      titleRow.appendChild(modPill);
    }

    const patName = PATTERN_BY_ID[patternId]?.name || patternId;
    const gPatName = GLASS_PATTERN_BY_ID[gs.glassPattern]?.name || 'C-Curve';
    const gTypName = GLASS_TYPE_BY_ID[gs.glassType]?.name || 'Reeded Convex';

    const metaEl = document.createElement('span');
    metaEl.className = 'card-meta';
    metaEl.textContent = `${patName} · ${gPatName} · ${gTypName}`;

    mainInfo.appendChild(titleRow);
    mainInfo.appendChild(metaEl);

    const rightInfo = document.createElement('div');
    rightInfo.className = 'card-caption-right';

    const swatches = document.createElement('span');
    swatches.className = 'swatch-strip';
    swatches.setAttribute('aria-hidden', 'true');
    for (const hex of colors.slice(0, 5)) {
      const dot = document.createElement('span');
      dot.className = 'swatch';
      dot.style.background = hex;
      swatches.appendChild(dot);
    }

    const cta = document.createElement('span');
    cta.className = 'card-hover-cta';
    cta.setAttribute('aria-hidden', 'true');
    cta.textContent = 'Edit →';

    rightInfo.appendChild(swatches);
    rightInfo.appendChild(cta);

    caption.appendChild(mainInfo);
    caption.appendChild(rightInfo);
    card.appendChild(caption);

    card.addEventListener('click', onClick);
    return { card, host };
  }

  function mountShowcaseView() {
    disposeShowcaseBanners();

    // 1. Saved Creations section (appears above curated presets when non-empty)
    if (savedShowcaseSectionEl && savedShowcaseGridEl && savedShowcaseCountEl) {
      savedShowcaseGridEl.innerHTML = '';
      if (savedDesigns.length === 0) {
        savedShowcaseSectionEl.hidden = true;
      } else {
        savedShowcaseSectionEl.hidden = false;
        savedShowcaseCountEl.textContent = String(savedDesigns.length);
        savedShowcaseGridEl.classList.toggle('is-single', savedDesigns.length === 1);
        savedShowcaseGridEl.classList.toggle(
          'is-odd',
          savedDesigns.length >= 3 && savedDesigns.length % 2 === 1,
        );

        for (const design of savedDesigns) {
          const derived = deriveMultiColorPalette(design.colors, design.highlight);
          const { card, host } = createGalleryCard({
            cardClass: 'saved-card',
            testId: `saved-${design.id}`,
            title: design.name,
            colors: derived.colors,
            patternId: design.pattern,
            glassSettings: design.glassSettings,
            onClick: () => {
              window.location.hash = `#/studio?editDesign=${encodeURIComponent(design.id)}`;
            },
          });
          savedShowcaseGridEl.appendChild(card);

          try {
            const banner = new FlutedBanner(host, derived, {
              renderMode: 'combined',
              aspectAwareFlutes: true,
              speedMultiplier: design.speed ?? 1.0,
              cornerRadiusPx: 22,
              backdropScale: 1.0,
            });
            const patInfo = PATTERN_BY_ID[design.pattern] || PATTERNS[0];
            banner.setPattern(patInfo.index);
            banner.setPatternParams(design.patternParams);
            banner.setGlassSettings(design.glassSettings);
            showcaseBanners.push(banner);
          } catch (err) {
            console.warn(`WebGL init failed for saved design ${design.id}:`, err);
          }
        }
      }
    }

    // 2. 8 Curated Showcase Presets (two mirrored 4-item editorial bento blocks)
    if (presetsBentoGridEl) {
      presetsBentoGridEl.innerHTML = '';
      if (presetsShowcaseCountEl) {
        presetsShowcaseCountEl.textContent = String(SHOWCASE_THEMES.length);
      }

      for (const baseTheme of SHOWCASE_THEMES) {
        const resolved = resolvePresetConfig(baseTheme, presetOverrides[baseTheme.id]);
        const layoutClass = `bento-card bento-card--${resolved.layout}`;
        const { card, host } = createGalleryCard({
          cardClass: layoutClass,
          testId: `banner-${resolved.id}`,
          title: resolved.name,
          colors: resolved.colors,
          patternId: resolved.pattern,
          glassSettings: resolved.glassSettings,
          isModified: resolved.isModified,
          onClick: () => {
            window.location.hash = `#/studio?editPreset=${encodeURIComponent(resolved.id)}`;
          },
        });
        presetsBentoGridEl.appendChild(card);

        try {
          const banner = new FlutedBanner(host, resolved, {
            renderMode: 'combined',
            aspectAwareFlutes: true,
            speedMultiplier: resolved.speed ?? 1.0,
            cornerRadiusPx: 22,
            backdropScale: 1.0,
          });
          const patInfo = PATTERN_BY_ID[resolved.pattern] || PATTERNS[0];
          banner.setPattern(patInfo.index);
          banner.setPatternParams(resolved.patternParams);
          banner.setGlassSettings(resolved.glassSettings);
          showcaseBanners.push(banner);
        } catch (err) {
          console.warn(`WebGL init failed for preset ${resolved.id}:`, err);
        }
      }
    }
  }

  // =========================================================================
  // PAGE 2: STUDIO WORKBENCH (3-Stage Output + Separated Controls)
  // =========================================================================

  function disposeStudioBanners() {
    studioWaveBanner?.dispose();
    studioGlassBanner?.dispose();
    studioCombinedBanner?.dispose();
    studioWaveBanner = null;
    studioGlassBanner = null;
    studioCombinedBanner = null;
  }

  function ensureStudioBanners() {
    if (studioWaveBanner && studioGlassBanner && studioCombinedBanner) return;
    disposeStudioBanners();

    const studioRadius = window.innerWidth <= 640 ? 16 : 20;
    if (waveHostEl) {
      studioWaveBanner = new FlutedBanner(waveHostEl, studioPalette, {
        renderMode: 'wave_only',
        aspectAwareFlutes: true,
        cornerRadiusPx: studioRadius,
        backdropScale: 1.0,
      });
    }
    if (glassHostEl) {
      studioGlassBanner = new FlutedBanner(glassHostEl, studioPalette, {
        renderMode: 'glass_only',
        aspectAwareFlutes: true,
        cornerRadiusPx: studioRadius,
        backdropScale: 1.0,
      });
    }
    if (combinedHostEl) {
      studioCombinedBanner = new FlutedBanner(combinedHostEl, studioPalette, {
        renderMode: 'combined',
        aspectAwareFlutes: true,
        cornerRadiusPx: studioRadius,
        backdropScale: 1.0,
      });
    }
  }

  function syncPreviewCardLensRect(forceRender = false) {
    if (!studioCombinedBanner || !studioCombinedFrame || !studioPreviewCardEl) return;
    const frameW = studioCombinedFrame.clientWidth;
    const frameH = studioCombinedFrame.clientHeight;
    const cardW = studioPreviewCardEl.offsetWidth;
    const cardH = studioPreviewCardEl.offsetHeight;
    if (frameW < 2 || frameH < 2 || cardW < 2 || cardH < 2) return;

    const aspect = frameW / frameH;
    const left = studioPreviewCardEl.offsetLeft;
    const top = studioPreviewCardEl.offsetTop;
    const padBottom = 24;
    const boxH = cardH + padBottom;
    const cxPx = left + cardW * 0.5;
    const cyPx = top + boxH * 0.5;

    const pCx = (cxPx / frameW - 0.5) * aspect;
    const pCy = 1.0 - cyPx / frameH - 0.5;
    const pHw = (cardW * 0.5) / frameH;
    const pHh = (boxH * 0.5) / frameH;
    const pRadius = 16 / frameH;

    studioCombinedBanner.setCardLensRect(pCx, pCy, pHw, pHh, pRadius);
    if (forceRender) {
      renderActiveView(simTime);
    }
  }

  let cardLensResizeObserver = null;
  if (studioCombinedFrame && typeof ResizeObserver !== 'undefined') {
    cardLensResizeObserver = new ResizeObserver(() => {
      if (currentView === 'studio') {
        const radius = window.innerWidth <= 640 ? 16 : 20;
        if (studioWaveBanner) studioWaveBanner.cornerRadiusPx = radius;
        if (studioGlassBanner) studioGlassBanner.cornerRadiusPx = radius;
        if (studioCombinedBanner) studioCombinedBanner.cornerRadiusPx = radius;
        syncPreviewCardLensRect(true);
      }
    });
    cardLensResizeObserver.observe(studioCombinedFrame);
  }

  function applyStudioToBanners(force = true) {
    const patternInfo = PATTERN_BY_ID[studioPatternId] || PATTERNS[0];
    const activeParams = patternParamsByPattern[studioPatternId];

    if (studioWaveBanner) {
      studioWaveBanner.setPalette(studioPalette);
      studioWaveBanner.setPattern(patternInfo.index);
      studioWaveBanner.setPatternParams(activeParams);
      studioWaveBanner.setGlassSettings(glassSettings);
    }

    if (studioGlassBanner) {
      studioGlassBanner.setPalette(studioPalette);
      studioGlassBanner.setGlassSettings(glassSettings);
      studioGlassBanner.setCardLens(false);
    }

    if (studioCombinedBanner) {
      studioCombinedBanner.setPalette(studioPalette);
      studioCombinedBanner.setPattern(patternInfo.index);
      studioCombinedBanner.setPatternParams(activeParams);
      studioCombinedBanner.setGlassSettings(glassSettings);
      studioCombinedBanner.setGlassEnabled(glassEnabled);
      studioCombinedBanner.setCardLens(showPreviewCards);
      if (showPreviewCards) {
        syncPreviewCardLensRect(false);
      }
    }

    if (force && currentView === 'studio') {
      renderActiveView(simTime);
    }
  }

  function syncStudioHeaderContext() {
    if (!studioContextText) return;
    const isPresetEdit = editTarget.mode === 'preset' && Boolean(THEME_BY_ID[editTarget.id]);
    const isDesignEdit =
      editTarget.mode === 'design' && savedDesigns.some((d) => d.id === editTarget.id);

    if (isPresetEdit) {
      const baseTheme = THEME_BY_ID[editTarget.id];
      const hasOverride = Boolean(presetOverrides[editTarget.id]);
      studioContextText.textContent = hasOverride
        ? `Editing Preset · ${baseTheme.name} (Modified)`
        : `Editing Preset · ${baseTheme.name}`;
      studioContextText.classList.add('is-editing');
      if (studioUpdateBtn) {
        studioUpdateBtn.hidden = false;
        studioUpdateBtn.textContent = 'Update Preset';
      }
      if (studioSaveNewBtn) {
        studioSaveNewBtn.textContent = 'Save as New';
        studioSaveNewBtn.className = 'btn btn--subtle';
      }
      if (studioRestorePresetBtn) {
        studioRestorePresetBtn.hidden = !hasOverride;
      }
      if (studioDeleteDesignBtn) {
        studioDeleteDesignBtn.hidden = true;
      }
    } else if (isDesignEdit) {
      const design = savedDesigns.find((d) => d.id === editTarget.id);
      studioContextText.textContent = `Editing Saved · ${design?.name || 'Design'}`;
      studioContextText.classList.add('is-editing');
      if (studioUpdateBtn) {
        studioUpdateBtn.hidden = false;
        studioUpdateBtn.textContent = 'Update Design';
      }
      if (studioSaveNewBtn) {
        studioSaveNewBtn.textContent = 'Save as New';
        studioSaveNewBtn.className = 'btn btn--subtle';
      }
      if (studioRestorePresetBtn) {
        studioRestorePresetBtn.hidden = true;
      }
      if (studioDeleteDesignBtn) {
        studioDeleteDesignBtn.hidden = false;
      }
    } else {
      editTarget = { mode: 'new', id: null };
      studioContextText.textContent = 'New Study';
      studioContextText.classList.remove('is-editing');
      if (studioUpdateBtn) {
        studioUpdateBtn.hidden = true;
      }
      if (studioSaveNewBtn) {
        studioSaveNewBtn.textContent = 'Save to Showcase';
        studioSaveNewBtn.className = 'btn btn--primary';
      }
      if (studioRestorePresetBtn) {
        studioRestorePresetBtn.hidden = true;
      }
      if (studioDeleteDesignBtn) {
        studioDeleteDesignBtn.hidden = true;
      }
    }
  }

  function clearChipDropIndicators() {
    if (!studioColorsListEl) return;
    for (const el of studioColorsListEl.querySelectorAll('.color-picker-chip')) {
      el.classList.remove('is-drop-before', 'is-drop-after', 'is-dragging');
    }
  }

  function reorderStudioColors(fromIndex, toIndex, focusMovedHandle = false) {
    const reordered = reorderPaletteColors(studioPalette.colors, fromIndex, toIndex);
    if (reordered.every((c, idx) => c === studioPalette.colors[idx])) return;
    updateStudioMultiColors(reordered, studioPalette.colorHighlight);
    if (focusMovedHandle) {
      const movedHandle = studioColorsListEl?.querySelector(
        `[data-color-index="${toIndex}"] .color-drag-handle`,
      );
      movedHandle?.focus();
    }
  }

  function buildColorChip({ label, hex, idPrefix, canRemove, removeIndex, isHighlight, onLiveColor }) {
    const chip = document.createElement('div');
    chip.className = isHighlight ? 'color-picker-chip color-picker-chip--highlight' : 'color-picker-chip';
    if (typeof removeIndex === 'number') {
      chip.dataset.colorIndex = String(removeIndex);
      chip.draggable = true;

      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'color-drag-handle';
      handle.setAttribute('aria-label', `Reorder ${label} (drag or use Left/Right arrows)`);
      handle.title = 'Drag to reorder (or press ← / →)';
      handle.textContent = '⋮⋮';
      handle.addEventListener('keydown', (event) => {
        if (event.key === 'ArrowLeft' && removeIndex > 0) {
          event.preventDefault();
          reorderStudioColors(removeIndex, removeIndex - 1, true);
        } else if (event.key === 'ArrowRight' && removeIndex < studioPalette.colors.length - 1) {
          event.preventDefault();
          reorderStudioColors(removeIndex, removeIndex + 1, true);
        }
      });
      chip.appendChild(handle);

      chip.addEventListener('dragstart', (event) => {
        if (
          document.activeElement &&
          chip.contains(document.activeElement) &&
          document.activeElement.classList.contains('color-hex-input')
        ) {
          event.preventDefault();
          return;
        }
        draggedColorIndex = removeIndex;
        chip.classList.add('is-dragging');
        if (event.dataTransfer) {
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', String(removeIndex));
        }
      });

      chip.addEventListener('dragover', (event) => {
        if (draggedColorIndex < 0 || draggedColorIndex === removeIndex) return;
        event.preventDefault();
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = 'move';
        }
        const rect = chip.getBoundingClientRect();
        const isAfter = event.clientX > rect.left + rect.width * 0.5;
        chip.classList.toggle('is-drop-before', !isAfter);
        chip.classList.toggle('is-drop-after', isAfter);
      });

      chip.addEventListener('dragleave', () => {
        chip.classList.remove('is-drop-before', 'is-drop-after');
      });

      chip.addEventListener('drop', (event) => {
        event.preventDefault();
        const fromIdx =
          draggedColorIndex >= 0
            ? draggedColorIndex
            : Number(event.dataTransfer?.getData('text/plain'));
        const rect = chip.getBoundingClientRect();
        const isAfter = event.clientX > rect.left + rect.width * 0.5;
        let toIdx = removeIndex;
        if (fromIdx < removeIndex && !isAfter) toIdx = removeIndex - 1;
        if (fromIdx > removeIndex && isAfter) toIdx = removeIndex + 1;
        clearChipDropIndicators();
        draggedColorIndex = -1;
        if (Number.isInteger(fromIdx) && fromIdx >= 0 && fromIdx !== toIdx) {
          reorderStudioColors(fromIdx, toIdx, false);
        }
      });

      chip.addEventListener('dragend', () => {
        draggedColorIndex = -1;
        clearChipDropIndicators();
      });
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
      addBtn.textContent =
        colors.length >= MAX_PALETTE_COLORS
          ? `Max (${MAX_PALETTE_COLORS}/${MAX_PALETTE_COLORS})`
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

  function syncControlTabVisibility() {
    for (const btn of controlTabBtns) {
      const tab = btn.getAttribute('data-control-tab');
      btn.setAttribute('aria-selected', String(tab === activeControlTab));
    }
    if (colorWaveCardEl) {
      colorWaveCardEl.hidden = activeControlTab === 'glass';
    }
    if (glassOpticsCardEl) {
      glassOpticsCardEl.hidden = activeControlTab === 'wave';
    }
  }

  function syncStudioUI() {
    const presetTheme = THEME_BY_ID[studioPresetId] || THEMES[0];
    const patternInfo = PATTERN_BY_ID[studioPatternId] || PATTERNS[0];
    const glassPatInfo = GLASS_PATTERN_BY_ID[glassSettings.glassPattern];
    const glassTypInfo = GLASS_TYPE_BY_ID[glassSettings.glassType];
    const glassMeta = GLASS_PATTERN_UI_META[glassSettings.glassPattern];

    syncStudioHeaderContext();
    syncControlTabVisibility();

    if (studioViewEl) {
      studioViewEl.dataset.playing = String(studioPlaying);
      studioViewEl.dataset.speed = studioSpeed.toFixed(2);
      studioViewEl.dataset.refraction = glassSettings.refraction.toFixed(2);
      studioViewEl.dataset.glassOverlay = String(glassEnabled);
      studioViewEl.dataset.previewCards = String(showPreviewCards);
      studioViewEl.dataset.pattern = studioPatternId;
    }

    // Color Wave UI
    if (studioPaletteStatusEl) {
      studioPaletteStatusEl.textContent = isCustomPalette
        ? `Custom · ${studioPalette.colors.length} colors`
        : `Preset: ${presetTheme.name}`;
    }

    for (const btn of presetPillBtns) {
      const id = btn.dataset.studioPreset;
      btn.setAttribute('aria-pressed', String(!isCustomPalette && id === studioPresetId));
    }

    for (const btn of patternPillBtns) {
      const id = btn.getAttribute('data-studio-pattern');
      btn.setAttribute('aria-pressed', String(id === studioPatternId));
    }

    const activeSpecs = PATTERN_CONTROL_SPECS[studioPatternId] || PATTERN_CONTROL_SPECS[DEFAULT_PATTERN_ID];
    const activeParams = patternParamsByPattern[studioPatternId];
    for (let i = 0; i < 4; i += 1) {
      const ctrl = patternParamControls[i];
      const spec = activeSpecs[i];
      const val = activeParams[i];
      if (ctrl.label) ctrl.label.textContent = spec.label;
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

    // Motion controls
    if (togglePlayBtn && togglePlayLabel && iconPause && iconPlay) {
      togglePlayBtn.setAttribute('aria-pressed', String(!studioPlaying));
      togglePlayBtn.setAttribute(
        'aria-label',
        studioPlaying ? 'Pause wave animation' : 'Play wave animation',
      );
      togglePlayLabel.textContent = studioPlaying ? 'Pause' : 'Play';
      iconPause.classList.toggle('is-hidden', !studioPlaying);
      iconPlay.classList.toggle('is-hidden', studioPlaying);
    }

    if (speedSlider && speedValue) {
      speedSlider.value = String(studioSpeed);
      speedValue.textContent = formatSpeedLabel(studioSpeed);
    }

    // Glass Optics UI
    for (const btn of glassPatternBtns) {
      const id = btn.getAttribute('data-glass-pattern');
      btn.setAttribute('aria-pressed', String(id === glassSettings.glassPattern));
    }

    for (const btn of glassTypeBtns) {
      const id = btn.getAttribute('data-glass-type');
      btn.setAttribute('aria-pressed', String(id === glassSettings.glassType));
    }

    if (refractionSlider && refractionValue) {
      refractionSlider.value = String(glassSettings.refraction);
      refractionValue.textContent = formatRefractionLabel(glassSettings.refraction);
      refractionControl?.classList.remove('is-muted');
    }

    for (const [key, control] of Object.entries(slidersMap)) {
      const val = glassSettings[key];
      const isPatternDisabled = key === 'curvature' && glassMeta?.bendDisabled;
      if (control.input) {
        control.input.value = String(val);
        control.input.disabled = Boolean(isPatternDisabled);
        control.input.closest('.slider-tile')?.classList.toggle('is-muted', Boolean(isPatternDisabled));
      }
      if (control.output) {
        control.output.textContent = control.format(val);
      }
    }

    if (curvatureLabel && glassMeta) {
      curvatureLabel.textContent = glassMeta.bendLabel;
    }
    if (curvatureControl && glassMeta) {
      curvatureControl.classList.toggle('is-muted', Boolean(glassMeta.bendDisabled));
    }

    if (patternShapeSlider && patternShapeValue && glassMeta) {
      const shapeDisabled = Boolean(glassMeta.shapeDisabled);
      patternShapeSlider.value = String(glassSettings.patternShape);
      patternShapeSlider.disabled = shapeDisabled;
      patternShapeValue.textContent = formatMultiplierLabel(glassSettings.patternShape);
      if (patternShapeLabel) {
        patternShapeLabel.textContent = glassMeta.shapeLabel;
      }
      patternShapeControl?.classList.toggle('is-muted', shapeDisabled);
    }

    if (toggleGlassBtn) {
      toggleGlassBtn.setAttribute('aria-pressed', String(glassEnabled));
    }
    if (toggleCardBtn) {
      toggleCardBtn.setAttribute('aria-pressed', String(showPreviewCards));
    }

    // Output stage badges (frames stay transparent so GPU-direct canvas shines through)
    if (stageWaveBadge) {
      stageWaveBadge.textContent = `${patternInfo.name} · ${studioPalette.colors.length} colors · White ${formatMultiplierLabel(glassSettings.waveWhite)}`;
    }
    if (stageGlassBadge) {
      stageGlassBadge.textContent = `${glassTypInfo?.name || 'Reeded Convex'} · ${glassPatInfo?.name || 'C-Curve'} · ${formatFluteCountLabel(glassSettings.fluteCount)}`;
    }
    if (stageCombinedBadge) {
      const overlayNote = glassEnabled ? `${glassPatInfo?.name} × ${glassTypInfo?.name}` : 'Glass Bypassed';
      stageCombinedBadge.textContent = `${patternInfo.name} · ${overlayNote}`;
    }

    if (studioCardPattern) studioCardPattern.textContent = patternInfo.name;
    if (studioCardPreset) {
      studioCardPreset.textContent = isCustomPalette
        ? `Custom · ${studioPalette.colors.length} stops`
        : presetTheme.name;
    }
    if (studioCardGlass) {
      studioCardGlass.textContent = `${glassPatInfo?.name || 'C-Curve'} · ${glassTypInfo?.name || 'Reeded Convex'}`;
    }
  }

  // =========================================================================
  // STUDIO STATE MUTATION HELPERS
  // =========================================================================

  function applyPalettePresetInStudio(presetId) {
    const theme = THEME_BY_ID[presetId];
    if (!theme) return;
    studioPresetId = theme.id;
    studioPalette = {
      ...theme,
      colors: [theme.colorLeft, theme.colorMid, theme.colorAccent],
    };
    isCustomPalette = false;
    renderedColorCount = -1;
    syncStudioUI();
    applyStudioToBanners(true);
  }

  function loadFullPresetIntoStudio(presetId) {
    const baseTheme = THEME_BY_ID[presetId];
    if (!baseTheme) return;
    const resolved = resolvePresetConfig(baseTheme, presetOverrides[presetId]);

    editTarget = { mode: 'preset', id: baseTheme.id };
    studioPresetId = baseTheme.id;
    studioPalette = {
      colorLeft: resolved.colorLeft,
      colorMid: resolved.colorMid,
      colorAccent: resolved.colorAccent,
      colorHighlight: resolved.colorHighlight,
      rightReturnColor: resolved.rightReturnColor,
      creviceTint: resolved.creviceTint,
      colors: [...resolved.colors],
      washCenter: resolved.washCenter,
      washWidth: resolved.washWidth,
      washStrength: resolved.washStrength,
      topAccentStrength: resolved.topAccentStrength,
      phaseOffset: resolved.phaseOffset,
    };
    isCustomPalette = resolved.isModified;
    studioPatternId = resolved.pattern;
    patternParamsByPattern[resolved.pattern] = clampPatternParams(resolved.pattern, resolved.patternParams);
    glassSettings = clampGlassSettings(resolved.glassSettings);
    studioSpeed = clampSpeed(resolved.speed);
    glassEnabled = true;
    renderedColorCount = -1;
    if (studioSaveNameInput) {
      studioSaveNameInput.value = resolved.name;
    }
    syncStudioUI();
    applyStudioToBanners(true);
  }

  function loadSavedDesignIntoStudio(designId) {
    const design = savedDesigns.find((d) => d.id === designId);
    if (!design) return false;
    const derived = deriveMultiColorPalette(design.colors, design.highlight);

    editTarget = { mode: 'design', id: design.id };
    studioPalette = {
      ...studioPalette,
      ...derived,
    };
    isCustomPalette = true;
    studioPatternId = design.pattern;
    patternParamsByPattern[design.pattern] = clampPatternParams(design.pattern, design.patternParams);
    glassSettings = clampGlassSettings(design.glassSettings);
    studioSpeed = clampSpeed(design.speed ?? 1.0);
    glassEnabled = true;
    renderedColorCount = -1;
    if (studioSaveNameInput) {
      studioSaveNameInput.value = design.name;
    }
    syncStudioUI();
    applyStudioToBanners(true);
    return true;
  }

  function resetStudioToFreshNewMode() {
    editTarget = { mode: 'new', id: null };
    if (studioSaveNameInput) {
      studioSaveNameInput.value = '';
    }
    syncStudioUI();
    applyStudioToBanners(true);
  }

  function updateStudioMultiColors(nextColors, nextHighlight = studioPalette.colorHighlight) {
    const derived = deriveMultiColorPalette(nextColors, nextHighlight);
    studioPalette = {
      ...studioPalette,
      ...derived,
    };
    isCustomPalette = true;
    syncStudioUI();
    applyStudioToBanners(true);
  }

  function updateGlassSetting(key, nextValue) {
    glassSettings = clampGlassSettings({
      ...glassSettings,
      [key]: nextValue,
    });
    syncStudioUI();
    applyStudioToBanners(true);
  }

  function selectStudioPattern(patternId) {
    const normalized = normalizePatternId(patternId, DEFAULT_PATTERN_ID) || DEFAULT_PATTERN_ID;
    studioPatternId = normalized;
    syncStudioUI();
    applyStudioToBanners(true);
  }

  // Save / Update / Restore / Delete Actions
  function saveCurrentAsNewDesign() {
    const patternInfo = PATTERN_BY_ID[studioPatternId] || PATTERNS[0];
    const presetTheme = THEME_BY_ID[studioPresetId];
    const rawName = studioSaveNameInput?.value.trim() || '';
    const autoName =
      rawName || `${isCustomPalette ? 'Custom' : presetTheme?.name || 'Studio'} · ${patternInfo.name}`;

    const entry = createSavedDesign({
      name: autoName,
      colors: studioPalette.colors,
      highlight: studioPalette.colorHighlight,
      pattern: studioPatternId,
      patternParams: patternParamsByPattern[studioPatternId],
      glassSettings,
      speed: studioSpeed,
      thumbnailDataUrl: null,
    });

    savedDesigns = [entry, ...savedDesigns];
    persistSavedDesigns(savedDesigns);
    editTarget = { mode: 'design', id: entry.id };
    if (studioSaveNameInput) {
      studioSaveNameInput.value = entry.name;
    }
    syncStudioHeaderContext();
    showToast(`Saved “${entry.name}” to Showcase`, true);
    return entry;
  }

  function updateCurrentEditTarget() {
    if (editTarget.mode === 'preset' && editTarget.id && THEME_BY_ID[editTarget.id]) {
      const baseTheme = THEME_BY_ID[editTarget.id];
      const nextName = studioSaveNameInput?.value.trim() || baseTheme.name;
      const override = createPresetOverride({
        presetId: baseTheme.id,
        name: nextName,
        colors: studioPalette.colors,
        highlight: studioPalette.colorHighlight,
        pattern: studioPatternId,
        patternParams: patternParamsByPattern[studioPatternId],
        glassSettings,
        speed: studioSpeed,
      });
      presetOverrides = {
        ...presetOverrides,
        [baseTheme.id]: override,
      };
      persistPresetOverrides(presetOverrides);
      syncStudioHeaderContext();
      showToast(`Updated preset “${nextName}”`, true);
      return override;
    }

    if (editTarget.mode === 'design' && editTarget.id) {
      const idx = savedDesigns.findIndex((d) => d.id === editTarget.id);
      if (idx === -1) return saveCurrentAsNewDesign();
      const existing = savedDesigns[idx];
      const nextName = studioSaveNameInput?.value.trim() || existing.name;
      const updated = createSavedDesign({
        id: existing.id,
        createdAt: existing.createdAt,
        name: nextName,
        colors: studioPalette.colors,
        highlight: studioPalette.colorHighlight,
        pattern: studioPatternId,
        patternParams: patternParamsByPattern[studioPatternId],
        glassSettings,
        speed: studioSpeed,
        thumbnailDataUrl: null,
      });
      savedDesigns = savedDesigns.map((item) => (item.id === existing.id ? updated : item));
      persistSavedDesigns(savedDesigns);
      syncStudioHeaderContext();
      showToast(`Updated “${updated.name}”`, true);
      return updated;
    }

    return saveCurrentAsNewDesign();
  }

  function restoreActivePresetDefault() {
    if (editTarget.mode !== 'preset' || !editTarget.id || !THEME_BY_ID[editTarget.id]) return;
    const presetId = editTarget.id;
    const next = { ...presetOverrides };
    delete next[presetId];
    presetOverrides = next;
    persistPresetOverrides(presetOverrides);
    loadFullPresetIntoStudio(presetId);
    showToast(`Restored “${THEME_BY_ID[presetId].name}” to default`, true);
  }

  function deleteActiveSavedDesign() {
    if (editTarget.mode !== 'design' || !editTarget.id) return;
    const target = savedDesigns.find((d) => d.id === editTarget.id);
    savedDesigns = savedDesigns.filter((d) => d.id !== editTarget.id);
    persistSavedDesigns(savedDesigns);
    showToast(`Deleted “${target?.name || 'Saved Design'}”`, false);
    window.location.hash = '#/';
  }

  // =========================================================================
  // ROUTING BETWEEN SHOWCASE (#/) AND STUDIO (#/studio)
  // =========================================================================

  function syncRoute() {
    const route = parseRouteHash(window.location.hash);
    currentView = route.view;

    const isStudio = currentView === 'studio';
    document.body.classList.toggle('is-studio-view', isStudio);
    if (showcaseViewEl) showcaseViewEl.hidden = isStudio;
    if (studioViewEl) studioViewEl.hidden = !isStudio;
    if (topbarShowcaseActions) topbarShowcaseActions.hidden = isStudio;
    if (topbarStudioActions) topbarStudioActions.hidden = !isStudio;
    if (studioContextSep) studioContextSep.hidden = !isStudio;
    if (studioContextText) studioContextText.hidden = !isStudio;
    if (brandMetaEl) {
      brandMetaEl.textContent = isStudio ? 'Optical Shader Studio' : 'Optical Shader Showcase';
    }
    if (!isStudio && toastLinkEl) {
      toastLinkEl.hidden = true;
    }

    if (isStudio) {
      disposeShowcaseBanners();
      ensureStudioBanners();

      if (route.editPresetId && THEME_BY_ID[route.editPresetId]) {
        loadFullPresetIntoStudio(route.editPresetId);
      } else if (route.editDesignId && loadSavedDesignIntoStudio(route.editDesignId)) {
        // Loaded saved design
      } else {
        resetStudioToFreshNewMode();
      }

      requestAnimationFrame(() => {
        syncPreviewCardLensRect(false);
        renderActiveView(simTime);
      });
    } else {
      disposeStudioBanners();
      mountShowcaseView();
      requestAnimationFrame(() => {
        renderActiveView(simTime);
      });
    }

    window.scrollTo({ top: 0, behavior: 'instant' });
    renderActiveView(simTime);
    if (isLoopActive()) {
      startLoop();
    } else {
      cancelScheduledLoop();
    }
  }

  // =========================================================================
  // EVENT WIRING
  // =========================================================================

  window.addEventListener('hashchange', syncRoute);

  // Keep GPU-direct scissor viewports frame-locked to DOM positions during scroll & resize
  const handleViewportChange = () => {
    if (currentView === 'studio') {
      const radius = window.innerWidth <= 640 ? 16 : 20;
      if (studioWaveBanner) studioWaveBanner.cornerRadiusPx = radius;
      if (studioGlassBanner) studioGlassBanner.cornerRadiusPx = radius;
      if (studioCombinedBanner) studioCombinedBanner.cornerRadiusPx = radius;
      if (showPreviewCards) syncPreviewCardLensRect(false);
    }
    renderActiveView(simTime);
  };
  window.addEventListener('scroll', handleViewportChange, { passive: true });
  window.addEventListener('resize', handleViewportChange, { passive: true });
  window.visualViewport?.addEventListener('resize', handleViewportChange, { passive: true });

  // Vertical / Mobile Studio single-banner switcher (Color Wave | Glass Optics | Combined)
  function setMobileStudioStage(stage) {
    if (stage !== 'wave' && stage !== 'glass' && stage !== 'combined') return;
    mobileStudioStage = stage;
    if (studioViewEl) {
      studioViewEl.dataset.mobileStage = stage;
    }
    for (const btn of mobileStageBtns) {
      btn.setAttribute('aria-pressed', String(btn.getAttribute('data-mobile-stage-btn') === stage));
    }
    requestAnimationFrame(() => {
      if (stage === 'combined' && showPreviewCards) {
        syncPreviewCardLensRect(false);
      }
      renderActiveView(simTime);
    });
  }

  for (const btn of mobileStageBtns) {
    btn.addEventListener('click', () => {
      const stage = btn.getAttribute('data-mobile-stage-btn');
      if (stage) setMobileStudioStage(stage);
    });
  }

  for (const btn of controlTabBtns) {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-control-tab');
      if (tab === 'all' || tab === 'wave' || tab === 'glass') {
        activeControlTab = tab;
        syncControlTabVisibility();
      }
    });
  }

  // Studio header Save / Update / Restore / Delete
  studioUpdateBtn?.addEventListener('click', () => {
    updateCurrentEditTarget();
  });

  studioSaveNewBtn?.addEventListener('click', () => {
    saveCurrentAsNewDesign();
  });

  studioSaveNameInput?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (editTarget.mode === 'new') {
        saveCurrentAsNewDesign();
      } else {
        updateCurrentEditTarget();
      }
    }
  });

  studioRestorePresetBtn?.addEventListener('click', () => {
    restoreActivePresetDefault();
  });

  studioDeleteDesignBtn?.addEventListener('click', () => {
    deleteActiveSavedDesign();
  });

  // Color Wave controls wiring
  for (const btn of patternPillBtns) {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-studio-pattern');
      if (id) selectStudioPattern(id);
    });
  }

  for (let i = 0; i < patternParamControls.length; i += 1) {
    patternParamControls[i].input?.addEventListener('input', (event) => {
      const next = [...patternParamsByPattern[studioPatternId]];
      next[i] = parseFloat(event.target.value);
      patternParamsByPattern[studioPatternId] = clampPatternParams(studioPatternId, next);
      syncStudioUI();
      applyStudioToBanners(true);
    });
  }

  studioResetPatternBtn?.addEventListener('click', () => {
    patternParamsByPattern[studioPatternId] = getDefaultPatternParams(studioPatternId);
    updateGlassSetting('waveWhite', DEFAULT_GLASS_SETTINGS.waveWhite);
  });

  studioRandomizeBtn?.addEventListener('click', () => {
    const generated = generateHarmoniousPalette(undefined, studioPalette.colors.length);
    studioPalette = {
      ...studioPalette,
      ...generated,
    };
    isCustomPalette = true;
    syncStudioUI();
    applyStudioToBanners(true);
  });

  studioResetWaveBtn?.addEventListener('click', () => {
    const baseTheme = THEME_BY_ID[studioPresetId] || THEMES[0];
    const defaultPat = baseTheme.defaultPattern || DEFAULT_PATTERN_ID;
    studioPalette = {
      ...baseTheme,
      colors: [baseTheme.colorLeft, baseTheme.colorMid, baseTheme.colorAccent],
    };
    isCustomPalette = false;
    studioPatternId = defaultPat;
    patternParamsByPattern[defaultPat] = clampPatternParams(
      defaultPat,
      baseTheme.defaultPatternParams || getDefaultPatternParams(defaultPat),
    );
    studioSpeed = 1.0;
    glassSettings = clampGlassSettings({
      ...glassSettings,
      waveWhite: baseTheme.defaultGlassSettings?.waveWhite ?? DEFAULT_GLASS_SETTINGS.waveWhite,
    });
    renderedColorCount = -1;
    syncStudioUI();
    applyStudioToBanners(true);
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
        waveWhite: glassSettings.waveWhite,
        speed: studioSpeed,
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
        }, 1500);
      }
    } catch {
      console.info('Color wave palette:', payload);
    }
  });

  // Motion controls wiring
  togglePlayBtn?.addEventListener('click', () => {
    isPinned = false;
    studioPlaying = !studioPlaying;
    syncStudioUI();
    if (isLoopActive()) {
      startLoop();
    } else {
      cancelScheduledLoop();
      renderActiveView(simTime, true);
    }
  });

  speedSlider?.addEventListener('input', (event) => {
    studioSpeed = clampSpeed(parseFloat(event.target.value));
    syncStudioUI();
  });

  // Glass Optics controls wiring
  for (const btn of glassPatternBtns) {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-glass-pattern');
      if (id) updateGlassSetting('glassPattern', id);
    });
  }

  for (const btn of glassTypeBtns) {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-glass-type');
      if (id) updateGlassSetting('glassType', id);
    });
  }

  refractionSlider?.addEventListener('input', (event) => {
    updateGlassSetting('refraction', parseFloat(event.target.value));
  });

  patternShapeSlider?.addEventListener('input', (event) => {
    updateGlassSetting('patternShape', parseFloat(event.target.value));
  });

  for (const [key, control] of Object.entries(slidersMap)) {
    control.input?.addEventListener('input', (event) => {
      updateGlassSetting(key, parseFloat(event.target.value));
    });
  }

  toggleGlassBtn?.addEventListener('click', () => {
    glassEnabled = !glassEnabled;
    syncStudioUI();
    applyStudioToBanners(true);
  });

  toggleCardBtn?.addEventListener('click', () => {
    showPreviewCards = !showPreviewCards;
    syncStudioUI();
    applyStudioToBanners(true);
  });

  resetGlassBtn?.addEventListener('click', () => {
    // Preserve waveWhite since it belongs to Color Wave (Pass 1)
    glassSettings = clampGlassSettings({
      ...DEFAULT_GLASS_SETTINGS,
      waveWhite: glassSettings.waveWhite,
    });
    glassEnabled = true;
    showPreviewCards = false;
    syncStudioUI();
    applyStudioToBanners(true);
  });

  copyGlassBtn?.addEventListener('click', async () => {
    const { waveWhite, ...glassOnly } = glassSettings;
    const payload = JSON.stringify(
      {
        colorWave: {
          preset: isCustomPalette ? null : studioPresetId,
          pattern: studioPatternId,
          patternParams: serializePatternParams(
            studioPatternId,
            patternParamsByPattern[studioPatternId],
          ),
          waveWhite,
          speed: studioSpeed,
          colors: studioPalette.colors,
          highlight: studioPalette.colorHighlight,
        },
        glassOptics: glassOnly,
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
          copyGlassBtn.textContent = 'Copy JSON';
        }, 1500);
      }
    } catch {
      console.info('Full shader recipe:', payload);
    }
  });

  // Pause automatically if OS reduced-motion toggles ON
  reducedMotionQuery.addEventListener?.('change', (event) => {
    if (event.matches) {
      studioPlaying = false;
      cancelScheduledLoop();
      syncStudioUI();
      renderActiveView(simTime, true);
    }
  });

  // Deterministic inspection/test hook
  window.__flutedShowcase = {
    themes: THEMES.map((t) => t.id),
    patterns: PATTERNS.map((p) => p.id),
    navigate(hash) {
      window.location.hash = hash;
    },
    setTime(seconds) {
      isPinned = true;
      studioPlaying = false;
      cancelScheduledLoop();
      simTime = Number(seconds) || 0;
      syncStudioUI();
      renderActiveView(simTime, true);
    },
    setGlassSettings(partial) {
      glassSettings = clampGlassSettings({ ...glassSettings, ...(partial || {}) });
      syncStudioUI();
      applyStudioToBanners(true);
    },
    setStudioPattern(patternId) {
      selectStudioPattern(patternId);
    },
    setStudioColors(colors, highlight) {
      if (Array.isArray(colors)) {
        updateStudioMultiColors(colors, highlight ?? studioPalette.colorHighlight);
      }
    },
    saveCurrentDesign() {
      return saveCurrentAsNewDesign();
    },
    getSavedDesigns() {
      return savedDesigns.map((d) => ({ ...d }));
    },
    getPresetOverrides() {
      return { ...presetOverrides };
    },
    getState() {
      return {
        currentView,
        editTarget: { ...editTarget },
        studioPlaying,
        studioSpeed,
        glassSettings: { ...glassSettings },
        glassEnabled,
        showPreviewCards,
        studioPresetId,
        studioPatternId,
        isCustomPalette,
        simTime,
        savedCount: savedDesigns.length,
        modifiedPresetCount: Object.keys(presetOverrides).length,
        activeBannerCount: getActiveBanners().length,
        showcaseDriftRate: SHOWCASE_DRIFT_RATE,
        engineStats: getSharedFlutedEngine().getStats(),
        isSoftwareGl,
      };
    },
  };

  // Boot initial route
  syncRoute();

  window.addEventListener('beforeunload', () => {
    cancelScheduledLoop();
    window.clearTimeout(toastTimer);
    window.clearTimeout(copyResetTimer);
    window.clearTimeout(copyPaletteTimer);
    cardLensResizeObserver?.disconnect();
    disposeShowcaseBanners();
    disposeStudioBanners();
    disposeSharedFlutedEngine();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp, { once: true });
} else {
  initApp();
}
