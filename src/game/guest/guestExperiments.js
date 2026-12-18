import { createSeededRandom } from '@/game/combat/spawnDirector';

// GUEST-ONLY EXPERIMENTS. Off by default, isolated, and never referenced by
// the signed-in solo, daily or co-op paths. Gameplay rolls are seeded from the
// guest run seed; cosmetics stay independent of the roll.
export const EXPERIMENTS_DEFAULT = Object.freeze({ synergies: false, workOrders: false });

export function experimentState(prefs) {
  return {
    synergies: Boolean(prefs?.experiments?.synergies),
    workOrders: Boolean(prefs?.experiments?.workOrders)
  };
}

export const DEPARTMENTS_SYNERGY = Object.freeze([
  { id: 'plant', name: 'Outside Plant', perk: 'Barricades and turrets last one extra shop break.' },
  { id: 'optical', name: 'Optical Test', perk: 'Rerolling the shop costs one less the first time each run.' },
  { id: 'support', name: 'Customer Support', perk: 'The first level-up each run offers four choices.' },
  { id: 'dispatch', name: 'Dispatch', perk: 'Dispatch callbacks arrive a little more often.' }
]);

export const WORK_ORDERS = Object.freeze([
  {
    id: 'protect-truck',
    title: 'Protect the truck',
    brief: 'Keep the bucket truck intact until the wave clears.',
    reward: 'Optional bonus shop reroll',
    rewardType: 'reroll'
  },
  {
    id: 'visit-cabinet',
    title: 'Visit the splice cabinet',
    brief: 'Stand near the planted splice cabinet at least once this wave.',
    reward: 'Optional bonus shop reroll',
    rewardType: 'reroll'
  }
]);

// Seeded per wave: the same guest run seed and wave always roll the same work
// order, so a party replay is reproducible.
export function rollGuestWorkOrder(seed, wave, enabled = false) {
  if (!enabled) return null;
  const random = createSeededRandom(`guest-work-order:${seed}:${wave}`);
  const roll = random();
  if (roll < 0.45) return null; // not every wave gets a work order
  return WORK_ORDERS[Math.floor(random() * WORK_ORDERS.length)] || WORK_ORDERS[0];
}

// Cosmetic layer: department label for a technician. Never feeds the score.
export function departmentFor(characterId) {
  const map = { nomad: 'plant', veteran: 'plant', oracle: 'optical', don: 'dispatch', admin: 'dispatch', engineer: 'plant', clone: 'support', isr: 'support' };
  return map[characterId] || 'plant';
}