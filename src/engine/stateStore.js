/**
 * State & Persistence Layer
 * - Separates stable learning/SRS progress (zwzl_v2) from ephemeral session UI state.
 * - Keeps legacy localStorage.zwzl strictly read-only as fallback (never deletes/overwrites).
 */

const LEGACY_KEY = 'zwzl';
const V2_KEY = 'zwzl_v2';
const DAY_MS = 24 * 60 * 60 * 1000;

export function createStateStore() {
  const sessionUI = {
    activeWordId: null,
    activeCharIndex: 0,
    strokeSpeed: 1,
  };

  let progress = {
    version: 2,
    srs: {},       // { [stableId]: { reps, stability, due, lastReview } }
    charStats: {}, // { [hanziChar]: { strokeReviews, lastMistakes } }
    updated: Date.now(),
  };

  function load() {
    try {
      const rawV2 = localStorage.getItem(V2_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2);
        progress = { ...progress, ...parsed };
        return progress;
      }
    } catch (_) {}

    // Read-only fallback migration from legacy zwzl
    try {
      const rawLegacy = localStorage.getItem(LEGACY_KEY);
      if (rawLegacy) {
        const legacy = JSON.parse(rawLegacy);
        const now = Date.now();
        for (const [legacyId, rec] of Object.entries(legacy.w || {})) {
          const box = Number(rec?.b || 0);
          const lastT = Number(rec?.t || now);
          const stability = [0, 1, 3, 7, 14, 30][Math.min(box, 5)];
          progress.srs[`hsk_${legacyId}`] = {
            reps: box,
            stability,
            lastReview: lastT,
            due: lastT + stability * DAY_MS,
          };
        }
        save();
      }
    } catch (_) {}

    return progress;
  }

  function save() {
    progress.updated = Date.now();
    try {
      localStorage.setItem(V2_KEY, JSON.stringify(progress));
    } catch (_) {}
  }

  function recordWordReview(stableId, quality = 3) {
    const now = Date.now();
    const cur = progress.srs[stableId] || { reps: 0, stability: 0, due: 0, lastReview: 0 };
    const nextReps = quality <= 1 ? 0 : cur.reps + 1;
    const nextStab = quality <= 1 ? 0.5 : Math.max(1, (cur.stability || 1) * (quality >= 3 ? 2 : 1.2));
    progress.srs[stableId] = {
      reps: nextReps,
      stability: nextStab,
      lastReview: now,
      due: now + nextStab * DAY_MS,
    };
    save();
    return progress.srs[stableId];
  }

  function recordStrokeDrill(char, totalMistakes = 0) {
    const cur = progress.charStats[char] || { strokeReviews: 0, lastMistakes: 0 };
    progress.charStats[char] = {
      strokeReviews: cur.strokeReviews + 1,
      lastMistakes: totalMistakes,
    };
    save();
    return progress.charStats[char];
  }

  load();

  return {
    sessionUI,
    getProgress: () => progress,
    recordWordReview,
    recordStrokeDrill,
  };
}
