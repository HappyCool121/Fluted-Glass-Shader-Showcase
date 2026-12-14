import * as THREE from 'three';
import { Muxer as Mp4Muxer, ArrayBufferTarget as Mp4ArrayBufferTarget } from 'mp4-muxer';
import { Muxer as WebmMuxer, ArrayBufferTarget as WebmArrayBufferTarget } from 'webm-muxer';
import {
  BACKDROP_FRAGMENT_SHADER,
  FLUTED_GLASS_FRAGMENT_SHADER,
  FLUTED_VERTEX_SHADER,
  MEDIA_BACKDROP_FRAGMENT_SHADER,
} from './flutedShader.js';
import { GLASS_PATTERN_BY_ID, GLASS_TYPE_BY_ID, PATTERN_BY_ID, hexToSrgbTuple } from './themes.js';
import {
  EXPORT_QUALITY_PRESETS,
  clampExportDimensions,
  clampExportDuration,
  clampGlassSettings,
  computeEffectiveAspect,
  degreesToRadians,
  fluteCountToFreq,
} from './bannerMath.ts';
import { GlassTestBackdrop } from './glassTestBackdrop.js';

function safeRgbVec(hex, fallback = [0.5, 0.5, 1.0]) {
  try {
    const [r, g, b] = hexToSrgbTuple(hex);
    return new THREE.Vector3(r, g, b);
  } catch {
    return new THREE.Vector3(fallback[0], fallback[1], fallback[2]);
  }
}

function slugifyFilename(raw) {
  return (
    String(raw || 'fluted-glass')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'fluted-glass'
  );
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

async function seekVideoTo(video, targetTimeSec) {
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
  // Stay slightly inside duration end to avoid black EOF frames
  const safeTime = Math.min(Math.max(0, targetTimeSec % dur), Math.max(0, dur - 0.004));
  if (Math.abs(video.currentTime - safeTime) < 0.001 && video.readyState >= 2) {
    return;
  }
  await new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', finish);
      resolve();
    };
    video.addEventListener('seeked', finish, { once: true });
    video.currentTime = safeTime;
    // Safety fallback timeout so a stalled seek never hangs export
    window.setTimeout(finish, 800);
  });
}

async function pickSupportedVideoConfig(format, width, height, fps, bitrate) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  const candidates =
    format === 'mp4'
      ? [
          // H.264 High Profile Level 5.1 (up to 4K 60fps), then 4.2, Main, Baseline
          { codec: 'avc1.640033', avc: { format: 'avc' } },
          { codec: 'avc1.64002a', avc: { format: 'avc' } },
          { codec: 'avc1.4d002a', avc: { format: 'avc' } },
          { codec: 'avc1.42001f', avc: { format: 'avc' } },
        ]
      : [
          { codec: 'vp09.00.41.08' },
          { codec: 'vp09.00.10.08' },
          { codec: 'vp8' },
        ];

  for (const cand of candidates) {
    const config = {
      codec: cand.codec,
      width,
      height,
      bitrate,
      framerate: fps,
      ...(cand.avc ? { avc: cand.avc } : {}),
    };
    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support?.supported) {
        return { config, muxCodec: format === 'mp4' ? 'avc' : cand.codec.startsWith('vp8') ? 'V_VP8' : 'V_VP9' };
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

/**
 * Dedicated offline high-resolution exporter for Studio compositions.
 * Renders cleanly into a temporary offscreen WebGLRenderer sized to exact `width × height`
 * with `cornerRadiusPx = 0` (full-bleed) and zero interference with the live Studio canvas.
 */
export async function exportStudioAsset({
  format = 'mp4', // 'mp4' | 'webm' | 'png' | 'jpeg'
  width = 1920,
  height = 1080,
  fps = 60,
  durationSec = 8,
  seamlessLoop = true,
  quality = 'high',
  layer = 'combined', // 'combined' | 'wave_only' | 'glass_only'
  name = 'fluted-glass',
  // Shader state snapshot
  palette,
  patternId,
  patternParams,
  glassSettings,
  glassEnabled = true,
  speed = 1.0,
  startTime = 0,
  backdropSource = 'procedural', // 'procedural' | 'media'
  mediaMeta = null, // from MediaBackdropManager.getSnapshotMeta()
  mediaFitMode = 'cover',
  mediaNeutralGlass = true,
  onProgress = () => {},
  signal = null,
}) {
  const isImageFormat = format === 'png' || format === 'jpeg';
  const dims = clampExportDimensions(width, height, !isImageFormat);
  const outW = dims.width;
  const outH = dims.height;
  const outAspect = outW / outH;
  const safeFps = Math.max(12, Math.min(60, Math.round(Number(fps) || 60)));
  const safeDuration = clampExportDuration(durationSec);
  const qualitySpec = EXPORT_QUALITY_PRESETS[quality] || EXPORT_QUALITY_PRESETS.high;
  const gs = clampGlassSettings(glassSettings);
  const patInfo = PATTERN_BY_ID[patternId] || { index: 0 };
  const glassPat = GLASS_PATTERN_BY_ID[gs.glassPattern] || { index: 0, name: 'C-Curve' };
  const glassTyp = GLASS_TYPE_BY_ID[gs.glassType] || { index: 0, name: 'Reeded Convex' };
  const useMedia = backdropSource === 'media' && Boolean(mediaMeta);

  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
    depth: false,
    stencil: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setPixelRatio(1);
  renderer.setSize(outW, outH, false);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const geometry = new THREE.PlaneGeometry(2, 2);
  const backdropTarget = new THREE.WebGLRenderTarget(outW, outH, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
    type: THREE.UnsignedByteType,
  });

  const stopList =
    Array.isArray(palette?.colors) && palette.colors.length >= 2
      ? palette.colors.slice(0, 8)
      : [palette?.colorLeft || '#7B64FA', palette?.colorMid || '#7D74FF', palette?.colorAccent || '#A6EEFF'];
  const paletteVecs = Array.from({ length: 8 }, (_, idx) =>
    safeRgbVec(stopList[Math.min(idx, stopList.length - 1)]),
  );

  // Seamless procedural loop maps [0, safeDuration * speed] across an exact periodic cycle
  const effectiveLoopDur = Math.max(0.5, safeDuration * Math.max(0.25, speed));
  const useSeamlessLoop = !useMedia && Boolean(seamlessLoop) && !isImageFormat;

  const backdropUniforms = {
    u_time: { value: startTime },
    u_aspect: { value: outAspect },
    u_phaseOffset: { value: palette?.phaseOffset ?? 0 },
    u_colorLeft: { value: safeRgbVec(palette?.colorLeft) },
    u_colorMid: { value: safeRgbVec(palette?.colorMid) },
    u_colorAccent: { value: safeRgbVec(palette?.colorAccent) },
    u_colorHighlight: { value: safeRgbVec(palette?.colorHighlight, [1, 1, 1]) },
    u_rightReturnColor: { value: safeRgbVec(palette?.rightReturnColor || palette?.colorMid) },
    u_creviceTint: { value: safeRgbVec(palette?.creviceTint) },
    u_washCenter: { value: palette?.washCenter ?? 0.6 },
    u_washWidth: { value: palette?.washWidth ?? 0.12 },
    u_washStrength: { value: palette?.washStrength ?? 0.64 },
    u_topAccentStrength: { value: palette?.topAccentStrength ?? 0.34 },
    u_waveWhite: { value: gs.waveWhite },
    u_pattern: { value: patInfo.index },
    u_patternParams: {
      value: new THREE.Vector4(
        patternParams?.[0] ?? 1,
        patternParams?.[1] ?? 1,
        patternParams?.[2] ?? 1,
        patternParams?.[3] ?? 1,
      ),
    },
    u_patternNext: { value: -1.0 },
    u_patternParamsNext: { value: new THREE.Vector4(1, 1, 1, 1) },
    u_patternBlend: { value: 0.0 },
    u_mediaTex: { value: null },
    u_mediaBlend: { value: 0.0 },
    u_mediaReady: { value: 0.0 },
    u_mediaAspect: { value: 16 / 9 },
    u_mediaFitMode: { value: 0.0 },
    u_palette: { value: paletteVecs },
    u_paletteCount: { value: Math.max(2, stopList.length) },
    u_sizePx: { value: new THREE.Vector2(outW, outH) },
    u_cornerRadiusPx: { value: 0.0 },
    u_loopMode: { value: useSeamlessLoop ? 1.0 : 0.0 },
    u_loopDuration: { value: effectiveLoopDur },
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

  // Dedicated offscreen media element/texture so live Studio playback is untouched
  let exportVideoEl = null;
  let exportMediaTex = null;
  if (useMedia && mediaMeta) {
    if (mediaMeta.kind === 'video' && mediaMeta.objectUrl) {
      exportVideoEl = document.createElement('video');
      exportVideoEl.src = mediaMeta.objectUrl;
      exportVideoEl.muted = true;
      exportVideoEl.playsInline = true;
      exportVideoEl.crossOrigin = 'anonymous';
      exportVideoEl.preload = 'auto';
      await new Promise((resolve, reject) => {
        const ok = () => resolve();
        const fail = () => reject(new Error('Failed to prepare uploaded video for export.'));
        exportVideoEl.addEventListener('loadeddata', ok, { once: true });
        exportVideoEl.addEventListener('error', fail, { once: true });
        exportVideoEl.load();
      });
      exportMediaTex = new THREE.VideoTexture(exportVideoEl);
    } else if (mediaMeta.kind === 'image' && mediaMeta.imageEl) {
      exportMediaTex = new THREE.Texture(mediaMeta.imageEl);
    }
    if (exportMediaTex) {
      exportMediaTex.colorSpace = THREE.SRGBColorSpace;
      exportMediaTex.minFilter = THREE.LinearFilter;
      exportMediaTex.magFilter = THREE.LinearFilter;
      exportMediaTex.wrapS = THREE.ClampToEdgeWrapping;
      exportMediaTex.wrapT = THREE.ClampToEdgeWrapping;
      exportMediaTex.generateMipmaps = false;
      exportMediaTex.needsUpdate = true;
    }
  }

  const mediaUniforms = {
    u_mediaTex: { value: exportMediaTex },
    u_aspect: { value: outAspect },
    u_mediaAspect: { value: mediaMeta?.aspect || 16 / 9 },
    u_fitMode: { value: mediaFitMode === 'contain' ? 1.0 : 0.0 },
    u_sizePx: { value: new THREE.Vector2(outW, outH) },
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

  const angleRad = degreesToRadians(gs.angleDeg);
  const effectiveAspect = computeEffectiveAspect(outW, outH);
  const freq = fluteCountToFreq(gs.fluteCount, effectiveAspect, angleRad);
  const testBackdrop = layer === 'glass_only' ? new GlassTestBackdrop() : null;
  const testTex = testBackdrop
    ? testBackdrop.update({
        width: outW,
        height: outH,
        glassTypeName: glassTyp.name,
        glassPatternName: glassPat.name,
        fluteCount: gs.fluteCount,
        angleDeg: gs.angleDeg,
        refraction: gs.refraction,
      })
    : null;

  const glassUniforms = {
    u_backdropTex: { value: layer === 'glass_only' ? testTex : backdropTarget.texture },
    u_aspect: { value: outAspect },
    u_angle: { value: angleRad },
    u_freq: { value: freq },
    u_curvature: { value: gs.curvature },
    u_phaseOffset: { value: palette?.phaseOffset ?? 0 },
    u_glassPattern: { value: glassPat.index },
    u_glassType: { value: glassTyp.index },
    u_patternShape: { value: gs.patternShape },
    u_refraction: { value: gs.refraction },
    u_ribCurve: { value: gs.ribCurve },
    u_divisionStrength: { value: gs.divisionStrength },
    u_highlightStrength: { value: gs.highlightStrength },
    u_frost: { value: gs.frost },
    u_glassEnabled: { value: glassEnabled ? 1.0 : 0.0 },
    u_cardLens: { value: 0.0 },
    u_cardRect: { value: new THREE.Vector4(0, -0.2, 0.5, 0.35) },
    u_cardRadius: { value: 0.072 },
    u_neutralGlass: { value: layer === 'glass_only' ? 1.0 : useMedia && mediaNeutralGlass ? 0.85 : 0.0 },
    u_backdropUvScale: { value: new THREE.Vector2(1, 1) },
    u_backdropUvHalfTexel: { value: new THREE.Vector2(0, 0) },
    u_sizePx: { value: new THREE.Vector2(outW, outH) },
    u_cornerRadiusPx: { value: 0.0 },
    u_colorAccent: { value: safeRgbVec(palette?.colorAccent) },
    u_colorHighlight: { value: safeRgbVec(palette?.colorHighlight, [1, 1, 1]) },
    u_creviceTint: { value: safeRgbVec(palette?.creviceTint) },
    u_washCenter: { value: palette?.washCenter ?? 0.6 },
    u_washWidth: { value: palette?.washWidth ?? 0.12 },
    u_washStrength: { value: palette?.washStrength ?? 0.64 },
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

  const renderSingleFrame = (shaderTime) => {
    backdropUniforms.u_time.value = shaderTime;
    if (exportMediaTex && exportVideoEl) {
      exportMediaTex.needsUpdate = true;
    }

    if (layer === 'glass_only') {
      renderer.setRenderTarget(null);
      renderer.render(glassScene, camera);
      return;
    }

    const pass1Scene = useMedia && exportMediaTex ? mediaScene : backdropScene;
    if (layer === 'wave_only' || !glassEnabled) {
      renderer.setRenderTarget(null);
      renderer.render(pass1Scene, camera);
      return;
    }

    renderer.setRenderTarget(backdropTarget);
    renderer.render(pass1Scene, camera);

    renderer.setRenderTarget(null);
    renderer.render(glassScene, camera);
  };

  const baseName = slugifyFilename(name);

  try {
    // -----------------------------------------------------------------------
    // STILL IMAGE EXPORT (PNG / JPEG)
    // -----------------------------------------------------------------------
    if (isImageFormat) {
      onProgress({ frame: 0, totalFrames: 1, percent: 25, phase: 'Rendering still frame…' });
      if (exportVideoEl && mediaMeta?.videoEl) {
        await seekVideoTo(exportVideoEl, mediaMeta.videoEl.currentTime || 0);
      }
      renderSingleFrame(startTime);
      const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
      const blob = await new Promise((resolve, reject) => {
        renderer.domElement.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to encode image.'))),
          mime,
          format === 'jpeg' ? 0.94 : undefined,
        );
      });
      const ext = format === 'jpeg' ? 'jpg' : 'png';
      const filename = `${baseName}-${outW}x${outH}.${ext}`;
      triggerBlobDownload(blob, filename);
      onProgress({ frame: 1, totalFrames: 1, percent: 100, phase: `Downloaded ${filename}` });
      return { filename, bytes: blob.size };
    }

    // -----------------------------------------------------------------------
    // VIDEO EXPORT (MP4 H.264 / WebM VP9 via WebCodecs; fallback to MediaRecorder)
    // -----------------------------------------------------------------------
    const totalFrames = Math.max(1, Math.round(safeDuration * safeFps));
    const webCodecsChoice = await pickSupportedVideoConfig(
      format,
      outW,
      outH,
      safeFps,
      qualitySpec.bitrate,
    );

    if (webCodecsChoice) {
      const target = format === 'mp4' ? new Mp4ArrayBufferTarget() : new WebmArrayBufferTarget();
      const muxer =
        format === 'mp4'
          ? new Mp4Muxer({
              target,
              video: {
                codec: 'avc',
                width: outW,
                height: outH,
              },
              fastStart: 'in-memory',
            })
          : new WebmMuxer({
              target,
              video: {
                codec: webCodecsChoice.muxCodec,
                width: outW,
                height: outH,
                frameRate: safeFps,
              },
            });

      let encoderError = null;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          muxer.addVideoChunk(chunk, meta);
        },
        error: (err) => {
          encoderError = err;
        },
      });
      encoder.configure(webCodecsChoice.config);

      const frameDurUs = Math.round(1_000_000 / safeFps);
      const keyFrameInterval = Math.max(safeFps, Math.round(safeFps * 2));

      for (let i = 0; i < totalFrames; i += 1) {
        if (signal?.aborted) {
          try {
            encoder.close();
          } catch {
            // ignore
          }
          throw new DOMException('Export cancelled', 'AbortError');
        }
        if (encoderError) throw encoderError;

        // Keep WebCodecs queue bounded so memory stays flat at 4K
        while (encoder.encodeQueueSize > 8) {
          await new Promise((r) => window.setTimeout(r, 4));
          if (signal?.aborted) {
            try {
              encoder.close();
            } catch {
              // ignore
            }
            throw new DOMException('Export cancelled', 'AbortError');
          }
        }

        const sec = i / safeFps;
        const scaledTime = useSeamlessLoop ? sec * speed : startTime + sec * speed;

        if (exportVideoEl) {
          await seekVideoTo(exportVideoEl, sec * speed);
        }

        renderSingleFrame(scaledTime);

        const timestampUs = Math.round((i * 1_000_000) / safeFps);
        const frame = new VideoFrame(renderer.domElement, {
          timestamp: timestampUs,
          duration: frameDurUs,
        });
        encoder.encode(frame, { keyFrame: i % keyFrameInterval === 0 });
        frame.close();

        if (i % 3 === 0 || i === totalFrames - 1) {
          onProgress({
            frame: i + 1,
            totalFrames,
            percent: Math.round(((i + 1) / totalFrames) * 94),
            phase: `Encoding frame ${i + 1} / ${totalFrames}`,
          });
          // Yield to browser paint so progress bar & Cancel button stay responsive
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      onProgress({ frame: totalFrames, totalFrames, percent: 96, phase: 'Finalizing container…' });
      await encoder.flush();
      encoder.close();
      if (encoderError) throw encoderError;
      muxer.finalize();

      const mime = format === 'mp4' ? 'video/mp4' : 'video/webm';
      const blob = new Blob([target.buffer], { type: mime });
      const loopTag = useSeamlessLoop ? '-loop' : '';
      const filename = `${baseName}-${outW}x${outH}-${safeFps}fps${loopTag}.${format}`;
      triggerBlobDownload(blob, filename);
      onProgress({ frame: totalFrames, totalFrames, percent: 100, phase: `Downloaded ${filename}` });
      return { filename, bytes: blob.size };
    }

    // -----------------------------------------------------------------------
    // FALLBACK: MediaRecorder (WebM) for older browsers without WebCodecs
    // -----------------------------------------------------------------------
    if (typeof MediaRecorder === 'undefined' || !renderer.domElement.captureStream) {
      throw new Error('Your browser does not support WebCodecs or MediaRecorder video export.');
    }

    const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const recMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
    const stream = renderer.domElement.captureStream(safeFps);
    const chunks = [];
    const recorder = new MediaRecorder(stream, {
      mimeType: recMime,
      videoBitsPerSecond: qualitySpec.bitrate,
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const stoppedPromise = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();

    const frameMs = 1000 / safeFps;
    for (let i = 0; i < totalFrames; i += 1) {
      if (signal?.aborted) {
        recorder.stop();
        throw new DOMException('Export cancelled', 'AbortError');
      }
      const sec = i / safeFps;
      const scaledTime = useSeamlessLoop ? sec * speed : startTime + sec * speed;
      if (exportVideoEl) {
        await seekVideoTo(exportVideoEl, sec * speed);
      }
      renderSingleFrame(scaledTime);
      onProgress({
        frame: i + 1,
        totalFrames,
        percent: Math.round(((i + 1) / totalFrames) * 95),
        phase: `Recording frame ${i + 1} / ${totalFrames}`,
      });
      await new Promise((r) => window.setTimeout(r, frameMs));
    }

    recorder.stop();
    await stoppedPromise;
    const blob = new Blob(chunks, { type: 'video/webm' });
    const loopTag = useSeamlessLoop ? '-loop' : '';
    const filename = `${baseName}-${outW}x${outH}-${safeFps}fps${loopTag}.webm`;
    triggerBlobDownload(blob, filename);
    onProgress({ frame: totalFrames, totalFrames, percent: 100, phase: `Downloaded ${filename}` });
    return { filename, bytes: blob.size };
  } finally {
    if (exportVideoEl) {
      try {
        exportVideoEl.pause();
        exportVideoEl.removeAttribute('src');
        exportVideoEl.load();
      } catch {
        // ignore
      }
    }
    exportMediaTex?.dispose();
    testBackdrop?.dispose();
    backdropTarget.dispose();
    geometry.dispose();
    backdropMaterial.dispose();
    mediaMaterial.dispose();
    glassMaterial.dispose();
    renderer.dispose();
  }
}
