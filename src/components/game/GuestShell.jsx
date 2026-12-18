import { useCallback, useEffect, useRef, useState } from 'react';
import useGuestSession from '@/game/guest/useGuestSession';
import { loadGuestPrefs, saveGuestPrefs, loadGuestScores, renameGuestScore } from '@/game/guest/guestStorage';
import { nextDispatchLine } from '@/game/guest/dispatchRadio';
import { VETERAN_ID } from '@/game/guest/veteranLines';
import { CUES, WAVE_CUES, CLOSE_OUT } from '@/game/guest/dispatchDialogue';
import { guestRunOutcome } from '@/game/guest/guestRules';
import { loadPartyAtlas } from '@/game/art/partyArt';
import useRadio from '@/game/guest/useRadio';
import GameArena from '@/components/game/GameArena';
import UpgradeScreen from '@/components/game/UpgradeScreen';
import ShopScreen from '@/components/game/ShopScreen';
import GuestMenu from '@/components/game/GuestMenu';
import GuestSummary from '@/components/game/GuestSummary';
import DispatchRadio from '@/components/game/DispatchRadio';
import BossIntro from '@/components/game/BossIntro';

const BOSS_NAMES = { squirrel: 'Fiber-Nibbling Squirrel', rous: 'R.O.U.S. - Router of Unusual Size' };
const BOSS_CUES = {
  squirrel: 'A squirrel has chewed the aerial drop.',
  rous: 'A router of unusual size has joined the network.'
};

// Guest shell: a completely separate session from the signed-in game. It never
// mounts the profile hook, never touches the save layer and never calls a
// backend function.
export default function GuestShell() {
  const [prefs, setPrefs] = useState(() => loadGuestPrefs());
  const [scores, setScores] = useState(() => loadGuestScores());
  const [intro, setIntro] = useState(null);
  const [queueTick, setQueueTick] = useState(0);
  const { cue, say, clear } = useRadio({ cooldownMs: 9000, holdMs: 3400 });
  const cursor = useRef(0);
  const introTimer = useRef(null);
  // Ordered Dispatch beats (Field Kit 0030): one caption at a time, each cue
  // once per shift, and the Veteran's lines only when he works the ticket.
  const queue = useRef([]);
  const seen = useRef(new Set());
  const veteran = useRef(false);
  const announcedWave = useRef(-1);
  const firstContact = useRef(false);
  const wave = useRef(1);

  const s = useGuestSession({ reducedMotion: prefs.reducedMotion, initials: prefs.initials, experiments: prefs.experiments });
  const run = s.run;
  const isVeteran = run?.character?.id === VETERAN_ID;

  // The device board lives in guest storage. Mirror the session's copy so the
  // ticket that just closed appears in it immediately and its rank resolves,
  // without the player having to type initials first.
  useEffect(() => { if (s.scores) setScores(s.scores); }, [s.scores]);

  // One preload for the party atlas. Missing art is cosmetic only: every draw
  // helper reports failure and the shift still plays.
  useEffect(() => { loadPartyAtlas(); }, []);

  const updatePrefs = useCallback(next => {
    setPrefs(saveGuestPrefs(next));
  }, []);

  useEffect(() => () => { if (introTimer.current) clearTimeout(introTimer.current); }, []);

  const enqueue = useCallback(ids => {
    let added = false;
    for (const id of ids || []) {
      const next = CUES[id];
      if (!next) continue;
      if (next.speaker === 'veteran' && !veteran.current) continue;
      if (seen.current.has(id)) continue;
      seen.current.add(id);
      queue.current.push(id);
      added = true;
    }
    if (added) setQueueTick(t => t + 1);
  }, []);

  // Drain one cue at a time: a beat only starts once the slot is empty, so two
  // captions can never overlap.
  useEffect(() => {
    if (cue || !queue.current.length) return;
    const next = CUES[queue.current.shift()];
    if (next) say(next.text, { force: true, tone: next.speaker === 'veteran' ? 'veteran' : 'radio' });
  }, [cue, say, queueTick]);

  const sayDispatch = useCallback((force = false) => {
    const pick = nextDispatchLine(cursor.current, Math.random);
    cursor.current = pick.cursor;
    say(pick.line, { force });
  }, [say]);

  const resetBeats = useCallback(() => {
    queue.current = [];
    seen.current = new Set();
    announcedWave.current = -1;
    firstContact.current = false;
    wave.current = 1;
    clear();
  }, [clear]);

  useEffect(() => { veteran.current = isVeteran; }, [isVeteran]);

  const startRun = useCallback((characterId, quick) => {
    resetBeats();
    veteran.current = characterId === VETERAN_ID;
    updatePrefs({ ...loadGuestPrefs(), lastTech: characterId });
    s.start(characterId, quick);
  }, [resetBeats, s, updatePrefs]);

  // Wave intake: the ordered beats for the wave that just opened.
  useEffect(() => {
    if (s.screen !== 'game' || !run) return;
    wave.current = run.wave;
    if (announcedWave.current === run.wave) return;
    announcedWave.current = run.wave;
    firstContact.current = false;
    enqueue(WAVE_CUES[run.wave]?.onWaveStart);
  }, [s.screen, run, enqueue]);

  // Engine events: boss intros, the first-contact beat, ambient chatter.
  const onGameEvent = useCallback(event => {
    if (!event) return;
    if (event.type === 'bossSpawn') {
      const id = event.kind === 'rous' ? 'rous' : 'squirrel';
      setIntro({ id, name: BOSS_NAMES[id], cue: BOSS_CUES[id] });
      if (introTimer.current) clearTimeout(introTimer.current);
      introTimer.current = setTimeout(() => setIntro(null), 2600);
      return;
    }
    if (event.type !== 'ownedKill') return;
    if (!firstContact.current) {
      // First impairment of the wave: the bark, then Dispatch's answer to it.
      firstContact.current = true;
      const beats = WAVE_CUES[wave.current] || {};
      enqueue([...(beats.onFirstContact || []), ...(beats.afterPlayerBark || [])]);
      return;
    }
    // Ambient chatter only when no scripted beat is waiting or showing.
    if (queue.current.length || cue) return;
    if (Math.random() < 0.06) sayDispatch(false);
  }, [cue, enqueue, sayDispatch]);

  // Every wave exit is a scripted beat: the clear line between waves, the
  // close-out after the last one.
  const onFinish = useCallback(next => {
    const outcome = guestRunOutcome(next);
    if (outcome === 'continue') {
      enqueue(WAVE_CUES[next.wave]?.onWaveClear);
    } else {
      const closeOut = [...CLOSE_OUT];
      // A Veteran win carries the final line on the work order, so the radio
      // stops at CLOSE-3: the line is shown exactly once, and never on a loss.
      if (outcome === 'win' && next.character?.id === VETERAN_ID) closeOut.pop();
      enqueue(closeOut);
    }
    s.finish(next);
  }, [enqueue, s]);

  // Shop chatter, only when the caption slot is free.
  const announcedShopWave = useRef(-1);
  useEffect(() => {
    if (s.screen !== 'shop' || !run) return;
    if (announcedShopWave.current === run.wave) return;
    if (queue.current.length || cue) return;
    announcedShopWave.current = run.wave;
    if (run.guestWorkOrder) {
      say(`Work order: ${run.guestWorkOrder.title} — ${run.guestWorkOrder.brief} Bonus reroll credit added.`, { force: true });
      return;
    }
    sayDispatch(true);
  }, [s.screen, run, cue, say, sayDispatch]);

  const onInitials = useCallback(value => {
    if (!s.result?.at) return;
    const next = renameGuestScore(s.result.at, value);
    setScores(next);
    updatePrefs({ ...prefs, initials: value });
  }, [s.result, prefs, updatePrefs]);

  const overlay = <><DispatchRadio cue={cue} /><BossIntro intro={intro} reducedMotion={prefs.reducedMotion} /></>;
  const caption = <DispatchRadio cue={cue} fixed />;

  if (s.screen === 'game' && run) {
    return (
      <GameArena
        key={`${run.runId}-${run.wave}`}
        run={run}
        onFinish={onFinish}
        onGameEvent={onGameEvent}
        overlay={overlay}
      />
    );
  }
  if (s.screen === 'upgrade' && run) {
    return (
      <>
        {caption}
        <UpgradeScreen key={`${run.wave}-${run.level}`} run={run} onPick={s.upgrade} onReroll={s.reroll} onSkip={s.skip} />
      </>
    );
  }
  if (s.screen === 'shop' && run) {
    return (
      <>
        {caption}
        <ShopScreen run={run} guest onAction={s.shopAction} onContinue={s.nextWave} onProfile={s.passNext} />
      </>
    );
  }
  // Handing the device to the next tech clears their initials so the previous
  // player's tag is never inherited; every closed ticket already written to the
  // device board keeps its own initials.
  if (s.screen === 'summary') {
    return (
      <>
        {caption}
        <GuestSummary
          result={s.result}
          scores={scores}
          onReplay={() => { resetBeats(); s.replay(); }}
          onPassNext={() => { resetBeats(); updatePrefs({ ...prefs, initials: '' }); s.passNext(); }}
          onInitials={onInitials}
        />
      </>
    );
  }
  return (
    <GuestMenu
      prefs={prefs}
      onPrefs={updatePrefs}
      scores={scores}
      reducedMotion={prefs.reducedMotion}
      onStart={startRun}
      onStartQuick={(id) => startRun(id, true)}
    />
  );
}