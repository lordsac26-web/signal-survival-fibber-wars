import { useCallback, useRef, useState } from 'react';
import { createGuestRun, guestAdvanceWave, guestResultRecord, guestRunOutcome } from '@/game/guest/guestRules';
import { enterShop, shopTransaction } from '@/game/shop/shopRules';
import { pickUpgrade, rerollUpgradeChoices, skipUpgrade } from '@/game/progression/upgradeRules';
import { addGuestScore } from '@/game/guest/guestStorage';
import { resumeAudio } from '@/game/audio';

// Guest session: an in-memory mirror of the solo flow with no storage, no
// profile, no backend and no cloud scores. Every screen transition is guarded
// by the current screen so a double tap can never double-advance a run.
export default function useGuestSession({ reducedMotion = false, initials = '', experiments = null } = {}) {
  const [screen, setScreen] = useState('menu');
  const [run, setRun] = useState(null);
  const [result, setResult] = useState(null);
  const [scores, setScores] = useState(null);
  const current = useRef(null);
  const screenRef = useRef('menu');

  const navigate = useCallback(where => {
    screenRef.current = where;
    setScreen(where);
  }, []);

  const start = useCallback((characterId, quick = false) => {
    resumeAudio();
    const next = createGuestRun(characterId, { quick, reducedMotion, experiments });
    current.current = next;
    setRun(next);
    setResult(null);
    navigate('game');
  }, [reducedMotion, experiments, navigate]);

  const finish = useCallback(next => {
    if (screenRef.current !== 'game') return;
    current.current = next;
    setRun(next);
    const outcome = guestRunOutcome(next);
    if (outcome === 'loss' || outcome === 'win') {
      const record = guestResultRecord({ ...next, won: outcome === 'win' });
      const saved = addGuestScore({ ...record, initials });
      setScores(saved.scores);
      setResult({ ...record, at: saved.record.at, initials: saved.record.initials });
      navigate('summary');
      return;
    }
    // Won a mid-run wave: pay the guest stipend, then level-ups and the shop.
    const stipend = next.quick ? 120 : 80;
    const paid = {
      ...next,
      signal: (next.signal || 0) + stipend,
      earnedSignal: (next.earnedSignal || 0) + stipend
    };
    if (paid.pendingLevels > 0) {
      current.current = paid;
      setRun(paid);
      navigate('upgrade');
      return;
    }
    const shop = enterShop(paid);
    current.current = shop;
    setRun(shop);
    navigate('shop');
  }, [initials, navigate]);

  const upgrade = useCallback(item => {
    if (screenRef.current !== 'upgrade') return;
    const next = pickUpgrade(current.current, item.id);
    if (next.pendingLevels > 0) {
      current.current = next;
      setRun(next);
      navigate('upgrade');
      return;
    }
    const shop = enterShop(next);
    current.current = shop;
    setRun(shop);
    navigate('shop');
  }, [navigate]);

  const reroll = useCallback(() => {
    if (screenRef.current !== 'upgrade') return;
    const next = rerollUpgradeChoices(current.current);
    current.current = next;
    setRun(next);
  }, []);

  const skip = useCallback(() => {
    if (screenRef.current !== 'upgrade') return;
    const next = skipUpgrade(current.current);
    if (next.pendingLevels > 0) {
      current.current = next;
      setRun(next);
      navigate('upgrade');
      return;
    }
    const shop = enterShop(next);
    current.current = shop;
    setRun(shop);
    navigate('shop');
  }, [navigate]);

  const shopAction = useCallback(event => {
    if (screenRef.current !== 'shop') return;
    const next = shopTransaction(current.current, event);
    current.current = next;
    setRun(next);
  }, []);

  const nextWave = useCallback(() => {
    if (screenRef.current !== 'shop') return;
    const next = guestAdvanceWave(current.current);
    current.current = next;
    setRun(next);
    navigate('game');
  }, [navigate]);

  const replay = useCallback(() => {
    const last = result;
    if (!last) return;
    start(last.characterId, last.quick);
  }, [result, start]);

  // Pass to the next tech: drop the whole session (run, result, input refs).
  const passNext = useCallback(() => {
    current.current = null;
    setRun(null);
    setResult(null);
    navigate('menu');
  }, [navigate]);

  return {
    screen, run, result, scores, start, finish, upgrade, reroll, skip,
    shopAction, nextWave, replay, passNext, navigate, setScores
  };
}