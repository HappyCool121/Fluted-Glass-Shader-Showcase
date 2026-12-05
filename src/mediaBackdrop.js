import * as THREE from 'three';

/**
 * Manages a user-uploaded custom Video or Image file for live Studio previewing
 * and offline high-resolution fluted glass video/image export.
 */
export class MediaBackdropManager {
  constructor() {
    this.kind = null; // 'video' | 'image' | null
    this.fileName = '';
    this.objectUrl = null;
    this.width = 0;
    this.height = 0;
    this.duration = null;
    this.videoEl = null;
    this.imageEl = null;
    this.texture = null;
    this.playbackRate = 1.0;
    this.playing = true;
  }

  get hasMedia() {
    return Boolean(this.texture && this.kind);
  }

  get aspect() {
    if (this.width > 0 && this.height > 0) {
      return this.width / this.height;
    }
    return 16 / 9;
  }

  getSnapshotMeta() {
    if (!this.hasMedia) return null;
    return {
      kind: this.kind,
      fileName: this.fileName,
      objectUrl: this.objectUrl,
      width: this.width,
      height: this.height,
      duration: this.duration,
      aspect: this.aspect,
      texture: this.texture,
      videoEl: this.videoEl,
      imageEl: this.imageEl,
    };
  }

  /**
   * Load a user-selected Video or Image `File` into a ready-to-render Three.js texture.
   * @param {File} file
   * @returns {Promise<object>}
   */
  async loadFile(file) {
    if (!file) throw new Error('No file provided');
    const mime = String(file.type || '').toLowerCase();
    const ext = String(file.name || '').toLowerCase();
    const isVideo =
      mime.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(ext);
    const isImage =
      mime.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif)$/i.test(ext);

    if (!isVideo && !isImage) {
      throw new Error('Please upload a supported video (.mp4, .webm, .mov) or image (.png, .jpg, .webp).');
    }

    const url = URL.createObjectURL(file);

    try {
      if (isVideo) {
        const video = document.createElement('video');
        video.src = url;
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.crossOrigin = 'anonymous';
        video.preload = 'auto';

        await new Promise((resolve, reject) => {
          const onReady = () => {
            cleanup();
            resolve();
          };
          const onError = () => {
            cleanup();
            reject(new Error('Could not decode this video file in your browser. Try an MP4 (H.264) or WebM clip.'));
          };
          const cleanup = () => {
            video.removeEventListener('loadeddata', onReady);
            video.removeEventListener('error', onError);
          };
          video.addEventListener('loadeddata', onReady, { once: true });
          video.addEventListener('error', onError, { once: true });
          video.load();
        });

        const tex = new THREE.VideoTexture(video);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.generateMipmaps = false;

        this.clear();
        this.kind = 'video';
        this.fileName = file.name || 'Uploaded Video';
        this.objectUrl = url;
        this.videoEl = video;
        this.width = video.videoWidth || 1920;
        this.height = video.videoHeight || 1080;
        this.duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
        this.texture = tex;
        this.setPlaybackRate(this.playbackRate);
        this.setPlaying(this.playing);
        return this.getSnapshotMeta();
      }

      // Image upload
      const img = new Image();
      img.decoding = 'async';
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not decode this image file.'));
        img.src = url;
      });

      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;

      this.clear();
      this.kind = 'image';
      this.fileName = file.name || 'Uploaded Image';
      this.objectUrl = url;
      this.imageEl = img;
      this.width = img.naturalWidth || img.width || 1920;
      this.height = img.naturalHeight || img.height || 1080;
      this.duration = null;
      this.texture = tex;
      return this.getSnapshotMeta();
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }

  setPlaying(shouldPlay) {
    this.playing = Boolean(shouldPlay);
    if (!this.videoEl) return;
    if (this.playing) {
      const p = this.videoEl.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } else {
      this.videoEl.pause();
    }
  }

  setPlaybackRate(rate) {
    const clamped = Math.max(0.25, Math.min(2.0, Number(rate) || 1.0));
    this.playbackRate = clamped;
    if (this.videoEl) {
      this.videoEl.playbackRate = clamped;
    }
  }

  clear() {
    if (this.videoEl) {
      try {
        this.videoEl.pause();
        this.videoEl.removeAttribute('src');
        this.videoEl.load();
      } catch {
        // Ignore cleanup errors
      }
      this.videoEl = null;
    }
    this.imageEl = null;
    if (this.texture) {
      this.texture.dispose();
      this.texture = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.kind = null;
    this.fileName = '';
    this.width = 0;
    this.height = 0;
    this.duration = null;
  }

  dispose() {
    this.clear();
  }
}
