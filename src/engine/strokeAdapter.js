/**
 * Stroke Engine Adapter (HanziGuide / HanziWriter)
 * - Lazy-loads local HanziWriter script from hanziguide/assets/cdn/hanzi-writer/hanzi-writer.min.js
 * - Uses explicit charDataLoader with cache & graceful offline/missing-data fallback
 * - Cleans up / destroys previous writer instance on character switch
 */

const HANZI_WRITER_SRC = 'hanziguide/assets/cdn/hanzi-writer/hanzi-writer.min.js';
const HANZI_DATA_CDN = 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0';

let hwLoadPromise = null;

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

async function fetchCharData(char) {
  try {
    const res = await fetch(`${HANZI_DATA_CDN}/${encodeURIComponent(char)}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.strokes) || !Array.isArray(data.medians)) {
      return null;
    }
    return data;
  } catch (_) {
    return null;
  }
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
      } catch (_) { }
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
        : await fetchCharData(char);

      if (!charData) {
        return { ok: false, reason: 'missing_stroke_data', char };
      }
      this.cache.set(char, charData);

      this.currentChar = char;
      this.writer = HanziWriter.create(containerEl, char, {
        width: options.width || 180,
        height: options.height || 180,
        padding: 8,
        showOutline: true,
        showCharacter: true,
        showHintAfterMisses: 1,
        highlightOnComplete: true,
        drawingWidth: 16,
        strokeAnimationSpeed: options.speed || 0.6,
        delayBetweenStrokes: 600,
        charDataLoader: (_c, onComplete) => onComplete(charData),
      });

      return { ok: true, char, strokeCount: charData.strokes.length };
    } catch (err) {
      return { ok: false, reason: err.message || 'init_error', char };
    }
  }

  animate(speed = 1) {
    if (!this.writer) return;
    if (this.writer._options) {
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
