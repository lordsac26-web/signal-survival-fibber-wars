import { STAT_INFO, charStatText } from '@/game/data/stats';

// Employee ID card content for the guest roster. Departments, quotes and the
// three headline stat bars are presentation only — every number is read
// straight from the character data so a card can never drift from the game.

export const DEPARTMENTS = Object.freeze({
  nomad: 'Night Route • Zone 4',
  veteran: 'Outside Plant • 30 Years',
  oracle: 'Optical Test • Lab',
  don: 'Dispatch • Front Desk',
  admin: 'Management • Meetings',
  engineer: 'Splice & Repair • Field',
  clone: 'Contract Labor • Temp',
  isr: 'Customer Support • Tier 1'
});

export const QUOTES = Object.freeze({
  nomad: 'Every all-night deli is a valid route.',
  veteran: "They don't make them like this anymore.",
  oracle: '19.742 km. I told everyone.',
  don: 'Your emergency is very important to someone else.',
  admin: 'This could have been an email.',
  engineer: 'Fix it. Coffee it. Repeat.',
  clone: 'Technically on the payroll.',
  isr: 'Please hold. Please keep holding.'
});

// Three headline bars per technician: the numbers the player actually feels.
const BAR_STATS = Object.freeze({
  nomad: ['maxHp', 'speed', 'luck'],
  veteran: ['maxHp', 'damage', 'armor'],
  oracle: ['maxHp', 'range', 'luck'],
  don: ['maxHp', 'armor', 'regen'],
  admin: ['maxHp', 'dodge', 'damage'],
  engineer: ['maxHp', 'speed', 'engineering'],
  clone: ['maxHp', 'speed', 'cleanliness'],
  isr: ['maxHp', 'regen', 'signalStrength']
});

// Reference maxima so a bar reads as a proportion of the roster's best.
const MAXIMA = Object.freeze({
  maxHp: 220, speed: 300, luck: 24, damage: 1.08, armor: 4,
  range: 1.35, regen: 3, dodge: 0.3, engineering: 10,
  cleanliness: 0, signalStrength: 15
});

function barRatio(stat, value) {
  if (stat === 'cleanliness') {
    // Cleanliness starts negative for the Clone; show magnitude against 40.
    return Math.min(1, Math.abs(value) / 40);
  }
  const max = MAXIMA[stat] || 1;
  return Math.max(0, Math.min(1, value / max));
}

export function techIdCard(character) {
  const c = character;
  const stats = c.stats || {};
  const ids = BAR_STATS[c.id] || ['maxHp', 'damage', 'speed'];
  const bars = ids.map(stat => {
    const value = stats[stat] ?? 0;
    const info = STAT_INFO[stat] || { label: stat, kind: 'flat' };
    return {
      stat,
      label: info.label,
      exact: charStatText(stat, value),
      ratio: barRatio(stat, value)
    };
  });
  return {
    department: DEPARTMENTS[c.id] || 'Field Operations',
    quote: QUOTES[c.id] || c.tag,
    bars,
    signature: {
      name: c.special?.name || 'Signature',
      desc: c.special?.desc || '',
      cooldown: c.special?.cooldown || 0
    }
  };
}