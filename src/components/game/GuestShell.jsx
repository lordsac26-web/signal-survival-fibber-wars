import { useCallback, useEffect, useRef, useState } from 'react';
import useGuestSession from '@/game/guest/useGuestSession';
import { loadGuestPrefs, saveGuestPrefs, loadGuestScores, renameGuestScore } from '@/game/guest/guestStorage';
import { nextDispatchLine } from '@/game/guest/dispatchRadio';
import { VETERAN_LINES, VETERAN_ID, veteranFallbackDue } from '@/game/guest/veteranLines';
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
  const radio = useRadio({ cooldownMs: 9000 });
  const veteranSaid = useRef({ select: false, dispatch: false, swap: false });
  const cursor = useRef(0);
  const introTimer = useRef(null);

  const s = useGuestSession({ reducedMotion: prefs.reducedMotion, initials: prefs.initials, experiments: prefs.experiments });
  const run = s.run;
  const isVeteran = run?.character?.id === VETERAN_ID;

  const updatePrefs = useCallback(next => {
    setPrefs(saveGuestPrefs(next));
  }, []);

  useEffect(() => () => { if (introTimer.current) clearTimeout(introTimer.current); }, []);

  const sayDispatch = useCallback((force = false) => {
    const pick = nextDispatchLine(cursor.current, Math.random);
    cursor.current = pick.cursor;
    radio.say(pick.line, { force });
  }, [radio]);

  const startRun = useCallback((characterId, quick) => {
    veteranSaid.current = { select: false, dispatch: false, swap: false };
    updatePrefs({ ...loadGuestPrefs(), lastTech: characterId });
    s.start(characterId, quick);
    if (characterId === VETERAN_ID) {
      veteranSaid.current.select = true;
      radio.say(VETERAN_LINES.select, { force: true, tone: 'veteran' });
    } else {
      sayDispatch(true);
    }
  }, [radio, s, sayDispatch, updatePrefs]);

  // Engine events: boss intros, Dispatch callbacks, the Veteran's wave-4
  // fallback line. Nothing here talks over the Veteran's victory card.
  const onGameEvent = useCallback(event => {
    if (!event) return;
    if (event.type === 'bossSpawn') {
      const id = event.kind === 'rous' ? 'rous' : 'squirrel';
      setIntro({ id, name: BOSS_NAMES[id], cue: BOSS_CUES[id] });
      if (introTimer.current) clearTimeout(introTimer.current);
      introTimer.current = setTimeout(() => setIntro(null), 2600);
      return;
    }
    if (event.type === 'ownedKill' && isVeteran && !veteranSaid.current.dispatch) {
      // A Dispatch callback lands on a kill beat; the Veteran answers it.
      if (Math.random() < 0.22) {
        veteranSaid.current.dispatch = true;
        radio.say(VETERAN_LINES.dispatch, { tone: 'veteran' });
      }
      return;
    }
    if (event.type === 'ownedKill' && Math.random() < 0.06) sayDispatch(false);
  }, [isVeteran, radio, sayDispatch]);

  // Wave 4 fallback: if the Veteran never swapped or rerolled, he says it anyway.
  useEffect(() => {
    if (!run || s.screen !== 'game') return;
    if (!veteranFallbackDue({ characterId: run.character?.id, wave: run.wave, said: veteranSaid.current })) return;
    veteranSaid.current.swap = true;
    radio.say(VETERAN_LINES.swap, { force: true, tone: 'veteran' });
  }, [run?.wave, run?.character?.id, s.screen, radio]);

  // Dispatch chatter when a shop break opens, so the van feels alive. Guarded
  // by the wave number so a re-render can never re-trigger it.
  const announcedShopWave = useRef(-1);
  useEffect(() => {
    if (s.screen !== 'shop' || !run) return;
    if (announcedShopWave.current === run.wave) return;
    announcedShopWave.current = run.wave;
    if (run.guestWorkOrder) {
      radio.say(`Work order: ${run.guestWorkOrder.title} — ${run.guestWorkOrder.brief} Bonus reroll credit added.`, { force: true });
      return;
    }
    if (isVeteran && !veteranSaid.current.dispatch && Math.random() < 0.5) {
      veteranSaid.current.dispatch = true;
      radio.say(VETERAN_LINES.dispatch, { force: true, tone: 'veteran' });
      return;
    }
    sayDispatch(true);
  }, [s.screen, run?.wave, isVeteran, radio, sayDispatch]);

  const onShopAction = useCallback(event => {
    if (isVeteran && (event.type === 'reroll' || (event.type === 'buy' && event.replaceId))) {
      veteranSaid.current.swap = true;
      radio.say(VETERAN_LINES.swap, { force: true, tone: 'veteran' });
    }
    s.shopAction(event);
  }, [isVeteran, radio, s]);

  const onInitials = useCallback(value => {
    if (!s.result?.at) return;
    const next = renameGuestScore(s.result.at, value);
    setScores(next);
    updatePrefs({ ...prefs, initials: value });
  }, [s.result, prefs, updatePrefs]);

  const overlay = <><DispatchRadio cue={radio.cue} /><BossIntro intro={intro} reducedMotion={prefs.reducedMotion} /></>;

  if (s.screen === 'game' && run) {
    return (
      <GameArena
        key={`${run.runId}-${run.wave}`}
        run={run}
        onFinish={s.finish}
        onGameEvent={onGameEvent}
        overlay={overlay}
      />
    );
  }
  if (s.screen === 'upgrade' && run) {
    return <UpgradeScreen key={`${run.wave}-${run.level}`} run={run} onPick={s.upgrade} onReroll={s.reroll} onSkip={s.skip} />;
  }
  if (s.screen === 'shop' && run) {
    return (
      <>
        <DispatchRadio cue={radio.cue} fixed />
        <ShopScreen run={run} guest onAction={onShopAction} onContinue={s.nextWave} onProfile={s.passNext} />
      </>
    );
  }
  if (s.screen === 'summary') {
    return <GuestSummary result={s.result} scores={scores} onReplay={s.replay} onPassNext={s.passNext} onInitials={onInitials} />;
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