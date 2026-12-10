import { DITCH } from '@/game/combat/ditchWitch';
import { APPARITION } from '@/game/combat/coneAttack';
import { PETE } from '@/game/data/bosses';

// Data-driven spawn cost, unlock wave, tags, base weight, and per-kind cap.
// Preserves the exact unlock waves and relative frequencies of the legacy picker:
// lag/packet 1, jitter 2, dirty/bend/crosstalk 4, attenuation/ditch 6, pete 11;
// peteMini and bosses are never eligible via the ordinary picker (weight 0).
export const ENEMY_COSTS = Object.freeze({
  lag: Object.freeze({ cost: 1, minWave: 1, tags: Object.freeze(['swarm']), weight: 1.0, maxActive: Infinity }),
  packet: Object.freeze({ cost: 1.5, minWave: 1, tags: Object.freeze(['tank']), weight: 1.0, maxActive: Infinity }),
  jitter: Object.freeze({ cost: 1.5, minWave: 2, tags: Object.freeze(['swarm']), weight: 0.4, maxActive: Infinity }),
  dirty: Object.freeze({ cost: 2, minWave: 4, tags: Object.freeze(['tank']), weight: 0.7, maxActive: Infinity }),
  crosstalk: Object.freeze({ cost: 1.5, minWave: 4, tags: Object.freeze(['swarm']), weight: 1.0, maxActive: Infinity }),
  bend: Object.freeze({ cost: 3, minWave: 4, tags: Object.freeze(['ranged', 'elite']), weight: 0.45, maxActive: Infinity }),
  attenuation: Object.freeze({ cost: 5, minWave: APPARITION.wave, tags: Object.freeze(['ranged', 'elite']), weight: 0.25, maxActive: APPARITION.maxActive }),
  ditch: Object.freeze({ cost: 4, minWave: DITCH.wave, tags: Object.freeze(['tank', 'ranged', 'elite']), weight: 0.4, maxActive: DITCH.maxActive }),
  pete: Object.freeze({ cost: 7, minWave: PETE.minWave, tags: Object.freeze(['tank', 'elite']), weight: 0.28, maxActive: Infinity }),
  peteMini: Object.freeze({ cost: 0, minWave: Infinity, tags: Object.freeze(['swarm']), weight: 0, maxActive: PETE.miniCap }),
  squirrel: Object.freeze({ cost: 0, minWave: 20, tags: Object.freeze(['boss']), weight: 0, maxActive: 1 }),
  rous: Object.freeze({ cost: 0, minWave: 30, tags: Object.freeze(['boss']), weight: 0, maxActive: 1 })
});

export const enemyCostEntry = kind => ENEMY_COSTS[kind] || null;
export const enemyCost = kind => ENEMY_COSTS[kind]?.cost ?? 1;
export const isEliteKind = kind => !!ENEMY_COSTS[kind]?.tags.includes('elite');
export const isBossKind = kind => !!ENEMY_COSTS[kind]?.tags.includes('boss');