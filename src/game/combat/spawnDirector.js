import { ENEMIES } from '@/game/data/combat';
import { ENEMY_COSTS, enemyCost } from '@/game/data/enemyCosts';
import { themeById } from '@/game/data/waveThemes';
import { rollAffixes } from '@/game/data/eliteAffixes';
import { pickEnemyKind } from '@/game/combat/jitter';
import { createEncounterDirector } from '@/game/combat/encounterDirector';
import { waveBudget, waveDuration, spawnInterval, spawnDoubleChance, maxActiveEnemies } from '@/game/data/tuning';

const ALL_TYPES = Object.keys(ENEMIES);

// Pure deterministic PRNG (mulberry32) so director, themes, affixes, and
// simulateWave never touch Math.random when given a seed.
export function createSeededRandom(seed = 1) {
  let a = 0;
  if (typeof seed === 'string') {
    let h = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    a = h >>> 0;
  } else {
    a = (Number(seed) >>> 0) || 1;
  }
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Budgeted spawn director for one wave.
// Refills steadily across waveDuration(wave) so spawns stay evenly paced and
// total director spend never exceeds the wave's totalBudget.
export function createWaveDirector({ wave, theme = 'standard', random = Math.random, durationOverride = null } = {}) {
  const themeDef = themeById(theme);
  // durationOverride is used only by the guest quick run, whose waves are
  // longer than the tuned curve. Normal runs pass null, so the refill window is
  // byte-identical to before.
  const duration = durationOverride ?? waveDuration(wave);
  const totalBudget = Math.round(waveBudget(wave) * themeDef.budgetMult);
  const initialCredits = Math.min(totalBudget, Math.max(4, totalBudget * 0.12));
  const refillRate = duration > 0 ? Math.max(0, totalBudget - initialCredits) / duration : 0;

  let credits = initialCredits;
  let budgetRemaining = Math.max(0, totalBudget - initialCredits);
  let spent = 0;
  let guaranteedCost = 0;
  let savingFor = null;

  function pickEliteTarget(types, activeByKind) {
    const elites = [];
    let totalW = 0;
    for (let i = 0; i < types.length; i++) {
      const id = types[i], entry = ENEMY_COSTS[id];
      if (!entry || entry.weight <= 0 || wave < entry.minWave || !entry.tags.includes('elite')) continue;
      if (activeByKind && (activeByKind[id] || 0) >= entry.maxActive) continue;
      if (entry.cost <= credits || entry.cost > credits + budgetRemaining) continue;
      elites.push({ id, w: entry.weight });
      totalW += entry.weight;
    }
    if (!elites.length || totalW <= 0) return null;
    let roll = random() * totalW;
    for (const c of elites) {
      roll -= c.w;
      if (roll <= 0) return c.id;
    }
    return elites[elites.length - 1].id;
  }

  return {
    theme: themeDef,
    totalBudget,
    spawnInterval() {
      return spawnInterval(wave) * themeDef.spawnIntervalMult;
    },
    refill(dt) {
      if (dt <= 0 || budgetRemaining <= 0) return;
      const add = Math.min(budgetRemaining, refillRate * dt);
      credits += add;
      budgetRemaining -= add;
    },
    // Guaranteed encounter spawns are NEVER blocked by budget, but they still
    // charge against the wave's budget pool so they replace ordinary capacity.
    chargeGuaranteed(kind) {
      const cost = enemyCost(kind);
      guaranteedCost += cost;
      if (credits >= cost) {
        credits -= cost;
        spent += cost;
      } else {
        const fromCredits = credits;
        const shortfall = cost - fromCredits;
        credits = 0;
        const fromRemaining = Math.min(budgetRemaining, shortfall);
        budgetRemaining -= fromRemaining;
        spent += fromCredits + fromRemaining;
      }
      return cost;
    },
    pickNext({ types = ALL_TYPES, activeByKind = null } = {}) {
      if (savingFor) {
        const entry = ENEMY_COSTS[savingFor];
        const capped = !entry || (activeByKind && (activeByKind[savingFor] || 0) >= entry.maxActive);
        if (capped || entry.cost > credits + budgetRemaining + 1e-9) {
          savingFor = null;
        } else if (credits + 1e-9 < entry.cost) {
          return null;
        } else {
          const kind = savingFor;
          savingFor = null;
          const cost = entry.cost;
          credits = Math.max(0, credits - cost);
          spent += cost;
          const affixes = rollAffixes(kind, wave, themeDef, random);
          return { kind, cost, affixes };
        }
      }
      if (themeDef.saveChance > 0) {
        const target = pickEliteTarget(types, activeByKind);
        if (target && random() < themeDef.saveChance) {
          savingFor = target;
          return null;
        }
      }
      const kind = pickEnemyKind(types, wave, random, {
        budget: credits,
        theme: themeDef,
        activeByKind,
        saveChance: 0
      });
      if (!kind) return null;
      const cost = enemyCost(kind);
      if (cost > credits + 1e-9) return null;
      credits = Math.max(0, credits - cost);
      spent += cost;
      const affixes = rollAffixes(kind, wave, themeDef, random);
      return { kind, cost, affixes };
    },
    pickGuaranteedKind({ types = ALL_TYPES, activeByKind = null } = {}) {
      // Guaranteed spawns with no explicit kind pick from unlocked kinds using
      // theme weights (ignoring budget so they are never blocked).
      const kind = pickEnemyKind(types, wave, random, {
        budget: Infinity,
        theme: themeDef,
        activeByKind,
        saveChance: 0
      }) || 'lag';
      const cost = this.chargeGuaranteed(kind);
      const affixes = rollAffixes(kind, wave, themeDef, random);
      return { kind, cost, affixes };
    },
    rollAffixesFor(kind) {
      return rollAffixes(kind, wave, themeDef, random);
    },
    getState() {
      return {
        wave,
        theme: themeDef.id,
        totalBudget,
        spent: +spent.toFixed(4),
        guaranteedCost: +guaranteedCost.toFixed(4),
        credits: +credits.toFixed(4),
        budgetRemaining: +budgetRemaining.toFixed(4)
      };
    }
  };
}

// Pure wave simulator: returns the deterministic spawn list for (wave, theme, random)
// without instantiating the canvas engine. Never mutates global state or calls Math.random
// when a custom random function is provided.
export function simulateWave(wave, theme = 'standard', random = Math.random) {
  const themeDef = themeById(theme);
  const duration = waveDuration(wave);
  const cap = maxActiveEnemies(wave);
  const encounter = createEncounterDirector(wave, random);
  const director = createWaveDirector({ wave, theme: themeDef, random });
  const dt = 1 / 60;
  const interval = director.spawnInterval();
  const doubleChance = spawnDoubleChance(wave);
  const spawns = [];

  // Model a simple active-enemy list with realistic average lifetimes so
  // maxActiveEnemies and per-kind caps behave like a live wave.
  const active = [];
  const activeByKind = () => {
    const counts = {};
    for (const a of active) counts[a.kind] = (counts[a.kind] || 0) + 1;
    return counts;
  };
  const avgLifeFor = kind => {
    const entry = ENEMY_COSTS[kind];
    if (!entry) return 5;
    if (entry.tags.includes('elite')) return 12;
    if (entry.tags.includes('tank')) return 7;
    return 4;
  };

  let spawnTimer = 0;
  const steps = Math.round(duration / dt);
  for (let step = 0; step < steps; step++) {
    const elapsed = +(step * dt).toFixed(4);
    for (let i = active.length - 1; i >= 0; i--) {
      active[i].ttl -= dt;
      if (active[i].ttl <= 0) active.splice(i, 1);
    }
    director.refill(dt);

    const requests = encounter.next(elapsed, active.length, cap, 0);
    for (const req of requests) {
      if (active.length >= cap) break;
      const counts = activeByKind();
      let picked;
      if (req.kind) {
        const maxK = ENEMY_COSTS[req.kind]?.maxActive ?? Infinity;
        if ((counts[req.kind] || 0) >= maxK) continue;
        const cost = director.chargeGuaranteed(req.kind);
        picked = { kind: req.kind, cost, affixes: director.rollAffixesFor(req.kind) };
      } else {
        picked = director.pickGuaranteedKind({ types: ALL_TYPES, activeByKind: counts });
      }
      active.push({ kind: picked.kind, ttl: avgLifeFor(picked.kind) });
      spawns.push({ time: elapsed, kind: picked.kind, cost: picked.cost, tag: req.tag || 'guaranteed', affixes: picked.affixes });
    }

    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      const reserved = encounter.reserved();
      if (active.length < cap - reserved) {
        const picked = director.pickNext({ types: ALL_TYPES, activeByKind: activeByKind() });
        if (picked) {
          active.push({ kind: picked.kind, ttl: avgLifeFor(picked.kind) });
          spawns.push({ time: elapsed, kind: picked.kind, cost: picked.cost, tag: 'ordinary', affixes: picked.affixes });
        }
        if (random() < doubleChance && active.length < cap - reserved) {
          const second = director.pickNext({ types: ALL_TYPES, activeByKind: activeByKind() });
          if (second) {
            active.push({ kind: second.kind, ttl: avgLifeFor(second.kind) });
            spawns.push({ time: elapsed, kind: second.kind, cost: second.cost, tag: 'double', affixes: second.affixes });
          }
        }
      }
      spawnTimer = interval;
    }
  }

  const state = director.getState();
  return {
    wave,
    theme: themeDef.id,
    duration,
    totalBudget: state.totalBudget,
    spent: state.spent,
    guaranteedCost: state.guaranteedCost,
    spawns
  };
}