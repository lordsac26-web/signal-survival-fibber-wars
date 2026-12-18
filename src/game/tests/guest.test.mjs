import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { CHARACTERS } from '@/game/data/characters';
import { maxActiveEnemies, waveDuration } from '@/game/data/tuning';
import { bossWave, bossKind } from '@/game/data/bosses';
import { createGuestRun, guestAdvanceWave, guestScore, guestRunOutcome, guestResultRecord, QUICK, QUICK_WAVES, GUEST_TECH_IDS } from '@/game/guest/guestRules';
import { addGuestScore, loadGuestScores, renameGuestScore, saveGuestPrefs, loadGuestPrefs } from '@/game/guest/guestStorage';
import { VETERAN_LINES, VETERAN_ID, veteranFallbackDue } from '@/game/guest/veteranLines';
import { DISPATCH_LINES, nextDispatchLine } from '@/game/guest/dispatchRadio';
import { rollGuestWorkOrder, EXPERIMENTS_DEFAULT } from '@/game/guest/guestExperiments';

const here = dirname(fileURLToPath(import.meta.url));
const read = p => readFile(join(here, '..', '..', p), 'utf8');

// ---------------------------------------------------------------- isolation
test('guest layer never touches account state, storage sync or the backend', async () => {
  const files = [
    'components/game/GuestShell.jsx',
    'components/game/GuestMenu.jsx',
    'components/game/GuestSummary.jsx',
    'components/game/GuestTechCard.jsx',
    'game/guest/useGuestSession.js',
    'game/guest/guestRules.js'
  ];
  const forbidden = /saveCheckpoint|recordRun|updateProfile|playerProfile|base44|useProfile|bindProfile|submitDailyScore|getDailyLeaderboard/;
  for (const f of files) {
    const src = await read(f);
    assert.equal(forbidden.test(src), false, `${f} must not reference account state`);
  }
  const app = await read('App.jsx');
  assert.match(app, /<Route path="\/guest" element=\{<Guest \/>\}/, 'public guest route registered');
  assert.match(app, /publicPaths = \[[^\]]*'\/guest'/, 'guest is a public path');
  // Guest route must not be nested inside the ProtectedRoute block.
  const protectedAt = app.indexOf('<ProtectedRoute');
  const guestAt = app.indexOf('path="/guest"');
  assert(guestAt > -1 && guestAt < protectedAt, 'guest route sits outside ProtectedRoute');
});

// ------------------------------------------------------- 5-wave progression
test('Emergency Trouble Ticket is 5 waves inside the 4-6 minute band', () => {
  assert.equal(QUICK_WAVES, 5);
  let total = 0;
  for (let w = 1; w <= QUICK_WAVES; w++) total += QUICK.waveDuration(w);
  assert(total >= 240 && total <= 360, `combat seconds ${total} must sit in 240-360`);
  assert.equal(QUICK.waveDuration(5), 90, 'boss wave gets the long window');
  assert(QUICK.waveDuration(1) < QUICK.waveDuration(4), 'waves ramp');
  // Guest normal solo keeps the tuned wave durations untouched.
  const solo = createGuestRun('nomad', { quick: false, seed: 12345 });
  assert.equal(solo.waveDuration, undefined, 'guest solo never overrides wave duration');
  const quick = createGuestRun('nomad', { quick: true, seed: 12345 });
  assert.equal(quick.waveDuration, QUICK.waveDuration(1));
  assert.equal(quick.quick, true);
  assert.equal(quick.guest, true);
  assert.equal(quick.daily, undefined, 'guest runs are never daily runs');
});

test('guest roster is all eight technicians with a legal auto-issued kit', () => {
  assert.equal(GUEST_TECH_IDS.length, 8);
  for (const c of CHARACTERS) {
    const run = createGuestRun(c.id, { quick: false, seed: 777 });
    assert.equal(run.character.id, c.id);
    assert(run.weapons.length >= 1, `${c.id} got a starting tool`);
    assert(run.weapons.every(w => c.restriction === 'any' || w.slotType === c.restriction), `${c.id} kit respects restrictions`);
    assert(run.weapons.length <= (c.slots || 6), `${c.id} kit fits the slots`);
  }
});

test('guest wave advance pays a stipend and only arms the boss on wave 5', () => {
  let run = createGuestRun('veteran', { quick: true, seed: 4242 });
  const startSignal = run.signal;
  for (let w = 1; w < QUICK_WAVES; w++) {
    assert.equal(run.quickBoss, false, `wave ${run.wave} must not be a boss wave`);
    run = guestAdvanceWave({ ...run, won: true });
    assert.equal(run.wave, w + 1);
    assert(run.signal > startSignal, 'stipend is paid every break');
  }
  assert.equal(run.wave, 5);
  assert.equal(run.quickBoss, true, 'wave 5 arms the boss');
  assert.equal(run.waveDuration, QUICK.waveDuration(5));
});

// ----------------------------------------------------------------- the cap
test('the hard active-enemy cap is untouched by the guest path', () => {
  const run = createGuestRun('nomad', { quick: true, seed: 9 });
  assert.equal(run.maxActiveEnemies, undefined, 'guest never overrides the cap');
  assert.equal(maxActiveEnemies(5), 6, 'wave-5 cap unchanged');
  assert.equal(maxActiveEnemies(20), 12, 'wave-20 cap unchanged');
});

// ----------------------------------------------------------------- the boss
test('wave 5 is not a normal boss wave but the guest run arms the squirrel', () => {
  assert.equal(bossWave(5), false);
  assert.equal(bossKind(5), null);
  assert.equal(bossKind(20), 'squirrel');
  assert.equal(bossKind(30), 'rous');
});

test('engine reads the guest boss gate, scale and win condition additively', async () => {
  const engine = await read('game/signalEngine.js');
  assert.match(engine, /run\.quickBoss\|\|bossWave\(run\.wave\)/, 'boss gate honours quickBoss');
  assert.match(engine, /if\(run\.bossScale\)e\.hp=e\.max=/, 'guest boss scale applied');
  assert.match(engine, /if\(e\.boss&&run\.quickBoss\)time=0/, 'boss defeat ends the ticket');
  assert.match(engine, /run\.waveDuration\|\|waveDuration\(run\.wave\)/, 'duration override is optional');
  assert.match(engine, /bossUnfinished/, 'a boss-wave timeout is not a win');
  // Normal runs never set the override fields.
  const rules = await read('game/progression/runRules.js');
  assert.equal(/quickBoss|bossScale|levelCostScale/.test(rules), false, 'tuned run rules untouched');
});

// ------------------------------------------------------- win / loss / replay
test('outcome, score and replay record are honest', () => {
  assert.equal(guestRunOutcome({ quick: true, wave: 5, won: true }), 'win');
  assert.equal(guestRunOutcome({ quick: true, wave: 5, won: false }), 'loss');
  assert.equal(guestRunOutcome({ quick: true, wave: 3, won: true }), 'continue');
  assert.equal(guestRunOutcome({ quick: false, wave: 7, won: true }), 'continue');
  assert.equal(guestScore({ waveReached: 3, kills: 40, runDurationSec: 120 }), 3520);
  assert.equal(guestScore({}), 0);
  const record = guestResultRecord({ ...createGuestRun('isr', { quick: true, seed: 1 }), wave: 5, kills: 12, runDurationSec: 300, won: true });
  assert.equal(record.score, 5 * 1000 + 12 * 10 + 300);
  assert.equal(record.quick, true);
  assert.equal(record.won, true);
  assert.equal(record.characterName, 'Internet Services Representative');
});

test('device scores sort, rename and survive a blocked storage API', () => {
  const before = loadGuestScores().length;
  const a = addGuestScore({ initials: 'AB', characterName: 'Night-Shift Nomad', quick: true, won: false, wave: 2, kills: 5, score: 2000 });
  const b = addGuestScore({ initials: 'ZZ', characterName: '30 Year Veteran', quick: true, won: true, wave: 5, kills: 20, score: 5000 });
  assert(b.scores.length >= a.scores.length);
  assert.equal(b.scores[0].score, 5000, 'highest score first');
  const renamed = renameGuestScore(b.record.at, 'qq');
  assert.equal(renamed.find(s => s.at === b.record.at).initials, 'QQ');
  assert(loadGuestScores().length >= before);
});

test('preferences persist locally and experiments default to off', () => {
  const saved = saveGuestPrefs({ initials: 'vk', reducedMotion: true, lastTech: 'veteran', experiments: { synergies: false, workOrders: false } });
  assert.equal(saved.initials, 'vk');
  assert.equal(saved.reducedMotion, true);
  assert.equal(saved.lastTech, 'veteran');
  const loaded = loadGuestPrefs();
  assert.equal(loaded.initials, 'vk');
  assert.equal(loaded.experiments.workOrders, false);
  assert.equal(EXPERIMENTS_DEFAULT.workOrders, false);
  assert.equal(EXPERIMENTS_DEFAULT.synergies, false);
  assert.equal(rollGuestWorkOrder(1, 1, false), null, 'work orders are off unless enabled');
  const enabled = rollGuestWorkOrder(1, 1, true);
  assert(enabled === null || typeof enabled.title === 'string');
  // Seeded: the same seed and wave always roll the same work order.
  assert.deepEqual(rollGuestWorkOrder(5, 3, true), rollGuestWorkOrder(5, 3, true));
});

// ------------------------------------------------------- Veteran triggers
test('the Veteran says his three actual lines on their triggers', () => {
  assert.equal(VETERAN_LINES.select, "I'm on it");
  assert.equal(VETERAN_LINES.dispatch, 'did you even check the drop?');
  assert.equal(VETERAN_LINES.swap, "we'll give'r the ole switcharoo");
  assert.equal(veteranFallbackDue({ characterId: VETERAN_ID, wave: 3, said: {} }), false);
  assert.equal(veteranFallbackDue({ characterId: VETERAN_ID, wave: 4, said: {} }), true);
  assert.equal(veteranFallbackDue({ characterId: VETERAN_ID, wave: 4, said: { swap: true } }), false);
  assert.equal(veteranFallbackDue({ characterId: 'nomad', wave: 4, said: {} }), false);
});

test('Dispatch radio has no repeats inside a pool cycle and stays terse', () => {
  const seen = new Set();
  let cursor = 0;
  for (let i = 0; i < DISPATCH_LINES.length; i++) {
    const pick = nextDispatchLine(cursor, () => 0);
    cursor = pick.cursor;
    assert.equal(seen.has(pick.line), false, 'no repeat before the pool cycles');
    seen.add(pick.line);
    assert(pick.line.length <= 80, 'captions stay short');
  }
  assert.equal(seen.size, DISPATCH_LINES.length);
});

test('Field Guide derives the boss schedule and Pete share from live data', async () => {
  const ref = await read('game/data/reference.js');
  assert.match(ref, /bossKind\(w\)/, 'schedule derived from the selector');
  assert.match(ref, /petePoolShare/, 'Pete share derived from the cost table');
  assert.equal(/about \$\{Math\.round\(b\.spawnWeight\*100\)\}% of spawn attempts/.test(ref), false, 'stale 25% claim removed');
  assert.equal(/wave-20 gate and every 10 waves after/.test(ref), false, 'hand-written boss schedule removed');
});