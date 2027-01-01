import { createHsk3Index, splitHanziTokens } from '../data/hsk3Adapter.js';
import { StrokeEngineAdapter } from '../engine/strokeAdapter.js';
import { createStateStore } from '../engine/stateStore.js';

/**
 * Narrow Bridge Layer connecting modular architecture to the existing index.html shell
 * without altering layout, colors, or visual structure.
 */
export function initShellBridge() {
  const index = createHsk3Index(window.HSK_DATA);
  const strokeEngine = new StrokeEngineAdapter();
  const store = createStateStore();

  const api = {
    getIndex: () => index,
    getStore: () => store,
    tokenize: (text) => splitHanziTokens(text),

    async mountStroke(containerEl, wordOrChar, options = {}) {
      const tokens = splitHanziTokens(wordOrChar);
      const targetChar = tokens[options.charIndex || 0] || '';
      if (!targetChar) return { ok: false, reason: 'no_hanzi_token' };
      return strokeEngine.mount(containerEl, targetChar, options);
    },

    animateStroke: (speed = 1) => strokeEngine.animate(speed),
    quizStroke: (callbacks = {}) => strokeEngine.quiz(callbacks),
    destroyStroke: () => strokeEngine.destroy(),
    recordReview: (stableId, quality) => store.recordWordReview(stableId, quality),
    recordStroke: (char, mistakes) => store.recordStrokeDrill(char, mistakes),
  };

  window.MandarinBridge = api;
  window.dispatchEvent(new CustomEvent('mandarin:bridge-ready', { detail: api }));
  return api;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initShellBridge, { once: true });
} else {
  initShellBridge();
}
