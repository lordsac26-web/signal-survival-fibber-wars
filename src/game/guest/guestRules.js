import { CHARACTERS, characterById } from '@/game/data/characters';
import { createRun, advanceRunWave } from '@/game/progression/runRules';
import { applyStartingKit, startingOffers, startingPickCount } from '@/game/progression/startingKit';
import { WEAPON_ARCHETYPES } from '@/game/data/generation';
import { rollGuestWorkOrder } from '@/game/guest/guestExperiments';

// TEMPORARY CONTRACTOR (guest) RULES.
// Guest and Emergency Trouble Ticket runs live entirely in memory. Nothing in
// this module imports storage, the profile hook or the backend, so a guest run
// can never read or write account state, unlocks, checkpoints, currency or
// cloud leaderboards. Normal solo/daily tuning is untouched: every value here
// is attached to the guest run object only and read through optional fields
// the engine falls back from when absent.

export const QUICK_WAVES = 5;

// Emergency Trouble Ticket: 5 waves in the 4-6 minute band.
// 45+50+55+60+90 = 300s of combat (~5 min), plus short shop breaks.
// The wave-5 boss gets the normal wave-5 curve times 1.15 — measured at 5,498 HP,
// about 32% of the wave-20 boss (17,338) — a real fight for a five-wave build.
export const QUICK = Object.freeze({
  startSignal: 160,
  levelCostScale: 0.34,
  xpScale: 1.7,
  bossScale: 1.15,
  waveDuration: wave => (wave >= QUICK_WAVES ? 90 : 45 + (wave - 1) * 5)
});

// Guest normal solo is also gently accelerated so a party turn is fun without
// touching the tuned solo numbers.
export const GUEST = Object.freeze({ startSignal: 70, levelCostScale: 0.6, xpScale: 1.25 });

export const guestWaveStipend = run => (run?.quick ? 120 : 80);

export function guestScore({ waveReached = 0, kills = 0, runDurationSec = 0 } = {}) {
  const w = Math.max(0, Math.floor(Number(waveReached) || 0));
  const k = Math.max(0, Math.floor(Number(kills) || 0));
  const s = Math.max(0, Math.floor(Number(runDurationSec) || 0));
  return w * 1000 + k * 10 + s;
}

function guestSeed() {
  return (Math.floor(Math.random() * 0x7fffffff) >>> 0) || 1;
}

// Every guest run auto-issues a legal starting kit (the same rolled offers and
// per-character pick count the signed-in loadout screen uses) so the party can
// start in one tap. Restrictions, slot counts and turret limits all still hold.
export function guestStartingKit(character, seed) {
  const { offers } = startingOffers(character, seed, WEAPON_ARCHETYPES, false);
  const picked = offers.slice(0, startingPickCount(character)).map(o => o.id);
  return picked;
}

export function createGuestRun(characterId, { quick = false, seed, reducedMotion = false, experiments = null } = {}) {
  const c = characterById(characterId) || CHARACTERS[0];
  const runSeed = seed ?? guestSeed();
  const runId = `guest-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  const base = createRun(c, false, runSeed, runId);
  const kit = applyStartingKit(base, guestStartingKit(c, runSeed));
  const startSignal = quick ? QUICK.startSignal : GUEST.startSignal;
  return {
    ...kit,
    guest: true,
    quick: Boolean(quick),
    reducedMotion: Boolean(reducedMotion),
    // Engine overrides (read only when present, so tuned solo/daily/co-op never change).
    waveDuration: quick ? QUICK.waveDuration(kit.wave) : undefined,
    levelCostScale: quick ? QUICK.levelCostScale : GUEST.levelCostScale,
    xpScale: quick ? QUICK.xpScale : GUEST.xpScale,
    bossScale: quick ? QUICK.bossScale : undefined,
    quickBoss: false,
    // Guest-only experiment flag (OFF unless the player opts in). It never
    // leaves the run object and never reaches a score or the cloud.
    workOrdersEnabled: Boolean(experiments?.workOrders),
    signal: startSignal,
    earnedSignal: startSignal
  };
}

export function guestAdvanceWave(run) {
  // The ticket is five waves long: a finished boss wave can never open a sixth.
  if (run.quick && run.wave >= QUICK_WAVES) return run;
  const next = advanceRunWave(run);
  const stipend = guestWaveStipend(run);
  const out = {
    ...next,
    signal: (next.signal || 0) + stipend,
    earnedSignal: (next.earnedSignal || 0) + stipend
  };
  // Optional guest-only work order: seeded from the run seed and the wave, and
  // worth a small bonus-reroll credit. Off unless the experiment is enabled.
  const workOrder = run.workOrdersEnabled ? rollGuestWorkOrder(run.seed, next.wave, true) : null;
  if (workOrder) {
    out.guestWorkOrder = workOrder;
    out.signal += 8;
    out.earnedSignal += 8;
  } else {
    delete out.guestWorkOrder;
  }
  if (run.quick) {
    out.waveDuration = QUICK.waveDuration(next.wave);
    out.quickBoss = next.wave >= QUICK_WAVES;
    out.levelCostScale = QUICK.levelCostScale;
    out.xpScale = QUICK.xpScale;
  }
  return out;
}

// The Emergency Trouble Ticket ends when the wave-5 boss is defeated (win) or
// the technician is truck-rolled (loss). A wave-5 timeout is a reopened ticket,
// never a victory.
export function guestRunOutcome(run) {
  if (!run) return null;
  if (run.quick && run.wave >= QUICK_WAVES && run.won) return 'win';
  if (!run.won) return 'loss';
  return 'continue';
}

export function guestResultRecord(run) {
  const c = characterById(run?.character?.id) || run?.character || CHARACTERS[0];
  const wave = run?.wave || 0;
  const kills = run?.kills || 0;
  const runDurationSec = run?.runDurationSec || 0;
  return {
    characterId: c.id,
    characterName: c.name,
    quick: Boolean(run?.quick),
    won: Boolean(run?.won),
    wave,
    kills,
    runDurationSec,
    score: guestScore({ waveReached: wave, kills, runDurationSec })
  };
}

// Field Guide / ID-card helpers stay here so the guest layer owns its own copy.
export const GUEST_TECH_IDS = CHARACTERS.map(c => c.id);