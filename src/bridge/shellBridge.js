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

  // Auto-attach step-by-step stroke guide to Writing Practice (.wr) when rendered
  attachWritingGuideObserver(api);
  return api;
}

function attachWritingGuideObserver(api) {
  let lastWord = '';

  async function mountGuideInto(wrEl) {
    if (!wrEl || wrEl.querySelector('#hw-guide-panel')) return;
    const twg = wrEl.querySelector('#twg[data-chars]');
    const word = twg ? twg.getAttribute('data-chars') : '';
    const tokens = api.tokenize(word);
    if (!tokens.length) return;

    const panel = document.createElement('div');
    panel.id = 'hw-guide-panel';
    panel.style.cssText =
      'margin:12px auto 0;padding:12px;border:1px solid var(--line,#DCE3DE);border-radius:12px;background:var(--surface-2,#F6F8F5);max-width:360px;text-align:center;';

    panel.innerHTML = `
      <div style="font-size:13px;font-weight:600;margin-bottom:8px;">Panduan Goresan 1-per-1</div>
      <div id="hw-char-tabs" style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-bottom:8px;">
        ${tokens
          .map(
            (ch, idx) =>
              `<button type="button" class="btn sm ${idx === 0 ? '' : 'ghost'}" data-hw-idx="${idx}">${ch}</button>`
          )
          .join('')}
      </div>
      <div id="hw-canvas-box" style="width:180px;height:180px;margin:0 auto;border:1px dashed var(--line,#DCE3DE);border-radius:8px;background:var(--surface,#fff);display:flex;align-items:center;justify-content:center;"></div>
      <div id="hw-status" class="small muted" style="margin-top:6px;">Memuat data goresan...</div>
      <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:8px;">
        <button type="button" class="btn sm ghost" id="hw-anim-btn">▶ Putar Urutan</button>
        <button type="button" class="btn sm" id="hw-quiz-btn">✎ Latihan 1-per-1</button>
      </div>
    `;

    const stpx = wrEl.querySelector('.stpx, .stpw');
    if (stpx && stpx.parentNode) {
      stpx.parentNode.insertBefore(panel, stpx.nextSibling);
    } else {
      wrEl.appendChild(panel);
    }

    const canvasBox = panel.querySelector('#hw-canvas-box');
    const statusEl = panel.querySelector('#hw-status');
    let activeIdx = 0;

    async function loadChar(idx) {
      activeIdx = idx;
      panel.querySelectorAll('[data-hw-idx]').forEach((b) => {
        b.classList.toggle('ghost', Number(b.dataset.hwIdx) !== idx);
      });
      statusEl.textContent = 'Memuat data goresan...';
      const res = await api.mountStroke(canvasBox, word, { charIndex: idx, width: 180, height: 180 });
      if (!res.ok) {
        canvasBox.innerHTML = `<span class="small muted">${tokens[idx]}</span>`;
        statusEl.textContent = 'Data goresan belum tersedia untuk karakter ini.';
        return;
      }
      statusEl.textContent = `${res.char} · ${res.strokeCount} goresan. Klik ▶ atau ✎.`;
    }

    panel.querySelectorAll('[data-hw-idx]').forEach((b) => {
      b.onclick = () => loadChar(Number(b.dataset.hwIdx));
    });

    panel.querySelector('#hw-anim-btn').onclick = () => {
      api.animateStroke(1);
    };

    panel.querySelector('#hw-quiz-btn').onclick = () => {
      statusEl.textContent = 'Tulis goresan ke-1 sesuai urutan...';
      api.quizStroke({
        onCorrectStroke: (data) => {
          const next = data.strokeNum + 2;
          statusEl.textContent = `✓ Goresan ${data.strokeNum + 1} benar! Lanjut goresan ke-${next}.`;
        },
        onMistake: (data) => {
          statusEl.textContent = `✗ Salah urutan/arah (salah ${data.mistakesOnStroke}x). Coba lagi.`;
        },
        onComplete: (summary) => {
          api.recordStroke(summary.character, summary.totalMistakes);
          statusEl.textContent = `✓ Selesai! ${summary.character} (${summary.totalMistakes} salah).`;
        },
      });
    };

    if (lastWord !== word) {
      lastWord = word;
    }
    loadChar(activeIdx);
  }

  const observer = new MutationObserver(() => {
    const wrEl = document.querySelector('.wr');
    if (wrEl) mountGuideInto(wrEl);
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initShellBridge, { once: true });
} else {
  initShellBridge();
}
