import { PASSIVE_CATALOG } from '@/game/data/passiveCatalog';

// Tag-based per-technician weighting for shop catalog passives. Every catalog
// entry stays eligible (weight >= 1) while entries matching a technician's
// preferred tags appear proportionally more often.
export const TECHNICIAN_PASSIVE_TAGS = Object.freeze({
  oracle: ['ranged', 'range', 'precision', 'crit', 'signal'],
  don: ['defense', 'hp', 'armor', 'sustain', 'engineering'],
  admin: ['dodge', 'mobility', 'economy', 'sustain', 'signal'],
  engineer: ['engineering', 'turrets', 'defense', 'tempo', 'craft'],
  veteran: ['offense', 'melee', 'crit', 'craft', 'knockback'],
  clone: ['tempo', 'mobility', 'cleanliness', 'economy', 'luck'],
  nomad: ['mobility', 'dodge', 'luck', 'crit', 'tempo'],
  isr: ['signal', 'sustain', 'economy', 'harvesting', 'range']
});

export function passivePoolFor(characterId) {
  const preferred = TECHNICIAN_PASSIVE_TAGS[characterId] || ['offense', 'defense'];
  const weighted = [];
  for (const entry of PASSIVE_CATALOG) {
    const matches = entry.tags.filter(t => preferred.includes(t)).length;
    const copies = 1 + matches;
    for (let i = 0; i < copies; i++) weighted.push(entry);
  }
  return weighted;
}