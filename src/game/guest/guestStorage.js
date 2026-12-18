// Device-local guest storage. Scores and preferences only — never account
// state. Every access is wrapped: private browsing, a blocked storage API or a
// quota error all fall back to an in-memory copy so the party never stalls.

const KEY = 'signal-survival-guest-v1';
const MAX_SCORES = 10;

const memory = { scores: [], prefs: { initials: '', reducedMotion: false, lastTech: '', experiments: { synergies: false, workOrders: false } } };

function backend() {
  try {
    const s = window.localStorage;
    const probe = '__ss_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

function readRaw() {
  const s = backend();
  if (!s) return null;
  try {
    const parsed = JSON.parse(s.getItem(KEY) || 'null');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeRaw(value) {
  const s = backend();
  if (!s) return false;
  try {
    s.setItem(KEY, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadGuestPrefs() {
  const raw = readRaw();
  const prefs = raw?.prefs;
  return {
    initials: typeof prefs?.initials === 'string' ? prefs.initials.slice(0, 3) : memory.prefs.initials,
    reducedMotion: Boolean(prefs?.reducedMotion),
    lastTech: typeof prefs?.lastTech === 'string' ? prefs.lastTech : memory.prefs.lastTech,
    experiments: {
      synergies: Boolean(prefs?.experiments?.synergies),
      workOrders: Boolean(prefs?.experiments?.workOrders)
    }
  };
}

export function saveGuestPrefs(prefs) {
  const next = {
    initials: String(prefs?.initials || '').slice(0, 3),
    reducedMotion: Boolean(prefs?.reducedMotion),
    lastTech: String(prefs?.lastTech || ''),
    experiments: {
      synergies: Boolean(prefs?.experiments?.synergies),
      workOrders: Boolean(prefs?.experiments?.workOrders)
    }
  };
  memory.prefs = next;
  const raw = readRaw() || {};
  writeRaw({ ...raw, prefs: next });
  return next;
}

export function loadGuestScores() {
  const raw = readRaw();
  const scores = Array.isArray(raw?.scores) ? raw.scores : memory.scores;
  return scores
    .filter(s => s && typeof s === 'object')
    .map(s => ({
      initials: String(s.initials || 'AAA').slice(0, 3).toUpperCase(),
      characterName: String(s.characterName || 'Technician'),
      quick: Boolean(s.quick),
      won: Boolean(s.won),
      wave: Math.max(0, Math.floor(Number(s.wave) || 0)),
      kills: Math.max(0, Math.floor(Number(s.kills) || 0)),
      score: Math.max(0, Math.floor(Number(s.score) || 0)),
      at: Number(s.at) || 0
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_SCORES);
}

export function addGuestScore(entry) {
  const scores = loadGuestScores();
  const record = {
    initials: String(entry?.initials || 'AAA').slice(0, 3).toUpperCase(),
    characterName: String(entry?.characterName || 'Technician'),
    quick: Boolean(entry?.quick),
    won: Boolean(entry?.won),
    wave: Math.max(0, Math.floor(Number(entry?.wave) || 0)),
    kills: Math.max(0, Math.floor(Number(entry?.kills) || 0)),
    score: Math.max(0, Math.floor(Number(entry?.score) || 0)),
    at: Date.now()
  };
  const next = [...scores, record].sort((a, b) => b.score - a.score).slice(0, MAX_SCORES);
  memory.scores = next;
  const raw = readRaw() || {};
  writeRaw({ ...raw, scores: next });
  return { record, scores: next };
}

// Optional initials: rename the ticket that was just logged (matched by its
// timestamp) without touching any other entry.
export function renameGuestScore(at, initials) {
  const scores = loadGuestScores();
  const next = scores.map(s => (s.at === at ? { ...s, initials: String(initials || 'AAA').slice(0, 3).toUpperCase() } : s));
  memory.scores = next;
  const raw = readRaw() || {};
  writeRaw({ ...raw, scores: next });
  return next;
}

// "Pass to the next tech": clears the in-memory session only. Device scores
// are the party's shared board and stay put unless explicitly cleared.
export function clearGuestScores() {
  memory.scores = [];
  const raw = readRaw() || {};
  writeRaw({ ...raw, scores: [] });
  return [];
}