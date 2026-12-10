// Pure leaf data module (no internal imports) so itemScaling, generation, and
// UI modules can all import it without circular dependencies.
const STAT_LABELS = Object.freeze({
  damage: 'Damage',
  attackSpeed: 'Attack Speed',
  speed: 'Move Speed',
  range: 'Reach modifier',
  crit: 'Crit Chance',
  dodge: 'Dodge',
  lifeSteal: 'Signal Recovery',
  instakill: 'Instakill Chance',
  maxHp: 'Jacket Integrity',
  armor: 'Jacket Protection',
  regen: 'HP Regen',
  signalStrength: 'Signal Integrity',
  spliceQuality: 'Splice Quality',
  cleanliness: 'Cleanliness',
  engineering: 'Engineering',
  harvesting: 'Harvesting',
  luck: 'Luck',
  knockback: 'Knockback',
  pierce: 'Pierce'
});

// Tunable drawback tier scaling: upsides scale by full tier power (1 / 1.35 /
// 1.85 / 2.5 / 3.4), while drawbacks scale gently so combining makes a tradeoff
// progressively more rewarding without erasing the item's identity.
export const DRAWBACK_SCALE_FACTOR = 0.35;
export const drawbackScale = power => 1 + (power - 1) * DRAWBACK_SCALE_FACTOR;

export const RATIO_BAND = Object.freeze({ min: 1.6, max: 2.2 });

// Value of 1 raw unit of each stat in common "power units" (1 unit ≈ +1% direct
// combat multiplier). Used to audit every shop passive's upside/downside ratio.
export const STAT_WEIGHTS = Object.freeze({
  damage: 100,
  attackSpeed: 100,
  speed: 100,
  range: 85,
  crit: 100,
  dodge: 120,
  lifeSteal: 200,
  instakill: 400,
  maxHp: 0.5,
  armor: 2,
  regen: 4,
  signalStrength: 0.9,
  spliceQuality: 0.8,
  cleanliness: 0.7,
  engineering: 0.9,
  harvesting: 0.9,
  luck: 0.8,
  knockback: 1.2,
  pierce: 4
});

const mod = (stat, value, drawback = false) =>
  Object.freeze({
    stat,
    label: STAT_LABELS[stat] || stat,
    value,
    ...(drawback ? { drawback: true } : {})
  });

// Fixed catalog of 28 named shop passives. Every item keeps an existing pun
// name (mapped in toolAtlas.js), pairs at least one upside with a real
// downside (`drawback: true`), and uses only existing stats / SPECIAL_EFFECTS.
export const PASSIVE_CATALOG = Object.freeze([
  // ── Core trade-off gear (17) ────────────────────────────────────────────────
  Object.freeze({
    id: 'hard-hats',
    name: 'Hard Hats',
    icon: '◆',
    tags: ['defense', 'armor'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('armor', 3), mod('speed', -0.03, true)],
    special: null,
    desc: 'ANSI-rated plastic dome. Keeps falling splice trays off your skull, slows your strut.'
  }),
  Object.freeze({
    id: 'safety-vests',
    name: 'Safety Vests',
    icon: '◆',
    tags: ['defense', 'signal'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('signalStrength', 6), mod('attackSpeed', -0.03, true)],
    special: null,
    desc: 'High-vis mesh with twelve pockets. Easy to spot, slightly snags your swing.'
  }),
  Object.freeze({
    id: 'test-set-battery',
    name: 'Test Set Battery',
    icon: '◆',
    tags: ['tempo', 'offense'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('attackSpeed', 0.07), mod('maxHp', -7, true)],
    special: null,
    desc: 'Spicy lithium brick fresh off the truck charger. Fires faster, warms your jacket.'
  }),
  Object.freeze({
    id: 'cable-lube',
    name: 'Cable Lube',
    icon: '◆',
    tags: ['mobility', 'dodge'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('speed', 0.04), mod('armor', -1, true)],
    special: null,
    desc: 'Clear pulling gel on everything including your boots. Slippery in both senses.'
  }),
  Object.freeze({
    id: 'vault-pump',
    name: 'Vault Pump',
    icon: '◆',
    tags: ['sustain', 'defense'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('regen', 1.4), mod('speed', -0.03, true)],
    special: null,
    desc: 'Drains flooded handholes and keeps you upright, if you do not mind lugging the hose.'
  }),
  Object.freeze({
    id: 'utility-locates',
    name: 'Utility Locates',
    icon: '◆',
    tags: ['economy', 'luck'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('luck', 7), mod('damage', -0.03, true)],
    special: null,
    desc: 'Spray-painted flags pointing straight to the good scrap. Less time swinging.'
  }),
  Object.freeze({
    id: 'label-maker',
    name: 'Label Maker',
    icon: '◆',
    tags: ['engineering', 'turrets'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('engineering', 6), mod('damage', -0.03, true)],
    special: null,
    desc: 'Every sentry gets a laminated asset tag. Your personal tool takes a back seat.'
  }),
  Object.freeze({
    id: 'launch-reel',
    name: 'Launch Reel',
    icon: '◆',
    tags: ['range', 'ranged'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('range', 0.06), mod('speed', -0.03, true)],
    special: null,
    desc: 'One kilometer of spool strapped to your hip. Reaches farther, corners wider.'
  }),
  Object.freeze({
    id: 'tone-generator',
    name: 'Tone Generator',
    icon: '◆',
    tags: ['crit', 'precision'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('crit', 0.05), mod('maxHp', -5, true)],
    special: null,
    desc: 'Pinpoints the exact pair to strike. The screech takes years off your shift.'
  }),
  Object.freeze({
    id: 'heat-shrinks',
    name: 'Heat Shrinks',
    icon: '◆',
    tags: ['offense', 'melee'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('damage', 0.06), mod('range', -0.04, true)],
    special: null,
    desc: 'Tighter sleeves, hotter welds. Packs a punch if you work up close.'
  }),
  Object.freeze({
    id: 'rack-mount-snacks',
    name: 'Rack-Mount Snacks',
    icon: '◆',
    tags: ['sustain', 'hp'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('maxHp', 11), mod('attackSpeed', -0.03, true)],
    special: null,
    desc: 'Stale pretzels bolted into slot 2U. Keeps you standing; hard to chew and shoot.'
  }),
  Object.freeze({
    id: 'fusion-splice-protectors',
    name: 'Fusion Splice Protectors',
    icon: '◆',
    tags: ['defense', 'craft'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('armor', 2), mod('spliceQuality', 2), mod('attackSpeed', -0.03, true)],
    special: null,
    desc: 'Steel-rod reinforcement for every weld. Methodical work beats sloppy haste.'
  }),
  Object.freeze({
    id: 'cleaning-wipes',
    name: 'Cleaning Wipes',
    icon: '◆',
    tags: ['cleanliness', 'offense'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('cleanliness', 8), mod('attackSpeed', -0.03, true)],
    special: null,
    desc: 'Lint-free ferrule wipes. Melts dirty impairments, pauses between shots to polish.'
  }),
  Object.freeze({
    id: 'connector-boots',
    name: 'Connector Boots',
    icon: '◆',
    tags: ['mobility', 'dodge'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('dodge', 0.03), mod('speed', 0.02), mod('maxHp', -6, true)],
    special: null,
    desc: 'Flexible strain-relief kicks built for sidestepping trouble, not soaking it.'
  }),
  Object.freeze({
    id: 'service-loops',
    name: 'Service Loops',
    icon: '◆',
    tags: ['economy', 'harvesting'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('harvesting', 6), mod('speed', -0.03, true)],
    special: null,
    desc: 'Extra slack coiled in every pedestal. Pays out big at wave end, drags on your heels.'
  }),
  Object.freeze({
    id: 'safety-glasses',
    name: 'Safety Glasses',
    icon: '◆',
    tags: ['precision', 'ranged', 'crit'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('crit', 0.03), mod('range', 0.03), mod('maxHp', -6, true)],
    special: null,
    desc: 'Laser-rated tinted lenses. Crisp target acquisition with zero impact padding.'
  }),
  Object.freeze({
    id: 'dust-caps',
    name: 'Dust Caps',
    icon: '◆',
    tags: ['craft', 'cleanliness'],
    baseCost: 24,
    buildDefining: false,
    mods: [mod('spliceQuality', 4), mod('cleanliness', 4), mod('range', -0.04, true)],
    special: null,
    desc: 'Little plastic plugs kept religiously on every port. Cleaner splices, shorter reach.'
  }),

  // ── Build-defining gear (11 of 28 ≈ 39.3%) ──────────────────────────────────
  Object.freeze({
    id: 'otdr-launch-cables',
    name: 'OTDR Launch Cables',
    icon: '◆',
    tags: ['range', 'ranged', 'build-defining'],
    baseCost: 32,
    buildDefining: true,
    mods: [mod('range', 0.1), mod('pierce', 1), mod('speed', -0.07, true)],
    special: null,
    desc: 'Dead-zone buster with a full kilometer drum. Shoots through lines, anchors your boots.'
  }),
  Object.freeze({
    id: 'weatherproof-closure',
    name: 'Weatherproof Closure',
    icon: '◆',
    tags: ['defense', 'hp', 'armor', 'build-defining'],
    baseCost: 32,
    buildDefining: true,
    mods: [mod('maxHp', 18), mod('armor', 3), mod('attackSpeed', -0.08, true)],
    special: null,
    desc: 'Pressurized dome sealed with six bolts. Turns your jacket into a bunker at slower tempo.'
  }),
  Object.freeze({
    id: 'slack-coils',
    name: 'Slack Coils',
    icon: '◆',
    tags: ['mobility', 'dodge', 'build-defining'],
    baseCost: 30,
    buildDefining: true,
    mods: [mod('speed', 0.09), mod('dodge', 0.04), mod('damage', -0.07, true)],
    special: 'Gain a brief speed boost when hit',
    desc: 'Bungee-looped service slack for permanent kiting. Hard to catch, softer hits.'
  }),
  Object.freeze({
    id: 'ipa-pens',
    name: 'IPA Pens',
    icon: '◆',
    tags: ['sustain', 'cleanliness', 'offense', 'build-defining'],
    baseCost: 32,
    buildDefining: true,
    mods: [mod('lifeSteal', 0.03), mod('cleanliness', 6), mod('maxHp', -12, true)],
    special: 'Repairs restore Jacket Integrity',
    desc: '99% isopropyl swabs that keep you alive through constant hits, just never stop firing.'
  }),
  Object.freeze({
    id: 'buffer-tubes',
    name: 'Buffer Tubes',
    icon: '◆',
    tags: ['offense', 'tempo', 'build-defining'],
    baseCost: 32,
    buildDefining: true,
    mods: [mod('damage', 0.11), mod('attackSpeed', 0.04), mod('maxHp', -16, true)],
    special: null,
    desc: 'Stripped-down glass-cannon conduit. Screaming output inside paper-thin cladding.'
  }),
  Object.freeze({
    id: 'strength-members',
    name: 'Strength Members',
    icon: '◆',
    tags: ['defense', 'melee', 'knockback', 'build-defining'],
    baseCost: 32,
    buildDefining: true,
    mods: [mod('armor', 4), mod('knockback', 4), mod('speed', -0.07, true)],
    special: 'Critical hits knock impairments backward',
    desc: 'Aramid steel core woven straight into your belt. Shoves crowds back, weighs a ton.'
  }),
  Object.freeze({
    id: 'ribbon-fan-out',
    name: 'Ribbon Fan-Out',
    icon: '◆',
    tags: ['engineering', 'turrets', 'build-defining'],
    baseCost: 32,
    buildDefining: true,
    mods: [mod('engineering', 12), mod('spliceQuality', 4), mod('damage', -0.07, true)],
    special: 'Turrets inherit extra Splice Quality',
    desc: 'Twelve-strand breakout built for sentry fleets. Your turrets sing; your hand tools whisper.'
  }),
  Object.freeze({
    id: 'mystery-pigtail',
    name: 'Mystery Pigtail',
    icon: '◆',
    tags: ['crit', 'luck', 'build-defining'],
    baseCost: 30,
    buildDefining: true,
    mods: [mod('crit', 0.08), mod('instakill', 0.01), mod('armor', -3, true)],
    special: null,
    desc: 'Unlabeled factory lead from the bottom of the bin. Lethal spikes, zero safety certification.'
  }),
  Object.freeze({
    id: 'emergency-jumper',
    name: 'Emergency Jumper',
    icon: '◆',
    tags: ['tempo', 'mobility', 'melee', 'build-defining'],
    baseCost: 30,
    buildDefining: true,
    mods: [mod('attackSpeed', 0.1), mod('speed', 0.04), mod('range', -0.08, true)],
    special: null,
    desc: 'Hot-patched three-foot cord. Blistering frantic pace if you stay in their face.'
  }),
  Object.freeze({
    id: 'pedestal-key',
    name: 'Pedestal Key',
    icon: '◆',
    tags: ['economy', 'harvesting', 'luck', 'build-defining'],
    baseCost: 30,
    buildDefining: true,
    mods: [mod('harvesting', 10), mod('luck', 6), mod('attackSpeed', -0.07, true)],
    special: 'Enemies occasionally drop bonus Signal',
    desc: 'Master hex wrench to every cabinet on the route. Greed pays well if you survive the wave.'
  }),
  Object.freeze({
    id: 'handhole-lid',
    name: 'Handhole Lid',
    icon: '◆',
    tags: ['defense', 'sustain', 'signal', 'build-defining'],
    baseCost: 34,
    buildDefining: true,
    mods: [mod('regen', 2.2), mod('signalStrength', 6), mod('range', -0.08, true)],
    special: 'First hit each wave is politely declined',
    desc: 'Cast-iron vault cover strapped to your forearm. Shrugs off opening blows, cramps your reach.'
  })
]);

const BY_ID = new Map(PASSIVE_CATALOG.map(entry => [entry.id, entry]));
const BY_NAME = new Map(PASSIVE_CATALOG.map(entry => [entry.name, entry]));

export const passiveById = id => BY_ID.get(id) || null;
export const passiveByName = name => BY_NAME.get(name) || null;

// Computes upside power units, downside power units, and upside/downside ratio
// for any passive item or mod array using STAT_WEIGHTS.
export function auditPassiveValue(itemOrMods) {
  const list = Array.isArray(itemOrMods) ? itemOrMods : itemOrMods?.mods || [];
  let upside = 0;
  let downside = 0;
  for (const m of list) {
    const w = STAT_WEIGHTS[m.stat] ?? 0;
    const mag = Math.abs(m.value) * w;
    if (m.drawback || m.value < 0) downside += mag;
    else upside += mag;
  }
  return {
    upside: +upside.toFixed(4),
    downside: +downside.toFixed(4),
    ratio: downside > 0 ? +(upside / downside).toFixed(4) : Infinity
  };
}