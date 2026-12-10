import { isBossKind, isEliteKind } from '@/game/data/enemyCosts';

// Elite affixes applied on top of scaledEnemy (base stat scaling untouched).
// Bosses never receive affixes; max 1 affix before wave 15, up to 2 at wave 15+.
export const ELITE_AFFIXES = Object.freeze({
  shielded: Object.freeze({
    id: 'shielded',
    name: 'Shielded',
    short: 'SHD',
    color: '#38bdf8',
    shieldPct: 0.45
  }),
  fast: Object.freeze({
    id: 'fast',
    name: 'Fast',
    short: 'FST',
    color: '#facc15',
    speedMult: 1.32,
    hpMult: 0.85
  }),
  splitting: Object.freeze({
    id: 'splitting',
    name: 'Splitting',
    short: 'SPL',
    color: '#c084fc',
    splitCount: 2,
    splitHpPct: 0.35,
    splitRadiusMult: 0.72
  })
});

export const ELITE_AFFIX_IDS = Object.freeze(Object.keys(ELITE_AFFIXES));

export const AFFIX_RULES = Object.freeze({
  minWave: 4,
  baseChance: 0.14,
  chancePerWave: 0.022,
  maxBaseChance: 0.60,
  maxTotalChance: 0.85,
  secondAffixWave: 15,
  secondBaseChance: 0.15,
  secondPerWave: 0.02,
  maxSecondChance: 0.45
});

export function affixChance(wave, theme = null) {
  if (wave < AFFIX_RULES.minWave) return 0;
  const base = Math.min(AFFIX_RULES.maxBaseChance, AFFIX_RULES.baseChance + (wave - AFFIX_RULES.minWave) * AFFIX_RULES.chancePerWave);
  const bonus = theme?.affixBonus || 0;
  return Math.max(0, Math.min(AFFIX_RULES.maxTotalChance, base + bonus));
}

export function secondAffixChance(wave, theme = null) {
  if (wave < AFFIX_RULES.secondAffixWave) return 0;
  const base = Math.min(AFFIX_RULES.maxSecondChance, AFFIX_RULES.secondBaseChance + (wave - AFFIX_RULES.secondAffixWave) * AFFIX_RULES.secondPerWave);
  const bonus = Math.max(0, (theme?.affixBonus || 0) * 0.5);
  return Math.max(0, Math.min(AFFIX_RULES.maxSecondChance, base + bonus));
}

// Pure affix roll using only the passed random function.
export function rollAffixes(kind, wave, theme = null, random = Math.random) {
  if (!kind || kind === 'peteMini' || isBossKind(kind) || !isEliteKind(kind)) return [];
  const firstChance = affixChance(wave, theme);
  if (firstChance <= 0 || random() >= firstChance) return [];
  const firstIdx = Math.min(ELITE_AFFIX_IDS.length - 1, Math.floor(random() * ELITE_AFFIX_IDS.length));
  const picked = [ELITE_AFFIX_IDS[firstIdx]];
  if (wave >= AFFIX_RULES.secondAffixWave) {
    const secondChance = secondAffixChance(wave, theme);
    if (secondChance > 0 && random() < secondChance) {
      const remaining = ELITE_AFFIX_IDS.filter(id => id !== picked[0]);
      const secondIdx = Math.min(remaining.length - 1, Math.floor(random() * remaining.length));
      picked.push(remaining[secondIdx]);
    }
  }
  return picked;
}

// Applies rolled affixes onto a spawned enemy instance on top of scaledEnemy.
export function applyAffixes(enemy, affixes = []) {
  enemy.affixes = Array.isArray(affixes) ? [...affixes] : [];
  enemy.shield = 0;
  enemy.maxShield = 0;
  enemy.splitChild = false;
  if (!enemy.affixes.length) return enemy;
  if (enemy.affixes.includes('fast')) {
    enemy.speed *= ELITE_AFFIXES.fast.speedMult;
    enemy.hp *= ELITE_AFFIXES.fast.hpMult;
    enemy.max = enemy.hp;
  }
  if (enemy.affixes.includes('shielded')) {
    enemy.maxShield = Math.max(1, Math.round(enemy.max * ELITE_AFFIXES.shielded.shieldPct));
    enemy.shield = enemy.maxShield;
  }
  return enemy;
}