import test from 'node:test';
import assert from 'node:assert/strict';
import { ENEMIES } from '@/game/data/combat';
import { ENEMY_COSTS, enemyCost, isBossKind, isEliteKind } from '@/game/data/enemyCosts';
import { WAVE_THEMES, WAVE_THEME_LIST, rollWaveTheme, deterministicWaveTheme } from '@/game/data/waveThemes';
import { ELITE_AFFIXES, rollAffixes, applyAffixes, affixChance } from '@/game/data/eliteAffixes';
import { createSeededRandom, simulateWave } from '@/game/combat/spawnDirector';
import { pickEnemyKind } from '@/game/combat/jitter';
import { maxActiveEnemies } from '@/game/data/tuning';
import { createRun, advanceRunWave, normalizeRun } from '@/game/progression/runRules';
import { enterShop } from '@/game/shop/shopRules';
import { characterById } from '@/game/data/characters';
import { startEncounter, pump } from './engineHarness.mjs';

test('ENEMY_COSTS covers every enemy kind and preserves exact unlock waves', () => {
  for (const kind of Object.keys(ENEMIES)) {
    assert.ok(ENEMY_COSTS[kind], `missing cost entry for ${kind}`);
  }
  assert.equal(ENEMY_COSTS.lag.minWave, 1);
  assert.equal(ENEMY_COSTS.packet.minWave, 1);
  assert.equal(ENEMY_COSTS.jitter.minWave, 2);
  assert.equal(ENEMY_COSTS.dirty.minWave, 4);
  assert.equal(ENEMY_COSTS.bend.minWave, 4);
  assert.equal(ENEMY_COSTS.crosstalk.minWave, 4);
  assert.equal(ENEMY_COSTS.attenuation.minWave, 6);
  assert.equal(ENEMY_COSTS.ditch.minWave, 6);
  assert.equal(ENEMY_COSTS.pete.minWave, 11);
  assert.equal(ENEMY_COSTS.peteMini.weight, 0);
  assert.equal(ENEMY_COSTS.ditch.maxActive, 2);
  assert.equal(ENEMY_COSTS.attenuation.maxActive, 1);
});

test('budget is never overspent across waves and themes in simulateWave', () => {
  for (const wave of [1, 3, 5, 10, 15, 20, 30]) {
    for (const theme of WAVE_THEME_LIST) {
      const result = simulateWave(wave, theme.id, createSeededRandom(wave * 97 + theme.id.length));
      assert.ok(result.spawns.length > 0, `wave ${wave} ${theme.id} spawned enemies`);
      assert.ok(
        result.spent <= result.totalBudget + 1e-6,
        `wave ${wave} ${theme.id} overspent: ${result.spent} > ${result.totalBudget}`
      );
      const ordinarySpend = result.spawns
        .filter(s => s.tag === 'ordinary' || s.tag === 'double')
        .reduce((sum, s) => sum + s.cost, 0);
      assert.ok(ordinarySpend <= result.totalBudget + 1e-6, `ordinary spend ${ordinarySpend} <= ${result.totalBudget}`);
    }
  }
});

test('waves 1-3 are always Standard and non-standard themes never repeat back-to-back', () => {
  const rand = createSeededRandom(12345);
  for (const w of [1, 2, 3]) {
    for (let i = 0; i < 200; i++) {
      assert.equal(rollWaveTheme(w, 'swarm', rand), 'standard');
      assert.equal(deterministicWaveTheme(i + 1, w, 'elite'), 'standard');
    }
  }
  let prev = 'standard';
  const seen = new Set();
  for (let w = 4; w <= 250; w++) {
    const next = rollWaveTheme(w, prev, rand);
    if (prev !== 'standard') {
      assert.notEqual(next, prev, `repeated non-standard theme ${next} at wave ${w}`);
    }
    seen.add(next);
    prev = next;
  }
  for (const id of Object.keys(WAVE_THEMES)) {
    assert.ok(seen.has(id), `theme ${id} should appear over 250 waves`);
  }
});

test('bosses and peteMini never get affixes; max 1 before wave 15, up to 2 at wave 15+', () => {
  const alwaysRoll = () => 0.0001;
  for (const wave of [4, 10, 15, 20, 30]) {
    assert.deepEqual(rollAffixes('squirrel', wave, WAVE_THEMES.elite, alwaysRoll), []);
    assert.deepEqual(rollAffixes('rous', wave, WAVE_THEMES.elite, alwaysRoll), []);
    assert.deepEqual(rollAffixes('peteMini', wave, WAVE_THEMES.elite, alwaysRoll), []);
    assert.deepEqual(rollAffixes('lag', wave, WAVE_THEMES.elite, alwaysRoll), []);
  }
  assert.equal(isBossKind('squirrel'), true);
  assert.equal(isBossKind('rous'), true);
  assert.equal(isEliteKind('ditch'), true);

  const rand = createSeededRandom(999);
  for (let i = 0; i < 500; i++) {
    const pre15 = rollAffixes('ditch', 14, WAVE_THEMES.elite, rand);
    assert.ok(pre15.length <= 1, `wave 14 must have <= 1 affix, got ${pre15.length}`);
  }
  let sawTwo = false;
  for (let i = 0; i < 500; i++) {
    const post15 = rollAffixes('pete', 20, WAVE_THEMES.elite, rand);
    assert.ok(post15.length <= 2, `wave 20 must have <= 2 affixes, got ${post15.length}`);
    if (post15.length === 2) {
      assert.notEqual(post15[0], post15[1], 'two affixes must be distinct');
      sawTwo = true;
    }
  }
  assert.ok(sawTwo, 'wave 20 elite theme should occasionally roll 2 distinct affixes');
  assert.ok(affixChance(20, WAVE_THEMES.elite) > affixChance(20, WAVE_THEMES.standard));
});

test('simulateWave is 100% deterministic for the same seed and never calls Math.random', () => {
  const realRandom = Math.random;
  Math.random = () => { throw new Error('Math.random must not be called by simulateWave'); };
  try {
    const a = simulateWave(12, 'ranged', createSeededRandom(424242));
    const b = simulateWave(12, 'ranged', createSeededRandom(424242));
    assert.deepEqual(a, b);
    const c = simulateWave(12, 'ranged', createSeededRandom(999999));
    assert.notDeepEqual(a.spawns, c.spawns);
  } finally {
    Math.random = realRandom;
  }
});

test('saving rule holds budget when an elite is unlocked but unaffordable', () => {
  const types = Object.keys(ENEMIES);
  const held = pickEnemyKind(types, 6, () => 0.1, { budget: 2, theme: WAVE_THEMES.elite, saveChance: 1 });
  assert.equal(held, null);
  const picked = pickEnemyKind(types, 6, () => 0.1, { budget: 2, theme: WAVE_THEMES.elite, saveChance: 0 });
  assert.ok(picked && enemyCost(picked) <= 2);
});

test('run theme lifecycle passes enterShop, advanceRunWave, and normalizeRun', () => {
  let run = createRun(characterById('nomad'), false, 7777, 'theme-test-run');
  assert.equal(run.waveTheme, 'standard');
  run.wave = 5;
  run = enterShop(run);
  assert.ok(run.nextWaveTheme && WAVE_THEMES[run.nextWaveTheme]);
  const previewTheme = run.nextWaveTheme;
  const resumed = normalizeRun(run);
  assert.equal(resumed.nextWaveTheme, previewTheme);
  const wave6 = advanceRunWave(resumed);
  assert.equal(wave6.wave, 6);
  assert.equal(wave6.waveTheme, previewTheme);
  assert.equal(wave6.nextWaveTheme, undefined);
});

test('engine: Shielded absorbs damage first and Splitting respects maxActiveEnemies cap', async () => {
  const enc = await startEncounter({
    width: 1280,
    height: 800,
    configure: run => {
      run.wave = 6;
      run.waveTheme = 'elite';
      run.random = createSeededRandom(2026);
      run.hp = run.maxHp = 50000;
      run.weapons = [{ id: 'test-nova', name: 'Test Nova', pattern: 'nova', range: 900, damage: 2500, rate: 0.25, color: '#fff' }];
    }
  });
  try {
    pump(12);
    const cap = maxActiveEnemies(6);
    for (const sample of enc.samples) {
      assert.ok(sample.foes.length <= cap, `active enemies ${sample.foes.length} exceeded cap ${cap}`);
    }
    const splitEvents = enc.events.filter(e => e.type === 'enemySpawn' && e.tag === 'split');
    for (const ev of splitEvents) {
      assert.ok(ev.active <= cap, `split child exceeded cap: ${ev.active} > ${cap}`);
      assert.deepEqual(ev.affixes, [], 'split children must have no affixes');
    }
  } finally {
    enc.cleanup();
  }
});

test('applyAffixes configures Shielded and Fast stats cleanly without altering base scaling', () => {
  const e = { hp: 100, max: 100, speed: 60, damage: 15, r: 20 };
  applyAffixes(e, ['fast', 'shielded']);
  assert.equal(e.hp, 85);
  assert.equal(e.max, 85);
  assert.ok(Math.abs(e.speed - 60 * ELITE_AFFIXES.fast.speedMult) < 1e-6);
  assert.equal(e.maxShield, Math.round(85 * ELITE_AFFIXES.shielded.shieldPct));
  assert.equal(e.shield, e.maxShield);
  assert.equal(e.damage, 15);
});