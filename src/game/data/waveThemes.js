// Wave themes shape the spawn director's tag weights, cadence, elite saving,
// and affix frequency without touching enemy HP curves or active caps.
export const WAVE_THEMES = Object.freeze({
  standard: Object.freeze({
    id: 'standard',
    name: 'Standard Shift',
    tagline: 'Routine fiber faults across the whole plant.',
    icon: '📡',
    accent: 'text-game-signal',
    badgeClass: 'border-game-signal/35 bg-game-signal/10',
    tagWeights: Object.freeze({}),
    spawnIntervalMult: 1.0,
    budgetMult: 1.0,
    saveChance: 0.10,
    affixBonus: 0,
    weight: 1.0
  }),
  swarm: Object.freeze({
    id: 'swarm',
    name: 'Packet Storm',
    tagline: 'Tiny drops flooding every port at once.',
    icon: '⚡',
    accent: 'text-amber-300',
    badgeClass: 'border-amber-400/35 bg-amber-400/10',
    tagWeights: Object.freeze({ swarm: 3.0, tank: 0.65, elite: 0.5 }),
    spawnIntervalMult: 0.72,
    budgetMult: 1.05,
    saveChance: 0.03,
    affixBonus: -0.05,
    weight: 1.0
  }),
  elite: Object.freeze({
    id: 'elite',
    name: 'Escalation Ticket',
    tagline: 'Management sent the heavy hitters. Fewer bodies, bigger headaches.',
    icon: '🛡',
    accent: 'text-rose-300',
    badgeClass: 'border-rose-400/35 bg-rose-400/10',
    tagWeights: Object.freeze({ elite: 3.0, tank: 2.0, swarm: 0.35 }),
    spawnIntervalMult: 1.25,
    budgetMult: 1.15,
    saveChance: 0.40,
    affixBonus: 0.25,
    weight: 0.85
  }),
  ranged: Object.freeze({
    id: 'ranged',
    name: 'Cross-Talk Surge',
    tagline: 'Interference from across the aisle. Watch the cones and rings.',
    icon: '🎯',
    accent: 'text-violet-300',
    badgeClass: 'border-violet-400/35 bg-violet-400/10',
    tagWeights: Object.freeze({ ranged: 3.0, swarm: 0.85 }),
    spawnIntervalMult: 1.0,
    budgetMult: 1.05,
    saveChance: 0.20,
    affixBonus: 0.05,
    weight: 0.9
  })
});

export const WAVE_THEME_LIST = Object.freeze(Object.values(WAVE_THEMES));

export function themeById(theme) {
  if (!theme) return WAVE_THEMES.standard;
  if (typeof theme === 'object' && theme.id && WAVE_THEMES[theme.id]) return WAVE_THEMES[theme.id];
  return WAVE_THEMES[theme] || WAVE_THEMES.standard;
}

// Compute the theme weight multiplier for an enemy cost entry.
// If any tag is boosted (>1), take the strongest boost so multi-tag elites do
// not double-stack; otherwise if any tag is dampened (<1), take the lowest.
export function themeWeightMultiplier(entry, theme) {
  const weights = theme?.tagWeights;
  if (!entry || !weights) return 1;
  let boost = 1;
  let dampen = 1;
  for (const tag of entry.tags || []) {
    const m = weights[tag];
    if (m === undefined) continue;
    if (m > boost) boost = m;
    if (m < dampen) dampen = m;
  }
  return boost > 1 ? boost : dampen;
}

// Waves 1-3 are always Standard. Never roll the same non-standard theme twice
// in a row. Uses only the passed random function.
export function rollWaveTheme(wave, prevThemeId = null, random = Math.random) {
  if (wave <= 3) return 'standard';
  const prev = typeof prevThemeId === 'object' ? prevThemeId?.id : prevThemeId;
  const pool = WAVE_THEME_LIST.filter(t => t.id === 'standard' || t.id !== prev);
  const total = pool.reduce((sum, t) => sum + t.weight, 0);
  let pick = random() * total;
  for (const t of pool) {
    pick -= t.weight;
    if (pick <= 0) return t.id;
  }
  return pool[pool.length - 1].id;
}

// Deterministic per-wave theme roll derived from run seed + wave number.
export function deterministicWaveTheme(seed, wave, prevThemeId = null) {
  if (wave <= 3) return 'standard';
  let h = 2166136261;
  const str = `${seed ?? 0}:theme:${wave}:${prevThemeId || 'none'}`;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = (h >>> 0) || 1;
  const rand = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return rollWaveTheme(wave, prevThemeId, rand);
}