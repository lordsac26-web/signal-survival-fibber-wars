import { CHARACTERS, characterById } from '@/game/data/characters';
import { WEAPON_ARCHETYPES } from '@/game/data/generation';
import { createRun } from '@/game/progression/runRules';
import { startingOffers, startingPickCount, applyStartingKit } from '@/game/progression/startingKit';

// Client-side daily run rules. Kept in lockstep with base44/shared/dailyScoring.ts
// (verified by automated parity tests).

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

export function formatUtcDayKey(dayKey) {
  if (typeof dayKey !== 'string' || !/^\d{8}$/.test(dayKey)) return String(dayKey || '');
  return `${dayKey.slice(0, 4)}-${dayKey.slice(4, 6)}-${dayKey.slice(6, 8)} UTC`;
}

export function msUntilNextUtcMidnight(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
  return Math.max(0, next - d.getTime());
}

export function formatCountdown(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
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

export function dailySeedNumber(dayKey) {
  return hashSeed32(`daily:${dayKey}:run`);
}

export function dailyCharacter(dayKey) {
  const h = hashSeed32(`daily:${dayKey}:character`);
  return CHARACTERS[h % CHARACTERS.length];
}

export function dailyStartingWeapons(dayKey) {
  const c = dailyCharacter(dayKey);
  const seed = dailySeedNumber(dayKey);
  const { offers } = startingOffers(c, seed, WEAPON_ARCHETYPES, false);
  const count = startingPickCount(c);
  return offers.slice(0, count);
}

// Canonical score formula (matches base44/shared/dailyScoring.ts):
//   score = waveReached * 1000 + kills * 10 + floor(runDurationSec)
export function computeDailyScore({ waveReached = 0, kills = 0, runDurationSec = 0 } = {}) {
  const w = Math.max(0, Math.floor(Number(waveReached) || 0));
  const k = Math.max(0, Math.floor(Number(kills) || 0));
  const s = Math.max(0, Math.floor(Number(runDurationSec) || 0));
  return w * 1000 + k * 10 + s;
}

export function createDailyRun({ dayKey = utcDayKey(), ranked = true } = {}) {
  const c = dailyCharacter(dayKey);
  const seed = dailySeedNumber(dayKey);
  const runId = `daily-${dayKey}-${Date.now().toString(36)}`;
  const base = createRun(c, false, seed, runId);
  const pickedIds = dailyStartingWeapons(dayKey).map(w => w.id);
  const withKit = applyStartingKit(base, pickedIds);
  return {
    ...withKit,
    daily: true,
    dailyDayKey: dayKey,
    dailyRanked: Boolean(ranked),
    runDurationSec: 0
  };
}

export function dailyCharacterName(characterId) {
  return characterById(characterId)?.name || characterId;
}