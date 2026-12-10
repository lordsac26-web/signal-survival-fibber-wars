import test from 'node:test';
import assert from 'node:assert/strict';
import { createSeededStreams, createWaveStreams, mulberry32 } from '@/game/util/seededRandom';
import {
  createDailyRun,
  dailyCharacter,
  dailySeedNumber,
  dailyStartingWeapons,
  computeDailyScore
} from '@/game/daily/dailyRules';
import { simulateWave } from '@/game/combat/spawnDirector';
import { deterministicWaveTheme } from '@/game/data/waveThemes';
import { enterShop } from '@/game/shop/shopRules';
import { advanceRunWave } from '@/game/progression/runRules';
import { upgradeChoices } from '@/game/progression/upgradeRules';
import { startEncounter, pump } from './engineHarness.mjs';
import * as serverScoring from 'dailyScoring';

function simulateFirstFiveWaves(dayKey) {
  const seed = dailySeedNumber(dayKey);
  const waves = [];
  let prevTheme = null;
  for (let wave = 1; wave <= 5; wave++) {
    const theme = wave <= 3 ? 'standard' : deterministicWaveTheme(seed, wave, prevTheme);
    const streams = createWaveStreams(seed, wave);
    const sim = simulateWave(wave, theme, streams.spawns);
    waves.push({
      wave,
      theme: sim.theme,
      spawns: sim.spawns.map(s => ({ time: s.time, kind: s.kind, tag: s.tag, affixes: s.affixes }))
    });
    prevTheme = theme;
  }
  return waves;
}

function collectFiveWaveShops(dayKey) {
  let run = createDailyRun({ dayKey, ranked: true });
  const shops = [];
  for (let wave = 1; wave <= 5; wave++) {
    const inShop = enterShop(run);
    shops.push({
      wave,
      nextWaveTheme: inShop.nextWaveTheme,
      offers: inShop.shop.offers.map(o => o ? { name: o.name, baseId: o.baseId || null, catalogId: o.catalogId || null, rarity: o.rarity, cost: o.cost } : null),
      upgrades: upgradeChoices(inShop).map(u => ({ name: u.name, rarity: u.rarity, mods: u.mods }))
    });
    run = advanceRunWave(inShop);
  }
  return shops;
}

test('same daily seed produces identical first 5 waves of spawns, themes, affixes, and shop offers', () => {
  const dayKey = '20261210';
  const charA = dailyCharacter(dayKey);
  const charB = dailyCharacter(dayKey);
  assert.equal(charA.id, charB.id);
  assert.deepEqual(
    dailyStartingWeapons(dayKey).map(w => ({ baseId: w.baseId, name: w.name, mods: w.mods })),
    dailyStartingWeapons(dayKey).map(w => ({ baseId: w.baseId, name: w.name, mods: w.mods }))
  );

  const wavesA = simulateFirstFiveWaves(dayKey);
  const wavesB = simulateFirstFiveWaves(dayKey);
  assert.deepEqual(wavesA, wavesB);
  assert.equal(wavesA.length, 5);
  assert(wavesA.every(w => w.spawns.length > 0), 'every wave produces spawns');

  const shopsA = collectFiveWaveShops(dayKey);
  const shopsB = collectFiveWaveShops(dayKey);
  assert.deepEqual(shopsA, shopsB);
});

test('different UTC days produce different seeds, wave spawns, and shop offers', () => {
  const day1 = '20261210';
  const day2 = '20261211';
  assert.notEqual(dailySeedNumber(day1), dailySeedNumber(day2));
  assert.notDeepEqual(simulateFirstFiveWaves(day1), simulateFirstFiveWaves(day2));
  assert.notDeepEqual(collectFiveWaveShops(day1), collectFiveWaveShops(day2));
});

test('cosmetic RNG calls on fx stream or Math.random never shift gameplay streams', () => {
  const s1 = createSeededStreams('daily-20261210');
  const s2 = createSeededStreams('daily-20261210');

  // Hammer cosmetic stream on s2 only
  const fx = s2.stream('fx');
  for (let i = 0; i < 250; i++) fx();

  for (const name of ['spawns', 'encounter', 'enemyAi', 'combat', 'loot', 'shop']) {
    const a = Array.from({ length: 20 }, () => s1.stream(name)());
    const b = Array.from({ length: 20 }, () => s2.stream(name)());
    assert.deepEqual(a, b, `stream "${name}" must be completely unaffected by fx calls`);
  }

  // Also verify values stay in [0, 1)
  const rng = mulberry32('range-check');
  for (let i = 0; i < 500; i++) {
    const v = rng();
    assert(v >= 0 && v < 1, `mulberry32 output out of range: ${v}`);
  }
});

test('score formula and character selection match between client dailyRules and server dailyScoring', () => {
  const cases = [
    { waveReached: 1, kills: 0, runDurationSec: 0 },
    { waveReached: 1, kills: 14, runDurationSec: 19.8 },
    { waveReached: 7, kills: 185, runDurationSec: 214.2 },
    { waveReached: 20, kills: 920, runDurationSec: 1140.9 },
    { waveReached: 35, kills: 2400, runDurationSec: 2510 }
  ];
  for (const c of cases) {
    assert.equal(
      computeDailyScore(c),
      serverScoring.computeDailyScore(c),
      `score mismatch for ${JSON.stringify(c)}`
    );
  }

  for (const dayKey of ['20261201', '20261202', '20261210', '20261215', '20270101']) {
    assert.equal(dailyCharacter(dayKey).id, serverScoring.dailyCharacterId(dayKey), `character mismatch on ${dayKey}`);
  }

  // Midnight 10-minute grace window
  const insideGrace = new Date('2026-12-11T00:05:00Z');
  const outsideGrace = new Date('2026-12-11T00:12:00Z');
  assert.equal(serverScoring.isValidSubmittedDayKey('20261211', insideGrace), true);
  assert.equal(serverScoring.isValidSubmittedDayKey('20261210', insideGrace), true);
  assert.equal(serverScoring.isValidSubmittedDayKey('20261210', outsideGrace), false);
  assert.equal(serverScoring.isValidSubmittedDayKey('20261209', insideGrace), false);

  // Sanity check flags impossible telemetry without throwing
  const dayKey = '20261210';
  const expectedChar = serverScoring.dailyCharacterId(dayKey);
  const legit = serverScoring.evaluateDailySubmission({
    dayKey,
    characterId: expectedChar,
    waveReached: 5,
    kills: 95,
    runDurationSec: 145
  });
  assert.equal(legit.flagged, false);

  const cheatedKills = serverScoring.evaluateDailySubmission({
    dayKey,
    characterId: expectedChar,
    waveReached: 1,
    kills: 5000,
    runDurationSec: 15
  });
  assert.equal(cheatedKills.flagged, true);

  const cheatedWaveTime = serverScoring.evaluateDailySubmission({
    dayKey,
    characterId: expectedChar,
    waveReached: 20,
    kills: 50,
    runDurationSec: 5
  });
  assert.equal(cheatedWaveTime.flagged, true);
});

test('engine: daily mode is deterministic regardless of Math.random, while normal mode still calls Math.random', async () => {
  const dayKey = '20261210';
  const realRandom = Math.random;

  async function runDailySlice(cosmeticSeed) {
    const cosmetic = mulberry32(cosmeticSeed);
    Math.random = () => cosmetic();
    const h = await startEncounter({
      width: 1280,
      height: 800,
      charId: dailyCharacter(dayKey).id,
      configure: run => {
        Object.assign(run, createDailyRun({ dayKey, ranked: true }));
        run.wave = 4;
        run.hp = run.maxHp = 50000;
      }
    });
    try {
      pump(10);
      return h.events
        .filter(e => e.type === 'enemySpawn')
        .map(e => ({ kind: e.kind, x: Math.round(e.x), y: Math.round(e.y), affixes: e.affixes }));
    } finally {
      h.cleanup();
    }
  }

  let spawnsA, spawnsB;
  try {
    spawnsA = await runDailySlice('cosmetic-A');
    spawnsB = await runDailySlice('cosmetic-B');
  } finally {
    Math.random = realRandom;
  }

  assert(spawnsA.length > 0, 'daily engine slice spawns enemies');
  assert.deepEqual(spawnsA, spawnsB, 'daily engine spawns are identical despite different Math.random sequences');

  // Verify normal solo run still uses Math.random directly
  let normalCalls = 0;
  Math.random = () => {
    normalCalls++;
    return 0.42;
  };
  const normal = await startEncounter({
    width: 1280,
    height: 800,
    configure: run => {
      run.wave = 1;
      run.hp = run.maxHp = 50000;
    }
  });
  try {
    pump(3);
  } finally {
    normal.cleanup();
    Math.random = realRandom;
  }
  assert(normalCalls > 10, `expected normal run to use Math.random, got ${normalCalls} calls`);
});