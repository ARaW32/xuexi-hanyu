/**
 * Data & Normalization Layer (HSK 3.0 + legacy data.js)
 * Preserves rawWord & homonymIndex so homonyms (e.g. 本1, 本2) never collide,
 * while stripping numbers/punctuation for charTokens.
 */

const HANZI_RE = /[\u4e00-\u9fff]/;

/**
 * Parse raw word into clean hanzi + homonymIndex.
 * Example: "本1" -> { hanzi: "本", rawWord: "本1", homonymIndex: 1 }
 */
export function parseHomonymWord(rawWord) {
  const raw = String(rawWord || '').trim();
  const match = raw.match(/^(.+?)(\d+)$/);
  if (match) {
    return {
      hanzi: match[1].trim(),
      rawWord: raw,
      homonymIndex: Number(match[2]),
    };
  }
  return {
    hanzi: raw,
    rawWord: raw,
    homonymIndex: null,
  };
}

/**
 * Split multi-character word/phrase into single-Hanzi tokens for Stroke Engine.
 */
export function splitHanziTokens(text) {
  const { hanzi } = parseHomonymWord(text);
  return Array.from(hanzi).filter((ch) => HANZI_RE.test(ch));
}

/**
 * Parse HSK band string ("HSK1".."HSK7-9") into numeric level 1..7.
 */
export function parseBandLevel(band) {
  const s = String(band || '');
  if (s.includes('7')) return 7;
  const m = s.match(/\d+/);
  return m ? Number(m[0]) : 1;
}

/**
 * Build normalized word index from window.HSK_DATA (and optional HSK 3.0 JSON).
 */
export function createHsk3Index(legacyData = window.HSK_DATA, hsk3Entries = null) {
  const words = Array.isArray(legacyData?.words) ? legacyData.words : [];
  const byId = new Map();
  const byRawWord = new Map();
  const byHanzi = new Map();

  for (const w of words) {
    const { hanzi, rawWord, homonymIndex } = parseHomonymWord(w.h);
    const entry = {
      id: `hsk_${w.id}`,
      legacyId: w.id,
      hanzi,
      rawWord,
      homonymIndex,
      charTokens: splitHanziTokens(hanzi),
      pinyin: w.p || '',
      meaningId: w.m || '',
      meaningEn: w.en || '',
      hskLevel: Number(w.lv) || 1,
      lessonRef: w.ls || null,
      pos: '',
      traditional: '',
    };
    byId.set(entry.id, entry);
    if (!byRawWord.has(rawWord)) byRawWord.set(rawWord, []);
    byRawWord.get(rawWord).push(entry);
    if (!byHanzi.has(hanzi)) byHanzi.set(hanzi, []);
    byHanzi.get(hanzi).push(entry);
  }

  // Enrich with HSK 3.0 JSON if provided
  if (Array.isArray(hsk3Entries)) {
    for (const item of hsk3Entries) {
      const { hanzi, rawWord } = parseHomonymWord(item.word);
      const existing = (byRawWord.get(rawWord) || byHanzi.get(hanzi) || [])[0];
      if (existing) {
        if (!existing.pos && item.pos) existing.pos = item.pos;
        if (!existing.traditional && item.traditional) existing.traditional = item.traditional;
      }
    }
  }

  return {
    size: byId.size,
    getById: (id) => byId.get(id) || null,
    search: (query, level = null) => {
      const q = String(query || '').trim().toLowerCase();
      const out = [];
      for (const entry of byId.values()) {
        if (level !== null && entry.hskLevel !== level) continue;
        if (!q) {
          out.push(entry);
          continue;
        }
        if (
          entry.hanzi.includes(q) ||
          entry.rawWord.includes(q) ||
          entry.pinyin.toLowerCase().includes(q) ||
          entry.meaningId.toLowerCase().includes(q) ||
          entry.meaningEn.toLowerCase().includes(q)
        ) {
          out.push(entry);
        }
      }
      return out;
    },
  };
}
