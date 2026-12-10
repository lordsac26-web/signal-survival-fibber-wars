// Shared daily-run scoring, UTC day-key helpers, daily character selection,
// and server-side anti-cheat sanity bounds. Used by both backend functions
// (submitDailyScore, getDailyLeaderboard) and verified against the client
// dailyRules module in automated tests.

export const DAILY_ROSTER_IDS = Object.freeze([
  'nomad',
  'veteran',
  'oracle',
  'don',
  'admin',
  'engineer',
  'clone',
  'isr'
]);

export const MIDNIGHT_GRACE_MINUTES = 10;

export function utcDayKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

export function previousUtcDayKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const prev = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - 1));
  return utcDayKey(prev);
}

export function isValidDayKeyFormat(dayKey) {
  return typeof dayKey === 'string' && /^\d{8}$/.test(dayKey);
}

export function isValidSubmittedDayKey(dayKey, now = new Date()) {
  if (!isValidDayKeyFormat(dayKey)) return false;
  const today = utcDayKey(now);
  if (dayKey === today) return true;
  const inGrace = now.getUTCHours() === 0 && now.getUTCMinutes() < MIDNIGHT_GRACE_MINUTES;
  return inGrace && dayKey === previousUtcDayKey(now);
}

export function hashSeed32(input) {
  const str = String(input ?? '');
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

export function dailyCharacterId(dayKey) {
  const h = hashSeed32(`daily:${dayKey}:character`);
  return DAILY_ROSTER_IDS[h % DAILY_ROSTER_IDS.length];
}

// Canonical score formula (integer, monotonic):
//   score = waveReached * 1000 + kills * 10 + floor(runDurationSec)
export function computeDailyScore({ waveReached = 0, kills = 0, runDurationSec = 0 } = {}) {
  const w = Math.max(0, Math.floor(Number(waveReached) || 0));
  const k = Math.max(0, Math.floor(Number(kills) || 0));
  const s = Math.max(0, Math.floor(Number(runDurationSec) || 0));
  return w * 1000 + k * 10 + s;
}

// Mirror of tuning.js wave curves for server-side plausibility bounds.
export function waveDurationSec(wave) {
  return Math.min(90, 20 + Math.max(0, wave - 1) * 4);
}

export function waveSpawnIntervalSec(wave) {
  return Math.max(0.32, 0.72 - wave * 0.022);
}

export function waveMaxActive(wave) {
  const steps = Math.floor(Math.max(0, wave - 1) / 6);
  return Math.min(14, 6 + steps) + Math.min(4, steps);
}

export function dailyPlausibilityBounds(waveReached, runDurationSec) {
  const w = Math.max(1, Math.floor(Number(waveReached) || 1));
  let completedDuration = 0;
  for (let i = 1; i < w; i++) completedDuration += waveDurationSec(i);
  const fullDuration = completedDuration + waveDurationSec(w);

  // Allow 10% clock/simulation tolerance on minimum duration, and +25% + 30s on max.
  const minDurationSec = w === 1 ? 0 : Math.floor(completedDuration * 0.9);
  const maxDurationSec = Math.ceil(fullDuration * 1.25 + 30);

  // Upper bound on kills across waves 1..w accounting for Packet Storm (0.72x
  // interval), early double-spawns, forced encounter spawns, Pete minis,
  // Splitting elite children (up to 2x on elites), and R.O.U.S. lag spawns.
  let maxKillsByWave = 0;
  for (let i = 1; i <= w; i++) {
    const dur = waveDurationSec(i);
    const fastestInterval = waveSpawnIntervalSec(i) * 0.72;
    const ticks = Math.ceil(dur / fastestInterval);
    maxKillsByWave += Math.ceil(ticks * 2.2 + waveMaxActive(i) + 15);
  }
  const dur = Math.max(0, Number(runDurationSec) || 0);
  const maxKillsByTime = Math.ceil(dur * 8 + 25);
  const maxKills = Math.min(maxKillsByWave, maxKillsByTime);

  return { minDurationSec, maxDurationSec, maxKills, maxKillsByWave, maxKillsByTime };
}

export function evaluateDailySubmission({ dayKey, characterId, waveReached, kills, runDurationSec }) {
  const reasons = [];
  const w = Number(waveReached);
  const k = Number(kills);
  const dur = Number(runDurationSec);

  if (!Number.isInteger(w) || w < 1 || w > 100) reasons.push('wave_out_of_range');
  if (!Number.isInteger(k) || k < 0) reasons.push('kills_negative');
  if (!Number.isFinite(dur) || dur < 0) reasons.push('duration_negative');

  const expectedChar = dailyCharacterId(dayKey);
  if (characterId !== expectedChar) reasons.push('character_mismatch');

  if (Number.isInteger(w) && w >= 1 && w <= 100 && Number.isFinite(dur) && dur >= 0) {
    const bounds = dailyPlausibilityBounds(w, dur);
    if (dur < bounds.minDurationSec) reasons.push('duration_too_short');
    if (dur > bounds.maxDurationSec) reasons.push('duration_too_long');
    if (Number.isInteger(k) && k > bounds.maxKills) reasons.push('kills_exceed_bound');
  }

  return {
    flagged: reasons.length > 0,
    reasons
  };
}