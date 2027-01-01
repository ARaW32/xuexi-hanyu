/**
 * Stroke Engine Adapter (HanziGuide / HanziWriter)
 * - Lazy-loads local HanziWriter script from hanziguide/assets/cdn/hanzi-writer/hanzi-writer.min.js
 * - Uses explicit local charDataLoader (no silent external CDN fetch assumptions)
 * - Cleans up / destroys previous writer instance on character switch
 */

const HANZI_WRITER_SRC = 'hanziguide/assets/cdn/hanzi-writer/hanzi-writer.min.js';
const LOCAL_STROKES_URL = 'hanziguide/assets/hzw_strokes.json';

let hwLoadPromise = null;
let localStrokeMapPromise = null;

function loadHanziWriterScript() {
  if (window.HanziWriter) return Promise.resolve(window.HanziWriter);
  if (hwLoadPromise) return hwLoadPromise;
  hwLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = HANZI_WRITER_SRC;
    s.onload = () => resolve(window.HanziWriter);
    s.onerror = () => reject(new Error('Failed to load local HanziWriter'));
    document.head.appendChild(s);
  });
  return hwLoadPromise;
}

async function getLocalStrokeData(char) {
  if (!localStrokeMapPromise) {
    localStrokeMapPromise = fetch(LOCAL_STROKES_URL)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  }
  const data = await localStrokeMapPromise;
  if (!data) return null;
  if (Array.isArray(data)) {
    const strokes = data.filter((d) => d.char === char);
    return strokes.length ? { strokes } : null;
  }
  return data[char] || null;
}

export class StrokeEngineAdapter {
  constructor() {
    this.writer = null;
    this.currentChar = null;
    this.cache = new Map();
  }

  destroy() {
    if (this.writer) {
      try {
        if (typeof this.writer.cancelQuiz === 'function') this.writer.cancelQuiz();
      } catch (_) {}
      this.writer = null;
    }
    this.currentChar = null;
  }

  async mount(containerEl, char, options = {}) {
    this.destroy();
    if (!containerEl || !char) return { ok: false, reason: 'missing_target' };
    containerEl.innerHTML = '';

    try {
      const HanziWriter = await loadHanziWriterScript();
      const charData = this.cache.has(char)
        ? this.cache.get(char)
        : await getLocalStrokeData(char);

      if (!charData) {
        return { ok: false, reason: 'missing_stroke_data', char };
      }
      this.cache.set(char, charData);

      this.currentChar = char;
      this.writer = HanziWriter.create(containerEl, char, {
        width: options.width || 180,
        height: options.height || 180,
        padding: 8,
        strokeAnimationSpeed: options.speed || 1,
        delayBetweenStrokes: 180,
        charDataLoader: (_c, onComplete) => onComplete(charData),
      });

      const strokeCount = Array.isArray(charData.strokes) ? charData.strokes.length : 0;
      return { ok: true, char, strokeCount };
    } catch (err) {
      return { ok: false, reason: err.message || 'init_error', char };
    }
  }

  animate(speed = 1) {
    if (!this.writer) return;
    if (typeof this.writer.updateColor === 'function') {
      this.writer._options.strokeAnimationSpeed = speed;
    }
    this.writer.animateCharacter();
  }

  quiz(callbacks = {}) {
    if (!this.writer) return;
    this.writer.quiz({
      onCorrectStroke: callbacks.onCorrectStroke,
      onMistake: callbacks.onMistake,
      onComplete: callbacks.onComplete,
    });
  }
}
