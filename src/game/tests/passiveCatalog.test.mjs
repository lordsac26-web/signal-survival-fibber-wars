import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PASSIVE_CATALOG,
  STAT_WEIGHTS,
  DRAWBACK_SCALE_FACTOR,
  RATIO_BAND,
  drawbackScale,
  auditPassiveValue,
  passiveById,
  passiveByName
} from '@/game/data/passiveCatalog';
import { PASSIVE_ITEM_TABLE, SPECIAL_EFFECTS, STAT_MOD_POOL, createGenerator } from '@/game/data/generation';
import { PASSIVE_ICON_BY_NAME } from '@/game/art/toolAtlas';
import { TIERS, TIER_IDS, canCombine } from '@/game/items/tiers';
import { scaleItem, normalizeItem } from '@/game/items/itemScaling';
import { createRun, rebuildStats, normalizeRun, STAT_FLOORS } from '@/game/progression/runRules';
import { CHARACTERS, characterById } from '@/game/data/characters';
import { passivePoolFor, TECHNICIAN_PASSIVE_TAGS } from '@/game/shop/rollPools';
import { enterShop } from '@/game/shop/shopRules';
import { withVisitDuplicate } from '@/game/shop/duplicateOffers';
import { upgradeChoices, pickUpgrade } from '@/game/progression/upgradeRules';
import { passiveReferences } from '@/game/data/itemReference';
import { WEAPONS } from '@/game/data/combat';
import { acquireItem } from '@/game/items/acquisition';
import { sellValue, sellItem } from '@/game/shop/selling';
import { itemDeltas, statBreakdown } from '@/game/data/stats';
import { tierPrice } from '@/game/items/tiers';
import { wavePriceMultiplier } from '@/game/shop/economy';
import { validateProfile } from 'profileValidation';

const close = (actual, expected, eps = 1e-5) =>
  assert(Math.abs(actual - expected) <= eps, `${actual} != ${expected}`);

test('catalog audit: size, build-defining share, tradeoffs, uniqueness, icons, and ratio band at every tier', () => {
  assert(PASSIVE_CATALOG.length >= 24 && PASSIVE_CATALOG.length <= 30, `catalog size ${PASSIVE_CATALOG.length}`);
  for (const [stat] of STAT_MOD_POOL) {
    assert(Number.isFinite(STAT_WEIGHTS[stat]) && STAT_WEIGHTS[stat] > 0, `STAT_WEIGHTS missing ${stat}`);
  }

  const buildDefiningCount = PASSIVE_CATALOG.filter(e => e.buildDefining).length;
  const share = buildDefiningCount / PASSIVE_CATALOG.length;
  assert(share >= 0.35 && share <= 0.45, `build-defining share ${share.toFixed(3)} outside ~40%`);

  const ids = new Set();
  const names = new Set();
  const signatures = new Set();

  for (const entry of PASSIVE_CATALOG) {
    assert(entry.id && !ids.has(entry.id), `duplicate/missing id: ${entry.id}`);
    ids.add(entry.id);
    assert(entry.name && !names.has(entry.name), `duplicate/missing name: ${entry.name}`);
    names.add(entry.name);
    assert(PASSIVE_ITEM_TABLE.includes(entry.name), `${entry.name} is in PASSIVE_ITEM_TABLE`);
    assert(PASSIVE_ICON_BY_NAME[entry.name], `${entry.name} has an icon in toolAtlas`);
    assert(Array.isArray(entry.tags) && entry.tags.length > 0, `${entry.id} has tags`);
    assert(typeof entry.desc === 'string' && entry.desc.trim().length > 10, `${entry.id} has flavor text`);
    assert(Number.isFinite(entry.baseCost) && entry.baseCost >= 15, `${entry.id} has valid baseCost`);
    if (entry.special !== null) {
      assert(SPECIAL_EFFECTS.includes(entry.special), `${entry.id} special must be an existing SPECIAL_EFFECTS entry`);
    }

    const upsides = entry.mods.filter(m => !m.drawback && m.value > 0);
    const downsides = entry.mods.filter(m => m.drawback === true && m.value < 0);
    assert(upsides.length >= 1, `${entry.id} needs >= 1 upside`);
    assert(downsides.length >= 1, `${entry.id} needs >= 1 drawback`);
    assert.equal(upsides.length + downsides.length, entry.mods.length, `${entry.id} mods must be cleanly upside or drawback`);

    const sig = JSON.stringify({
      mods: [...entry.mods].map(m => [m.stat, m.value, !!m.drawback]).sort(),
      special: entry.special || null
    });
    assert(!signatures.has(sig), `${entry.id} duplicates another item's stat signature`);
    signatures.add(sig);

    assert.equal(passiveById(entry.id), entry);
    assert.equal(passiveByName(entry.name), entry);

    // Audit ratio at Basic and every higher tier
    const baseAudit = auditPassiveValue(entry.mods);
    assert(
      baseAudit.ratio >= RATIO_BAND.min && baseAudit.ratio <= RATIO_BAND.max,
      `${entry.id} Basic ratio ${baseAudit.ratio} outside [${RATIO_BAND.min}, ${RATIO_BAND.max}]`
    );

    let prevRatio = 0;
    for (const tier of TIER_IDS) {
      const scaled = scaleItem(
        {
          id: `audit-${entry.id}`,
          catalogId: entry.id,
          name: entry.name,
          icon: entry.icon,
          rarity: tier,
          baseCost: entry.baseCost,
          baseStats: { mods: entry.mods.map(m => ({ ...m })) },
          special: entry.special,
          desc: entry.desc
        },
        tier
      );
      const { power } = TIERS[tier];
      const tierFactor = power / drawbackScale(power);
      const tierAudit = auditPassiveValue(scaled);
      assert(
        tierAudit.ratio >= RATIO_BAND.min * tierFactor - 0.01 &&
          tierAudit.ratio <= RATIO_BAND.max * tierFactor + 0.01,
        `${entry.id} tier ${tier} ratio ${tierAudit.ratio} outside scaled band`
      );
      assert(tierAudit.ratio >= prevRatio - 1e-4, `${entry.id} tier ${tier} ratio regressed`);
      prevRatio = tierAudit.ratio;
    }
  }
});

test('scaleItem scales drawbacks by 1 + (power - 1) * DRAWBACK_SCALE_FACTOR from baseStats without double scaling', () => {
  const entry = passiveById('buffer-tubes');
  const baseItem = {
    id: 'bt-1',
    catalogId: entry.id,
    name: entry.name,
    icon: entry.icon,
    rarity: 'common',
    baseCost: entry.baseCost,
    baseStats: { mods: entry.mods.map(m => ({ ...m })) },
    desc: entry.desc
  };

  for (const tier of TIER_IDS) {
    const power = TIERS[tier].power;
    const dbScale = 1 + (power - 1) * DRAWBACK_SCALE_FACTOR;
    const scaled = scaleItem(baseItem, tier);
    assert.equal(scaled.tierVersion, 1);
    for (let i = 0; i < entry.mods.length; i++) {
      const orig = entry.mods[i];
      const expected = orig.value * (orig.drawback ? dbScale : power);
      close(scaled.mods[i].value, expected);
      assert.equal(!!scaled.mods[i].drawback, !!orig.drawback);
    }
    // Idempotence across save/resume and repeated scaleItem calls
    const roundtrip = normalizeItem(JSON.parse(JSON.stringify(scaled)));
    assert.deepEqual(roundtrip, scaled);
    assert.deepEqual(scaleItem(roundtrip, tier), scaled);
  }
});

test('rebuildStats floors prevent stacked worst-case downsides from reaching zero or negative', () => {
  const stackWorst = (charId, catalogId, count = 6, tier = 'overclocked') => {
    const entry = passiveById(catalogId);
    const items = Array.from({ length: count }, (_, i) =>
      scaleItem(
        {
          id: `worst-${catalogId}-${i}`,
          catalogId: entry.id,
          name: entry.name,
          icon: entry.icon,
          rarity: tier,
          baseCost: entry.baseCost,
          baseStats: { mods: entry.mods.map(m => ({ ...m })) }
        },
        tier
      )
    );
    return rebuildStats({ ...createRun(characterById(charId), false, 7, `floor-${charId}-${catalogId}`), items });
  };

  // Damage floor (Admin starts at 0.75)
  const lowDmg = stackWorst('admin', 'slack-coils', 6);
  assert.equal(lowDmg.damage, STAT_FLOORS.damage);
  assert(lowDmg.damage > 0);

  // Attack speed floor (Don starts at 0.85)
  const lowAs = stackWorst('don', 'weatherproof-closure', 6);
  assert.equal(lowAs.attackSpeed, STAT_FLOORS.attackSpeed);
  assert(lowAs.attackSpeed > 0);

  // Speed floor (Don starts at 125)
  const lowSpd = stackWorst('don', 'strength-members', 10);
  assert.equal(lowSpd.speed, STAT_FLOORS.speed);
  assert(lowSpd.speed > 0);

  // Range floor (Admin starts at 1.0)
  const lowRng = stackWorst('admin', 'emergency-jumper', 6);
  assert.equal(lowRng.range, STAT_FLOORS.range);
  assert(lowRng.range > 0);

  // Max HP floor (Oracle starts at 74)
  const lowHp = stackWorst('oracle', 'buffer-tubes', 6);
  assert.equal(lowHp.maxHp, STAT_FLOORS.maxHp);
  assert(lowHp.maxHp > 0);
  assert(lowHp.hp <= lowHp.maxHp && lowHp.hp > 0);

  // Armor floor (Oracle starts at 0)
  const lowArmor = stackWorst('oracle', 'mystery-pigtail', 5);
  assert.equal(lowArmor.armor, STAT_FLOORS.armor);

  // Clone's intentional negative starting cleanliness is preserved
  const clone = createRun(characterById('clone'), false, 7, 'clone-clean');
  assert.equal(clone.cleanliness, -35);
});

test('legacy saved passives (random positive mods, tierVersion:1) load and behave identically without rescaling', () => {
  const base = createRun(characterById('nomad'), false, 42, 'legacy-passive-fixture');
  const legacyItem = {
    id: 'p-123456',
    name: 'Mystery Pigtail',
    icon: '◆',
    rarity: 'epic',
    tierVersion: 1,
    baseCost: 24,
    cost: 58,
    special: 'Enemies occasionally drop bonus Signal',
    specialPower: 1.85,
    baseStats: {
      mods: [
        { stat: 'damage', label: 'Damage %', value: 0.05 },
        { stat: 'armor', label: 'Armor', value: 2 },
        { stat: 'maxHp', label: 'HP', value: 8 }
      ]
    },
    mods: [
      { stat: 'damage', label: 'Damage %', value: 0.0925 },
      { stat: 'armor', label: 'Armor', value: 3.7 },
      { stat: 'maxHp', label: 'HP', value: 14.8 }
    ]
  };
  const raw = { ...base, items: [legacyItem], wave: 4 };
  const normalized = normalizeRun(JSON.parse(JSON.stringify(raw)));
  assert.deepEqual(normalized.items[0], legacyItem);
  close(normalized.damage, base.character.stats.damage + 0.0925);
  close(normalized.armor, base.character.stats.armor + 3.7);
  close(normalized.maxHp, base.character.stats.maxHp + 14.8);
  close(normalized.bonusSignal, 0.15 * 1.85);
  assert.doesNotThrow(() => validateProfile({ checkpoint: { phase: 'shop', run: normalized } }, 'owner'));
});

test('shop passives draw from PASSIVE_CATALOG while level-ups remain positive-only', () => {
  const gen = createGenerator(99, 5);
  const direct = gen.catalogPassive(0, undefined, 'epic', 'otdr-launch-cables');
  assert.equal(direct.catalogId, 'otdr-launch-cables');
  assert.equal(direct.name, 'OTDR Launch Cables');
  assert.equal(direct.rarity, 'epic');
  assert(direct.mods.some(m => m.drawback && m.value < 0));
  assert(direct.mods.some(m => !m.drawback && m.value > 0));

  let shopPassives = 0;
  for (let wave = 1; wave <= 40; wave++) {
    const r = enterShop({ ...createRun(characterById('nomad'), false, 1234 + wave, `shop-w-${wave}`), wave, signal: 9999 });
    for (const offer of r.shop.offers) {
      if (offer && !offer.baseId && !offer.deploy && !offer.premium) {
        shopPassives++;
        assert(passiveById(offer.catalogId), `shop passive ${offer.name} must come from PASSIVE_CATALOG`);
        assert(offer.mods.some(m => m.drawback && m.value < 0), `shop passive ${offer.name} must carry a drawback`);
        assert(offer.mods.some(m => !m.drawback && m.value > 0), `shop passive ${offer.name} must carry an upside`);
      }
    }
  }
  assert(shopPassives >= 30, `expected >= 30 sampled shop passives, got ${shopPassives}`);

  // Level-up choices stay positive-only (no drawbacks)
  for (let level = 1; level <= 15; level++) {
    const r = { ...createRun(characterById('nomad'), false, 777, 'lvl-pos'), level, pendingLevels: 1 };
    const choices = upgradeChoices(r);
    assert.equal(choices.length, 3);
    for (const c of choices) {
      assert(!c.catalogId, 'level-up choices should use the positive-only generator');
      assert(c.mods.every(m => !m.drawback && m.value > 0), 'level-up mods must remain positive-only');
    }
  }
});

test('passivePoolFor applies tag-based per-technician weighting across all 8 technicians', () => {
  for (const ch of CHARACTERS) {
    assert(Array.isArray(TECHNICIAN_PASSIVE_TAGS[ch.id]), `tags defined for ${ch.id}`);
    const pool = passivePoolFor(ch.id);
    const counts = new Map();
    for (const entry of pool) counts.set(entry.id, (counts.get(entry.id) || 0) + 1);
    assert.equal(counts.size, PASSIVE_CATALOG.length, `${ch.id} keeps all catalog items reachable`);
    for (const entry of PASSIVE_CATALOG) {
      const matches = entry.tags.filter(t => TECHNICIAN_PASSIVE_TAGS[ch.id].includes(t)).length;
      assert.equal(counts.get(entry.id), 1 + matches, `${ch.id} weight for ${entry.id}`);
    }
  }
});

test('duplicateOffers re-rolls catalog passives by catalogId at the owned tier and preserves legacy duplicates', () => {
  const gen = createGenerator(55, 6);
  const owned = gen.catalogPassive(0, undefined, 'rare', 'ribbon-fan-out');
  const run = { ...createRun(characterById('engineer'), false, 55, 'dup-cat'), wave: 6, weapons: [], items: [owned], deployables: [] };
  const res = withVisitDuplicate(run, [null, null, null, null], 10, () => 0.1);
  assert(res.duplicateOffered);
  const dup = res.offers[0];
  assert.equal(dup.catalogId, 'ribbon-fan-out');
  assert.equal(dup.name, 'Ribbon Fan-Out');
  assert.equal(dup.rarity, 'rare');
  assert(canCombine(owned, dup));

  // Legacy passive without catalogId still duplicates cleanly
  const legacyOwned = gen.passive(0, undefined, 'common', 'Dust Caps');
  const legacyRun = { ...run, items: [legacyOwned] };
  const legacyRes = withVisitDuplicate(legacyRun, [null, null, null, null], 20, () => 0.1);
  assert(legacyRes.duplicateOffered);
  assert.equal(legacyRes.offers[0].name, 'Dust Caps');
  assert(canCombine(legacyOwned, legacyRes.offers[0]));
});

test('Field Engineer statMods path preserves drawbacks, specials, identity, and passes validateProfile', () => {
  const base = createRun(characterById('engineer'), false, 42, 'eng-statmods');
  const weapon = id => ({ ...WEAPONS[id], baseId: id, id: `w-${id}`, rarity: 'common', mods: [] });
  const full = {
    ...base,
    weapons: [weapon('tray'), weapon('vfl'), weapon('cleaver')],
    items: [createGenerator(9).catalogPassive(0, undefined, 'common', 'label-maker')],
    deployables: [],
    pendingLevels: 1,
    level: 2
  };
  // Full kit level-up folds into statMods without exceeding 4 inventory items
  const choice = upgradeChoices(full).find(c => c.name !== 'Label Maker');
  const afterLevel = pickUpgrade(full, choice.id);
  assert.equal(afterLevel.weapons.length + afterLevel.items.length + afterLevel.deployables.length, 4);
  assert.equal(afterLevel.statMods.length, 1);
  assert.deepEqual(afterLevel.statMods[0].mods, choice.mods);

  // Catalog item folded into statMods preserves negative drawback, special, and passes server validation
  const cat = createGenerator(12).catalogPassive(0, undefined, 'rare', 'ribbon-fan-out');
  const withCatStatMod = rebuildStats({
    ...afterLevel,
    statMods: [
      ...afterLevel.statMods,
      { id: cat.id, catalogId: cat.catalogId, name: cat.name, desc: cat.desc, mods: cat.mods, special: cat.special, specialPower: cat.specialPower }
    ]
  });
  assert(withCatStatMod.engineering > afterLevel.engineering, 'upside applied from statMods');
  assert(withCatStatMod.damage < afterLevel.damage, 'drawback applied from statMods');
  assert(withCatStatMod.turretQuality > 0, 'special applied from statMods');
  assert.doesNotThrow(() => validateProfile({ checkpoint: { phase: 'shop', run: withCatStatMod } }, 'owner'));
});

test('passiveReferences exposes every catalog item with flavor text, tags, and tradeoffs', () => {
  const refs = passiveReferences();
  assert.equal(refs.length, PASSIVE_CATALOG.length);
  for (const ref of refs) {
    const entry = passiveById(ref.id);
    assert(entry, `reference ${ref.id} matches catalog`);
    assert.equal(ref.title, entry.name);
    assert(ref.body.includes(entry.desc), `${ref.id} body includes flavor text`);
    assert(ref.item.mods.some(m => m.drawback && m.value < 0), `${ref.id} preview includes drawback`);
    assert(ref.item.mods.some(m => !m.drawback && m.value > 0), `${ref.id} preview includes upside`);
  }
});

test('combine merges same catalog item + same tier only and scales upsides/drawbacks cleanly', () => {
  const gen = createGenerator(31, 4);
  const a1 = gen.catalogPassive(0, undefined, 'common', 'hard-hats');
  const a2 = gen.catalogPassive(0, undefined, 'common', 'hard-hats');
  const other = gen.catalogPassive(0, undefined, 'common', 'cable-lube');
  const rareSame = gen.catalogPassive(0, undefined, 'rare', 'hard-hats');

  assert(canCombine(a1, a2));
  assert(!canCombine(a1, other), 'different catalog items must not combine');
  assert(!canCombine(a1, rareSame), 'different tiers of same catalog item must not combine');

  let r = createRun(characterById('nomad'), false, 31, 'cat-combine');
  r = acquireItem(r, a1);
  r = acquireItem(r, other);
  assert.equal(r.items.length, 2);

  r = acquireItem(r, a2);
  assert.equal(r.items.length, 2, 'same catalog item + same tier merges into Rare');
  const merged = r.items.find(i => i.catalogId === 'hard-hats');
  assert.equal(merged.rarity, 'rare');
  close(merged.mods.find(m => m.stat === 'armor').value, 3 * TIERS.rare.power);
  close(merged.mods.find(m => m.stat === 'speed').value, -0.03 * drawbackScale(TIERS.rare.power));

  // Cross-tier copy stays separate
  const commonCopy = gen.catalogPassive(0, undefined, 'common', 'hard-hats');
  r = acquireItem(r, commonCopy);
  assert.equal(r.items.length, 3);
});

test('selling price by tier works for catalog passives and refuses Overclocked', () => {
  const gen = createGenerator(61, 5);
  for (const catalogId of ['hard-hats', 'buffer-tubes', 'handhole-lid']) {
    const entry = passiveById(catalogId);
    let prevPrice = 0;
    for (const tier of ['common', 'rare', 'epic', 'legendary']) {
      const item = gen.catalogPassive(0, undefined, tier, catalogId);
      const expected = Math.max(1, Math.floor(tierPrice(entry.baseCost, tier) * wavePriceMultiplier(5) * 0.5));
      assert.equal(sellValue(item, 5), expected, `${catalogId} ${tier} sell price`);
      assert(expected > prevPrice, `${catalogId} ${tier} price increases over previous tier`);
      prevPrice = expected;
    }
    const over = gen.catalogPassive(0, undefined, 'overclocked', catalogId);
    assert.equal(sellValue(over, 5), null, 'Overclocked catalog passives are never sold');
  }

  const owned = gen.catalogPassive(0, undefined, 'epic', 'buffer-tubes');
  const start = rebuildStats({ ...createRun(characterById('nomad'), false, 61, 'sell-cat'), wave: 5, signal: 100, items: [owned] });
  const after = sellItem(start, owned.id);
  assert.equal(after.items.length, 0);
  assert.equal(after.signal, 100 + sellValue(owned, 5));
  assert.equal(after.maxHp, start.character.stats.maxHp, 'selling removes both upsides and drawbacks');
});

test('checkpoint round-trip with catalog passives passes normalizeRun and validateProfile', () => {
  const gen = createGenerator(73, 8);
  const owned = [
    gen.catalogPassive(0, undefined, 'rare', 'weatherproof-closure'),
    gen.catalogPassive(0, undefined, 'epic', 'slack-coils')
  ];
  const base = createRun(characterById('oracle'), false, 73, 'cat-checkpoint');
  const shopRun = enterShop({ ...base, wave: 8, signal: 400, items: owned });
  const locked = shopRun.shop.offers[0] ? [shopRun.shop.offers[0].id] : [];
  const prepared = rebuildStats({ ...shopRun, lockedIds: locked });

  const json = JSON.stringify(prepared);
  const restored = normalizeRun(JSON.parse(json));
  assert.deepEqual(restored.items, prepared.items);
  assert.equal(restored.maxHp, prepared.maxHp);
  assert.equal(restored.attackSpeed, prepared.attackSpeed);
  assert.equal(restored.speed, prepared.speed);
  assert.equal(restored.damage, prepared.damage);

  const validated = validateProfile({ checkpoint: { phase: 'shop', run: restored } }, 'owner');
  assert.equal(validated.version, 4);
  assert.equal(validated.checkpoint.run.items.length, 2);
});

test('itemDeltas and statBreakdown format upsides and drawbacks distinctly', () => {
  const item = createGenerator(11).catalogPassive(0, undefined, 'common', 'weatherproof-closure');
  const deltas = itemDeltas(item);
  assert.equal(deltas.length, 3);
  assert(deltas[0].positive && deltas[0].text.startsWith('+'));
  assert(deltas[1].positive && deltas[1].text.startsWith('+'));
  assert(!deltas[2].positive && deltas[2].drawback && deltas[2].text.startsWith('−'));

  const run = rebuildStats({ ...createRun(characterById('nomad'), false, 11, 'bd-test'), items: [item] });
  const bd = statBreakdown(run, 'attackSpeed');
  assert(!bd.text.includes('+ -'), `clean minus formatting in breakdown: ${bd.text}`);
  assert(bd.text.includes('− '), `drawback reflected in breakdown: ${bd.text}`);
});